/*
 * HALL LAB — workspace persistence
 * Layers: localStorage (always) + optional File System Access folder sync.
 * Reports live in their own localStorage keys so routine autosave stays light.
 */
(function (window) {
  'use strict';

  const KEY = 'halllab.workspace.v1';
  const REPORT_KEY = 'halllab.report.v1.';
  const MODULES = ['calibration', 'angle', 'current', 'polarity', 'fieldmap'];
  const MAX_BATCHES = 8;

  function todayISO() {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
  function nowISO() { return new Date().toISOString(); }
  function clone(obj) { return JSON.parse(JSON.stringify(obj)); }
  function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }
  function emptyRows(n, cols) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const row = {};
      cols.forEach(c => { row[c] = ''; });
      out.push(row);
    }
    return out;
  }

  function defaults() {
    const thetaRows = [];
    for (let a = 0; a <= 90; a += 10) thetaRows.push({ theta: String(a), U: '' });
    const currentRows = ['0.2', '0.4', '0.6', '0.8', '1.0'].map(I => ({ I, U: '' }));
    return {
      version: 1,
      app: 'HALL LAB',
      createdAt: nowISO(),
      updatedAt: nowISO(),
      profile: {
        operator: '', group: '', device: '', date: todayISO(), notes: ''
      },
      ui: { steps: {} },
      calibration: {
        solenoid: { N: '500', L: '15', D: '2.5' },
        u0Rows: emptyRows(5, ['U']),
        resolution: '0.1',
        fieldRel: '1.0',
        rows: emptyRows(5, ['I', 'U']),
        dataSource: 'manual',
        analysis: null,
        analysisAt: null
      },
      angle: {
        useCalibration: true,
        B: '4.0',
        u0: '2250',
        angleRes: '0.5',
        resolution: '0.1',
        fieldRel: '1.0',
        rows: thetaRows,
        dataSource: 'manual',
        analysis: null,
        analysisAt: null
      },
      current: {
        useCalibration: true,
        manual: { S: '', U0: '', N: '500', L: '15', D: '2.5', uSRel: '2', uLRes: '0.1' },
        resolution: '0.1',
        rows: currentRows,
        dataSource: 'manual',
        analysis: null,
        analysisAt: null
      },
      polarity: {
        useCalibration: true,
        u0Rows: emptyRows(5, ['U']),
        rows: emptyRows(3, ['UN', 'US', 'dist']),
        resolution: '0.1',
        dataSource: 'manual',
        analysis: null,
        analysisAt: null
      },
      fieldmap: {
        useCalibration: true,
        manual: { S: '', U0: '', uSRel: '2.0' },
        resolution: '0.1',
        rows: [],
        settings: {
          gridW: '76', gridH: '54',
          colorMode: 'diverging', axis: 'x', offset: '0'
        },
        dataSource: 'manual',
        analysis: null,
        analysisAt: null
      },
      batches: { calibration: [], angle: [], current: [], polarity: [], fieldmap: [] },
      reports: { calibration: null, angle: null, current: null, polarity: null, fieldmap: null }
    };
  }

  function merge(base, saved) {
    if (!isObj(saved)) return base;
    const out = Array.isArray(base) ? base.slice() : Object.assign({}, base);
    for (const k of Object.keys(saved)) {
      if (isObj(base[k]) && isObj(saved[k])) out[k] = merge(base[k], saved[k]);
      else if (Array.isArray(saved[k])) out[k] = saved[k].slice();
      else if (saved[k] !== undefined) out[k] = saved[k];
    }
    return out;
  }

  function normalize(state) {
    if (!isObj(state)) throw new Error('工作区数据格式不正确');
    const def = defaults();
    const merged = merge(def, state);
    merged.version = 1;
    if (!isObj(merged.batches)) merged.batches = def.batches;
    MODULES.forEach(m => {
      if (!Array.isArray(merged.batches[m])) merged.batches[m] = [];
      if (merged.reports[m] === undefined) merged.reports[m] = null;
      if (!merged.batches[m]) merged.batches[m] = [];
    });
    if (!isObj(merged.ui)) merged.ui = { steps: {} };
    if (!isObj(merged.ui.steps)) merged.ui.steps = {};
    return merged;
  }

  const listeners = {};
  function emit(name, detail) {
    try { window.dispatchEvent(new CustomEvent(name, { detail })); } catch (e) { /* noop */ }
    (listeners[name] || []).forEach(fn => { try { fn(detail); } catch (e) { /* noop */ } });
  }

  /* ---------- File System Access (optional) ---------- */

  const fsStatus = {
    supported: typeof window.showDirectoryPicker === 'function',
    bound: false,
    permission: 'none',
    folderName: '',
    lastSync: null,
    error: ''
  };
  let dirHandle = null;
  let fsWriteTimer = null;

  function openDb() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('IndexedDB unavailable'));
      const req = indexedDB.open('halllab', 1);
      req.onupgradeneeded = () => { req.result.createObjectStore('kv'); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB error'));
    });
  }
  async function idbGet(key) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('kv', 'readonly');
      const req = tx.objectStore('kv').get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function idbSet(key, value) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(value, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  function emitFs() { emit('halllab:fs', Object.assign({}, fsStatus)); }

  async function initFs() {
    if (!fsStatus.supported) { emitFs(); return; }
    try {
      const handle = await idbGet('dirHandle');
      if (!handle) { emitFs(); return; }
      dirHandle = handle;
      fsStatus.bound = true;
      fsStatus.folderName = handle.name || '已绑定文件夹';
      if (handle.queryPermission) {
        fsStatus.permission = await handle.queryPermission({ mode: 'readwrite' });
      } else {
        fsStatus.permission = 'granted';
      }
      emitFs();
      if (fsStatus.permission === 'granted') writeWorkspaceFile();
    } catch (e) {
      fsStatus.error = e.message || String(e);
      emitFs();
    }
  }

  async function bindFolder() {
    if (!fsStatus.supported) throw new Error('当前浏览器不支持文件夹绑定，请使用 Chrome / Edge');
    const handle = await window.showDirectoryPicker({ id: 'halllab-workspace', mode: 'readwrite' });
    dirHandle = handle;
    fsStatus.bound = true;
    fsStatus.folderName = handle.name || '已绑定文件夹';
    fsStatus.permission = 'granted';
    fsStatus.error = '';
    try { await idbSet('dirHandle', handle); } catch (e) { /* handle still works this session */ }
    await writeWorkspaceFile(true);
    emitFs();
    return fsStatus;
  }

  async function ensurePermission() {
    if (!dirHandle) throw new Error('尚未绑定数据文件夹');
    if (!dirHandle.queryPermission) return true;
    let perm = await dirHandle.queryPermission({ mode: 'readwrite' });
    if (perm !== 'granted' && dirHandle.requestPermission) {
      perm = await dirHandle.requestPermission({ mode: 'readwrite' });
    }
    fsStatus.permission = perm;
    emitFs();
    if (perm !== 'granted') throw new Error('文件夹写入权限未授予');
    return true;
  }

  async function writeWorkspaceFile(force) {
    if (!dirHandle || fsStatus.permission !== 'granted') return false;
    try {
      const fileHandle = await dirHandle.getFileHandle('hall-workspace.json', { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(JSON.stringify(Store.snapshot(), null, 2));
      await writable.close();
      fsStatus.lastSync = nowISO();
      fsStatus.error = '';
      emitFs();
      return true;
    } catch (e) {
      fsStatus.error = e.message || String(e);
      emitFs();
      return false;
    }
  }

  function scheduleFsWrite() {
    if (!dirHandle || fsStatus.permission !== 'granted') return;
    clearTimeout(fsWriteTimer);
    fsWriteTimer = setTimeout(() => { writeWorkspaceFile(); }, 900);
  }

  async function syncNow() {
    await ensurePermission();
    return writeWorkspaceFile(true);
  }

  async function writeReportFile(moduleKey, report) {
    if (!dirHandle || fsStatus.permission !== 'granted' || !report) return false;
    try {
      const reportsDir = await dirHandle.getDirectoryHandle('reports', { create: true });
      const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
      const name = `${moduleKey}-report-${stamp}.md`;
      const fileHandle = await reportsDir.getFileHandle(name, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(report.markdown || '');
      await writable.close();
      return true;
    } catch (e) {
      fsStatus.error = e.message || String(e);
      emitFs();
      return false;
    }
  }

  /* ---------- Store ---------- */

  let saveTimer = null;
  let lastSaveOk = true;

  const Store = {
    state: null,
    fsStatus,
    MODULES,
    MAX_BATCHES,

    init() {
      let loaded = null;
      try {
        const raw = window.localStorage.getItem(KEY);
        if (raw) loaded = JSON.parse(raw);
      } catch (e) {
        try {
          const raw = window.localStorage.getItem(KEY);
          if (raw) window.localStorage.setItem(KEY + '.corrupt.' + Date.now(), raw);
        } catch (e2) { /* noop */ }
        loaded = null;
      }
      this.state = loaded ? normalize(loaded) : defaults();
      if (!loaded) this.saveNow('init');
      this.lastSaved = new Date();
      initFs();
      window.addEventListener('beforeunload', () => { if (saveTimer) this.flush('unload'); });
      window.addEventListener('pagehide', () => { if (saveTimer) this.flush('pagehide'); });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden' && saveTimer) this.flush('hidden');
      });
      return this.state;
    },

    get(key) { return this.state[key]; },

    clone,

    touch(reason) {
      this.state.updatedAt = nowISO();
      emit('halllab:pending', { reason: reason || 'edit' });
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => this.flush(reason), 380);
    },

    flush(reason) {
      clearTimeout(saveTimer);
      saveTimer = null;
      return this.saveNow(reason || 'flush');
    },

    saveNow(reason) {
      try {
        window.localStorage.setItem(KEY, JSON.stringify(this.state));
        lastSaveOk = true;
        this.lastSaved = new Date();
        emit('halllab:save', { ok: true, at: nowISO(), reason: reason || 'save', bytes: this.byteSize() });
        scheduleFsWrite();
        return true;
      } catch (e) {
        lastSaveOk = false;
        emit('halllab:save', { ok: false, at: nowISO(), reason: reason || 'save', error: e.message || String(e) });
        return false;
      }
    },

    byteSize() {
      try {
        const main = window.localStorage.getItem(KEY) || '';
        let reports = 0;
        MODULES.forEach(m => {
          const r = window.localStorage.getItem(REPORT_KEY + m);
          if (r) reports += r.length;
        });
        return new Blob([main]).size + reports * 2;
      } catch (e) { return 0; }
    },

    fingerprint(obj) {
      return window.HallPhysics.hashString(JSON.stringify(obj));
    },

    addBatch(moduleKey, entry) {
      if (!MODULES.includes(moduleKey)) throw new Error('未知模块');
      const arr = this.state.batches[moduleKey];
      if (arr.length >= MAX_BATCHES) {
        throw new Error(`每个模块最多保留 ${MAX_BATCHES} 个批次，请先在对比区删除旧批次`);
      }
      const batch = {
        id: 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        label: (entry.label || '').trim() || `批次 ${arr.length + 1}`,
        createdAt: nowISO(),
        metrics: entry.metrics || {},
        summary: entry.summary || '',
        dataSource: entry.dataSource || 'manual'
      };
      arr.push(batch);
      this.saveNow('batch');
      return batch;
    },

    deleteBatch(moduleKey, id) {
      const arr = this.state.batches[moduleKey];
      const i = arr.findIndex(b => b.id === id);
      if (i >= 0) { arr.splice(i, 1); this.saveNow('batch-delete'); return true; }
      return false;
    },

    getReport(moduleKey) {
      try {
        const raw = window.localStorage.getItem(REPORT_KEY + moduleKey);
        return raw ? JSON.parse(raw) : null;
      } catch (e) { return null; }
    },

    setReport(moduleKey, report) {
      const payload = {
        markdown: report.markdown || '',
        generatedAt: nowISO(),
        title: report.title || '',
        summary: report.summary || '',
        inputHash: report.inputHash || '',
        images: report.images || 0,
        csv: report.csv || null
      };
      try {
        window.localStorage.setItem(REPORT_KEY + moduleKey, JSON.stringify(payload));
      } catch (e) {
        throw new Error('本地存储空间不足，无法保存报告。请先导出工作区，再删除旧报告后重试。');
      }
      this.state.reports[moduleKey] = {
        generatedAt: payload.generatedAt,
        title: payload.title,
        summary: payload.summary,
        inputHash: payload.inputHash,
        bytes: new Blob([payload.markdown]).size
      };
      this.saveNow('report');
      writeReportFile(moduleKey, payload);
      return payload;
    },

    deleteReport(moduleKey) {
      try { window.localStorage.removeItem(REPORT_KEY + moduleKey); } catch (e) { /* noop */ }
      this.state.reports[moduleKey] = null;
      this.saveNow('report-delete');
    },

    snapshot() {
      const workspace = clone(this.state);
      const reports = {};
      MODULES.forEach(m => {
        const r = this.getReport(m);
        if (r) reports[m] = r;
      });
      return {
        app: 'HALL LAB',
        schema: 1,
        exportedAt: nowISO(),
        workspace,
        reports
      };
    },

    exportJSON() {
      return JSON.stringify(this.snapshot(), null, 2);
    },

    importData(obj) {
      if (!isObj(obj)) throw new Error('文件不是有效的 JSON 对象');
      const workspace = isObj(obj.workspace) ? obj.workspace : obj;
      if (!isObj(workspace.calibration) && !isObj(workspace.angle) && !isObj(workspace.fieldmap)) {
        throw new Error('文件中没有可识别的工作区数据');
      }
      const next = normalize(workspace);
      MODULES.forEach(m => {
        const rep = obj.reports && isObj(obj.reports[m]) ? obj.reports[m] : null;
        if (rep && typeof rep.markdown === 'string') {
          try {
            window.localStorage.setItem(REPORT_KEY + m, JSON.stringify({
              markdown: rep.markdown,
              generatedAt: rep.generatedAt || nowISO(),
              title: rep.title || '',
              summary: rep.summary || '',
              inputHash: rep.inputHash || '',
              images: rep.images || 0,
              csv: rep.csv || null
            }));
          } catch (e) { /* quota; keep going */ }
        } else if (obj.reports) {
          try { window.localStorage.removeItem(REPORT_KEY + m); } catch (e) { /* noop */ }
          next.reports[m] = null;
        }
      });
      this.state = next;
      this.saveNow('import');
      return this.state;
    },

    reset() {
      MODULES.forEach(m => { try { window.localStorage.removeItem(REPORT_KEY + m); } catch (e) { /* noop */ } });
      try { window.localStorage.removeItem(KEY); } catch (e) { /* noop */ }
      this.state = defaults();
      this.saveNow('reset');
      emit('halllab:reset', {});
    },

    /* File-system helpers for the UI */
    bindFolder,
    syncNow,
    fsSupported: fsStatus.supported,
    /** Request a fresh handle after page load (permission prompt needs a gesture). */
    async reauthorize() {
      if (!dirHandle) return bindFolder();
      await ensurePermission();
      await writeWorkspaceFile(true);
      return fsStatus;
    },
    async unbindFolder() {
      dirHandle = null;
      fsStatus.bound = false;
      fsStatus.permission = 'none';
      fsStatus.folderName = '';
      fsStatus.error = '';
      try { await idbSet('dirHandle', null); } catch (e) { /* noop */ }
      emitFs();
    },
    on(event, fn) {
      (listeners[event] || (listeners[event] = [])).push(fn);
      return () => {
        listeners[event] = (listeners[event] || []).filter(f => f !== fn);
      };
    }
  };

  window.Store = Store;
  Store.init();
})(window);

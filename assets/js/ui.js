/*
 * HALL LAB — shared UI primitives: formatting, toasts, modals, editable tables, step navigation.
 */
(function (window) {
  'use strict';

  const NS_SVG = 'http://www.w3.org/2000/svg';

  function escapeHTML(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function isFiniteNum(v) { return Number.isFinite(Number(v)); }

  function fmt(v, digits) {
    const d = digits == null ? 2 : digits;
    const n = Number(v);
    if (!Number.isFinite(n)) return '—';
    if (n === 0) return (0).toFixed(d);
    const a = Math.abs(n);
    if (a >= 1e6 || a < 1e-4) return n.toExponential(Math.min(3, Math.max(1, d)));
    return n.toFixed(d);
  }

  function fmtAuto(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return '—';
    const a = Math.abs(n);
    if (a >= 1e6 || (a !== 0 && a < 1e-3)) return n.toExponential(2);
    if (a >= 1000) return n.toLocaleString('zh-CN', { maximumFractionDigits: 1 });
    if (a >= 100) return n.toFixed(1);
    if (a >= 1) return n.toFixed(2).replace(/\.?0+$/, '');
    return n.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
  }

  function fmtTick(v, step) {
    const s = Math.abs(Number(step)) || 1;
    let d = 0;
    if (s < 1e-6) d = 7; else if (s < 1e-5) d = 6; else if (s < 1e-4) d = 5;
    else if (s < 1e-3) d = 4; else if (s < 1e-2) d = 3; else if (s < 0.1) d = 2;
    else if (s < 1) d = 1; else if (s >= 1000) d = 0;
    const n = Number(v);
    if (Math.abs(n) >= 1e5) return n.toExponential(1);
    return n.toFixed(d);
  }

  function pct(v, d) {
    const n = Number(v);
    return Number.isFinite(n) ? n.toFixed(d == null ? 2 : d) + '%' : '—';
  }

  function prettyBytes(n) {
    const b = Number(n) || 0;
    if (b < 1024) return b + ' B';
    if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB';
    return (b / 1024 / 1024).toFixed(2) + ' MB';
  }

  function dateTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  function hhmmss(isoOrDate) {
    const d = isoOrDate ? new Date(isoOrDate) : new Date();
    if (Number.isNaN(d.getTime())) return '—';
    const p = n => String(n).padStart(2, '0');
    return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }

  function relativeTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    const diff = Date.now() - d.getTime();
    if (diff < 60 * 1000) return '刚刚';
    if (diff < 60 * 60 * 1000) return Math.floor(diff / 60000) + ' 分钟前';
    const sameDay = new Date().toDateString() === d.toDateString();
    if (sameDay) return '今天 ' + hhmmss(d).slice(0, 5);
    return dateTime(iso);
  }

  function todayISO() {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  function debounce(fn, wait) {
    let t = null;
    return function () {
      const args = arguments, ctx = this;
      clearTimeout(t);
      t = setTimeout(() => fn.apply(ctx, args), wait);
    };
  }

  function truncate(s, n) {
    s = String(s == null ? '' : s);
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }

  function getPath(obj, path) {
    return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
  }
  function setPath(obj, path, value) {
    const keys = path.split('.');
    let o = obj;
    for (let i = 0; i < keys.length - 1; i++) {
      if (o[keys[i]] == null || typeof o[keys[i]] !== 'object') o[keys[i]] = {};
      o = o[keys[i]];
    }
    o[keys[keys.length - 1]] = value;
  }

  /* ---------- toast ---------- */
  let toastStack = null;
  function toast(message, type, ms) {
    if (!toastStack) {
      toastStack = document.createElement('div');
      toastStack.className = 'toast-stack';
      toastStack.setAttribute('aria-live', 'polite');
      toastStack.setAttribute('aria-atomic', 'false');
      document.body.appendChild(toastStack);
    }
    const kind = type || 'info';
    const item = document.createElement('div');
    item.className = 'toast toast-' + kind;
    const icons = {
      success: '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      error: '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M6 6l8 8M14 6l-8 8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
      info: '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M10 9v5M10 6.4v.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
      warning: '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M10 3l7.5 13h-15z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M10 8v4M10 14.4v.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
    };
    item.innerHTML = `<span class="toast-icon">${icons[kind] || icons.info}</span><span class="toast-msg"></span><button class="toast-close" aria-label="关闭提示">×</button>`;
    item.querySelector('.toast-msg').textContent = message;
    toastStack.appendChild(item);
    const remove = () => {
      item.classList.add('toast-out');
      setTimeout(() => item.remove(), 220);
    };
    item.querySelector('.toast-close').addEventListener('click', remove);
    setTimeout(remove, ms || 3600);
    return item;
  }

  /* ---------- modal ---------- */
  function focusables(root) {
    return Array.from(root.querySelectorAll(
      'a[href], button:not([disabled]), textarea, input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )).filter(el => el.offsetParent !== null || el === document.activeElement);
  }

  function modal(opts) {
    opts = opts || {};
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal-card ${opts.wide ? 'modal-wide' : ''} ${opts.className || ''}" role="dialog" aria-modal="true">
        <header class="modal-head">
          <div>
            ${opts.eyebrow ? `<p class="modal-eyebrow">${escapeHTML(opts.eyebrow)}</p>` : ''}
            <h2 class="modal-title"></h2>
          </div>
          <button class="icon-btn modal-x" aria-label="关闭">×</button>
        </header>
        <div class="modal-body"></div>
        <footer class="modal-foot"></footer>
      </div>`;
    const card = overlay.querySelector('.modal-card');
    card.tabIndex = -1;
    card.style.outline = 'none';
    const titleEl = overlay.querySelector('.modal-title');
    if (opts.title instanceof Node) titleEl.appendChild(opts.title);
    else titleEl.textContent = opts.title || '';
    const bodyEl = overlay.querySelector('.modal-body');
    if (opts.body instanceof Node) bodyEl.appendChild(opts.body);
    else bodyEl.innerHTML = opts.body || '';
    const foot = overlay.querySelector('.modal-foot');
    const actions = opts.actions || [];
    if (!actions.length) foot.remove();
    let closed = false;
    const prevFocus = document.activeElement;

    function close() {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey);
      overlay.classList.add('modal-closing');
      setTimeout(() => {
        overlay.remove();
        if (!document.querySelector('.modal-overlay')) document.body.classList.remove('modal-open');
        if (prevFocus && typeof prevFocus.focus === 'function') prevFocus.focus();
        if (typeof opts.onClose === 'function') opts.onClose();
      }, 160);
    }

    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return;
      const list = focusables(card);
      if (!list.length) return;
      const first = list[0], last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }

    actions.forEach(a => {
      const btn = document.createElement('button');
      btn.className = 'btn ' + (a.kind === 'primary' ? 'btn-primary' :
        a.kind === 'danger' ? 'btn-danger' : 'btn-ghost');
      if (a.icon) {
        const span = document.createElement('span');
        span.className = 'btn-ico';
        span.innerHTML = a.icon;
        btn.appendChild(span);
      }
      btn.appendChild(document.createTextNode(a.label));
      btn.addEventListener('click', async () => {
        if (a.onClick) {
          btn.disabled = true;
          try {
            const keep = await a.onClick(close, btn);
            if (keep === false) { btn.disabled = false; return; }
          } catch (err) {
            toast(err.message || String(err), 'error');
            btn.disabled = false;
            return;
          }
          btn.disabled = false;
        }
        if (a.keepOpen !== true) close();
      });
      foot.appendChild(btn);
    });

    overlay.querySelector('.modal-x').addEventListener('click', close);
    overlay.addEventListener('mousedown', e => { if (e.target === overlay) close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
    document.body.classList.add('modal-open');
    requestAnimationFrame(() => {
      const auto = card.querySelector('[data-autofocus]');
      (auto || card).focus();
    });
    return { close, element: card, body: bodyEl, footer: foot };
  }

  function confirm(opts) {
    return new Promise(resolve => {
      let settled = false;
      const done = v => { if (!settled) { settled = true; resolve(v); } };
      const m = modal({
        title: opts.title || '请确认',
        eyebrow: opts.eyebrow || 'CONFIRM',
        body: `<p class="confirm-text">${escapeHTML(opts.message || '')}</p>` +
          (opts.detail ? `<p class="confirm-detail">${escapeHTML(opts.detail)}</p>` : ''),
        actions: [
          { label: opts.cancelText || '取消', kind: 'ghost', onClick: () => done(false) },
          {
            label: opts.confirmText || '确认', kind: opts.danger ? 'danger' : 'primary',
            onClick: () => { done(true); }
          }
        ],
        onClose: () => done(false)
      });
      m.element.classList.add('modal-confirm');
    });
  }

  /* ---------- downloads ---------- */
  function download(filename, content, mime) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
  }

  function downloadText(filename, text, mime) {
    download(filename, text, mime || 'text/markdown;charset=utf-8');
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
      ta.remove();
      return ok;
    }
  }

  function b64EncodeUtf8(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function svgToDataURI(svgText) {
    return 'data:image/svg+xml;base64,' + b64EncodeUtf8(svgText);
  }

  /* ---------- inputs ---------- */
  function bindInputs(root, state, onChange) {
    const nodes = Array.from(root.querySelectorAll('[data-bind]'));
    nodes.forEach(node => {
      const path = node.getAttribute('data-bind');
      const val = getPath(state, path);
      if (node.type === 'checkbox') node.checked = !!val;
      else if (node.tagName === 'SELECT') node.value = val == null ? '' : val;
      else node.value = val == null ? '' : val;
      const handler = () => {
        const v = node.type === 'checkbox' ? node.checked : node.value;
        setPath(state, path, v);
        if (typeof onChange === 'function') onChange(path, v, node);
        if (window.Store) window.Store.touch('input');
      };
      node.addEventListener('input', handler);
      node.addEventListener('change', handler);
    });
    return nodes;
  }

  /* ---------- editable data table ---------- */
  class EditableTable {
    constructor(opts) {
      this.root = opts.root;
      this.columns = opts.columns;
      this.rows = opts.rows;
      this.onChange = opts.onChange || function () {};
      this.minRows = opts.minRows == null ? 0 : opts.minRows;
      this.examples = opts.examples || null;
      this.exampleLabel = opts.exampleLabel || '载入示例数据';
      this.emptyText = opts.emptyText || '暂无数据';
      this.addCount = opts.addCount || 1;
      this.rowLabel = opts.rowLabel || '序号';
      this.render();
    }

    blankRow() {
      const r = {};
      this.columns.forEach(c => { r[c.key] = ''; });
      return r;
    }

    validCount() {
      return this.rows.filter(r => this.columns.some(c => String(r[c.key] ?? '').trim() !== '')).length;
    }

    setRows(rows) {
      this.rows.splice(0, this.rows.length, ...rows);
      this.render();
      this.onChange(this.rows, { type: 'replace' });
    }

    render() {
      const count = this.validCount();
      const toolbar = document.createElement('div');
      toolbar.className = 'table-toolbar';
      toolbar.innerHTML = `
        <div class="table-meta">
          <span class="table-count"><strong>${count}</strong> 条有效记录</span>
          <span class="table-hint">共 ${this.rows.length} 行</span>
        </div>
        <div class="table-actions">
          <button type="button" class="btn btn-ghost btn-sm" data-act="add">＋ 添加一行</button>
          <button type="button" class="btn btn-ghost btn-sm" data-act="paste">批量粘贴</button>
          ${this.examples ? `<button type="button" class="btn btn-ghost btn-sm" data-act="example">${escapeHTML(this.exampleLabel)}</button>` : ''}
          <button type="button" class="btn btn-ghost btn-sm btn-subtle-danger" data-act="clear">清空</button>
        </div>`;

      const wrap = document.createElement('div');
      wrap.className = 'table-scroll';
      const table = document.createElement('table');
      table.className = 'data-table';
      const thead = document.createElement('thead');
      const headRow = document.createElement('tr');
      headRow.innerHTML = `<th class="col-index">${escapeHTML(this.rowLabel)}</th>` +
        this.columns.map(c => `<th>${escapeHTML(c.label)}${c.unit ? `<span class="th-unit">${escapeHTML(c.unit)}</span>` : ''}${c.optional ? '<span class="th-opt">选填</span>' : ''}</th>`).join('') +
        '<th class="col-del"><span class="sr-only">删除</span></th>';
      thead.appendChild(headRow);
      table.appendChild(thead);
      const tbody = document.createElement('tbody');
      if (!this.rows.length) {
        const tr = document.createElement('tr');
        tr.className = 'empty-row';
        tr.innerHTML = `<td colspan="${this.columns.length + 2}"><div class="table-empty">${escapeHTML(this.emptyText)} <span>点击“添加一行”或“批量粘贴”开始录入</span></div></td>`;
        tbody.appendChild(tr);
      }
      this.rows.forEach((row, r) => {
        const tr = document.createElement('tr');
        tr.dataset.row = String(r);
        const idx = document.createElement('td');
        idx.className = 'col-index';
        idx.textContent = String(r + 1).padStart(2, '0');
        tr.appendChild(idx);
        this.columns.forEach(c => {
          const td = document.createElement('td');
          const input = document.createElement('input');
          input.type = c.type || 'text';
          if (input.type === 'number') {
            input.step = c.step || 'any';
            input.inputMode = 'decimal';
          }
          input.value = row[c.key] == null ? '' : row[c.key];
          input.placeholder = c.placeholder || '';
          input.setAttribute('data-row', String(r));
          input.setAttribute('data-col', c.key);
          input.setAttribute('aria-label', `${c.label}${c.unit ? '（' + c.unit + '）' : ''}，第 ${r + 1} 行`);
          input.autocomplete = 'off';
          this.validate(input, c);
          td.appendChild(input);
          if (c.unit) {
            const unit = document.createElement('span');
            unit.className = 'cell-unit';
            unit.textContent = c.unit;
            td.appendChild(unit);
          }
          tr.appendChild(td);
        });
        const del = document.createElement('td');
        del.className = 'col-del';
        del.innerHTML = `<button type="button" class="row-del" aria-label="删除第 ${r + 1} 行" title="删除这一行">×</button>`;
        tr.appendChild(del);
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      wrap.appendChild(table);

      this.root.innerHTML = '';
      this.root.appendChild(toolbar);
      this.root.appendChild(wrap);

      toolbar.querySelector('[data-act="add"]').addEventListener('click', () => {
        for (let i = 0; i < this.addCount; i++) this.rows.push(this.blankRow());
        this.render();
        this.onChange(this.rows, { type: 'add' });
        const last = this.root.querySelector(`input[data-row="${this.rows.length - 1}"]`);
        if (last) last.focus();
      });
      toolbar.querySelector('[data-act="paste"]').addEventListener('click', () => this.openPaste());
      toolbar.querySelector('[data-act="clear"]').addEventListener('click', async () => {
        if (!this.rows.length) return;
        const ok = await confirm({
          title: '清空这张表？',
          message: '表格中的所有读数值将被删除，此操作不可撤销。',
          confirmText: '清空', danger: true, eyebrow: 'CLEAR TABLE'
        });
        if (!ok) return;
        this.rows.length = 0;
        this.render();
        this.onChange(this.rows, { type: 'clear' });
      });
      const exBtn = toolbar.querySelector('[data-act="example"]');
      if (exBtn) exBtn.addEventListener('click', async () => {
        if (this.validCount() > 0) {
          const ok = await confirm({
            title: '替换为示例数据？',
            message: '当前表格中已有读数，载入示例将覆盖这些输入。',
            confirmText: '替换', eyebrow: 'DEMO DATA'
          });
          if (!ok) return;
        }
        const rows = this.examples.map(r => Object.assign(this.blankRow(), r));
        this.setRows(rows);
        this.onChange(this.rows, { type: 'example' });
        toast('已载入演示数据，可直接进入“自动分析”', 'info');
      });

      wrap.addEventListener('input', e => {
        const input = e.target.closest('input[data-row]');
        if (!input) return;
        const r = Number(input.dataset.row);
        const col = input.dataset.col;
        if (!this.rows[r]) return;
        this.rows[r][col] = input.value;
        const conf = this.columns.find(c => c.key === col);
        if (conf) this.validate(input, conf);
        // update count only
        const strong = toolbar.querySelector('.table-count strong');
        if (strong) strong.textContent = String(this.validCount());
        this.onChange(this.rows, { type: 'input', row: r, col });
      });
      wrap.addEventListener('click', e => {
        const btn = e.target.closest('.row-del');
        if (!btn) return;
        const tr = btn.closest('tr');
        const r = Number(tr.dataset.row);
        this.rows.splice(r, 1);
        this.render();
        this.onChange(this.rows, { type: 'delete' });
      });
      wrap.addEventListener('keydown', e => {
        const input = e.target.closest('input[data-row]');
        if (!input) return;
        if (e.key === 'ArrowDown' || e.key === 'Enter') {
          const col = input.dataset.col;
          const r = Number(input.dataset.row);
          const next = this.root.querySelector(`input[data-row="${r + 1}"][data-col="${col}"]`);
          if (next) { e.preventDefault(); next.focus(); next.select && next.select(); }
        } else if (e.key === 'ArrowUp') {
          const col = input.dataset.col;
          const r = Number(input.dataset.row);
          const prev = this.root.querySelector(`input[data-row="${r - 1}"][data-col="${col}"]`);
          if (prev) { e.preventDefault(); prev.focus(); prev.select && prev.select(); }
        }
      });
    }

    validate(input, conf) {
      const raw = String(input.value).trim();
      let bad = false;
      if (raw !== '') {
        if (conf.type === 'number') bad = !Number.isFinite(Number(raw));
        if (conf.min != null && Number(raw) < conf.min) bad = true;
        if (conf.max != null && Number(raw) > conf.max) bad = true;
      }
      input.classList.toggle('invalid', bad);
      input.setAttribute('aria-invalid', bad ? 'true' : 'false');
    }

    openPaste() {
      const cols = this.columns.map(c => c.label + (c.unit ? ` (${c.unit})` : '')).join('  |  ');
      const body = document.createElement('div');
      body.className = 'paste-modal';
      body.innerHTML = `
        <p class="help-text">支持从 Excel / Origin 直接粘贴。每行一条记录，列之间用制表符、逗号或空格分隔；表头行会自动跳过。</p>
        <div class="paste-cols">${escapeHTML(cols)}</div>
        <textarea class="textarea paste-area" rows="9" placeholder="${escapeHTML(this.columns.map(c => c.label).join('\t'))}" data-autofocus></textarea>
        <p class="paste-hint">已识别 <strong data-count>0</strong> 行 · 数值列请使用小数点，例如 <code>0.35</code></p>`;
      const m = modal({
        title: '批量粘贴数据',
        eyebrow: 'PASTE DATA',
        body,
        wide: false,
        actions: [
          { label: '取消', kind: 'ghost' },
          {
            label: '替换表格', kind: 'primary', keepOpen: false,
            onClick: close => this.applyPaste(body.querySelector('textarea').value, true, close)
          }
        ]
      });
      // Add an append action before the primary
      const foot = m.footer;
      const append = document.createElement('button');
      append.className = 'btn btn-ghost';
      append.textContent = '追加到表格';
      append.addEventListener('click', () => this.applyPaste(body.querySelector('textarea').value, false, m.close));
      foot.insertBefore(append, foot.lastChild);
      const ta = body.querySelector('textarea');
      const counter = body.querySelector('[data-count]');
      const update = () => { counter.textContent = String(this.parsePaste(ta.value).length); };
      ta.addEventListener('input', update);
      setTimeout(() => ta.focus(), 50);
    }

    parsePaste(text) {
      const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      const out = [];
      let start = 0;
      if (lines.length) {
        const first = lines[0].split(/[\t,;]|\s{2,}|\s+/).filter(Boolean);
        const numeric = first.filter(t => /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(t)).length;
        if (numeric < Math.min(2, first.length) && /[A-Za-z一-龥]/.test(lines[0])) start = 1;
      }
      for (let i = start; i < lines.length && out.length < 3000; i++) {
        const parts = lines[i].split(/[\t,;]|\s{2,}|\s+/).map(s => s.trim()).filter(Boolean);
        if (!parts.length) continue;
        const row = this.blankRow();
        this.columns.forEach((c, j) => { if (parts[j] !== undefined) row[c.key] = parts[j]; });
        if (Object.values(row).some(v => String(v).trim() !== '')) out.push(row);
      }
      return out;
    }

    applyPaste(text, replace, close) {
      const rows = this.parsePaste(text);
      if (!rows.length) { toast('没有识别到可用数据，请检查列格式', 'warning'); return false; }
      if (replace) this.rows.splice(0, this.rows.length, ...rows);
      else this.rows.push(...rows);
      this.render();
      this.onChange(this.rows, { type: replace ? 'replace' : 'paste' });
      toast(`已${replace ? '替换为' : '追加'} ${rows.length} 行数据`, 'success');
      if (close) close();
      return true;
    }
  }

  /* ---------- step navigation ---------- */
  const STEPS = [
    { id: 'principle', label: '实验原理', num: '01' },
    { id: 'data', label: '数据录入', num: '02' },
    { id: 'analysis', label: '自动分析', num: '03' },
    { id: 'batches', label: '多次对比', num: '04' },
    { id: 'report', label: '实验报告', num: '05' }
  ];

  function setupSteps(moduleKey, opts) {
    opts = opts || {};
    const nav = document.querySelector('[data-steps]');
    if (!nav) return null;
    const panels = Array.from(document.querySelectorAll('[data-step-panel]'));
    const progress = document.querySelector('[data-step-progress]');
    let current = null;

    if (nav.dataset.built !== '1') {
      nav.innerHTML = STEPS.map((s, i) => `
        <button type="button" class="step-tab" data-step="${s.id}" role="tab" aria-controls="panel-${s.id}">
          <span class="step-num">${s.num}</span>
          <span class="step-label">${s.label}</span>
        </button>
        ${i < STEPS.length - 1 ? '<span class="step-line" aria-hidden="true"></span>' : ''}
      `).join('');
      nav.dataset.built = '1';
    }

    function show(id, opts2) {
      if (!STEPS.some(s => s.id === id)) id = 'principle';
      current = id;
      nav.querySelectorAll('.step-tab').forEach(btn => {
        const on = btn.dataset.step === id;
        btn.classList.toggle('active', on);
        btn.setAttribute('aria-selected', on ? 'true' : 'false');
        btn.tabIndex = on ? 0 : -1;
      });
      panels.forEach(p => {
        const on = p.dataset.stepPanel === id;
        p.hidden = !on;
        p.classList.toggle('is-active', on);
      });
      const idx = STEPS.findIndex(s => s.id === id);
      if (progress) progress.style.width = ((idx + 1) / STEPS.length * 100) + '%';
      if (window.Store) {
        window.Store.state.ui.steps[moduleKey] = id;
        window.Store.touch('ui');
      }
      if (typeof opts.onEnter === 'function') opts.onEnter(id);
      if (opts2 && opts2.scroll !== false) {
        const target = document.querySelector('.module-workspace');
        if (target) {
          const top = target.getBoundingClientRect().top + window.scrollY - 118;
          window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
        }
      }
    }

    function go(id, opts2) {
      show(id, opts2 || {});
      try { history.replaceState(null, '', '#' + id); } catch (e) { /* noop */ }
    }

    nav.addEventListener('click', e => {
      const btn = e.target.closest('[data-step]');
      if (!btn) return;
      go(btn.dataset.step);
    });
    nav.addEventListener('keydown', e => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const idx = STEPS.findIndex(s => s.id === current);
      const next = STEPS[Math.max(0, Math.min(STEPS.length - 1, idx + (e.key === 'ArrowRight' ? 1 : -1)))];
      if (next) { e.preventDefault(); go(next.id); nav.querySelector(`[data-step="${next.id}"]`).focus(); }
    });
    document.querySelectorAll('[data-goto]').forEach(btn => {
      btn.addEventListener('click', () => go(btn.dataset.goto));
    });
    window.addEventListener('hashchange', () => {
      const id = location.hash.replace('#', '');
      if (STEPS.some(s => s.id === id) && id !== current) show(id);
    });

    const initial = location.hash.replace('#', '') ||
      (window.Store && window.Store.state.ui.steps[moduleKey]) || 'principle';
    show(initial, { scroll: false });
    return { go, show, get current() { return current; } };
  }

  /* ---------- misc ---------- */
  function emptyState(opts) {
    const div = document.createElement('div');
    div.className = 'empty-state';
    div.innerHTML = `
      <div class="empty-icon">${opts.icon || '<svg viewBox="0 0 48 48" width="42" height="42"><circle cx="24" cy="24" r="17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 5"/><path d="M17 24h14M24 17v14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'}</div>
      <h3>${escapeHTML(opts.title || '还没有数据')}</h3>
      <p>${escapeHTML(opts.text || '')}</p>`;
    if (opts.action) {
      const btn = document.createElement('button');
      btn.className = 'btn btn-ghost btn-sm';
      btn.textContent = opts.action.label;
      btn.addEventListener('click', opts.action.onClick);
      div.appendChild(btn);
    }
    return div;
  }

  function statTile(opts) {
    const cls = opts.tone ? ' stat-' + opts.tone : '';
    return `<div class="stat-tile${cls}">
      <div class="stat-label">${escapeHTML(opts.label)}</div>
      <div class="stat-value">${opts.value}${opts.unit ? `<span class="stat-unit">${escapeHTML(opts.unit)}</span>` : ''}</div>
      ${opts.sub ? `<div class="stat-sub">${opts.sub}</div>` : ''}
    </div>`;
  }

  function chip(text, tone) {
    return `<span class="chip ${tone ? 'chip-' + tone : ''}">${escapeHTML(text)}</span>`;
  }

  function csvEscape(v) {
    const s = String(v == null ? '' : v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function toCSV(headers, rows) {
    return [headers.map(csvEscape).join(','), ...rows.map(r => r.map(csvEscape).join(','))].join('\r\n');
  }

  window.HallUI = {
    NS_SVG, escapeHTML, fmt, fmtAuto, fmtTick, pct, prettyBytes,
    dateTime, hhmmss, relativeTime, todayISO, debounce, truncate,
    getPath, setPath, toast, modal, confirm, download, downloadText, copyText,
    b64EncodeUtf8, svgToDataURI, bindInputs, EditableTable, setupSteps,
    emptyState, statTile, chip, csvEscape, toCSV, STEPS, focusables
  };
})(window);

/*
 * HALL LAB — shared chrome: header, footer, help, workspace dialog.
 */
(function (window) {
  'use strict';

  const U = window.HallUI;
  const Store = window.Store;

  const MODULE_META = {
    calibration: { num: '01', name: '传感器零点与标定', href: 'modules/calibration.html' },
    angle: { num: '02', name: '角度响应', href: 'modules/angle.html' },
    current: { num: '03', name: '非接触电流测量', href: 'modules/current.html' },
    polarity: { num: '04', name: '磁极识别', href: 'modules/polarity.html' },
    fieldmap: { num: '05', name: '永磁体二维磁场可视化', href: 'modules/fieldmap.html' }
  };

  function root() {
    return document.body.getAttribute('data-root') || './';
  }
  function page() {
    return document.body.getAttribute('data-page') || 'home';
  }

  function brandMark() {
    return `<span class="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 40 40" width="38" height="38">
        <defs><linearGradient id="bm-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#2a78d6"/><stop offset="1" stop-color="#184f95"/>
        </linearGradient></defs>
        <rect x="1" y="1" width="38" height="38" rx="11" fill="url(#bm-g)"/>
        <path d="M12 10v20M28 10v20M12 20h16" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>
        <rect x="8" y="8" width="4" height="4" rx="1" fill="#9ec5f4"/>
        <rect x="28" y="28" width="4" height="4" rx="1" fill="#f79777"/>
      </svg>
    </span>`;
  }

  function renderHeader() {
    const host = document.getElementById('site-header');
    if (!host) return;
    const r = root();
    const p = page();
    host.innerHTML = `
      <header class="site-header">
        <div class="header-inner">
          <a class="brand" href="${r}index.html" aria-label="HALL LAB 首页">
            ${brandMark()}
            <span class="brand-text"><strong>HALL LAB</strong><span>霍尔效应实验平台</span></span>
          </a>
          <nav class="site-nav" aria-label="主导航">
            <a href="${r}index.html" class="${p === 'home' ? 'active' : ''}">平台首页</a>
            <a href="${r}index.html#modules" class="${p !== 'home' ? 'active' : ''}">实验模块</a>
            <a href="${r}index.html#workflow">实验流程</a>
            <button type="button" class="nav-button" data-action="workspace">数据工作区</button>
          </nav>
          <div class="header-actions">
            <button type="button" class="save-pill" data-action="workspace" title="打开工作区与数据持久化设置">
              <span class="save-dot"></span><span class="save-text">本地工作区</span>
            </button>
            <button type="button" class="icon-btn help-btn" data-action="help" aria-label="使用说明" title="使用说明">?</button>
          </div>
        </div>
      </header>`;
    updateStatus();
  }

  function renderFooter() {
    const host = document.getElementById('site-footer');
    if (!host) return;
    const r = root();
    host.innerHTML = `
      <footer class="site-footer">
        <div class="footer-inner">
          <div class="footer-brand">
            ${brandMark()}
            <div>
              <strong>HALL LAB</strong>
              <p>从零点标定到二维成像，一条完整的磁场测量实验链。</p>
            </div>
          </div>
          <div class="footer-links">
            <a href="${r}index.html#modules">实验模块</a>
            <a href="${r}index.html#workflow">实验流程</a>
            <button type="button" class="footer-button" data-action="help">使用说明</button>
            <button type="button" class="footer-button" data-action="workspace">数据工作区</button>
          </div>
          <div class="footer-note">
            <p>数据自动保存在本机浏览器工作区，可导出 JSON 备份或绑定本地文件夹同步。</p>
            <p>© 2026 HALL LAB · 物理实验教学仿真平台</p>
          </div>
        </div>
      </footer>`;
  }

  function updateStatus(detail) {
    const pill = document.querySelector('.save-pill');
    if (!pill) return;
    const dot = pill.querySelector('.save-dot');
    const text = pill.querySelector('.save-text');
    if (!dot || !text) return;
    let label = '本地工作区 · 自动保存';
    let tone = 'ok';
    if (detail && detail.pending) {
      label = '正在保存…';
      tone = 'wait';
    } else if (detail && detail.ok === false) {
      label = '保存失败';
      tone = 'bad';
    } else {
      const fs = Store.fsStatus;
      if (fs.bound && fs.permission === 'granted') {
        label = `已同步 · ${fs.folderName || '数据文件夹'}`;
      } else if (fs.bound && fs.permission !== 'granted') {
        label = '文件夹待授权';
        tone = 'wait';
      } else {
        label = '已保存 ' + U.hhmmss(Store.lastSaved || new Date()).slice(0, 5);
      }
    }
    text.textContent = label;
    dot.className = 'save-dot ' + tone;
    pill.title = Store.fsStatus.bound
      ? `浏览器工作区 + 文件夹“${Store.fsStatus.folderName}”；点击管理`
      : '所有输入自动保存在本机浏览器；点击管理备份与同步';
  }

  function openHelp() {
    const r = root();
    const body = document.createElement('div');
    body.className = 'help-body';
    body.innerHTML = `
      <section class="help-section">
        <h3>五分钟上手</h3>
        <ol class="help-steps">
          <li><strong>选模块。</strong>从首页进入五个模块，每个模块都按“原理 → 录入 → 分析 → 对比 → 报告”组织。</li>
          <li><strong>录数据。</strong>直接键入、从 Excel 批量粘贴，或载入演示数据先熟悉流程。数据改动会自动保存。</li>
          <li><strong>点分析。</strong>平台完成拟合、灵敏度/误差/不确定度计算并绘图；结果保存为当前分析。</li>
          <li><strong>存批次。</strong>在“多次对比”中累积不同批次的指标，比较重复性与误差变化。</li>
          <li><strong>出报告。</strong>一键生成 Markdown，可预览、下载 .md，或下载含图表与 CSV 的 .zip 报告包。</li>
        </ol>
      </section>
      <section class="help-section">
        <h3>数据会丢吗？</h3>
        <p>不会。所有输入、分析结果、批次与报告都写入浏览器工作区（localStorage），刷新或重新打开页面都会恢复。建议定期“导出工作区 JSON”备份；使用 Chrome / Edge 时还可以绑定一个本地文件夹，平台会把 <code>hall-workspace.json</code> 和报告 Markdown 自动写入其中。</p>
      </section>
      <section class="help-section">
        <h3>公式速查</h3>
        <div class="help-formulas">
          <code>V_H = K_H · I · B · cos θ</code>
          <code>U = U₀ + S · B⊥</code>
          <code>B = μ₀NI / √(D² + L²)　(L/D &lt; 10)</code>
          <code>B = μ₀(N/L)I　(L/D ≥ 10)</code>
          <code>I反推 = B·L / (μ₀N)</code>
          <code>U_C = √(uA² + uB²)，U = 2uC</code>
        </div>
      </section>
      <section class="help-section">
        <h3>快捷操作</h3>
        <ul class="help-tips">
          <li>表格中按 <kbd>Enter</kbd> / <kbd>↓</kbd> 跳到下一行同一列，<kbd>↑</kbd> 返回上一行。</li>
          <li>热图/等值线/梯度图支持鼠标悬停读数与点击固定；聚焦画布后可用方向键移动读取点。</li>
          <li>批次最多保留 8 个，可在对比区删除旧批次。</li>
          <li>报告中的图表为生成时的快照；改动数据后请重新分析并重新生成。</li>
        </ul>
      </section>
      <section class="help-section">
        <h3>模块入口</h3>
        <div class="help-modules">
          ${Object.keys(MODULE_META).map(k => `<a href="${r}${MODULE_META[k].href}"><span>${MODULE_META[k].num}</span>${MODULE_META[k].name}</a>`).join('')}
        </div>
      </section>`;
    U.modal({
      title: '使用说明',
      eyebrow: 'FIELD GUIDE',
      body,
      wide: true,
      actions: [{ label: '开始实验', kind: 'primary', onClick: close => { close(); window.location.href = r + 'index.html#modules'; } }]
    });
  }

  function moduleRowSummary(key) {
    const s = Store.state[key];
    if (!s) return { rows: 0, analysis: false, batches: 0, report: false };
    const complete = (r, keys) => keys.every(k => String(r[k] == null ? '' : r[k]).trim() !== '');
    let rows = 0;
    if (key === 'calibration') {
      rows = (s.rows || []).filter(r => complete(r, ['I', 'U'])).length +
        (s.u0Rows || []).filter(r => complete(r, ['U'])).length;
    } else if (key === 'angle') {
      rows = (s.rows || []).filter(r => complete(r, ['theta', 'U'])).length;
    } else if (key === 'current') {
      rows = (s.rows || []).filter(r => complete(r, ['Istd', 'U'])).length;
    } else if (key === 'polarity') {
      rows = (s.rows || []).filter(r => complete(r, ['UN', 'US'])).length +
        (s.u0Rows || []).filter(r => complete(r, ['U'])).length;
    } else if (key === 'fieldmap') {
      rows = (s.rows || []).filter(r => complete(r, ['x', 'y', 'U'])).length;
    }
    return {
      rows,
      analysis: !!s.analysis,
      batches: (Store.state.batches[key] || []).length,
      report: !!Store.state.reports[key]
    };
  }

  function openWorkspace() {
    const fs = Store.fsStatus;
    const body = document.createElement('div');
    body.className = 'workspace-modal';
    body.innerHTML = `
      <div class="ws-grid" data-ws-stats></div>
      <div class="ws-panel">
        <div class="ws-panel-head">
          <div>
            <h3>持久化状态</h3>
            <p class="ws-sub">浏览器工作区始终启用；文件夹同步是可选的第二层备份。</p>
          </div>
          <span class="ws-badge" data-ws-badge>—</span>
        </div>
        <div class="ws-rows" data-ws-rows></div>
        <p class="ws-path"><code>hall-workspace.json</code> · <code>reports/*.md</code></p>
      </div>
      <div class="ws-modules" data-ws-modules></div>
      <div class="ws-actions">
        <button type="button" class="btn btn-ghost btn-sm" data-ws="save">立即保存</button>
        <button type="button" class="btn btn-ghost btn-sm" data-ws="export">导出工作区 JSON</button>
        <button type="button" class="btn btn-ghost btn-sm" data-ws="import">导入工作区</button>
        ${fs.supported ? `<button type="button" class="btn btn-ghost btn-sm" data-ws="bind">${fs.bound ? '更换数据文件夹' : '绑定数据文件夹'}</button>` : ''}
        ${fs.bound ? '<button type="button" class="btn btn-ghost btn-sm" data-ws="sync">立即同步到文件夹</button>' : ''}
        ${fs.bound ? '<button type="button" class="btn btn-ghost btn-sm" data-ws="unbind">解除文件夹绑定</button>' : ''}
        <button type="button" class="btn btn-ghost btn-sm btn-subtle-danger" data-ws="reset">清空工作区</button>
        <input type="file" accept="application/json,.json" hidden data-ws-file>
      </div>
      <p class="ws-footnote">刷新页面不会丢失数据。若清理浏览器数据或更换浏览器，请先用“导出工作区 JSON”备份。</p>`;

    function refresh() {
      const st = Store.state;
      const fsNow = Store.fsStatus;
      const totalRows = Store.MODULES.reduce((s, k) => s + moduleRowSummary(k).rows, 0);
      const totalBatches = Store.MODULES.reduce((s, k) => s + (st.batches[k] || []).length, 0);
      const totalReports = Store.MODULES.filter(k => st.reports[k]).length;
      const stats = body.querySelector('[data-ws-stats]');
      stats.innerHTML = `
        <div class="ws-stat"><span>存储体积</span><strong>${U.prettyBytes(Store.byteSize())}</strong><small>浏览器工作区</small></div>
        <div class="ws-stat"><span>最近保存</span><strong>${U.relativeTime(st.updatedAt)}</strong><small>${U.dateTime(st.updatedAt)}</small></div>
        <div class="ws-stat"><span>有效数据行</span><strong>${totalRows}</strong><small>5 个模块合计</small></div>
        <div class="ws-stat"><span>批次 / 报告</span><strong>${totalBatches} / ${totalReports}</strong><small>已保存</small></div>`;
      const badge = body.querySelector('[data-ws-badge]');
      if (fsNow.bound && fsNow.permission === 'granted') {
        badge.className = 'ws-badge ok';
        badge.textContent = '文件夹已同步';
      } else if (fsNow.bound) {
        badge.className = 'ws-badge warn';
        badge.textContent = '文件夹待授权';
      } else {
        badge.className = 'ws-badge';
        badge.textContent = '仅浏览器工作区';
      }
      const fsRows = [
        ['浏览器工作区', '已启用', `localStorage · ${U.prettyBytes(Store.byteSize())}`],
        ['数据文件夹', fsNow.bound ? fsNow.folderName : '未绑定', fsNow.bound
          ? (fsNow.permission === 'granted'
            ? `最近同步 ${fsNow.lastSync ? U.relativeTime(fsNow.lastSync) : '等待首次写入'}`
            : '需要点击“立即同步”重新授权')
          : (fsNow.supported ? '可选：Chrome / Edge 支持' : '当前浏览器不支持')],
        ['自动保存', '每次输入后约 0.4 s', '刷新页面自动恢复'],
        ['报告文件', totalReports ? `${totalReports} 份` : '暂无', fsNow.bound ? '生成时写入 reports/' : '可下载 .md / .zip']
      ];
      body.querySelector('[data-ws-rows]').innerHTML = fsRows.map(r =>
        `<div class="ws-row"><span class="ws-key">${U.escapeHTML(r[0])}</span><strong>${U.escapeHTML(r[1])}</strong><span class="ws-val">${U.escapeHTML(r[2])}</span></div>`
      ).join('');
      body.querySelector('[data-ws-modules]').innerHTML = Store.MODULES.map(k => {
        const s = moduleRowSummary(k);
        return `<div class="ws-module">
          <span class="ws-module-num">${MODULE_META[k].num}</span>
          <span class="ws-module-name">${U.escapeHTML(MODULE_META[k].name)}</span>
          <span class="ws-module-meta">${s.rows} 行 · ${s.analysis ? '已分析' : '未分析'} · ${s.batches} 批次 · ${s.report ? '有报告' : '无报告'}</span>
        </div>`;
      }).join('');
      if (fsNow.error) {
        const err = body.querySelector('.ws-path');
        err.textContent = '文件夹同步错误：' + fsNow.error;
        err.classList.add('ws-error');
      }
    }
    refresh();

    const m = U.modal({
      title: '工作区与数据持久化',
      eyebrow: 'WORKSPACE',
      body,
      wide: true,
      actions: [{ label: '关闭', kind: 'ghost' }]
    });

    body.addEventListener('click', async e => {
      const btn = e.target.closest('[data-ws]');
      if (!btn) return;
      const act = btn.dataset.ws;
      try {
        if (act === 'save') {
          Store.flush('manual');
          U.toast('工作区已保存', 'success');
          refresh();
        } else if (act === 'export') {
          const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
          U.download(`hall-workspace-${stamp}.json`, Store.exportJSON(), 'application/json;charset=utf-8');
          U.toast('工作区 JSON 已导出', 'success');
        } else if (act === 'import') {
          body.querySelector('[data-ws-file]').click();
        } else if (act === 'bind') {
          await Store.bindFolder();
          U.toast('数据文件夹已绑定，工作区已写入 hall-workspace.json', 'success');
          m.close();
          setTimeout(openWorkspace, 220);
        } else if (act === 'sync') {
          await Store.syncNow();
          U.toast('已同步到数据文件夹', 'success');
          refresh();
        } else if (act === 'unbind') {
          const ok = await U.confirm({ title: '解除文件夹绑定？', message: '浏览器工作区不受影响，只是不再自动写入该文件夹。', confirmText: '解除绑定' });
          if (ok) { await Store.unbindFolder(); refresh(); U.toast('文件夹绑定已解除', 'info'); }
        } else if (act === 'reset') {
          const ok = await U.confirm({
            title: '清空整个工作区？',
            message: '五个模块的全部输入、分析结果、批次与报告都会被删除。请先导出 JSON 备份。',
            detail: '此操作不可撤销。',
            confirmText: '确认清空', danger: true, eyebrow: 'DANGER ZONE'
          });
          if (ok) { Store.reset(); U.toast('工作区已清空', 'info'); setTimeout(() => location.reload(), 500); }
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        U.toast(err.message || String(err), 'error');
      }
    });

    const fileInput = body.querySelector('[data-ws-file]');
    fileInput.addEventListener('change', async () => {
      const f = fileInput.files && fileInput.files[0];
      fileInput.value = '';
      if (!f) return;
      let obj;
      try {
        obj = JSON.parse(await f.text());
      } catch (e) {
        U.toast('无法解析该 JSON 文件', 'error');
        return;
      }
      const ws = obj.workspace || obj;
      const counts = Store.MODULES.map(k => {
        const s = ws[k] || {};
        const rows = (s.rows || []).length;
        return `${MODULE_META[k].num} ${rows} 行`;
      }).join(' · ');
      const ok = await U.confirm({
        title: '导入并替换当前工作区？',
        message: '当前工作区将被文件中的数据覆盖，导入后页面会刷新。',
        detail: `文件：${f.name}\n模块行数：${counts}`,
        confirmText: '导入并替换', eyebrow: 'IMPORT WORKSPACE'
      });
      if (!ok) return;
      try {
        Store.importData(obj);
        U.toast('工作区已导入，正在刷新…', 'success');
        setTimeout(() => location.reload(), 600);
      } catch (err) {
        U.toast(err.message || '导入失败', 'error');
      }
    });
  }

  function bindActions() {
    document.addEventListener('click', e => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      if (action === 'workspace') { e.preventDefault(); openWorkspace(); }
      if (action === 'help') { e.preventDefault(); openHelp(); }
    });
  }

  function init() {
    renderHeader();
    renderFooter();
    bindActions();
    let saveFailNotified = false;
    Store.on('halllab:save', d => {
      updateStatus(d);
      if (!d.ok && !saveFailNotified) {
        saveFailNotified = true;
        U.toast('工作区保存失败：浏览器存储可能已满或被禁用。请导出 JSON 备份并清理旧报告。', 'error', 7000);
      }
      if (d.ok) saveFailNotified = false;
    });
    Store.on('halllab:pending', () => updateStatus({ pending: true }));
    Store.on('halllab:fs', () => updateStatus());
    const year = document.querySelector('[data-year]');
    if (year) year.textContent = new Date().getFullYear();
  }

  window.HallSite = { MODULE_META, openWorkspace, openHelp, updateStatus };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);

/* HALL LAB — home page interactions */
(function (window) {
  'use strict';

  const U = window.HallUI;
  const Store = window.Store;

  const U0 = 2250;        // mV
  const S = 10;           // mV/mT  (1 mV/G)
  const LIMIT = 20;       // mT slider range

  function initHero() {
    const slider = document.getElementById('hero-slider');
    const bEl = document.getElementById('hero-b');
    const uEl = document.getElementById('hero-u');
    const out = document.getElementById('hero-slider-out');
    const meter = document.getElementById('hero-meter');
    const stage = document.getElementById('sensor-stage');
    const stageB = document.getElementById('stage-b-value');
    const stageDelta = document.getElementById('stage-u-delta');
    const stageBar = document.getElementById('stage-bar');
    if (!slider || !bEl) return;

    function render() {
      const B = Number(slider.value);
      const u = U0 + S * B;
      const d = S * B;
      const sign = B > 0 ? '+' : '';
      bEl.textContent = sign + B.toFixed(1);
      uEl.innerHTML = `${u.toFixed(1)}<span>mV</span>`;
      out.textContent = `${sign}${B.toFixed(1)} mT`;
      meter.style.width = ((B + LIMIT) / (LIMIT * 2) * 100) + '%';
      meter.style.background = B < 0
        ? 'linear-gradient(90deg,#9ec5f4,#2a78d6)'
        : 'linear-gradient(90deg,#f7c5b3,#eb6834)';
      if (stageB) stageB.textContent = `${sign}${B.toFixed(1)} mT`;
      if (stageDelta) stageDelta.textContent = `${d >= 0 ? '+' : ''}${d.toFixed(0)} mV`;
      if (stageBar) stageBar.setAttribute('width', String(4 + 78 * (B + LIMIT) / (LIMIT * 2)));
      if (stage) stage.classList.toggle('is-negative', B < 0);
      const field = document.getElementById('hero-field');
      if (field) field.style.opacity = String(0.28 + 0.72 * Math.abs(B) / LIMIT);
      const fill = meter;
      if (fill) fill.title = `B⊥ = ${sign}${B.toFixed(1)} mT`;
    }
    slider.addEventListener('input', render);
    render();
  }

  function moduleRowCount(key) {
    const s = Store.state[key];
    if (!s) return 0;
    const complete = (r, keys) => keys.every(k => String(r[k] == null ? '' : r[k]).trim() !== '');
    if (key === 'calibration') {
      return (s.rows || []).filter(r => complete(r, ['I', 'U'])).length +
        (s.u0Rows || []).filter(r => complete(r, ['U'])).length;
    }
    if (key === 'angle') return (s.rows || []).filter(r => complete(r, ['theta', 'U'])).length;
    if (key === 'current') return (s.rows || []).filter(r => complete(r, ['Istd', 'U'])).length;
    if (key === 'polarity') {
      return (s.rows || []).filter(r => complete(r, ['UN', 'US'])).length +
        (s.u0Rows || []).filter(r => complete(r, ['U'])).length;
    }
    if (key === 'fieldmap') return (s.rows || []).filter(r => complete(r, ['x', 'y', 'U'])).length;
    return 0;
  }

  function initWorkspace() {
    const saved = document.getElementById('ws-saved');
    const size = document.getElementById('ws-size');
    const rows = document.getElementById('ws-rows');
    const batches = document.getElementById('ws-batches');
    const reports = document.getElementById('ws-reports');
    const lines = document.getElementById('ws-module-lines');
    if (!saved || !rows) return;

    function refresh() {
      let total = 0;
      Store.MODULES.forEach(k => {
        const n = moduleRowCount(k);
        total += n;
        const line = lines ? lines.querySelector(`[data-ws-module="${k}"]`) : null;
        if (line) {
          const bar = line.querySelector('.bar');
          const strong = line.querySelector('strong');
          if (strong) strong.textContent = String(n);
          if (bar) bar.style.width = Math.max(3, Math.min(100, n / 40 * 100)) + '%';
        }
      });
      rows.textContent = String(total);
      const totalBatches = Store.MODULES.reduce((n, k) => n + (Store.state.batches[k] || []).length, 0);
      const totalReports = Store.MODULES.filter(k => Store.state.reports[k]).length;
      if (batches) batches.textContent = String(totalBatches);
      if (reports) reports.textContent = String(totalReports);
      if (size) size.textContent = U.prettyBytes(Store.byteSize());
      if (saved) saved.textContent = '已保存 ' + U.relativeTime(Store.state.updatedAt);
    }
    refresh();
    Store.on('halllab:save', refresh);
    Store.on('halllab:pending', () => { if (saved) saved.textContent = '保存中…'; });
  }

  function init() {
    initHero();
    initWorkspace();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);

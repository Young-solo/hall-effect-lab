/* Module 05 — 2-D permanent-magnet field visualization */
(function (window) {
  'use strict';
  const P = window.HallPhysics;
  const U = window.HallUI;
  const Store = window.Store;
  const Charts = window.HallCharts;

  function num(v) { return P.toNumber(v); }
  function median(values) {
    const v = values.filter(Number.isFinite).sort((a, b) => a - b);
    if (!v.length) return NaN;
    const m = Math.floor(v.length / 2);
    return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
  }

  document.addEventListener('DOMContentLoaded', () => {
    const state = Store.state.fieldmap;
    const statusChip = document.getElementById('map-data-status');
    const useCalEl = document.getElementById('map-use-cal');
    const manualBox = document.getElementById('map-manual');
    const summaryBox = document.getElementById('map-calib-summary');
    let table = null;
    let gridCache = null, gradCache = null, cacheKey = '';
    let sel = null;

    if (typeof state.useCalibration === 'string') {
      state.useCalibration = state.useCalibration === 'true' || state.useCalibration === '1';
    }
    if (useCalEl) useCalEl.checked = !!state.useCalibration;

    function inputs() {
      return {
        useCalibration: !!state.useCalibration,
        manual: state.manual,
        resolution: state.resolution,
        rows: state.rows,
        gridW: state.settings.gridW,
        gridH: state.settings.gridH
      };
    }
    function updateStatus() {
      if (!statusChip) return;
      const n = (state.rows || []).filter(r => Number.isFinite(num(r.x)) && Number.isFinite(num(r.y)) && Number.isFinite(num(r.U))).length;
      if (state.analysis) {
        const fresh = state.analysis.inputHash === Store.fingerprint(Object.assign({}, inputs(), { dataSource: state.dataSource }));
        statusChip.textContent = fresh ? `已分析 · ${n} 点` : '数据已变更 · 待重新分析';
        statusChip.className = 'chip ' + (fresh ? 'chip-green' : 'chip-amber');
      } else {
        statusChip.textContent = `${n} 个点 · 未分析`;
        statusChip.className = 'chip chip-orange';
      }
    }

    function getCalib() {
      const resolution = num(state.resolution);
      if (state.useCalibration) {
        const ca = Store.state.calibration.analysis;
        if (!ca) throw new Error('模块一尚未完成标定分析。请先完成模块一，或取消勾选并手工输入 S、U₀。');
        return {
          S_mV_mT: ca.sensitivity.mV_mT,
          U0_mV: ca.u0.mean,
          uC_S: Math.hypot(ca.sensitivity.uA, ca.sensitivity.uB),
          uC_U0: ca.u0.uC,
          sourceLabel: `模块一标定 · S = ${U.fmt(ca.sensitivity.mV_mT, 3)} mV/mT，U₀ = ${U.fmt(ca.u0.mean, 2)} mV`,
          model: ca.model,
          calibDataSource: ca.dataSource
        };
      }
      const S = num(state.manual.S), U0 = num(state.manual.U0), uSRel = num(state.manual.uSRel);
      if (!(S > 0)) throw new Error('手工输入的灵敏度 S 必须为正数');
      if (!Number.isFinite(U0)) throw new Error('手工输入的零点 U₀ 必须是数值');
      if (!(uSRel >= 0)) throw new Error('S 的相对不确定度必须 ≥ 0');
      return {
        S_mV_mT: S,
        U0_mV: U0,
        uC_S: Math.abs(S) * uSRel / 100,
        uC_U0: resolution / Math.sqrt(3),
        sourceLabel: `手工输入 · S = ${U.fmt(S, 3)} mV/mT，U₀ = ${U.fmt(U0, 2)} mV`,
        model: null,
        calibDataSource: 'manual'
      };
    }

    function updateSourceUI() {
      const use = !!state.useCalibration;
      if (useCalEl) useCalEl.checked = use;
      if (manualBox) manualBox.hidden = use;
      if (!summaryBox) return;
      if (!use) {
        summaryBox.className = 'callout callout-info';
        summaryBox.innerHTML = `<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 9v5M10 6.2v.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><div><span class="callout-title">当前使用手工标定参数</span>请在下方填写 S、U₀ 与灵敏度相对不确定度；每个点的电压分辨率用于 B 类估计。</div>`;
        return;
      }
      const ca = Store.state.calibration.analysis;
      if (!ca) {
        summaryBox.className = 'callout callout-warn';
        summaryBox.innerHTML = `<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3l7.5 13h-15z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M10 8v4M10 14.4v.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg><div><span class="callout-title">模块一还没有标定结果</span>请先完成 <a href="calibration.html">模块一 · 传感器零点与标定</a>，或取消勾选并手工输入参数。</div>`;
        return;
      }
      summaryBox.className = 'callout callout-info';
      summaryBox.innerHTML = `<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10l4 4 8-9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><div><span class="callout-title">已载入模块一标定</span>
        S = <strong>${U.fmt(ca.sensitivity.mV_mT, 3)} mV/mT</strong> · U₀ = <strong>${U.fmt(ca.u0.mean, 2)} mV</strong> · N = ${U.fmt(ca.solenoid.N, 0)} · L = ${U.fmt(ca.solenoid.Lcm, 2)} cm
        <br><span class="muted" style="font-size:10.5px">模型：${ca.model.type === 'finite' ? '有限长修正' : '长螺线管近似'} · 标定数据：${ca.dataSource === 'demo' ? '演示数据' : '实测录入'}</span></div>`;
    }

    function gridSettings(a) {
      const nx = Math.round(num(a.settings.gridW));
      const ny = Math.round(num(a.settings.gridH));
      return {
        nx: Math.max(20, Math.min(140, Number.isFinite(nx) ? nx : 76)),
        ny: Math.max(20, Math.min(140, Number.isFinite(ny) ? ny : 54))
      };
    }
    function pointsOf(a) {
      return a.rows.map(r => ({ x: r.x, y: r.y, z: r.B }));
    }
    function getGrid(a) {
      const { nx, ny } = gridSettings(a);
      const key = `${nx}|${ny}|${Store.fingerprint(pointsOf(a))}`;
      if (key !== cacheKey) {
        gridCache = P.interpolateIDW(pointsOf(a), { nx, ny, power: 2, neighbors: 16 });
        gradCache = P.gradientFromPoints(pointsOf(a), gridCache, { neighbors: 14 });
        cacheKey = key;
      }
      return gridCache;
    }
    function getGrad(a) { getGrid(a); return gradCache; }

    function axisConfig(a, grid) {
      const which = a.axis.which === 'y' ? 'y' : 'x';
      const min = which === 'x' ? a.domain.ymin : a.domain.xmin;
      const max = which === 'x' ? a.domain.ymax : a.domain.xmax;
      const offset = P.clamp(a.axis.offset, min, max);
      const axisData = P.sampleAxis(grid, which, offset, 260);
      const samples = axisData.samples;
      const tol = Math.max(0.55, Math.min(1.0, Math.max(a.domain.xmax - a.domain.xmin, a.domain.ymax - a.domain.ymin) / 30));
      const measured = [];
      a.rows.forEach(r => {
        if (which === 'x') {
          if (Math.abs(r.y - offset) <= tol) measured.push({ t: r.x, z: r.B, x: r.x, y: r.y });
        } else {
          if (Math.abs(r.x - offset) <= tol) measured.push({ t: r.y, z: r.B, x: r.x, y: r.y });
        }
      });
      return { which, offset, samples, measured, tol };
    }

    function fieldCfg(mode, a, grid, grad, selected, opts) {
      opts = opts || {};
      const measured = pointsOf(a);
      return {
        mode, grid, grad,
        colorMode: a.settings.colorMode,
        measured,
        selected,
        interactive: opts.interactive !== false,
        width: opts.width,
        height: opts.height,
        subtitle: `n = ${a.rows.length} · IDW 插值 · ${a.settings.gridW}×${a.settings.gridH}`,
        tooltipTitle: mode === 'gradient' ? '梯度读数' : '磁场读数',
        onSelect: opts.onSelect
      };
    }

    function renderAnalysis(a, mount) {
      if (!sel || sel.x < a.domain.xmin || sel.x > a.domain.xmax || sel.y < a.domain.ymin || sel.y > a.domain.ymax) {
        sel = { x: (a.domain.xmin + a.domain.xmax) / 2, y: (a.domain.ymin + a.domain.ymax) / 2 };
      }
      const st = a.stats;
      const warnings = a.warnings || [];
      mount.innerHTML = `
        <div class="stat-grid">
          ${U.statTile({ label: '有效扫描点', value: String(st.n), unit: '点', sub: `${a.settings.gridW}×${a.settings.gridH} 插值网格` })}
          ${U.statTile({ label: 'B 范围', value: `${U.fmt(st.Bmin, 1)} ~ ${U.fmt(st.Bmax, 1)}`, unit: 'mT', sub: `平均 |B| = ${U.fmt(st.Babsmean, 2)} mT` })}
          ${U.statTile({ label: '最大局部梯度', value: U.fmt(st.maxGrad, 2), unit: 'mT/cm', sub: '由测点局部平面拟合估计' })}
          ${U.statTile({ label: '单点相对不确定度中位数', value: U.fmt(a.medianRelU, 1), unit: '%', sub: '仅计读数分辨率与标定不确定度' })}
        </div>
        ${warnings.length ? `<div class="callout callout-warn">
          <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3l7.5 13h-15z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M10 8v4M10 14.4v.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
          <div><span class="callout-title">可视化提示</span><ul style="margin:4px 0 0 16px;padding:0">${warnings.map(w => `<li>${U.escapeHTML(w)}</li>`).join('')}</ul></div>
        </div>` : ''}
        <div class="field-toolbar" id="map-view-toolbar">
          <div class="field">
            <label for="map-color">色阶</label>
            <select id="map-color" class="mini-select">
              <option value="diverging" ${a.settings.colorMode === 'diverging' ? 'selected' : ''}>极性（红正 / 蓝负）</option>
              <option value="sequential" ${a.settings.colorMode === 'sequential' ? 'selected' : ''}>幅值（单色顺序）</option>
            </select>
          </div>
          <div class="field">
            <label for="map-axis">B–r 轴线</label>
            <select id="map-axis" class="mini-select">
              <option value="x" ${a.axis.which === 'x' ? 'selected' : ''}>沿 x 轴（y = 常数）</option>
              <option value="y" ${a.axis.which === 'y' ? 'selected' : ''}>沿 y 轴（x = 常数）</option>
            </select>
          </div>
          <div class="field">
            <label for="map-offset">轴线偏移</label>
            <div class="input-wrap has-suffix"><input id="map-offset" type="number" step="0.5" value="${U.escapeHTML(String(a.axis.offset))}"><span class="suffix">cm</span></div>
          </div>
          <div class="toolbar-note" id="map-axis-caption"></div>
        </div>
        <div class="field-grid">
          <div class="chart-card span-2">
            <div class="chart-head">
              <div><h3>二维磁场热图</h3><p>颜色编码 B 的正负与大小（幅值模式按 |B| 着色）；悬停读数，点击固定，聚焦后可用方向键微调。</p></div>
              <div class="chart-tools"><button type="button" class="btn btn-ghost btn-sm" data-dl-map="heat">下载 PNG</button></div>
            </div>
            <div class="chart-body flush">
              <div class="field-canvas-wrap">
                <canvas id="map-heat" tabindex="0" aria-label="二维磁场热图，可用方向键读取数值"></canvas>
                <div class="canvas-hint">悬停显示插值 B；点击固定标记；方向键移动读取点。</div>
              </div>
            </div>
          </div>
          <div class="chart-card">
            <div class="chart-head">
              <div><h3>等值线图</h3><p>零等值线加粗；标签为等值线对应的 B 值（mT）。</p></div>
              <div class="chart-tools"><button type="button" class="btn btn-ghost btn-sm" data-dl-map="contour">下载 PNG</button></div>
            </div>
            <div class="chart-body flush">
              <div class="field-canvas-wrap"><canvas id="map-contour" tabindex="0" aria-label="二维磁场等值线图"></canvas></div>
            </div>
          </div>
          <div class="chart-card">
            <div class="chart-head">
              <div><h3>梯度场</h3><p>箭头指向 B 增长最快的方向，长度与背景色表示梯度模。</p></div>
              <div class="chart-tools"><button type="button" class="btn btn-ghost btn-sm" data-dl-map="gradient">下载 PNG</button></div>
            </div>
            <div class="chart-body flush">
              <div class="field-canvas-wrap"><canvas id="map-gradient" tabindex="0" aria-label="磁场梯度图"></canvas></div>
            </div>
          </div>
          <div class="chart-card span-2">
            <div class="chart-head">
              <div><h3>轴线 B–r 曲线</h3><p>蓝线为插值场沿选定轴线的分布，橙点为邻近实测点。</p></div>
              <div class="chart-tools"><button type="button" class="btn btn-ghost btn-sm" data-dl-map="curve">下载 SVG</button></div>
            </div>
            <div class="chart-body"><div id="map-curve" class="chart-svg-wrap"></div></div>
            <p class="chart-note" id="map-curve-note"></p>
          </div>
        </div>
        <div class="field-readout" id="map-readout">
          <div class="readout-item"><span>读取点</span><em id="map-r-xy">—</em></div>
          <div class="sep"></div>
          <div class="readout-item"><span>插值 B</span><em id="map-r-b">—</em></div>
          <div class="sep"></div>
          <div class="readout-item"><span>最近实测</span><em id="map-r-near">—</em></div>
          <div class="sep"></div>
          <div class="readout-item"><span>梯度模</span><em id="map-r-grad">—</em></div>
          <div class="readout-actions">
            <button type="button" class="btn btn-ghost btn-sm" id="map-clear">清除选择</button>
          </div>
        </div>
        <details class="result-table-wrap" style="margin-top:16px">
          <summary style="padding:12px 15px;font-size:12px;font-weight:600;cursor:pointer">逐点 B 值（${a.rows.length} 行）</summary>
          <div class="table-scroll" style="max-height:320px">
            <table class="result-table">
              <thead><tr><th>#</th><th class="num">x / cm</th><th class="num">y / cm</th><th class="num">U / mV</th><th class="num">B / mT</th><th class="num">uC(B) / mT</th><th class="num">相对不确定度 / %</th></tr></thead>
              <tbody>${a.rows.map((r, i) => `<tr><td>${i + 1}</td><td class="num">${U.fmt(r.x, 2)}</td><td class="num">${U.fmt(r.y, 2)}</td><td class="num">${U.fmt(r.U, 2)}</td><td class="num">${U.fmt(r.B, 3)}</td><td class="num">${U.fmt(r.uB, 3)}</td><td class="num">${U.fmt(r.relU, 1)}</td></tr>`).join('')}</tbody>
            </table>
          </div>
        </details>`;

      const grid = getGrid(a);
      const grad = getGrad(a);
      const heat = mount.querySelector('#map-heat');
      const contour = mount.querySelector('#map-contour');
      const gradient = mount.querySelector('#map-gradient');

      function updateReadout() {
        const xEl = mount.querySelector('#map-r-xy');
        const bEl = mount.querySelector('#map-r-b');
        const nearEl = mount.querySelector('#map-r-near');
        const gradEl = mount.querySelector('#map-r-grad');
        if (!sel) {
          xEl.textContent = '点击图面选择';
          bEl.textContent = '—';
          nearEl.textContent = '—';
          gradEl.textContent = '—';
          return;
        }
        const val = P.bilinear(grid, sel.x, sel.y);
        const near = P.nearestPoint(pointsOf(a), sel.x, sel.y);
        xEl.textContent = `(${U.fmt(sel.x, 1)}, ${U.fmt(sel.y, 1)}) cm`;
        bEl.textContent = `${U.fmt(val, 2)} mT`;
        if (near) nearEl.textContent = `${U.fmt(near.point.z, 2)} mT · ${U.fmt(near.distance, 1)} cm`;
        // gradient nearest node
        let gi = 0, gj = 0;
        for (let i = 0; i < grid.nx; i++) if (Math.abs(grid.xs[i] - sel.x) < Math.abs(grid.xs[gi] - sel.x)) gi = i;
        for (let j = 0; j < grid.ny; j++) if (Math.abs(grid.ys[j] - sel.y) < Math.abs(grid.ys[gj] - sel.y)) gj = j;
        gradEl.textContent = `${U.fmt(grad.mag[gj][gi], 2)} mT/cm`;
      }

      function onSelect(p) {
        sel = { x: P.clamp(p.x, a.domain.xmin, a.domain.xmax), y: P.clamp(p.y, a.domain.ymin, a.domain.ymax) };
        renderMaps();
        updateReadout();
      }
      function renderMaps() {
        Charts.renderField(heat, fieldCfg('heatmap', a, grid, grad, sel, { onSelect }));
        Charts.renderField(contour, fieldCfg('contour', a, grid, grad, sel, { onSelect }));
        Charts.renderField(gradient, fieldCfg('gradient', a, grid, grad, sel, { onSelect }));
      }

      function renderAxisChart() {
        const cfg = axisConfig(a, grid);
        const host = mount.querySelector('#map-curve');
        Charts.axisCurve(host, {
          samples: cfg.samples,
          measured: cfg.measured,
          xTitle: cfg.which === 'x' ? 'x / cm' : 'y / cm',
          yTitle: 'B / mT',
          tLabel: cfg.which === 'x' ? 'x' : 'y',
          lineLabel: '插值 B',
          pointLabel: '邻近实测点',
          unit: 'mT',
          title: cfg.which === 'x' ? `沿 y = ${U.fmt(cfg.offset, 1)} cm 的 B–r` : `沿 x = ${U.fmt(cfg.offset, 1)} cm 的 B–r`,
          axisLabel: cfg.which === 'x' ? `y = ${U.fmt(cfg.offset, 1)} cm` : `x = ${U.fmt(cfg.offset, 1)} cm`
        });
        const note = mount.querySelector('#map-curve-note');
        const cap = mount.querySelector('#map-axis-caption');
        const text = cfg.which === 'x'
          ? `沿 x 方向采样，固定 y = ${U.fmt(cfg.offset, 1)} cm；邻近实测点 ${cfg.measured.length} 个（±${U.fmt(cfg.tol, 1)} cm）。`
          : `沿 y 方向采样，固定 x = ${U.fmt(cfg.offset, 1)} cm；邻近实测点 ${cfg.measured.length} 个（±${U.fmt(cfg.tol, 1)} cm）。`;
        if (note) note.textContent = text;
        if (cap) cap.textContent = cfg.which === 'x' ? `y = ${U.fmt(cfg.offset, 1)} cm` : `x = ${U.fmt(cfg.offset, 1)} cm`;
      }

      renderMaps();
      renderAxisChart();
      updateReadout();

      // view controls
      mount.querySelector('#map-color').addEventListener('change', e => {
        a.settings.colorMode = e.target.value;
        state.settings.colorMode = e.target.value;
        Store.touch('fieldmap-view');
        renderMaps();
      });
      mount.querySelector('#map-axis').addEventListener('change', e => {
        const which = e.target.value === 'y' ? 'y' : 'x';
        a.axis.which = which;
        state.settings.axis = which;
        const min = which === 'x' ? a.domain.ymin : a.domain.xmin;
        const max = which === 'x' ? a.domain.ymax : a.domain.xmax;
        a.axis.offset = P.clamp(a.axis.offset, min, max);
        state.settings.offset = String(a.axis.offset);
        const input = mount.querySelector('#map-offset');
        if (input) input.value = String(a.axis.offset);
        Store.touch('fieldmap-view');
        renderAxisChart();
      });
      const offsetInput = mount.querySelector('#map-offset');
      offsetInput.addEventListener('change', e => {
        const which = a.axis.which;
        const min = which === 'x' ? a.domain.ymin : a.domain.xmin;
        const max = which === 'x' ? a.domain.ymax : a.domain.xmax;
        let v = num(e.target.value);
        if (!Number.isFinite(v)) v = a.axis.offset;
        v = P.clamp(v, min, max);
        a.axis.offset = v;
        state.settings.offset = String(v);
        e.target.value = String(v);
        Store.touch('fieldmap-view');
        renderAxisChart();
      });
      mount.querySelector('#map-clear').addEventListener('click', () => {
        sel = null;
        renderMaps();
        updateReadout();
      });
      mount.querySelectorAll('[data-dl-map]').forEach(btn => {
        btn.addEventListener('click', () => {
          const kind = btn.dataset.dlMap;
          if (kind === 'heat') Charts.downloadPNG(heat, 'field-heatmap.png');
          if (kind === 'contour') Charts.downloadPNG(contour, 'field-contour.png');
          if (kind === 'gradient') Charts.downloadPNG(gradient, 'field-gradient.png');
          if (kind === 'curve') Charts.downloadSVG(mount.querySelector('#map-curve'), 'field-axis.svg');
        });
      });
    }

    function analyze() {
      const calib = getCalib();
      const resolution = num(state.resolution);
      if (!(resolution >= 0)) throw new Error('读数分辨率必须 ≥ 0');
      const nxRaw = Math.round(num(state.settings.gridW));
      const nyRaw = Math.round(num(state.settings.gridH));
      if (!(nxRaw >= 20 && nxRaw <= 140) || !(nyRaw >= 20 && nyRaw <= 140)) {
        throw new Error('插值网格宽/高应在 20–140 个节点之间');
      }
      const rows = [];
      const seen = new Set();
      let duplicates = 0;
      if (!(calib.S_mV_mT > 0)) throw new Error('灵敏度 S 必须为正数');
      for (const r of state.rows || []) {
        const xRaw = String(r.x).trim(), yRaw = String(r.y).trim(), uRaw = String(r.U).trim();
        if (xRaw === '' && yRaw === '' && uRaw === '') continue;
        const x = num(r.x), y = num(r.y), Uval = num(r.U);
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(Uval)) {
          throw new Error('扫描表中存在未填写完整或非数字的行');
        }
        if (uRaw === '') continue;
        const key = `${x.toFixed(6)},${y.toFixed(6)}`;
        if (seen.has(key)) duplicates++;
        seen.add(key);
        rows.push({ x, y, U: Uval, B: (Uval - calib.U0_mV) / calib.S_mV_mT });
      }
      if (rows.length < 6) throw new Error('至少需要 6 个有效扫描点（x、y、U 均完整）');
      const xsSet = new Set(rows.map(r => r.x.toFixed(4)));
      const ysSet = new Set(rows.map(r => r.y.toFixed(4)));
      if (xsSet.size < 3 || ysSet.size < 3) throw new Error('扫描点需要在 x、y 两个方向都有至少 3 个不同坐标');

      const domain = {
        xmin: Math.min.apply(null, rows.map(r => r.x)),
        xmax: Math.max.apply(null, rows.map(r => r.x)),
        ymin: Math.min.apply(null, rows.map(r => r.y)),
        ymax: Math.max.apply(null, rows.map(r => r.y))
      };
      const settings = {
        gridW: String(nxRaw), gridH: String(nyRaw),
        colorMode: state.settings.colorMode === 'sequential' ? 'sequential' : 'diverging',
        axis: state.settings.axis === 'y' ? 'y' : 'x',
        offset: num(state.settings.offset)
      };
      const which = settings.axis;
      const min = which === 'x' ? domain.ymin : domain.xmin;
      const max = which === 'x' ? domain.ymax : domain.xmax;
      if (!Number.isFinite(settings.offset)) settings.offset = 0;
      settings.offset = P.clamp(settings.offset, min, max);
      state.settings.offset = String(settings.offset);
      state.settings.axis = which;

      const grid = P.interpolateIDW(rows.map(r => ({ x: r.x, y: r.y, z: r.B })), { nx: nxRaw, ny: nyRaw, power: 2, neighbors: 16 });
      const grad = P.gradientFromPoints(rows.map(r => ({ x: r.x, y: r.y, z: r.B })), grid, { neighbors: 14 });
      const stats = {
        n: rows.length,
        Bmin: grid.min,
        Bmax: grid.max,
        Bmean: P.mean(rows.map(r => r.B)),
        Babsmean: P.mean(rows.map(r => Math.abs(r.B))),
        maxGrad: grad.maxMag
      };
      const uU = resolution / Math.sqrt(3);
      const uDelta = Math.hypot(uU, calib.uC_U0);
      const rels = [];
      rows.forEach(r => {
        const uB = Math.hypot(uDelta / calib.S_mV_mT, r.B * calib.uC_S / calib.S_mV_mT);
        r.uB = uB;
        r.relU = Math.abs(r.B) > 1e-9 ? uB / Math.abs(r.B) * 100 : NaN;
        if (Number.isFinite(r.relU) && r.relU < 1000) rels.push(r.relU);
      });
      const medianRelU = median(rels);
      const medianU = median(rows.map(r => r.uB));

      const warnings = [];
      if (rows.length < 120) warnings.push(`开题建议扫描 120–150 点；当前 ${rows.length} 点，图面细节可能不足。`);
      if (rows.length < 20) warnings.push('测点少于 20 个，插值图仅作示意。');
      if (nxRaw < 30 || nyRaw < 30) warnings.push('插值网格较粗，等值线与梯度会被明显平滑。');
      if (duplicates) warnings.push(`存在 ${duplicates} 个重复坐标点，平台会在插值前按坐标平均。`);
      if (stats.maxGrad < 0.05) warnings.push('最大局部梯度很小，磁场分布接近均匀；请检查磁铁位置或扫描区域。');
      if (medianRelU > 20) warnings.push(`单点 B 的相对不确定度中位数 ${U.fmt(medianRelU, 1)}% 偏高，建议增大信号或降低分辨率。`);

      return {
        module: 'fieldmap',
        source: state.useCalibration ? 'calibration' : 'manual',
        calib,
        resolution,
        rows,
        domain,
        stats,
        medianRelU,
        medianU,
        settings,
        axis: { which, offset: settings.offset },
        warnings
      };
    }

    function buildImages(a) {
      const grid = P.interpolateIDW(a.rows.map(r => ({ x: r.x, y: r.y, z: r.B })), {
        nx: Math.round(num(a.settings.gridW)), ny: Math.round(num(a.settings.gridH)), power: 2, neighbors: 16
      });
      const grad = P.gradientFromPoints(a.rows.map(r => ({ x: r.x, y: r.y, z: r.B })), grid, { neighbors: 14 });
      const measured = a.rows.map(r => ({ x: r.x, y: r.y, z: r.B }));
      const base = { grid, grad, colorMode: a.settings.colorMode, measured, selected: null, interactive: false, width: 960, height: 690 };
      const images = {};
      images.heatmap = Charts.fieldPNG(Object.assign({}, base, { mode: 'heatmap', subtitle: `n = ${a.rows.length} · 热图` }));
      images.contour = Charts.fieldPNG(Object.assign({}, base, { mode: 'contour', subtitle: `n = ${a.rows.length} · 等值线` }));
      images.gradient = Charts.fieldPNG(Object.assign({}, base, { mode: 'gradient', subtitle: `n = ${a.rows.length} · 梯度` }));
      // axis SVG
      const host = document.createElement('div');
      const cfg = axisConfig(a, grid);
      Charts.axisCurve(host, {
        samples: cfg.samples,
        measured: cfg.measured,
        xTitle: cfg.which === 'x' ? 'x / cm' : 'y / cm',
        yTitle: 'B / mT',
        tLabel: cfg.which === 'x' ? 'x' : 'y',
        lineLabel: '插值 B',
        pointLabel: '邻近实测点',
        unit: 'mT',
        title: cfg.which === 'x' ? `沿 y = ${U.fmt(cfg.offset, 1)} cm 的 B–r` : `沿 x = ${U.fmt(cfg.offset, 1)} cm 的 B–r`,
        axisLabel: cfg.which === 'x' ? `y = ${U.fmt(cfg.offset, 1)} cm` : `x = ${U.fmt(cfg.offset, 1)} cm`
      });
      images.curve = Charts.svgDataURI(host);
      return images;
    }

    function demoB(x, y) {
      return 25 * Math.exp(-(((x - 1) ** 2 + (y - 3.2) ** 2) / 8))
        - 25 * Math.exp(-(((x + 1) ** 2 + (y + 3.2) ** 2) / 8))
        + 6 * Math.exp(-(((x - 5) ** 2 + (y - 1.5) ** 2) / 3.9));
    }

    function demoRows(calib) {
      const rand = P.mulberry32(20261202);
      const rows = [];
      const seen = new Set();
      const push = (x, y) => {
        const key = `${x},${y}`;
        if (seen.has(key)) return;
        seen.add(key);
        const B = demoB(x, y);
        const Uval = calib.U0_mV + calib.S_mV_mT * B + (rand() - 0.5) * 0.28;
        rows.push({ x: String(x), y: String(y), U: Uval.toFixed(2) });
      };
      for (let y = -7; y <= 7; y += 2) for (let x = -10; x <= 10; x += 2) push(x, y);
      for (let y = -3; y <= 3; y += 1) for (let x = -4; x <= 4; x += 1) push(x, y);
      return rows;
    }

    function syncManualInputs() {
      ['S', 'U0', 'uSRel'].forEach(k => {
        const el = document.querySelector(`[data-bind="fieldmap.manual.${k}"]`);
        if (el) el.value = state.manual[k];
      });
    }

    function fillDemo() {
      let calib;
      const ca = Store.state.calibration.analysis;
      if (state.useCalibration && ca) {
        calib = { S_mV_mT: ca.sensitivity.mV_mT, U0_mV: ca.u0.mean };
      } else {
        state.useCalibration = false;
        state.manual.S = '10.10';
        state.manual.U0 = '2250.0';
        state.manual.uSRel = '1.0';
        syncManualInputs();
        updateSourceUI();
        calib = { S_mV_mT: 10.10, U0_mV: 2250 };
      }
      const rows = demoRows(calib);
      if (table) table.setRows(rows);
      else state.rows.splice(0, state.rows.length, ...rows);
      state.dataSource = 'demo';
      Store.touch('fieldmap-demo');
      updateStatus();
      U.toast(`已载入 ${rows.length} 个演示扫描点（非实测）`, 'info');
    }

    function openGridGenerator() {
      const body = document.createElement('div');
      body.innerHTML = `
        <p class="help-text">按矩形区域与步长生成 (x, y) 坐标行；U 留空，可随后填写或再次批量粘贴。磁铁中心建议放在原点。</p>
        <div class="form-grid" style="margin-top:14px">
          <div class="field"><label>x 最小值</label><div class="input-wrap has-suffix"><input type="number" value="-10" step="0.5" data-grid="xmin" data-autofocus><span class="suffix">cm</span></div></div>
          <div class="field"><label>x 最大值</label><div class="input-wrap has-suffix"><input type="number" value="10" step="0.5" data-grid="xmax"><span class="suffix">cm</span></div></div>
          <div class="field"><label>y 最小值</label><div class="input-wrap has-suffix"><input type="number" value="-7" step="0.5" data-grid="ymin"><span class="suffix">cm</span></div></div>
          <div class="field"><label>y 最大值</label><div class="input-wrap has-suffix"><input type="number" value="7" step="0.5" data-grid="ymax"><span class="suffix">cm</span></div></div>
          <div class="field"><label>步长</label><div class="input-wrap has-suffix"><input type="number" value="2" step="0.5" min="0.1" data-grid="step"><span class="suffix">cm</span></div></div>
        </div>
        <p class="paste-hint">预计 <strong data-grid-count>88</strong> 个点。较大的网格会生成很多行，请确认后再替换。</p>`;
      function generate() {
        const vals = {};
        body.querySelectorAll('[data-grid]').forEach(inp => { vals[inp.dataset.grid] = num(inp.value); });
        if (![vals.xmin, vals.xmax, vals.ymin, vals.ymax, vals.step].every(Number.isFinite)) throw new Error('请填写完整的数值范围与步长');
        if (!(vals.xmax > vals.xmin) || !(vals.ymax > vals.ymin)) throw new Error('最大值必须大于最小值');
        if (!(vals.step > 0)) throw new Error('步长必须为正数');
        const rows = [];
        for (let y = vals.ymin; y <= vals.ymax + 1e-9 && rows.length < 3000; y += vals.step) {
          for (let x = vals.xmin; x <= vals.xmax + 1e-9 && rows.length < 3000; x += vals.step) {
            rows.push({ x: Number(x.toFixed(3)).toString(), y: Number(y.toFixed(3)).toString(), U: '' });
          }
        }
        if (!rows.length) throw new Error('没有生成任何点');
        return rows;
      }
      const countEl = body.querySelector('[data-grid-count]');
      body.addEventListener('input', () => {
        try {
          const r = generate();
          countEl.textContent = String(r.length);
        } catch (e) { /* keep */ }
      });
      const m = U.modal({
        title: '生成坐标网格',
        eyebrow: 'SCAN GRID',
        body,
        actions: [
          { label: '取消', kind: 'ghost' },
          {
            label: '替换表格', kind: 'primary',
            onClick: close => {
              try {
                const rows = generate();
                table.setRows(rows);
                state.dataSource = 'manual';
                Store.touch('fieldmap-grid');
                updateStatus();
                U.toast(`已生成 ${rows.length} 个坐标行，请填写 U`, 'success');
                close();
              } catch (err) { U.toast(err.message || String(err), 'error'); return false; }
            }
          }
        ]
      });
      const append = document.createElement('button');
      append.className = 'btn btn-ghost';
      append.textContent = '追加到表格';
      append.addEventListener('click', () => {
        try {
          const rows = generate();
          if (!table) return;
          table.rows.push(...rows.map(r => Object.assign(table.blankRow(), r)));
          table.render();
          table.onChange(table.rows, { type: 'paste' });
          state.dataSource = 'manual';
          Store.touch('fieldmap-grid');
          updateStatus();
          U.toast(`已追加 ${rows.length} 个坐标行`, 'success');
          m.close();
        } catch (err) { U.toast(err.message || String(err), 'error'); }
      });
      m.footer.insertBefore(append, m.footer.querySelector('.btn-primary'));
    }

    updateSourceUI();
    updateStatus();

    const module = window.HallModule.create({
      key: 'fieldmap',
      emptyText: '录入至少 6 个 (x, y, U) 扫描点，或一键载入 131 点演示数据，然后点击“开始分析”。',
      inputs,
      analyze,
      renderAnalysis,
      buildImages,
      getCSV: a => window.HallReport.csv('fieldmap', a),
      successMessage: a => `磁场图已生成：${a.stats.n} 点，B ∈ [${U.fmt(a.stats.Bmin, 1)}, ${U.fmt(a.stats.Bmax, 1)}] mT`,
      batchSummary: a => `${a.stats.n} 点 · B ${U.fmt(a.stats.Bmin, 1)}~${U.fmt(a.stats.Bmax, 1)} mT · max|∇B| ${U.fmt(a.stats.maxGrad, 2)} mT/cm`,
      batchMetrics: [
        { key: 'n', label: '扫描点数', unit: '点', digits: 0, includeZero: true, description: '参与分析的完整 (x,y,U) 点数', get: a => a.stats.n },
        { key: 'Bmax', label: 'B 最大值', unit: 'mT', digits: 2, includeZero: false, description: '插值场的最大磁感应强度', get: a => a.stats.Bmax },
        { key: 'Babs', label: '平均 |B|', unit: 'mT', digits: 2, includeZero: false, description: '所有测点 |B| 的平均值', get: a => a.stats.Babsmean },
        { key: 'grad', label: '最大梯度', unit: 'mT/cm', digits: 2, includeZero: false, description: '局部平面拟合得到的最大梯度模', get: a => a.stats.maxGrad }
      ],
      onInput: (path) => {
        if (path.indexOf('fieldmap.useCalibration') === 0 || path.indexOf('fieldmap.manual') === 0) updateSourceUI();
        updateStatus();
      },
      onRefresh: updateStatus,
      onReady: () => {
        table = new U.EditableTable({
          root: document.getElementById('map-table'),
          rows: state.rows,
          columns: [
            { key: 'x', label: 'x 坐标', unit: 'cm', type: 'number', step: '0.5', placeholder: '-10' },
            { key: 'y', label: 'y 坐标', unit: 'cm', type: 'number', step: '0.5', placeholder: '-7' },
            { key: 'U', label: '输出电压 U', unit: 'mV', type: 'number', step: '0.1', placeholder: '2251.2' }
          ],
          emptyText: '暂无扫描点',
          examples: demoRows({ S_mV_mT: 10.10, U0_mV: 2250 }),
          exampleLabel: '载入演示数据（131 点）',
          onChange: (rows, meta) => {
            if (meta.type === 'example') state.dataSource = 'demo';
            else if (meta.type === 'replace' || meta.type === 'paste' || meta.type === 'clear') state.dataSource = 'manual';
            Store.touch('fieldmap-rows');
            updateStatus();
            module.ctx.refresh();
          }
        });
        const wrap = document.getElementById('map-table');
        wrap.insertAdjacentHTML('afterend', '<div class="btn-row" style="margin-top:10px"><button type="button" class="btn btn-ghost btn-sm" id="map-demo-all">一键载入 131 点演示数据</button><span class="muted" style="font-size:10.5px">按当前标定来源生成；演示数据不代表真实磁铁。</span></div>');
        document.getElementById('map-demo-all').addEventListener('click', fillDemo);
        document.getElementById('btn-grid-gen').addEventListener('click', openGridGenerator);
      }
    });
    module.init();
  });
})(window);

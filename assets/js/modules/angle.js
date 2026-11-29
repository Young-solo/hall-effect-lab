/* Module 02 — angular response (simulation) */
(function (window) {
  'use strict';
  const P = window.HallPhysics;
  const U = window.HallUI;
  const Store = window.Store;
  const Charts = window.HallCharts;

  function num(v) { return P.toNumber(v); }

  document.addEventListener('DOMContentLoaded', () => {
    const state = Store.state.angle;
    const statusChip = document.getElementById('ang-data-status');
    const useCalEl = document.getElementById('ang-use-cal');
    const u0Field = document.getElementById('ang-u0-field');
    const summaryBox = document.getElementById('ang-calib-summary');
    let table = null;

    if (typeof state.useCalibration === 'string') {
      state.useCalibration = state.useCalibration === 'true' || state.useCalibration === '1';
    }
    if (useCalEl) useCalEl.checked = !!state.useCalibration;
    state.dataSource = 'simulation';
    Store.touch('angle-source');

    function setSim() { state.dataSource = 'simulation'; }

    function inputs() {
      return {
        useCalibration: !!state.useCalibration,
        B: state.B, u0: state.u0, angleRes: state.angleRes,
        resolution: state.resolution, fieldRel: state.fieldRel, rows: state.rows
      };
    }

    function getU0Source() {
      if (state.useCalibration) {
        const ca = Store.state.calibration.analysis;
        if (!ca) throw new Error('模块一尚未完成标定分析。请先完成模块一，或取消勾选“使用模块一零点”并手工输入 U₀。');
        return {
          value: ca.u0.mean,
          uC: ca.u0.uC,
          source: 'calibration',
          sourceLabel: `模块一标定 · U₀ = ${U.fmt(ca.u0.mean, 2)} mV（n=${ca.u0.n}）`,
          calibration: ca
        };
      }
      const v = num(state.u0);
      if (!Number.isFinite(v)) throw new Error('手工输入的零点参考 U₀ 必须是数值');
      return {
        value: v,
        uC: Math.max(0, num(state.resolution) || 0) / Math.sqrt(3),
        source: 'manual',
        sourceLabel: `手工输入 · U₀ = ${U.fmt(v, 2)} mV`,
        calibration: null
      };
    }

    function updateSourceUI() {
      const use = !!state.useCalibration;
      if (useCalEl) useCalEl.checked = use;
      if (u0Field) u0Field.hidden = use;
      if (!summaryBox) return;
      if (!use) {
        summaryBox.className = 'callout callout-info';
        summaryBox.innerHTML = `<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 9v5M10 6.2v.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><div><span class="callout-title">当前使用手工零点</span>请在“固定条件与读数参数”中填写 U₀；角度拟合仍会自由估计截距，U₀ 仅作为零点对照与报告来源。</div>`;
        return;
      }
      const ca = Store.state.calibration.analysis;
      if (!ca) {
        summaryBox.className = 'callout callout-warn';
        summaryBox.innerHTML = `<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3l7.5 13h-15z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M10 8v4M10 14.4v.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg><div><span class="callout-title">模块一还没有标定结果</span>请先完成 <a href="calibration.html">模块一 · 传感器零点与标定</a>，或取消勾选后手工输入 U₀。</div>`;
        return;
      }
      summaryBox.className = 'callout callout-info';
      summaryBox.innerHTML = `<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10l4 4 8-9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><div><span class="callout-title">已引用模块一零点</span>
        U₀ = <strong>${U.fmt(ca.u0.mean, 2)} mV</strong> · uC = ${U.fmt(ca.u0.uC, 3)} mV · n = ${ca.u0.n} · 零点标准差 s = ${U.fmt(ca.u0.s, 3)} mV
        <br><span class="muted" style="font-size:10.5px">模块一 S = ${U.fmt(ca.sensitivity.mV_mT, 3)} mV/mT · ${ca.model.type === 'finite' ? '有限长修正' : '长螺线管近似'} · 标定数据：${ca.dataSource === 'demo' ? '演示数据' : '实测录入'}。角度模块只用 U₀，B 仍由本页输入。</span></div>`;
    }

    function updateStatus() {
      if (!statusChip) return;
      const n = (state.rows || []).filter(r => String(r.theta).trim() !== '' && String(r.U).trim() !== '').length;
      if (state.analysis) {
        const fresh = state.analysis.inputHash === Store.fingerprint(Object.assign({}, inputs(), { dataSource: 'simulation' }));
        statusChip.textContent = fresh ? `已分析 · ${n} 行` : '数据已变更 · 待重新分析';
        statusChip.className = 'chip ' + (fresh ? 'chip-green' : 'chip-amber');
      } else {
        statusChip.textContent = `${n} 行 · 未分析`;
        statusChip.className = 'chip chip-amber';
      }
    }

    function chartCfg(a) {
      return {
        points: a.averages.map(r => ({
          x: r.cos, y: r.Umean,
          title: `θ = ${U.fmt(r.theta, 0)}°`,
          aria: `θ ${U.fmt(r.theta, 0)}°，cos θ ${U.fmt(r.cos, 3)}，U ${U.fmt(r.Umean, 2)} mV`,
          extra: [
            { label: '重复次数', value: String(r.n) },
            { label: '标准差', value: `${U.fmt(r.s, 3)} mV` }
          ]
        })),
        fit: a.fit,
        xLabel: 'cos θ', xUnit: '', yLabel: 'U', yUnit: 'mV',
        xDigits: 3, yDigits: 2,
        pointName: '角度平均值', fitName: '线性拟合',
        title: '角度响应：U 对 cos θ',
        annotation: [
          '线性拟合',
          `m = ${U.fmt(a.fit.slope, 3)} mV`,
          `k = ${U.fmt(a.k.V_T, 3)} V/T`,
          `R² = ${U.fmt(a.fit.R2, 4)}`
        ]
      };
    }

    function renderAnalysis(a, mount) {
      const k = a.k;
      const pass = a.fit.R2 >= 0.98;
      const warnings = a.warnings || [];
      mount.innerHTML = `
        <div class="callout callout-sim">
          <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3l7.5 13h-15z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M10 8v4M10 14.4v.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
          <div><span class="callout-title">注：本模块数据由计算机仿真生成</span>用于验证传感器只对垂直分量敏感的理论特性；不代表实物测量结果。</div>
        </div>
        <div class="stat-grid">
          ${U.statTile({ label: '角度响应系数 k', value: U.fmt(k.V_T, 3), unit: 'V/T', sub: `= ${U.fmt(k.mV_G, 3)} mV/G` })}
          ${U.statTile({ label: '决定系数 R²', value: U.fmt(a.fit.R2, 4), sub: `<span class="pass-badge ${pass ? 'pass' : 'fail'}">${pass ? '达标' : '低于目标'} · 目标 > 0.98</span>`, tone: pass ? 'good' : 'warn' })}
          ${U.statTile({ label: '拟合零点 b', value: U.fmt(a.fit.intercept, 2), unit: 'mV', sub: `参考 U₀ = ${U.fmt(a.u0_ref, 2)} mV` })}
          ${U.statTile({ label: '数据量', value: `${a.averages.length}`, unit: '个角度', sub: `${a.rows.length} 行原始读数` })}
        </div>
        ${warnings.length ? `<div class="callout callout-warn">
          <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3l7.5 13h-15z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M10 8v4M10 14.4v.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
          <div><span class="callout-title">分析提示</span><ul style="margin:4px 0 0 16px;padding:0">${warnings.map(w => `<li>${U.escapeHTML(w)}</li>`).join('')}</ul></div>
        </div>` : ''}
        <div class="chart-card">
          <div class="chart-head">
            <div><h3>角度响应曲线 U–cos θ</h3><p>圆点为每个角度的平均值，橙线为最小二乘拟合。</p></div>
            <div class="chart-tools">
              <span class="chip chip-mono">k = ${U.fmt(k.V_T, 2)} V/T</span>
              <button type="button" class="btn btn-ghost btn-sm" data-dl-chart>下载 SVG</button>
            </div>
          </div>
          <div class="chart-body"><div id="ang-chart" class="chart-svg-wrap"></div></div>
          <p class="chart-note">拟合 U = b + m·cos θ；由 m = k·B 得 k = m/B = ${U.fmt(a.fit.slope, 3)} / ${U.fmt(a.B_mT, 3)} = ${U.fmt(k.V_T, 3)} V/T。</p>
        </div>
        <div class="result-layout">
          <div class="result-stack">
            <div class="result-table-wrap">
              <div class="result-table-head"><h3>拟合结果</h3><span>n = ${a.fit.n} 个角度</span></div>
              <table class="result-table">
                <thead><tr><th>项目</th><th class="num">数值</th><th>单位 / 说明</th></tr></thead>
                <tbody>
                  <tr class="row-strong"><td>斜率 m</td><td class="num">${U.fmt(a.fit.slope, 4)}</td><td>mV / (cos θ)</td></tr>
                  <tr><td>截距 b</td><td class="num">${U.fmt(a.fit.intercept, 3)}</td><td>mV</td></tr>
                  <tr><td>决定系数 R²</td><td class="num">${U.fmt(a.fit.R2, 5)}</td><td>—</td></tr>
                  <tr><td>斜率标准误</td><td class="num">${U.fmt(a.fit.seSlope, 4)}</td><td>mV / (cos θ)</td></tr>
                  <tr><td>残差标准差</td><td class="num">${U.fmt(a.fit.syx, 4)}</td><td>mV</td></tr>
                  <tr><td>平均绝对残差</td><td class="num">${U.fmt(a.fit.meanAbsResidual, 4)}</td><td>mV（绝对误差）</td></tr>
                  <tr><td>平均相对残差</td><td class="num">${U.fmt(a.fit.meanRelResidual, 3)}</td><td>%（|残差|/|U|）</td></tr>
                  <tr><td>角度响应系数 k</td><td class="num">${U.fmt(k.V_T, 4)}</td><td>V/T</td></tr>
                  <tr><td>角度响应系数 k</td><td class="num">${U.fmt(k.mV_G, 4)}</td><td>mV/G</td></tr>
                </tbody>
              </table>
            </div>
            <div class="result-table-wrap">
              <div class="result-table-head"><h3>不确定度</h3><span>k = 2 · 蒙特卡洛 B 类</span></div>
              <table class="result-table">
                <thead><tr><th>分量</th><th class="num">数值</th><th>来源</th></tr></thead>
                <tbody>
                  <tr><td>uA(k)</td><td class="num">${U.fmt(k.uA, 4)}</td><td>拟合斜率标准误除以 B</td></tr>
                  <tr><td>uB(k)</td><td class="num">${U.fmt(k.uB, 4)}</td><td>角度 + 电压分辨率、B 相对不确定度</td></tr>
                  <tr><td>uC(k)</td><td class="num">${U.fmt(k.uC, 4)}</td><td>V/T</td></tr>
                  <tr class="row-strong"><td>U(k=2)</td><td class="num">${U.fmt(k.expanded, 4)}</td><td>V/T</td></tr>
                </tbody>
              </table>
              <div class="result-note">B 类斜率不确定度由 400 次蒙特卡洛传播角度分辨率与电压分辨率得到（固定随机种子，结果可复现）。</div>
            </div>
            <div class="result-table-wrap">
              <div class="result-table-head"><h3>按角度平均</h3><span>原始 ${a.rows.length} 行</span></div>
              <table class="result-table">
                <thead><tr><th>θ / °</th><th class="num">cos θ</th><th class="num">U 平均 / mV</th><th class="num">s / mV</th><th class="num">拟合 / mV</th><th class="num">残差 / mV</th><th class="num">相对残差 / %</th><th class="num">n</th></tr></thead>
                <tbody>${a.averages.map(r => `<tr><td>${U.fmt(r.theta, 0)}</td><td class="num">${U.fmt(r.cos, 4)}</td><td class="num">${U.fmt(r.Umean, 2)}</td><td class="num">${U.fmt(r.s, 3)}</td><td class="num">${U.fmt(r.pred, 2)}</td><td class="num">${U.fmt(r.residual, 2)}</td><td class="num">${U.fmt(r.relResidualPct, 2)}</td><td class="num">${r.n}</td></tr>`).join('')}</tbody>
              </table>
            </div>
          </div>
          <div class="result-stack">
            <div class="conclusion-card">
              <h3><svg width="15" height="15" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10l4 4 8-9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>结论摘要</h3>
              <ul>
                <li>U 与 cos θ 的拟合斜率 m = <strong>${U.fmt(a.fit.slope, 3)} mV</strong>，R² = <strong>${U.fmt(a.fit.R2, 4)}</strong>。</li>
                <li>角度响应系数 k = <strong>${U.fmt(k.V_T, 3)} V/T</strong>（${U.fmt(k.mV_G, 3)} mV/G）。</li>
                <li>90° 预测输出 ${U.fmt(a.fit.intercept, 2)} mV，与零点 ${U.fmt(a.u0_ref, 2)} mV 相差 ${U.fmt(a.fit.intercept - a.u0_ref, 2)} mV。</li>
                <li>零点参考来源：<strong>${a.u0_source === 'calibration' ? '模块一标定结果' : '手工输入'}</strong>（U₀ = ${U.fmt(a.u0_ref, 2)} mV）。</li>
                <li>${pass ? '数据支持“输出只对磁场法向分量敏感”的理论预期。' : '线性度不足，建议检查角度设置与读数噪声。'}</li>
              </ul>
            </div>
            <div class="callout callout-sim" style="margin:0">
              <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3l7.5 13h-15z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M10 8v4M10 14.4v.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
              <div><span class="callout-title">数据性质</span>本模块为计算机仿真实验；结论用于理论验证，不当作实测数据引用。</div>
            </div>
          </div>
        </div>`;
      const host = mount.querySelector('#ang-chart');
      Charts.scatterFit(host, chartCfg(a));
      const dl = mount.querySelector('[data-dl-chart]');
      if (dl) dl.addEventListener('click', () => Charts.downloadSVG(host, 'angle-fit.svg'));
    }

    function analyze() {
      const B = num(state.B);
      const u0info = getU0Source();
      const u0ref = u0info.value;
      if (!(B > 0)) throw new Error('固定磁感应强度 B 必须为正数');
      const angleRes = num(state.angleRes);
      const resolution = num(state.resolution);
      const fieldRel = num(state.fieldRel);
      if (!(angleRes >= 0)) throw new Error('角度分辨率必须 ≥ 0');
      if (!(resolution >= 0)) throw new Error('电压分辨率必须 ≥ 0');
      if (!(fieldRel >= 0)) throw new Error('B 的相对不确定度必须 ≥ 0');

      const rows = [];
      for (const r of state.rows || []) {
        const tRaw = String(r.theta).trim(), uRaw = String(r.U).trim();
        if (tRaw === '' && uRaw === '') continue;
        const theta = num(r.theta), Uval = num(r.U);
        if (!Number.isFinite(theta) || !Number.isFinite(Uval)) {
          throw new Error('角度表中存在未填写完整或非数字的行');
        }
        if (theta < 0 || theta > 90) throw new Error('角度 θ 必须在 0°–90° 之间');
        rows.push({ theta, U: Uval });
      }
      if (rows.length < 3) throw new Error('至少需要 3 行角度—电压读数');
      const groups = new Map();
      rows.forEach(r => {
        const key = r.theta.toFixed(6);
        if (!groups.has(key)) groups.set(key, { theta: r.theta, values: [] });
        groups.get(key).values.push(r.U);
      });
      const averages = Array.from(groups.values()).map(g => ({
        theta: g.theta,
        cos: Math.cos(g.theta * Math.PI / 180),
        Umean: P.mean(g.values),
        s: P.sampleStdev(g.values),
        n: g.values.length
      })).sort((a, b) => a.theta - b.theta);
      if (averages.length < 3) throw new Error('至少需要 3 个不同角度');
      const fit = P.linearFit(averages.map(r => r.cos), averages.map(r => r.Umean));
      averages.forEach((r, i) => {
        r.pred = fit.fitted[i];
        r.residual = fit.residuals[i];
        r.relResidualPct = Math.abs(r.Umean) > 1e-12 ? Math.abs(r.residual) / Math.abs(r.Umean) * 100 : NaN;
      });
      const relResiduals = averages.map(r => r.relResidualPct).filter(Number.isFinite);
      fit.meanAbsResidual = P.mean(averages.map(r => Math.abs(r.residual)));
      fit.meanRelResidual = P.mean(relResiduals);
      fit.maxRelResidual = relResiduals.length ? Math.max.apply(null, relResiduals) : NaN;
      const k = fit.slope / B;
      const uA = Number.isFinite(fit.seSlope) ? Math.abs(fit.seSlope) / B : 0;
      const angleSigma = P.angleSlopeTypeB({
        thetasDeg: averages.map(r => r.theta),
        voltages: averages.map(r => r.Umean),
        angleResolutionDeg: angleRes,
        voltageResolution: resolution,
        trials: 400,
        seed: 20261129
      });
      const resSigma = P.slopeResolutionUncertainty(resolution, averages.map(r => r.cos));
      const uB = Math.hypot(angleSigma / B, resSigma / B, Math.abs(k) * fieldRel / 100);
      const uC = Math.hypot(uA, uB);

      const warnings = [];
      if (fit.n < 3) warnings.push('有效角度少于 3 个，无法可靠估计 A 类不确定度。');
      if (averages.length < 5) warnings.push('建议至少测量 5 个角度，以覆盖 0°–90° 的主要区间。');
      if (averages.some(r => r.n < 2)) warnings.push('部分角度只有 1 次读数，无法评估该角度的重复性；建议每个角度重复 3 次。');
      if (!averages.some(r => Math.abs(r.theta) < 1e-9)) warnings.push('缺少 0° 读数，建议补测以确定斜率上限。');
      if (!averages.some(r => Math.abs(r.theta - 90) < 1e-9)) warnings.push('缺少 90° 读数；该点用于检验输出是否回到零点。');
      if (fit.slope <= 0) warnings.push('拟合斜率为非正，请检查角度定义或传感器方向。');
      if (fit.R2 < 0.98) warnings.push(`R² = ${U.fmt(fit.R2, 4)}，低于预期指标 0.98。`);
      const bUnc = Math.hypot(Number.isFinite(fit.seIntercept) ? fit.seIntercept : 0, u0info.uC || resolution / Math.sqrt(3));
      if (Math.abs(fit.intercept - u0ref) > 2 * bUnc) {
        warnings.push(`拟合零点 ${U.fmt(fit.intercept, 2)} mV 与参考零点 ${U.fmt(u0ref, 2)} mV 相差较大（约 ${U.fmt(Math.abs(fit.intercept - u0ref) / (bUnc || 1), 1)} u）。`);
      }
      if (rows.length < averages.length * 2) warnings.push('原始读数行数接近角度数，重复测量较少；报告中会注明这一点。');

      return {
        module: 'angle',
        simulation: true,
        B_mT: B,
        B_rel: fieldRel,
        u0_ref: u0ref,
        u0_uC: u0info.uC,
        u0_source: u0info.source,
        u0_sourceLabel: u0info.sourceLabel,
        angleRes,
        resolution,
        rows,
        averages,
        fit,
        k: {
          V_T: k,
          mV_G: k / P.G_PER_MT,
          slope_mV: fit.slope,
          uA, uB, uC,
          expanded: 2 * uC,
          rel: k !== 0 ? uC / Math.abs(k) * 100 : NaN
        },
        warnings
      };
    }

    function buildImages(a) {
      const host = document.createElement('div');
      Charts.scatterFit(host, chartCfg(a));
      return { fit: Charts.svgDataURI(host) };
    }

    function demoRows(u0Override) {
      const rand = P.mulberry32(20261129);
      const B = num(state.B) || 4.2;
      let u0 = Number.isFinite(u0Override) ? u0Override : null;
      if (u0 === null) {
        try { u0 = getU0Source().value; } catch (e) { u0 = num(state.u0) || 2250; }
      }
      const k = 10.18; // mV/mT
      const rows = [];
      for (let deg = 0; deg <= 90; deg += 10) {
        for (let rep = 0; rep < 3; rep++) {
          const Uval = u0 + k * B * Math.cos(deg * Math.PI / 180) + (rand() - 0.5) * 0.42;
          rows.push({ theta: String(deg), U: Uval.toFixed(2) });
        }
      }
      return rows;
    }

    updateStatus();
    updateSourceUI();

    const module = window.HallModule.create({
      key: 'angle',
      emptyText: '在“数据录入”中填写固定磁场与 0°–90° 读数；零点可引用模块一或手工输入（或一键载入仿真数据），然后开始分析。',
      inputs,
      analyze,
      renderAnalysis,
      buildImages,
      getCSV: a => window.HallReport.csv('angle', a),
      successMessage: a => `角度拟合完成：k = ${U.fmt(a.k.V_T, 3)} V/T，R² = ${U.fmt(a.fit.R2, 4)}`,
      batchSummary: a => `k = ${U.fmt(a.k.V_T, 3)} V/T · R² = ${U.fmt(a.fit.R2, 4)}`,
      batchMetrics: [
        { key: 'k', label: '角度响应 k', unit: 'V/T', digits: 3, includeZero: false, description: '由 U–cos θ 斜率除以 B 得到', get: a => a.k.V_T },
        { key: 'R2', label: '决定系数 R²', unit: '', digits: 4, includeZero: false, target: { value: 0.98, label: '目标 0.98' }, description: 'U 对 cos θ 的线性程度', get: a => a.fit.R2 },
        { key: 'b', label: '拟合零点', unit: 'mV', digits: 2, includeZero: false, description: '拟合 U–cos θ 的截距', get: a => a.fit.intercept },
        { key: 'slope', label: '拟合斜率 m', unit: 'mV', digits: 3, includeZero: false, description: '每单位 cos θ 的电压变化', get: a => a.fit.slope }
      ],
      onInput: (path) => {
        if (path === 'angle.useCalibration') updateSourceUI();
        updateStatus();
      },
      onRefresh: updateStatus,
      onReady: () => {
        table = new U.EditableTable({
          root: document.getElementById('angle-table'),
          rows: state.rows,
          columns: [
            { key: 'theta', label: '角度 θ', unit: '°', type: 'number', step: '1', min: 0, max: 90, placeholder: '0' },
            { key: 'U', label: '输出电压 U', unit: 'mV', type: 'number', step: '0.1', placeholder: '2251.0' }
          ],
          emptyText: '暂无角度读数',
          examples: demoRows(),
          exampleLabel: '载入仿真数据',
          onChange: (rows, meta) => {
            setSim();
            Store.touch('angle-rows');
            updateStatus();
            module.ctx.refresh();
          }
        });
        const wrap = document.getElementById('angle-table');
        wrap.insertAdjacentHTML('afterend', '<div class="btn-row" style="margin-top:10px"><button type="button" class="btn btn-ghost btn-sm" id="ang-demo-all">一键载入 30 行仿真数据</button><span class="muted" style="font-size:10.5px">数据由平台生成，仅用于验证理论。</span></div>');
        document.getElementById('ang-demo-all').addEventListener('click', () => {
          let u0v;
          try {
            u0v = getU0Source().value;
          } catch (e) {
            state.useCalibration = false;
            state.u0 = '2250';
            if (useCalEl) useCalEl.checked = false;
            updateSourceUI();
            u0v = 2250;
          }
          table.setRows(demoRows(u0v));
          setSim();
          updateStatus();
          U.toast('已载入仿真数据：10 个角度 × 3 次重复', 'info');
        });
      }
    });
    module.init();
  });
})(window);

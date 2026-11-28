/* Module 01 — zero point & calibration */
(function (window) {
  'use strict';
  const P = window.HallPhysics;
  const U = window.HallUI;
  const Store = window.Store;
  const Charts = window.HallCharts;

  function num(v) { return P.toNumber(v); }

  document.addEventListener('DOMContentLoaded', () => {
    const state = Store.state.calibration;
    const statusChip = document.getElementById('cal-data-status');
    const modelBadge = document.getElementById('model-badge');
    const modelNote = document.getElementById('model-note');
    let u0Table = null;
    let calTable = null;

    function setSource(src) {
      state.dataSource = src;
      Store.touch('source');
    }

    function validRows() {
      const u0 = (state.u0Rows || []).filter(r => Number.isFinite(num(r.U)));
      const rows = (state.rows || []).filter(r => Number.isFinite(num(r.I)) && Number.isFinite(num(r.U)));
      return { u0, rows };
    }

    function updateStatus() {
      if (!statusChip) return;
      const v = validRows();
      if (state.analysis) {
        const fresh = state.analysis.inputHash === Store.fingerprint(Object.assign({}, inputs(), { dataSource: state.dataSource }));
        statusChip.textContent = fresh ? `已分析 · ${v.rows.length} 点` : `数据已变更 · 待重新分析`;
        statusChip.className = 'chip ' + (fresh ? 'chip-green' : 'chip-amber');
      } else {
        statusChip.textContent = `${v.rows.length} 个电流点 · 未分析`;
        statusChip.className = 'chip chip-mono';
      }
    }

    function inputs() {
      return {
        N: state.solenoid.N, L: state.solenoid.L, D: state.solenoid.D,
        resolution: state.resolution, fieldRel: state.fieldRel,
        u0Rows: state.u0Rows, rows: state.rows
      };
    }

    function updateModel() {
      const N = num(state.solenoid.N), L = num(state.solenoid.L), D = num(state.solenoid.D);
      if (!(N > 0 && L > 0 && D > 0) || !modelBadge) {
        if (modelBadge) modelBadge.innerHTML = '<span class="dot"></span><span>参数待填写</span>';
        if (modelNote) modelNote.textContent = '输入 N、L、D 后自动判断。';
        return;
      }
      const info = P.solenoidField({ N, Lcm: L, Dcm: D, I: 1 });
      const finite = info.model === 'finite';
      modelBadge.innerHTML = `<span class="dot"></span><span>${finite ? '有限长修正' : '长螺线管近似'}</span>`;
      modelNote.textContent = `L/D = ${info.LoverD.toFixed(2)}，${finite ? '采用 B = μ₀NI/√(D²+L²)' : '采用 B = μ₀(N/L)I'}；有限长/长管 = ${(info.correction * 100).toFixed(2)}%。`;
    }

    function chartCfg(a) {
      return {
        points: a.rows.map(r => ({
          x: r.B_mT, y: r.dU,
          title: `I = ${U.fmt(r.I, 2)} A`,
          aria: `B ${U.fmt(r.B_mT, 3)} mT，ΔU ${U.fmt(r.dU, 2)} mV`,
          extra: [
            { label: '线圈电流 I', value: `${U.fmt(r.I, 3)} A` },
            { label: '总电压 U', value: `${U.fmt(r.U, 2)} mV` }
          ]
        })),
        fit: a.fit,
        xLabel: 'B', xUnit: 'mT', yLabel: 'ΔU = U − U₀', yUnit: 'mV',
        xDigits: 3, yDigits: 2,
        pointName: '实测 ΔU', fitName: '最小二乘拟合',
        title: '标定曲线：ΔU 对 B',
        annotation: [
          '线性拟合',
          `S = ${U.fmt(a.sensitivity.mV_mT, 3)} mV/mT`,
          `R² = ${U.fmt(a.fit.R2, 4)}`,
          `n = ${a.fit.n}`
        ]
      };
    }

    function renderAnalysis(a, mount) {
      const s = a.sensitivity;
      const u0 = a.u0;
      const pass = a.fit.R2 >= 0.98;
      const warnings = a.warnings || [];
      mount.innerHTML = `
        <div class="stat-grid">
          ${U.statTile({ label: '灵敏度 S', value: U.fmt(s.V_T, 3), unit: 'V/T', sub: `= ${U.fmt(s.mV_G, 3)} mV/G = ${U.fmt(s.mV_mT, 2)} mV/mT` })}
          ${U.statTile({ label: '零点电压 U₀', value: U.fmt(u0.mean, 2), unit: 'mV', sub: `s = ${U.fmt(u0.s, 3)} mV · n = ${u0.n}` })}
          ${U.statTile({ label: '决定系数 R²', value: U.fmt(a.fit.R2, 4), sub: `<span class="pass-badge ${pass ? 'pass' : 'fail'}">${pass ? '达标' : '低于目标'} · 目标 > 0.98</span>`, tone: pass ? 'good' : 'warn' })}
          ${U.statTile({ label: '线性度', value: U.fmt(a.fit.linearityPct, 2), unit: '%', sub: `最大偏差 ${U.fmt(a.fit.nonlinearityPct, 2)}% FS` })}
        </div>
        ${warnings.length ? `<div class="callout callout-warn">
          <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3l7.5 13h-15z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M10 8v4M10 14.4v.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
          <div><span class="callout-title">分析提示</span><ul style="margin:4px 0 0 16px;padding:0">${warnings.map(w => `<li>${U.escapeHTML(w)}</li>`).join('')}</ul></div>
        </div>` : ''}
        <div class="chart-card">
          <div class="chart-head">
            <div><h3>标定曲线 ΔU–B</h3><p>圆点为实测值，橙线为最小二乘拟合；悬停查看逐点读数。</p></div>
            <div class="chart-tools">
              <span class="chip chip-mono">S = ${U.fmt(s.V_T, 2)} V/T</span>
              <button type="button" class="btn btn-ghost btn-sm" data-dl-chart>下载 SVG</button>
            </div>
          </div>
          <div class="chart-body"><div id="cal-chart" class="chart-svg-wrap"></div></div>
          <p class="chart-note">拟合模型 ΔU = S·B + b₀；截距 b₀ = ${U.fmt(a.fit.intercept, 2)} mV。B 由${a.model.type === 'finite' ? '有限长修正' : '长螺线管近似'}计算。</p>
        </div>
        <div class="result-layout">
          <div class="result-stack">
            <div class="result-table-wrap">
              <div class="result-table-head"><h3>拟合与灵敏度</h3><span>n = ${a.fit.n}</span></div>
              <table class="result-table">
                <thead><tr><th>项目</th><th class="num">数值</th><th>单位 / 说明</th></tr></thead>
                <tbody>
                  <tr class="row-strong"><td>灵敏度 S</td><td class="num">${U.fmt(s.mV_G, 3)}</td><td>mV/G</td></tr>
                  <tr><td>灵敏度 S</td><td class="num">${U.fmt(s.V_T, 3)}</td><td>V/T（数值等于 mV/mT）</td></tr>
                  <tr><td>拟合斜率 m</td><td class="num">${U.fmt(a.fit.slope, 3)}</td><td>mV/mT</td></tr>
                  <tr><td>拟合截距 b₀</td><td class="num">${U.fmt(a.fit.intercept, 2)}</td><td>mV</td></tr>
                  <tr><td>决定系数 R²</td><td class="num">${U.fmt(a.fit.R2, 5)}</td><td>—</td></tr>
                  <tr><td>斜率标准误</td><td class="num">${U.fmt(a.fit.seSlope, 4)}</td><td>mV/mT（A 类）</td></tr>
                  <tr><td>最大非线性偏差</td><td class="num">${U.fmt(a.fit.nonlinearityPct, 3)}</td><td>% FS</td></tr>
                  <tr><td>线性度</td><td class="num">${U.fmt(a.fit.linearityPct, 3)}</td><td>%</td></tr>
                  <tr><td>平均绝对残差</td><td class="num">${U.fmt(a.fit.meanAbsResidual, 3)}</td><td>mV（绝对误差）</td></tr>
                  <tr><td>平均相对残差</td><td class="num">${U.fmt(a.fit.meanRelResidual, 2)}</td><td>%（|残差|/|ΔU|）</td></tr>
                  <tr><td>最大相对残差</td><td class="num">${U.fmt(a.fit.maxRelResidual, 2)}</td><td>%</td></tr>
                </tbody>
              </table>
            </div>
            <div class="result-table-wrap">
              <div class="result-table-head"><h3>不确定度</h3><span>k = 2</span></div>
              <table class="result-table">
                <thead><tr><th>量</th><th class="num">uA</th><th class="num">uB</th><th class="num">uC</th><th class="num">U(k=2)</th><th>单位</th></tr></thead>
                <tbody>
                  <tr><td>U₀</td><td class="num">${U.fmt(u0.uA, 3)}</td><td class="num">${U.fmt(u0.uB, 3)}</td><td class="num">${U.fmt(u0.uC, 3)}</td><td class="num">${U.fmt(u0.expanded, 3)}</td><td>mV</td></tr>
                  <tr><td>S</td><td class="num">${U.fmt(s.uA, 3)}</td><td class="num">${U.fmt(s.uB, 3)}</td><td class="num">${U.fmt(s.uC, 3)}</td><td class="num">${U.fmt(s.expanded, 3)}</td><td>V/T</td></tr>
                </tbody>
              </table>
              <div class="result-note">uB 计入万用表分辨率与磁场模型相对不确定度 ${U.fmt(a.fieldRel, 2)}%；S 的 A 类不确定度取拟合斜率标准误。</div>
            </div>
            <details class="result-table-wrap">
              <summary style="padding:12px 15px;font-size:12px;font-weight:600;cursor:pointer">逐点计算值（B、ΔU、拟合值与残差）</summary>
              <table class="result-table">
                <thead><tr><th>I / A</th><th class="num">B / mT</th><th class="num">ΔU / mV</th><th class="num">拟合 / mV</th><th class="num">残差 / mV</th><th class="num">相对残差 / %</th></tr></thead>
                <tbody>${a.rows.map(r => `<tr><td>${U.fmt(r.I, 3)}</td><td class="num">${U.fmt(r.B_mT, 4)}</td><td class="num">${U.fmt(r.dU, 2)}</td><td class="num">${U.fmt(r.pred, 2)}</td><td class="num">${U.fmt(r.residual, 2)}</td><td class="num">${U.fmt(r.relResidualPct, 2)}</td></tr>`).join('')}</tbody>
              </table>
            </details>
          </div>
          <div class="result-stack">
            <div class="conclusion-card">
              <h3><svg width="15" height="15" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10l4 4 8-9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>结论摘要</h3>
              <ul>
                <li>零点 <strong>${U.fmt(u0.mean, 2)} ± ${U.fmt(u0.expanded, 2)} mV</strong>（k=2），重复性 s = ${U.fmt(u0.s, 3)} mV。</li>
                <li>灵敏度 <strong>${U.fmt(s.V_T, 3)} V/T</strong>，即 ${U.fmt(s.mV_G, 3)} mV/G。</li>
                <li>R² = <strong>${U.fmt(a.fit.R2, 4)}</strong>，${pass ? '达到 R² > 0.98 的预期指标。' : '未达到 R² > 0.98，建议检查数据质量。'}</li>
                <li>本组 L/D = ${U.fmt(a.model.LoverD, 2)}，采用${a.model.type === 'finite' ? '有限长修正' : '长螺线管近似'}模型。</li>
                <li>标定曲线已可用于模块三与模块五的磁场换算。</li>
              </ul>
            </div>
            <div class="result-table-wrap">
              <div class="result-table-head"><h3>模型与条件</h3></div>
              <table class="result-table">
                <tbody>
                  <tr><td>螺线管 N / L / D</td><td class="num">${U.fmt(a.solenoid.N, 0)} 匝 · ${U.fmt(a.solenoid.Lcm, 1)} cm · ${U.fmt(a.solenoid.Dcm, 1)} cm</td></tr>
                  <tr><td>磁场模型</td><td>${a.model.type === 'finite' ? '有限长中心场修正' : '长螺线管近似'}</td></tr>
                  <tr><td>模型修正因子</td><td class="num">${U.fmt(a.model.correction, 5)}</td></tr>
                  <tr><td>数据来源</td><td>${a.dataSource === 'demo' ? '演示数据' : '实测录入'}</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>`;

      const chartHost = mount.querySelector('#cal-chart');
      Charts.scatterFit(chartHost, chartCfg(a));
      const dl = mount.querySelector('[data-dl-chart]');
      if (dl) dl.addEventListener('click', () => Charts.downloadSVG(chartHost, 'calibration-fit.svg'));
    }

    function analyze() {
      const N = num(state.solenoid.N), L = num(state.solenoid.L), D = num(state.solenoid.D);
      if (!(N > 0)) throw new Error('匝数 N 必须为正数');
      if (!(L > 0) || !(D > 0)) throw new Error('螺线管长度 L 与直径 D 必须为正数');
      const resolution = num(state.resolution);
      if (!(resolution >= 0)) throw new Error('万用表分辨率必须 ≥ 0');
      const fieldRel = num(state.fieldRel);
      if (!(fieldRel >= 0)) throw new Error('磁场模型相对不确定度必须 ≥ 0');

      const u0vals = (state.u0Rows || []).map(r => num(r.U)).filter(Number.isFinite);
      if (!u0vals.length) throw new Error('请至少录入 1 次零点电压 U₀');
      const u0 = P.uncertainty(u0vals, resolution);

      const rows = [];
      const warnings = [];
      for (const r of state.rows || []) {
        const I = num(r.I), Uval = num(r.U);
        if (String(r.I).trim() === '' && String(r.U).trim() === '') continue;
        if (!Number.isFinite(I) || !Number.isFinite(Uval)) {
          throw new Error('标定表中存在未填写完整或非数字的行，请检查');
        }
        if (I < 0) throw new Error('电流 I 不能为负值');
        const info = P.solenoidField({ N, Lcm: L, Dcm: D, I });
        const dU = Uval - u0.mean;
        rows.push({ I, U: Uval, B_mT: info.B_mT, B_G: info.B_G, dU });
      }
      if (rows.length < 2) throw new Error('至少需要 2 组有效电流—电压数据');
      const distinctI = new Set(rows.map(r => r.I.toFixed(6))).size;
      if (distinctI < 2) throw new Error('至少需要 2 个不同的电流值');
      if (rows.length < 3) warnings.push('有效标定点少于 3 个，无法可靠估计拟合斜率的 A 类不确定度。');
      if (u0vals.length < 3) warnings.push('零点重复读数少于 3 次，A 类不确定度可能不可靠。');
      if (u0vals.length < 5) warnings.push('建议按实验方案完成 5 次零点重复测量。');

      const modelInfo = P.solenoidField({ N, Lcm: L, Dcm: D, I: 1 });
      const fit = P.linearFit(rows.map(r => r.B_mT), rows.map(r => r.dU));
      rows.forEach((r, i) => {
        r.pred = fit.fitted[i];
        r.residual = fit.residuals[i];
        r.relResidualPct = Math.abs(r.dU) > 1e-12 ? Math.abs(r.residual) / Math.abs(r.dU) * 100 : NaN;
      });
      const absResiduals = rows.map(r => Math.abs(r.residual));
      const relResiduals = rows.map(r => r.relResidualPct).filter(Number.isFinite);
      fit.meanAbsResidual = P.mean(absResiduals);
      fit.meanRelResidual = P.mean(relResiduals);
      fit.maxRelResidual = relResiduals.length ? Math.max.apply(null, relResiduals) : NaN;

      const uA = Number.isFinite(fit.seSlope) ? Math.abs(fit.seSlope) : 0;
      const uBres = P.slopeResolutionUncertainty(resolution, rows.map(r => r.B_mT));
      const uBfield = Math.abs(fit.slope) * Math.max(0, fieldRel) / 100;
      const uB = Math.hypot(uBres, uBfield);
      const uC = Math.hypot(uA, uB);
      const sensitivity = {
        mV_mT: fit.slope,
        mV_G: fit.slope / P.G_PER_MT,
        V_T: fit.slope,
        uA, uB, uC,
        expanded: 2 * uC,
        rel: fit.slope !== 0 ? uC / Math.abs(fit.slope) * 100 : NaN
      };
      if (fit.slope <= 0) warnings.push('拟合斜率为非正，请检查传感器方向或接线极性。');
      if (fit.R2 < 0.98) warnings.push(`R² = ${U.fmt(fit.R2, 4)}，低于预期指标 0.98；建议检查读数稳定性与布点。`);
      if (fit.linearityPct < 95) warnings.push(`线性度 ${U.fmt(fit.linearityPct, 2)}% 偏低，最大残差达 ${U.fmt(fit.nonlinearityPct, 2)}% FS。`);
      if (Math.abs(fit.intercept) > Math.max(u0.expanded, resolution) * 2) {
        warnings.push(`拟合截距 ${U.fmt(fit.intercept, 2)} mV 与 0 的偏离较大，可能存在零点漂移或系统误差。`);
      }

      return {
        module: 'calibration',
        solenoid: { N, Lcm: L, Dcm: D },
        model: {
          type: modelInfo.model,
          label: modelInfo.model === 'finite' ? '有限长修正' : '长螺线管近似',
          LoverD: modelInfo.LoverD,
          correction: modelInfo.correction,
          threshold: modelInfo.threshold
        },
        resolution,
        fieldRel,
        u0Readings: u0vals,
        u0,
        rows,
        fit,
        sensitivity,
        warnings
      };
    }

    function buildImages(a) {
      const host = document.createElement('div');
      Charts.scatterFit(host, chartCfg(a));
      return { fit: Charts.svgDataURI(host) };
    }

    function demoData() {
      const rand = P.mulberry32(20261128);
      const N = num(state.solenoid.N) || 500;
      const L = num(state.solenoid.L) || 15;
      const D = num(state.solenoid.D) || 2.5;
      const S = 10.12; // mV/mT = 1.012 mV/G
      const base = 2250.0;
      const u0Rows = [2249.8, 2250.3, 2249.9, 2250.2, 2250.1].map(v => ({ U: (v + (rand() - .5) * .12).toFixed(2) }));
      const rows = [];
      for (let i = 1; i <= 10; i++) {
        const I = i / 10;
        const B = P.solenoidField({ N, Lcm: L, Dcm: D, I }).B_mT;
        const Uval = base + S * B + (rand() - .5) * .22;
        rows.push({ I: I.toFixed(2), U: Uval.toFixed(2) });
      }
      return { u0Rows, rows };
    }

    function fillDemo() {
      const demo = demoData();
      if (u0Table) u0Table.setRows(demo.u0Rows);
      if (calTable) calTable.setRows(demo.rows);
      setSource('demo');
      updateStatus();
      U.toast('已载入演示数据（非实测），可直接开始分析', 'info');
    }

    updateModel();
    updateStatus();

    const module = window.HallModule.create({
      key: 'calibration',
      emptyText: '在“数据录入”中填写螺线管参数、5 次零点读数和至少 2 组电流—电压，然后点击“开始分析”。',
      inputs,
      analyze,
      renderAnalysis,
      buildImages,
      getCSV: a => window.HallReport.csv('calibration', a),
      successMessage: a => `标定完成：S = ${U.fmt(a.sensitivity.mV_G, 3)} mV/G，R² = ${U.fmt(a.fit.R2, 4)}`,
      batchSummary: a => `S = ${U.fmt(a.sensitivity.mV_G, 2)} mV/G · R² = ${U.fmt(a.fit.R2, 4)}`,
      batchMetrics: [
        { key: 'S_V_T', label: '灵敏度 S', unit: 'V/T', digits: 3, includeZero: false, description: '各次标定得到的电压—磁场斜率', get: a => a.sensitivity.V_T },
        { key: 'R2', label: '决定系数 R²', unit: '', digits: 4, includeZero: false, target: { value: 0.98, label: '目标 0.98' }, description: '越接近 1 表示线性越好', get: a => a.fit.R2 },
        { key: 'linearity', label: '线性度', unit: '%', digits: 2, includeZero: false, description: '100 − 最大残差/满量程 ×100', get: a => a.fit.linearityPct },
        { key: 'u0std', label: '零点标准差', unit: 'mV', digits: 3, includeZero: true, description: '重复测量 U₀ 的样本标准差', get: a => a.u0.s }
      ],
      onInput: (path) => {
        if (path.indexOf('calibration.solenoid') === 0) updateModel();
        updateStatus();
      },
      onRefresh: updateStatus,
      onReady: () => {
        u0Table = new U.EditableTable({
          root: document.getElementById('u0-table'),
          rows: state.u0Rows,
          columns: [{ key: 'U', label: '零点电压 U₀', unit: 'mV', type: 'number', step: '0.1', placeholder: '2250.0' }],
          emptyText: '暂无零点读数',
          examples: demoData().u0Rows,
          exampleLabel: '载入演示读数',
          onChange: (rows, meta) => {
            if (meta.type === 'example') setSource('demo');
            else if (meta.type === 'replace' || meta.type === 'paste' || meta.type === 'clear') setSource('manual');
            Store.touch('cal-u0');
            updateStatus();
            module.ctx.refresh();
          }
        });
        calTable = new U.EditableTable({
          root: document.getElementById('cal-table'),
          rows: state.rows,
          columns: [
            { key: 'I', label: '电流 I', unit: 'A', type: 'number', step: '0.1', min: 0, placeholder: '0.10' },
            { key: 'U', label: '输出电压 U', unit: 'mV', type: 'number', step: '0.1', placeholder: '2291.3' }
          ],
          emptyText: '暂无标定数据',
          examples: demoData().rows,
          exampleLabel: '载入演示数据',
          onChange: (rows, meta) => {
            if (meta.type === 'example') setSource('demo');
            else if (meta.type === 'replace' || meta.type === 'paste' || meta.type === 'clear') setSource('manual');
            Store.touch('cal-rows');
            updateStatus();
            module.ctx.refresh();
          }
        });
        const note = document.getElementById('model-note');
        note.insertAdjacentHTML('afterend', ' <button type="button" class="btn btn-ghost btn-sm" id="cal-demo-all" style="margin-left:6px">一键载入演示数据</button>');
        document.getElementById('cal-demo-all').addEventListener('click', fillDemo);
      }
    });
    module.init();
  });
})(window);

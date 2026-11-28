/* Module 03 — non-contact current measurement */
(function (window) {
  'use strict';
  const P = window.HallPhysics;
  const U = window.HallUI;
  const Store = window.Store;
  const Charts = window.HallCharts;

  function num(v) { return P.toNumber(v); }

  document.addEventListener('DOMContentLoaded', () => {
    const state = Store.state.current;
    const statusChip = document.getElementById('cur-data-status');
    const useCalEl = document.getElementById('cur-use-cal');
    const manualBox = document.getElementById('manual-calib');
    const summaryBox = document.getElementById('calib-summary');
    let table = null;

    if (typeof state.useCalibration === 'string') {
      state.useCalibration = state.useCalibration === 'true' || state.useCalibration === '1';
    }
    if (useCalEl) useCalEl.checked = !!state.useCalibration;

    function inputs() {
      return {
        useCalibration: !!state.useCalibration,
        manual: state.manual,
        resolution: state.resolution,
        rows: state.rows
      };
    }
    function updateStatus() {
      if (!statusChip) return;
      const n = (state.rows || []).filter(r => String(r.Istd).trim() !== '' && String(r.U).trim() !== '').length;
      if (state.analysis) {
        const fresh = state.analysis.inputHash === Store.fingerprint(Object.assign({}, inputs(), { dataSource: state.dataSource }));
        statusChip.textContent = fresh ? `已分析 · ${n} 点` : '数据已变更 · 待重新分析';
        statusChip.className = 'chip ' + (fresh ? 'chip-green' : 'chip-amber');
      } else {
        statusChip.textContent = `${n} 个电流点 · 未分析`;
        statusChip.className = 'chip chip-aqua';
      }
    }

    function getCalib() {
      const resolution = num(state.resolution);
      if (state.useCalibration) {
        const ca = Store.state.calibration.analysis;
        if (!ca) throw new Error('模块一尚未完成标定分析。请先完成模块一，或取消勾选并手工输入 S 与 U₀。');
        return {
          S_mV_mT: ca.sensitivity.mV_mT,
          U0_mV: ca.u0.mean,
          N: ca.solenoid.N,
          L_cm: ca.solenoid.Lcm,
          D_cm: ca.solenoid.Dcm,
          uA_S: ca.sensitivity.uA,
          uB_S: ca.sensitivity.uB,
          uA_U0: ca.u0.uA,
          uB_U0: ca.u0.uB,
          sourceLabel: `模块一标定 · S = ${U.fmt(ca.sensitivity.mV_mT, 3)} mV/mT，U₀ = ${U.fmt(ca.u0.mean, 2)} mV`,
          model: ca.model,
          calibDataSource: ca.dataSource
        };
      }
      const S = num(state.manual.S), U0 = num(state.manual.U0), N = num(state.manual.N);
      const L = num(state.manual.L), D = num(state.manual.D);
      const uSRel = num(state.manual.uSRel), uLRes = num(state.manual.uLRes);
      if (!(S > 0)) throw new Error('手工输入的灵敏度 S 必须为正数');
      if (!Number.isFinite(U0)) throw new Error('手工输入的零点 U₀ 必须是数值');
      if (!(N > 0)) throw new Error('匝数 N 必须为正数');
      if (!(L > 0) || !(D > 0)) throw new Error('螺线管 L、D 必须为正数');
      if (!(uSRel >= 0)) throw new Error('S 的相对不确定度必须 ≥ 0');
      if (!(uLRes >= 0)) throw new Error('长度测量分辨率必须 ≥ 0');
      return {
        S_mV_mT: S,
        U0_mV: U0,
        N, L_cm: L, D_cm: D,
        uA_S: 0,
        uB_S: Math.abs(S) * uSRel / 100,
        uA_U0: 0,
        uB_U0: resolution / Math.sqrt(3),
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
        summaryBox.innerHTML = `<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 9v5M10 6.2v.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><div><span class="callout-title">当前使用手工标定参数</span>请在下方填写 S、U₀、N、L、D，不确定度会按给定相对值与分辨率估计。</div>`;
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
        S = <strong>${U.fmt(ca.sensitivity.mV_mT, 3)} mV/mT</strong> · U₀ = <strong>${U.fmt(ca.u0.mean, 2)} mV</strong> · N = ${U.fmt(ca.solenoid.N, 0)} · L = ${U.fmt(ca.solenoid.Lcm, 2)} cm · D = ${U.fmt(ca.solenoid.Dcm, 2)} cm
        <br><span class="muted" style="font-size:10.5px">模型：${ca.model.type === 'finite' ? '有限长修正' : '长螺线管近似'} · 标定数据：${ca.dataSource === 'demo' ? '演示数据' : '实测录入'} · 分析于 ${U.escapeHTML(U.relativeTime(ca.generatedAt))}</span></div>`;
    }

    function fitCfg(a) {
      return {
        points: a.rows.map(r => ({
          x: r.Istd, y: r.Icalc,
          title: `I标准 = ${U.fmt(r.Istd, 2)} A`,
          aria: `标准 ${U.fmt(r.Istd, 3)} A，反推 ${U.fmt(r.Icalc, 3)} A`,
          extra: [
            { label: '相对误差', value: `${U.fmt(r.relErr, 2)}%` },
            { label: 'B', value: `${U.fmt(r.B_mT, 3)} mT` }
          ]
        })),
        fit: { slope: a.summary.fitSlope, intercept: a.summary.fitIntercept, R2: a.summary.R2 },
        ideal: { slope: 1, intercept: 0, label: '理想 I反推 = I标准' },
        xLabel: 'I标准', xUnit: 'A', yLabel: 'I反推', yUnit: 'A',
        xDigits: 3, yDigits: 3,
        pointName: '反推点', fitName: '线性拟合',
        title: '反推电流与标准电流',
        annotation: [
          '反推线性拟合',
          `斜率 = ${U.fmt(a.summary.fitSlope, 4)}`,
          `平均相对误差 = ${U.fmt(a.summary.meanRel, 2)}%`,
          `R² = ${U.fmt(a.summary.R2, 4)}`
        ]
      };
    }
    function barCfg(a) {
      return {
        categories: a.rows.map(r => `I=${U.fmt(r.Istd, 2)}A`),
        values: a.rows.map(r => r.relErr),
        unit: '%',
        valueLabel: '相对误差',
        title: '各电流点的相对误差',
        yTitle: '相对误差 / %',
        valueFmt: v => U.fmt(v, 2),
        target: { value: 10, label: '目标 < 10%' }
      };
    }

    function renderAnalysis(a, mount) {
      const s = a.summary;
      const pass = s.meanRel < 10;
      const warnings = a.warnings || [];
      mount.innerHTML = `
        <div class="stat-grid">
          ${U.statTile({ label: '平均相对误差', value: U.fmt(s.meanRel, 2), unit: '%', sub: `<span class="pass-badge ${pass ? 'pass' : 'fail'}">${pass ? '达标' : '未达标'} · 目标 < 10%</span>`, tone: pass ? 'good' : 'bad' })}
          ${U.statTile({ label: '最大相对误差', value: U.fmt(s.maxRel, 2), unit: '%', sub: `平均绝对误差 ${U.fmt(s.meanAbsErr, 4)} A`, tone: s.maxRel < 10 ? 'good' : 'warn' })}
          ${U.statTile({ label: '拟合斜率', value: U.fmt(s.fitSlope, 4), sub: `理想值 1 · 截距 ${U.fmt(s.fitIntercept, 4)} A` })}
          ${U.statTile({ label: '均方根误差', value: U.fmt(s.rmse, 4), unit: 'A', sub: `平均 uC = ${U.fmt(s.meanU, 4)} A` })}
        </div>
        ${warnings.length ? `<div class="callout callout-warn">
          <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3l7.5 13h-15z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M10 8v4M10 14.4v.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
          <div><span class="callout-title">分析提示</span><ul style="margin:4px 0 0 16px;padding:0">${warnings.map(w => `<li>${U.escapeHTML(w)}</li>`).join('')}</ul></div>
        </div>` : ''}
        ${a.finiteBias ? `<div class="callout callout-info">
          <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 9v5M10 6.2v.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
          <div><span class="callout-title">模型不一致带来的系统偏差</span>模块一用有限长修正计算 B，本模块按长螺线管公式反演 I；预期反推电流约偏低 <strong>${U.fmt(a.finiteBias.pct, 2)}%</strong>。拟合斜率略小于 1 与该偏差方向一致。</div>
        </div>` : ''}
        <div class="chart-card">
          <div class="chart-head">
            <div><h3>反推电流 vs 标准电流</h3><p>蓝点为逐点反推值；橙线为线性拟合，灰虚线为理想斜率 1。</p></div>
            <div class="chart-tools">
              <span class="chip chip-mono">误差 ${U.fmt(s.meanRel, 2)}%</span>
              <button type="button" class="btn btn-ghost btn-sm" data-dl-fit>下载 SVG</button>
            </div>
          </div>
          <div class="chart-body"><div id="cur-fit" class="chart-svg-wrap"></div></div>
          <p class="chart-note">斜率越接近 1、截距越接近 0，说明标定—反演链路越一致。平均扩展不确定度 ${U.fmt(s.meanExpanded, 4)} A（k=2）。</p>
        </div>
        <div class="chart-card">
          <div class="chart-head">
            <div><h3>逐点相对误差</h3><p>红色虚线为 10% 目标；小电流点的相对误差通常更大。</p></div>
            <div class="chart-tools">
              <button type="button" class="btn btn-ghost btn-sm" data-dl-bars>下载 SVG</button>
            </div>
          </div>
          <div class="chart-body"><div id="cur-bars" class="chart-svg-wrap"></div></div>
        </div>
        <div class="result-layout">
          <div class="result-stack">
            <div class="result-table-wrap">
              <div class="result-table-head"><h3>逐点反演与误差</h3><span>n = ${s.n}</span></div>
              <div class="table-scroll" style="max-height:none">
                <table class="result-table">
                  <thead><tr><th>I标准 / A</th><th class="num">U / mV</th><th class="num">B / mT</th><th class="num">I反推 / A</th><th class="num">相对误差</th><th class="num">uC / A</th><th class="num">U95 / A</th></tr></thead>
                  <tbody>${a.rows.map(r => `<tr><td>${U.fmt(r.Istd, 3)}</td><td class="num">${U.fmt(r.U, 2)}</td><td class="num">${U.fmt(r.B_mT, 3)}</td><td class="num">${U.fmt(r.Icalc, 3)}</td><td class="num">${U.fmt(r.relErr, 2)}%</td><td class="num">${U.fmt(r.uC, 4)}</td><td class="num">${U.fmt(r.expanded, 4)}</td></tr>`).join('')}</tbody>
                </table>
              </div>
            </div>
            <div class="result-table-wrap">
              <div class="result-table-head"><h3>汇总指标</h3><span>标定来源：${a.source === 'calibration' ? '模块一' : '手工'}</span></div>
              <table class="result-table">
                <thead><tr><th>指标</th><th class="num">数值</th><th>单位</th></tr></thead>
                <tbody>
                  <tr><td>平均绝对误差</td><td class="num">${U.fmt(s.meanAbsErr, 4)}</td><td>A</td></tr>
                  <tr><td>平均相对误差</td><td class="num">${U.fmt(s.meanRel, 3)}</td><td>%</td></tr>
                  <tr><td>最大相对误差</td><td class="num">${U.fmt(s.maxRel, 3)}</td><td>%</td></tr>
                  <tr><td>RMSE</td><td class="num">${U.fmt(s.rmse, 4)}</td><td>A</td></tr>
                  <tr><td>拟合斜率</td><td class="num">${U.fmt(s.fitSlope, 4)}</td><td>—</td></tr>
                  <tr><td>拟合截距</td><td class="num">${U.fmt(s.fitIntercept, 4)}</td><td>A</td></tr>
                  <tr><td>决定系数 R²</td><td class="num">${U.fmt(s.R2, 5)}</td><td>—</td></tr>
                </tbody>
              </table>
              <div class="result-note">不确定度传播：uC(I)/I = √[(uS/S)² + (uΔU/ΔU)² + (uL/L)²]，其中 uΔU² = uU² + uU0²。</div>
            </div>
          </div>
          <div class="result-stack">
            <div class="conclusion-card">
              <h3><svg width="15" height="15" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10l4 4 8-9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>结论摘要</h3>
              <ul>
                <li>平均相对误差 <strong>${U.fmt(s.meanRel, 2)}%</strong>，最大 ${U.fmt(s.maxRel, 2)}%，${pass ? '满足 < 10% 的预期指标。' : '未满足 < 10% 的预期指标。'}</li>
                <li>拟合斜率 <strong>${U.fmt(s.fitSlope, 4)}</strong>，${Math.abs(s.fitSlope - 1) < 0.05 ? '接近理想值 1。' : '与 1 的偏离较明显，建议检查标定与模型一致性。'}</li>
                <li>单点平均扩展不确定度 ${U.fmt(s.meanExpanded, 4)} A（k=2）。</li>
                ${a.finiteBias ? `<li>有限长模型不一致导致约 ${U.fmt(a.finiteBias.pct, 2)}% 的系统偏低，需在结论中单独说明。</li>` : ''}
              </ul>
            </div>
            <div class="result-table-wrap">
              <div class="result-table-head"><h3>标定与模型</h3></div>
              <table class="result-table">
                <tbody>
                  <tr><td>标定来源</td><td>${U.escapeHTML(a.calib.sourceLabel)}</td></tr>
                  <tr><td>S / U₀</td><td class="num">${U.fmt(a.calib.S_mV_mT, 3)} mV/mT · ${U.fmt(a.calib.U0_mV, 2)} mV</td></tr>
                  <tr><td>N / L / D</td><td class="num">${U.fmt(a.calib.N, 0)} · ${U.fmt(a.calib.L_cm, 2)} cm · ${U.fmt(a.calib.D_cm, 2)} cm</td></tr>
                  <tr><td>模型</td><td>${a.calib.model ? (a.calib.model.type === 'finite' ? '有限长修正标定 / 长管反演' : '长螺线管标定与反演') : '手工标定'}</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>`;
      const fitHost = mount.querySelector('#cur-fit');
      Charts.scatterFit(fitHost, fitCfg(a));
      const barHost = mount.querySelector('#cur-bars');
      Charts.barChart(barHost, barCfg(a));
      const dlFit = mount.querySelector('[data-dl-fit]');
      if (dlFit) dlFit.addEventListener('click', () => Charts.downloadSVG(fitHost, 'current-fit.svg'));
      const dlBars = mount.querySelector('[data-dl-bars]');
      if (dlBars) dlBars.addEventListener('click', () => Charts.downloadSVG(barHost, 'current-errors.svg'));
    }

    function analyze() {
      const calib = getCalib();
      const resolution = num(state.resolution);
      if (!(resolution >= 0)) throw new Error('万用表分辨率必须 ≥ 0');
      const S = calib.S_mV_mT, U0 = calib.U0_mV;
      const L_m = calib.L_cm / 100;
      const N = calib.N;
      const uL = (num(state.manual.uLRes) / 100) / Math.sqrt(3);

      const rows = [];
      for (const r of state.rows || []) {
        const iRaw = String(r.Istd).trim(), uRaw = String(r.U).trim();
        if (iRaw === '' && uRaw === '') continue;
        const Istd = num(r.Istd), Uval = num(r.U);
        if (!Number.isFinite(Istd) || !Number.isFinite(Uval)) throw new Error('电流表中存在未填写完整或非数字的行');
        if (!(Istd > 0)) throw new Error('标准电流必须大于 0');
        const dU = Uval - U0;
        if (Math.abs(dU) < 1e-9) throw new Error('存在 U = U₀ 的点，无法反推磁场；请检查该行读数');
        const B_mT = dU / S;
        const B_T = B_mT * P.T_PER_MT;
        const Icalc = B_T * L_m / (P.MU0 * N);
        const absErr = Icalc - Istd;
        const relErr = Math.abs(absErr) / Istd * 100;
        const uU = resolution / Math.sqrt(3);
        const uA = Math.hypot(Icalc / S * calib.uA_S, Icalc / dU * calib.uA_U0);
        const uB = Math.hypot(
          Icalc / S * calib.uB_S,
          Icalc / dU * calib.uB_U0,
          Icalc / dU * uU,
          Icalc / L_m * uL
        );
        const uC = Math.hypot(uA, uB);
        rows.push({
          Istd, U: Uval, B_mT, B_T, Icalc, absErr, relErr,
          uA, uB, uC, expanded: 2 * uC
        });
      }
      if (rows.length < 2) throw new Error('至少需要 2 组标准电流—电压数据');
      const fit = P.linearFit(rows.map(r => r.Istd), rows.map(r => r.Icalc));
      const meanAbsErr = P.mean(rows.map(r => Math.abs(r.absErr)));
      const meanRel = P.mean(rows.map(r => r.relErr));
      const maxRel = Math.max.apply(null, rows.map(r => r.relErr));
      const rmse = Math.sqrt(P.mean(rows.map(r => r.absErr * r.absErr)));
      const meanU = P.mean(rows.map(r => r.uC));
      const meanExpanded = P.mean(rows.map(r => r.expanded));

      const warnings = [];
      if (meanRel >= 10) warnings.push(`平均相对误差 ${U.fmt(meanRel, 2)}%，超过 10% 目标。`);
      else if (maxRel >= 10) warnings.push(`最大相对误差 ${U.fmt(maxRel, 2)}% 超过 10%，但平均值达标；建议检查个别点。`);
      if (Math.abs(fit.slope - 1) > 0.05) warnings.push(`拟合斜率 ${U.fmt(fit.slope, 3)} 与理想值 1 相差超过 5%。`);
      if (Math.abs(fit.intercept) > 0.02) warnings.push(`拟合截距 ${U.fmt(fit.intercept, 3)} A 偏离 0 较大。`);
      if (rows.some(r => r.Icalc < 0)) warnings.push('存在反推电流为负的点，请检查传感器朝向或接线极性。');
      if (rows.some(r => Math.abs(r.U - U0) < 5 * resolution)) warnings.push('部分点的电压变化接近万用表分辨率，误差会被放大。');

      const finiteBias = calib.model && calib.model.type === 'finite'
        ? { pct: (1 - calib.model.correction) * 100, correction: calib.model.correction }
        : null;

      return {
        module: 'current',
        source: state.useCalibration ? 'calibration' : 'manual',
        calib,
        resolution,
        rows,
        summary: {
          n: rows.length,
          meanAbsErr, meanRel, maxRel, rmse,
          fitSlope: fit.slope,
          fitIntercept: fit.intercept,
          R2: fit.R2,
          meanU, meanExpanded
        },
        finiteBias,
        warnings
      };
    }

    function buildImages(a) {
      const fitHost = document.createElement('div');
      Charts.scatterFit(fitHost, fitCfg(a));
      const barHost = document.createElement('div');
      Charts.barChart(barHost, barCfg(a));
      return { fit: Charts.svgDataURI(fitHost), bars: Charts.svgDataURI(barHost) };
    }

    function demoRows(calib) {
      const rand = P.mulberry32(20261130);
      const rows = [];
      for (let i = 1; i <= 5; i++) {
        const I = i * 0.2;
        const B = P.solenoidField({ N: calib.N, Lcm: calib.L_cm, Dcm: calib.D_cm, I }).B_mT;
        const Uval = calib.U0_mV + calib.S_mV_mT * B + (rand() - 0.5) * 0.22;
        rows.push({ Istd: I.toFixed(2), U: Uval.toFixed(2) });
      }
      return rows;
    }

    function syncManualInputs() {
      const map = { S: 'current.manual.S', U0: 'current.manual.U0', N: 'current.manual.N', L: 'current.manual.L', D: 'current.manual.D', uSRel: 'current.manual.uSRel', uLRes: 'current.manual.uLRes' };
      Object.keys(map).forEach(k => {
        const el = document.querySelector(`[data-bind="${map[k]}"]`);
        if (el) el.value = state.manual[k];
      });
    }

    function fillDemo() {
      let calib;
      const ca = Store.state.calibration.analysis;
      if (state.useCalibration && ca) {
        calib = {
          S_mV_mT: ca.sensitivity.mV_mT,
          U0_mV: ca.u0.mean,
          N: ca.solenoid.N,
          L_cm: ca.solenoid.Lcm,
          D_cm: ca.solenoid.Dcm
        };
      } else {
        state.useCalibration = false;
        state.manual.S = '10.12';
        state.manual.U0 = '2250.0';
        state.manual.N = '500';
        state.manual.L = '15';
        state.manual.D = '2.5';
        state.manual.uSRel = '1.0';
        state.manual.uLRes = '0.1';
        syncManualInputs();
        calib = { S_mV_mT: 10.12, U0_mV: 2250, N: 500, L_cm: 15, D_cm: 2.5 };
        updateSourceUI();
      }
      const demo = demoRows(calib);
      if (table) table.setRows(demo);
      else state.rows.splice(0, state.rows.length, ...demo);
      state.dataSource = 'demo';
      Store.touch('current-demo');
      updateStatus();
      U.toast('已载入演示数据（非实测），可直接开始分析', 'info');
    }

    updateSourceUI();
    updateStatus();

    const module = window.HallModule.create({
      key: 'current',
      emptyText: '选择标定来源并录入至少 2 组标准电流—电压数据，然后点击“开始分析”。',
      inputs,
      analyze,
      renderAnalysis,
      buildImages,
      getCSV: a => window.HallReport.csv('current', a),
      successMessage: a => `电流反演完成：平均相对误差 ${U.fmt(a.summary.meanRel, 2)}%`,
      batchSummary: a => `平均误差 ${U.fmt(a.summary.meanRel, 2)}% · 斜率 ${U.fmt(a.summary.fitSlope, 3)}`,
      batchMetrics: [
        { key: 'meanRel', label: '平均相对误差', unit: '%', digits: 2, includeZero: true, target: { value: 10, label: '目标 10%' }, description: '各点 |I反推−I标准|/I标准 的平均值', get: a => a.summary.meanRel },
        { key: 'maxRel', label: '最大相对误差', unit: '%', digits: 2, includeZero: true, target: { value: 10, label: '目标 10%' }, description: '最差测量点的相对误差', get: a => a.summary.maxRel },
        { key: 'slope', label: '拟合斜率', unit: '', digits: 4, includeZero: false, target: { value: 1, label: '理想值 1' }, description: 'I反推 对 I标准 的线性斜率', get: a => a.summary.fitSlope },
        { key: 'uC', label: '平均 uC(I)', unit: 'A', digits: 4, includeZero: true, description: '单点合成标准不确定度平均值', get: a => a.summary.meanU }
      ],
      onInput: (path) => {
        if (path === 'current.useCalibration') updateSourceUI();
        Store.touch('current-input');
        updateStatus();
        updateSourceUI();
      },
      onRefresh: updateStatus,
      onReady: () => {
        table = new U.EditableTable({
          root: document.getElementById('current-table'),
          rows: state.rows,
          columns: [
            { key: 'Istd', label: '标准电流 I', unit: 'A', type: 'number', step: '0.1', min: 0.001, placeholder: '0.20' },
            { key: 'U', label: '输出电压 U', unit: 'mV', type: 'number', step: '0.1', placeholder: '2287.4' }
          ],
          emptyText: '暂无电流测量数据',
          examples: demoRows({ N: 500, L_cm: 15, D_cm: 2.5, S_mV_mT: 10.12, U0_mV: 2250 }),
          exampleLabel: '载入演示数据',
          onChange: (rows, meta) => {
            if (meta.type === 'example') state.dataSource = 'demo';
            else if (meta.type === 'replace' || meta.type === 'paste' || meta.type === 'clear') state.dataSource = 'manual';
            Store.touch('current-rows');
            updateStatus();
            module.ctx.refresh();
          }
        });
        const wrap = document.getElementById('current-table');
        wrap.insertAdjacentHTML('afterend', '<div class="btn-row" style="margin-top:10px"><button type="button" class="btn btn-ghost btn-sm" id="cur-demo-all">一键载入演示数据</button><span class="muted" style="font-size:10.5px">演示数据会按当前标定来源生成。</span></div>');
        document.getElementById('cur-demo-all').addEventListener('click', fillDemo);
      }
    });
    module.init();
  });
})(window);

/* Module 04 — magnetic pole identification */
(function (window) {
  'use strict';
  const P = window.HallPhysics;
  const U = window.HallUI;
  const Store = window.Store;
  const Charts = window.HallCharts;

  function num(v) { return P.toNumber(v); }

  document.addEventListener('DOMContentLoaded', () => {
    const state = Store.state.polarity;
    const statusChip = document.getElementById('pol-data-status');
    const useCalEl = document.getElementById('pol-use-cal');
    const u0Section = document.getElementById('pol-u0-section');
    const summaryBox = document.getElementById('pol-calib-summary');
    let u0Table = null;
    let table = null;

    if (typeof state.useCalibration === 'string') {
      state.useCalibration = state.useCalibration === 'true' || state.useCalibration === '1';
    }
    if (useCalEl) useCalEl.checked = !!state.useCalibration;

    function inputs() {
      return { useCalibration: !!state.useCalibration, u0Rows: state.u0Rows, rows: state.rows, resolution: state.resolution };
    }

    function getU0Source() {
      if (state.useCalibration) {
        const ca = Store.state.calibration.analysis;
        if (!ca) throw new Error('模块一尚未完成标定分析。请先完成模块一，或取消勾选“使用模块一零点”并手工录入 U₀。');
        return {
          stats: ca.u0,
          readings: ca.u0Readings || [],
          source: 'calibration',
          sourceLabel: `模块一标定 · U₀ = ${U.fmt(ca.u0.mean, 2)} mV（n=${ca.u0.n}）`
        };
      }
      const vals = (state.u0Rows || []).map(r => num(r.U)).filter(Number.isFinite);
      if (!vals.length) throw new Error('请至少录入 1 次零点电压 U₀');
      const resolution = num(state.resolution);
      return {
        stats: P.uncertainty(vals, resolution),
        readings: vals,
        source: 'manual',
        sourceLabel: '手工输入'
      };
    }

    function updateSourceUI() {
      const use = !!state.useCalibration;
      if (useCalEl) useCalEl.checked = use;
      if (u0Section) u0Section.hidden = use;
      if (!summaryBox) return;
      if (!use) {
        summaryBox.className = 'callout callout-info';
        summaryBox.innerHTML = `<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 9v5M10 6.2v.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><div><span class="callout-title">当前使用手工零点</span>请在下方零点表中录入无磁环境的 U₀ 重复读数；A/B 类不确定度按该表与分辨率计算。</div>`;
        return;
      }
      const ca = Store.state.calibration.analysis;
      if (!ca) {
        summaryBox.className = 'callout callout-warn';
        summaryBox.innerHTML = `<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3l7.5 13h-15z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M10 8v4M10 14.4v.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg><div><span class="callout-title">模块一还没有标定结果</span>请先完成 <a href="calibration.html">模块一 · 传感器零点与标定</a>，或取消勾选后手工录入零点。</div>`;
        return;
      }
      summaryBox.className = 'callout callout-info';
      summaryBox.innerHTML = `<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10l4 4 8-9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><div><span class="callout-title">已引用模块一零点</span>
        U₀ = <strong>${U.fmt(ca.u0.mean, 2)} mV</strong> · uA = ${U.fmt(ca.u0.uA, 3)} mV · uB = ${U.fmt(ca.u0.uB, 3)} mV · uC = ${U.fmt(ca.u0.uC, 3)} mV · n = ${ca.u0.n}
        <br><span class="muted" style="font-size:10.5px">N/S 极响应仍在本页录入；ΔU 将相对模块一 U₀ 计算。</span></div>`;
    }
    function updateStatus() {
      if (!statusChip) return;
      const n = (state.rows || []).filter(r => String(r.UN).trim() !== '' || String(r.US).trim() !== '').length;
      if (state.analysis) {
        const fresh = state.analysis.inputHash === Store.fingerprint(Object.assign({}, inputs(), { dataSource: state.dataSource }));
        statusChip.textContent = fresh ? `已分析 · ${n} 组` : '数据已变更 · 待重新分析';
        statusChip.className = 'chip ' + (fresh ? 'chip-green' : 'chip-amber');
      } else {
        statusChip.textContent = `${n} 组 · 未分析`;
        statusChip.className = 'chip chip-violet';
      }
    }

    function verdictOf(mean, expanded) {
      if (!Number.isFinite(mean)) return { text: '数据不足', short: '—', significant: false };
      if (Math.abs(mean) <= expanded) return { text: '变化不显著，建议复测', short: '—', significant: false };
      return mean > 0
        ? { text: '电压升高 → 判定为 N 极', short: 'N', significant: true }
        : { text: '电压降低 → 判定为 S 极', short: 'S', significant: true };
    }

    function barCfg(a) {
      return {
        categories: ['N 极靠近', 'S 极靠近'],
        values: [a.dUN.mean, a.dUS.mean],
        errors: [a.dUN.expanded, a.dUS.expanded],
        unit: 'mV',
        valueLabel: 'ΔU',
        title: 'N / S 极电压增量',
        yTitle: 'ΔU = U − U₀ / mV',
        valueFmt: v => U.fmt(v, 2)
      };
    }

    function renderAnalysis(a, mount) {
      const warnings = a.warnings || [];
      const stable = Math.min(a.consistencyN, a.consistencyS) >= 80;
      mount.innerHTML = `
        <div class="stat-grid">
          ${U.statTile({ label: 'ΔU_N 平均值', value: U.fmt(a.dUN.mean, 2), unit: 'mV', sub: `± ${U.fmt(a.dUN.expanded, 2)} mV (k=2)` })}
          ${U.statTile({ label: 'ΔU_S 平均值', value: U.fmt(a.dUS.mean, 2), unit: 'mV', sub: `± ${U.fmt(a.dUS.expanded, 2)} mV (k=2)` })}
          ${U.statTile({ label: 'N 极判定', value: a.verdictN.short || '—', sub: a.verdictN.text, tone: a.verdictN.short === 'N' ? 'good' : 'warn' })}
          ${U.statTile({ label: 'S 极判定', value: a.verdictS.short || '—', sub: a.verdictS.text, tone: a.verdictS.short === 'S' ? 'good' : 'warn' })}
        </div>
        ${warnings.length ? `<div class="callout callout-warn">
          <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3l7.5 13h-15z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M10 8v4M10 14.4v.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
          <div><span class="callout-title">判定提示</span><ul style="margin:4px 0 0 16px;padding:0">${warnings.map(w => `<li>${U.escapeHTML(w)}</li>`).join('')}</ul></div>
        </div>` : ''}
        <div class="chart-card">
          <div class="chart-head">
            <div><h3>电压增量与误差棒</h3><p>柱高为平均值，误差棒为扩展不确定度 U（k=2）；零线以上为电压升高。</p></div>
            <div class="chart-tools">
              <span class="chip chip-mono">一致率 N ${U.fmt(a.consistencyN, 0)}% / S ${U.fmt(a.consistencyS, 0)}%</span>
              <button type="button" class="btn btn-ghost btn-sm" data-dl-chart>下载 SVG</button>
            </div>
          </div>
          <div class="chart-body"><div id="pol-chart" class="chart-svg-wrap"></div></div>
          <p class="chart-note">判定规则：ΔU > 0 → N 极；ΔU < 0 → S 极；当 |ΔU| ≤ 2u_C 时视为变化不显著。${a.meanDistance != null ? `本组平均靠近距离 ${U.fmt(a.meanDistance, 1)} cm。` : ''}</p>
        </div>
        <div class="result-layout">
          <div class="result-stack">
            <div class="result-table-wrap">
              <div class="result-table-head"><h3>统计与不确定度</h3><span>u0 n=${a.u0.n} · 重复 ${a.rows.length} 组</span></div>
              <table class="result-table">
                <thead><tr><th>量</th><th class="num">均值 / mV</th><th class="num">s</th><th class="num">uA</th><th class="num">uB</th><th class="num">uC</th><th class="num">U(k=2)</th></tr></thead>
                <tbody>
                  <tr><td>U₀</td><td class="num">${U.fmt(a.u0.mean, 2)}</td><td class="num">${U.fmt(a.u0.s, 3)}</td><td class="num">${U.fmt(a.u0.uA, 3)}</td><td class="num">${U.fmt(a.u0.uB, 3)}</td><td class="num">${U.fmt(a.u0.uC, 3)}</td><td class="num">${U.fmt(a.u0.expanded, 3)}</td></tr>
                  <tr><td>U_N</td><td class="num">${U.fmt(a.UN.mean, 2)}</td><td class="num">${U.fmt(a.UN.s, 3)}</td><td class="num">${U.fmt(a.UN.uA, 3)}</td><td class="num">${U.fmt(a.UN.uB, 3)}</td><td class="num">${U.fmt(a.UN.uC, 3)}</td><td class="num">${U.fmt(a.UN.expanded, 3)}</td></tr>
                  <tr><td>U_S</td><td class="num">${U.fmt(a.US.mean, 2)}</td><td class="num">${U.fmt(a.US.s, 3)}</td><td class="num">${U.fmt(a.US.uA, 3)}</td><td class="num">${U.fmt(a.US.uB, 3)}</td><td class="num">${U.fmt(a.US.uC, 3)}</td><td class="num">${U.fmt(a.US.expanded, 3)}</td></tr>
                  <tr class="row-strong"><td>ΔU_N</td><td class="num">${U.fmt(a.dUN.mean, 2)}</td><td class="num">—</td><td class="num">${U.fmt(a.dUN.uA, 3)}</td><td class="num">${U.fmt(a.dUN.uB, 3)}</td><td class="num">${U.fmt(a.dUN.uC, 3)}</td><td class="num">${U.fmt(a.dUN.expanded, 3)}</td></tr>
                  <tr class="row-strong"><td>ΔU_S</td><td class="num">${U.fmt(a.dUS.mean, 2)}</td><td class="num">—</td><td class="num">${U.fmt(a.dUS.uA, 3)}</td><td class="num">${U.fmt(a.dUS.uB, 3)}</td><td class="num">${U.fmt(a.dUS.uC, 3)}</td><td class="num">${U.fmt(a.dUS.expanded, 3)}</td></tr>
                </tbody>
              </table>
              <div class="result-note">零点来源：${U.escapeHTML(a.u0_sourceLabel || (a.u0_source === 'calibration' ? '模块一标定' : '手工输入'))}。ΔU 的 uA 由 U_N/U_S 与 U₀ 的 A 类分量按方和根合成，uB 同理；判定显著性的阈值为 2uC(ΔU)。</div>
            </div>
            <div class="result-table-wrap">
              <div class="result-table-head"><h3>逐组判定</h3><span>符号一致率 N ${U.fmt(a.consistencyN, 1)}% · S ${U.fmt(a.consistencyS, 1)}%</span></div>
              <div class="table-scroll" style="max-height:none">
                <table class="result-table">
                  <thead><tr><th>#</th><th class="num">U_N / mV</th><th class="num">U_S / mV</th><th class="num">d / cm</th><th class="num">ΔU_N</th><th class="num">ΔU_S</th><th>N 判定</th><th>S 判定</th></tr></thead>
                  <tbody>${a.rows.map((r, i) => `<tr><td>${i + 1}</td><td class="num">${U.fmt(r.UN, 2)}</td><td class="num">${U.fmt(r.US, 2)}</td><td class="num">${r.dist == null ? '—' : U.fmt(r.dist, 1)}</td><td class="num">${U.fmt(r.dUN, 2)}</td><td class="num">${U.fmt(r.dUS, 2)}</td><td>${U.escapeHTML(r.verdictN)}</td><td>${U.escapeHTML(r.verdictS)}</td></tr>`).join('')}</tbody>
                </table>
              </div>
            </div>
          </div>
          <div class="result-stack">
            <div class="conclusion-card">
              <h3><svg width="15" height="15" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10l4 4 8-9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>结论摘要</h3>
              <ul>
                <li>N 极靠近：<strong>${U.escapeHTML(a.verdictN.text)}</strong>（ΔU_N = ${U.fmt(a.dUN.mean, 2)} mV）。</li>
                <li>S 极靠近：<strong>${U.escapeHTML(a.verdictS.text)}</strong>（ΔU_S = ${U.fmt(a.dUS.mean, 2)} mV）。</li>
                <li>重复一致率 N <strong>${U.fmt(a.consistencyN, 1)}%</strong>、S <strong>${U.fmt(a.consistencyS, 1)}%</strong>，${stable ? '判定规律稳定。' : '一致性偏低，建议增加重复并统一距离。'}</li>
                <li>电压变化幅度约为扩展不确定度的 ${U.fmt(Math.abs(a.dUN.mean) / (a.dUN.expanded || 1), 1)} 倍（N）与 ${U.fmt(Math.abs(a.dUS.mean) / (a.dUS.expanded || 1), 1)} 倍（S），变化显著。</li>
              </ul>
            </div>
            <div class="callout callout-info" style="margin:0">
              <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 9v5M10 6.2v.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
              <div><span class="callout-title">判据前提</span>本判定使用平台约定的“ΔU &gt; 0 → N 极”。若传感器感测面朝向翻转，符号会随之反转；报告中已注明这一相对性。</div>
            </div>
          </div>
        </div>`;
      const host = mount.querySelector('#pol-chart');
      Charts.barChart(host, barCfg(a));
      const dl = mount.querySelector('[data-dl-chart]');
      if (dl) dl.addEventListener('click', () => Charts.downloadSVG(host, 'polarity-bars.svg'));
    }

    function analyze() {
      const resolution = num(state.resolution);
      if (!(resolution >= 0)) throw new Error('万用表分辨率必须 ≥ 0');
      const u0info = getU0Source();
      const u0 = u0info.stats;

      const rows = [];
      for (const r of state.rows || []) {
        const unRaw = String(r.UN).trim(), usRaw = String(r.US).trim(), dRaw = String(r.dist).trim();
        if (unRaw === '' && usRaw === '') continue;
        if (unRaw === '' || usRaw === '') throw new Error('每一组需要同时填写 N 极与 S 极电压');
        const UN = num(r.UN), US = num(r.US);
        if (!Number.isFinite(UN) || !Number.isFinite(US)) throw new Error('N/S 极电压中存在非数字');
        const dist = dRaw === '' ? null : num(r.dist);
        if (dRaw !== '' && !Number.isFinite(dist)) throw new Error('距离必须为数值或留空');
        const dUN = UN - u0.mean, dUS = US - u0.mean;
        const rowThr = 2 * Math.hypot(u0.uC, resolution / Math.sqrt(3));
        const rowVerdict = d => Math.abs(d) <= rowThr ? '不显著' : d > 0 ? 'N 极' : 'S 极';
        rows.push({
          UN, US, dist,
          dUN, dUS,
          verdictN: rowVerdict(dUN),
          verdictS: rowVerdict(dUS)
        });
      }
      if (!rows.length) throw new Error('至少需要 1 组 N/S 极响应数据');

      const UNstats = P.uncertainty(rows.map(r => r.UN), resolution);
      const USstats = P.uncertainty(rows.map(r => r.US), resolution);
      function deltaStats(stat) {
        const mean = stat.mean - u0.mean;
        const uA = Math.hypot(stat.uA, u0.uA);
        const uB = Math.hypot(stat.uB, u0.uB);
        const uC = Math.hypot(uA, uB);
        return { mean, uA, uB, uC, expanded: 2 * uC, rel: mean !== 0 ? uC / Math.abs(mean) * 100 : NaN };
      }
      const dUN = deltaStats(UNstats);
      const dUS = deltaStats(USstats);
      const verdictN = verdictOf(dUN.mean, dUN.expanded);
      const verdictS = verdictOf(dUS.mean, dUS.expanded);
      const signN = Math.sign(dUN.mean), signS = Math.sign(dUS.mean);
      const consistencyN = rows.length ? rows.filter(r => Math.sign(r.dUN) === signN).length / rows.length * 100 : 0;
      const consistencyS = rows.length ? rows.filter(r => Math.sign(r.dUS) === signS).length / rows.length * 100 : 0;
      const dists = rows.map(r => r.dist).filter(v => Number.isFinite(v));
      const meanDistance = dists.length ? P.mean(dists) : null;

      const warnings = [];
      if (u0vals.length < 3) warnings.push('零点重复读数少于 3 次，A 类不确定度可能不可靠。');
      if (rows.length < 3) warnings.push('重复组数少于 3 组；建议增加重复以检验判定稳定性。');
      if (consistencyN < 80) warnings.push(`N 极逐组符号一致率仅 ${U.fmt(consistencyN, 1)}%，判定不稳定。`);
      if (consistencyS < 80) warnings.push(`S 极逐组符号一致率仅 ${U.fmt(consistencyS, 1)}%，判定不稳定。`);
      if (rows.some(r => Math.abs(r.dUN) <= 2 * Math.hypot(u0.uC, resolution / Math.sqrt(3)))) warnings.push('部分组的 ΔU_N 接近分辨率，电压变化不显著。');
      if (!verdictN.significant) warnings.push('N 极平均电压变化不显著，无法可靠判定磁极。');
      if (!verdictS.significant) warnings.push('S 极平均电压变化不显著，无法可靠判定磁极。');
      if (verdictN.significant && dUN.mean < 0) warnings.push('N 极端电压反而降低，与约定判据方向相反；请检查磁铁标记、传感器朝向或接线。');
      if (verdictS.significant && dUS.mean > 0) warnings.push('S 极端电压反而升高，与约定判据方向相反；请检查参照系。');

      return {
        module: 'polarity',
        resolution,
        u0Readings: u0info.readings,
        u0_source: u0info.source,
        u0_sourceLabel: u0info.sourceLabel,
        u0,
        rows,
        UN: UNstats,
        US: USstats,
        dUN, dUS,
        verdictN, verdictS,
        consistencyN, consistencyS,
        meanDistance,
        warnings
      };
    }

    function buildImages(a) {
      const host = document.createElement('div');
      Charts.barChart(host, barCfg(a));
      return { bars: Charts.svgDataURI(host) };
    }

    function demo(base) {
      const rand = P.mulberry32(20261201);
      const b = Number.isFinite(base) ? base : 2250.0;
      const u0Rows = [-0.1, 0.2, 0.0, 0.3, 0.1].map(v => ({ U: (b + v + (rand() - .5) * .12).toFixed(2) }));
      const rows = [];
      for (let i = 0; i < 4; i++) {
        const UN = b + 56.8 + (rand() - .5) * 1.2;
        const US = b - 56.4 + (rand() - .5) * 1.2;
        rows.push({ UN: UN.toFixed(2), US: US.toFixed(2), dist: '1.0' });
      }
      return { u0Rows, rows };
    }

    updateStatus();
    updateSourceUI();

    const module = window.HallModule.create({
      key: 'polarity',
      emptyText: '录入至少 1 组 N/S 极电压；零点可引用模块一或手工录入，然后点击“开始分析”。',
      inputs,
      analyze,
      renderAnalysis,
      buildImages,
      getCSV: a => window.HallReport.csv('polarity', a),
      successMessage: a => `磁极判定：N 极 ${a.verdictN.short}，S 极 ${a.verdictS.short}；一致率 ${U.fmt(Math.min(a.consistencyN, a.consistencyS), 0)}%`,
      batchSummary: a => `ΔU_N=${U.fmt(a.dUN.mean, 1)} mV · ΔU_S=${U.fmt(a.dUS.mean, 1)} mV · 一致率 ${U.fmt(Math.min(a.consistencyN, a.consistencyS), 0)}%`,
      batchMetrics: [
        { key: 'dUN', label: 'ΔU_N', unit: 'mV', digits: 2, includeZero: true, description: 'N 极靠近时的平均电压增量', get: a => a.dUN.mean },
        { key: 'dUS', label: 'ΔU_S', unit: 'mV', digits: 2, includeZero: true, description: 'S 极靠近时的平均电压增量', get: a => a.dUS.mean },
        { key: 'consistency', label: '判定一致率', unit: '%', digits: 1, includeZero: false, target: { value: 80, label: '目标 80%' }, description: 'N/S 两种判定中较低的逐组符号一致率', get: a => Math.min(a.consistencyN, a.consistencyS) },
        { key: 'uC', label: 'uC(ΔU_N)', unit: 'mV', digits: 3, includeZero: true, description: 'N 极电压增量的合成标准不确定度', get: a => a.dUN.uC }
      ],
      onInput: (path) => {
        if (path === 'polarity.useCalibration') updateSourceUI();
        updateStatus();
      },
      onRefresh: updateStatus,
      onReady: () => {
        u0Table = new U.EditableTable({
          root: document.getElementById('pol-u0-table'),
          rows: state.u0Rows,
          columns: [{ key: 'U', label: '零点电压 U₀', unit: 'mV', type: 'number', step: '0.1', placeholder: '2250.0' }],
          emptyText: '暂无零点读数',
          examples: demo().u0Rows,
          exampleLabel: '载入演示读数',
          onChange: (rows, meta) => {
            if (meta.type === 'example') state.dataSource = 'demo';
            else if (meta.type === 'replace' || meta.type === 'paste' || meta.type === 'clear') state.dataSource = 'manual';
            Store.touch('polarity-u0');
            updateStatus();
            module.ctx.refresh();
          }
        });
        table = new U.EditableTable({
          root: document.getElementById('pol-table'),
          rows: state.rows,
          columns: [
            { key: 'UN', label: 'N 极电压 U_N', unit: 'mV', type: 'number', step: '0.1', placeholder: '2306.5' },
            { key: 'US', label: 'S 极电压 U_S', unit: 'mV', type: 'number', step: '0.1', placeholder: '2193.8' },
            { key: 'dist', label: '靠近距离', unit: 'cm', type: 'number', step: '0.1', min: 0, optional: true, placeholder: '1.0' }
          ],
          emptyText: '暂无 N/S 极响应数据',
          examples: demo().rows,
          exampleLabel: '载入演示数据',
          onChange: (rows, meta) => {
            if (meta.type === 'example') state.dataSource = 'demo';
            else if (meta.type === 'replace' || meta.type === 'paste' || meta.type === 'clear') state.dataSource = 'manual';
            Store.touch('polarity-rows');
            updateStatus();
            module.ctx.refresh();
          }
        });
        const wrap = document.getElementById('pol-table');
        wrap.insertAdjacentHTML('afterend', '<div class="btn-row" style="margin-top:10px"><button type="button" class="btn btn-ghost btn-sm" id="pol-demo-all">一键载入演示数据</button><span class="muted" style="font-size:10.5px">N 极电压升高、S 极降低，模拟稳定判定。</span></div>');
        document.getElementById('pol-demo-all').addEventListener('click', () => {
          let base;
          if (state.useCalibration) {
            try {
              base = getU0Source().stats.mean;
            } catch (e) {
              state.useCalibration = false;
              updateSourceUI();
              base = num(state.u0Rows[0] && state.u0Rows[0].U);
              if (!Number.isFinite(base)) base = 2250;
            }
          } else {
            base = num(state.u0Rows[0] && state.u0Rows[0].U);
            if (!Number.isFinite(base)) base = 2250;
          }
          const d = demo(base);
          if (!state.useCalibration) u0Table.setRows(d.u0Rows);
          table.setRows(d.rows);
          state.dataSource = 'demo';
          Store.touch('polarity-demo');
          updateStatus();
          U.toast('已载入磁极识别演示数据（非实测）', 'info');
        });
      }
    });
    module.init();
  });
})(window);

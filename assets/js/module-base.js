/*
 * HALL LAB — shared module workflow:
 * stepper, analysis lifecycle, stale detection, batches, report generation.
 */
(function (window) {
  'use strict';

  const U = window.HallUI;
  const Store = window.Store;

  function create(config) {
    const key = config.key;
    const state = Store.state[key];
    const $ = sel => document.querySelector(sel);
    const mount = $('#analysis-results');
    const staleEl = $('#analysis-stale');
    const errorEl = $('#analysis-error');
    const analyzeBtn = $('#btn-analyze');
    const saveBatchBtn = $('#btn-save-batch');
    const reportStatus = $('#report-status');
    const btnGenerate = $('#btn-generate-report');
    const btnPreview = $('#btn-preview-report');
    const btnMd = $('#btn-download-md');
    const btnZip = $('#btn-download-zip');
    let steps = null;
    let batchChartType = 'bar';
    let batchMetricKey = null;

    const ctx = {
      key,
      state,
      get analysis() { return state.analysis; },
      steps: null,
      analyze: opts => runAnalysis(opts || {}),
      refresh: refreshChrome,
      renderAnalysis,
      renderBatches,
      refreshReportStatus,
      getInputs: () => inputsSnapshot(),
      toast: U.toast
    };

    function inputsSnapshot() {
      const raw = typeof config.inputs === 'function' ? config.inputs() : {};
      return Object.assign({}, raw, { dataSource: state.dataSource });
    }
    function currentHash() { return Store.fingerprint(inputsSnapshot()); }
    function isStale() {
      return !!(state.analysis && state.analysis.inputHash !== currentHash());
    }

    function showError(message) {
      if (!errorEl) return;
      errorEl.hidden = false;
      errorEl.innerHTML = `<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M10 6v5M10 13.6v.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><div><strong>无法完成分析</strong><br>${U.escapeHTML(message)}</div>`;
    }
    function clearError() { if (errorEl) { errorEl.hidden = true; errorEl.innerHTML = ''; } }

    function refreshStale() {
      if (!staleEl) return;
      const stale = isStale();
      staleEl.hidden = !stale;
      if (stale) {
        staleEl.innerHTML = `<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M10 3l7.5 13h-15z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M10 8v4M10 14.4v.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
          <span>输入已修改，下方仍是上次分析结果。请重新分析后再保存批次或生成报告。</span>
          <button type="button" class="btn btn-ghost btn-sm" data-reanalyze>重新分析</button>`;
      }
    }

    function emptyAnalysis() {
      if (!mount) return;
      mount.innerHTML = '';
      const empty = U.emptyState({
        title: '还没有分析结果',
        text: config.emptyText || '在“数据录入”中填写参数与读数，然后点击“开始分析”。',
        action: { label: '去录入数据 →', onClick: () => steps && steps.go('data') }
      });
      mount.appendChild(empty);
      if (saveBatchBtn) saveBatchBtn.disabled = true;
    }

    function renderAnalysis() {
      if (!mount) return;
      if (!state.analysis) { emptyAnalysis(); return; }
      try {
        config.renderAnalysis(state.analysis, mount, ctx);
      } catch (err) {
        mount.innerHTML = '';
        showError('绘图失败：' + (err.message || String(err)));
      }
      if (saveBatchBtn) saveBatchBtn.disabled = isStale();
      refreshStale();
    }

    function runAnalysis(opts) {
      opts = opts || {};
      clearError();
      if (analyzeBtn) {
        analyzeBtn.disabled = true;
        analyzeBtn.dataset.label = analyzeBtn.textContent;
        analyzeBtn.innerHTML = '<span class="btn-ico"><svg viewBox="0 0 20 20" width="16" height="16"><circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="30 14" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" from="0 10 10" to="360 10 10" dur="0.8s" repeatCount="indefinite"/></circle></svg></span>分析中…';
      }
      try {
        const analysis = config.analyze();
        if (!analysis || typeof analysis !== 'object') throw new Error('分析函数没有返回结果');
        analysis.inputHash = currentHash();
        analysis.generatedAt = new Date().toISOString();
        analysis.dataSource = state.dataSource;
        state.analysis = analysis;
        state.analysisAt = analysis.generatedAt;
        Store.saveNow('analysis');
        renderAnalysis();
        refreshReportStatus();
        if (!opts.silent) U.toast(config.successMessage ? config.successMessage(analysis) : '分析完成，结果已保存', 'success');
        if (typeof config.onAnalyzed === 'function') {
          try { config.onAnalyzed(analysis, ctx); } catch (e) { /* non-fatal */ }
        }
        return analysis;
      } catch (err) {
        showError(err.message || String(err));
        U.toast(err.message || '分析失败，请检查输入', 'error');
        return null;
      } finally {
        if (analyzeBtn) {
          analyzeBtn.disabled = false;
          analyzeBtn.textContent = analyzeBtn.dataset.label || '开始分析';
        }
      }
    }

    function ensureFreshAnalysis() {
      if (!state.analysis) {
        const a = runAnalysis({ silent: false });
        return a;
      }
      if (isStale()) {
        return runAnalysis({ silent: false });
      }
      return state.analysis;
    }

    /* ---------------- batches ---------------- */
    const metrics = config.batchMetrics || [];

    function metricValue(batch, m) {
      const v = batch.metrics ? batch.metrics[m.key] : undefined;
      return Number(v);
    }
    function metricFmt(m, v) {
      return U.fmt(v, m.digits == null ? 3 : m.digits);
    }

    function saveBatch() {
      const analysis = ensureFreshAnalysis();
      if (!analysis) return;
      const labelInput = $('#batch-label');
      const label = labelInput ? labelInput.value.trim() : '';
      const metricVals = {};
      metrics.forEach(m => {
        try {
          const v = m.get(analysis);
          if (Number.isFinite(v)) metricVals[m.key] = v;
        } catch (e) { /* skip */ }
      });
      try {
        const b = Store.addBatch(key, {
          label,
          metrics: metricVals,
          summary: config.batchSummary ? config.batchSummary(analysis) : '',
          dataSource: state.dataSource
        });
        if (labelInput) labelInput.value = '';
        renderBatches();
        refreshReportStatus();
        U.toast(`批次“${b.label}”已保存，可在“多次对比”中查看`, 'success');
      } catch (err) {
        U.toast(err.message || '保存批次失败', 'error');
      }
    }

    function renderBatches() {
      const host = $('#batch-area');
      if (!host) return;
      host.innerHTML = '';
      const batches = Store.state.batches[key] || [];
      if (!metrics.length) {
        host.appendChild(U.emptyState({ title: '该模块没有可对比指标', text: '请先完成分析。' }));
        return;
      }
      if (!batches.length) {
        const wrap = document.createElement('div');
        wrap.className = 'empty-state';
        wrap.innerHTML = `<div class="empty-icon"><svg viewBox="0 0 48 48" width="42" height="42"><path d="M10 36V22M19 36V14M28 36V26M37 36V18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M7 39h34" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity=".5"/></svg></div>
          <h3>还没有保存的批次</h3>
          <p>在“自动分析”中得到结果后，填写批次名称并点击“保存为批次”。多次实验后即可在这里比较误差、灵敏度或判定一致性的变化。</p>`;
        const btn = document.createElement('button');
        btn.className = 'btn btn-ghost btn-sm';
        btn.textContent = '去自动分析 →';
        btn.onclick = () => steps && steps.go('analysis');
        wrap.appendChild(btn);
        host.appendChild(wrap);
        return;
      }
      if (!batchMetricKey || !metrics.some(m => m.key === batchMetricKey)) batchMetricKey = metrics[0].key;
      const currentMetric = metrics.find(m => m.key === batchMetricKey);

      const layout = document.createElement('div');
      layout.className = 'batch-layout';
      const tableMetrics = metrics.filter(m => m.table !== false).slice(0, 3);
      layout.innerHTML = `
        <div class="batch-list-card">
          <div class="batch-list-head">
            <div><h3>已保存批次</h3><p>最多 ${Store.MAX_BATCHES} 个 · 共 ${batches.length} 个</p></div>
            <span class="chip chip-mono">${batches.length}/${Store.MAX_BATCHES}</span>
          </div>
          <div class="table-scroll" style="max-height:352px">
            <table class="batch-table">
              <thead><tr><th>批次</th><th>时间</th>${tableMetrics.map(m => `<th>${U.escapeHTML(m.label)}${m.unit ? ` / ${U.escapeHTML(m.unit)}` : ''}</th>`).join('')}<th></th></tr></thead>
              <tbody>
                ${batches.slice().reverse().map(b => `<tr>
                  <td><span class="batch-name">${U.escapeHTML(b.label)}</span><div class="batch-source">${b.dataSource === 'demo' ? '演示数据' : b.dataSource === 'simulation' ? '仿真数据' : '实测录入'}</div></td>
                  <td class="batch-source">${U.escapeHTML(U.dateTime(b.createdAt))}</td>
                  ${tableMetrics.map(m => `<td class="batch-metric">${U.escapeHTML(metricFmt(m, metricValue(b, m)))}${m.unit ? ' ' + U.escapeHTML(m.unit) : ''}</td>`).join('')}
                  <td><button type="button" class="batch-del" data-batch-del="${U.escapeHTML(b.id)}" aria-label="删除批次 ${U.escapeHTML(b.label)}" title="删除批次">×</button></td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
        <div class="batch-chart-card">
          <div class="batch-chart-head">
            <div><h3>批次趋势 · ${U.escapeHTML(currentMetric.label)}</h3><p>${U.escapeHTML(currentMetric.description || '对比不同批次的指标变化')}</p></div>
            <span class="chip chip-mono">${U.escapeHTML(currentMetric.unit || '')}</span>
          </div>
          <div class="batch-controls">
            <label for="batch-metric-select">指标</label>
            <select id="batch-metric-select" class="mini-select">
              ${metrics.map(m => `<option value="${U.escapeHTML(m.key)}" ${m.key === batchMetricKey ? 'selected' : ''}>${U.escapeHTML(m.label)}${m.unit ? ` (${U.escapeHTML(m.unit)})` : ''}</option>`).join('')}
            </select>
            <div class="seg-toggle" role="group" aria-label="图表类型">
              <button type="button" data-batch-type="bar" class="${batchChartType === 'bar' ? 'active' : ''}">柱状</button>
              <button type="button" data-batch-type="line" class="${batchChartType === 'line' ? 'active' : ''}">折线</button>
            </div>
          </div>
          <div class="chart-body"><div id="batch-chart" class="chart-wrap"></div></div>
          <p class="chart-note">${currentMetric.target ? `红色虚线为${U.escapeHTML(currentMetric.target.label || '目标值')}；` : ''}批次按保存时间排列，最新批次在右侧。</p>
        </div>`;
      host.appendChild(layout);

      const chartHost = layout.querySelector('#batch-chart');
      const labels = batches.map(b => b.label);
      const values = batches.map(b => metricValue(b, currentMetric));
      const target = currentMetric.target
        ? { value: currentMetric.target.value, label: currentMetric.target.label || '目标' }
        : null;
      if (batchChartType === 'line') {
        HallCharts.batchLine(chartHost, {
          categories: labels, values,
          unit: currentMetric.unit,
          valueLabel: currentMetric.label,
          title: currentMetric.label + ' · 批次趋势',
          valueFmt: v => metricFmt(currentMetric, v),
          target,
          includeZero: currentMetric.includeZero !== false
        });
      } else {
        HallCharts.barChart(chartHost, {
          categories: labels, values,
          unit: currentMetric.unit,
          valueLabel: currentMetric.label,
          title: currentMetric.label + ' · 批次对比',
          valueFmt: v => metricFmt(currentMetric, v),
          target,
          yTitle: `${currentMetric.label}${currentMetric.unit ? ' / ' + currentMetric.unit : ''}`
        });
      }

      layout.querySelector('#batch-metric-select').addEventListener('change', e => {
        batchMetricKey = e.target.value;
        renderBatches();
      });
      layout.querySelectorAll('[data-batch-type]').forEach(btn => {
        btn.addEventListener('click', () => {
          batchChartType = btn.dataset.batchType;
          renderBatches();
        });
      });
      layout.querySelectorAll('[data-batch-del]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const batch = batches.find(b => b.id === btn.dataset.batchDel);
          const ok = await U.confirm({
            title: `删除批次“${batch ? batch.label : ''}”？`,
            message: '该批次保存的指标会被移除，不影响当前分析数据。',
            confirmText: '删除', danger: true, eyebrow: 'DELETE BATCH'
          });
          if (!ok) return;
          Store.deleteBatch(key, btn.dataset.batchDel);
          renderBatches();
          U.toast('批次已删除', 'info');
        });
      });
    }

    /* ---------------- report ---------------- */
    function reportMeta() {
      const p = Store.state.profile || {};
      return {
        operator: p.operator || '',
        group: p.group || '',
        device: p.device || '',
        date: p.date || U.todayISO(),
        notes: p.notes || '',
        today: U.todayISO(),
        generatedAt: new Date().toISOString()
      };
    }
    function reportBase() {
      return `HALL-LAB-${key}-${(Store.state.profile.date || U.todayISO()).replace(/-/g, '')}`;
    }
    function storedReport() { return Store.getReport(key); }
    function storedCsv() {
      const r = storedReport();
      if (r && r.csv && r.csv.content) return r.csv;
      if (state.analysis && config.getCSV) {
        try { return config.getCSV(state.analysis); } catch (e) { return null; }
      }
      return null;
    }

    function refreshReportStatus() {
      if (!reportStatus) return;
      const meta = Store.state.reports[key];
      const full = storedReport();
      const stale = meta && state.analysis
        ? (Store.fingerprint(inputsSnapshot()) !== meta.inputHash)
        : false;
      const canUse = !!(meta && full);
      if (btnPreview) btnPreview.disabled = !canUse;
      if (btnMd) btnMd.disabled = !canUse;
      if (btnZip) btnZip.disabled = !canUse;
      if (!meta) {
        reportStatus.innerHTML = `<div class="report-status-empty">尚未生成报告。<br>完成分析后点击“生成实验报告”，平台会汇总目的、原理、原始数据、拟合图、误差分析与结论。</div>
          <div class="report-checklist">
            <div class="report-check"><span class="tick">✓</span>实验目的与原理</div>
            <div class="report-check"><span class="tick">✓</span>原始数据表与拟合图</div>
            <div class="report-check"><span class="tick">✓</span>A/B 类不确定度与结论</div>
            <div class="report-check"><span class="tick">✓</span>Markdown / ZIP 下载</div>
          </div>`;
        return;
      }
      const src = state.dataSource === 'demo' ? '演示数据' : key === 'angle' ? '仿真数据' : '实测录入';
      reportStatus.innerHTML = `
        <div class="report-summary"><strong>${U.escapeHTML(meta.title || '实验报告')}</strong>${U.escapeHTML(meta.summary || '')}</div>
        <div class="report-meta" style="margin-top:12px">
          <div class="report-meta-row"><span>生成时间</span><strong class="mono">${U.escapeHTML(U.dateTime(meta.generatedAt))}</strong></div>
          <div class="report-meta-row"><span>数据来源</span><strong>${U.escapeHTML(src)}</strong></div>
          <div class="report-meta-row"><span>报告体积</span><strong class="mono">${U.escapeHTML(U.prettyBytes(meta.bytes || 0))}</strong></div>
          <div class="report-meta-row"><span>数据指纹</span><strong class="mono">${U.escapeHTML((meta.inputHash || '').slice(0, 10) || '—')}</strong></div>
        </div>
        ${stale ? `<div class="report-stale"><svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true"><path d="M10 3l7.5 13h-15z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 8v4M10 14.4v.2" stroke="currentColor" stroke-width="1.8"/></svg>数据已修改，报告仍对应旧结果。建议重新生成。</div>` : ''}
        ${!full ? `<div class="report-stale">报告正文缺失，请重新生成。</div>` : ''}`;
    }

    async function generateReport() {
      const analysis = ensureFreshAnalysis();
      if (!analysis) return;
      if (!btnGenerate) return;
      const label = btnGenerate.textContent;
      btnGenerate.disabled = true;
      btnGenerate.textContent = '正在生成…';
      try {
        await new Promise(r => setTimeout(r, 30));
        const images = config.buildImages ? config.buildImages(analysis) : {};
        const meta = reportMeta();
        const built = HallReport.build(key, analysis, meta, images);
        const csv = config.getCSV ? config.getCSV(analysis) : null;
        Store.setReport(key, {
          markdown: built.markdown,
          title: built.title,
          summary: built.summary,
          inputHash: currentHash(),
          csv,
          images: Object.keys(images || {}).length
        });
        refreshReportStatus();
        U.toast('实验报告已生成并保存到工作区', 'success');
      } catch (err) {
        U.toast(err.message || '生成报告失败', 'error');
      } finally {
        btnGenerate.disabled = false;
        btnGenerate.textContent = label || '生成实验报告';
      }
    }

    function openPreview() {
      const full = storedReport();
      if (!full) { U.toast('还没有可预览的报告，请先生成', 'warning'); return; }
      HallReport.preview(full, {
        moduleKey: key,
        meta: reportMeta(),
        csv: storedCsv(),
        base: reportBase()
      });
    }

    function downloadMd() {
      const full = storedReport();
      if (!full) { U.toast('还没有可下载的报告', 'warning'); return; }
      HallReport.downloadMarkdown(full, reportBase());
      U.toast('Markdown 报告已开始下载', 'success');
    }
    function downloadZip() {
      const full = storedReport();
      if (!full) { U.toast('还没有可下载的报告', 'warning'); return; }
      HallReport.downloadBundle(full, key, storedCsv(), reportMeta(), reportBase());
      U.toast('报告包（含图表与 CSV）已开始下载', 'success');
    }

    /* ---------------- wiring ---------------- */
    function refreshChrome() {
      refreshStale();
      refreshReportStatus();
      if (saveBatchBtn) saveBatchBtn.disabled = !state.analysis || isStale();
      if (typeof config.onRefresh === 'function') {
        try { config.onRefresh(ctx); } catch (e) { /* noop */ }
      }
    }

    function init() {
      U.bindInputs(document, Store.state, (path, value) => {
        if (typeof config.onInput === 'function') {
          try { config.onInput(path, value, ctx); } catch (e) { /* noop */ }
        }
        refreshChrome();
      });
      steps = U.setupSteps(key, {
        onEnter: step => {
          if (step === 'analysis') { renderAnalysis(); refreshStale(); }
          if (step === 'batches') renderBatches();
          if (step === 'report') refreshReportStatus();
          if (typeof config.onEnter === 'function') {
            try { config.onEnter(step, ctx); } catch (e) { /* noop */ }
          }
        }
      });
      ctx.steps = steps;
      if (analyzeBtn) analyzeBtn.addEventListener('click', () => runAnalysis({}));
      if (staleEl) staleEl.addEventListener('click', e => {
        if (e.target.closest('[data-reanalyze]')) runAnalysis({});
      });
      if (saveBatchBtn) saveBatchBtn.addEventListener('click', saveBatch);
      if (btnGenerate) btnGenerate.addEventListener('click', generateReport);
      if (btnPreview) btnPreview.addEventListener('click', openPreview);
      if (btnMd) btnMd.addEventListener('click', downloadMd);
      if (btnZip) btnZip.addEventListener('click', downloadZip);
      const delReport = $('#btn-delete-report');
      if (delReport) delReport.addEventListener('click', async () => {
        const ok = await U.confirm({
          title: '删除当前模块的报告？',
          message: '报告正文将从本地工作区移除；原始数据与分析结果不受影响。',
          confirmText: '删除报告', danger: true, eyebrow: 'DELETE REPORT'
        });
        if (!ok) return;
        Store.deleteReport(key);
        refreshReportStatus();
        U.toast('报告已删除', 'info');
      });

      if (!state.analysis) emptyAnalysis();
      refreshStale();
      refreshReportStatus();
      if (typeof config.onReady === 'function') {
        try { config.onReady(ctx); } catch (err) {
          console.error('[HALL LAB] module init failed', err);
          U.toast('模块初始化失败：' + (err.message || err), 'error');
        }
      }
      refreshChrome();
    }

    return { ctx, init, runAnalysis, renderBatches, refreshReportStatus };
  }

  window.HallModule = { create };
})(window);

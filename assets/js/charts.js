/*
 * HALL LAB — chart engine
 * SVG for quantitative plots; canvas for dense 2-D field maps.
 * No external libraries, no CDN. Charts are self-contained for export.
 */
(function (window) {
  'use strict';

  const P = window.HallPhysics;
  const U = window.HallUI;
  const NS = 'http://www.w3.org/2000/svg';

  const COL = {
    surface: '#ffffff',
    plot: '#fcfdff',
    ink: '#0b1628',
    ink2: '#465872',
    muted: '#8391a5',
    grid: '#e7ecf4',
    axis: '#c5cede',
    blue: '#2a78d6',
    orange: '#eb6834',
    aqua: '#1baf7a',
    violet: '#6250d6',
    red: '#d03b3b',
    target: '#d03b3b'
  };
  const FONT = "'Segoe UI','PingFang SC','Microsoft YaHei','Noto Sans SC',sans-serif";
  const MONO = "'Cascadia Code','SFMono-Regular',Consolas,monospace";

  let measureCanvas = null;
  function measure(text, font) {
    if (!measureCanvas) measureCanvas = document.createElement('canvas');
    const ctx = measureCanvas.getContext('2d');
    ctx.font = font || `12px ${FONT}`;
    return ctx.measureText(String(text)).width;
  }

  function svgEl(tag, attrs, text) {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const k of Object.keys(attrs)) {
      if (attrs[k] === undefined || attrs[k] === null) continue;
      e.setAttribute(k, attrs[k]);
    }
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function txt(x, y, str, attrs) {
    return svgEl('text', Object.assign({ x, y, fill: COL.ink2, 'font-size': 12 }, attrs || {}), str);
  }
  function path(d, attrs) { return svgEl('path', Object.assign({ d, fill: 'none' }, attrs || {})); }

  function makeSVG(container, width, height, title, desc) {
    container.innerHTML = '';
    const svg = svgEl('svg', {
      viewBox: `0 0 ${width} ${height}`,
      role: 'img',
      'aria-label': title || '图表',
      preserveAspectRatio: 'xMidYMid meet'
    });
    svg.setAttribute('xmlns', NS);
    svg.style.width = '100%';
    svg.style.height = 'auto';
    svg.style.display = 'block';
    const style = svgEl('style');
    style.textContent = `text{font-family:${FONT};} .num{font-variant-numeric:tabular-nums;}`;
    svg.appendChild(style);
    svg.appendChild(svgEl('title', null, title || '图表'));
    if (desc) svg.appendChild(svgEl('desc', null, desc));
    svg.appendChild(svgEl('rect', { x: 0, y: 0, width, height, fill: COL.surface }));
    container.appendChild(svg);
    return svg;
  }

  function paddedDomain(values, opts) {
    opts = opts || {};
    const v = values.filter(Number.isFinite);
    if (!v.length) return [0, 1];
    let min = Math.min.apply(null, v), max = Math.max.apply(null, v);
    if (opts.includeZero) { min = Math.min(0, min); max = Math.max(0, max); }
    if (max === min) {
      const pad = Math.abs(min) * 0.1 || 1;
      min -= pad; max += pad;
    }
    const span = max - min;
    const pad = opts.pad == null ? 0.07 : opts.pad;
    return [min - span * pad, max + span * pad];
  }
  function scale(domain, range) {
    const [d0, d1] = domain, [r0, r1] = range;
    const k = (r1 - r0) / (d1 - d0 || 1);
    return v => r0 + (v - d0) * k;
  }

  function drawGrid(svg, plot, xTicks, yTicks, xs, ys, xStep, yStep) {
    const g = svgEl('g', { 'aria-hidden': 'true' });
    xTicks.forEach(t => {
      const x = xs(t);
      if (x < plot.x - 0.5 || x > plot.x + plot.w + 0.5) return;
      g.appendChild(svgEl('line', {
        x1: x, x2: x, y1: plot.y, y2: plot.y + plot.h,
        stroke: COL.grid, 'stroke-width': 1
      }));
    });
    yTicks.forEach(t => {
      const y = ys(t);
      if (y < plot.y - 0.5 || y > plot.y + plot.h + 0.5) return;
      g.appendChild(svgEl('line', {
        x1: plot.x, x2: plot.x + plot.w, y1: y, y2: y,
        stroke: COL.grid, 'stroke-width': 1
      }));
    });
    svg.appendChild(g);
  }

  function drawFrame(svg, plot, opts) {
    const g = svgEl('g');
    // zero lines
    if (opts.yZero != null && opts.yZero >= plot.y && opts.yZero <= plot.y + plot.h) {
      g.appendChild(svgEl('line', {
        x1: plot.x, x2: plot.x + plot.w, y1: opts.yZero, y2: opts.yZero,
        stroke: COL.axis, 'stroke-width': 1.2
      }));
    }
    if (opts.xZero != null && opts.xZero >= plot.x && opts.xZero <= plot.x + plot.w) {
      g.appendChild(svgEl('line', {
        x1: opts.xZero, x2: opts.xZero, y1: plot.y, y2: plot.y + plot.h,
        stroke: COL.axis, 'stroke-width': 1.2
      }));
    }
    g.appendChild(svgEl('rect', {
      x: plot.x, y: plot.y, width: plot.w, height: plot.h,
      fill: 'none', stroke: COL.axis, 'stroke-width': 1
    }));
    svg.appendChild(g);
  }

  function drawAxisLabels(svg, plot, cfg, xTicks, yTicks, xs, ys, xStep, yStep) {
    const g = svgEl('g');
    const tickFont = `11px ${FONT}`;
    yTicks.forEach(t => {
      const y = ys(t);
      if (y < plot.y - 0.5 || y > plot.y + plot.h + 0.5) return;
      g.appendChild(txt(plot.x - 10, y + 4, cfg.yFmt ? cfg.yFmt(t) : U.fmtTick(t, yStep), {
        'text-anchor': 'end', fill: COL.muted, 'font-size': 11, class: 'num'
      }));
    });
    xTicks.forEach(t => {
      const x = xs(t);
      if (x < plot.x - 0.5 || x > plot.x + plot.w + 0.5) return;
      g.appendChild(txt(x, plot.y + plot.h + 21, cfg.xFmt ? cfg.xFmt(t) : U.fmtTick(t, xStep), {
        'text-anchor': 'middle', fill: COL.muted, 'font-size': 11, class: 'num'
      }));
    });
    if (cfg.xTitle) {
      g.appendChild(txt(plot.x + plot.w / 2, plot.y + plot.h + 48, cfg.xTitle, {
        'text-anchor': 'middle', fill: COL.ink2, 'font-size': 12, 'font-weight': 600
      }));
    }
    if (cfg.yTitle) {
      const cx = plot.x - 55, cy = plot.y + plot.h / 2;
      g.appendChild(txt(0, 0, cfg.yTitle, {
        'text-anchor': 'middle', fill: COL.ink2, 'font-size': 12, 'font-weight': 600,
        transform: `translate(${cx},${cy}) rotate(-90)`
      }));
    }
    svg.appendChild(g);
  }

  function drawLegend(svg, items, x, y) {
    const g = svgEl('g', { 'aria-label': '图例' });
    let cx = x;
    items.forEach(item => {
      if (item.type === 'line') {
        g.appendChild(svgEl('line', {
          x1: cx, x2: cx + 18, y1: y, y2: y, stroke: item.color,
          'stroke-width': 2, 'stroke-linecap': 'round'
        }));
        cx += 24;
      } else if (item.type === 'dash') {
        g.appendChild(svgEl('line', {
          x1: cx, x2: cx + 18, y1: y, y2: y, stroke: item.color,
          'stroke-width': 1.6, 'stroke-dasharray': '5 4'
        }));
        cx += 24;
      } else if (item.type === 'rect') {
        g.appendChild(svgEl('rect', { x: cx, y: y - 5, width: 10, height: 10, rx: 2, fill: item.color }));
        cx += 16;
      } else {
        g.appendChild(svgEl('circle', {
          cx: cx + 5, cy: y, r: 4.5, fill: item.color,
          stroke: COL.surface, 'stroke-width': 2
        }));
        cx += 16;
      }
      const label = item.label;
      g.appendChild(txt(cx, y + 4, label, { fill: COL.ink2, 'font-size': 11.5 }));
      cx += measure(label, `11.5px ${FONT}`) + 22;
    });
    svg.appendChild(g);
  }

  function annotationBox(svg, x, y, lines, opts) {
    opts = opts || {};
    const font = `11.5px ${FONT}`;
    const w = Math.max.apply(null, lines.map(l => measure(l, font))) + 24;
    const lineH = 17;
    const h = lines.length * lineH + 14;
    const g = svgEl('g');
    g.appendChild(svgEl('rect', {
      x: x - w, y: y, width: w, height: h, rx: 8,
      fill: 'rgba(255,255,255,.94)', stroke: '#e3e9f2', 'stroke-width': 1
    }));
    lines.forEach((line, i) => {
      g.appendChild(txt(x - w + 12, y + 13 + i * lineH + 4, line, {
        fill: i === 0 ? COL.ink : COL.ink2,
        'font-size': 11.5,
        'font-weight': i === 0 ? 600 : 400
      }));
    });
    svg.appendChild(g);
  }

  function tooltipFor(container) {
    container.classList.add('chart-wrap');
    let tip = container.querySelector(':scope > .chart-tooltip');
    if (!tip) {
      tip = document.createElement('div');
      tip.className = 'chart-tooltip';
      tip.hidden = true;
      container.appendChild(tip);
    }
    return tip;
  }
  function hideTooltip(tip) { tip.hidden = true; }
  function showTooltip(tip, container, clientX, clientY, title, rows) {
    tip.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'tt-head';
    head.textContent = title;
    tip.appendChild(head);
    rows.forEach(r => {
      const row = document.createElement('div');
      row.className = 'tt-row';
      if (r.color) {
        const key = document.createElement('span');
        key.className = 'tt-key';
        key.style.background = r.color;
        row.appendChild(key);
      }
      const label = document.createElement('span');
      label.className = 'tt-label';
      label.textContent = r.label;
      const val = document.createElement('strong');
      val.className = 'tt-val';
      val.textContent = r.value;
      row.appendChild(label);
      row.appendChild(val);
      tip.appendChild(row);
    });
    tip.hidden = false;
    const cr = container.getBoundingClientRect();
    let x = clientX - cr.left + 14;
    let y = clientY - cr.top - tip.offsetHeight - 12;
    const maxX = container.clientWidth - tip.offsetWidth - 8;
    if (x > maxX) x = clientX - cr.left - tip.offsetWidth - 14;
    if (x < 8) x = 8;
    if (y < 6) y = clientY - cr.top + 18;
    tip.style.left = x + 'px';
    tip.style.top = y + 'px';
  }

  function clipGroup(svg, id, plot) {
    const defs = svgEl('defs');
    const cp = svgEl('clipPath', { id });
    cp.appendChild(svgEl('rect', { x: plot.x, y: plot.y, width: plot.w, height: plot.h }));
    defs.appendChild(cp);
    svg.appendChild(defs);
    return svgEl('g', { 'clip-path': `url(#${id})` });
  }

  /* ============================ scatter + fit ============================ */

  function scatterFit(container, cfg) {
    const points = (cfg.points || []).filter(p => Number.isFinite(p.x) && Number.isFinite(p.y));
    if (!points.length) {
      container.innerHTML = '<div class="chart-empty">暂无可绘制的数据</div>';
      return null;
    }
    const width = 760, height = 470;
    const m = { l: 72, r: 28, t: 62, b: 62 };
    const plot = { x: m.l, y: m.t, w: width - m.l - m.r, h: height - m.t - m.b };
    const fit = cfg.fit && Number.isFinite(cfg.fit.slope) ? cfg.fit : null;
    const ideal = cfg.ideal && Number.isFinite(cfg.ideal.slope) ? cfg.ideal : null;
    const yVals = points.map(p => p.y);
    if (fit) {
      yVals.push(fit.intercept + fit.slope * Math.min.apply(null, points.map(p => p.x)));
      yVals.push(fit.intercept + fit.slope * Math.max.apply(null, points.map(p => p.x)));
    }
    if (ideal) {
      yVals.push(ideal.intercept + ideal.slope * Math.min.apply(null, points.map(p => p.x)));
      yVals.push(ideal.intercept + ideal.slope * Math.max.apply(null, points.map(p => p.x)));
    }
    const xDomain = paddedDomain(points.map(p => p.x), { pad: 0.08 });
    const yDomain = paddedDomain(yVals, { pad: 0.09 });
    const xs = scale(xDomain, [plot.x, plot.x + plot.w]);
    const ys = scale(yDomain, [plot.y + plot.h, plot.y]);
    const xt = P.niceTicks(xDomain[0], xDomain[1], 6);
    const yt = P.niceTicks(yDomain[0], yDomain[1], 6);

    const svg = makeSVG(container, width, height, cfg.title || '散点与拟合图', cfg.desc);
    drawGrid(svg, plot, xt.ticks, yt.ticks, xs, ys, xt.step, yt.step);
    drawFrame(svg, plot, { yZero: ys(0), xZero: null });
    drawAxisLabels(svg, plot, Object.assign({}, cfg, {
      xTitle: cfg.xLabel ? `${cfg.xLabel}${cfg.xUnit ? ' / ' + cfg.xUnit : ''}` : '',
      yTitle: cfg.yLabel ? `${cfg.yLabel}${cfg.yUnit ? ' / ' + cfg.yUnit : ''}` : ''
    }), xt.ticks, yt.ticks, xs, ys, xt.step, yt.step);

    const legendItems = [
      { type: 'dot', color: COL.blue, label: cfg.pointName || '实测点' }
    ];
    if (fit) legendItems.push({ type: 'line', color: COL.orange, label: cfg.fitName || '线性拟合' });
    if (ideal) legendItems.push({ type: 'dash', color: COL.muted, label: ideal.label || '理想参考线' });
    drawLegend(svg, legendItems, plot.x, 30);

    const data = clipGroup(svg, 'clip-scatter', plot);

    if (ideal) {
      data.appendChild(svgEl('line', {
        x1: xs(xDomain[0]), y1: ys(ideal.intercept + ideal.slope * xDomain[0]),
        x2: xs(xDomain[1]), y2: ys(ideal.intercept + ideal.slope * xDomain[1]),
        stroke: COL.muted, 'stroke-width': 1.5, 'stroke-dasharray': '6 5'
      }));
    }
    if (fit) {
      const x0 = Math.min.apply(null, points.map(p => p.x));
      const x1 = Math.max.apply(null, points.map(p => p.x));
      data.appendChild(svgEl('line', {
        x1: xs(x0), y1: ys(fit.intercept + fit.slope * x0),
        x2: xs(x1), y2: ys(fit.intercept + fit.slope * x1),
        stroke: COL.orange, 'stroke-width': 2, 'stroke-linecap': 'round'
      }));
    }
    // points
    points.forEach(p => {
      data.appendChild(svgEl('circle', {
        cx: xs(p.x), cy: ys(p.y), r: 4.6,
        fill: COL.blue, stroke: COL.surface, 'stroke-width': 2
      }));
    });
    svg.appendChild(data);

    const tip = tooltipFor(container);
    const hit = svgEl('g');
    points.forEach(p => {
      const c = svgEl('circle', {
        cx: xs(p.x), cy: ys(p.y), r: 14, fill: 'transparent',
        tabindex: 0, role: 'img', 'aria-label': p.aria || `${cfg.xLabel}: ${p.x}, ${cfg.yLabel}: ${p.y}`
      });
      c.style.cursor = 'crosshair';
      const show = ev => {
        const pt = ev.touches ? ev.touches[0] : ev;
        let cx = ev.clientX, cy = ev.clientY;
        if (!cx || !cy) {
          const r = svg.getBoundingClientRect();
          const cr = container.getBoundingClientRect();
          cx = r.left - cr.left + xs(p.x) / width * r.width;
          cy = r.top - cr.top + ys(p.y) / height * r.height;
        }
        const rows = [
          { color: COL.blue, label: cfg.xLabel || 'x', value: `${U.fmt(p.x, cfg.xDigits == null ? 3 : cfg.xDigits)}${cfg.xUnit ? ' ' + cfg.xUnit : ''}` },
          { color: COL.blue, label: cfg.yLabel || 'y', value: `${U.fmt(p.y, cfg.yDigits == null ? 3 : cfg.yDigits)}${cfg.yUnit ? ' ' + cfg.yUnit : ''}` }
        ];
        if (p.extra) p.extra.forEach(e => rows.push(e));
        showTooltip(tip, container, cx, cy, p.title || '数据点', rows);
      };
      c.addEventListener('mouseenter', show);
      c.addEventListener('mousemove', show);
      c.addEventListener('focus', show);
      c.addEventListener('mouseleave', () => hideTooltip(tip));
      c.addEventListener('blur', () => hideTooltip(tip));
      c.appendChild(svgEl('title', null, p.aria || `${p.x}, ${p.y}`));
      hit.appendChild(c);
    });
    svg.appendChild(hit);

    if (cfg.annotation && cfg.annotation.length) {
      const lines = cfg.annotation.slice(0, 4);
      const w = Math.max.apply(null, lines.map(l => measure(l, `11.5px ${FONT}`))) + 24;
      annotationBox(svg, plot.x + plot.w - 12, plot.y + 12, lines);
      // annotationBox expects right edge x; it draws from x-w. Fine.
    }
    container._hallSVG = svg;
    return svg;
  }

  /* ============================ bars ============================ */

  function barChart(container, cfg) {
    const cats = cfg.categories || [];
    const values = (cfg.values || []).map(Number);
    const errors = (cfg.errors || []).map(v => Math.max(0, Number(v) || 0));
    if (!cats.length) {
      container.innerHTML = '<div class="chart-empty">暂无数据</div>';
      return null;
    }
    const width = 760, height = 440;
    const m = { l: 74, r: 30, t: 58, b: 76 };
    const plot = { x: m.l, y: m.t, w: width - m.l - m.r, h: height - m.t - m.b };
    const yVals = values.slice();
    values.forEach((v, i) => { if (errors[i]) { yVals.push(v + errors[i], v - errors[i]); } });
    if (cfg.target && Number.isFinite(cfg.target.value)) yVals.push(cfg.target.value);
    const yDomain = paddedDomain(yVals, { includeZero: true, pad: 0.12 });
    const ys = scale(yDomain, [plot.y + plot.h, plot.y]);
    const yt = P.niceTicks(yDomain[0], yDomain[1], 6);
    const band = plot.w / cats.length;
    const barW = Math.min(24, band * 0.42);
    const svg = makeSVG(container, width, height, cfg.title || '柱状对比图', cfg.desc);
    drawGrid(svg, plot, [], yt.ticks, null, ys, 1, yt.step);
    drawFrame(svg, plot, { yZero: ys(0) });
    drawAxisLabels(svg, plot, Object.assign({}, cfg, { xTitle: cfg.xTitle || '', yTitle: cfg.yTitle || '' }), [], yt.ticks, null, ys, 1, yt.step);

    const baseline = ys(0);
    const g = svgEl('g');
    const tip = tooltipFor(container);

    cats.forEach((cat, i) => {
      const cx = plot.x + band * (i + 0.5);
      const v = values[i];
      if (!Number.isFinite(v)) return;
      const vy = ys(v);
      const top = Math.min(vy, baseline), bot = Math.max(vy, baseline);
      const h = Math.max(0, bot - top);
      const x = cx - barW / 2;
      const r = Math.min(4, h / 2);
      let d;
      if (v >= 0) {
        d = `M${x},${baseline} L${x},${top + r} Q${x},${top} ${x + r},${top} L${x + barW - r},${top} Q${x + barW},${top} ${x + barW},${top + r} L${x + barW},${baseline} Z`;
      } else {
        d = `M${x},${baseline} L${x},${bot - r} Q${x},${bot} ${x + r},${bot} L${x + barW - r},${bot} Q${x + barW},${bot} ${x + barW},${bot - r} L${x + barW},${baseline} Z`;
      }
      g.appendChild(path(d, { fill: cfg.color || COL.blue }));
      if (errors[i]) {
        const eTop = ys(v + errors[i]), eBot = ys(v - errors[i]);
        g.appendChild(svgEl('line', {
          x1: cx, x2: cx, y1: eTop, y2: eBot,
          stroke: COL.ink2, 'stroke-width': 1.5
        }));
        g.appendChild(svgEl('line', { x1: cx - 6, x2: cx + 6, y1: eTop, y2: eTop, stroke: COL.ink2, 'stroke-width': 1.5 }));
        g.appendChild(svgEl('line', { x1: cx - 6, x2: cx + 6, y1: eBot, y2: eBot, stroke: COL.ink2, 'stroke-width': 1.5 }));
      }
      // value label
      const label = cfg.valueFmt ? cfg.valueFmt(v) : U.fmt(v, 2);
      const ly = v >= 0 ? top - 9 : bot + 16;
      g.appendChild(txt(cx, ly, label + (cfg.unit ? ' ' + cfg.unit : ''), {
        'text-anchor': 'middle', fill: COL.ink, 'font-size': 11, 'font-weight': 600, class: 'num'
      }));
      // category label (up to 2 lines)
      const lines = wrapCat(cat, 9);
      lines.forEach((line, li) => {
        g.appendChild(txt(cx, plot.y + plot.h + 20 + li * 14, line, {
          'text-anchor': 'middle', fill: COL.muted, 'font-size': 10.5
        }));
      });
      // hit target
      const hit = svgEl('rect', {
        x: cx - band / 2, y: plot.y, width: band, height: plot.h,
        fill: 'transparent', tabindex: 0, role: 'img',
        'aria-label': `${cat}: ${label}${cfg.unit ? ' ' + cfg.unit : ''}`
      });
      const show = ev => {
        let px = ev.clientX, py = ev.clientY;
        if (!px || !py) {
          const r = svg.getBoundingClientRect(), cr = container.getBoundingClientRect();
          px = r.left - cr.left + cx / width * r.width;
          py = r.top - cr.top + (top + bot) / 2 / height * r.height;
        }
        const rows = [{ color: cfg.color || COL.blue, label: cfg.valueLabel || '数值', value: `${label}${cfg.unit ? ' ' + cfg.unit : ''}` }];
        if (errors[i]) rows.push({ label: '扩展不确定度 (k=2)', value: `${U.fmt(errors[i], 2)}${cfg.unit ? ' ' + cfg.unit : ''}` });
        showTooltip(tip, container, px, py, cat, rows);
      };
      hit.addEventListener('mouseenter', show);
      hit.addEventListener('mousemove', show);
      hit.addEventListener('focus', show);
      hit.addEventListener('mouseleave', () => hideTooltip(tip));
      hit.addEventListener('blur', () => hideTooltip(tip));
      hit.appendChild(svgEl('title', null, `${cat}: ${label}`));
      g.appendChild(hit);
    });
    svg.appendChild(g);

    if (cfg.target && Number.isFinite(cfg.target.value)) {
      const ty = ys(cfg.target.value);
      svg.appendChild(svgEl('line', {
        x1: plot.x, x2: plot.x + plot.w, y1: ty, y2: ty,
        stroke: COL.target, 'stroke-width': 1.5, 'stroke-dasharray': '5 4'
      }));
      svg.appendChild(txt(plot.x + plot.w - 4, ty - 8, cfg.target.label || '目标线', {
        'text-anchor': 'end', fill: COL.target, 'font-size': 10.5, 'font-weight': 600
      }));
    }
    if (errors.some(e => e > 0)) {
      svg.appendChild(txt(plot.x + plot.w, plot.y - 16, '误差棒 = 扩展不确定度 U (k=2)', {
        'text-anchor': 'end', fill: COL.muted, 'font-size': 10.5
      }));
    }
    container._hallSVG = svg;
    return svg;
  }

  function wrapCat(s, max) {
    s = String(s);
    if (s.length <= max) return [s];
    const mid = Math.ceil(s.length / 2);
    return [s.slice(0, mid), s.slice(mid)].slice(0, 2);
  }

  /* ============================ batch line ============================ */

  function batchLine(container, cfg) {
    const labels = cfg.categories || [];
    const values = (cfg.values || []).map(Number);
    if (!labels.length) {
      container.innerHTML = '<div class="chart-empty">暂无批次数据</div>';
      return null;
    }
    const width = 760, height = 440;
    const m = { l: 74, r: 34, t: 58, b: 78 };
    const plot = { x: m.l, y: m.t, w: width - m.l - m.r, h: height - m.t - m.b };
    const yVals = values.slice();
    if (cfg.target && Number.isFinite(cfg.target.value)) yVals.push(cfg.target.value);
    const yDomain = paddedDomain(yVals, { includeZero: cfg.includeZero !== false, pad: 0.14 });
    const ys = scale(yDomain, [plot.y + plot.h, plot.y]);
    const yt = P.niceTicks(yDomain[0], yDomain[1], 6);
    const band = plot.w / Math.max(1, labels.length - 1);
    const xs = i => labels.length === 1 ? plot.x + plot.w / 2 : plot.x + band * i;
    const svg = makeSVG(container, width, height, cfg.title || '批次趋势图', cfg.desc);
    drawGrid(svg, plot, [], yt.ticks, null, ys, 1, yt.step);
    drawFrame(svg, plot, { yZero: ys(0) });
    drawAxisLabels(svg, plot, Object.assign({}, cfg, { xTitle: cfg.xTitle || '', yTitle: cfg.yTitle || '' }), [], yt.ticks, null, ys, 1, yt.step);

    if (cfg.target && Number.isFinite(cfg.target.value)) {
      const ty = ys(cfg.target.value);
      svg.appendChild(svgEl('line', {
        x1: plot.x, x2: plot.x + plot.w, y1: ty, y2: ty,
        stroke: COL.target, 'stroke-width': 1.5, 'stroke-dasharray': '5 4'
      }));
      svg.appendChild(txt(plot.x + plot.w - 4, ty - 8, cfg.target.label || '目标线', {
        'text-anchor': 'end', fill: COL.target, 'font-size': 10.5, 'font-weight': 600
      }));
    }

    const valid = values.map((v, i) => ({ v, i })).filter(o => Number.isFinite(o.v));
    if (valid.length > 1) {
      const d = valid.map((o, k) => `${k ? 'L' : 'M'}${xs(o.i)},${ys(o.v)}`).join(' ');
      svg.appendChild(path(d, { stroke: COL.blue, 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    }
    const tip = tooltipFor(container);
    valid.forEach(o => {
      const g = svgEl('g');
      g.appendChild(svgEl('circle', {
        cx: xs(o.i), cy: ys(o.v), r: 4.8, fill: COL.blue,
        stroke: COL.surface, 'stroke-width': 2
      }));
      const label = cfg.valueFmt ? cfg.valueFmt(o.v) : U.fmt(o.v, 2);
      const isLast = o.i === valid[valid.length - 1].i;
      if (isLast) {
        g.appendChild(txt(xs(o.i), ys(o.v) - 12, label + (cfg.unit ? ' ' + cfg.unit : ''), {
          'text-anchor': 'end', fill: COL.ink, 'font-size': 11, 'font-weight': 600, class: 'num'
        }));
      }
      const hit = svgEl('circle', {
        cx: xs(o.i), cy: ys(o.v), r: 15, fill: 'transparent',
        tabindex: 0, role: 'img', 'aria-label': `${labels[o.i]}: ${label}`
      });
      const show = ev => {
        let px = ev.clientX, py = ev.clientY;
        if (!px || !py) {
          const r = svg.getBoundingClientRect(), cr = container.getBoundingClientRect();
          px = r.left - cr.left + xs(o.i) / width * r.width;
          py = r.top - cr.top + ys(o.v) / height * r.height;
        }
        showTooltip(tip, container, px, py, labels[o.i], [
          { color: COL.blue, label: cfg.valueLabel || '数值', value: `${label}${cfg.unit ? ' ' + cfg.unit : ''}` }
        ]);
      };
      hit.addEventListener('mouseenter', show);
      hit.addEventListener('mousemove', show);
      hit.addEventListener('focus', show);
      hit.addEventListener('mouseleave', () => hideTooltip(tip));
      hit.addEventListener('blur', () => hideTooltip(tip));
      hit.appendChild(svgEl('title', null, `${labels[o.i]}: ${label}`));
      g.appendChild(hit);
      svg.appendChild(g);
    });
    labels.forEach((lab, i) => {
      const lines = wrapCat(lab, 10);
      lines.forEach((line, li) => {
        svg.appendChild(txt(xs(i), plot.y + plot.h + 20 + li * 14, line, {
          'text-anchor': 'middle', fill: COL.muted, 'font-size': 10.5
        }));
      });
    });
    container._hallSVG = svg;
    return svg;
  }

  /* ============================ axis curve ============================ */

  function axisCurve(container, cfg) {
    const samples = cfg.samples || [];
    const measured = (cfg.measured || []).filter(p => Number.isFinite(p.t) && Number.isFinite(p.z));
    if (!samples.length) {
      container.innerHTML = '<div class="chart-empty">暂无轴线数据</div>';
      return null;
    }
    const width = 760, height = 440;
    const m = { l: 74, r: 32, t: 62, b: 66 };
    const plot = { x: m.l, y: m.t, w: width - m.l - m.r, h: height - m.t - m.b };
    const yVals = samples.map(s => s.z).concat(measured.map(p => p.z));
    const xDomain = paddedDomain(samples.map(s => s.t), { pad: 0.06 });
    const yDomain = paddedDomain(yVals, { includeZero: true, pad: 0.1 });
    const xs = scale(xDomain, [plot.x, plot.x + plot.w]);
    const ys = scale(yDomain, [plot.y + plot.h, plot.y]);
    const xt = P.niceTicks(xDomain[0], xDomain[1], 6);
    const yt = P.niceTicks(yDomain[0], yDomain[1], 6);
    const svg = makeSVG(container, width, height, cfg.title || '轴线磁场分布', cfg.desc);
    drawGrid(svg, plot, xt.ticks, yt.ticks, xs, ys, xt.step, yt.step);
    drawFrame(svg, plot, { yZero: ys(0) });
    drawAxisLabels(svg, plot, cfg, xt.ticks, yt.ticks, xs, ys, xt.step, yt.step);
    drawLegend(svg, [
      { type: 'line', color: COL.blue, label: cfg.lineLabel || '插值曲线' },
      { type: 'dot', color: COL.orange, label: cfg.pointLabel || '邻近实测点' }
    ], plot.x, 30);

    const clip = clipGroup(svg, 'clip-axis', plot);
    const d = samples.map((s, i) => `${i ? 'L' : 'M'}${xs(s.t)},${ys(s.z)}`).join(' ');
    clip.appendChild(path(d, { stroke: COL.blue, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    measured.forEach(p => {
      clip.appendChild(svgEl('circle', {
        cx: xs(p.t), cy: ys(p.z), r: 4.2, fill: COL.orange,
        stroke: COL.surface, 'stroke-width': 2
      }));
    });
    svg.appendChild(clip);

    const cross = svgEl('g', { visibility: 'hidden' });
    const vline = svgEl('line', {
      y1: plot.y, y2: plot.y + plot.h, stroke: COL.ink2, 'stroke-width': 1,
      'stroke-dasharray': '3 3', opacity: .5
    });
    const dot = svgEl('circle', { r: 4.5, fill: COL.blue, stroke: COL.surface, 'stroke-width': 2 });
    cross.appendChild(vline); cross.appendChild(dot);
    svg.appendChild(cross);
    const tip = tooltipFor(container);
    const overlay = svgEl('rect', {
      x: plot.x, y: plot.y, width: plot.w, height: plot.h,
      fill: 'transparent', tabindex: 0, role: 'img',
      'aria-label': '轴线曲线，可用鼠标移动查看数值'
    });
    overlay.style.cursor = 'crosshair';
    function onMove(ev) {
      const r = svg.getBoundingClientRect();
      const cr = container.getBoundingClientRect();
      const pxInSvg = (ev.clientX - r.left) / r.width * width;
      if (pxInSvg < plot.x || pxInSvg > plot.x + plot.w) return;
      const tVal = xDomain[0] + (pxInSvg - plot.x) / plot.w * (xDomain[1] - xDomain[0]);
      let best = samples[0];
      for (const s of samples) if (Math.abs(s.t - tVal) < Math.abs(best.t - tVal)) best = s;
      cross.setAttribute('visibility', 'visible');
      vline.setAttribute('x1', xs(best.t)); vline.setAttribute('x2', xs(best.t));
      dot.setAttribute('cx', xs(best.t)); dot.setAttribute('cy', ys(best.z));
      const near = P.nearestPoint(measured.map(p => ({ x: p.t, y: 0, z: p.z, t: p.t })), best.t, 0);
      const rows = [
        { color: COL.blue, label: cfg.lineLabel || '插值 B', value: `${U.fmt(best.z, 3)} ${cfg.unit || 'mT'}` },
        { label: cfg.tLabel || '位置', value: `${U.fmt(best.t, 2)} cm` }
      ];
      if (near) rows.push({ color: COL.orange, label: '最近实测', value: `${U.fmt(near.point.z, 3)} ${cfg.unit || 'mT'} @ ${U.fmt(near.point.t, 1)} cm` });
      showTooltip(tip, container, ev.clientX, ev.clientY, cfg.axisLabel || '轴线采样', rows);
    }
    overlay.addEventListener('mousemove', onMove);
    overlay.addEventListener('mouseleave', () => {
      cross.setAttribute('visibility', 'hidden');
      hideTooltip(tip);
    });
    svg.appendChild(overlay);
    container._hallSVG = svg;
    return svg;
  }

  /* ============================ colour ramps ============================ */

  const SEQ = ['#f6fafe', '#cde2fb', '#9ec5f4', '#5598e7', '#2a78d6', '#184f95', '#0d366b'];
  const NEG = ['#f0efec', '#dbe9fb', '#b7d3f6', '#86b6ef', '#3987e5', '#1c5cab', '#0d366b'];
  const POS = ['#f0efec', '#fde4da', '#fbc4ad', '#f79777', '#eb6834', '#c94d1f', '#8f3312'];

  function hexToRgb(h) {
    const s = h.replace('#', '');
    return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  }
  function lerpColor(a, b, t) {
    const A = hexToRgb(a), B = hexToRgb(b);
    return `rgb(${Math.round(A[0] + (B[0] - A[0]) * t)},${Math.round(A[1] + (B[1] - A[1]) * t)},${Math.round(A[2] + (B[2] - A[2]) * t)})`;
  }
  function rampColor(stops, t) {
    t = Math.max(0, Math.min(1, t));
    const p = t * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(p));
    return lerpColor(stops[i], stops[i + 1], p - i);
  }

  function makeScale(colorMode, min, max) {
    if (!(max > min)) { max = min + 1; }
    const diverging = colorMode === 'diverging';
    let vmin = min, vmax = max;
    if (diverging) {
      if (min < 0 && max > 0) {
        const a = Math.max(Math.abs(min), Math.abs(max)); vmin = -a; vmax = a;
      }
    } else {
      vmin = 0;
      vmax = Math.max(Math.abs(min), Math.abs(max), 1e-9);
    }
    function colorFor(v) {
      if (diverging) {
        if (v >= 0) {
          const top = Math.max(0, vmax);
          return rampColor(POS, top ? v / top : 0);
        }
        const bottom = Math.min(0, vmin);
        return rampColor(NEG, bottom ? v / bottom : 0); // v negative, bottom negative → 0..1
      }
      // sequential encodes |B| magnitude; the sign is read from the tooltip / zero contour
      return rampColor(SEQ, Math.abs(v) / (vmax || 1));
    }
    const ticks = P.niceTicks(vmin, vmax, diverging ? 5 : 5).ticks;
    return { colorFor, vmin, vmax, diverging, ticks };
  }

  function colorbar(ctx, x, y, w, h, scaleObj, label, fontPx) {
    fontPx = fontPx || 22;
    const grad = ctx.createLinearGradient(0, y + h, 0, y);
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const v = scaleObj.vmin + (scaleObj.vmax - scaleObj.vmin) * t;
      grad.addColorStop(t, scaleObj.colorFor(v));
    }
    ctx.save();
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#c5cede';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + .5, y + .5, w - 1, h - 1);
    // rotate the label along the bar so long units never clip at the card edge
    ctx.save();
    ctx.translate(x - 16, y + h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = COL.ink2;
    ctx.font = `600 ${fontPx || 22}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 0);
    ctx.restore();
    ctx.font = `400 ${Math.max(14, (fontPx || 22) - 3)}px ${FONT}`;
    ctx.fillStyle = COL.muted;
    ctx.textBaseline = 'middle';
    const ticks = P.niceTicks(scaleObj.vmin, scaleObj.vmax, 5).ticks;
    ticks.forEach(t => {
      const yy = y + h - (t - scaleObj.vmin) / (scaleObj.vmax - scaleObj.vmin) * h;
      if (yy < y - 1 || yy > y + h + 1) return;
      ctx.strokeStyle = '#c5cede';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x + w, yy); ctx.lineTo(x + w + 6, yy); ctx.stroke();
      ctx.fillStyle = COL.ink2;
      ctx.fillText(U.fmt(t, Math.abs(t) < 10 ? 1 : 0), x + w + 10, yy);
    });
    ctx.restore();
  }

  function fieldGeom(cfg) {
    const width = cfg.width || 1120;
    const height = cfg.height || 800;
    const m = { l: 92, r: 168, t: 76, b: 100 };
    const availW = width - m.l - m.r, availH = height - m.t - m.b;
    const grid = cfg.grid;
    const xmin = grid.xs[0], xmax = grid.xs[grid.nx - 1];
    const ymin = grid.ys[0], ymax = grid.ys[grid.ny - 1];
    const aspect = (xmax - xmin) / (ymax - ymin || 1);
    let pw = availW, ph = availW / aspect;
    if (ph > availH) { ph = availH; pw = availH * aspect; }
    const plot = {
      x: m.l + (availW - pw) / 2,
      y: m.t + (availH - ph) / 2,
      w: pw, h: ph
    };
    const xs = scale([xmin, xmax], [plot.x, plot.x + plot.w]);
    const ys = scale([ymin, ymax], [plot.y + plot.h, plot.y]);
    return { width, height, plot, xs, ys, xmin, xmax, ymin, ymax, aspect, grid };
  }

  function drawFieldFrame(ctx, G, cfg, colorScale, scaleLabel) {
    const { plot, width, height, xmin, xmax, ymin, ymax } = G;
    ctx.save();
    ctx.fillStyle = COL.surface;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = COL.plot;
    ctx.fillRect(plot.x, plot.y, plot.w, plot.h);
    // subtitle
    if (cfg.subtitle) {
      ctx.fillStyle = COL.muted;
      ctx.font = `400 24px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(cfg.subtitle, plot.x, 34);
    }
    // ticks
    const xt = P.niceTicks(xmin, xmax, 6);
    const yt = P.niceTicks(ymin, ymax, 5);
    ctx.strokeStyle = COL.grid;
    ctx.lineWidth = 1;
    xt.ticks.forEach(t => {
      const x = G.xs(t);
      ctx.beginPath(); ctx.moveTo(x, plot.y); ctx.lineTo(x, plot.y + plot.h); ctx.stroke();
    });
    yt.ticks.forEach(t => {
      const y = G.ys(t);
      ctx.beginPath(); ctx.moveTo(plot.x, y); ctx.lineTo(plot.x + plot.w, y); ctx.stroke();
    });
    // zero contour emphasis
    ctx.strokeStyle = COL.axis;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(plot.x + .5, plot.y + .5, plot.w - 1, plot.h - 1);
    // labels
    ctx.fillStyle = COL.muted;
    ctx.font = `400 24px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    xt.ticks.forEach(t => {
      const x = G.xs(t);
      if (x < plot.x - 1 || x > plot.x + plot.w + 1) return;
      ctx.fillText(U.fmtTick(t, xt.step), x, plot.y + plot.h + 12);
    });
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    yt.ticks.forEach(t => {
      const y = G.ys(t);
      if (y < plot.y - 1 || y > plot.y + plot.h + 1) return;
      ctx.fillText(U.fmtTick(t, yt.step), plot.x - 12, y);
    });
    ctx.fillStyle = COL.ink2;
    ctx.font = `600 26px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('x / cm', plot.x + plot.w / 2, plot.y + plot.h + 48);
    ctx.save();
    ctx.translate(plot.x - 62, plot.y + plot.h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('y / cm', 0, 0);
    ctx.restore();
    // colorbar
    const cbx = plot.x + plot.w + 46;
    const cbw = 24;
    colorbar(ctx, cbx, plot.y, cbw, plot.h, colorScale, scaleLabel, 25);
    // watermark
    ctx.fillStyle = 'rgba(131,145,165,.55)';
    ctx.font = `600 16px ${MONO}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText('HALL LAB', width - 28, height - 22);
    ctx.restore();
  }

  function rasterHeat(ctx, G, colorFor, opts) {
    opts = opts || {};
    const { grid, plot } = G;
    const cw = grid.nx - 1, ch = grid.ny - 1;
    const off = document.createElement('canvas');
    off.width = cw; off.height = ch;
    const octx = off.getContext('2d');
    const img = octx.createImageData(cw, ch);
    for (let jj = 0; jj < ch; jj++) {
      const j = ch - 1 - jj;
      for (let i = 0; i < cw; i++) {
        const v = (grid.z[j][i] + grid.z[j][i + 1] + grid.z[j + 1][i] + grid.z[j + 1][i + 1]) / 4;
        const col = colorFor(v);
        const m = col.match(/\d+/g).map(Number);
        const k = (jj * cw + i) * 4;
        img.data[k] = m[0]; img.data[k + 1] = m[1]; img.data[k + 2] = m[2]; img.data[k + 3] = 255;
      }
    }
    octx.putImageData(img, 0, 0);
    ctx.save();
    ctx.beginPath();
    ctx.rect(plot.x, plot.y, plot.w, plot.h);
    ctx.clip();
    ctx.globalAlpha = opts.alpha == null ? 1 : opts.alpha;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, plot.x, plot.y, plot.w, plot.h);
    ctx.restore();
  }

  function contourLines(ctx, G, colorScale, opts) {
    opts = opts || {};
    const levels = P.contourLevels(G.grid.min, G.grid.max, {
      count: opts.count || 10,
      symmetric: colorScale.diverging
    });
    ctx.save();
    ctx.beginPath();
    ctx.rect(G.plot.x, G.plot.y, G.plot.w, G.plot.h);
    ctx.clip();
    const labelBoxes = [];
    levels.forEach((lev, idx) => {
      const segs = P.contourSegments(G.grid, lev);
      if (!segs.length) return;
      ctx.beginPath();
      segs.forEach(s => {
        ctx.moveTo(G.xs(s[0].x), G.ys(s[0].y));
        ctx.lineTo(G.xs(s[1].x), G.ys(s[1].y));
      });
      const zero = Math.abs(lev) < 1e-9;
      ctx.strokeStyle = zero ? 'rgba(11,22,40,.9)' : 'rgba(28,49,80,.62)';
      ctx.lineWidth = zero ? 2.4 : 1.25;
      ctx.stroke();
      // label: one per level, skip near edges and every other level if crowded
      if (levels.length <= 9 || idx % 2 === 0) {
        const pick = segs[Math.floor(segs.length * 0.58)];
        const mx = (pick[0].x + pick[1].x) / 2;
        const my = (pick[0].y + pick[1].y) / 2;
        const px = G.xs(mx), py = G.ys(my);
        if (px > G.plot.x + 30 && px < G.plot.x + G.plot.w - 30 &&
            py > G.plot.y + 20 && py < G.plot.y + G.plot.h - 20) {
          const label = U.fmt(lev, Math.abs(lev) < 10 ? 2 : 1);
          ctx.font = `600 20px ${FONT}`;
          const w = ctx.measureText(label).width + 12;
          const box = { x: px - w / 2, y: py - 12, w, h: 22 };
          const clash = labelBoxes.some(b => Math.abs(b.x - box.x) < (b.w + box.w) / 2 && Math.abs(b.y - box.y) < 18);
          if (!clash) {
            labelBoxes.push(box);
            ctx.fillStyle = 'rgba(255,255,255,.82)';
            ctx.beginPath();
            roundRect(ctx, box.x, box.y, box.w, box.h, 5);
            ctx.fill();
            ctx.fillStyle = COL.ink2;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, px, py);
          }
        }
      }
    });
    ctx.restore();
    return levels;
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawSelected(ctx, G, cfg) {
    if (!cfg.selected) return;
    const { x, y } = cfg.selected;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const px = G.xs(x), py = G.ys(y);
    if (px < G.plot.x || px > G.plot.x + G.plot.w || py < G.plot.y || py > G.plot.y + G.plot.h) return;
    const val = P.bilinear(G.grid, x, y);
    ctx.save();
    ctx.strokeStyle = 'rgba(11,22,40,.55)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(G.plot.x, py); ctx.lineTo(G.plot.x + G.plot.w, py);
    ctx.moveTo(px, G.plot.y); ctx.lineTo(px, G.plot.y + G.plot.h);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(px, py, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = COL.ink;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    // callout
    const label = `B = ${U.fmt(val, 2)} mT`;
    ctx.font = `600 21px ${FONT}`;
    const tw = ctx.measureText(label).width + 22;
    let bx = px + 14, by = py - 46;
    if (bx + tw > G.plot.x + G.plot.w - 6) bx = px - tw - 14;
    if (by < G.plot.y + 6) by = py + 16;
    ctx.fillStyle = 'rgba(11,22,40,.92)';
    ctx.beginPath();
    roundRect(ctx, bx, by, tw, 32, 7);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + tw / 2, by + 16);
    ctx.restore();
  }

  function drawArrows(ctx, G, grad, maxMag) {
    const { grid } = G;
    const stepI = Math.max(3, Math.round(grid.nx / 16));
    const stepJ = Math.max(3, Math.round(grid.ny / 12));
    const cellW = G.plot.w / (grid.nx - 1);
    const cellH = G.plot.h / (grid.ny - 1);
    const maxLen = Math.min(cellW * stepI, cellH * stepJ) * 0.82;
    ctx.save();
    ctx.beginPath();
    ctx.rect(G.plot.x, G.plot.y, G.plot.w, G.plot.h);
    ctx.clip();
    ctx.strokeStyle = 'rgba(20,40,70,.72)';
    ctx.fillStyle = 'rgba(20,40,70,.72)';
    ctx.lineWidth = 1.9;
    for (let j = 1; j < grid.ny - 1; j += stepJ) {
      for (let i = 1; i < grid.nx - 1; i += stepI) {
        const gx = grad.gx[j][i], gy = grad.gy[j][i];
        const mag = Math.hypot(gx, gy);
        if (!(mag > 1e-12)) continue;
        const frac = Math.pow(mag / maxMag, 0.72);
        const L = Math.max(4, maxLen * frac);
        const ux = gx / mag, uy = -gy / mag;
        const px = G.xs(grid.xs[i]), py = G.ys(grid.ys[j]);
        const x0 = px - ux * L * 0.38, y0 = py - uy * L * 0.38;
        const x1 = px + ux * L * 0.62, y1 = py + uy * L * 0.62;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        const head = Math.min(7, L * 0.32);
        const pxp = -uy, pyp = ux;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 - ux * head + pxp * head * 0.42, y1 - uy * head + pyp * head * 0.42);
        ctx.lineTo(x1 - ux * head - pxp * head * 0.42, y1 - uy * head - pyp * head * 0.42);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function renderField(canvas, cfg) {
    const G = fieldGeom(cfg);
    const ctx = canvas.getContext('2d');
    canvas.width = G.width;
    canvas.height = G.height;
    const mode = cfg.mode || 'heatmap';
    const grid = cfg.grid;
    let scaleObj, scaleLabel, levels;
    if (mode === 'gradient') {
      const grad = cfg.grad || P.gradientFromPoints(cfg.measured || [], grid);
      const maxMag = Math.max(grad.maxMag, 1e-9);
      scaleObj = makeScale('sequential', 0, maxMag);
      scaleLabel = '|∇B| / (mT·cm⁻¹)';
      drawFieldFrame(ctx, G, cfg, scaleObj, scaleLabel);
      rasterHeat(ctx, G, scaleObj.colorFor, { alpha: 0.42 });
      drawArrows(ctx, G, grad, maxMag);
      canvas._hallField = { G, scaleObj, grid, mode };
    } else {
      scaleObj = makeScale(cfg.colorMode || 'diverging', grid.min, grid.max);
      scaleLabel = (cfg.colorMode === 'sequential') ? '|B| / mT' : 'B / mT';
      drawFieldFrame(ctx, G, cfg, scaleObj, scaleLabel);
      rasterHeat(ctx, G, scaleObj.colorFor, { alpha: mode === 'contour' ? 0.82 : 1 });
      if (mode === 'contour') {
        levels = contourLines(ctx, G, scaleObj, { count: 12 });
      }
      canvas._hallField = { G, scaleObj, grid, mode, levels };
    }
    drawSelected(ctx, G, cfg);
    canvas._hallCfg = cfg;
    if (cfg.interactive !== false) bindField(canvas);
    return canvas._hallField;
  }

  function bindField(canvas) {
    if (canvas._hallBound) return;
    canvas._hallBound = true;
    const wrap = canvas.parentElement;
    if (!wrap) return;
    wrap.classList.add('field-canvas-wrap');
    if (!wrap.querySelector('.field-crosshair')) {
      const v = document.createElement('span');
      v.className = 'field-crosshair field-crosshair-v';
      const h = document.createElement('span');
      h.className = 'field-crosshair field-crosshair-h';
      wrap.appendChild(v); wrap.appendChild(h);
    }
    const tip = tooltipFor(wrap);
    const vline = wrap.querySelector('.field-crosshair-v');
    const hline = wrap.querySelector('.field-crosshair-h');

    function pointFromEvent(ev) {
      const info = canvas._hallField;
      if (!info) return null;
      const r = canvas.getBoundingClientRect();
      const scaleX = canvas.width / r.width;
      const scaleY = canvas.height / r.height;
      const px = (ev.clientX - r.left) * scaleX;
      const py = (ev.clientY - r.top) * scaleY;
      const { G } = info;
      if (px < G.plot.x || px > G.plot.x + G.plot.w || py < G.plot.y || py > G.plot.y + G.plot.h) return null;
      const x = G.xmin + (px - G.plot.x) / G.plot.w * (G.xmax - G.xmin);
      const y = G.ymin + (G.plot.y + G.plot.h - py) / G.plot.h * (G.ymax - G.ymin);
      return { x, y, px, py, info, r };
    }

    canvas.addEventListener('pointermove', ev => {
      const p = pointFromEvent(ev);
      const info = canvas._hallField;
      if (!p) {
        vline.style.opacity = '0'; hline.style.opacity = '0';
        hideTooltip(tip);
        return;
      }
      const r = p.r;
      const wrapRect = wrap.getBoundingClientRect();
      const cssX = p.px / canvas.width * r.width;
      const cssY = p.py / canvas.height * r.height;
      vline.style.left = cssX + 'px';
      hline.style.top = cssY + 'px';
      vline.style.height = (info.G.plot.h / canvas.height * r.height) + 'px';
      vline.style.top = (info.G.plot.y / canvas.height * r.height) + 'px';
      hline.style.width = (info.G.plot.w / canvas.width * r.width) + 'px';
      hline.style.left = (info.G.plot.x / canvas.width * r.width) + 'px';
      vline.style.opacity = '1'; hline.style.opacity = '1';
      const val = P.bilinear(info.grid, p.x, p.y);
      const near = P.nearestPoint((canvas._hallCfg.measured || []).map(q => ({ x: q.x, y: q.y, z: q.z })), p.x, p.y);
      const rows = [
        { color: COL.blue, label: '插值磁感应强度', value: `${U.fmt(val, 2)} mT` },
        { label: '坐标', value: `(${U.fmt(p.x, 1)}, ${U.fmt(p.y, 1)}) cm` }
      ];
      if (near) rows.push({ label: '最近实测点', value: `${U.fmt(near.point.z, 2)} mT · ${near.distance.toFixed(1)} cm` });
      showTooltip(tip, wrap, ev.clientX, ev.clientY, canvas._hallCfg.tooltipTitle || '磁场读数', rows);
    });
    canvas.addEventListener('pointerleave', () => {
      vline.style.opacity = '0'; hline.style.opacity = '0';
      hideTooltip(tip);
    });
    canvas.addEventListener('click', ev => {
      const p = pointFromEvent(ev);
      if (!p) return;
      const cfg = canvas._hallCfg;
      if (typeof cfg.onSelect === 'function') cfg.onSelect({ x: p.x, y: p.y });
    });
    canvas.addEventListener('keydown', ev => {
      const info = canvas._hallField;
      if (!info) return;
      const cfg = canvas._hallCfg;
      const stepX = (info.G.xmax - info.G.xmin) / 40;
      const stepY = (info.G.ymax - info.G.ymin) / 30;
      let cur = cfg.selected || { x: (info.G.xmin + info.G.xmax) / 2, y: (info.G.ymin + info.G.ymax) / 2 };
      let moved = true;
      switch (ev.key) {
        case 'ArrowLeft': cur = { x: P.clamp(cur.x - stepX, info.G.xmin, info.G.xmax), y: cur.y }; break;
        case 'ArrowRight': cur = { x: P.clamp(cur.x + stepX, info.G.xmin, info.G.xmax), y: cur.y }; break;
        case 'ArrowUp': cur = { x: cur.x, y: P.clamp(cur.y + stepY, info.G.ymin, info.G.ymax) }; break;
        case 'ArrowDown': cur = { x: cur.x, y: P.clamp(cur.y - stepY, info.G.ymin, info.G.ymax) }; break;
        default: moved = false;
      }
      if (moved) {
        ev.preventDefault();
        if (typeof cfg.onSelect === 'function') cfg.onSelect(cur);
      }
    });
  }

  function fieldPNG(cfg) {
    const c = document.createElement('canvas');
    renderField(c, Object.assign({}, cfg, { interactive: false }));
    return c.toDataURL('image/png');
  }

  /* ============================ export ============================ */

  function svgString(svgOrContainer) {
    const svg = svgOrContainer.tagName === 'svg' ? svgOrContainer : svgOrContainer.querySelector('svg');
    if (!svg) throw new Error('没有可导出的图表');
    const clone = svg.cloneNode(true);
    clone.setAttribute('xmlns', NS);
    clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
    return new XMLSerializer().serializeToString(clone);
  }
  function svgDataURI(svgOrContainer) {
    return U.svgToDataURI(svgString(svgOrContainer));
  }
  function downloadSVG(container, filename) {
    const s = svgString(container);
    U.download(filename || 'chart.svg', s, 'image/svg+xml;charset=utf-8');
  }
  function downloadPNG(canvas, filename) {
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = filename || 'chart.png';
    a.click();
  }

  window.HallCharts = {
    scatterFit, barChart, batchLine, axisCurve,
    renderField, fieldPNG, svgString, svgDataURI, downloadSVG, downloadPNG,
    COLORS: COL
  };
})(window);

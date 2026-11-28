/*
 * HALL LAB — physics & numerical core
 * Pure functions only: no DOM access. Loaded as a plain script or required by Node tests.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HallPhysics = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MU0 = 4 * Math.PI * 1e-7;          // T·m/A
  const T_PER_MT = 1e-3;                   // 1 mT = 1e-3 T
  const G_PER_MT = 10;                     // 1 mT = 10 G
  const FINITE_THRESHOLD = 10;             // L/D >= 10 → long-solenoid approximation

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function toNumber(v) {
    if (v === null || v === undefined || v === '') return NaN;
    if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
    const n = Number(String(v).trim().replace(/[,\s]/g, ''));
    return Number.isFinite(n) ? n : NaN;
  }
  function mean(values) {
    const v = values.filter(Number.isFinite);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN;
  }
  function sampleStdev(values) {
    const v = values.filter(Number.isFinite);
    if (v.length < 2) return 0;
    const m = mean(v);
    const ss = v.reduce((s, x) => s + (x - m) * (x - m), 0);
    return Math.sqrt(ss / (v.length - 1));
  }
  function hypot2(a, b) { return Math.sqrt(a * a + b * b); }

  /** Repeated-reading uncertainty: Type A + Type B (rectangular resolution). */
  function uncertainty(values, resolution) {
    const v = values.filter(Number.isFinite);
    const n = v.length;
    const m = n ? mean(v) : NaN;
    const s = n > 1 ? sampleStdev(v) : 0;
    const uA = n > 1 ? s / Math.sqrt(n) : 0;
    const uB = Number.isFinite(resolution) && resolution > 0 ? resolution / Math.sqrt(3) : 0;
    const uC = hypot2(uA, uB);
    return {
      n, mean: m, s, uA, uB, uC,
      expanded: 2 * uC,
      rel: Number.isFinite(m) && m !== 0 ? (uC / Math.abs(m)) * 100 : NaN
    };
  }

  /**
   * Centre field of a solenoid, in tesla.
   * L/D < 10 → finite-length centre correction: B = μ0·N·I / √(D² + L²)
   * L/D ≥ 10 → long-solenoid limit:            B = μ0·(N/L)·I
   * Lengths arrive in cm for lab convenience.
   */
  function solenoidField(opts) {
    const N = toNumber(opts.N);
    const Lcm = toNumber(opts.Lcm);
    const Dcm = toNumber(opts.Dcm);
    const I = toNumber(opts.I);
    if (!(N > 0)) throw new Error('匝数 N 必须为正数');
    if (!(Lcm > 0)) throw new Error('螺线管长度 L 必须为正数');
    if (!(Dcm > 0)) throw new Error('螺线管直径 D 必须为正数');
    if (!Number.isFinite(I)) throw new Error('电流 I 必须是数值');

    const L = Lcm / 100;
    const D = Dcm / 100;
    const ratio = L / D;
    const finite = ratio < FINITE_THRESHOLD;
    const BLong = (MU0 * (N / L)) * I;
    const BFinite = (MU0 * N * I) / Math.sqrt(D * D + L * L);
    const B = finite ? BFinite : BLong;
    return {
      B_T: B,
      B_mT: B / T_PER_MT,
      B_G: B / T_PER_MT * G_PER_MT,
      B_long_T: BLong,
      B_finite_T: BFinite,
      correction: BFinite / BLong,     // finite / long
      model: finite ? 'finite' : 'long',
      L, D, N, I,
      LoverD: ratio,
      threshold: FINITE_THRESHOLD
    };
  }

  /** Least-squares y = a + b x, plus fit diagnostics used across modules. */
  function linearFit(xs, ys) {
    if (!Array.isArray(xs) || !Array.isArray(ys) || xs.length !== ys.length) {
      throw new Error('拟合数据长度不一致');
    }
    const pts = [];
    for (let i = 0; i < xs.length; i++) {
      const x = Number(xs[i]), y = Number(ys[i]);
      if (Number.isFinite(x) && Number.isFinite(y)) pts.push([x, y]);
    }
    const n = pts.length;
    if (n < 2) throw new Error('至少需要 2 个有效数据点才能拟合');
    const xbar = mean(pts.map(p => p[0]));
    const ybar = mean(pts.map(p => p[1]));
    let Sxx = 0, Sxy = 0, Syy = 0;
    for (const [x, y] of pts) {
      Sxx += (x - xbar) * (x - xbar);
      Sxy += (x - xbar) * (y - ybar);
      Syy += (y - ybar) * (y - ybar);
    }
    if (!(Sxx > 1e-18)) throw new Error('自变量没有变化，无法拟合斜率');
    const slope = Sxy / Sxx;
    const intercept = ybar - slope * xbar;
    const fitted = pts.map(([x]) => intercept + slope * x);
    const residuals = pts.map(([, y], i) => y - fitted[i]);
    const SSE = residuals.reduce((s, r) => s + r * r, 0);
    const R2 = Syy > 1e-18 ? 1 - SSE / Syy : (SSE < 1e-18 ? 1 : 0);
    const dof = n - 2;
    const syx = dof > 0 ? Math.sqrt(SSE / dof) : NaN; // residual standard deviation
    const seSlope = dof > 0 ? syx / Math.sqrt(Sxx) : NaN;
    const seIntercept = dof > 0
      ? syx * Math.sqrt(1 / n + (xbar * xbar) / Sxx)
      : NaN;
    const maxAbsResidual = Math.max.apply(null, residuals.map(Math.abs));
    const xsAll = pts.map(p => p[0]), ysAll = pts.map(p => p[1]);
    const xMin = Math.min.apply(null, xsAll), xMax = Math.max.apply(null, xsAll);
    const yMin = Math.min.apply(null, ysAll), yMax = Math.max.apply(null, ysAll);
    const yRange = yMax - yMin;
    const nonlinearityPct = yRange > 1e-15 ? (maxAbsResidual / yRange) * 100 : 0;
    return {
      n, slope, intercept, residuals, fitted, SSE, R2,
      syx, seSlope, seIntercept, xbar, ybar, Sxx,
      maxAbsResidual, xMin, xMax, yMin, yMax, yRange,
      nonlinearityPct,
      linearityPct: 100 - nonlinearityPct
    };
  }

  /** Type-B slope uncertainty caused by a rectangular-reading resolution in y. */
  function slopeResolutionUncertainty(resolution, xs) {
    const v = xs.filter(Number.isFinite);
    if (v.length < 2 || !(resolution > 0)) return 0;
    const m = mean(v);
    const Sxx = v.reduce((s, x) => s + (x - m) * (x - m), 0);
    if (!(Sxx > 1e-18)) return 0;
    return (resolution / Math.sqrt(3)) / Math.sqrt(Sxx);
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function normalPair(rand) {
    let u = 0, v = 0;
    while (u === 0) u = rand();
    while (v === 0) v = rand();
    const mag = Math.sqrt(-2 * Math.log(u));
    return [mag * Math.cos(2 * Math.PI * v), mag * Math.sin(2 * Math.PI * v)];
  }

  /**
   * Type-B slope standard uncertainty for U(cosθ) from angle + voltage resolution.
   * Monte Carlo keeps the propagation honest without a fragile closed form.
   */
  function angleSlopeTypeB(opts) {
    const thetas = (opts.thetasDeg || []).map(Number).filter(Number.isFinite);
    const volts = (opts.voltages || []).map(Number).filter(Number.isFinite);
    if (thetas.length < 2 || thetas.length !== volts.length) return 0;
    const uTheta = (Number(opts.angleResolutionDeg) || 0) / Math.sqrt(3) * Math.PI / 180;
    const uVolt = (Number(opts.voltageResolution) || 0) / Math.sqrt(3);
    if (!(uTheta > 0) && !(uVolt > 0)) return 0;
    const trials = Math.max(50, Math.min(800, opts.trials || 400));
    const rand = mulberry32(opts.seed || 20261128);
    const slopes = [];
    for (let t = 0; t < trials; t++) {
      const xs = [], ys = [];
      for (let i = 0; i < thetas.length; i++) {
        let c = Math.cos((thetas[i] * Math.PI / 180) + (uTheta ? normalPair(rand)[0] * uTheta : 0));
        c = clamp(c, -1, 1);
        xs.push(c);
        ys.push(volts[i] + (uVolt ? normalPair(rand)[0] * uVolt : 0));
      }
      try { slopes.push(linearFit(xs, ys).slope); } catch (e) { /* skip degenerate trial */ }
    }
    return slopes.length > 2 ? sampleStdev(slopes) : 0;
  }

  /* ---------- 2-D field reconstruction ---------- */

  /** Inverse-distance-weighted reconstruction on a regular grid. */
  function interpolateIDW(points, opts) {
    opts = opts || {};
    const clean = [];
    for (const p of points || []) {
      const x = Number(p.x), y = Number(p.y), z = Number(p.z);
      if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) clean.push({ x, y, z });
    }
    if (clean.length < 1) throw new Error('没有可用的三维数据点 (x, y, B)');
    const nx = Math.max(4, Math.min(160, Math.round(opts.nx || 76)));
    const ny = Math.max(4, Math.min(160, Math.round(opts.ny || 54)));
    const power = Math.max(0.5, Math.min(6, Number(opts.power) || 2));
    const neighbors = Math.max(3, Math.min(64, Math.round(opts.neighbors || 16)));

    let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
    for (const p of clean) {
      xmin = Math.min(xmin, p.x); xmax = Math.max(xmax, p.x);
      ymin = Math.min(ymin, p.y); ymax = Math.max(ymax, p.y);
    }
    if (xmax - xmin < 1e-9) { xmin -= 1; xmax += 1; }
    if (ymax - ymin < 1e-9) { ymin -= 1; ymax += 1; }

    // Co-located readings are averaged so 1/0 never appears.
    const buckets = new Map();
    for (const p of clean) {
      const key = p.x.toFixed(6) + ',' + p.y.toFixed(6);
      if (!buckets.has(key)) buckets.set(key, { x: p.x, y: p.y, sum: 0, n: 0 });
      const b = buckets.get(key);
      b.sum += p.z; b.n++;
    }
    const unique = Array.from(buckets.values()).map(b => ({ x: b.x, y: b.y, z: b.sum / b.n }));

    const xs = [], ys = [], z = [];
    for (let j = 0; j < ny; j++) ys.push(ymin + (ymax - ymin) * j / (ny - 1));
    for (let i = 0; i < nx; i++) xs.push(xmin + (xmax - xmin) * i / (nx - 1));
    let zmin = Infinity, zmax = -Infinity;
    for (let j = 0; j < ny; j++) {
      const row = new Array(nx);
      for (let i = 0; i < nx; i++) {
        let exact = null;
        const dists = [];
        for (const p of unique) {
          const dx = xs[i] - p.x, dy = ys[j] - p.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 1e-14) { exact = p.z; break; }
          dists.push({ d2, z: p.z });
        }
        let val;
        if (exact !== null) {
          val = exact;
        } else {
          dists.sort((a, b) => a.d2 - b.d2);
          const k = Math.min(neighbors, dists.length);
          let wsum = 0, zsum = 0;
          for (let t = 0; t < k; t++) {
            const w = 1 / Math.pow(dists[t].d2, power / 2);
            wsum += w; zsum += w * dists[t].z;
          }
          val = wsum > 0 ? zsum / wsum : 0;
        }
        row[i] = val;
        zmin = Math.min(zmin, val); zmax = Math.max(zmax, val);
      }
      z.push(row);
    }
    return {
      xs, ys, z, nx, ny, power, n: clean.length, unique: unique.length,
      min: zmin, max: zmax,
      bounds: { xmin, xmax, ymin, ymax }
    };
  }

  function bilinear(grid, x, y) {
    const { xs, ys, z } = grid;
    const nx = xs.length, ny = ys.length;
    x = clamp(x, xs[0], xs[nx - 1]);
    y = clamp(y, ys[0], ys[ny - 1]);
    let i = 0, j = 0;
    while (i < nx - 2 && xs[i + 1] < x) i++;
    while (j < ny - 2 && ys[j + 1] < y) j++;
    const tx = (x - xs[i]) / (xs[i + 1] - xs[i] || 1);
    const ty = (y - ys[j]) / (ys[j + 1] - ys[j] || 1);
    const z00 = z[j][i], z10 = z[j][i + 1], z01 = z[j + 1][i], z11 = z[j + 1][i + 1];
    return (z00 * (1 - tx) + z10 * tx) * (1 - ty) + (z01 * (1 - tx) + z11 * tx) * ty;
  }

  /**
   * Gradient from a local weighted plane fit of the *measured* points.
   * More faithful than differencing a smoothed IDW raster, and exact for planar fields.
   */
  function gradientFromPoints(points, grid, opts) {
    opts = opts || {};
    const clean = (points || []).filter(p =>
      Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
    const neighbors = Math.max(6, Math.min(48, Math.round(opts.neighbors || 14)));
    const nx = grid.nx, ny = grid.ny;
    const gx = [], gy = [], mag = [];
    let maxMag = 0;
    for (let j = 0; j < ny; j++) {
      gx.push(new Array(nx)); gy.push(new Array(nx)); mag.push(new Array(nx));
      for (let i = 0; i < nx; i++) {
        const x0 = grid.xs[i], y0 = grid.ys[j];
        const dists = [];
        for (const p of clean) {
          const dx = p.x - x0, dy = p.y - y0;
          dists.push({ dx, dy, z: p.z, d2: dx * dx + dy * dy });
        }
        dists.sort((a, b) => a.d2 - b.d2);
        const k = Math.min(neighbors, dists.length);
        let Sw = 0, Swx = 0, Swy = 0, Swxx = 0, Swxy = 0, Swyy = 0;
        let Swz = 0, Swxz = 0, Swyz = 0;
        for (let t = 0; t < k; t++) {
          const q = dists[t];
          const w = 1 / Math.pow(q.d2 + 1e-6, 1.0);
          Sw += w; Swx += w * q.dx; Swy += w * q.dy;
          Swxx += w * q.dx * q.dx; Swxy += w * q.dx * q.dy; Swyy += w * q.dy * q.dy;
          Swz += w * q.z; Swxz += w * q.dx * q.z; Swyz += w * q.dy * q.z;
        }
        const A = [[Sw, Swx, Swy], [Swx, Swxx, Swxy], [Swy, Swxy, Swyy]];
        const rhs = [Swz, Swxz, Swyz];
        const sol = solve3(A, rhs);
        const bx = sol ? sol[1] : 0;
        const by = sol ? sol[2] : 0;
        gx[j][i] = bx; gy[j][i] = by;
        const m = hypot2(bx, by);
        mag[j][i] = m;
        maxMag = Math.max(maxMag, m);
      }
    }
    return { gx, gy, mag, maxMag, unit: 'mT/cm' };
  }

  function solve3(A, b) {
    const M = [
      [A[0][0], A[0][1], A[0][2], b[0]],
      [A[1][0], A[1][1], A[1][2], b[1]],
      [A[2][0], A[2][1], A[2][2], b[2]]
    ];
    const det =
      M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) -
      M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) +
      M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
    if (!(Math.abs(det) > 1e-18)) return null;
    for (let col = 0; col < 3; col++) {
      let piv = col;
      for (let r = col + 1; r < 3; r++) if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
      if (piv !== col) { const tmp = M[col]; M[col] = M[piv]; M[piv] = tmp; }
      const pv = M[col][col];
      for (let c = col; c < 4; c++) M[col][c] /= pv;
      for (let r = 0; r < 3; r++) {
        if (r === col) continue;
        const f = M[r][col];
        for (let c = col; c < 4; c++) M[r][c] -= f * M[col][c];
      }
    }
    return [M[0][3], M[1][3], M[2][3]];
  }

  function gradientField(grid) {
    const { xs, ys, z, nx, ny } = grid;
    const gx = [], gy = [], mag = [];
    let maxMag = 0;
    for (let j = 0; j < ny; j++) {
      gx.push(new Array(nx)); gy.push(new Array(nx)); mag.push(new Array(nx));
      for (let i = 0; i < nx; i++) {
        const i0 = Math.max(0, i - 1), i1 = Math.min(nx - 1, i + 1);
        const j0 = Math.max(0, j - 1), j1 = Math.min(ny - 1, j + 1);
        const dx = xs[i1] - xs[i0] || 1;
        const dy = ys[j1] - ys[j0] || 1;
        const gxi = (z[j][i1] - z[j][i0]) / dx;
        const gyi = (z[j1][i] - z[j0][i]) / dy;
        gx[j][i] = gxi; gy[j][i] = gyi;
        const m = hypot2(gxi, gyi);
        mag[j][i] = m;
        maxMag = Math.max(maxMag, m);
      }
    }
    return { gx, gy, mag, maxMag, unit: 'mT/cm' };
  }

  function niceStep(span, target) {
    span = Math.abs(span);
    if (!(span > 0) || !Number.isFinite(span)) return 1;
    const raw = span / Math.max(1, target || 6);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const norm = raw / mag;
    let step;
    if (norm <= 1) step = 1;
    else if (norm <= 2) step = 2;
    else if (norm <= 2.5) step = 2.5;
    else if (norm <= 5) step = 5;
    else step = 10;
    return step * mag;
  }

  function niceTicks(min, max, target) {
    min = Number(min); max = Number(max);
    if (!Number.isFinite(min) || !Number.isFinite(max)) { min = 0; max = 1; }
    if (max < min) { const t = min; min = max; max = t; }
    if (max === min) { const pad = Math.abs(min) * 0.1 || 1; min -= pad; max += pad; }
    const step = niceStep(max - min, target || 6);
    const start = Math.ceil(min / step - 1e-9) * step;
    const end = Math.floor(max / step + 1e-9) * step;
    const ticks = [];
    for (let v = start; v <= end + step * 1e-6; v += step) ticks.push(Math.abs(v) < step * 1e-9 ? 0 : v);
    if (ticks.length < 2) ticks.push(min, max);
    return { ticks, step, min, max };
  }

  function contourLevels(min, max, opts) {
    opts = opts || {};
    const count = opts.count || 10;
    if (!(max > min)) return [];
    if (opts.symmetric !== false && min < 0 && max > 0) {
      const vmax = Math.max(Math.abs(min), Math.abs(max));
      const step = niceStep(2 * vmax, count);
      const start = Math.ceil(-vmax / step - 1e-9) * step;
      const end = Math.floor(vmax / step + 1e-9) * step;
      const levels = [];
      for (let v = start; v <= end + step * 1e-6; v += step) {
        if (v > min + 1e-12 && v < max - 1e-12) levels.push(Math.abs(v) < step * 1e-9 ? 0 : v);
      }
      return levels;
    }
    const step = niceStep(max - min, count);
    const levels = [];
    for (let v = Math.ceil(min / step + 1e-9) * step; v < max - 1e-12; v += step) levels.push(v);
    return levels;
  }

  /** Marching squares; returns straight contour segments in data coordinates. */
  function contourSegments(grid, level) {
    const { xs, ys, z, nx, ny } = grid;
    const out = [];
    const lerp = (a, b, za, zb) => {
      const d = zb - za;
      if (Math.abs(d) < 1e-15) return 0.5;
      return clamp((level - za) / d, 0, 1);
    };
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const x0 = xs[i], x1 = xs[i + 1], y0 = ys[j], y1 = ys[j + 1];
        const z00 = z[j][i], z10 = z[j][i + 1], z11 = z[j + 1][i + 1], z01 = z[j + 1][i];
        let idx = 0;
        if (z00 > level) idx |= 1;
        if (z10 > level) idx |= 2;
        if (z11 > level) idx |= 4;
        if (z01 > level) idx |= 8;
        if (idx === 0 || idx === 15) continue;
        const B = { x: x0 + lerp(x0, x1, z00, z10) * (x1 - x0), y: y0 };
        const R = { x: x1, y: y0 + lerp(y0, y1, z10, z11) * (y1 - y0) };
        const T = { x: x0 + lerp(x0, x1, z01, z11) * (x1 - x0), y: y1 };
        const L = { x: x0, y: y0 + lerp(y0, y1, z00, z01) * (y1 - y0) };
        const push = (a, b) => out.push([a, b]);
        const centerAbove = (z00 + z10 + z11 + z01) / 4 > level;
        switch (idx) {
          case 1: push(L, B); break;
          case 2: push(B, R); break;
          case 3: push(L, R); break;
          case 4: push(R, T); break;
          case 5:
            if (centerAbove) { push(L, T); push(B, R); }
            else { push(L, B); push(R, T); }
            break;
          case 6: push(B, T); break;
          case 7: push(L, T); break;
          case 8: push(T, L); break;
          case 9: push(T, B); break;
          case 10:
            if (centerAbove) { push(L, B); push(R, T); }
            else { push(B, R); push(L, T); }
            break;
          case 11: push(R, T); break;
          case 12: push(R, L); break;
          case 13: push(B, R); break;
          case 14: push(L, B); break;
          default: break;
        }
      }
    }
    return out;
  }

  /** Sample B along x = const or y = const. */
  function sampleAxis(grid, which, offset, count) {
    const n = Math.max(40, Math.min(500, count || 240));
    const samples = [];
    if (which === 'x') {
      const y = clamp(offset, grid.ys[0], grid.ys[grid.ny - 1]);
      for (let i = 0; i < n; i++) {
        const x = grid.xs[0] + (grid.xs[grid.nx - 1] - grid.xs[0]) * i / (n - 1);
        samples.push({ t: x, z: bilinear(grid, x, y) });
      }
      return { samples, which: 'x', fixed: offset, tLabel: 'x (cm)', fixedLabel: 'y' };
    }
    const x = clamp(offset, grid.xs[0], grid.xs[grid.nx - 1]);
    for (let i = 0; i < n; i++) {
      const y = grid.ys[0] + (grid.ys[grid.ny - 1] - grid.ys[0]) * i / (n - 1);
      samples.push({ t: y, z: bilinear(grid, x, y) });
    }
    return { samples, which: 'y', fixed: offset, tLabel: 'y (cm)', fixedLabel: 'x' };
  }

  function nearestPoint(points, x, y) {
    let best = null, bestD2 = Infinity;
    for (const p of points || []) {
      const d2 = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
      if (d2 < bestD2) { bestD2 = d2; best = p; }
    }
    return best ? { point: best, distance: Math.sqrt(bestD2) } : null;
  }

  function statsOf(values) {
    const v = values.filter(Number.isFinite);
    if (!v.length) return { n: 0, mean: NaN, min: NaN, max: NaN, absMean: NaN };
    return {
      n: v.length,
      mean: mean(v),
      min: Math.min.apply(null, v),
      max: Math.max.apply(null, v),
      absMean: mean(v.map(Math.abs))
    };
  }

  /** Stable 32-bit fingerprint for detecting "analysis is stale". */
  function hashString(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  return {
    MU0, T_PER_MT, G_PER_MT, FINITE_THRESHOLD,
    clamp, toNumber, mean, sampleStdev, hypot2,
    uncertainty, solenoidField, linearFit, slopeResolutionUncertainty,
    mulberry32, normalPair, angleSlopeTypeB,
    interpolateIDW, bilinear, gradientField, gradientFromPoints,
    niceStep, niceTicks, contourLevels, contourSegments, sampleAxis,
    nearestPoint, statsOf, hashString
  };
});

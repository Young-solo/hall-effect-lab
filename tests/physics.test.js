const P = require('../assets/js/physics.js');
let passed = 0, failed = 0;
function ok(cond, msg) {
  if (cond) { passed++; }
  else { failed++; console.error('FAIL:', msg); }
}
function close(a, b, tol, msg) { ok(Math.abs(a - b) <= tol, `${msg} (got ${a}, want ${b}±${tol})`); }

// --- solenoid ---
const s1 = P.solenoidField({ N: 500, Lcm: 15, Dcm: 2.5, I: 1 });
ok(s1.model === 'finite', 'L/D=6 must use finite model');
close(s1.B_mT, 4.132, 0.01, 'finite field mT');
close(s1.correction, 0.9864, 0.001, 'finite/long correction');
const s2 = P.solenoidField({ N: 500, Lcm: 30, Dcm: 2.5, I: 1 });
ok(s2.model === 'long', 'L/D=12 must use long model');
close(s2.B_mT, 2.0944, 0.001, 'long field mT');

// --- stats ---
const u = P.uncertainty([2249.8, 2250.2, 2249.6, 2250.4, 2250.0], 0.1);
close(u.mean, 2250.0, 1e-9, 'U0 mean');
close(u.s, 0.316227766, 1e-6, 'U0 sample stdev');
close(u.uA, 0.141421356, 1e-6, 'U0 uA');
close(u.uB, 0.0577350269, 1e-7, 'U0 uB');
close(u.uC, Math.hypot(u.uA, u.uB), 1e-12, 'U0 uC');

// --- fit ---
const xs = [0, 1, 2, 3, 4];
const ys = [1.1, 4.9, 9.2, 13.8, 18.9];
const f = P.linearFit(xs, ys);
close(f.slope, 4.45, 0.01, 'fit slope');
close(f.R2, 0.996964, 0.0001, 'fit R2');
ok(f.seSlope > 0 && f.seSlope < 0.2, 'fit slope SE');
close(f.linearityPct, 97.6404, 0.01, 'linearity pct');

// exact line
const fe = P.linearFit([0, 1, 2], [2, 5, 8]);
close(fe.slope, 3, 1e-12, 'exact slope');
close(fe.intercept, 2, 1e-12, 'exact intercept');
close(fe.R2, 1, 1e-12, 'exact R2');

// slope resolution uncertainty
const su = P.slopeResolutionUncertainty(0.1, [0, 1, 2, 3, 4]);
close(su, 0.1 / Math.sqrt(3) / Math.sqrt(10), 1e-12, 'slope resolution uB');

// angle MC reproducible
const th = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90];
const volts = th.map(t => 2250 + 10.1 * 4.2 * Math.cos(t * Math.PI / 180));
const a1 = P.angleSlopeTypeB({ thetasDeg: th, voltages: volts, angleResolutionDeg: 0.5, voltageResolution: 0.2, trials: 300, seed: 7 });
const a2 = P.angleSlopeTypeB({ thetasDeg: th, voltages: volts, angleResolutionDeg: 0.5, voltageResolution: 0.2, trials: 300, seed: 7 });
ok(a1 > 0 && a1 === a2, 'angle MC deterministic & positive');

// --- ticks ---
const nt = P.niceTicks(-2.3, 8.7, 6);
ok(nt.ticks.length >= 4, 'nice ticks count');
ok(nt.ticks.includes(0), 'nice ticks includes zero');
const lv = P.contourLevels(-10, 12, { count: 8 });
ok(lv.includes(0), 'contour levels include zero');
ok(lv.every(v => v > -10 && v < 12), 'contour levels in range');

// --- IDW + contour + gradient ---
const pts = [];
for (let y = -2; y <= 2; y += 2) {
  for (let x = -2; x <= 2; x += 2) {
    pts.push({ x, y, z: x + 2 * y });
  }
}
const grid = P.interpolateIDW(pts, { nx: 21, ny: 21 });
close(P.bilinear(grid, 0, 0), 0, 1e-9, 'IDW exact at measured node');
close(P.bilinear(grid, 2, 2), 6, 1e-9, 'IDW exact at corner node');
ok(P.bilinear(grid, 1, 1) > 1.5 && P.bilinear(grid, 1, 1) < 3.5, 'IDW in-plane interpolation');
const segs = P.contourSegments(grid, 0);
ok(segs.length > 0, 'contour segments exist');
const grad = P.gradientFromPoints(pts, grid);
close(grad.gx[10][10], 1, 1e-6, 'local gradient gx');
close(grad.gy[10][10], 2, 1e-6, 'local gradient gy');
const gradf = P.gradientField(grid);
ok(gradf.maxMag > 0, 'finite-difference gradient exists');
const axis = P.sampleAxis(grid, 'x', 0, 51);
ok(axis.samples.length === 51, 'axis sample count');
close(axis.samples[25].z, 0, 1e-9, 'axis sample center');
const near = P.nearestPoint([{x:0,y:0,z:1},{x:3,y:4,z:2}], 0.5, 0.5);
close(near.distance, Math.sqrt(0.5), 1e-12, 'nearest point distance');
ok(P.hashString('abc') === P.hashString('abc') && P.hashString('abc') !== P.hashString('abd'), 'hash stable');

// --- Monte Carlo calibration recovery ---
const rand = P.mulberry32(42);
const calX = [], calY = [];
const U0 = 2250;
for (let i = 1; i <= 10; i++) {
  const I = i / 10;
  const B = P.solenoidField({ N: 500, Lcm: 15, Dcm: 2.5, I }).B_mT;
  calX.push(B);
  calY.push(U0 + 10.05 * B + (rand() - 0.5) * 0.2);
}
const calFit = P.linearFit(calX, calY.map(v => v - U0));
close(calFit.slope, 10.05, 0.05, 'calibration recovers sensitivity');
ok(calFit.R2 > 0.999, 'calibration R2 high');

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

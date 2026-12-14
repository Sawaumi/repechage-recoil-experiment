import { CONFIG } from './config.js';

const APPROACH_FUNCS = ['倒数逼近', '指数逼近'];
const approachViewPos = { a: 1, b: 0, c: 1 };
const approachViewRot = { a: 1, b: 0, c: 1 };
/* =====================================================================
   11. 开火
   ===================================================================== */
// 后坐力曲线：横轴为连续开火时间 (ms)，纵轴为倍率（标准值 1）。
// 关键帧之间使用单调三次 Hermite 插值，曲线平滑且不过冲。
// ==== SECTION: 后坐曲线采样 / 包络逼近函数 ====
function curveTangents(points) {
  const n = points.length;
  const m = new Array(n).fill(0);
  if (n < 2) return m;
  const d = new Array(n - 1).fill(0);
  for (let i = 0; i < n - 1; i++) {
    const dt = Math.max(1e-6, points[i + 1].t - points[i].t);
    d[i] = (points[i + 1].v - points[i].v) / dt;
  }
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  }
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const tau = 3 / Math.sqrt(s);
      m[i] = tau * a * d[i];
      m[i + 1] = tau * b * d[i];
    }
  }
  return m;
}

function sampleRecoilCurve(points, t) {
  if (!points || !points.length) return 1;
  if (points.length === 1) return points[0].v;
  if (t <= points[0].t) return points[0].v;
  const last = points[points.length - 1];
  if (t >= last.t) return last.v;

  let i = 0;
  while (i < points.length - 2 && t > points[i + 1].t) i++;
  const p0 = points[i];
  const p1 = points[i + 1];
  const dt = Math.max(1e-6, p1.t - p0.t);
  const s = (t - p0.t) / dt;
  const s2 = s * s;
  const s3 = s2 * s;
  const m = curveTangents(points);
  return (2 * s3 - 3 * s2 + 1) * p0.v +
    (s3 - 2 * s2 + s) * dt * m[i] +
    (-2 * s3 + 3 * s2) * p1.v +
    (s3 - s2) * dt * m[i + 1];
}

function approachFuncSuffix(func) {
  return func === APPROACH_FUNCS[1] ? 'F2' : 'F1';
}

function approachParamPrefix(axis, func) {
  const axisKey = axis === 'pos' ? 'Pos' : 'Rot';
  return `envelopeApproach${axisKey}${approachFuncSuffix(func)}`;
}

function currentApproachFunc(axis) {
  const key = axis === 'pos' ? 'envelopeApproachFuncPos' : 'envelopeApproachFuncRot';
  const func = CONFIG.viewmodel[key];
  return APPROACH_FUNCS.includes(func) ? func : APPROACH_FUNCS[0];
}

function getApproachParams(axis, func) {
  const prefix = approachParamPrefix(axis, func);
  return {
    a: CONFIG.viewmodel[prefix + 'A'] ?? 1,
    b: CONFIG.viewmodel[prefix + 'B'] ?? 0,
    c: CONFIG.viewmodel[prefix + 'C'] ?? 1
  };
}

function writeApproachParams(axis, func, view) {
  const prefix = approachParamPrefix(axis, func);
  CONFIG.viewmodel[prefix + 'A'] = view.a;
  CONFIG.viewmodel[prefix + 'B'] = view.b;
  CONFIG.viewmodel[prefix + 'C'] = view.c;
}

function syncApproachViews() {
  Object.assign(approachViewPos, getApproachParams('pos', currentApproachFunc('pos')));
  Object.assign(approachViewRot, getApproachParams('rot', currentApproachFunc('rot')));
}

function envelopeApproachY(a, b, c, x, func) {
  const aa = Math.max(0, Number.isFinite(a) ? a : 1);
  const bb = Math.max(0, Number.isFinite(b) ? b : 0);
  const cc = Math.max(0, Number.isFinite(c) ? c : 1);
  if (aa <= 0) return cc + bb;
  if (func === APPROACH_FUNCS[1]) {
    return cc + bb - cc * Math.exp(-x / aa);
  }
  return cc + bb - (cc * aa) / (x + aa);
}

export { syncApproachViews, APPROACH_FUNCS, approachViewPos, approachViewRot,
  writeApproachParams, currentApproachFunc, approachParamPrefix, sampleRecoilCurve,
  envelopeApproachY, getApproachParams };

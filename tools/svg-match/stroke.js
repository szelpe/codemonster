// Tools for open strokes (fill="none": creases, mouth lines, toe lines).
// Usage:
//   node stroke.js fit <in-model> <out-model> <text>
//       Replace every open pts stroke whose line contains <text> with ONE least-squares cubic
//       Bezier (endpoints kept). Multi-anchor strokes wobble between unevenly spaced anchors;
//       a single cubic can't.
//   node stroke.js extend <in-model> <out-model> <text> [px=1.5] [end|start|both]
//       Lengthen single-cubic strokes (d="M.. C..") by px along their own curve, leaving the
//       existing part unchanged. Use before clipping a stroke to a shape so it stops exactly on
//       that shape's edge: add clip-path="url(#..)" with a <clipPath><use href="#shape"/></clipPath>.
//       (Moving the end point while keeping the control points reshapes the whole curve — don't.)
// <text> selects lines by substring, e.g. 'stroke="#1d78bc"'.
const fs = require('fs');
const { ptsToD } = require('./gen.js');
const [mode, inP, outP, text, ...rest] = process.argv.slice(2);
if (!['fit', 'extend'].includes(mode) || !text) { console.log('usage: see header'); process.exit(1); }
const r = v => +v.toFixed(2);
let n = 0;
const lines = fs.readFileSync(inP, 'utf8').split('\n');

function sample(d) {
  const t = d.match(/[MC]|-?\d*\.?\d+/g); let i = 0, cur; const P = [], num = () => +t[i++];
  while (i < t.length) {
    const c = t[i++];
    if (c === 'M') { cur = [num(), num()]; P.push(cur); continue; }
    const a = [num(), num()], b = [num(), num()], p = [num(), num()];
    for (let k = 1; k <= 30; k++) { const u = k / 30, v = 1 - u; P.push([0, 1].map(j => v * v * v * cur[j] + 3 * v * v * u * a[j] + 3 * v * u * u * b[j] + u * u * u * p[j])); }
    cur = p;
  }
  return P;
}
function fitCubic(P) {
  const L = [0];
  for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const p0 = P[0], p3 = P.at(-1); let a11 = 0, a12 = 0, a22 = 0; const bx = [0, 0], by = [0, 0];
  for (let i = 0; i < P.length; i++) {
    const t = L[i] / L.at(-1), v = 1 - t, B0 = v * v * v, B1 = 3 * v * v * t, B2 = 3 * v * t * t, B3 = t * t * t;
    const rx = P[i][0] - B0 * p0[0] - B3 * p3[0], ry = P[i][1] - B0 * p0[1] - B3 * p3[1];
    a11 += B1 * B1; a12 += B1 * B2; a22 += B2 * B2; bx[0] += B1 * rx; bx[1] += B2 * rx; by[0] += B1 * ry; by[1] += B2 * ry;
  }
  const det = a11 * a22 - a12 * a12, sol = b => [(b[0] * a22 - b[1] * a12) / det, (a11 * b[1] - a12 * b[0]) / det];
  const X = sol(bx), Y = sol(by);
  return `M${r(p0[0])} ${r(p0[1])} C${r(X[0])} ${r(Y[0])} ${r(X[1])} ${r(Y[1])} ${r(p3[0])} ${r(p3[1])}`;
}
// Same cubic restricted to [t0, t1] (t outside [0,1] extrapolates) — via blossoming.
function subCurve(P, t0, t1) {
  const bl = (a, b, c) => [0, 1].map(j => {
    const ts = [a, b, c], w = [0, 0, 0, 0];
    // product of (1-t)/t factors expanded over control points
    for (let m = 0; m < 8; m++) { let k = 0, f = 1; for (let q = 0; q < 3; q++) { if (m >> q & 1) { k++; f *= ts[q]; } else f *= 1 - ts[q]; } w[k] += f; }
    return w[0] * P[0][j] + w[1] * P[1][j] + w[2] * P[2][j] + w[3] * P[3][j];
  });
  return [bl(t0, t0, t0), bl(t0, t0, t1), bl(t0, t1, t1), bl(t1, t1, t1)];
}

const out = lines.map(l => {
  if (!l.includes(text) || !/fill="none"/.test(l)) return l;
  if (mode === 'fit') {
    const m = l.match(/ pts="([^"]*)"/); if (!m) return l;
    n++; return l.replace(m[0], ` d="${fitCubic(sample(ptsToD(m[1], false)))}"`);
  }
  const m = l.match(/ d="M([-\d.]+)[ ,]([-\d.]+) C([-\d.]+)[ ,]([-\d.]+) ([-\d.]+)[ ,]([-\d.]+) ([-\d.]+)[ ,]([-\d.]+)"/);
  if (!m) { console.warn('skipped (not a single cubic): ' + l.slice(0, 80)); return l; }
  const v = m.slice(1).map(Number), P = [[v[0], v[1]], [v[2], v[3]], [v[4], v[5]], [v[6], v[7]]];
  const px = Number(rest[0] ?? 1.5), which = rest[1] ?? 'end';
  const dEnd = px / (3 * Math.hypot(P[3][0] - P[2][0], P[3][1] - P[2][1])), dStart = px / (3 * Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]));
  const Q = subCurve(P, which === 'end' ? 0 : -dStart, which === 'start' ? 1 : 1 + dEnd);
  n++; return l.replace(m[0], ` d="M${r(Q[0][0])} ${r(Q[0][1])} C${r(Q[1][0])} ${r(Q[1][1])} ${r(Q[2][0])} ${r(Q[2][1])} ${r(Q[3][0])} ${r(Q[3][1])}"`);
});
fs.writeFileSync(outP, out.join('\n'));
console.log(`${mode}: ${n} stroke(s)`);

// Compare an outline's position in the reference vs the SVG, row by row (or column by column).
// Tells you whether a red edge in diff.js is a real position error (and by how much, in px)
// or just sub-pixel anti-aliasing coverage that no shape edit will fix.
// Usage: node edges.js <ref-image> <svg-or-model> <row|col> <from> <to> <scanStart> <dir> [alphaThreshold=128]
//   row: for each y in [from,to], walk x from scanStart in dir (+1/-1) to the first alpha crossing
//   col: same along y for each x
// Output per line: "y: ref vs svg (svg - ref)". |diff| <= 0.2 px is as good as it gets at tolerance 24.
const fs = require('fs');
const { load, render } = require('./compare.js');
const { gen } = require('./gen.js');
const [refP, svgP, axis, ...a] = process.argv.slice(2);
const [from, to, start, dir] = a.slice(0, 4).map(Number), T = Number(a[4] ?? 128);
const ref = load(refP), W = ref.width, H = ref.height;
const S = render(gen(fs.readFileSync(svgP, 'utf8')), W, H);
const alpha = (A, i) => A[i * 4 + 3];
function cross(A, v) {
  const idx = p => axis === 'row' ? v * W + p : p * W + v, lim = axis === 'row' ? W : H;
  let p = start; const inside = alpha(A, idx(p)) >= T;
  while (p > 0 && p < lim - 1 && (alpha(A, idx(p)) >= T) === inside) p += dir;
  const a0 = alpha(A, idx(p - dir)), a1 = alpha(A, idx(p));
  return p - dir + 0.5 + dir * (T - a0) / ((a1 - a0) || 1);
}
for (let v = from; v <= to; v++) {
  const o = cross(ref.data, v), m = cross(S, v), d = m - o;
  console.log(`${v}: ${o.toFixed(1)} vs ${m.toFixed(1)} (${d >= 0 ? '+' : ''}${d.toFixed(1)})`);
}

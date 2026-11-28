// Side-by-side pixel diff of a region: reference | SVG render | mismatches in red.
// Usage: node diff.js <ref-image> <svg-or-model> <x0> <y0> <w> <h> <zoom> <out.png> [tol=24]
// Pixels are blown up nearest-neighbour so you see exactly which pixels miss.
const fs = require('fs');
const { load, render, score } = require('./compare.js');
const { gen } = require('./gen.js');
const { PNG } = require('pngjs');

const [refP, svgP, ...rest] = process.argv.slice(2);
const [x0, y0, w, h, k] = rest.slice(0, 5).map(Number);
const outP = rest[5], tol = Number(rest[6] ?? 24);
const ref = load(refP), W = ref.width, H = ref.height;
const px = render(gen(fs.readFileSync(svgP, 'utf8')), W, H);
const s = score(ref.data, px, W * H, tol);
const out = new PNG({ width: w * k * 3 + 12, height: h * k }); out.data.fill(255);
for (let y = 0; y < h * k; y++) for (let x = 0; x < w * k; x++) {
  const pi = (y0 + (y / k | 0)) * W + x0 + (x / k | 0), si = pi * 4;
  [[ref.data, 0], [px, w * k + 6]].forEach(([img, off]) => {
    const a = img[si + 3] / 255, o = (y * out.width + x + off) * 4;
    for (let c = 0; c < 3; c++) out.data[o + c] = img[si + c] * a + 235 * (1 - a); out.data[o + 3] = 255;
  });
  const o = (y * out.width + x + 2 * w * k + 12) * 4, a = ref.data[si + 3] / 255;
  if (s.bad[pi]) { out.data[o] = 230; out.data[o + 1] = 30; out.data[o + 2] = 30; }
  else for (let c = 0; c < 3; c++) out.data[o + c] = ref.data[si + c] * a + 235 * (1 - a);
  out.data[o + 3] = 255;
}
fs.writeFileSync(outP, PNG.sync.write(out));
let n = 0; for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) n += s.bad[y * W + x];
console.log(`region bad pixels: ${n}   whole image: ${(s.all * 100).toFixed(2)}% (${s.bad.reduce((a, b) => a + b, 0)} bad)`);

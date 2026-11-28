// Visual comparison at high zoom: the reference (bilinear upscale) on top, then each SVG/model
// rendered as a true vector at the same zoom. Use this to judge how it LOOKS, not just the score.
// Usage: node zoom.js <ref-image> <out.png> <x0> <y0> <w> <h> <zoom> <svg-or-model> [more ...]
// Optional anchors overlay: set ANCHORS=1 to draw every pts anchor (red, corners larger).
const fs = require('fs');
const { load } = require('./compare.js');
const { gen } = require('./gen.js');
const { Resvg } = require('@resvg/resvg-js');
const { PNG } = require('pngjs');

const [refP, outP, ...rest] = process.argv.slice(2);
const [x0, y0, w, h, K] = rest.slice(0, 5).map(Number);
const models = rest.slice(5);
const ref = load(refP), RW = ref.width, RH = ref.height;
const W2 = w * K, H2 = h * K, rows = models.length + 1;
const o2 = new PNG({ width: W2, height: H2 * rows + 8 * (rows - 1) }); o2.data.fill(255);

for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
  const fx = x0 + (x + 0.5) / K - 0.5, fy = y0 + (y + 0.5) / K - 0.5;
  const ax = Math.max(0, Math.floor(fx)), ay = Math.max(0, Math.floor(fy)), tx = Math.max(0, fx - ax), ty = Math.max(0, fy - ay);
  const g = (xx, yy, c) => { xx = Math.min(RW - 1, xx); yy = Math.min(RH - 1, yy); const o = (yy * RW + xx) * 4; return c == 3 ? ref.data[o + 3] / 255 : ref.data[o + c] * ref.data[o + 3] / 255; };
  const bl = c => (g(ax, ay, c) * (1 - tx) + g(ax + 1, ay, c) * tx) * (1 - ty) + (g(ax, ay + 1, c) * (1 - tx) + g(ax + 1, ay + 1, c) * tx) * ty;
  const o = (y * W2 + x) * 4, a = bl(3);
  for (let c = 0; c < 3; c++) o2.data[o + c] = bl(c) + 235 * (1 - a); o2.data[o + 3] = 255;
}
models.forEach((f, i) => {
  const model = fs.readFileSync(f, 'utf8');
  let svg = gen(model);
  if (process.env.ANCHORS === '1') {
    let dots = '';
    for (const p of model.matchAll(/pts="([^"]*)"/g))
      for (const q of p[1].matchAll(/(-?[\d.]+)[\s,]+(-?[\d.]+)(c?)/g))
        dots += `<circle cx="${q[1]}" cy="${q[2]}" r="${q[3] ? 0.45 : 0.3}" fill="${q[3] ? '#f00' : '#000'}"/>`;
    svg = svg.replace('</svg>', dots + '</svg>');
  }
  // Render the whole image and crop: cropping via viewBox makes resvg panic on some files.
  const img = new Resvg(svg, { fitTo: { mode: 'width', value: RW * K }, font: { loadSystemFonts: false } }).render(), px = img.pixels;
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
    const sy = y + y0 * K; if (sy >= img.height) continue;
    const si = (sy * img.width + x + x0 * K) * 4, oo = ((y + (i + 1) * (H2 + 8)) * W2 + x) * 4, sa = px[si + 3];
    for (let c = 0; c < 3; c++) o2.data[oo + c] = px[si + c] + (255 - sa) * 235 / 255; o2.data[oo + 3] = 255; // resvg is premultiplied
  }
});
fs.writeFileSync(outP, PNG.sync.write(o2));

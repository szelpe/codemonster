// Usage: node compare.js <svg> <ref-image> [tol=24] [diffOut.png]
// The reference can be PNG, JPEG, GIF, WebP, BMP or SVG (TIFF/AVIF/HEIC with sharp) - see image.js.
// Renders the SVG at the reference's size and reports the share of matching pixels.
// A pixel matches when premultiplied R,G,B and alpha all differ by <= tol (0-255).
const fs = require('fs');
const { Resvg } = require('@resvg/resvg-js');
const { PNG } = require('pngjs');

const { load } = require('./image.js');

// Renders at SS x the size and box-filters down (in premultiplied space) for
// accurate edge coverage, closer to browsers' analytic anti-aliasing.
const SS = 4;
function render(svgText, w, h) {
  const r = new Resvg(svgText, { fitTo: { mode: 'width', value: w * SS }, background: 'rgba(0,0,0,0)', font: { loadSystemFonts: false } });
  const img = r.render();
  if (img.width !== w * SS || img.height !== h * SS) throw new Error(`render size ${img.width}x${img.height} != ${w * SS}x${h * SS}`);
  const src = img.pixels, out = new Uint8ClampedArray(w * h * 4), W2 = w * SS, k = SS * SS;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let R = 0, G = 0, B = 0, A = 0;
    for (let j = 0; j < SS; j++) {
      let o = ((y * SS + j) * W2 + x * SS) * 4;
      // resvg pixels are premultiplied: sum them as-is
      for (let i = 0; i < SS; i++, o += 4) { R += src[o]; G += src[o + 1]; B += src[o + 2]; A += src[o + 3]; }
    }
    const d = (y * w + x) * 4;
    out[d + 3] = A / k;
    if (A) { out[d] = R * 255 / A; out[d + 1] = G * 255 / A; out[d + 2] = B * 255 / A; }
  }
  return out; // RGBA, straight alpha
}

function score(a, b, n, tol) {
  let all = 0, union = 0, unionMatch = 0;
  const bad = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const aa = a[o + 3], ba = b[o + 3];
    let d = Math.abs(aa - ba);
    for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(a[o + c] * aa - b[o + c] * ba) / 255);
    const ok = d <= tol;
    if (ok) all++; else bad[i] = 1;
    if (aa > 8 || ba > 8) { union++; if (ok) unionMatch++; }
  }
  return { all: all / n, union: unionMatch / union, bad };
}

module.exports = { load, render, score };

if (require.main === module) {
  const [svgPath, pngPath, tolArg, diffOut] = process.argv.slice(2);
  const tol = Number(tolArg ?? 24);
  const ref = load(pngPath);
  const n = ref.width * ref.height;
  const pix = render(fs.readFileSync(svgPath, 'utf8'), ref.width, ref.height);
  const s = score(ref.data, pix, n, tol);
  console.log(`tol=${tol}  all-pixels: ${(s.all * 100).toFixed(2)}%  figure-pixels: ${(s.union * 100).toFixed(2)}%  mismatched: ${s.bad.reduce((x, y) => x + y, 0)}`);
  if (diffOut) {
    const k = 4, out = new PNG({ width: ref.width * k, height: ref.height * k });
    for (let y = 0; y < out.height; y++) for (let x = 0; x < out.width; x++) {
      const i = Math.floor(y / k) * ref.width + Math.floor(x / k), o = (y * out.width + x) * 4, r = i * 4;
      const g = Math.round(235 - (ref.data[r + 3] / 255) * 120);
      if (s.bad[i]) { out.data[o] = 230; out.data[o + 1] = 30; out.data[o + 2] = 30; }
      else { out.data[o] = out.data[o + 1] = out.data[o + 2] = g; }
      out.data[o + 3] = 255;
    }
    fs.writeFileSync(diffOut, PNG.sync.write(out));
  }
}

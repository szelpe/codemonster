// Read the reference image as data instead of guessing from a picture.
// Usage:
//   node pixels.js <ref-image> grid <x0> <y0> <x1> <y1> <out.png> [zoom=12]
//       zoomed nearest-neighbour crop with a 1px grid and red lines every 5px (coords = image pixels)
//   node pixels.js <ref-image> hex <x0> <y0> <x1> <y1>
//       prints each pixel as 3 hex nibbles of R,G,B ("4bd" ≈ rgb(64,176,208)), "...." if transparent
//   node pixels.js <ref-image> rgb <x>,<y> [<x>,<y> ...]
//       exact RGBA values at points (sample fills from here)
//   node pixels.js <ref-image> edges <axis> <from> <to> <step> <scanStart> <dir> [threshold=215]
//       sub-pixel alpha edge crossings: axis=row scans along x at each y in [from,to]; axis=col scans along y.
//       Starts at scanStart and walks in dir (+1/-1) until alpha crosses threshold. Use it to measure outlines.
//   node pixels.js <ref-image> palette [n=30]
//       most common colours (5-bit quantised) among opaque pixels
const fs = require('fs');
const { load } = require('./compare.js');
const { PNG } = require('pngjs');
const [refP, mode, ...a] = process.argv.slice(2);
const p = load(refP), W = p.width, H = p.height;
const at = (x, y) => p.data.slice((y * W + x) * 4, (y * W + x) * 4 + 4);

if (mode === 'grid') {
  const [x0, y0, x1, y1] = a.slice(0, 4).map(Number), out = a[4], k = Number(a[5] ?? 12);
  const w = x1 - x0, h = y1 - y0, o2 = new PNG({ width: w * k, height: h * k });
  for (let y = 0; y < h * k; y++) for (let x = 0; x < w * k; x++) {
    const sx = x0 + (x / k | 0), sy = y0 + (y / k | 0), c = at(sx, sy), al = c[3] / 255, o = (y * o2.width + x) * 4;
    for (let i = 0; i < 3; i++) o2.data[o + i] = c[i] * al + 235 * (1 - al); o2.data[o + 3] = 255;
    const gx = x % k == 0, gy = y % k == 0;
    if ((gx && sx % 5 == 0) || (gy && sy % 5 == 0)) { o2.data[o] = 255; o2.data[o + 1] = 0; o2.data[o + 2] = 0; }
    else if (gx || gy) for (let i = 0; i < 3; i++) o2.data[o + i] *= 0.8;
  }
  fs.writeFileSync(out, PNG.sync.write(o2));
} else if (mode === 'hex') {
  const [x0, y0, x1, y1] = a.map(Number);
  console.log('     ' + Array.from({ length: x1 - x0 }, (_, i) => String(x0 + i).padStart(4)).join(''));
  for (let y = y0; y < y1; y++) {
    let s = '';
    for (let x = x0; x < x1; x++) { const c = at(x, y); s += c[3] < 128 ? '....' : ' ' + [0, 1, 2].map(i => (c[i] >> 4).toString(16)).join(''); }
    console.log(String(y).padStart(4), s);
  }
} else if (mode === 'rgb') {
  for (const pt of a) { const [x, y] = pt.split(',').map(Number); console.log(pt, [...at(x, y)]); }
} else if (mode === 'edges') {
  const [axis, from, to, step, start, dir] = [a[0], ...a.slice(1, 6).map(Number)], T = Number(a[6] ?? 215);
  const A = (x, y) => p.data[(y * W + x) * 4 + 3];
  let s = '';
  for (let v = from; v <= to; v += step) {
    const get = i => axis === 'row' ? A(i, v) : A(v, i), lim = axis === 'row' ? (dir > 0 ? W - 1 : 0) : (dir > 0 ? H - 1 : 0);
    let i = start, inside = get(i) >= T;
    while (i !== lim && (get(i) >= T) === inside) i += dir;
    if (i === lim) { s += `${v}:- `; continue; }
    const a0 = get(i - dir), a1 = get(i), t = (T - a0) / ((a1 - a0) || 1);
    s += `${v}:${(i - dir + 0.5 + dir * t).toFixed(1)} `;
  }
  console.log(s);
} else if (mode === 'palette') {
  const n = Number(a[0] ?? 30), h = {};
  for (let i = 0; i < W * H; i++) { const o = i * 4; if (p.data[o + 3] > 250) { const k = '#' + [0, 1, 2].map(c => (p.data[o + c] & 0xf8).toString(16).padStart(2, '0')).join(''); h[k] = (h[k] || 0) + 1; } }
  Object.entries(h).sort((x, y) => y[1] - x[1]).slice(0, n).forEach(([k, v]) => console.log(k, v));
} else {
  console.log('modes: grid | hex | rgb | edges | palette (see header)'); process.exit(1);
}

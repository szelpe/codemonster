// Load any reference image as { width, height, data } with straight-alpha RGBA bytes
// (the same shape pngjs returns), detected by content, not file extension.
//   PNG                → pngjs
//   JPEG, GIF          → decoded by resvg itself (wrapped in a 1:1 <image>), no extra dependency
//   BMP                → built-in decoder (uncompressed 24/32-bit, the common kinds)
//   SVG                → rendered by resvg at its own size (to compare against another SVG)
//   WebP, TIFF, AVIF, HEIC… → `sharp` (an optionalDependency; resvg 2.6 can't decode WebP pixels)
// Animated GIF/WebP: the first frame is used.
const fs = require('fs');
const { PNG } = require('pngjs');
const { Resvg } = require('@resvg/resvg-js');

function sniff(b) {
  const s = (o, n) => b.toString('latin1', o, o + n);
  if (b[0] === 0x89 && s(1, 3) === 'PNG') return 'png';
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpeg';
  if (s(0, 4) === 'GIF8') return 'gif';
  if (s(0, 4) === 'RIFF' && s(8, 4) === 'WEBP') return 'webp';
  if (s(0, 2) === 'BM') return 'bmp';
  if (/^\s*(<\?xml|<svg|<!--)/.test(s(0, 200)) && s(0, 4096).includes('<svg')) return 'svg';
  return 'other';
}

// Intrinsic size from the file header (resvg needs explicit width/height for <image>).
function size(b, kind) {
  if (kind === 'gif') return [b.readUInt16LE(6), b.readUInt16LE(8)];
  if (kind === 'webp') {
    const c = b.toString('latin1', 12, 16);
    if (c === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    if (c === 'VP8L') { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; }
    if (c === 'VP8X') return [(b.readUIntLE(24, 3)) + 1, (b.readUIntLE(27, 3)) + 1];
  }
  if (kind === 'jpeg') {
    let o = 2;
    while (o < b.length) {
      if (b[o] !== 0xff) { o++; continue; }
      const m = b[o + 1], len = b.readUInt16BE(o + 2);
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [b.readUInt16BE(o + 7), b.readUInt16BE(o + 5)];
      o += 2 + len;
    }
  }
  throw new Error(`cannot read the size of this ${kind} file`);
}

// resvg returns premultiplied RGBA; convert to straight alpha like pngjs.
function unpremultiply(px) {
  const out = Buffer.alloc(px.length);
  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3]; out[i + 3] = a;
    if (a) for (let c = 0; c < 3; c++) out[i + c] = Math.min(255, Math.round(px[i + c] * 255 / a));
  }
  return out;
}

function viaResvg(svg) {
  const img = new Resvg(svg, { font: { loadSystemFonts: false } }).render();
  return { width: img.width, height: img.height, data: unpremultiply(img.pixels) };
}

function bmp(b) {
  const off = b.readUInt32LE(10), w = b.readInt32LE(18), hRaw = b.readInt32LE(22), bpp = b.readUInt16LE(28), comp = b.readUInt32LE(30);
  if (!((bpp === 24 && comp === 0) || (bpp === 32 && (comp === 0 || comp === 3))))
    throw new Error(`BMP with ${bpp} bpp / compression ${comp} is not supported; save it as PNG or install sharp`);
  const h = Math.abs(hRaw), bottomUp = hRaw > 0, stride = Math.ceil(w * bpp / 32) * 4, data = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    const row = off + (bottomUp ? h - 1 - y : y) * stride;
    for (let x = 0; x < w; x++) {
      const s = row + x * (bpp / 8), d = (y * w + x) * 4;
      data[d] = b[s + 2]; data[d + 1] = b[s + 1]; data[d + 2] = b[s];
      data[d + 3] = bpp === 32 ? b[s + 3] : 255;
    }
  }
  // 32-bit BMPs often store 0 in the alpha byte meaning "unused": treat all-zero alpha as opaque
  if (bpp === 32 && !data.some((v, i) => i % 4 === 3 && v)) for (let i = 3; i < data.length; i += 4) data[i] = 255;
  return { width: w, height: h, data };
}

function load(path) {
  const b = fs.readFileSync(path), kind = sniff(b);
  if (kind === 'png') return PNG.sync.read(b);
  if (kind === 'bmp') return bmp(b);
  if (kind === 'svg') return viaResvg(b.toString('utf8'));
  if (kind === 'jpeg' || kind === 'gif') {
    const [w, h] = size(b, kind);
    return viaResvg(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
      `<image width="${w}" height="${h}" preserveAspectRatio="none" image-rendering="optimizeSpeed" ` +
      `href="data:image/${kind};base64,${b.toString('base64')}"/></svg>`);
  }
  try { require.resolve('sharp'); } catch {
    throw new Error(`${path}: ${kind === 'webp' ? 'WebP' : 'this format'} needs sharp. PNG, JPEG, GIF, BMP and SVG load without it; run "npm install sharp" in the scripts folder for WebP, TIFF, AVIF, HEIC etc.`);
  }
  // sharp is async; run it in a child process so load() can stay synchronous for the callers
  const { execFileSync } = require('child_process');
  const raw = execFileSync(process.execPath, ['-e',
    `require('sharp')(process.argv[1]).ensureAlpha().raw().toBuffer({resolveWithObject:true}).then(({data,info})=>{process.stdout.write(JSON.stringify([info.width,info.height]) + '\\n');process.stdout.write(data)})`, path],
    { maxBuffer: 1 << 30, cwd: __dirname });
  const nl = raw.indexOf(10), [width, height] = JSON.parse(raw.subarray(0, nl).toString());
  return { width, height, data: Buffer.from(raw.subarray(nl + 1)) };
}

module.exports = { load, sniff };

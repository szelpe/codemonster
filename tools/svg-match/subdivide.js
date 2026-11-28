// Usage: node subdivide.js <in.svg> <out.svg> [maxLen=12]
// Converts L/Q to C and splits every cubic whose chord is longer than maxLen,
// giving the optimizer more control points to fit outlines.
const fs = require('fs');
const [inP, outP, ml] = process.argv.slice(2);
const maxLen = Number(ml ?? 12);
const r = n => +n.toFixed(2);
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

function splitC(p0, p1, p2, p3) {
  const a = lerp(p0, p1, .5), b = lerp(p1, p2, .5), c = lerp(p2, p3, .5);
  const d = lerp(a, b, .5), e = lerp(b, c, .5), f = lerp(d, e, .5);
  return [[p0, a, d, f], [f, e, c, p3]];
}
function emit(segs, p0, p1, p2, p3) {
  if (Math.hypot(p3[0] - p0[0], p3[1] - p0[1]) > maxLen) { const [x, y] = splitC(p0, p1, p2, p3); emit(segs, ...x); emit(segs, ...y); }
  else segs.push(`C${r(p1[0])} ${r(p1[1])} ${r(p2[0])} ${r(p2[1])} ${r(p3[0])} ${r(p3[1])}`);
}
function convert(d) {
  const toks = d.match(/[MLCQZ]|-?\d*\.?\d+/g);
  let i = 0, cur = [0, 0], startPt = [0, 0], out = [];
  const num = () => Number(toks[i++]), pt = () => [num(), num()];
  while (i < toks.length) {
    const c = toks[i++];
    if (c === 'M') { cur = startPt = pt(); out.push(`M${r(cur[0])} ${r(cur[1])}`); }
    else if (c === 'L') { const p = pt(); emit(out, cur, lerp(cur, p, 1 / 3), lerp(cur, p, 2 / 3), p); cur = p; }
    else if (c === 'Q') { const q = pt(), p = pt(); emit(out, cur, lerp(cur, q, 2 / 3), lerp(p, q, 2 / 3), p); cur = p; }
    else if (c === 'C') { const a = pt(), b = pt(), p = pt(); emit(out, cur, a, b, p); cur = p; }
    else if (c === 'Z') { out.push('Z'); cur = startPt; }
    else throw new Error('unsupported ' + c);
  }
  return out.join(' ');
}
let svg = fs.readFileSync(inP, 'utf8');
svg = svg.replace(/ d="([^"]+)"/g, (_, d) => ` d="${convert(d)}"`);
fs.writeFileSync(outP, svg);

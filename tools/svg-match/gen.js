// Model -> SVG. A model is an SVG where shapes may use pts="x y x y ..." instead of d.
// Each point is an anchor of a smooth Catmull-Rom curve; a "c" right after a point
// ("12 30c") makes it a sharp corner. Filled shapes are closed, fill="none" ones open.
// Usage as CLI: node gen.js <model.svg> <out.svg>
const fs = require('fs');

const f = n => +n.toFixed(2);

function ptsToD(pts, closed) {
  const P = [];
  for (const m of pts.matchAll(/(-?\d*\.?\d+)[\s,]+(-?\d*\.?\d+)(c?)/g)) P.push({ x: +m[1], y: +m[2], sharp: !!m[3] });
  const n = P.length;
  const at = i => closed ? P[(i + n) % n] : P[Math.max(0, Math.min(n - 1, i))];
  let d = `M${f(P[0].x)} ${f(P[0].y)}`;
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const c1 = p1.sharp ? p1 : { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = p2.sharp ? p2 : { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C${f(c1.x)} ${f(c1.y)} ${f(c2.x)} ${f(c2.y)} ${f(p2.x)} ${f(p2.y)}`;
  }
  return closed ? d + ' Z' : d;
}

function gen(model) {
  return model.replace(/ data-tune="[^"]*"/g, '').replace(/<path([^>]*?) pts="([^"]*)"([^>]*)>/g, (_, a, pts, b) => {
    const closed = !/fill="none"/.test(a + b);
    return `<path${a} d="${ptsToD(pts, closed)}"${b}>`;
  });
}

module.exports = { gen, ptsToD };
if (require.main === module) {
  const [i, o] = process.argv.slice(2);
  fs.writeFileSync(o, gen(fs.readFileSync(i, 'utf8')));
}

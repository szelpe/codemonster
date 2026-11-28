// Turn a tuned model into the final SVG and sanity-check it.
// Usage: node build.js <model.svg> <out.svg> [ref-image]
// - strips data-tune markers, expands pts anchors to paths (gen.js), rgb() -> hex
// - fails on values browsers reject or that signal a runaway optimiser:
//   negative/zero radii, negative rx/ry/width/height/stroke-width, NaN
// - warns about hooks: a smooth (non-corner) anchor where the outline turns back by more than
//   100°. Tuning sometimes swaps two neighbouring anchors, which shows up as a tiny loop/bump
//   that the pixel score can't see. Fix those by hand (respace the anchors) before shipping.
// - with a reference image, prints the final score
const fs = require('fs');
const { gen } = require('./gen.js');
const [inP, outP, refP] = process.argv.slice(2);
const model = fs.readFileSync(inP, 'utf8');
for (const m of model.matchAll(/<path([^>]*?) pts="([^"]*)"/g)) {
  const closed = !/fill="none"/.test(m[1]);
  const fill = (m[1].match(/fill="([^"]*)"/) || [])[1] || '?';
  const P = [...m[2].matchAll(/(-?[\d.]+)[\s,]+(-?[\d.]+)(c?)/g)].map(q => ({ x: +q[1], y: +q[2], c: !!q[3] }));
  for (let i = 0; i < P.length; i++) {
    if (P[i].c || (!closed && (i === 0 || i === P.length - 1))) continue;
    const a = P[(i - 1 + P.length) % P.length], b = P[i], c = P[(i + 1) % P.length];
    const u = [b.x - a.x, b.y - a.y], v = [c.x - b.x, c.y - b.y], lu = Math.hypot(...u), lv = Math.hypot(...v);
    if (!lu || !lv) continue;
    const turn = Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / (lu * lv)))) * 180 / Math.PI;
    if (turn > 90) console.warn(`hook? ${fill} anchor ${i} (${b.x} ${b.y}) turns ${turn.toFixed(0)}°`);
  }
}
let s = gen(model);
s = s.replace(/rgb\((\d+),(\d+),(\d+)\)/g, (_, r, g, b) => '#' + [r, g, b].map(v => (+v).toString(16).padStart(2, '0')).join(''));
const problems = [];
for (const m of s.matchAll(/\s(r|rx|ry|width|height|stroke-width)="(-?[\d.]+)"/g)) if (+m[2] <= 0) problems.push(`${m[1]}="${m[2]}"`);
if (/NaN|Infinity/.test(s)) problems.push('NaN/Infinity in output');
if (problems.length) { console.error('invalid values:', [...new Set(problems)].join(', ')); process.exit(1); }
fs.writeFileSync(outP, s);
console.log(`wrote ${outP} (${s.length} bytes)`);
if (refP) {
  const { load, render, score } = require('./compare.js');
  const ref = load(refP), sc = score(ref.data, render(s, ref.width, ref.height), ref.width * ref.height, 24);
  console.log(`match ${(sc.all * 100).toFixed(2)}%  (${sc.bad.reduce((a, b) => a + b, 0)} pixels off)`);
}

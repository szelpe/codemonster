// Undo hue drift after an optimiser pass.
// The per-pixel tolerance lets the optimiser shift a colour's hue while every channel stays "within
// tolerance" — e.g. an eye white turning cyan (R 247 -> 232). That scores fine and looks wrong.
// Usage: node drift.js <before-model.svg> <after-model.svg> <out-model.svg> [maxSpread=10]
// Any rgb() whose per-channel changes differ from each other by more than maxSpread is reverted
// to its "before" value. Both files must have the same structure (one is a tuned copy of the other).
const fs = require('fs');
const [aP, bP, outP, ms] = process.argv.slice(2);
const maxSpread = Number(ms ?? 10);
const a = fs.readFileSync(aP, 'utf8');
const ca = [...a.matchAll(/rgb\((\d+),(\d+),(\d+)\)/g)];
let i = 0, n = 0;
const b = fs.readFileSync(bP, 'utf8').replace(/rgb\((\d+),(\d+),(\d+)\)/g, (m, r, g, bl) => {
  const o = ca[i++]; if (!o) throw new Error('models differ in structure');
  const d = [r - o[1], g - o[2], bl - o[3]], spread = Math.max(...d) - Math.min(...d);
  if (spread > maxSpread) { n++; console.log(`revert ${m} -> ${o[0]} (spread ${spread})`); return o[0]; }
  return m;
});
fs.writeFileSync(outP, b);
console.log(`${n} colour(s) reverted`);

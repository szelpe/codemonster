// Mark elements for TUNE_ONLY=1 tuning with data-tune="1".
// Usage: node tag.js <in-model.svg> <out-model.svg> <name> [name ...]
// Each name tags: shapes filled with url(#name), the element with id="name", and the
// gradient id="name" with all its stops. Prefix a name with "text:" to tag every shape
// line containing that text instead (e.g. text:r="13.8" or text:#2070b0 — hex fills
// are still never tuned, only the geometry). Fails if a name matches nothing.
const fs = require('fs');
const [inP, outP, ...names] = process.argv.slice(2);
const T = ' data-tune="1"';
let s = fs.readFileSync(inP, 'utf8');
const shape = /^<(path|ellipse|circle|rect|line|polygon)\b/;
for (const name of names) {
  let n = 0;
  const hit = name.startsWith('text:') ? (l => l.includes(name.slice(5))) : (l => l.includes(`url(#${name})`) || l.includes(`id="${name}"`));
  s = s.split('\n').map(l => {
    if (shape.test(l) && hit(l) && !l.includes('data-tune')) { n++; return l.replace(/^<(\w+)/, `<$1${T}`); }
    return l;
  }).join('\n');
  const g = new RegExp(`(<(?:linear|radial)Gradient)( id="${name}"[^>]*>)(.*?)(</(?:linear|radial)Gradient>)`, 's');
  if (!name.startsWith('text:') && g.test(s)) { n++; s = s.replace(g, (_, a, b, c, d) => a + T + b + c.replace(/<stop /g, '<stop' + T + ' ') + d); }
  if (!n) throw new Error('nothing matched ' + name);
}
fs.writeFileSync(outP, s);
console.log((s.match(/data-tune/g) || []).length, 'tags');

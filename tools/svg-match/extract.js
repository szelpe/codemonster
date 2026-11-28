// Turns every path d="M.. C.. Z" into a smooth anchor list pts="..." (see gen.js).
// Samples the outline, keeps sharp turns as corners and spaces other anchors ~spacing px apart.
// Usage: node extract.js <in.svg> <model.svg> [spacing=7]
const fs = require('fs');
const [inP, outP, sp] = process.argv.slice(2);
const spacing = Number(sp ?? 7);

function sample(d) {
  const t = d.match(/[MCZ]|-?\d*\.?\d+/g);
  let i = 0, cur, pts = [];
  const num = () => +t[i++];
  while (i < t.length) {
    const c = t[i++];
    if (c === 'M') { cur = [num(), num()]; pts.push(cur); }
    else if (c === 'C') {
      const a = [num(), num()], b = [num(), num()], p = [num(), num()];
      for (let k = 1; k <= 24; k++) {
        const u = k / 24, v = 1 - u;
        pts.push([v * v * v * cur[0] + 3 * v * v * u * a[0] + 3 * v * u * u * b[0] + u * u * u * p[0],
                  v * v * v * cur[1] + 3 * v * v * u * a[1] + 3 * v * u * u * b[1] + u * u * u * p[1]]);
      }
      cur = p;
    } else if (c !== 'Z') throw new Error('unsupported ' + c);
  }
  return pts;
}

// resample polyline to uniform 0.5px steps
function uniform(pts, closed, step = 0.5) {
  const P = closed ? [...pts, pts[0]] : pts, out = [P[0]];
  let carry = 0;
  for (let i = 1; i < P.length; i++) {
    const [x0, y0] = P[i - 1], [x1, y1] = P[i], L = Math.hypot(x1 - x0, y1 - y0);
    let s = step - carry;
    while (s <= L) { out.push([x0 + (x1 - x0) * s / L, y0 + (y1 - y0) * s / L]); s += step; }
    carry = L - (s - step);
  }
  if (closed && Math.hypot(out.at(-1)[0] - out[0][0], out.at(-1)[1] - out[0][1]) < step * 0.5) out.pop();
  return out;
}

function anchors(d, closed) {
  const U = uniform(sample(d), closed), n = U.length, w = 4; // 2px window
  const at = i => closed ? U[(i + n) % n] : U[Math.max(0, Math.min(n - 1, i))];
  const turn = i => {
    const a = at(i - w), b = at(i), c = at(i + w);
    let t = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]);
    while (t > Math.PI) t -= 2 * Math.PI; while (t < -Math.PI) t += 2 * Math.PI;
    return Math.abs(t);
  };
  // corners: local maxima of turning above 55 degrees (fills only)
  let corners = [];
  if (closed) for (let i = 0; i < n; i++) {
    const t = turn(i);
    if (t > 0.96 && t >= turn(i - 1) && t >= turn(i + 1) && !corners.some(j => Math.abs(j - i) < 2 * w)) corners.push(i);
  }
  const keys = closed ? (corners.length ? corners : [0]) : [0, ...corners, n - 1];
  const out = [];
  const spans = closed ? keys.length : keys.length - 1;
  for (let k = 0; k < spans; k++) {
    const a = keys[k], b = closed ? (k + 1 < keys.length ? keys[k + 1] : keys[0] + n) : keys[k + 1];
    const len = (b - a) * 0.5, m = Math.max(1, Math.round(len / spacing));
    for (let j = 0; j < m; j++) out.push({ p: at(Math.round(a + (b - a) * j / m)), sharp: j === 0 && corners.includes(a % n) });
  }
  if (!closed) out.push({ p: at(n - 1), sharp: false });
  if (closed && out.length < 4) return null;
  return out.map(({ p, sharp }) => `${+p[0].toFixed(2)} ${+p[1].toFixed(2)}${sharp ? 'c' : ''}`).join(' ');
}

let svg = fs.readFileSync(inP, 'utf8');
svg = svg.replace(/<path([^>]*?) d="([^"]*)"([^>]*)>/g, (all, a, d, b) => {
  const closed = !/fill="none"/.test(a + b);
  const pts = anchors(d, closed);
  return pts ? `<path${a} pts="${pts}"${b}>` : all;
});
fs.writeFileSync(outP, svg);

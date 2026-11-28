// Parallel coordinate descent. Usage: node par.js <in-model.svg> <ref-image> <out-model.svg> [seconds] [tol=24] [workers=cores-2]
// Every number in the SVG body (coords, radii, colours, gradient stops, opacities) is a
// parameter. Each round, workers sweep disjoint random subsets from the same state; the
// main thread merges their moves and keeps whatever lowers the loss.
// Writes <out-model.svg> (still a model) and <out-model.out.svg> (rendered SVG) after every round.
// Environment:
//   BOUND=n      coords move at most ±n px, sizes ±40%, opacities ±0.3 (always set this)
//   TUNE_ONLY=1  only elements carrying data-tune="1" are tuned (tag with tag.js)
//   METRIC=1     rank by mismatched-pixel count first (final polish only; check hue drift after)
// Hex colours (#rrggbb) are never tuned; write a colour as rgb(r,g,b) to let it move.
const fs = require('fs');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const { load, render: renderSvg, score } = require('./compare.js');
const { gen } = require('./gen.js');
// inputs may be models (pts="..." anchors, see gen.js); plain SVG passes through unchanged
const render = (model, w, h) => renderSvg(gen(model), w, h);
const BOUND = Number(process.env.BOUND || 0);
const TUNE_ONLY = process.env.TUNE_ONLY === '1';

function parse(src) {
  const start = src.indexOf('>') + 1;
  const chunks = [], params = [];
  const re = /-?\d*\.?\d+/g; re.lastIndex = start;
  let last = 0, m;
  while ((m = re.exec(src))) {
    const before = src.slice(src.lastIndexOf('<', m.index), m.index);
    const el = (before.match(/^<\/?([a-zA-Z]+)/) || [])[1] || '';
    const attrM = before.match(/([a-zA-Z-]+)="[^"]*$/);
    const attr = attrM ? attrM[1] : '';
    const val = attrM ? attrM[0] : '';
    if (!attr || attr === 'id' || val.includes('url(') || val.includes('#')) continue;
    // TUNE_ONLY=1: only elements carrying data-tune="1" are tuned; everything else stays fixed
    if (TUNE_ONLY) {
      const tagEnd = src.indexOf('>', m.index);
      if (!src.slice(src.lastIndexOf('<', m.index), tagEnd).includes('data-tune')) continue;
    }
    let k;
    if (val.includes('rgb(')) k = { lo: 0, hi: 255, step: 6, min: 1, dec: 0 };
    else if (['offset', 'opacity', 'stop-opacity', 'fill-opacity', 'stroke-opacity'].includes(attr)) k = { lo: 0, hi: 1, step: 0.05, min: 0.004, dec: 3 };
    else if (el === 'radialGradient' && attr === 'r') k = { lo: 0.05, hi: 2, step: 0.08, min: 0.004, dec: 3 }; // negative/zero radius is invalid SVG
    else if (el === 'linearGradient' || el === 'radialGradient') k = { lo: -1, hi: 2, step: 0.08, min: 0.004, dec: 3 };
    else if (['r', 'rx', 'ry', 'width', 'height', 'stroke-width'].includes(attr)) k = { lo: 0.1, hi: 200, step: 0.5, min: 0.02, dec: 2 };
    else k = { lo: -20, hi: 200, step: 1, min: 0.02, dec: 2 };
    // BOUND=n keeps every shape near where it started: coords within ±n px,
    // sizes within ±40%, opacities within ±0.3. Stops the search repurposing shapes.
    const v = Number(m[0]);
    if (BOUND) {
      if (k.dec === 2 && k.lo === -20) k = { ...k, lo: v - BOUND, hi: v + BOUND };
      else if (k.lo === 0.1) k = { ...k, lo: Math.max(0.1, v * 0.6), hi: v * 1.4 };
      else if (k.hi === 1 && attr !== 'offset') k = { ...k, lo: Math.max(0, v - 0.3), hi: Math.min(1, v + 0.3) };
    }
    chunks.push(src.slice(last, m.index));
    params.push({ v, s: k.step, ...k });
    last = m.index + m[0].length;
  }
  chunks.push(src.slice(last));
  return { chunks, params };
}
const build = (chunks, params, vals) => { let s = chunks[0]; for (let i = 0; i < params.length; i++) s += (+vals[i].toFixed(params[i].dec)) + chunks[i + 1]; return s; };

const METRIC = process.env.METRIC === '1';
function makeLoss(R, W, H) {
  const N = W * H, CAP = 4 * 90 * 90;
  return svg => {
    let px; try { px = render(svg, W, H); } catch { return Infinity; }
    let L = 0;
    for (let i = 0; i < N; i++) {
      const o = i * 4, aa = R[o + 3], ba = px[o + 3];
      let l = (aa - ba) ** 2;
      let dm = Math.abs(aa - ba);
      for (let c = 0; c < 3; c++) { const d = (R[o + c] * aa - px[o + c] * ba) / 255; l += d * d; dm = Math.max(dm, Math.abs(d)); }
      L += Math.min(l, CAP);
      // METRIC=1: rank primarily by mismatched-pixel count (tol 24), squared error breaks ties
      if (METRIC && dm > 24) L += 1e5;
    }
    return L;
  };
}

if (isMainThread) {
  const [inPath, refPath, outPath, secArg, tolArg, wArg] = process.argv.slice(2);
  const seconds = Number(secArg ?? 300), tol = Number(tolArg ?? 24), K = Number(wArg ?? Math.max(1, require('os').cpus().length - 2));
  const ref = load(refPath), W = ref.width, H = ref.height;
  const { chunks, params } = parse(fs.readFileSync(inPath, 'utf8'));
  const loss = makeLoss(ref.data, W, H);
  let vals = params.map(p => p.v), steps = params.map(p => p.s);
  let best = loss(build(chunks, params, vals));
  const report = () => { const s = score(ref.data, render(build(chunks, params, vals), W, H), W * H, tol); return `all ${(s.all * 100).toFixed(2)}% figure ${(s.union * 100).toFixed(2)}% bad ${s.bad.reduce((a, b) => a + b, 0)}`; };
  console.log(`params=${params.length} loss=${best.toExponential(3)} ${report()}`);
  const workers = Array.from({ length: K }, () => new Worker(__filename, { workerData: { refPath, chunks, params } }));
  const ask = (w, msg) => new Promise(res => { w.once('message', res); w.postMessage(msg); });
  const t0 = Date.now();
  (async () => {
    let round = 0;
    while ((Date.now() - t0) / 1000 < seconds) {
      round++;
      const idx = params.map((_, i) => i).sort(() => Math.random() - 0.5);
      const groups = Array.from({ length: K }, (_, g) => idx.filter((_, j) => j % K === g));
      const results = await Promise.all(workers.map((w, g) => ask(w, { vals, steps, idx: groups[g], best })));
      const merged = vals.slice(), mergedSteps = steps.slice();
      for (const r of results) for (const [i, v, s] of r.changes) { merged[i] = v; mergedSteps[i] = s; }
      const lm = loss(build(chunks, params, merged));
      if (lm < best) { vals = merged; steps = mergedSteps; best = lm; }
      else {
        results.sort((a, b) => a.loss - b.loss);
        for (const r of results) {
          const cand = vals.slice(); for (const [i, v] of r.changes) cand[i] = v;
          const l = loss(build(chunks, params, cand));
          if (l < best) { vals = cand; best = l; for (const [i, , s] of r.changes) steps[i] = s; }
        }
      }
      const stuck = results.reduce((a, r) => a + r.changes.length, 0) < params.length * 0.01;
      if (stuck) steps = steps.map((s, i) => Math.max(s, params[i].step * 0.3));
      fs.writeFileSync(outPath, build(chunks, params, vals));
      fs.writeFileSync(outPath.replace(/\.svg$/, '.out.svg'), gen(build(chunks, params, vals)));
      if (round % 5 === 0) console.log(`round ${round} t=${((Date.now() - t0) / 1000) | 0}s loss=${best.toExponential(3)} ${report()}`);
    }
    console.log(`final ${report()}`);
    workers.forEach(w => w.terminate());
  })();
} else {
  const { refPath, chunks, params } = workerData;
  const ref = load(refPath);
  const loss = makeLoss(ref.data, ref.width, ref.height);
  parentPort.on('message', ({ vals, steps, idx }) => {
    vals = vals.slice(); steps = steps.slice();
    let best = loss(build(chunks, params, vals));
    const changes = [];
    for (const i of idx) {
      const p = params[i], old = vals[i];
      let ok = false;
      for (const dir of [1, -1]) {
        const v = Math.min(p.hi, Math.max(p.lo, old + dir * steps[i]));
        if (v === old) continue;
        vals[i] = v;
        const l = loss(build(chunks, params, vals));
        if (l < best) { best = l; steps[i] *= 1.4; ok = true; break; }
      }
      if (!ok) { vals[i] = old; steps[i] = Math.max(p.min, steps[i] * 0.6); }
      changes.push([i, vals[i], steps[i]]);
    }
    parentPort.postMessage({ changes: changes.filter(([i, v]) => v !== undefined), loss: best });
  });
}

// Draw the outlines of chosen shapes (semi-transparent fills + thin strokes) over a small window,
// to see bumps, hooks and overlaps where two shapes meet (e.g. a leg joining a foot).
// Usage: node outline.js <model.svg> <out.png> "<viewBox x y w h>" <fillId> [fillId ...]
// fillId picks the <path> whose fill is url(#fillId), or the element with that id.
const fs = require('fs');
const { gen } = require('./gen.js');
const { Resvg } = require('@resvg/resvg-js');
const [modelP, outP, vb, ...ids] = process.argv.slice(2);
const lines = fs.readFileSync(modelP, 'utf8').split('\n');
const colours = [['rgba(255,0,0,0.3)', '#a00'], ['rgba(255,200,0,0.4)', '#a60'], ['rgba(0,160,255,0.3)', '#06a'], ['rgba(0,200,0,0.3)', '#070']];
const parts = ids.map((id, i) => {
  const l = lines.find(x => /^<(path|ellipse|circle|rect)/.test(x) && (x.includes(`url(#${id})`) || x.includes(`id="${id}"`)));
  if (!l) throw new Error('no element for ' + id);
  const [f, st] = colours[i % colours.length];
  return l.replace(/fill="[^"]*"/, `fill="${f}" stroke="${st}" stroke-width="0.08"`);
});
const [, , w, h] = vb.split(/\s+/).map(Number), scale = 600 / Math.max(w, h);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${Math.round(w * scale)}" height="${Math.round(h * scale)}"><rect x="-1000" y="-1000" width="3000" height="3000" fill="#fff"/>${gen(parts.join(''))}</svg>`;
fs.writeFileSync(outP, new Resvg(svg).render().asPng());

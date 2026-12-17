/* Terrain in the legend: the hexes of a hex crawl, each kind of country on a
 * line of its own, and the art for the wilds that came the same day (art
 * version 20).
 *
 * The question under all of it is what still shows. Paint can be painted
 * over, so a texture named in the file may be nowhere on the map, and one
 * line too few is a country the reader cannot look up. So each way of hiding
 * a hex, and of only seeming to, is laid on and taken off again, and the
 * frame on screen compared with one drawn afresh every time.
 *
 * Start the server first:  python3 app.py --no-browser --port 7871
 * Then:                    node test/ground.mjs [http://127.0.0.1:7871]
 */

import { launch, base, ready, newMap } from './browser.mjs';

const out = [];
let fails = 0;
function t(name, pass, note) {
  out.push([pass ? 'PASS' : 'FAIL', name, note == null ? '' : String(note)]);
  if (!pass) fails++;
}
function report() {
  for (const [status, name, note] of out) console.log(status.padEnd(5), name, note ? ' [' + note + ']' : '');
  console.log(`\n${out.length - fails}/${out.length} passed`);
}
for (const what of ['unhandledRejection', 'uncaughtException']) process.on(what, (err) => {
  report();
  console.log('\nthrew: ' + (err && err.message));
  process.exit(1);
});

const TEXTURES = ['savanna', 'mangrove', 'autumn-forest'];
const STAMPS = ['ziggurat', 'great-tree', 'sinkhole', 'battlefield', 'hamlet', 'geyser', 'giant-bones', 'wizard-tower'];
const LABELS = ['Ziggurat', 'Great Tree', 'Sinkhole', 'Old Battlefield', 'Hamlet', 'Geyser', 'Giant\'s Bones', 'Wizard\'s Tower'];

const b = await launch();
const p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
const errs = [];
const external = [];
p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
p.on('request', (r) => {
  const u = new URL(r.url());
  if (!['127.0.0.1', 'localhost'].includes(u.hostname) && !['data:', 'blob:'].includes(u.protocol)) external.push(r.url());
});
await p.goto(base('http://127.0.0.1:7871/'), { waitUntil: 'networkidle' });
await ready(p);
await newMap(p, { name: 'Ground Check', kind: 'hex' });

/* ---- helpers ---------------------------------------------------------------- */

const step = async (way) => { await p.evaluate(async (w) => { (await import('/js/history.js'))[w](); }, way); await p.waitForTimeout(250); };
const listed = (opts) => p.evaluate((opts) => {
  const doc = window.__cg.app.doc, l = doc.layers.find((x) => x.kind === 'frame');
  return window.__cg.R.legendItems(l, doc, opts || {}).filter((i) => i.shown).map((i) => i.text);
}, opts);
const has = async (name) => (await listed()).includes(name);
// Whether the frame on screen, and the flat map it is in, are what a rebuild
// from the document draws.
const current = () => p.evaluate(() => {
  const R = window.__cg.R, l = window.__cg.app.doc.layers.find((x) => x.kind === 'frame');
  const hash = (c) => {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let h = 0; for (let i = 0; i < d.length; i++) h = (h * 31 + d[i]) >>> 0;
    return h;
  };
  const was = [hash(R.canvasFor(l)), hash(R.view.flat)];
  R.rebuildLayer(l); R.compositeAll();
  return was[0] === hash(R.canvasFor(l)) && was[1] === hash(R.view.flat);
});
const flatHash = () => p.evaluate(() => {
  const c = window.__cg.R.flatten({ scale: 0.5 });
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let h = 0; for (let i = 0; i < d.length; i++) h = (h * 31 + d[i]) >>> 0;
  return h;
});
const centre = (q, r) => p.evaluate(async ([q, r]) => {
  const hex = await import('/js/hex.js'), D = await import('/js/doc.js');
  return hex.toPixel(D.gridLayer(window.__cg.app.doc), q, r);
}, [q, r]);
const clickHex = async (q, r) => {
  const c = await centre(q, r);
  const s = await p.evaluate((c) => {
    const s = window.__cg.mapToScreen(c.x, c.y), r = document.getElementById('canvas').getBoundingClientRect();
    return { x: r.left + s.x, y: r.top + s.y };
  }, c);
  await p.mouse.click(s.x, s.y); await p.waitForTimeout(300);
};
const tool = async (id) => { await p.click('[data-tool="' + id + '"]'); await p.waitForTimeout(150); };
const option = (key, value) => p.evaluate(async ([k, v]) => {
  (await import('/js/app.js')).setToolSetting('hexpaint', k, v);
  window.dispatchEvent(new CustomEvent('cartograph:tool-options'));
}, [key, value]);
const pick = async (title) => {
  await p.fill('#asset-picker input[type=text]', title.toLowerCase()); await p.waitForTimeout(250);
  await p.click('#asset-picker .asset[title="' + title + '"] >> nth=0'); await p.waitForTimeout(400);
  await p.fill('#asset-picker input[type=text]', '');
};
const command = async (text) => {
  await p.keyboard.press('Control+k'); await p.waitForTimeout(150);
  await p.keyboard.type(text); await p.waitForTimeout(150);
  await p.keyboard.press('Enter'); await p.waitForTimeout(400);
  await p.evaluate(() => document.activeElement && document.activeElement.blur());
};
const select = async (kind) => {
  await p.evaluate(async (kind) => {
    const A = await import('/js/app.js');
    A.setActiveLayer(A.app.doc.layers.find((l) => l.kind === kind).id);
  }, kind);
  await p.waitForTimeout(150);
};
/** Lay ops on the paint layer (or another kind), see what the legend says,
 *  check the frame is up to date, and take them off again. */
const under = async (ops, kind = 'raster') => {
  const r = await p.evaluate(([ops, kind]) => {
    const R = window.__cg.R, l = window.__cg.app.doc.layers.find((x) => x.kind === kind);
    window.__undo = [l, l.ops]; l.ops = l.ops.concat(ops); R.invalidate(l);
  }, [ops, kind]);
  void r;
  const got = await has('Pine Forest'), ok = await current();
  await p.evaluate(() => { const [l, ops] = window.__undo; l.ops = ops; window.__cg.R.invalidate(l); });
  return { got, ok, back: await has('Pine Forest') && await current() };
};

/* ---- made by painting ------------------------------------------------------------ */

await command('legend');
t('a hex crawl with nothing painted has no legend to draw', (await listed()).length === 0);
await tool('hexpaint');
await pick('Pine Forest');
await clickHex(3, 2);
t('a hex painted with the mouse puts its terrain in the legend', (await listed()).join() === 'Pine Forest', await listed());
t('and it is drawn at once', await current());
await pick('Grassland'); await clickHex(5, 2);
t('terrains are listed as the texture picker has them, not as painted', (await listed()).join() === 'Grassland,Pine Forest', await listed());
await step('undo');
t('undo takes the line away', (await listed()).join() === 'Pine Forest' && await current());
await step('redo');
t('and redo brings it back', (await listed()).join() === 'Grassland,Pine Forest' && await current());
await clickHex(3, 2);
t('painting the last pine hex as grass takes the pines off', (await listed()).join() === 'Grassland' && await current(), await listed());
await step('undo');
await p.evaluate(async () => {
  await (await import('/js/assets.js')).warm(['starter/village']);
  const R = window.__cg.R, l = window.__cg.app.doc.layers.find((x) => x.kind === 'objects');
  l.ops.push({ id: 'v', asset: 'starter/village', x: 700, y: 500, scale: 1 }); R.invalidate(l);
});
t('terrain comes before the symbols', (await listed()).join() === 'Grassland,Pine Forest,Village', await listed());

/* ---- what still shows --------------------------------------------------------------- */

const c = await centre(3, 2);
const rect = (g) => [{ x: c.x - g, y: c.y - g }, { x: c.x + g, y: c.y + g }];
const shape = (over) => Object.assign({ t: 'stroke', mode: 'shape', shape: 'rect', points: rect(90), color: '#777777', opacity: 1, hardness: 1, size: 0 }, over);
const brush = (over) => Object.assign({ t: 'stroke', points: [{ x: c.x - 120, y: c.y }, { x: c.x + 120, y: c.y }], size: 190, color: '#777777', opacity: 1, hardness: 0.9 }, over);
const hides = async (name, ops, kind) => { const r = await under([].concat(ops), kind); t(name, !r.got && r.ok && r.back, JSON.stringify(r)); };
const leaves = async (name, ops, kind) => { const r = await under([].concat(ops), kind); t(name, r.got && r.ok && r.back, JSON.stringify(r)); };
await hides('a rectangle filled over the only pine hex hides it', shape());
await hides('so does an ellipse', shape({ shape: 'ellipse', points: rect(100) }));
await hides('and a shape drawn point by point', shape({ shape: 'polygon', points: [{ x: c.x - 90, y: c.y - 90 }, { x: c.x + 90, y: c.y - 90 }, { x: c.x + 90, y: c.y + 90 }, { x: c.x - 90, y: c.y + 90 }] }));
await hides('and a broad stroke of the brush', brush());
await hides('and the eraser', brush({ erase: true, color: undefined }));
await hides('and clearing the layer', { t: 'clear' });
await hides('and filling the lot', shape({ shape: 'all' }));
await leaves('a narrow stroke across it does not', brush({ size: 30 }));
await leaves('nor a glaze at half strength', shape({ opacity: 0.5 }));
await leaves('nor paint multiplied over it', shape({ blend: 'multiply' }));
await leaves('nor a shape beside it', shape({ points: [{ x: c.x + 200, y: c.y - 90 }, { x: c.x + 380, y: c.y + 90 }] }));
await leaves('nor a scatter of dabs', brush({ mode: 'dabs', seed: 3, density: 2 }));
await leaves('nor a fill bound to the land, where there is none', shape({ shape: 'land' }));
await hides('but one bound to the sea does', shape({ shape: 'sea' }));
await leaves('a landmass under it changes nothing', brush({ size: 400 }), 'land');
t('nor a pointed stroke by its widest part', (await under([brush({ widths: [4, 4] })])).got);

const stack = (fn) => p.evaluate(async (src) => {
  const D = await import('/js/doc.js'), R = window.__cg.R, doc = window.__cg.app.doc;
  // eslint-disable-next-line no-new-func
  new Function('doc', 'D', 'R', src)(doc, D, R);
}, fn);
await stack(`const l = D.makeLayer('raster', { name: 'Over' }); l.ops = [${JSON.stringify(shape())}];
  const at = doc.layers.findIndex((x) => x.kind === 'raster'); doc.layers.splice(at + 1, 0, l); R.rebuildLayer(l); R.compositeAll();`);
t('a paint layer above hides it', !await has('Pine Forest') && await current());
await stack("doc.layers.find((l) => l.name === 'Over').visible = false; R.compositeAll();");
t('until that layer is hidden', await has('Pine Forest') && await current());
await stack("const l = doc.layers.find((l) => l.name === 'Over'); l.visible = true; l.opacity = 0.4; R.compositeAll();");
t('or faded', await has('Pine Forest') && await current());
await stack("const l = doc.layers.find((l) => l.name === 'Over'); l.opacity = 1; l.gm = true; R.compositeAll();");
t('what a GM-only layer hides from the GM, the players\' legend has', !await has('Pine Forest') && (await listed({ players: true })).includes('Pine Forest'));
await stack(`const l = doc.layers.find((l) => l.name === 'Over'); l.gm = false;
  l.ops = l.ops.concat(${JSON.stringify(brush({ erase: true, size: 300 }))}); R.invalidate(l);`);
t('or rubbed out again', await has('Pine Forest') && await current());
await stack("doc.layers = doc.layers.filter((l) => l.name !== 'Over'); R.compositeAll();");
await stack("const l = doc.layers.find((l) => l.kind === 'raster'); l.gm = true; R.compositeAll();");
t('terrain on a GM-only layer is not in the players\' legend', await has('Pine Forest') && !(await listed({ players: true })).includes('Pine Forest'));
await stack("const l = doc.layers.find((l) => l.kind === 'raster'); l.gm = false; R.compositeAll();");
await stack(`const at = doc.layers.findIndex((l) => l.kind === 'land'); const [land] = doc.layers.splice(at, 1);
  land.ops = [${JSON.stringify(brush({ size: 230 }))}]; window.__land = at;
  doc.layers.splice(doc.layers.findIndex((l) => l.kind === 'raster') + 1, 0, land); R.invalidate(land); R.compositeAll();`);
t('a landmass moved above the paint hides what it lies on', !await has('Pine Forest') && await has('Grassland') === true && await current(), await listed());
await stack(`const at = doc.layers.findIndex((l) => l.kind === 'land'); const [land] = doc.layers.splice(at, 1);
  land.ops = []; doc.layers.splice(window.__land, 0, land); R.invalidate(land); R.compositeAll();`);

// The hexes along the edge of the map have their middles off it.
await stack(`const l = doc.layers.find((l) => l.kind === 'raster'), g = doc.layers.find((l) => l.kind === 'grid');
  window.__ops = l.ops; l.ops = l.ops.filter((o) => o.tex === 'starter/pine-forest').map((o) => {
    const dx = -Math.min(...o.rings[0].filter((_, i) => i % 2 === 0)) - 90;
    return Object.assign({}, o, { rings: [o.rings[0].map((v, i) => i % 2 ? v : v + dx)], points: o.points.map((q) => ({ x: q.x + dx, y: q.y })) }); });
  R.invalidate(l);`);
t('a hex with only its side on the map still counts', await has('Pine Forest') && await current());
await stack(`const l = doc.layers.find((l) => l.kind === 'raster');
  l.ops = l.ops.map((o) => Object.assign({}, o, { rings: [o.rings[0].map((v, i) => i % 2 ? v : v - 300)], points: o.points.map((q) => ({ x: q.x - 300, y: q.y })) }));
  R.invalidate(l);`);
t('and one off the edge altogether does not', !await has('Pine Forest'));
await stack("const l = doc.layers.find((l) => l.kind === 'raster'); l.ops = window.__ops; R.invalidate(l);");

// The grid is not what the list is read from, the paint is.
await stack("const g = doc.layers.find((l) => l.kind === 'grid'); window.__size = g.size; g.size = 90; R.invalidate(g);");
t('hexes painted before the grid was resized are still listed', await has('Pine Forest') && await has('Grassland') && await current());
await stack("const g = doc.layers.find((l) => l.kind === 'grid'); g.size = window.__size; R.invalidate(g);");

/* ---- the sample ------------------------------------------------------------------------- */

const sample = (i) => p.evaluate((i) => {
  const R = window.__cg.R, doc = window.__cg.app.doc, l = doc.layers.find((x) => x.kind === 'frame');
  const g = R.legendBox(l, doc), c = R.canvasFor(l).getContext('2d');
  const x = g.x + (g.w - (g.cols * g.colW + (g.cols - 1) * g.between)) / 2 + g.icon / 2, y = g.y + g.pad + g.size * 1.9 + (i + 0.5) * g.row;
  const mean = (d) => { const s = [0, 0, 0]; for (let k = 0; k < d.length; k += 4) for (let j = 0; j < 3; j++) s[j] += d[k + j] * 4 / d.length; return s.map(Math.round); };
  return { middle: mean(c.getImageData(x - 8, y - 6, 16, 12).data), corner: mean(c.getImageData(x - g.icon * 0.4, y - g.row * 0.4, 3, 3).data) };
}, i);
const near = (a, q, d) => a.every((v, k) => Math.abs(v - q[k]) < d);
const mean = (id) => p.evaluate(async (id) => {
  const img = (await import('/js/assets.js')).imageNow(id), c = document.createElement('canvas'); c.width = c.height = 1;
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3);
}, id);
const grass = await sample(0), pines = await sample(1);
t('each sample is a piece of its own terrain', near(grass.middle, await mean('starter/grass'), 34) && near(pines.middle, await mean('starter/pine-forest'), 34),
  JSON.stringify([grass, pines]));
t('in a hex, with the plate showing at its corners', !near(pines.corner, pines.middle, 60) && near(pines.corner, grass.corner, 12));
const turned = async (way) => { await stack(`const l = doc.layers.find((l) => l.kind === 'raster');
  l.ops = l.ops.map((o) => Object.assign({}, o, { gen: { kind: 'hexes', grid: '110 ${way} 0 0' } })); R.invalidate(l);`); return flatHash(); };
t('a pointy grid gets a pointy hex', await turned('pointy') !== await turned('flat'));
await stack("const l = doc.layers.find((l) => l.kind === 'raster'); l.ops = window.__ops; R.invalidate(l);");

/* ---- in the panel ------------------------------------------------------------------------ */

await select('frame');
const row = p.locator('[data-legend="ground:starter/pine-forest"]');
await row.locator('input[type=text]').fill('The Mirkwold'); await row.locator('input[type=text]').press('Tab'); await p.waitForTimeout(250);
t('a terrain can be given the name it has on this map', await has('The Mirkwold') && await current(), await listed());
await row.locator('input[type=checkbox]').click(); await p.waitForTimeout(250);
t('and left out', !await has('The Mirkwold') && await has('Grassland'));
await step('undo');
const ground = p.locator('[data-frame="legendGround"] input');
await ground.click(); await p.waitForTimeout(250);
t('the whole sort can be turned off', (await listed()).join() === 'Village' && await current(), await listed());
await step('undo');
t('undone in one step', (await listed()).join() === 'Grassland,The Mirkwold,Village', await listed());
const before = await p.evaluate(() => {
  const R = window.__cg.R, doc = window.__cg.app.doc, l = doc.layers.find((x) => x.kind === 'raster'), f = doc.layers.find((x) => x.kind === 'frame');
  const was = l.ops, fill = was.find((o) => o.gen), many = [];
  for (let i = 0; i < 400; i++) many.push({ t: 'stroke', points: Array.from({ length: 60 }, (_, k) => ({ x: 100 + k * 30, y: 10 + (i * 37) % 1500 })), size: 6, color: '#445544', opacity: 1, hardness: 1 });
  l.ops = was.concat(many); R.legendItems(f, doc);
  const first = performance.now(); for (let i = 0; i < 50; i++) R.legendItems(f, doc);
  const each = (performance.now() - first) / 50;
  l.ops = was; void fill;
  return each;
});
t('and it costs nothing to ask again when nothing has changed', before < 2, before.toFixed(3) + ' ms');

/* ---- saved and reopened ------------------------------------------------------------------- */

const saved = await flatHash(), list = (await listed()).join();
await p.evaluate(async () => { await (await import('/js/app.js')).saveProject(); });
const slug = await p.evaluate(() => window.__cg.app.slug);
await p.reload({ waitUntil: 'networkidle' }); await ready(p);
await p.waitForFunction((s) => window.__cg.app.slug === s, slug); await p.waitForTimeout(400);
t('a reloaded map has the same legend and is the same picture', (await listed()).join() === list && await flatHash() === saved, await listed());

await newMap(p, { name: 'Ground Squares', kind: 'battle' });
await p.evaluate(async () => { (await import('/js/ui.js')).addLegend(); }); await p.waitForTimeout(200);
await select('frame');
t('a map with no hexes is not asked about them', await p.locator('[data-frame="legendGround"]').count() === 0 && await p.locator('[data-frame="legendSymbols"]').count() === 1);

/* ---- the art ------------------------------------------------------------------------------- */

const art = await p.evaluate(async ([textures, stamps]) => {
  const A = await import('/js/assets.js');
  await A.warm(textures.concat(stamps).map((x) => 'starter/' + x));
  const pixels = (img) => {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    return g.getImageData(0, 0, c.width, c.height);
  };
  return {
    textures: textures.map((id) => {
      const a = A.library.byId.get('starter/' + id), img = A.imageNow('starter/' + id);
      if (!a || !img) return { id, ok: false };
      const d = pixels(img), w = d.width, h = d.height;
      const diff = (x0, y0, x1, y1) => { let s = 0; for (let k = 0; k < 3; k++) s += Math.abs(d.data[(y0 * w + x0) * 4 + k] - d.data[(y1 * w + x1) * 4 + k]); return s; };
      const col = (x0, x1) => { let s = 0; for (let y = 0; y < h; y++) s += diff(x0, y, x1, y); return s / h; };
      const line = (y0, y1) => { let s = 0; for (let x = 0; x < w; x++) s += diff(x, y0, x, y1); return s / w; };
      let inX = 0, inY = 0;
      for (let x = 1; x < w; x++) inX = Math.max(inX, col(x - 1, x));
      for (let y = 1; y < h; y++) inY = Math.max(inY, line(y - 1, y));
      return { id, ok: a.group === 'land' && a.kind === 'terrain', seamX: col(w - 1, 0), inX, seamY: line(h - 1, 0), inY };
    }),
    stamps: stamps.map((id) => {
      const a = A.library.byId.get('starter/' + id), img = A.imageNow('starter/' + id);
      if (!a || !img) return { id, ok: false };
      const d = pixels(img); let ink = 0;
      for (let i = 3; i < d.data.length; i += 4) if (d.data[i] > 40) ink++;
      return { id, ok: a.group === 'wilds', label: a.label, ink: ink / (d.width * d.height),
        variants: ['', '-2', '-3'].filter((v) => A.library.byId.has('starter/' + id + v)).length };
    }),
  };
}, [TEXTURES, STAMPS]);
t('the three textures are in the library, as land', art.textures.every((x) => x.ok));
t('and no edge of one shows more than the lines within it', art.textures.every((x) => x.seamX <= x.inX * 1.05 && x.seamY <= x.inY * 1.05),
  art.textures.map((x) => x.ok && [x.seamX, x.inX, x.seamY, x.inY].map((v) => v.toFixed(0)).join('/')).join(' '));
t('the eight symbols are in the library, in three variants each', art.stamps.every((x) => x.ok && x.variants === 3));
t('under the names they were given', art.stamps.map((x) => x.label).join() === LABELS.join(), art.stamps.map((x) => x.label).join());
t('and every one has ink on it', art.stamps.every((x) => x.ink > 0.15), art.stamps.map((x) => (x.ink || 0).toFixed(2)).join(' '));

t('nothing was fetched from off this machine', external.length === 0, external[0]);
t('no errors on the page', errs.length === 0, errs[0]);
report();
await b.close();
process.exit(fails ? 1 : 0);

/* The going: a route across a hex map costed by the country it crosses, and
 * the kitchen's art that came the same day (art version 22).
 *
 * A hexcrawl prices its hexes -- a forest as two hexes of clear going, a
 * mountain as three -- and so does a tabletop's difficult-terrain ruler. The
 * hex brush already knows what each hex is painted with, so the Measure tool
 * can count it. The checks paint a row of hexes, price them in the Map panel
 * as a person would, and compare the route's reading with the sum worked out
 * by hand. Then the three textures and eight symbols.
 *
 * Start the server first:  python3 app.py --no-browser --port 7871
 * Then:                    node test/going.mjs [http://127.0.0.1:7871]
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

const TEXTURES = { 'cloud-forest': 'land', terrazzo: 'floor', 'rock-pools': 'land' };
const STAMPS = ['kitchen-range', 'butchers-block', 'bread-oven', 'spit-roast', 'pot-rack', 'butter-churn', 'stone-sink', 'larder-shelf'];
const LABELS = ['Kitchen Range', 'Butcher\'s Block', 'Bread Oven', 'Spit Roast', 'Rack of Pans', 'Butter Churn', 'Stone Sink', 'Larder Shelf'];
const FOREST = 'starter/forest', ROCK = 'starter/rock', MEADOW = 'starter/meadow';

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
await newMap(p, { name: 'Going Check', kind: 'hex' });

/* ---- helpers ------------------------------------------------------------------------------- */

const M = (mx, my) => p.evaluate(([x, y]) => {
  const s = window.__cg.mapToScreen(x, y);
  const r = document.getElementById('canvas').getBoundingClientRect();
  return { x: r.left + s.x, y: r.top + s.y };
}, [mx, my]);
const tool = async (id) => { await p.click('[data-tool="' + id + '"]'); await p.waitForTimeout(150); };
const drag = async (a, c) => {
  const s = await M(...a), e = await M(...c);
  await p.mouse.move(s.x, s.y); await p.mouse.down();
  await p.mouse.move(e.x, e.y, { steps: 8 }); await p.mouse.up();
  await p.waitForTimeout(120);
};
const click = async (a) => { const s = await M(...a); await p.mouse.click(s.x, s.y); await p.waitForTimeout(120); };
const reading = () => p.evaluate(async () => {
  const r = (await import('/js/tools.js')).TOOLS.measure.reading();
  return r && { text: r.text, cells: r.cells, effort: r.effort, costed: r.costed, goingText: r.goingText,
                days: r.days, plainDays: r.plainDays, daysText: r.daysText, perDay: r.perDay, distance: r.distance,
                legs: r.legs.map((l) => ({ cells: l.cells, effortUpTo: l.effortUpTo })) };
});
/** The centre of hex (q, r) on this map's grid. */
const at = (q, r) => p.evaluate(async ([q, r]) => {
  const H = await import('/js/hex.js'); const g = window.__cg.app.doc.layers.find((l) => l.kind === 'grid');
  const c = H.toPixel(g, q, r); return [c.x, c.y];
}, [q, r]);
/** Paint hexes as the hex brush does: read, change, plan, commit. */
const paint = (cells) => p.evaluate(async (cells) => {
  const H = await import('/js/hexpaint.js');
  const doc = window.__cg.app.doc, grid = H.hexGrid(doc);
  const layer = H.hexLayer(doc, grid, doc.layers.find((l) => l.kind === 'raster'));
  const painted = H.readHexes(grid, layer);
  for (const [q, r, tex] of cells) painted.set(q + ',' + r, tex);
  return H.commitHexes('Paint hexes', layer, H.planHexes(grid, layer, painted));
}, cells);
const going = () => p.evaluate(() => [...document.querySelectorAll('#map-props [data-going]')].map((f) => ({
  tex: f.dataset.going, label: f.querySelector('label').textContent.trim(), value: f.querySelector('input').value })));
const setGoing = async (tex, v) => {
  await p.evaluate(([tex, v]) => {
    const i = document.querySelector('#map-props [data-going="' + tex + '"] input');
    i.value = String(v); i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change'));
  }, [tex, v]);
  await p.waitForTimeout(150);
};
const table = () => p.evaluate(() => {
  const c = window.__cg.app.doc.scale.terrainCost; return c ? JSON.parse(JSON.stringify(c)) : null;
});
/** The words the overlay drew, caught at fillText. */
const drawn = () => p.evaluate(async () => {
  const seen = [];
  const was = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (s, ...rest) { seen.push(String(s)); return was.call(this, s, ...rest); };
  window.__cg.R.requestDraw();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  CanvasRenderingContext2D.prototype.fillText = was;
  return seen;
});

/* ---- before anything is painted -------------------------------------------------------------- */

await p.evaluate(() => { const d = window.__cg.app.doc; d.snap = 'off'; delete d.scale.dayTravel; delete d.scale.terrainCost; });
await p.click('.tab[data-tab="map"]').catch(() => {});
await p.waitForTimeout(250);
t('a hex map with nothing painted asks no prices', (await going()).length === 0);

await tool('measure');
const row = [];
for (let q = 1; q <= 6; q++) row.push(await at(q, 2));
await drag(row[0], row[5]);
let r = await reading();
t('a route across bare hexes costs what it measures', r && r.cells === 5 && r.effort === 5 && !r.costed && r.goingText === '',
  r && r.cells + ' / ' + r.effort);

/* ---- paint a row, and price it ---------------------------------------------------------------- */

const pastBefore = await p.evaluate(() => window.__cg.history.past.length);
await paint([[3, 2, FOREST], [4, 2, FOREST], [5, 2, ROCK], [2, 4, MEADOW]]);
await p.waitForTimeout(250);
let fields = await going();
t('painting hexes puts a price on each texture in the Map panel',
  fields.map((f) => f.tex).sort().join() === [FOREST, ROCK, MEADOW].sort().join(), fields.map((f) => f.tex).join());
t('named as the library names them, in order', fields.map((f) => f.label).join() === 'Broadleaf Forest,Meadow,Rock'
  || fields.every((f, i) => i === 0 || f.label.localeCompare(fields[i - 1].label) >= 0), fields.map((f) => f.label).join());
t('every one at 1 to start with, which is stored as nothing', fields.every((f) => Number(f.value) === 1) && (await table()) === null);
r = await reading();
t('at 1 apiece a painted route reads as before', r.effort === 5 && !r.costed);

await setGoing(FOREST, 2);
await setGoing(ROCK, 3);
t('a price is stored on the map\'s scale', JSON.stringify(await table()) === JSON.stringify({ [FOREST]: 2, [ROCK]: 3 }), JSON.stringify(await table()));
t('and is not an undo step, like the rest of the scale', await p.evaluate(() => window.__cg.history.past.length) === pastBefore + 1);
r = await reading();
// Entered: q2 bare 1, q3 forest 2, q4 forest 2, q5 rock 3, q6 bare 1.
t('the route counts each hex it enters at its price', r.effort === 9 && r.costed, r.effort);
t('the hex it starts in is not entered', await p.evaluate(async () => {
  const D = await import('/js/doc.js'); const doc = window.__cg.app.doc;
  const H = await import('/js/hex.js'); const g = doc.layers.find((l) => l.kind === 'grid');
  const a = H.toPixel(g, 3, 2), c = H.toPixel(g, 4, 2);
  return D.measureRoute(doc, [a, c]).effort === 2;
}));
t('the distance is still the distance', r.cells === 5 && r.text.includes('5 hexes'), r.text);
t('and the reading says how the going counts', r.goingText === 'going as 9 hexes', r.goingText);
let words = await drawn();
t('the overlay shows it', words.some((s) => s.includes('going as 9 hexes')), words.join(' | '));

/* ---- days -------------------------------------------------------------------------------------- */

const perCell = await p.evaluate(() => window.__cg.app.doc.scale.perCell || 1);
await p.evaluate((d) => { window.__cg.app.doc.scale.dayTravel = d; }, perCell * 3);
r = await reading();
t('days are counted on the going, not the distance', Math.abs(r.days - 3) < 1e-9 && r.daysText === '3 days', r.daysText);
t('and the plain figure is kept beside it', Math.abs(r.plainDays - 5 / 3) < 1e-9, r.plainDays);

/* ---- a route of several legs ---------------------------------------------------------------- */

await drag(row[0], row[2]); await click(row[5]);
r = await reading();
t('a route of legs is costed the same as one line over the same hexes', r.legs.length === 2 && r.effort === 9, r.effort);
t('each stop carries the going so far', r.legs[0].effortUpTo === 3 && r.legs[1].effortUpTo === 9,
  r.legs.map((l) => l.effortUpTo).join());
words = await drawn();
t('and the whole route\'s tag says it', words.some((s) => s.includes('2 legs') && s.includes('going as 9 hexes')), words.join(' | '));

/* ---- the edges of the box --------------------------------------------------------------------- */

await setGoing(ROCK, 50);
t('a price above the top is held at 10', (await table())[ROCK] === 10, JSON.stringify(await table()));
await setGoing(ROCK, 1);
t('setting one back to 1 takes it off the table', !(ROCK in (await table())));
await setGoing(FOREST, '');
t('and emptying the last takes the table off the scale', (await table()) === null);
await setGoing(FOREST, 0.5);
r = await reading();
t('a road or a river can price a hex under 1', r.effort === 4 && r.costed, r.effort);
await p.evaluate(() => { window.__cg.app.doc.scale.terrainCost = { 'starter/forest': 'lots', 'starter/rock': -2 }; });
t('nonsense in a hand-edited file counts as 1', (await reading()).effort === 5);
await p.evaluate(() => { window.__cg.app.doc.scale.terrainCost = { 'starter/forest': 2, 'starter/rock': 3 }; });

/* ---- the paint changes ------------------------------------------------------------------------ */

await p.evaluate(async () => { (await import('/js/history.js')).undo(); });
await p.waitForTimeout(250);
t('undoing the paint takes its prices out of the panel', (await going()).length === 0, (await going()).length);
t('and the route is back to bare hexes, though the prices stay on the map',
  (await reading()).effort === 5 && Object.keys(await table()).length === 2);
await p.evaluate(async () => { (await import('/js/history.js')).redo(); });
await p.waitForTimeout(250);
t('redoing it puts them back, at the prices they had', (await going()).filter((f) => Number(f.value) > 1).length === 2
  && (await reading()).effort === 9);
await paint([[4, 2, MEADOW]]);
await p.waitForTimeout(200);
t('repainting a hex reprices the route', (await reading()).effort === 8);

/* ---- the extension API, and the module the readers moved from ------------------------------- */

t('the extension API can read the prices', await p.evaluate(async () => {
  const src = await (await fetch('/js/extensions.js')).text();
  const D = await import('/js/doc.js');
  return /map: \{[^}]*terrainCosts/.test(src) && D.terrainCosts(window.__cg.app.doc).get('starter/rock') === 3;
}));
t('hexpaint.js still hands on the readers it used to define', await p.evaluate(async () => {
  const P = await import('/js/hexpaint.js'), H = await import('/js/hex.js');
  return P.readHexes === H.readHexes && P.hexLayer === H.hexLayer && P.gridKey === H.gridKey && P.isHexFill === H.isHexFill;
}));

await p.waitForTimeout(150);
await p.screenshot({ path: '/tmp/cg_going.png' });

/* ---- saved and reopened --------------------------------------------------------------------- */

await p.evaluate(async () => { await (await import('/js/app.js')).saveProject(); });
const slug = await p.evaluate(() => window.__cg.app.slug);
await p.reload({ waitUntil: 'networkidle' }); await ready(p);
await p.waitForFunction((s) => window.__cg.app.slug === s, slug); await p.waitForTimeout(400);
t('the prices are saved with the map', JSON.stringify(await table()) === JSON.stringify({ [FOREST]: 2, [ROCK]: 3 }));
await p.click('.tab[data-tab="map"]').catch(() => {});
await p.waitForTimeout(250);
t('and the panel shows them again', (await going()).find((f) => f.tex === ROCK).value === '3');

/* ---- a map without hexes -------------------------------------------------------------------- */

await newMap(p, { name: 'Going Square', kind: 'battle' });
await p.evaluate(() => { window.__cg.app.doc.scale.terrainCost = { 'starter/forest': 4 }; });
await p.click('.tab[data-tab="map"]').catch(() => {});
await p.waitForTimeout(200);
t('a square-grid map asks no prices', (await going()).length === 0);
await tool('measure');
await drag([200, 200], [800, 200]);
r = await reading();
t('and its routes are not costed', r && !r.costed && r.effort === r.cells, r && r.effort + ' / ' + r.cells);

/* ---- the art ------------------------------------------------------------------------------- */

const art = await p.evaluate(async ([textures, stamps]) => {
  const A = await import('/js/assets.js');
  await A.warm(Object.keys(textures).concat(stamps).map((x) => 'starter/' + x));
  const pixels = (img) => {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    return g.getImageData(0, 0, c.width, c.height);
  };
  return {
    textures: Object.entries(textures).map(([id, group]) => {
      const a = A.library.byId.get('starter/' + id), img = A.imageNow('starter/' + id);
      if (!a || !img) return { id, ok: false };
      const d = pixels(img), w = d.width, h = d.height;
      const diff = (x0, y0, x1, y1) => { let s = 0; for (let k = 0; k < 3; k++) s += Math.abs(d.data[(y0 * w + x0) * 4 + k] - d.data[(y1 * w + x1) * 4 + k]); return s; };
      const col = (x0, x1) => { let s = 0; for (let y = 0; y < h; y++) s += diff(x0, y, x1, y); return s / h; };
      const line = (y0, y1) => { let s = 0; for (let x = 0; x < w; x++) s += diff(x, y0, x, y1); return s / w; };
      let inX = 0, inY = 0;
      for (let x = 1; x < w; x++) inX = Math.max(inX, col(x - 1, x));
      for (let y = 1; y < h; y++) inY = Math.max(inY, line(y - 1, y));
      return { id, ok: a.group === group && a.kind === 'terrain', seamX: col(w - 1, 0), inX, seamY: line(h - 1, 0), inY };
    }),
    stamps: stamps.map((id) => {
      const a = A.library.byId.get('starter/' + id), img = A.imageNow('starter/' + id);
      if (!a || !img) return { id, ok: false };
      const d = pixels(img); let ink = 0;
      for (let i = 3; i < d.data.length; i += 4) if (d.data[i] > 40) ink++;
      return { id, ok: a.group === 'kitchen', label: a.label, ink: ink / (d.width * d.height),
        variants: ['', '-2', '-3'].filter((v) => A.library.byId.has('starter/' + id + v)).length };
    }),
    version: (A.library.packs || []).map((pk) => pk.artVersion).filter(Boolean),
  };
}, [TEXTURES, STAMPS]);
t('the three textures are in the library, in their groups', art.textures.every((x) => x.ok), art.textures.map((x) => x.id + ':' + x.ok).join());
t('and no edge of one shows more than the lines within it', art.textures.every((x) => x.seamX <= x.inX * 1.05 && x.seamY <= x.inY * 1.05),
  art.textures.map((x) => x.ok && [x.seamX, x.inX, x.seamY, x.inY].map((v) => v.toFixed(0)).join('/')).join(' '));
t('the eight kitchen symbols are in the library, in three variants each', art.stamps.every((x) => x.ok && x.variants === 3),
  art.stamps.map((x) => x.id + ':' + x.variants).join());
t('under the names they were given', art.stamps.map((x) => x.label).join() === LABELS.join(), art.stamps.map((x) => x.label).join());
t('and every one has ink on it', art.stamps.every((x) => x.ink > 0.12), art.stamps.map((x) => (x.ink || 0).toFixed(2)).join(' '));

t('nothing was fetched from off this machine', external.length === 0, external[0]);
t('no errors on the page', errs.length === 0, errs[0]);
report();
await b.close();
process.exit(fails ? 1 : 0);

/* Routes measured in legs and in days, the length of a held path, and the art
 * for the long road that came the same day (art version 21).
 *
 * The Measure tool used to measure one straight line. A journey is never one,
 * so a click now adds a stop and the reading is the legs added up; a day's
 * travel, set on the map or taken from a scale bar, turns it into days. The
 * checks drive the tool with the mouse, as a person would, and compare what it
 * says with `measureBetween` leg by leg, so the route cannot quietly disagree
 * with the single measurement it grew out of. Then a held path's length, on
 * the line as it is drawn. Then the three textures and eight symbols.
 *
 * Start the server first:  python3 app.py --no-browser --port 7871
 * Then:                    node test/routes.mjs [http://127.0.0.1:7871]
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

const TEXTURES = ['steppe', 'glacier', 'canyon'];
const STAMPS = ['caravan', 'mountain-pass', 'ford', 'cairn', 'rope-bridge', 'caravanserai', 'hill-fort', 'nomad-camp'];
const LABELS = ['Caravan', 'Mountain Pass', 'Ford', 'Waymark Cairn', 'Rope Bridge', 'Caravanserai', 'Hill Fort', 'Nomad Camp'];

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
await newMap(p, { name: 'Route Check', kind: 'region' });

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
  return r && { text: r.text, cells: r.cells, legs: r.legs.map((l) => ({ cells: l.cells, upTo: l.upTo, text: l.text })),
                points: r.points, days: r.days, daysText: r.daysText, perDay: r.perDay, hex: r.hex,
                path: r.path && r.path.length, distance: r.distance };
});
const stops = () => p.evaluate(async () => (await import('/js/tools.js')).TOOLS.measure.state.points.length);
/** What measureBetween says leg by leg over the same points. */
const byLegs = (pts) => p.evaluate(async (pts) => {
  const D = await import('/js/doc.js');
  const doc = window.__cg.app.doc;
  let cells = 0; const each = [];
  for (let i = 1; i < pts.length; i++) { const r = D.measureBetween(doc, pts[i - 1], pts[i]); cells += r.cells; each.push(r); }
  return { cells, first: each[0] && each[0].text };
}, pts);
const key = async (k) => { await p.keyboard.press(k); await p.waitForTimeout(120); };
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

/* ---- one leg, as it always was ------------------------------------------------------------- */

await p.evaluate(() => { const s = window.__cg.app.doc.scale; delete s.dayTravel; window.__cg.app.doc.snap = 'off'; });
await tool('measure');
const A = [300, 300], B = [900, 300], C = [900, 800], D = [1400, 700];
await drag(A, B);
let r = await reading();
let want = await byLegs(r ? r.points : []);
t('a drag measures one leg', r && r.legs.length === 1, r && r.legs.length);
t('and says what measureBetween says', r && r.text === want.first, r && r.text + ' / ' + want.first);
t('with no days when the map has no day\'s travel', r && r.daysText === '' && r.days === 0);
const one = await drawn();
t('one leg is labelled over its middle, with no leg count', one.includes(r.text), one.join(' | '));

/* ---- clicks add stops ----------------------------------------------------------------------- */

await click(C);
await click(D);
r = await reading();
want = await byLegs(r.points);
t('each click adds a stop from the end of the route', r.legs.length === 3 && r.points.length === 4, r.legs.length);
t('the total is the legs added up', Math.abs(r.cells - want.cells) < 1e-9, r.cells + ' vs ' + want.cells);
t('which is more than the straight line from end to end', await p.evaluate(async ([a, d, cells]) => {
  const D = await import('/js/doc.js');
  return D.measureBetween(window.__cg.app.doc, { x: a[0], y: a[1] }, { x: d[0], y: d[1] }).cells < cells;
}, [A, D, r.cells]));
t('the running total grows at every stop', r.legs.every((l, i) => i === 0 || l.upTo > r.legs[i - 1].upTo)
  && Math.abs(r.legs[2].upTo - r.cells) < 1e-9);
const many = await drawn();
t('the overlay shows the running totals and the whole with its leg count',
  many.includes(r.legs[0].text) && many.includes(r.legs[1].text) && many.some((s) => s.startsWith(r.text) && s.includes('3 legs')),
  many.join(' | '));
await click(D);
t('a second click on the same spot adds no empty leg', (await reading()).legs.length === 3);
await key('Backspace');
t('Backspace takes the last stop off', (await reading()).legs.length === 2);
await key('Backspace'); await key('Backspace');
t('and the route clears once it is down to one point', (await reading()) === null && (await stops()) === 0);
await drag(A, B); await click(C);
await key('Escape');
t('Esc clears the route', (await reading()) === null && (await stops()) === 0);
await drag(A, B); await click(C); await drag(D, [1500, 400]);
r = await reading();
t('a fresh drag starts a new route', r.legs.length === 1 && Math.abs(r.points[0].x - D[0]) < 1, JSON.stringify(r.points[0]));
const past = await p.evaluate(() => window.__cg.history.past.length);
t('measuring changes nothing on the map', past === 0, past);

/* ---- days ----------------------------------------------------------------------------------- */

await drag(A, B); await click(C);
await p.click('.tab[data-tab="map"]').catch(() => {});
await p.waitForTimeout(250);
const hasField = await p.evaluate(() => !!document.querySelector('[data-map="dayTravel"] input'));
t('the Map panel has a day\'s travel', hasField);
const setDay = async (v) => {
  await p.evaluate((v) => {
    const i = document.querySelector('[data-map="dayTravel"] input');
    i.value = String(v); i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change'));
  }, v);
  await p.waitForTimeout(200);
};
await setDay(20);
r = await reading();
t('setting it is stored on the map\'s scale', await p.evaluate(() => window.__cg.app.doc.scale.dayTravel) === 20);
t('and the route is read in days', r.perDay === 20 && Math.abs(r.days - r.distance / 20) < 1e-9 && r.daysText.length > 0,
  r.distance.toFixed(2) + ' units, ' + r.daysText);
const withDays = await drawn();
t('the overlay says how many days', withDays.some((s) => s.includes(r.daysText)), withDays.join(' | '));
const words = await p.evaluate(async () => {
  const D = await import('/js/doc.js');
  return [D.daysText(0), D.daysText(0.5), D.daysText(1), D.daysText(2.46), D.daysText(12.6), D.daysText(0.01)];
});
t('days are written as a person would say them', words.join('|') === '|half a day|1 day|2.5 days|13 days|under an hour\'s travel', words.join('|'));
await setDay('');
t('emptying the box takes it off again', await p.evaluate(() => !('dayTravel' in window.__cg.app.doc.scale)) && (await reading()).days === 0);
await setDay(-4);
t('a negative day is not stored', await p.evaluate(() => !('dayTravel' in window.__cg.app.doc.scale)));

// A map whose scale bar already says what a day is.
await p.evaluate(async () => {
  const D = await import('/js/doc.js');
  const f = D.makeLayer('frame'); f.dayTravel = 25;
  window.__cg.app.doc.layers.push(f);
  (await import('/js/ui.js')).renderMapProps();
});
await p.waitForTimeout(200);
r = await reading();
t('with none of its own, the map uses the scale bar\'s day', r.perDay === 25, r.perDay);
t('and the Map panel says so', await p.evaluate(() => /from the scale bar/.test(document.body.innerText)));
await setDay(30);
t('a figure of its own is used instead', (await reading()).perDay === 30);
t('and the note goes', await p.evaluate(() => !/from the scale bar/.test(document.body.innerText)));
await p.evaluate(() => { const d = window.__cg.app.doc; d.layers = d.layers.filter((l) => l.kind !== 'frame'); });

/* ---- the length of a held path ------------------------------------------------------------- */

const held = (style, pts) => p.evaluate(async ([style, pts]) => {
  const doc = window.__cg.app.doc, R = window.__cg.R;
  const layer = doc.layers.find((l) => l.kind === 'paths');
  const item = { id: 'route-' + style, style, width: 8, color: '#c8ab74', points: pts.map(([x, y]) => ({ x, y })) };
  layer.ops.push(item); R.invalidate(layer);
  const T = await import('/js/tools.js');
  T.selectObject(layer, item);
  await new Promise((r) => setTimeout(r, 150));
  const line = document.querySelector('#selection-props [data-path-length]');
  const D = await import('/js/doc.js');
  const per = (doc.scale.perCell || 1) / D.gridStepPx(doc);
  let straight = 0;
  for (let i = 1; i < pts.length; i++) straight += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return { units: line ? Number(line.dataset.pathLength) : null, text: line ? line.textContent : '',
           drawn: R.pathLength(item) * per, straight: straight * per };
}, [style, pts]);
const bent = [[200, 1000], [600, 1000], [600, 1300], [1000, 1300]];
const river = await held('river', bent);
t('a held river shows its length', river.units != null && /^Length about/.test(river.text), river.text);
t('a river is drawn point to point, so that is its length', Math.abs(river.units - river.straight) < 1e-6,
  river.units + ' vs ' + river.straight);
const road = await held('road', bent);
t('a road follows its curve, so it is shorter round the bends', road.units < road.straight - 0.01 && Math.abs(road.units - road.drawn) < 1e-9,
  road.units.toFixed(3) + ' vs ' + road.straight.toFixed(3));
t('with days when the map has a day\'s travel', /days? at 30 /.test(road.text) || /half a day at 30/.test(road.text), road.text);
await p.evaluate(async () => {
  const doc = window.__cg.app.doc; const layer = doc.layers.find((l) => l.kind === 'paths');
  const item = layer.ops.find((o) => o.id === 'route-road');
  // As the Select tool's reshape does: change the points, push the step.
  const before = item.points, after = item.points.map((q) => ({ x: q.x * 1.5, y: q.y }));
  item.points = after; window.__cg.R.invalidate(layer);
  (await import('/js/history.js')).pushEntry({ label: 'Reshape path', bytes: 0,
    undo() { item.points = before; }, redo() { item.points = after; } });
});
await p.waitForTimeout(250);
const longer = await p.evaluate(() => Number(document.querySelector('#selection-props [data-path-length]').dataset.pathLength));
t('reshaping it updates the length', longer > road.units * 1.2, longer.toFixed(2) + ' vs ' + road.units.toFixed(2));

/* ---- saved and reopened --------------------------------------------------------------------- */

await p.evaluate(async () => { await (await import('/js/app.js')).saveProject(); });
const slug = await p.evaluate(() => window.__cg.app.slug);
await p.reload({ waitUntil: 'networkidle' }); await ready(p);
await p.waitForFunction((s) => window.__cg.app.slug === s, slug); await p.waitForTimeout(400);
t('the day\'s travel is saved with the map', await p.evaluate(() => window.__cg.app.doc.scale.dayTravel) === 30);

/* ---- a hex map ------------------------------------------------------------------------------ */

await newMap(p, { name: 'Route Hexes', kind: 'hex' });
await p.evaluate(() => { window.__cg.app.doc.snap = 'off'; });
await tool('measure');
const hx = await p.evaluate(async () => {
  const H = await import('/js/hex.js'); const g = window.__cg.app.doc.layers.find((l) => l.kind === 'grid');
  return [H.toPixel(g, 1, 1), H.toPixel(g, 5, 1), H.toPixel(g, 5, 4), H.toPixel(g, 2, 6)].map((q) => [q.x, q.y]);
});
await drag(hx[0], hx[1]); await click(hx[2]); await click(hx[3]);
r = await reading();
const hexLegs = await p.evaluate(async (pts) => {
  const H = await import('/js/hex.js'); const g = window.__cg.app.doc.layers.find((l) => l.kind === 'grid');
  let n = 0; for (let i = 1; i < pts.length; i++) n += H.distance(H.at(g, { x: pts[i - 1][0], y: pts[i - 1][1] }), H.at(g, { x: pts[i][0], y: pts[i][1] }));
  return n;
}, hx);
t('on a hex map the route counts hexes, leg by leg', r.hex && r.cells === hexLegs && r.legs.length === 3, r.cells + ' vs ' + hexLegs);
t('and shades every hex it crosses once per leg, joined end to end', r.path === hexLegs + 1, r.path);
t('saying hexes in the reading', /hex/.test(r.text), r.text);
await p.waitForTimeout(200);
await p.screenshot({ path: '/tmp/cg_routes_hex.png' });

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
t('and every one has ink on it', art.stamps.every((x) => x.ink > 0.12), art.stamps.map((x) => (x.ink || 0).toFixed(2)).join(' '));
t('the extension API can measure a route', await p.evaluate(async () => {
  // api.map is built per extension; what it hands on is these, by name.
  const src = await (await fetch('/js/extensions.js')).text();
  const D = await import('/js/doc.js');
  return /map: \{[^}]*measureRoute[^}]*travelPerDay/.test(src) && typeof D.measureRoute === 'function';
}));

t('nothing was fetched from off this machine', external.length === 0, external[0]);
t('no errors on the page', errs.length === 0, errs[0]);
report();
await b.close();
process.exit(fails ? 1 : 0);

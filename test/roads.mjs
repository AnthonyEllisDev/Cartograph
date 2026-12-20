/* Roads in the going: a route that follows a road through the hexes counts
 * them at a share of their price, and the market-day art that came the same
 * day (art version 23).
 *
 * Hexcrawl rules mostly halve the cost of a hex for a party that keeps to the
 * road through it, and only while they follow it. The checks draw a road
 * with the Path tool as a person would, price it in the Map panel, and
 * compare the route's reading with the sum worked out by hand. Then the
 * three textures and eight symbols.
 *
 * Start the server first:  python3 app.py --no-browser --port 7871
 * Then:                    node test/roads.mjs [http://127.0.0.1:7871]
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

const TEXTURES = { 'orchard-blossom': 'land', 'wheel-ruts': 'land', duckweed: 'water' };
const STAMPS = ['apple-baskets', 'cheese-stack', 'cloth-bolts', 'spice-sacks', 'flower-buckets', 'weighing-scales', 'pottery-mat', 'rug-pile'];
const LABELS = ['Baskets of Apples', 'Cheese Wheels', 'Bolts of Cloth', 'Spice Sacks', 'Flower Buckets', 'Weighing Scales', 'Pots for Sale', 'Pile of Rugs'];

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
await newMap(p, { name: 'Road Check', kind: 'hex' });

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
const at = (q, r) => p.evaluate(async ([q, r]) => {
  const H = await import('/js/hex.js'); const g = window.__cg.app.doc.layers.find((l) => l.kind === 'grid');
  const c = H.toPixel(g, q, r); return [c.x, c.y];
}, [q, r]);
const reading = () => p.evaluate(async () => {
  const r = (await import('/js/tools.js')).TOOLS.measure.reading();
  return r && { text: r.text, cells: r.cells, effort: r.effort, costed: r.costed, goingText: r.goingText,
                byRoad: r.byRoad, roadText: r.roadText, alongRoad: r.alongRoad, days: r.days, daysText: r.daysText,
                legs: r.legs.map((l) => l.effortUpTo) };
});
/** Draw a path of the given kind through these points, with the Path tool. */
const road = async (kind, pts) => {
  await p.evaluate(async (k) => {
    const { setToolSetting } = await import('/js/app.js');
    setToolSetting('path', 'style', k);
    window.dispatchEvent(new CustomEvent('cartograph:tool-options'));
  }, kind);
  await tool('path');
  for (const q of pts) await click(q);
  await p.keyboard.press('Enter');
  await p.waitForTimeout(200);
};
const roadBoxes = () => p.evaluate(() => [...document.querySelectorAll('#map-props [data-road]')].map((f) => ({
  kind: f.dataset.road, label: f.querySelector('label').textContent.trim(), value: f.querySelector('input').value })));
const setRoad = async (kind, v) => {
  await p.evaluate(([kind, v]) => {
    const i = document.querySelector('#map-props [data-road="' + kind + '"] input');
    i.value = String(v); i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change'));
  }, [kind, v]);
  await p.waitForTimeout(150);
};
const table = () => p.evaluate(() => {
  const c = window.__cg.app.doc.scale.roadCost; return c ? JSON.parse(JSON.stringify(c)) : null;
});
const mapTab = async () => { await p.click('.tab[data-tab="map"]').catch(() => {}); await p.waitForTimeout(250); };
const drawn = () => p.evaluate(async () => {
  const seen = [];
  const was = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (s, ...rest) { seen.push(String(s)); return was.call(this, s, ...rest); };
  window.__cg.R.requestDraw();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  CanvasRenderingContext2D.prototype.fillText = was;
  return seen;
});

/* ---- before any road is drawn ---------------------------------------------------------------- */

await p.evaluate(() => {
  const d = window.__cg.app.doc; d.snap = 'off';
  delete d.scale.dayTravel; delete d.scale.terrainCost; delete d.scale.roadCost;
});
await mapTab();
t('a hex map with no road asks no road prices', (await roadBoxes()).length === 0);

const row = [];
for (let q = 1; q <= 6; q++) row.push(await at(q, 2));
const pastBefore = await p.evaluate(() => window.__cg.history.past.length);
await road('road', [row[1], row[2], row[3], row[4]]);
await mapTab();
let boxes = await roadBoxes();
t('drawing a road offers its price under Going', boxes.length === 1 && boxes[0].kind === 'road'
  && boxes[0].label === 'Along a road', JSON.stringify(boxes));
t('at 1 to start with, which is stored as nothing', boxes[0] && Number(boxes[0].value) === 1 && (await table()) === null);
t('only the kinds drawn are offered: no trail box', !boxes.some((x) => x.kind === 'trail'));

await tool('measure');
await drag(row[0], row[5]);
let r = await reading();
t('an unpriced road changes nothing', r && r.cells === 5 && r.effort === 5 && !r.costed && r.roadText === '',
  r && r.effort + ' ' + r.roadText);

/* ---- price the road -------------------------------------------------------------------------- */

await mapTab();
await setRoad('road', 0.5);
t('the share is stored on the map\'s scale', JSON.stringify(await table()) === JSON.stringify({ road: 0.5 }), JSON.stringify(await table()));
t('and is not an undo step, like the rest of the scale', await p.evaluate(() => window.__cg.history.past.length) === pastBefore + 1);
r = await reading();
// Entered: q2 from off the road 1, q3 q4 q5 along it at .5, q6 off it 1.
t('the hexes entered along the road cost half', r.effort === 3.5 && r.costed, r.effort);
t('the hex the road starts in is entered from off it, at full price', r.alongRoad.join() === 'false,false,true,true,true,false',
  r.alongRoad.join());
t('the reading says how many', r.byRoad === 3 && r.roadText === '3 hexes by road', r.roadText);
t('and the distance is still the distance', r.cells === 5 && r.text.includes('5 hexes'), r.text);
let words = await drawn();
t('the overlay tag shows it', words.some((s) => s.includes('going as 3.5 hexes') && s.includes('3 hexes by road')), words.join(' | '));

/* ---- with the country priced too ------------------------------------------------------------- */

await p.evaluate(async () => {
  const H = await import('/js/hexpaint.js');
  const doc = window.__cg.app.doc, grid = doc.layers.find((l) => l.kind === 'grid');
  const layer = H.hexLayer(doc, grid, doc.layers.find((l) => l.kind === 'raster'));
  const painted = H.readHexes(grid, layer);
  painted.set('3,2', 'starter/forest'); painted.set('4,2', 'starter/forest');
  return H.commitHexes('Paint hexes', layer, H.planHexes(grid, layer, painted));
});
await p.evaluate(() => { window.__cg.app.doc.scale.terrainCost = { 'starter/forest': 2 }; });
r = await reading();
t('a road through forest halves the forest\'s price, not clear country\'s', r.effort === 4.5, r.effort);
await p.evaluate((d) => { window.__cg.app.doc.scale.dayTravel = d; }, 1.5);
r = await reading();
t('and the days are counted on that', Math.abs(r.days - 3) < 1e-9 && r.daysText === '3 days', r.daysText);

await drag(row[0], row[2]); await click(row[5]);
r = await reading();
t('a route of legs is costed the same along the road', r.effort === 4.5 && r.legs.join() === '2,4.5', r.legs.join());

/* ---- following, not crossing ----------------------------------------------------------------- */

const parted = await p.evaluate(async ([a, c, d, e]) => {
  const D = await import('/js/doc.js');
  const doc = JSON.parse(JSON.stringify(window.__cg.app.doc));
  doc.scale.terrainCost = {};
  const paths = doc.layers.find((l) => l.kind === 'paths');
  const [A, C, E, F] = [a, c, d, e].map(([x, y]) => ({ x, y }));
  // Two roads that end in neighbouring hexes without meeting.
  paths.ops = [{ id: 'ra', style: 'road', points: [A, C] }, { id: 'rb', style: 'road', points: [E, F] }];
  return D.measureRoute(doc, [A, C, E, F]).effort;
}, [row[1], row[2], row[3], row[4]]);
t('two roads that only neighbour each other are not a way between them', parted === 0.5 + 1 + 0.5, parted);

const shares = await p.evaluate(async () => {
  const D = await import('/js/doc.js');
  const read = (rc) => [...D.roadCosts({ scale: { roadCost: rc } })].map(([k, v]) => k + ':' + v).join();
  return [read({ road: 0.01 }), read({ road: 2 }), read({ road: 'quick', trail: -1 }), read({ river: 0.5, trail: 0.75 })];
});
t('a share below the floor is held at 0.1', shares[0] === 'road:0.1', shares[0]);
t('a share of 1 or more is no road at all', shares[1] === '', shares[1]);
t('nonsense in a hand-edited file counts as no help', shares[2] === '', shares[2]);
t('and only roads and trails can be followed', shares[3] === 'trail:0.75', shares[3]);

/* ---- trails, a hidden layer, and undo -------------------------------------------------------- */

const row4 = [];
for (let q = 1; q <= 4; q++) row4.push(await at(q, 4));
await road('trail', [row4[0], row4[3]]);
await mapTab();
boxes = await roadBoxes();
t('a trail adds its own box', boxes.map((x) => x.kind).join() === 'road,trail', boxes.map((x) => x.kind).join());
await setRoad('trail', 0.75);
const trailEffort = await p.evaluate(async ([a, c]) => {
  const D = await import('/js/doc.js');
  return D.measureRoute(window.__cg.app.doc, [{ x: a[0], y: a[1] }, { x: c[0], y: c[1] }]).effort;
}, [row4[0], row4[3]]);
t('a trail is priced as a trail', trailEffort === 0.75 * 3, trailEffort);
await setRoad('road', 1);
t('setting a road back to 1 takes it off the table', JSON.stringify(await table()) === JSON.stringify({ trail: 0.75 }), JSON.stringify(await table()));
await setRoad('trail', '');
t('and emptying the last takes the table off the scale', (await table()) === null);
await p.evaluate(() => { window.__cg.app.doc.scale.roadCost = { road: 0.5, trail: 0.75 }; });

await p.evaluate(async () => { (await import('/js/history.js')).undo(); });
await mapTab();
t('undoing the trail takes its box out of the panel', (await roadBoxes()).map((x) => x.kind).join() === 'road');
await p.evaluate(async () => { (await import('/js/history.js')).redo(); });
await mapTab();
t('and redoing puts it back', (await roadBoxes()).map((x) => x.kind).join() === 'road,trail');

// A trail made a hedge in the Selected panel is no longer a way to follow.
await p.evaluate(async () => {
  const T = await import('/js/tools.js');
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'paths');
  T.selectObject(l, l.ops.find((o) => o.style === 'trail'));
});
await p.waitForTimeout(300);
await p.selectOption('#selection-props select >> nth=0', 'hedge');
await p.waitForTimeout(300);
t('a trail turned into a hedge takes its box with it', (await roadBoxes()).map((x) => x.kind).join() === 'road',
  (await roadBoxes()).map((x) => x.kind).join());
await p.evaluate(async () => { (await import('/js/history.js')).undo(); });
await p.waitForTimeout(300);
t('and undoing that brings it back', (await roadBoxes()).map((x) => x.kind).join() === 'road,trail',
  (await roadBoxes()).map((x) => x.kind).join());
await p.evaluate(async () => { (await import('/js/tools.js')).clearSelection(); });

const hiddenEffort = await p.evaluate(async ([a, c]) => {
  const D = await import('/js/doc.js');
  const doc = window.__cg.app.doc, paths = doc.layers.find((l) => l.kind === 'paths');
  paths.visible = false;
  const e = D.measureRoute(doc, [{ x: a[0], y: a[1] }, { x: c[0], y: c[1] }]).effort;
  paths.visible = true;
  return e;
}, [row[0], row[5]]);
t('a road on a hidden layer is not on the map, so is not followed', hiddenEffort === 1 + 2 + 2 + 1 + 1, hiddenEffort);

/* ---- one line, read by both -------------------------------------------------------------- */

t('the renderer and the going read a road off the same line', await p.evaluate(async () => {
  const C = await import('/js/course.js');
  const item = window.__cg.app.doc.layers.find((l) => l.kind === 'paths').ops[0];
  const a = window.__cg.R.pathCourse(item), c = C.splineCourse(item, 4);
  const src = await (await fetch('/js/render.js')).text();
  return a.length === c.length && a.every((q, i) => q.x === c[i].x && q.y === c[i].y)
    && !/\nfunction flattenSpline/.test(src) && !/\nfunction sharpen/.test(src);
}));
t('the extension API can read the shares and the road hexes', await p.evaluate(async () => {
  const src = await (await fetch('/js/extensions.js')).text();
  const D = await import('/js/doc.js');
  return /map: \{[^}]*roadCosts[^}]*roadHexes/.test(src) && D.roadCosts(window.__cg.app.doc).get('road') === 0.5;
}));

await tool('measure');
await drag(row[0], row[5]);
await p.waitForTimeout(150);
await p.screenshot({ path: '/tmp/cg_roads.png' });

/* ---- saved and reopened --------------------------------------------------------------------- */

await p.evaluate(async () => { await (await import('/js/app.js')).saveProject(); });
const slug = await p.evaluate(() => window.__cg.app.slug);
await p.reload({ waitUntil: 'networkidle' }); await ready(p);
await p.waitForFunction((s) => window.__cg.app.slug === s, slug); await p.waitForTimeout(400);
t('the shares come back with the map', JSON.stringify(await table()) === JSON.stringify({ road: 0.5, trail: 0.75 }), JSON.stringify(await table()));
await mapTab();
t('and the panel shows them again', (await roadBoxes()).map((x) => x.value).join() === '0.5,0.75', (await roadBoxes()).map((x) => x.value).join());
await tool('measure');
await drag(row[0], row[5]);
r = await reading();
t('a reopened map measures the same', r && r.effort === 4.5 && r.byRoad === 3, r && r.effort);

/* ---- a map without hexes -------------------------------------------------------------------- */

await newMap(p, { name: 'Road Square', kind: 'battle' });
await p.evaluate(() => { window.__cg.app.doc.scale.roadCost = { road: 0.5 }; window.__cg.app.doc.snap = 'off'; });
await road('road', [[200, 200], [500, 200], [800, 200]]);
await mapTab();
t('a square-grid map asks no road prices', (await roadBoxes()).length === 0);
await tool('measure');
await drag([200, 200], [800, 200]);
r = await reading();
t('and its routes are not costed', r && !r.costed && r.effort === r.cells && !r.byRoad, r && r.effort + ' / ' + r.cells);

/* ---- the art ------------------------------------------------------------------------------- */

const version = await p.evaluate(async () => {
  const j = await (await fetch('/api/packs')).json();
  return j.packs.find((k) => k.id === 'starter').artVersion;
});
t('the starter pack is at art version 23 or later', version >= 23, version);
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
      return { id, ok: a.group === 'market', label: a.label, ink: ink / (d.width * d.height),
        variants: ['', '-2', '-3'].filter((v) => A.library.byId.has('starter/' + id + v)).length };
    }),
  };
}, [TEXTURES, STAMPS]);
t('the three textures are in the library, in their groups', art.textures.every((x) => x.ok), art.textures.map((x) => x.id + ':' + x.ok).join());
t('and no edge of one shows more than the lines within it', art.textures.every((x) => x.seamX <= x.inX * 1.05 && x.seamY <= x.inY * 1.05),
  art.textures.map((x) => x.ok && [x.seamX, x.inX, x.seamY, x.inY].map((v) => v.toFixed(0)).join('/')).join(' '));
t('the eight market symbols are in the library, in three variants each', art.stamps.every((x) => x.ok && x.variants === 3),
  art.stamps.map((x) => x.id + ':' + x.variants).join());
t('under the names they were given', art.stamps.map((x) => x.label).join() === LABELS.join(), art.stamps.map((x) => x.label).join());
t('and every one has ink on it', art.stamps.every((x) => x.ink > 0.12), art.stamps.map((x) => (x.ink || 0).toFixed(2)).join(' '));

t('nothing was fetched from off this machine', external.length === 0, external[0]);
t('no errors on the page', errs.length === 0, errs[0]);
report();
await b.close();
process.exit(fails ? 1 : 0);

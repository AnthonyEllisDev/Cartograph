/* Difficult terrain on a square grid: squares marked as costing more to move
 * over, and the Measure tool pricing a route across them; and the menagerie
 * art that came the same day (art version 25).
 *
 * The checks mark squares with the Difficult tool as a person would -- by
 * dragging across them -- and compare the Measure tool's reading with the
 * price worked out by hand under each diagonal rule. Then the layer's
 * picture, its undo entries, a reopened map, and a hex map, where the tool
 * has nothing to do. Then the three textures and eight symbols.
 *
 * Start the server first:  python3 app.py --no-browser --port 7871
 * Then:                    node test/difficult.mjs [http://127.0.0.1:7871]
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

const TEXTURES = { 'wood-shingles': 'roof', 'glasshouse-roof': 'roof', tanbark: 'floor' };
const STAMPS = ['cage-wagon', 'bear-pit', 'aviary', 'animal-pen', 'tethering-post', 'snake-basket', 'falconry-perch', 'beast-crate'];
const LABELS = ['Cage Wagon', 'Bear Pit', 'Aviary', 'Hurdle Pen', 'Tethering Post', 'Snake Charmer\'s Basket', 'Bow Perch', 'Beast Crate'];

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
await newMap(p, { name: 'Difficult Check', kind: 'battle' });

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
  await p.waitForTimeout(150);
};
const click = async (a) => { const s = await M(...a); await p.mouse.click(s.x, s.y); await p.waitForTimeout(150); };
const reading = () => p.evaluate(async () => {
  const r = (await import('/js/tools.js')).TOOLS.measure.reading();
  return r && { text: r.text, cells: r.cells, effort: r.effort, costed: r.costed, going: r.goingText,
                path: r.path && r.path.map((c) => c.col + ',' + c.row), legs: r.legs.map((l) => l.effortUpTo),
                rough: r.roughSteps, on: r.onDifficult };
});
const mapTab = async () => { await p.click('.tab[data-tab="map"]').catch(() => {}); await p.waitForTimeout(250); };
const setRule = async (v) => {
  await mapTab();
  await p.selectOption('#map-props [data-map="diagonals"] select', v);
  await p.waitForTimeout(150);
};
const setOption = async (key, value) => {
  await p.evaluate(([k, v]) => {
    const f = [...document.querySelectorAll('#tool-options .field')].find((x) => {
      const s = x.querySelector('select, input');
      return s && x.textContent.includes(k);
    });
    const s = f.querySelector('select, input');
    s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true }));
  }, [key, value]);
  await p.waitForTimeout(120);
};
const layer = () => p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'difficult');
  return l && { id: l.id, ops: l.ops.map((o) => o.col + ',' + o.row + ':' + o.cost), at: window.__cg.app.doc.layers.indexOf(l),
                objects: window.__cg.app.doc.layers.findIndex((x) => x.kind === 'objects') };
});
const past = () => p.evaluate(() => window.__cg.history.past.map((e) => e.label));
const undo = async () => { await p.keyboard.press('Control+z'); await p.waitForTimeout(150); };
const redo = async () => { await p.keyboard.press('Control+Shift+z'); await p.waitForTimeout(150); };
/** How much ink the layer has inside a square, 0 to 1. */
const ink = (col, row) => p.evaluate(([c, r]) => {
  const doc = window.__cg.app.doc;
  const g = doc.layers.find((l) => l.kind === 'grid');
  const l = doc.layers.find((x) => x.kind === 'difficult');
  const cv = window.__cg.R.canvasFor(l);
  const x = Math.round((g.offsetX || 0) + c * g.size), y = Math.round((g.offsetY || 0) + r * g.size);
  const d = cv.getContext('2d').getImageData(x + 2, y + 2, g.size - 4, g.size - 4).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n++;
  return n / (d.length / 4);
}, [col, row]);
const hash = () => p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'difficult');
  const cv = window.__cg.R.canvasFor(l);
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let h = 0;
  for (let i = 0; i < d.length; i += 7) h = (h * 31 + d[i]) | 0;
  return h;
});

const G = await p.evaluate(() => {
  const g = window.__cg.app.doc.layers.find((l) => l.kind === 'grid');
  return { size: g.size, ox: g.offsetX || 0, oy: g.offsetY || 0, type: g.type };
});
/** The middle of a square, in map pixels. */
const sq = (col, row) => [G.ox + (col + 0.5) * G.size, G.oy + (row + 0.5) * G.size];

await p.evaluate(() => {
  const d = window.__cg.app.doc; d.snap = 'grid';
  d.scale.unit = 'ft'; d.scale.perCell = 5; delete d.scale.diagonals; delete d.scale.dayTravel;
});

/* ---- the tool and its layer ------------------------------------------------------------------ */

t('the toolbar has a Difficult tool', await p.$('[data-tool="difficult"]') !== null);
await tool('difficult');
const offer = await p.evaluate(() => [...document.querySelectorAll('#tool-options .target button')].map((x) => x.textContent));
t('on a map with no layer for it, the tool offers to add one', offer.includes('Add a difficult terrain layer'), offer.join());
const before = (await past()).length;
await p.click('#tool-options .target button');
await p.waitForTimeout(200);
let L = await layer();
t('which goes in under the stamps', L && L.at === L.objects - 1, L && L.at + ' / ' + L.objects);
t('as one undo step', (await past()).slice(before).join() === 'Add difficult terrain layer', (await past()).slice(before).join());
const options = await p.evaluate(() => [...document.querySelectorAll('#tool-options select')].map((s) => [...s.options].map((o) => o.value).join()));
t('the tool marks squares at double or triple, or clears them', options.includes('2,3,clear'), options.join(' | '));

await drag(sq(3, 2), sq(6, 2));
L = await layer();
t('a drag marks the squares it crosses, one op a square, in reading order',
  L.ops.join() === '3,2:2,4,2:2,5,2:2,6,2:2', L.ops.join());
t('as one undo step', (await past()).slice(-1)[0] === 'Difficult terrain', (await past()).slice(-1)[0]);
t('a marked square is drawn, an unmarked one is not', (await ink(4, 2)) > 0.08 && (await ink(4, 4)) === 0,
  (await ink(4, 2)).toFixed(2) + ' / ' + (await ink(4, 4)).toFixed(2));
const said = await p.evaluate(() => [...document.querySelectorAll('.toast')].map((x) => x.textContent).join(' | '));
t('on a map that measures the straight line, a toast says where to make it count', /Diagonals/.test(said), said);

/* ---- what a route costs --------------------------------------------------------------------- */

await tool('measure');
await drag(sq(2, 2), sq(8, 2));
let r = await reading();
t('measured as a straight line, the marks change nothing', r && !r.costed && !r.going, r && r.text + ' ' + r.going);

await setRule('equal');
await tool('measure');
await drag(sq(2, 2), sq(8, 2));
r = await reading();
// Six squares east, four of them marked double: 2 + 4 x 2 = 10, so 50 ft.
t('counting squares, the four marked squares cost double', r && r.cells === 6 && r.effort === 10, r && r.cells + ' / ' + r.effort);
t('and the reading says what the move costs', r && r.text === '30 ft  \u00b7  6 squares' && r.going === 'moving costs 50 ft', r && r.text + ' | ' + r.going);
t('and which squares were dear', r && r.rough === 4 && r.on.filter(Boolean).length === 4 && !r.on[0] && r.on[1] && r.on[4] && !r.on[5], r && r.on.join());
const shown = await p.evaluate(async () => {
  const seen = [], dear = [];
  const P = CanvasRenderingContext2D.prototype;
  const ft = P.fillText, fr = P.fillRect;
  P.fillText = function (s, ...rest) { seen.push(String(s)); return ft.call(this, s, ...rest); };
  P.fillRect = function (...a) { if (this.fillStyle === 'rgba(200, 96, 52, 0.34)') dear.push(a); return fr.apply(this, a); };
  window.__cg.R.requestDraw();
  await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
  P.fillText = ft; P.fillRect = fr;
  return { words: seen, dear: dear.length };
});
t('the overlay shades the dear squares apart from the rest', shown.dear === 4, shown.dear);
t('and the tag on the map says it', shown.words.some((w) => w.includes('moving costs 50 ft')), shown.words.join(' | '));

// Very difficult: one square at triple, then a diagonal through it.
await tool('difficult');
await setOption('Mark as', '3');
await click(sq(3, 3));
L = await layer();
t('Very difficult marks a square at three', L.ops.includes('3,3:3'), L.ops.join());

await setRule('alternate');
await tool('measure');
await drag(sq(2, 2), sq(4, 4));
r = await reading();
// One then two: a diagonal into (3,3) is the book's flat 1.5 x 3, and is not
// counted in the one-two run, so the diagonal into (4,4) is the run's first, 1.
t('one then two: a diagonal into triple ground is four and a half, and the next diagonal still one', r && r.cells === 3 && r.effort === 5.5,
  r && r.cells + ' / ' + r.effort + ' ' + r.path.join(' '));

const book = await p.evaluate(async ([a, c]) => {
  const D = await import('/js/doc.js');
  return D.measureRoute(window.__cg.app.doc, [{ x: a[0], y: a[1] }, { x: c[0], y: c[1] }]).effort;
}, [sq(2, 1), sq(3, 2)]);
t('and a diagonal into difficult ground is three squares, as the book says', book === 3, book);

await setRule('manhattan');
await tool('measure');
await drag(sq(2, 3), sq(4, 2));
r = await reading();
// Along the sides: (3,3) triple, then the corner, then (4,2) double = 3 + ... path decides.
const hand = await p.evaluate(async () => {
  const r = (await import('/js/tools.js')).TOOLS.measure.reading();
  const D = await import('/js/doc.js');
  const m = D.difficultSquares(window.__cg.app.doc);
  let n = 0;
  for (let k = 1; k < r.path.length; k++) n += m.get(r.path[k].col + ',' + r.path[k].row) || 1;
  return n;
});
t('along the sides only, every step is priced by the square it enters', r && r.cells === 3 && r.effort === hand && hand > 3,
  r && r.cells + ' / ' + r.effort + ' vs ' + hand + ' ' + r.path.join(' '));

// A route of two legs: the running price at the stop.
await setRule('equal');
await tool('measure');
await drag(sq(2, 2), sq(4, 2));
await click(sq(7, 2));
r = await reading();
t('a route carries the price leg to leg', r && r.legs.join() === '4,9' && r.effort === 9, r && r.legs.join() + ' / ' + r.effort);

/* ---- brush, clear, undo, hiding ------------------------------------------------------------- */

await tool('difficult');
await setOption('Mark as', '2');
await setOption('Squares round it', '1');
await click(sq(10, 6));
L = await layer();
t('squares round it: one ring marks nine', L.ops.filter((o) => /^(9|10|11),(5|6|7):2$/.test(o)).length === 9, L.ops.join());
await setOption('Squares round it', '0');
await setOption('Mark as', 'clear');
await drag(sq(9, 6), sq(11, 6));
L = await layer();
t('Clear takes squares off', L.ops.filter((o) => /^(9|10|11),(5|6|7):/.test(o)).length === 6, L.ops.join());
t('as its own undo step', (await past()).slice(-1)[0] === 'Clear difficult terrain', (await past()).slice(-1)[0]);
await undo();
L = await layer();
t('undo puts them back', L.ops.filter((o) => /^(9|10|11),(5|6|7):/.test(o)).length === 9, L.ops.length);
t('and the picture with them', (await ink(10, 6)) > 0.08, (await ink(10, 6)).toFixed(2));
await redo();
L = await layer();
t('redo takes them off again', L.ops.filter((o) => /^(9|10|11),(5|6|7):/.test(o)).length === 6 && (await ink(10, 6)) === 0);
const n = L.ops.length;
await drag(sq(20, 20), sq(21, 20));
t('a clear over nothing pushes no undo step', (await past()).slice(-1)[0] === 'Clear difficult terrain' && (await layer()).ops.length === n);
await setOption('Mark as', '2');

await p.evaluate(() => { window.__cg.app.doc.layers.find((l) => l.kind === 'difficult').visible = false; });
await setRule('equal');
await tool('measure');
await drag(sq(2, 2), sq(8, 2));
r = await reading();
t('a hidden layer is not counted', r && !r.costed && r.effort === 6, r && r.effort);
await p.evaluate(() => { window.__cg.app.doc.layers.find((l) => l.kind === 'difficult').visible = true; });

/* ---- the layer's own settings --------------------------------------------------------------- */

const hatch = await hash();
await p.evaluate(async () => {
  const doc = window.__cg.app.doc;
  const ui = await import('/js/app.js');
  ui.setActiveLayer(doc.layers.find((l) => l.kind === 'difficult').id);
});
await p.click('.tab[data-tab="layers"]').catch(() => {});
await p.waitForTimeout(250);
const props = await p.evaluate(() => [...document.querySelectorAll('select')].map((s) => [...s.options].map((o) => o.value).join())
  .find((x) => x === 'hatch,triangles,tint'));
t('the Layers panel offers hatching, triangles or a tint', !!props, props);
await p.evaluate(() => {
  const s = [...document.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.value === 'triangles'));
  s.value = 'triangles'; s.dispatchEvent(new Event('change', { bubbles: true })); s.dispatchEvent(new Event('input', { bubbles: true }));
});
await p.waitForTimeout(200);
const tri = await hash();
t('and changing it redraws the layer', tri !== hatch && (await p.evaluate(() => window.__cg.app.doc.layers.find((l) => l.kind === 'difficult').mark)) === 'triangles');

// The grid moves, and the marks go with it.
const moved = await p.evaluate(async () => {
  const doc = window.__cg.app.doc;
  const g = doc.layers.find((l) => l.kind === 'grid');
  const l = doc.layers.find((x) => x.kind === 'difficult');
  const cv = window.__cg.R.canvasFor(l);
  const at = (x, y) => cv.getContext('2d').getImageData(x, y, 1, 1).data[3];
  // Square (3,3) is marked and (2,3) is not: a point just inside the left
  // edge of (3,3) is ink, and once the grid moves 20 px right it is not.
  const ox = g.offsetX || 0, oy = g.offsetY || 0;
  const y = Math.round(oy + 3.5 * g.size);
  const was = at(Math.round(ox + 3 * g.size + 6), y);
  g.offsetX = ox + 20;
  window.__cg.R.invalidate(g);
  const gone = at(Math.round(ox + 3 * g.size + 6), y), now = at(Math.round(ox + 3 * g.size + 26), y);
  g.offsetX = ox;
  window.__cg.R.invalidate(g);
  return { was, gone, now };
});
t('a grid that moves takes the marks with it', moved.was > 0 && moved.gone === 0 && moved.now > 0, JSON.stringify(moved));

/* ---- the API and a reopened map ------------------------------------------------------------- */

t('extensions can read the marks', await p.evaluate(async () => {
  const src = await (await fetch('/js/extensions.js')).text();
  const D = await import('/js/doc.js');
  return /map: \{[^}]*difficultSquares[^}]*DIFFICULT_COSTS/.test(src) && D.difficultSquares(window.__cg.app.doc).get('3,3') === 3;
}));
t('and the API version is still 1', await p.evaluate(async () => /API_VERSION = 1\b/.test(await (await fetch('/js/extensions.js')).text())));

await setRule('equal');
const saved = await hash();
const ops = (await layer()).ops.join();
await p.evaluate(async () => { await (await import('/js/app.js')).saveProject(); });
const slug = await p.evaluate(() => window.__cg.app.slug);
await p.reload({ waitUntil: 'networkidle' }); await ready(p);
await p.waitForFunction((s) => window.__cg.app.slug === s, slug); await p.waitForTimeout(500);
t('a reopened map keeps its marks', (await layer()).ops.join() === ops, (await layer()).ops.length);
t('and draws them exactly as they were', (await hash()) === saved);
await tool('measure');
await drag(sq(2, 2), sq(8, 2));
r = await reading();
t('and prices the same route the same', r && r.effort === 10 && r.going === 'moving costs 50 ft', r && r.effort);
await p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'difficult');
  l.mark = 'hatch'; window.__cg.R.invalidate(l);
});
await tool('measure');
await drag(sq(1, 3), sq(8, 2));
await p.waitForTimeout(200);
await p.screenshot({ path: '/tmp/cg_difficult.png' });

/* ---- a hex map ------------------------------------------------------------------------------ */

await newMap(p, { name: 'Difficult Hex', kind: 'hex' });
await tool('difficult');
const hx = await p.evaluate(async () => {
  const doc = window.__cg.app.doc;
  const D = await import('/js/doc.js');
  return { layers: doc.layers.filter((l) => l.kind === 'difficult').length, read: D.difficultSquares(doc).size };
});
const g2 = await p.evaluate(() => { const g = window.__cg.app.doc.layers.find((l) => l.kind === 'grid'); return g.size; });
await click([g2 * 3, g2 * 3]);
const toasted = await p.evaluate(() => [...document.querySelectorAll('.toast')].map((x) => x.textContent).join(' | '));
t('on a hex map the tool marks nothing, and says why', hx.layers === 0 && hx.read === 0 && /square grid/.test(toasted), toasted);

/* ---- the art ------------------------------------------------------------------------------- */

const version = await p.evaluate(async () => {
  const j = await (await fetch('/api/packs')).json();
  return j.packs.find((k) => k.id === 'starter').artVersion;
});
t('the starter pack is art version 25 or later', version >= 25, version);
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
      return { id, ok: a.group === 'menagerie', label: a.label, ink: ink / (d.width * d.height),
        variants: ['', '-2', '-3'].filter((v) => A.library.byId.has('starter/' + id + v)).length };
    }),
  };
}, [TEXTURES, STAMPS]);
t('the three textures are in the library, in their groups', art.textures.every((x) => x.ok), art.textures.map((x) => x.id + ':' + x.ok).join());
t('and no edge of one shows more than the lines within it', art.textures.every((x) => x.seamX <= x.inX * 1.05 && x.seamY <= x.inY * 1.05),
  art.textures.map((x) => x.ok && [x.seamX, x.inX, x.seamY, x.inY].map((v) => v.toFixed(0)).join('/')).join(' '));
t('the eight menagerie symbols are in the library, in three variants each', art.stamps.every((x) => x.ok && x.variants === 3),
  art.stamps.map((x) => x.id + ':' + x.variants).join());
t('under the names they were given', art.stamps.map((x) => x.label).join() === LABELS.join(), art.stamps.map((x) => x.label).join());
t('and every one has ink on it', art.stamps.every((x) => x.ink > 0.1), art.stamps.map((x) => (x.ink || 0).toFixed(2)).join(' '));

t('nothing was fetched from off this machine', external.length === 0, external[0]);
t('no errors on the page', errs.length === 0, errs[0]);
report();
await b.close();
process.exit(fails ? 1 : 0);

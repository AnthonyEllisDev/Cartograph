/* Heights on a square grid: squares raised above or sunk below the ground,
 * drawn with a ledge and hachures, and the Measure tool saying how far a
 * route climbs and drops; and the wizard's-study art that came the same day
 * (art version 26).
 *
 * The checks set heights with the Height tool as a person would -- by
 * dragging across squares -- then read the picture a pixel at a time, the
 * Measure tool's reading under the straight line and the square rules, the
 * undo entries, a reopened map, a second layer over the first, and a hex
 * map, where the tool has nothing to do. Then the three textures and eight
 * symbols.
 *
 * Start the server first:  python3 app.py --no-browser --port 7871
 * Then:                    node test/heights.mjs [http://127.0.0.1:7871]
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

const TEXTURES = { 'lapis-tiles': 'floor', 'rune-flags': 'floor', blight: 'land' };
const STAMPS = ['alchemy-bench', 'athanor', 'summoning-circle', 'orrery', 'scroll-rack', 'scrying-pool', 'telescope', 'specimen-jars'];
const LABELS = ['Alchemist\'s Bench', 'Athanor', 'Summoning Circle', 'Orrery', 'Scroll Rack', 'Scrying Pool', 'Telescope', 'Specimen Jars'];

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
await newMap(p, { name: 'Heights Check', kind: 'battle' });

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
                climb: r.climb, drop: r.drop, said: r.climbText };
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
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'elevation');
  return l && { id: l.id, ops: l.ops.map((o) => o.col + ',' + o.row + ':' + o.height), at: window.__cg.app.doc.layers.indexOf(l),
                objects: window.__cg.app.doc.layers.findIndex((x) => x.kind === 'objects') };
});
const past = () => p.evaluate(() => window.__cg.history.past.map((e) => e.label));
const undo = async () => { await p.keyboard.press('Control+z'); await p.waitForTimeout(150); };
const redo = async () => { await p.keyboard.press('Control+Shift+z'); await p.waitForTimeout(150); };
/** How much ink the layer has inside a square, 0 to 1. */
const ink = (col, row) => p.evaluate(([c, r]) => {
  const doc = window.__cg.app.doc;
  const g = doc.layers.find((l) => l.kind === 'grid');
  const l = doc.layers.find((x) => x.kind === 'elevation');
  const cv = window.__cg.R.canvasFor(l);
  const x = Math.round((g.offsetX || 0) + c * g.size), y = Math.round((g.offsetY || 0) + r * g.size);
  const d = cv.getContext('2d').getImageData(x + 2, y + 2, g.size - 4, g.size - 4).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n++;
  return n / (d.length / 4);
}, [col, row]);
const hash = () => p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'elevation');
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

/** The layer's pixel at a map point: [r, g, b, a]. */
const px = (x, y) => p.evaluate(([x, y]) => {
  const l = window.__cg.app.doc.layers.find((k) => k.kind === 'elevation');
  return [...window.__cg.R.canvasFor(l).getContext('2d').getImageData(Math.round(x), Math.round(y), 1, 1).data];
}, [x, y]);
/** Ink in a strip `w` px wide, `from` px to one side of the vertical line at
 *  map x, over the lower half of row `row` (clear of the number). */
const strip = (x, row, from, w) => p.evaluate(([x, row, from, w]) => {
  const doc = window.__cg.app.doc;
  const g = doc.layers.find((l) => l.kind === 'grid');
  const l = doc.layers.find((k) => k.kind === 'elevation');
  const y = Math.round((g.offsetY || 0) + (row + 0.5) * g.size);
  const x0 = Math.round(from < 0 ? x + from - w : x + from);
  const d = window.__cg.R.canvasFor(l).getContext('2d').getImageData(x0, y, w, Math.round(g.size / 2) - 2).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n++;
  return n / (d.length / 4);
}, [x, row, from, w]);
/** What the layer writes when it is drawn again. */
const written = () => p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((k) => k.kind === 'elevation');
  const seen = [];
  const P = CanvasRenderingContext2D.prototype, ft = P.fillText;
  P.fillText = function (s, ...rest) { seen.push(String(s)); return ft.call(this, s, ...rest); };
  try { window.__cg.R.rebuildLayer(l); } finally { P.fillText = ft; }
  return seen;
});
const measure = async (...stops) => {
  await tool('measure');
  await drag(sq(...stops[0]), sq(...stops[1]));
  for (const s of stops.slice(2)) await click(sq(...s));
  return reading();
};

/* ---- the tool and its layer ------------------------------------------------------------------ */

t('the toolbar has a Height tool', await p.$('[data-tool="elevation"]') !== null);
await tool('elevation');
const offer = await p.evaluate(() => [...document.querySelectorAll('#tool-options .target button')].map((x) => x.textContent));
t('on a map with no layer for it, the tool offers to add one', offer.includes('Add a heights layer'), offer.join());
const before = (await past()).length;
await p.click('#tool-options .target button');
await p.waitForTimeout(200);
let L = await layer();
t('which goes in under the stamps', L && L.at === L.objects - 1, L && L.at + ' / ' + L.objects);
t('as one undo step', (await past()).slice(before).join() === 'Add heights layer', (await past()).slice(before).join());
const opts = await p.evaluate(() => {
  const f = [...document.querySelectorAll('#tool-options .field')].find((x) => x.textContent.includes('Height in'));
  const i = f && f.querySelector('input');
  return { modes: [...document.querySelectorAll('#tool-options select')].map((s) => [...s.options].map((o) => o.value).join()),
           label: f && f.textContent, step: i && i.step, value: i && i.value };
});
t('the tool sets a height or clears back to the ground', opts.modes.includes('set,clear'), opts.modes.join(' | '));
t('in the map\'s units, a square\'s worth at a time, two squares\' worth to start', /Height in ft/.test(opts.label) && opts.step === '5' && opts.value === '10',
  opts.label + ' / ' + opts.step + ' / ' + opts.value);

await drag(sq(3, 2), sq(6, 2));
L = await layer();
t('a drag raises the squares it crosses, one op a square, in reading order',
  L.ops.join() === '3,2:10,4,2:10,5,2:10,6,2:10', L.ops.join());
t('as one undo step', (await past()).slice(-1)[0] === 'Set height', (await past()).slice(-1)[0]);

/* ---- the picture ----------------------------------------------------------------------------- */

const mid = await px(...sq(4, 2));
t('a raised square is washed lighter', mid[3] > 20 && mid[0] > 200 && mid[1] > 190, mid.join());
t('ground away from any ledge is left alone', (await ink(4, 5)) === 0, (await ink(4, 5)).toFixed(3));
const edgeX = G.ox + 3 * G.size;
t('the edge where the ground rises is inked', (await px(edgeX, G.oy + 2.5 * G.size))[3] > 150, (await px(edgeX, G.oy + 2.5 * G.size)).join());
await p.evaluate(() => { const l = window.__cg.app.doc.layers.find((k) => k.kind === 'elevation'); l.shade = false; window.__cg.R.invalidate(l); });
const low = await strip(edgeX, 2, -3, 6), high = await strip(edgeX, 2, 3, 6);
t('with hachures down the side that falls away, and none on the top', low > 0.05 && high === 0, low.toFixed(3) + ' / ' + high.toFixed(3));
await p.evaluate(() => { const l = window.__cg.app.doc.layers.find((k) => k.kind === 'elevation'); l.shade = true; window.__cg.R.invalidate(l); });
let words = await written();
t('a patch of level ground is numbered once', words.join() === '+10', words.join());

await setOption('Height in', '-5');
await click(sq(3, 5));
// Below the number in the middle, and between two hachures.
const pit = await px(G.ox + 3.5 * G.size, G.oy + 5.82 * G.size);
L = await layer();
t('a negative height sinks a square, and is washed darker', L.ops.includes('3,5:-5') && pit[3] > 30 && pit[0] < 60, pit.join() + ' ' + L.ops.join());
words = await written();
t('and is numbered with a minus', words.join() === '+10,\u22125', words.join());

/* ---- what a route climbs -------------------------------------------------------------------- */

let r = await measure([1, 2], [8, 2]);
t('measured as a straight line, a route over the dais climbs and drops', r && r.climb === 10 && r.drop === 10 && r.said === 'climbs 10 ft, drops 10 ft',
  r && r.climb + ' / ' + r.drop + ' / ' + r.said);
t('and the distance is what it was', r && r.text === '35 ft', r && r.text);
const shown = await p.evaluate(async () => {
  const seen = [];
  const P = CanvasRenderingContext2D.prototype, ft = P.fillText;
  P.fillText = function (s, ...rest) { seen.push(String(s)); return ft.call(this, s, ...rest); };
  window.__cg.R.requestDraw();
  await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
  P.fillText = ft;
  return seen;
});
t('and the tag on the map says it', shown.some((w) => w.includes('climbs 10 ft, drops 10 ft')), shown.join(' | '));
r = await measure([4, 2], [8, 2]);
t('starting on top, it only drops', r && r.climb === 0 && r.drop === 10 && r.said === 'drops 10 ft', r && r.said);
r = await measure([1, 7], [8, 7]);
t('on the level, nothing is said', r && r.climb === 0 && r.drop === 0 && r.said === '', r && r.said);
const snaps = await p.evaluate(async () => (await import('/js/tools.js')).TOOLS.measure.snapTo);
t('on a map with heights, a straight-line route is measured from the middle of a square, where a token stands', snaps === 'centre', snaps);

await setRule('equal');
r = await measure([1, 2], [4, 2], [3, 5]);
// Up onto the dais, then off it and down into the pit: 10 up, 10 and 5 down.
t('counting squares, a route of two legs climbs onto the dais and down into the pit',
  r && r.climb === 10 && r.drop === 15 && r.said === 'climbs 10 ft, drops 15 ft', r && r.said + ' ' + r.path.join(' '));
const byHand = await p.evaluate(async () => {
  const r = (await import('/js/tools.js')).TOOLS.measure.reading();
  const D = await import('/js/doc.js');
  const h = D.elevationSquares(window.__cg.app.doc);
  let up = 0, down = 0;
  for (let k = 1; k < r.path.length; k++) {
    const d = (h.get(r.path[k].col + ',' + r.path[k].row) || 0) - (h.get(r.path[k - 1].col + ',' + r.path[k - 1].row) || 0);
    if (d > 0) up += d; else down -= d;
  }
  return up + '/' + down;
});
t('which is the sum over the squares it steps through', byHand === '10/15', byHand);
await setRule('exact');

/* ---- clear, undo, hiding, the limit --------------------------------------------------------- */

await tool('elevation');
await setOption('Mode', 'clear');
await drag(sq(5, 2), sq(6, 2));
L = await layer();
t('Back to ground level takes squares off', L.ops.join() === '3,2:10,4,2:10,3,5:-5', L.ops.join());
t('as its own undo step', (await past()).slice(-1)[0] === 'Clear heights', (await past()).slice(-1)[0]);
await undo();
L = await layer();
t('undo puts them back', L.ops.join() === '3,2:10,4,2:10,5,2:10,6,2:10,3,5:-5', L.ops.join());
t('and the picture with them', (await ink(6, 2)) > 0.5, (await ink(6, 2)).toFixed(2));
await redo();
L = await layer();
t('redo takes them off again', L.ops.length === 3 && (await ink(6, 2)) < 0.05, L.ops.join());
const n = (await past()).length;
await drag(sq(20, 12), sq(21, 12));
t('a clear over nothing pushes no undo step', (await past()).length === n, (await past()).slice(-1)[0]);
await setOption('Mode', 'set');
await setOption('Height in', '10');

await p.evaluate(() => { window.__cg.app.doc.layers.find((l) => l.kind === 'elevation').visible = false; });
r = await measure([1, 2], [8, 2]);
t('a hidden layer is not measured', r && r.climb === 0 && r.said === '', r && r.said);
await p.evaluate(() => { window.__cg.app.doc.layers.find((l) => l.kind === 'elevation').visible = true; });

const limits = await p.evaluate(async () => {
  const E = await import('/js/elevation.js');
  const D = await import('/js/doc.js');
  return [E.cleanHeight(5000, D.HEIGHT_LIMIT), E.cleanHeight(-5000, D.HEIGHT_LIMIT), E.cleanHeight('x', D.HEIGHT_LIMIT), E.cleanHeight(2.4999, D.HEIGHT_LIMIT)].join();
});
t('a height is kept inside the limit, and nonsense is the ground', limits === '1000,-1000,0,2.5', limits);

/* ---- the layer's own settings, other layers, the grid ---------------------------------------- */

const shaded = await hash();
await p.evaluate(async () => {
  const doc = window.__cg.app.doc;
  (await import('/js/app.js')).setActiveLayer(doc.layers.find((l) => l.kind === 'elevation').id);
});
await p.click('.tab[data-tab="layers"]').catch(() => {});
await p.waitForTimeout(250);
const toggles = await p.evaluate(() => [...document.querySelectorAll('label.check')].map((x) => x.textContent));
t('the Layers panel offers the shading and the numbers', toggles.includes('Shade raised and sunken squares') && toggles.includes('Write the heights'), toggles.join(' | '));
const flip = (label) => p.evaluate((lab) => {
  const box = [...document.querySelectorAll('label.check')].find((x) => x.textContent === lab).querySelector('input');
  box.click();
}, label);
await flip('Write the heights');
await p.waitForTimeout(150);
words = await written();
t('turning the numbers off leaves them off', words.length === 0 && (await hash()) !== shaded, words.join());
await flip('Write the heights');
await p.waitForTimeout(150);
t('and on again draws exactly what was there', (await hash()) === shaded);

const order = await p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((k) => k.kind === 'elevation');
  const keep = l.ops;
  const h = () => { const d = window.__cg.R.canvasFor(l).getContext('2d').getImageData(0, 0, 400, 400).data; let s = 0; for (let i = 0; i < d.length; i += 5) s = (s * 31 + d[i]) | 0; return s; };
  const a = h();
  l.ops = keep.slice().reverse(); window.__cg.R.rebuildLayer(l);
  const b = h();
  l.ops = keep; window.__cg.R.rebuildLayer(l);
  return a === b;
});
t('a file with its squares out of order draws the same', order);

const upper = await p.evaluate(async () => {
  const doc = window.__cg.app.doc;
  const D = await import('/js/doc.js');
  const top = D.makeLayer('elevation');
  top.ops = [{ col: 3, row: 2, height: 20 }];
  doc.layers.push(top);
  const both = D.elevationSquares(doc).get('3,2');
  top.visible = false;
  const lower = D.elevationSquares(doc).get('3,2');
  doc.layers.splice(doc.layers.indexOf(top), 1);
  return both + '/' + lower;
});
t('where two layers set a square, the upper one counts', upper === '20/10', upper);

const moved = await p.evaluate(() => {
  const doc = window.__cg.app.doc;
  const g = doc.layers.find((l) => l.kind === 'grid');
  const l = doc.layers.find((x) => x.kind === 'elevation');
  const cv = window.__cg.R.canvasFor(l);
  const at = (x, y) => cv.getContext('2d').getImageData(x, y, 1, 1).data[3];
  const ox = g.offsetX || 0, oy = g.offsetY || 0;
  const y = Math.round(oy + 2.7 * g.size);
  const was = at(Math.round(ox + 2 * g.size + 6), y), raised = at(Math.round(ox + 3 * g.size + 26), y);
  g.offsetX = ox + 20;
  window.__cg.R.invalidate(g);
  const now = at(Math.round(ox + 4 * g.size + 26), y), gone = at(Math.round(ox + 5 * g.size + 30), y);
  g.offsetX = ox;
  window.__cg.R.invalidate(g);
  return { was, raised, now, gone };
});
t('a grid that moves takes the heights with it', moved.was === 0 && moved.raised > 0 && moved.now > 0 && moved.gone === 0, JSON.stringify(moved));

/* ---- the API and a reopened map ------------------------------------------------------------- */

t('extensions can read the heights', await p.evaluate(async () => {
  const src = await (await fetch('/js/extensions.js')).text();
  const D = await import('/js/doc.js');
  return /map: \{[^}]*elevationSquares[^}]*HEIGHT_LIMIT/.test(src) && D.elevationSquares(window.__cg.app.doc).get('3,5') === -5;
}));
t('and the API version is still 1', await p.evaluate(async () => /API_VERSION = 1\b/.test(await (await fetch('/js/extensions.js')).text())));

const saved = await hash();
const ops = (await layer()).ops.join();
await p.evaluate(async () => { await (await import('/js/app.js')).saveProject(); });
const slug = await p.evaluate(() => window.__cg.app.slug);
await p.reload({ waitUntil: 'networkidle' }); await ready(p);
await p.waitForFunction((s) => window.__cg.app.slug === s, slug); await p.waitForTimeout(500);
t('a reopened map keeps its heights', (await layer()).ops.join() === ops, (await layer()).ops.join());
t('and draws them exactly as they were', (await hash()) === saved);
r = await measure([1, 2], [8, 2]);
t('and measures the same route the same', r && r.said === 'climbs 10 ft, drops 10 ft', r && r.said);
await tool('elevation');
await setOption('Height in', '15');
await drag(sq(9, 8), sq(12, 8));
await drag(sq(9, 9), sq(12, 9));
await setOption('Height in', '5');
await drag(sq(13, 8), sq(13, 9));
await setOption('Height in', '10');
await tool('measure');
await drag(sq(7, 8), sq(15, 9));
await p.waitForTimeout(200);
await p.screenshot({ path: '/tmp/cg_heights.png' });

/* ---- a hex map ------------------------------------------------------------------------------ */

await newMap(p, { name: 'Heights Hex', kind: 'hex' });
await tool('elevation');
const hx = await p.evaluate(async () => {
  const doc = window.__cg.app.doc;
  const D = await import('/js/doc.js');
  return { layers: doc.layers.filter((l) => l.kind === 'elevation').length, read: D.elevationSquares(doc).size };
});
const g2 = await p.evaluate(() => window.__cg.app.doc.layers.find((l) => l.kind === 'grid').size);
await click([g2 * 3, g2 * 3]);
const toasted = await p.evaluate(() => [...document.querySelectorAll('.toast')].map((x) => x.textContent).join(' | '));
t('on a hex map the tool sets nothing, and says why', hx.layers === 0 && hx.read === 0 && /square grid/.test(toasted), toasted);

/* ---- the art ------------------------------------------------------------------------------- */

const version = await p.evaluate(async () => {
  const j = await (await fetch('/api/packs')).json();
  return j.packs.find((k) => k.id === 'starter').artVersion;
});
t('the starter pack is art version 26 or later', version >= 26, version);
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
      return { id, ok: a.group === 'arcane', label: a.label, ink: ink / (d.width * d.height),
        variants: ['', '-2', '-3'].filter((v) => A.library.byId.has('starter/' + id + v)).length };
    }),
  };
}, [TEXTURES, STAMPS]);
t('the three textures are in the library, in their groups', art.textures.every((x) => x.ok), art.textures.map((x) => x.id + ':' + x.ok).join());
t('and no edge of one shows more than the lines within it', art.textures.every((x) => x.seamX <= x.inX * 1.05 && x.seamY <= x.inY * 1.05),
  art.textures.map((x) => x.ok && [x.seamX, x.inX, x.seamY, x.inY].map((v) => v.toFixed(0)).join('/')).join(' '));
t('the eight symbols for the wizard\'s study are in the library, in three variants each', art.stamps.every((x) => x.ok && x.variants === 3),
  art.stamps.map((x) => x.id + ':' + x.variants).join());
t('under the names they were given', art.stamps.map((x) => x.label).join() === LABELS.join(), art.stamps.map((x) => x.label).join());
// The summoning circle is chalk lines on the bare floor, so its share of
// solid pixels is small; everything else is a solid thing.
t('and every one has ink on it', art.stamps.every((x) => x.ink > (x.id === 'summoning-circle' ? 0.02 : 0.1)),
  art.stamps.map((x) => (x.ink || 0).toFixed(2)).join(' '));

t('nothing was fetched from off this machine', external.length === 0, external[0]);
t('no errors on the page', errs.length === 0, errs[0]);
report();
await b.close();
process.exit(fails ? 1 : 0);

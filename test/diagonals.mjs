/* Diagonals on a square grid: the Measure tool counts squares by the rule the
 * map is played by, and the fair-day art that came the same day (art version
 * 24).
 *
 * A battle map is moved over square by square, and the games disagree about
 * what a diagonal costs. The checks choose each rule in the Map panel as a
 * person would, measure with the Measure tool, and compare the reading with
 * the count worked out by hand. Then the three textures and eight symbols.
 *
 * Start the server first:  python3 app.py --no-browser --port 7871
 * Then:                    node test/diagonals.mjs [http://127.0.0.1:7871]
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

const TEXTURES = { 'trodden-grass': 'land', sawdust: 'floor', 'lavender-field': 'land' };
const STAMPS = ['carousel', 'puppet-stage', 'ring-toss', 'high-striker', 'fortune-tent', 'archery-butts', 'tilt-barrier', 'skittle-alley'];
const LABELS = ['Carousel', 'Puppet Booth', 'Ring-Toss Stall', 'High Striker', 'Fortune Teller\'s Tent', 'Archery Butts', 'Tilt Barrier', 'Skittle Alley'];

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
await newMap(p, { name: 'Diagonal Check', kind: 'battle' });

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
  return r && { text: r.text, cells: r.cells, square: r.square, diagonals: r.diagonals,
                path: r.path && r.path.map((c) => c.col + ',' + c.row), legs: r.legs.map((l) => l.text),
                days: r.days, effort: r.effort, points: r.points };
});
const mapTab = async () => { await p.click('.tab[data-tab="map"]').catch(() => {}); await p.waitForTimeout(250); };
const ruleBox = () => p.evaluate(() => {
  const f = document.querySelector('#map-props [data-map="diagonals"]');
  return f && { label: f.querySelector('label').textContent.trim(), value: f.querySelector('select').value,
                options: [...f.querySelectorAll('option')].map((o) => o.value) };
});
const setRule = async (v) => {
  await mapTab();
  await p.selectOption('#map-props [data-map="diagonals"] select', v);
  await p.waitForTimeout(150);
};
const stored = () => p.evaluate(() => window.__cg.app.doc.scale.diagonals);
const drawn = () => p.evaluate(async () => {
  const seen = [], rects = [];
  const P = CanvasRenderingContext2D.prototype;
  const ft = P.fillText, fr = P.fillRect;
  P.fillText = function (s, ...rest) { seen.push(String(s)); return ft.call(this, s, ...rest); };
  P.fillRect = function (...a) { if (this.fillStyle === 'rgba(217, 164, 65, 0.18)') rects.push(a); return fr.apply(this, a); };
  window.__cg.R.requestDraw();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  P.fillText = ft; P.fillRect = fr;
  return { words: seen, squares: rects.length };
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

/* ---- the straight line, as before ----------------------------------------------------------- */

t('a battle map has a square grid', G.type === 'square', G.type);
await mapTab();
let box = await ruleBox();
t('the Map panel offers the diagonal rules on a square grid', box && box.label === 'Diagonals'
  && box.options.join() === 'exact,equal,alternate,manhattan', box && box.options.join());
t('starting at the straight line, which is stored as nothing', box && box.value === 'exact' && (await stored()) === undefined);

await tool('measure');
await drag(sq(2, 2), sq(6, 5));
let r = await reading();
const line = r && Math.hypot(r.points[1].x - r.points[0].x, r.points[1].y - r.points[0].y) / G.size * 5;
t('a straight line measures as it always did, a length and no squares',
  r && !r.square && r.path === null && Math.abs(parseFloat(r.text) - line) < 0.1 && !r.text.includes('square'),
  r && r.text + ' vs ' + line);
t('and the Measure tool snaps to corners for it', await p.evaluate(async () => (await import('/js/tools.js')).TOOLS.measure.snapTo) === 'corner');

/* ---- every square one ----------------------------------------------------------------------- */

const past = await p.evaluate(() => window.__cg.history.past.length);
await setRule('equal');
t('choosing a rule stores it on the map\'s scale', (await stored()) === 'equal');
t('and is not an undo step, like the rest of the scale', await p.evaluate(() => window.__cg.history.past.length) === past);
t('a map that counts squares puts the Measure tool\'s stops in their middles',
  await p.evaluate(async () => (await import('/js/tools.js')).TOOLS.measure.snapTo) === 'centre');
await tool('measure');
await drag(sq(2, 2), sq(6, 5));
r = await reading();
// Four across and three down: four squares when a diagonal is one.
t('every square one: 4 across and 3 down is 4 squares', r && r.square && r.cells === 4 && r.diagonals === 3, r && r.cells);
t('read in feet and in squares', r && r.text === '20 ft  \u00b7  4 squares', r && r.text);
t('the squares charged for start on the first and end on the last',
  r && r.path.length === 5 && r.path[0] === '2,2' && r.path[4] === '6,5', r && r.path.join(' '));
t('each a step of one square from the last', r && r.path.every((c, i) => {
  if (!i) return true;
  const [a, b2] = r.path[i - 1].split(',').map(Number), [c2, d] = c.split(',').map(Number);
  return Math.max(Math.abs(a - c2), Math.abs(b2 - d)) === 1;
}), r && r.path.join(' '));
let shown = await drawn();
t('the overlay shades the squares it counted', shown.squares === 5, shown.squares);
t('and its tag says how many', shown.words.some((s) => s.includes('4 squares')), shown.words.join(' | '));

/* ---- one, then two -------------------------------------------------------------------------- */

await setRule('alternate');
await tool('measure');
await drag(sq(2, 2), sq(6, 5));
r = await reading();
// Three diagonals at 1, 2, 1 and one straight: 5.
t('one then two: 3 diagonals and 1 straight is 5 squares', r && r.cells === 5, r && r.cells);
t('read as 25 ft', r && r.text === '25 ft  \u00b7  5 squares', r && r.text);
await drag(sq(0, 0), sq(1, 1));
await click(sq(2, 2));
r = await reading();
t('the one-two count runs on across a stop: a diagonal then a diagonal is 3', r && r.cells === 3 && r.diagonals === 2,
  r && r.cells + ' ' + r.legs.join(' / '));
t('and each stop shows its running total', r && r.legs.join(' / ') === '5 ft  \u00b7  1 square / 15 ft  \u00b7  3 squares', r && r.legs.join(' / '));
const fresh = await p.evaluate(async ([a, c]) => {
  const D = await import('/js/doc.js');
  return D.measureBetween(window.__cg.app.doc, { x: a[0], y: a[1] }, { x: c[0], y: c[1] }).cells;
}, [sq(1, 1), sq(2, 2)]);
t('where measured on its own the same diagonal is 1', fresh === 1, fresh);

/* ---- along the sides only ------------------------------------------------------------------- */

await setRule('manhattan');
await tool('measure');
await drag(sq(2, 2), sq(6, 5));
r = await reading();
t('along the sides only: 4 across and 3 down is 7 squares', r && r.cells === 7, r && r.cells);
t('and the squares it shows turn the corner at every diagonal', r && r.path.length === 8 && r.path.every((c, i) => {
  if (!i) return true;
  const [a, b2] = r.path[i - 1].split(',').map(Number), [c2, d] = c.split(',').map(Number);
  return Math.abs(a - c2) + Math.abs(b2 - d) === 1;
}), r && r.path.join(' '));

/* ---- days, the unit, corners and nonsense --------------------------------------------------- */

await p.evaluate(() => { window.__cg.app.doc.scale.dayTravel = 35; });
r = await reading();
t('a day\'s travel counts the squares', r && Math.abs(r.days - 1) < 1e-9, r && r.days);
await p.evaluate(() => { delete window.__cg.app.doc.scale.dayTravel; window.__cg.app.doc.scale.unit = 'hex'; });
r = await reading();
t('a map in hexes as its unit reads the squares alone', r && r.text === '7 squares', r && r.text);
await p.evaluate(() => { window.__cg.app.doc.scale.unit = 'ft'; });

const corners = await p.evaluate(async ([s, ox, oy]) => {
  const D = await import('/js/doc.js');
  const g = window.__cg.app.doc.layers.find((l) => l.kind === 'grid');
  return [D.squareSteps(g, { x: ox + 2 * s, y: oy + 2 * s }, { x: ox + 6 * s, y: oy + 5 * s }, 'equal').cells,
          D.squareSteps(g, { x: ox + 2 * s, y: oy + 2 * s }, { x: ox + 2 * s + 1, y: oy + 2 * s - 1 }, 'equal').cells];
}, [G.size, G.ox, G.oy]);
t('measured corner to corner the count is the corners\' difference', corners[0] === 4, corners[0]);
t('a hair either side of a corner is a square apart, not nothing', corners[1] === 1, corners[1]);

const rules = await p.evaluate(async () => {
  const D = await import('/js/doc.js');
  const doc = JSON.parse(JSON.stringify(window.__cg.app.doc));
  const say = (v) => { doc.scale.diagonals = v; return D.diagonalRule(doc); };
  const out = [say('equal'), say('sideways'), say(3), say(null)];
  doc.layers.find((l) => l.kind === 'grid').type = 'hex';
  out.push(say('equal'));
  return out;
});
t('nonsense in a hand-edited file measures as the straight line', rules.slice(1, 4).every((x) => x === 'exact'), rules.join());
t('and a hex map ignores the rule: it counts hexes', rules[4] === 'exact', rules[4]);

/* ---- back to the line, the API, and a reopened map ------------------------------------------ */

await setRule('exact');
t('choosing the straight line again takes the rule off the scale', (await stored()) === undefined);
await setRule('alternate');
t('the extension API can read the rule and count squares', await p.evaluate(async () => {
  const src = await (await fetch('/js/extensions.js')).text();
  const D = await import('/js/doc.js');
  return /map: \{[^}]*diagonalRule[^}]*squareSteps[^}]*DIAGONAL_RULES/.test(src) && D.diagonalRule(window.__cg.app.doc) === 'alternate';
}));
t('the API version is still 1', await p.evaluate(async () => {
  const src = await (await fetch('/js/extensions.js')).text();
  return /API_VERSION = 1\b/.test(src);
}));

await p.evaluate(async () => { await (await import('/js/app.js')).saveProject(); });
const slug = await p.evaluate(() => window.__cg.app.slug);
await p.reload({ waitUntil: 'networkidle' }); await ready(p);
await p.waitForFunction((s) => window.__cg.app.slug === s, slug); await p.waitForTimeout(400);
t('the rule comes back with the map', (await stored()) === 'alternate');
await mapTab();
box = await ruleBox();
t('and the panel shows it again', box && box.value === 'alternate', box && box.value);
await tool('measure');
await drag(sq(2, 2), sq(6, 5));
r = await reading();
t('a reopened map measures the same', r && r.cells === 5, r && r.cells);
await p.waitForTimeout(150);
await p.screenshot({ path: '/tmp/cg_diagonals.png' });

/* ---- a hex map ---------------------------------------------------------------------------- */

await newMap(p, { name: 'Diagonal Hex', kind: 'hex' });
await mapTab();
t('a hex map offers no diagonal rule', (await ruleBox()) === null);

/* ---- the art ------------------------------------------------------------------------------- */

const version = await p.evaluate(async () => {
  const j = await (await fetch('/api/packs')).json();
  return j.packs.find((k) => k.id === 'starter').artVersion;
});
t('the starter pack is at art version 24 or later', version >= 24, version);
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
      return { id, ok: a.group === 'fair', label: a.label, ink: ink / (d.width * d.height),
        variants: ['', '-2', '-3'].filter((v) => A.library.byId.has('starter/' + id + v)).length };
    }),
  };
}, [TEXTURES, STAMPS]);
t('the three textures are in the library, in their groups', art.textures.every((x) => x.ok), art.textures.map((x) => x.id + ':' + x.ok).join());
t('and no edge of one shows more than the lines within it', art.textures.every((x) => x.seamX <= x.inX * 1.05 && x.seamY <= x.inY * 1.05),
  art.textures.map((x) => x.ok && [x.seamX, x.inX, x.seamY, x.inY].map((v) => v.toFixed(0)).join('/')).join(' '));
t('the eight fair symbols are in the library, in three variants each', art.stamps.every((x) => x.ok && x.variants === 3),
  art.stamps.map((x) => x.id + ':' + x.variants).join());
t('under the names they were given', art.stamps.map((x) => x.label).join() === LABELS.join(), art.stamps.map((x) => x.label).join());
t('and every one has ink on it', art.stamps.every((x) => x.ink > 0.12), art.stamps.map((x) => (x.ink || 0).toFixed(2)).join(' '));

t('nothing was fetched from off this machine', external.length === 0, external[0]);
t('no errors on the page', errs.length === 0, errs[0]);
report();
await b.close();
process.exit(fails ? 1 : 0);

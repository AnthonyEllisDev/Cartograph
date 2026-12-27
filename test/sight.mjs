/* Line of sight over the heights: the Measure tool's second mode, which says
 * whether a creature standing on one square can see one standing on another
 * past the raised ground, the pits and the walls between them; and the
 * galley-and-hold art that came the same day (art version 28).
 *
 * The checks set a scene with a heights layer and a walls layer, measure with
 * the tool as a person would -- a drag, then two clicks -- and read the tool's
 * answer, the squares it marks and the picture it draws; then the edge cases
 * a sampled walk would get wrong (a line through the corner between two
 * ledges, a line level with the top of one), a pit seen from near and far, a
 * hidden layer, the eye height, the route mode untouched, and nothing put
 * into the map or its history. Then the three textures and eight symbols.
 *
 * Start the server first:  python3 app.py --no-browser --port 7871
 * Then:                    node test/sight.mjs [http://127.0.0.1:7871]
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

const TEXTURES = { 'stone-ballast': 'floor', dunnage: 'floor', 'cable-tier': 'floor' };
const STAMPS = ['galley-stove', 'ships-coppers', 'cask-tier', 'water-butts', 'bread-bins', 'hen-coops', 'hold-stanchion', 'ballast-pigs'];
const LABELS = ['Galley Stove', 'Ship\'s Coppers', 'Cask Tier', 'Water Butts', 'Bread Room Bins', 'Hen Coops', 'Hold Stanchion', 'Pig Iron Ballast'];

const shot = process.env.CG_SHOT || '';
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
await newMap(p, { name: 'Sight Check', kind: 'battle' });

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
const setOption = async (key, value) => {
  await p.evaluate(([k, v]) => {
    const f = [...document.querySelectorAll('#tool-options .field')].find((x) => {
      const s = x.querySelector('select, input');
      return s && x.textContent.includes(k);
    });
    const s = f.querySelector('select, input');
    s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true }));
  }, [key, value]);
  await p.waitForTimeout(150);
};
const fields = () => p.evaluate(() => [...document.querySelectorAll('#tool-options .field')].map((f) => f.textContent.trim()));
/** What the tool says now, or null. */
const sight = () => p.evaluate(async () => {
  const T = (await import('/js/tools.js')).TOOLS.measure;
  const s = T.sightReading();
  return s && { clear: s.clear, by: s.by, t: s.t, text: s.text, square: s.square && s.square.col + ',' + s.square.row,
                squares: s.squares.map((c) => c.col + ',' + c.row + ':' + c.height), eye: s.eye, fromEye: s.fromEye, toEye: s.toEye,
                points: T.state.points.length };
});
const sightOf = (a, c, opts = {}) => p.evaluate(async ([a, c, opts]) => {
  const D = await import('/js/doc.js');
  const s = D.sightBetween(window.__cg.app.doc, { x: a[0], y: a[1] }, { x: c[0], y: c[1] },
    { eye: opts.eye, walls: opts.walls ? window.__cg.R.wallSegments(window.__cg.app.doc) : [] });
  return { clear: s.clear, by: s.by, t: s.t, text: s.text, square: s.square && s.square.col + ',' + s.square.row, squares: s.squares.length };
}, [a, c, opts]);
const past = () => p.evaluate(() => window.__cg.history.past.length);

const G = await p.evaluate(() => {
  const g = window.__cg.app.doc.layers.find((l) => l.kind === 'grid');
  return { size: g.size, ox: g.offsetX || 0, oy: g.offsetY || 0, type: g.type };
});
/** The middle of a square, in map pixels. */
const sq = (col, row) => [G.ox + (col + 0.5) * G.size, G.oy + (row + 0.5) * G.size];
/** A corner of the grid, in map pixels. */
const corner = (col, row) => [G.ox + col * G.size, G.oy + row * G.size];

await p.evaluate(() => {
  const d = window.__cg.app.doc; d.snap = 'grid';
  d.scale.unit = 'ft'; d.scale.perCell = 5; delete d.scale.diagonals;
});

/** The walls emptied (or set to `walls`), and the heights layer (made if
 *  need be) holding `squares`: [[col, row, height]]. */
const scene = (squares, walls = [], extra = {}) => p.evaluate(async ([squares, walls, extra]) => {
  const doc = window.__cg.app.doc, R = window.__cg.R;
  const wl = doc.layers.find((l) => l.kind === 'walls');
  let hl = doc.layers.find((l) => l.kind === 'elevation');
  if (!hl) {
    hl = (await import('/js/doc.js')).makeLayer('elevation');
    doc.layers.splice(doc.layers.findIndex((l) => l.kind === 'objects'), 0, hl);
  }
  wl.ops = walls;
  wl.visible = true;
  hl.ops = squares.map(([col, row, height]) => ({ col, row, height }));
  hl.visible = true;
  Object.assign(hl, extra);
  R.rebuildLayer(wl); R.invalidate(hl); R.compositeAll(); R.requestDraw();
}, [squares, walls, extra]);

/* ---- the panel ----------------------------------------------------------------------------- */

await scene([]);
await tool('measure');
let f = await fields();
t('the Measure tool offers a choice of what it measures', f.some((x) => x.includes('Distance along a route')), f.join(' | '));
t('and asks for no eye height while it measures a route', !f.some((x) => x.includes('Eyes')), f.join(' | '));
await setOption('Measure', 'sight');
f = await fields();
t('Line of sight asks how high the eyes are, in the map\'s units', f.some((x) => x.includes('Eyes this high above the ground (ft)')), f.join(' | '));
const eyeBox = await p.evaluate(() => {
  const fld = [...document.querySelectorAll('#tool-options .field')].find((x) => x.textContent.includes('Eyes'));
  return fld && fld.querySelector('input').value;
});
t('one cell\'s worth by default: 5 ft on a five-foot grid', eyeBox === '5', eyeBox);
const snapTo = await p.evaluate(async () => (await import('/js/tools.js')).TOOLS.measure.snapTo);
t('a sight line runs between square middles, where creatures stand, with no heights on the map', snapTo === 'centre', snapTo);

/* ---- open ground and walls ----------------------------------------------------------------- */

const history0 = await past();
await drag(sq(2, 8), sq(12, 8));
let s = await sight();
t('across open ground the far square is in sight', s && s.clear && s.text === 'In sight', s && s.text);
t('a drag gives a line with two ends', s && s.points === 2, s && s.points);

await scene([], [{ id: 'w', kind: 'wall', points: [{ x: corner(7, 6)[0], y: corner(7, 6)[1] }, { x: corner(7, 11)[0], y: corner(7, 11)[1] }] }]);
s = await sight();
t('a wall across the line puts the far square out of sight', s && !s.clear && s.by === 'wall', s && s.text);
const tWall = (corner(7, 0)[0] - sq(2, 8)[0]) / (sq(12, 8)[0] - sq(2, 8)[0]);
t('stopped where the line meets the wall', s && Math.abs(s.t - tWall) < 1e-6, s && s.t.toFixed(4) + ' vs ' + tWall.toFixed(4));
t('and said so', s && s.text === 'Out of sight: a wall in the way', s && s.text);

await scene([], [{ id: 'w', kind: 'window', points: [{ x: corner(7, 6)[0], y: corner(7, 6)[1] }, { x: corner(7, 11)[0], y: corner(7, 11)[1] }] }]);
s = await sight();
t('a window lets the eye through, as it lets the light', s && s.clear, s && s.text);

await scene([], [{ id: 'w', kind: 'wall', points: [{ x: corner(7, 6)[0], y: corner(7, 6)[1] }, { x: corner(7, 11)[0], y: corner(7, 11)[1] }] }]);
await p.evaluate(() => { const l = window.__cg.app.doc.layers.find((k) => k.kind === 'walls'); l.visible = false; window.__cg.R.requestDraw(); });
s = await sight();
t('a hidden walls layer stops nothing', s && s.clear, s && s.text);

/* ---- heights ------------------------------------------------------------------------------- */

// A 10 ft pillar in the middle of the line, both ends on the floor, eyes at 5.
await scene([[7, 8, 10]]);
s = await sight();
t('a 10 ft pillar between two creatures on the floor hides one from the other', s && !s.clear && s.by === 'height', s && s.text);
t('and the tool names the square and its height', s && s.square === '7,8' && s.text === 'Out of sight: ground at 10 ft in the way', s && s.square + ' ' + s.text);
t('stopped at the pillar\'s near face', s && Math.abs(s.t - 0.45) < 1e-6, s && s.t);
t('the squares in the way are listed for the picture', s && s.squares.join() === '7,8:10', s && s.squares.join());

await scene([[7, 8, 10], [2, 8, 15], [12, 8, 15]]);
s = await sight();
t('two creatures on 15 ft ledges see each other over it', s && s.clear, s && s.text);
t('the eyes stand on each end\'s own ground', s && s.fromEye === 20 && s.toEye === 20, s && s.fromEye + '/' + s.toEye);

await scene([[7, 8, 10], [2, 8, 15]]);
s = await sight();
// From 20 ft down to 5 ft over ten squares: at the pillar's near face the line
// is at 12.5, at its far face 11, both above 10.
t('one on a ledge sees down past the pillar to one on the floor', s && s.clear, s && s.text);

await scene([[7, 8, 5]]);
s = await sight();
t('a 5 ft rise level with the eyes only grazes the line', s && s.clear, s && s.text);

await scene([[7, 8, 6]]);
s = await sight();
t('a 6 ft one stops it', s && !s.clear, s && s.text);

await setOption('Eyes', '10');
await scene([[7, 8, 10]]);
s = await sight();
t('with eyes 10 ft up the 10 ft pillar no longer hides anyone', s && s.clear && s.eye === 10, s && s.eye + ' ' + s.text);
await setOption('Eyes', '5');

// A creature stands on its own ground: a high square at either end is not in
// the way of its own eyes.
// Looking down off a 30 ft column at the square beside it, the line leaves
// the column below its top; the column is the watcher's own ground.
await scene([[2, 8, 30]]);
await drag(sq(2, 8), sq(3, 8));
s = await sight();
t('neither end\'s own square stands in the way', s && s.clear, s && s.text);
await drag(sq(2, 8), sq(12, 8));

/* ---- pits ---------------------------------------------------------------------------------- */

await scene([[12, 8, -5]]);
s = await sight();
t('a creature in a 5 ft pit is seen from across the room', s && s.clear, s && s.text);
await scene([[12, 8, -30]]);
s = await sight();
// Eyes 5 ft up looking down to 25 ft below the floor ten squares off: the
// line meets the floor at 4 1/6 squares out, in square 4, and every square
// of open floor from there to the rim stands above it.
t('one at the bottom of a 30 ft pit is hidden by the floor round it, which is open ground', s && !s.clear && s.square === '4,8' && s.squares.length === 8, s && s.square + ' ' + s.squares.join());
t('and the ground is named at its own height, 0', s && s.text === 'Out of sight: ground at 0 ft in the way', s && s.text);
await drag(sq(11, 8), sq(12, 8));
s = await sight();
t('but seen from the pit\'s edge', s && s.clear, s && s.text);

/* ---- grazing a corner ---------------------------------------------------------------------- */

// The diagonal from (2,2) to (4,4) passes exactly through the corner where
// (3,2) and (2,3) meet (3,3): those two ledges only touch it.
await scene([[3, 2, 20], [2, 3, 20]]);
await drag(sq(2, 2), sq(4, 4));
s = await sight();
t('a diagonal through the corner between two ledges is not stopped by them', s && s.clear, s && s.text + ' ' + s.squares.join());
await scene([[3, 2, 20], [2, 3, 20], [3, 3, 20]]);
s = await sight();
t('one on the square it crosses is', s && !s.clear && s.square === '3,3', s && s.square);

/* ---- along a grid line, and the odd input ------------------------------------------------- */

// A line run exactly along the line between rows 0 and 1 is in neither row:
// a ledge on one side stops it no more than a ledge on the other.
await scene([[3, 1, 20]]);
const below = await sightOf(corner(1, 1), corner(6, 1));
await scene([[3, 0, 20]]);
const above = await sightOf(corner(1, 1), corner(6, 1));
t('a line along a grid line is stopped by neither side\'s ledge', below.clear && above.clear, below.clear + '/' + above.clear);
const inf = await sightOf(sq(1, 1), [Infinity, sq(1, 1)[1]]);
t('an end at infinity is an answer, not a hang', inf.clear === true, inf.text);

/* ---- hidden layers, hex ------------------------------------------------------------------- */

await scene([[7, 8, 10]], [], { visible: false });
const hid = await sightOf(sq(2, 8), sq(12, 8));
t('a hidden heights layer stops nothing', hid.clear, hid.text);
await scene([[7, 8, 10]]);

/* ---- two clicks ---------------------------------------------------------------------------- */

await p.keyboard.press('Escape');
await click(sq(2, 8));
await click(sq(12, 8));
s = await sight();
t('two clicks make a sight line too', s && s.points === 2 && !s.clear && s.square === '7,8', s && s.points + ' ' + s.text);
await click(sq(5, 2));
s = await sight();
t('a third click starts a new one rather than adding a stop', s === null, s && s.points);
await click(sq(5, 14));
s = await sight();
t('and the next one finishes it', s && s.points === 2 && s.clear, s && s.points + ' ' + s.text);

await p.keyboard.press('Backspace');
s = await sight();
t('Backspace takes the whole sight line away, not one end of it', s === null, s && s.points);
const left = await p.evaluate(async () => (await import('/js/tools.js')).TOOLS.measure.state.points.length);
t('leaving nothing behind', left === 0, left);

/* ---- the picture --------------------------------------------------------------------------- */

await p.keyboard.press('Escape');
await drag(sq(2, 8), sq(12, 8));
await p.waitForTimeout(250);
const pic = await p.evaluate(async ([pillar, near, far]) => {
  const c = document.getElementById('canvas');
  const ctx = c.getContext('2d');
  const scale = c.width / c.getBoundingClientRect().width;
  const at = (mx, my) => {
    const q = window.__cg.mapToScreen(mx, my);
    return [...ctx.getImageData(Math.round(q.x * scale), Math.round(q.y * scale), 1, 1).data];
  };
  // A pixel of the shaded square below the line, clear of the reading, and one on each part of it.
  // The far part is dashed, so the reddest pixel along a stretch of it.
  let red = [0, 0, 0, 0];
  for (let k = 0; k < 24; k++) {
    const px = at(far[0] + k * 2, far[1]);
    if (px[0] - px[1] > red[0] - red[1]) red = px;
  }
  return { square: at(pillar[0], pillar[1] + 20), near: at(near[0], near[1]), far: red };
}, [sq(7, 8), sq(4, 8), sq(10, 8)]);
t('the square in the way is shaded red', pic.square[0] > pic.square[1] + 20, pic.square.join());
t('the line is green as far as it sees', pic.near[1] > pic.near[0] && pic.near[1] > 150, pic.near.join());
t('and red beyond', pic.far[0] > pic.far[1] + 40, pic.far.join());
if (shot) await p.screenshot({ path: shot });

/* ---- the route mode, and nothing in the map ------------------------------------------------ */

t('measuring a sight line adds nothing to the history', (await past()) === history0, (await past()) + ' vs ' + history0);
const dirty = await p.evaluate(() => window.__cg.app.doc.layers.find((l) => l.kind === 'elevation').ops.length);
t('nor to the map', dirty === 1, dirty);
await setOption('Measure', 'route');
f = await fields();
t('back to a route, the eye height goes', !f.some((x) => x.includes('Eyes')), f.join(' | '));
await drag(sq(2, 8), sq(12, 8));
const route = await p.evaluate(async () => {
  const T = (await import('/js/tools.js')).TOOLS.measure;
  const r = T.reading();
  return { text: r && r.text, sight: T.sightReading(), climb: r && r.climbText };
});
t('and the tool measures a route as it did', route.text === '50 ft' && route.sight === null, route.text);
t('climb and all', route.climb === 'climbs 10 ft, drops 10 ft', route.climb);
await p.keyboard.press('Escape');

const mode = await p.evaluate(async () => (await import('/js/app.js')).toolSetting('measure', 'mode', 'x'));
t('the mode is a tool setting, kept like any other', mode === 'route', mode);

/* ---- the extension API --------------------------------------------------------------------- */

const api = await p.evaluate(async () => (await (await fetch('/js/extensions.js')).text()).match(/map: \{[^}]*\}/)[0]);
t('extensions get it as api.map.sightBetween', /\bsightBetween\b/.test(api), api.slice(0, 80));
const api1 = await p.evaluate(async () => (await import('/js/extensions.js')).API_VERSION);
t('API_VERSION stays 1', api1 === 1, api1);

/* ---- art version 28 ------------------------------------------------------------------------ */

const art = await p.evaluate(async ([textures, stamps]) => {
  const A = await import('/js/assets.js');
  await A.warm([...Object.keys(textures), ...stamps.flatMap((s) => [s, s + '-2', s + '-3'])].map((id) => 'starter/' + id));
  const pixels = (img) => {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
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
      return { id, ok: a.group === 'hold', label: a.label, ink: ink / (d.width * d.height),
        variants: ['', '-2', '-3'].filter((v) => A.library.byId.has('starter/' + id + v)).length };
    }),
  };
}, [TEXTURES, STAMPS]);
t('the three textures are in the library, in their groups', art.textures.every((x) => x.ok), art.textures.map((x) => x.id + ':' + x.ok).join());
t('and no edge of one shows more than the lines within it', art.textures.every((x) => x.seamX <= x.inX * 1.05 && x.seamY <= x.inY * 1.05),
  art.textures.map((x) => x.ok && [x.seamX, x.inX, x.seamY, x.inY].map((v) => v.toFixed(0)).join('/')).join(' '));
t('the eight symbols for a ship\'s galley and hold are in the library, in three variants each', art.stamps.every((x) => x.ok && x.variants === 3),
  art.stamps.map((x) => x.id + ':' + x.variants).join());
t('under the names they were given', art.stamps.map((x) => x.label).join() === LABELS.join(), art.stamps.map((x) => x.label).join());
t('and every one has ink on it', art.stamps.every((x) => x.ink > 0.1), art.stamps.map((x) => (x.ink || 0).toFixed(2)).join(' '));

t('no request leaves the machine', external.length === 0, external.slice(0, 3).join(' | '));
t('no console errors', errs.length === 0, errs.slice(0, 3).join(' | '));
report();
await b.close();
process.exit(fails ? 1 : 0);

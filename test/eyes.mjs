/* A line of sight between two creatures of different heights: the Measure
 * tool's far end standing at a height of its own, so a halfling can be asked
 * whether it sees the giant behind the pillar; and the bedchamber art that
 * came the same day (art version 31).
 *
 * The checks make their own battle map, set a scene with a heights layer,
 * measure with the tool as a person would, and read the tool's answer; then
 * the panel, the answer the same from either end, the per-end tags, the answer redrawn when a
 * box changes, the function on its own with the values a saved file can
 * hold, and that a map measured with one height for both ends answers as it
 * always did. The tool's settings are put back at the end, because they are
 * kept on disk and the next suite reads them. Then the three textures and
 * eight symbols.
 *
 * Start the server first:  python3 app.py --no-browser --port 7871
 * Then:                    node test/eyes.mjs [http://127.0.0.1:7871]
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

const TEXTURES = { kilim: 'floor', 'delft-tiles': 'floor', marquetry: 'floor' };
const STAMPS = ['four-poster', 'clothes-press', 'washstand', 'dressing-table', 'cradle', 'folding-screen', 'night-table', 'prie-dieu'];
const LABELS = ['Four-Poster Bed', 'Clothes Press', 'Washstand', 'Dressing Table', 'Cradle', 'Folding Screen', 'Bedside Table', 'Prie-Dieu'];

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
await newMap(p, { name: 'Eye Heights Check', kind: 'battle' });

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
/** Set a field found by its label, as typing in it or ticking it would. */
const setOption = async (label, value) => {
  await p.evaluate(([k, v]) => {
    const f = [...document.querySelectorAll('#tool-options .field, #tool-options label.check')].find((x) => {
      const s = x.querySelector('select, input');
      return s && x.textContent.includes(k);
    });
    const s = f.querySelector('select, input');
    if (s.type === 'checkbox') s.checked = !!v; else s.value = v;
    s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true }));
  }, [label, value]);
  await p.waitForTimeout(150);
};
const fields = () => p.evaluate(() => [...document.querySelectorAll('#tool-options .field, #tool-options label.check')].map((f) => f.textContent.trim()));
const boxValue = (label) => p.evaluate((k) => {
  const f = [...document.querySelectorAll('#tool-options .field, #tool-options label.check')].find((x) => x.textContent.includes(k));
  const i = f && f.querySelector('input');
  return i ? (i.type === 'checkbox' ? i.checked : i.value) : null;
}, label);
const actions = () => p.evaluate(() => [...document.querySelectorAll('#tool-options [data-action]')].map((x) => x.dataset.action));
const sight = () => p.evaluate(async () => {
  const T = (await import('/js/tools.js')).TOOLS.measure;
  const s = T.sightReading();
  return s && { clear: s.clear, by: s.by, t: s.t, text: s.text, square: s.square && s.square.col + ',' + s.square.row,
                eye: s.eye, eyeTo: s.eyeTo, fromEye: s.fromEye, toEye: s.toEye,
                first: T.state.points[0] && T.state.points[0].x, points: T.state.points.length };
});
const sightOf = (a, c, opts = {}) => p.evaluate(async ([a, c, opts]) => {
  const D = await import('/js/doc.js');
  const s = D.sightBetween(window.__cg.app.doc, { x: a[0], y: a[1] }, { x: c[0], y: c[1] }, opts);
  return { clear: s.clear, t: s.t, text: s.text, eye: s.eye, eyeTo: s.eyeTo, fromEye: s.fromEye, toEye: s.toEye,
           squares: s.squares.length, by: s.by };
}, [a, c, opts]);
const past = () => p.evaluate(() => window.__cg.history.past.length);

const G = await p.evaluate(() => {
  const g = window.__cg.app.doc.layers.find((l) => l.kind === 'grid');
  return { size: g.size, ox: g.offsetX || 0, oy: g.offsetY || 0 };
});
const sq = (col, row) => [G.ox + (col + 0.5) * G.size, G.oy + (row + 0.5) * G.size];

await p.evaluate(() => {
  const d = window.__cg.app.doc; d.snap = 'grid';
  d.scale.unit = 'ft'; d.scale.perCell = 5; delete d.scale.diagonals;
});

/** The heights layer (made if need be) holding `squares`: [[col, row, height]]. */
const scene = (squares) => p.evaluate(async (squares) => {
  const doc = window.__cg.app.doc, R = window.__cg.R;
  const wl = doc.layers.find((l) => l.kind === 'walls');
  let hl = doc.layers.find((l) => l.kind === 'elevation');
  if (!hl) {
    hl = (await import('/js/doc.js')).makeLayer('elevation');
    doc.layers.splice(doc.layers.findIndex((l) => l.kind === 'objects'), 0, hl);
  }
  wl.ops = [];
  hl.ops = squares.map(([col, row, height]) => ({ col, row, height }));
  hl.visible = true;
  R.rebuildLayer(wl); R.invalidate(hl); R.compositeAll(); R.requestDraw();
}, squares);

/** The canvas pixel at a map point, offset (dx, dy) screen px. */
const pixel = (pt, dx = 0, dy = 0) => p.evaluate(([mx, my, dx, dy]) => {
  const c = document.getElementById('canvas');
  const scale = c.width / c.getBoundingClientRect().width;
  const q = window.__cg.mapToScreen(mx, my);
  return [...c.getContext('2d').getImageData(Math.round((q.x + dx) * scale), Math.round((q.y + dy) * scale), 1, 1).data];
}, [pt[0], pt[1], dx, dy]);
/** The reddest pixel along a stretch of the line from `pt`, rightward. */
const reddest = (pt) => p.evaluate(([mx, my]) => {
  const c = document.getElementById('canvas');
  const scale = c.width / c.getBoundingClientRect().width;
  const q = window.__cg.mapToScreen(mx, my);
  const ctx = c.getContext('2d');
  let best = -999;
  for (let k = 0; k < 30; k++) {
    const d = ctx.getImageData(Math.round((q.x + k) * scale), Math.round(q.y * scale), 1, 1).data;
    best = Math.max(best, d[0] - d[1]);
  }
  return best;
}, pt);

/* ---- the panel ----------------------------------------------------------------------------- */

await scene([]);
await tool('measure');
await setOption('Measure', 'sight');
let f = await fields();
t('line of sight still asks how high the eyes are', f.some((x) => x.includes('Eyes this high above the ground (ft)')), f.join(' | '));
t('and offers the same height at the far end, ticked', f.some((x) => x.includes('The same at the far end')) && (await boxValue('The same at the far end')) === true, f.join(' | '));
t('with no second height box while it is ticked', !f.some((x) => x.includes('Far end')), f.join(' | '));
t('and nothing to swap', !(await actions()).includes('swap-ends'), (await actions()).join());

await setOption('The same at the far end', false);
f = await fields();
t('unticked, the near end\'s box says it is the near end\'s', f.some((x) => x.includes('Near end: eyes this high (ft)')), f.join(' | '));
t('and a box for the far end appears, in the map\'s units', f.some((x) => x.includes('Far end: this high (ft)')), f.join(' | '));
t('starting at the near end\'s height, so unticking changes nothing', (await boxValue('Far end')) === '5', await boxValue('Far end'));
t('and offers nothing to swap, since the line is the same from either end', !(await actions()).includes('swap-ends'), (await actions()).join());

/* ---- a halfling and a giant ---------------------------------------------------------------- */

const history0 = await past();
// A 10 ft pillar four squares from a halfling, six from the giant.
await scene([[4, 8, 10]]);
await drag(sq(2, 8), sq(12, 8));
let s = await sight();
t('both ends 5 ft: the pillar hides one from the other', s && !s.clear && s.by === 'height', s && s.text);
t('the reading says each end\'s height', s && s.eye === 5 && s.eyeTo === 5, s && s.eye + '/' + s.eyeTo);

await setOption('Far end', '20');
s = await sight();
// From 5 ft to 20 ft over ten squares: the pillar spans 0.15..0.25 of the
// line, where it is at 7.25 to 8.75 -- under 10.
t('a 20 ft giant six squares behind it is still hidden from the halfling close to it', s && !s.clear && s.toEye === 20 && s.fromEye === 5, s && s.text + ' ' + s.fromEye + '/' + s.toEye);
t('stopped at the pillar\'s near face', s && Math.abs(s.t - 0.15) < 1e-6, s && s.t);

// The same two creatures with the line drawn from the giant's end: the line
// is the same line, so the answer must be too.
const backward = await sightOf(sq(12, 8), sq(2, 8), { eye: 20, eyeTo: 5 });
t('measured from the giant\'s end, the answer is the same: neither sees the other', backward && !backward.clear && Math.abs(backward.t - 0.75) < 1e-6,
  backward && backward.text + ' ' + backward.t);
t('measuring is not an undo step', (await past()) === history0, (await past()) + ' vs ' + history0);

// The same giant with the pillar half way, both creatures on the floor.
await scene([[7, 8, 10]]);
s = await sight();
// The pillar spans 0.45..0.55, where the line is at 11.75 to 13.25.
t('a 20 ft giant behind a 10 ft pillar half way is seen over it', s && s.clear, s && s.text);
await setOption('Far end', '15');
s = await sight();
// Now 9.5 to 10.5: its low edge is under the pillar's top.
t('a 15 ft one is not quite', s && !s.clear && Math.abs(s.t - 0.45) < 1e-6, s && s.text + ' ' + (s && s.t));

/* ---- the picture follows the boxes --------------------------------------------------------- */

await p.waitForTimeout(250);
const blocked = await reddest(sq(9, 8));
await setOption('Far end', '20');
// No pointer moves between the two reads: only the box changed.
await p.waitForTimeout(250);
const seen = await reddest(sq(9, 8));
t('the line is red beyond the pillar before the box changes', blocked > 40, blocked);
t('and redrawn green the moment it does, without the pointer moving', seen < 0, seen);

// Read inside each tag's box, under its lettering.
const tagFar = await pixel(sq(12, 8), 16, 6.5);
const dark = (px) => px[0] < 60 && px[1] < 60 && px[2] < 60;
t('with two heights, each end carries a tag with its own', dark(tagFar), tagFar.join());
const tagNear = await pixel(sq(2, 8), -16, 6.5);
t('the near end too', dark(tagNear), tagNear.join());
if (shot) await p.screenshot({ path: shot });

/* ---- ticked again: one height for both --------------------------------------------------- */

await setOption('The same at the far end', true);
s = await sight();
t('ticked again, the far box is ignored, though it is remembered', s && s.eyeTo === 5 && !s.clear, s && s.eyeTo + ' ' + s.text);
const remembered = await p.evaluate(async () => (await import('/js/app.js')).toolSetting('measure', 'eyeTo', null));
t('the far height is kept for the next time it is unticked', Number(remembered) === 20, remembered);
await p.waitForTimeout(250);
const noTag = await pixel(sq(12, 8), 16, 6.5);
t('and with one height there are no tags', !dark(noTag), noTag.join());
t('the near end\'s box is back to saying it is both', (await fields()).some((x) => x.includes('Eyes this high above the ground (ft)')), (await fields()).join(' | '));

/* ---- the function, on its own ------------------------------------------------------------- */

const A = sq(2, 8), Z = sq(12, 8);
await scene([[7, 8, 10]]);
const same = await sightOf(A, Z, { eye: 5 });
const alsoSame = await sightOf(A, Z, { eye: 5, eyeTo: 5 });
t('with no far height, the far end stands at the near one\'s, as before', same.eyeTo === 5 && same.toEye === 5 && !same.clear, JSON.stringify(same));
t('which is the same answer as giving both', JSON.stringify(same) === JSON.stringify(alsoSame), JSON.stringify(alsoSame));
for (const [v, want, why] of [[null, 5, 'a null from a saved file'], ['', 5, 'a cleared box'], [NaN, 5, 'nonsense'],
                               [-3, 0, 'below the ground'], ['12.5', 12.5, 'a number as text']]) {
  const r = await sightOf(A, Z, { eye: 5, eyeTo: v });
  t('a far height of ' + why + ' is ' + want, r.eyeTo === want, r.eyeTo);
}
const limit = await p.evaluate(async () => (await import('/js/doc.js')).HEIGHT_LIMIT);
const inf = await sightOf(A, Z, { eye: 5, eyeTo: Infinity });
t('one at infinity is clamped to the limit on a height', inf.eyeTo === limit, inf.eyeTo + ' vs ' + limit);
const dflt = await sightOf(A, Z, {});
t('neither given: one cell\'s worth at both ends', dflt.eye === 5 && dflt.eyeTo === 5, dflt.eye + '/' + dflt.eyeTo);
// The far end's ground counts under its own height, as the near end's does.
await scene([[7, 8, 10], [12, 8, 10]]);
const onLedge = await sightOf(A, Z, { eye: 5, eyeTo: 5 });
t('a far end on a ledge stands its height above the ledge', onLedge.toEye === 15 && onLedge.fromEye === 5, onLedge.fromEye + '/' + onLedge.toEye);
const inf2 = await sightOf([Infinity, 0], Z, { eye: 5, eyeTo: 9 });
t('an end at infinity still answers, with both heights', inf2.clear && inf2.eye === 5 && inf2.eyeTo === 9, JSON.stringify(inf2));

/* ---- nothing in the map, and the settings put back ---------------------------------------- */

t('none of it went into the history', (await past()) === history0, (await past()) + ' vs ' + history0);
await p.evaluate(async () => {
  const A = await import('/js/app.js');
  A.setToolSetting('measure', 'sameEyes', true);
  A.setToolSetting('measure', 'eyeTo', null);
});
await setOption('Measure', 'route');
f = await fields();
t('back to a route, no heights are asked', !f.some((x) => x.includes('Eyes') || x.includes('far end')), f.join(' | '));
t('and no swap is offered', !(await actions()).includes('swap-ends'), (await actions()).join());
await p.keyboard.press('Escape');

/* ---- the extension API --------------------------------------------------------------------- */

const api1 = await p.evaluate(async () => (await import('/js/extensions.js')).API_VERSION);
t('API_VERSION stays 1', api1 === 1, api1);
const viaApi = await p.evaluate(async ([a, z]) => {
  const src = await (await fetch('/js/extensions.js')).text();
  const D = await import('/js/doc.js');
  return /sightBetween/.test(src.match(/map: \{[^}]*\}/)[0]) && D.sightBetween(window.__cg.app.doc, { x: a[0], y: a[1] }, { x: z[0], y: z[1] }, { eye: 5, eyeTo: 25 }).eyeTo === 25;
}, [A, Z]);
t('extensions reach the far height through api.map.sightBetween', viaApi, viaApi);

/* ---- art version 31 ------------------------------------------------------------------------ */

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
      return { id, ok: a.group === 'bedchamber', label: a.label, ink: ink / (d.width * d.height),
        variants: ['', '-2', '-3'].filter((v) => A.library.byId.has('starter/' + id + v)).length };
    }),
  };
}, [TEXTURES, STAMPS]);
t('the three textures are in the library, in their groups', art.textures.every((x) => x.ok), art.textures.map((x) => x.id + ':' + x.ok).join());
t('and no edge of one shows more than the lines within it', art.textures.every((x) => x.seamX <= x.inX * 1.05 && x.seamY <= x.inY * 1.05),
  art.textures.map((x) => x.ok && [x.seamX, x.inX, x.seamY, x.inY].map((v) => v.toFixed(0)).join('/')).join(' '));
t('the eight symbols for a bedchamber are in the library, in three variants each', art.stamps.every((x) => x.ok && x.variants === 3),
  art.stamps.map((x) => x.id + ':' + x.variants).join());
t('under the names they were given', art.stamps.map((x) => x.label).join() === LABELS.join(), art.stamps.map((x) => x.label).join());
// A folding screen is a thin zigzag on a bigger box, so its share of ink is
// lower than a table's; a symbol with none would be 0.
t('and every one has ink on it', art.stamps.every((x) => x.ink > 0.05), art.stamps.map((x) => (x.ink || 0).toFixed(2)).join(' '));

t('no request leaves the machine', external.length === 0, external.slice(0, 3).join(' | '));
t('no console errors', errs.length === 0, errs.slice(0, 3).join(' | '));
report();
await b.close();
process.exit(fails ? 1 : 0);

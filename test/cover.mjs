/* Cover by the four-corner rule: the Measure tool's third mode, which says
 * how much of a target an attacker can hit -- none, half, three-quarters or
 * total cover -- by the fifth edition DMG's rule for a grid; and the library
 * art that came the same day (art version 32).
 *
 * The checks make their own battle map, set scenes of walls and heights,
 * measure with the tool as a person would, and read the tool's answer: open
 * ground, a wall across the target's whole face, one across half of it, a
 * corner that leaves one corner of the target showing, raised ground and the
 * eye heights, the corner the count was taken from, the overlay, a hex grid
 * and one square to itself; then the panel and the extension API. The tool's
 * settings are put back at the end, because they are kept on disk and the
 * next suite reads them. Then the three textures and eight symbols.
 *
 * Start the server first:  python3 app.py --no-browser --port 7871
 * Then:                    node test/cover.mjs [http://127.0.0.1:7871]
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

const TEXTURES = { 'end-grain': 'floor', cosmati: 'floor', scree: 'land' };
const STAMPS = ['library-ladder', 'globe', 'book-stack', 'reading-chair', 'chained-desk', 'plan-chest', 'book-press', 'library-table'];
const LABELS = ['Library Ladder', 'Globe', 'Book Stacks', 'Wing Chair', 'Chained Book Desk', 'Plan Chest', 'Book Press', 'Library Table'];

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
await newMap(p, { name: 'Cover Check', kind: 'battle' });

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
/** The Measure tool's own answer, as the overlay draws it. */
const cover = () => p.evaluate(async () => {
  const T = (await import('/js/tools.js')).TOOLS.measure;
  const c = T.coverReading();
  return c && { grade: c.grade, blocked: c.blocked, bonus: c.bonus, text: c.text, corners: c.corners,
    corner: [c.corner.x, c.corner.y], from: c.fromSquare.col + ',' + c.fromSquare.row, to: c.toSquare.col + ',' + c.toSquare.row,
    lines: c.lines.length, byWall: c.lines.filter((l) => l.by === 'wall').length, byHeight: c.lines.filter((l) => l.by === 'height').length };
});
/** The function on its own, with the map's walls. */
const coverOf = (a, c, opts = {}) => p.evaluate(async ([a, c, opts]) => {
  const D = await import('/js/doc.js');
  const r = D.coverBetween(window.__cg.app.doc, { x: a[0], y: a[1] }, { x: c[0], y: c[1] },
    Object.assign({ walls: window.__cg.R.wallSegments(window.__cg.app.doc) }, opts));
  return r && { grade: r.grade, blocked: r.blocked, bonus: r.bonus, text: r.text, corners: r.corners,
    corner: [r.corner.x, r.corner.y], from: r.fromSquare.col + ',' + r.fromSquare.row, to: r.toSquare.col + ',' + r.toSquare.row,
    lines: r.lines.length, byWall: r.lines.filter((l) => l.by === 'wall').length, byHeight: r.lines.filter((l) => l.by === 'height').length };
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

/** The walls set to `walls` ([[x0, y0, x1, y1]] in squares, on grid lines),
 *  and the heights layer (made if need be) holding `squares`: [[col, row, height]]. */
const scene = (squares, walls = []) => p.evaluate(async ([squares, walls, G]) => {
  const doc = window.__cg.app.doc, R = window.__cg.R;
  const wl = doc.layers.find((l) => l.kind === 'walls');
  let hl = doc.layers.find((l) => l.kind === 'elevation');
  if (!hl) {
    hl = (await import('/js/doc.js')).makeLayer('elevation');
    doc.layers.splice(doc.layers.findIndex((l) => l.kind === 'objects'), 0, hl);
  }
  const at = (c, r) => ({ x: G.ox + c * G.size, y: G.oy + r * G.size });
  wl.ops = walls.map(([c0, r0, c1, r1], k) => ({ id: 'w' + k, kind: 'wall', points: [at(c0, r0), at(c1, r1)] }));
  wl.visible = true;
  hl.ops = squares.map(([col, row, height]) => ({ col, row, height }));
  hl.visible = true;
  R.rebuildLayer(wl); R.invalidate(hl); R.compositeAll(); R.requestDraw();
}, [squares, walls, G]);

/** The canvas pixel at a map point, offset (dx, dy) screen px. */
const pixel = (pt, dx = 0, dy = 0) => p.evaluate(([mx, my, dx, dy]) => {
  const c = document.getElementById('canvas');
  const scale = c.width / c.getBoundingClientRect().width;
  const q = window.__cg.mapToScreen(mx, my);
  return [...c.getContext('2d').getImageData(Math.round((q.x + dx) * scale), Math.round((q.y + dy) * scale), 1, 1).data];
}, [pt[0], pt[1], dx, dy]);
const corner = (col, row) => [G.ox + col * G.size, G.oy + row * G.size];

/* ---- the panel ----------------------------------------------------------------------------- */

await scene([]);
await tool('measure');
let f = await fields();
const modes = await p.evaluate(() => {
  const f = [...document.querySelectorAll('#tool-options .field')].find((x) => x.textContent.includes('Measure'));
  return [...f.querySelectorAll('option')].map((o) => o.value + ':' + o.textContent);
});
t('the Measure tool offers cover as a third way to measure', modes.includes('cover:Cover (four-corner rule)'), modes.join(' | '));
await setOption('Measure', 'cover');
f = await fields();
t('cover asks how high the eyes are, as line of sight does', f.some((x) => x.includes('Eyes this high above the ground (ft)')), f.join(' | '));
t('and whether the far end is the same height', f.some((x) => x.includes('The same at the far end')), f.join(' | '));
t('and offers nothing to keep, since cover is not a route', !(await actions()).includes('keep-route'), (await actions()).join());
t('nor asks what to keep it as', !f.some((x) => x.includes('Keep it as')), f.join(' | '));

/* ---- open ground, and a wall across the whole face ---------------------------------------- */

const history0 = await past();
await drag(sq(2, 8), sq(10, 8));
let c = await cover();
t('on open ground the target has no cover', c && c.grade === 'none' && c.blocked === 0 && c.bonus === 0, c && c.text);
t('counted from square to square, as the rule counts', c && c.from === '2,8' && c.to === '10,8', c && c.from + ' -> ' + c.to);
t('along four lines', c && c.lines === 4, c && c.lines);
t('every attacker corner leaves it no cover, so all four tie', c && c.corners === 4, c && c.corners);
// Ties go to the corner nearer the target: the right-hand side of the attacker's square.
t('and the tie goes to a corner on the target\'s side', c && Math.abs(c.corner[0] - corner(3, 8)[0]) < G.size * 0.05, c && c.corner.join());
t('the words say so', c && c.text.startsWith('No cover') && c.text.includes('0 of 4 lines blocked'), c && c.text);

// A wall down the grid line between columns 8 and 9, from well above to well below.
await scene([], [[9, 5, 9, 12]]);
c = await cover();
t('a wall across the target\'s whole face is total cover', c && c.grade === 'total' && c.blocked === 4 && c.bonus === null, c && c.text);
t('every line stopped by the wall', c && c.byWall === 4, c && c.byWall);
t('which says the target cannot be targeted', c && c.text.includes('cannot be targeted'), c && c.text);

/* ---- half, three-quarters ------------------------------------------------------------------ */

// A wall across the lower half of the target's row only: from the middle of
// row 8 downward. From every corner of the attacker the two lines to the
// target's upper corners pass over its end and the two to its lower corners
// hit it.
await p.evaluate(([G]) => {
  const doc = window.__cg.app.doc, R = window.__cg.R;
  const wl = doc.layers.find((l) => l.kind === 'walls');
  wl.ops = [{ id: 'w0', kind: 'wall', points: [{ x: G.ox + 9 * G.size, y: G.oy + 8.5 * G.size }, { x: G.ox + 9 * G.size, y: G.oy + 12 * G.size }] }];
  R.rebuildLayer(wl); R.compositeAll(); R.requestDraw();
}, [G]);
c = await cover();
t('a wall across half the target\'s face is half cover', c && c.grade === 'half' && c.blocked === 2 && c.bonus === 2, c && c.text);
t('from whichever corner of the attacker', c && c.corners === 4, c && c.corners);
t('and says +2 AC', c && c.text.startsWith('Half cover (+2 AC)'), c && c.text);

// The attacker up and to the left, a wall along the top of the target's
// square that stops short of its right-hand edge: only the line to the
// target's top right corner slips past the wall's end.
await p.evaluate(([G]) => {
  const doc = window.__cg.app.doc, R = window.__cg.R;
  const wl = doc.layers.find((l) => l.kind === 'walls');
  wl.ops = [{ id: 'w0', kind: 'wall', points: [{ x: G.ox + 6 * G.size, y: G.oy + 8 * G.size }, { x: G.ox + 10.5 * G.size, y: G.oy + 8 * G.size }] }];
  R.rebuildLayer(wl); R.compositeAll(); R.requestDraw();
}, [G]);
await drag(sq(2, 2), sq(10, 8));
c = await cover();
t('one corner showing past the end of a wall is three-quarters cover', c && c.grade === 'three-quarters' && c.blocked === 3 && c.bonus === 5, c && c.text);
t('and says +5 AC', c && c.text.startsWith('Three-quarters cover (+5 AC)'), c && c.text);
t('measuring cover is not an undo step', (await past()) === history0, (await past()) + ' vs ' + history0);

/* ---- the attacker's choice ----------------------------------------------------------------- */

// Peeking round a corner: a wall down the attacker's own right-hand edge,
// from far above to half way down its square, and the target up and to the
// right. The attacker's top corners are behind the wall; its lower right
// corner is past the wall's end and sees the target whole.
await p.evaluate(([G]) => {
  const doc = window.__cg.app.doc, R = window.__cg.R;
  const wl = doc.layers.find((l) => l.kind === 'walls');
  wl.ops = [{ id: 'w0', kind: 'wall', points: [{ x: G.ox + 3 * G.size, y: G.oy + 3 * G.size }, { x: G.ox + 3 * G.size, y: G.oy + 8.5 * G.size }] }];
  R.rebuildLayer(wl); R.compositeAll(); R.requestDraw();
}, [G]);
await drag(sq(2, 8), sq(10, 4));
c = await cover();
const worst = await p.evaluate(async ([G]) => {
  // The same count from every attacker corner, to show the tool took the best.
  const D = await import('/js/doc.js');
  const walls = window.__cg.R.wallSegments(window.__cg.app.doc);
  const s = G.size, i = s * 0.02;
  const from = [[2 * s + i, 8 * s + i], [3 * s - i, 8 * s + i], [3 * s - i, 9 * s - i], [2 * s + i, 9 * s - i]];
  const to = [[10 * s + i, 4 * s + i], [11 * s - i, 4 * s + i], [11 * s - i, 5 * s - i], [10 * s + i, 5 * s - i]];
  return from.map(([x, y]) => to.filter(([u, v]) => !D.sightBetween(window.__cg.app.doc,
    { x: G.ox + x, y: G.oy + y }, { x: G.ox + u, y: G.oy + v }, { walls }).clear).length);
}, [G]);
t('round a corner, the attacker\'s corners do not all see the same', Math.max(...worst) === 4 && Math.min(...worst) === 0, worst.join());
t('and the count is taken from the one that leaves the least cover', c && c.blocked === 0 && c.grade === 'none', c && c.text);
t('the lower right corner, past the end of the wall', c && c.corner[0] > corner(2.5, 8)[0] && c.corner[1] > corner(2, 8.5)[1], c && c.corner.join());
t('and only that one', c && c.corners === 1, c && c.corners);

/* ---- raised ground and eye heights --------------------------------------------------------- */

// A bank of ground 10 ft high across column 6: two 5 ft creatures on the
// floor either side of it cannot see each other at all.
await scene([[6, 6, 10], [6, 7, 10], [6, 8, 10], [6, 9, 10], [6, 10, 10]]);
c = await cover();
t('a bank higher than both creatures\' eyes is total cover', c && c.grade === 'total' && c.byHeight === 4, c && c.text);
await setOption('The same at the far end', false);
await setOption('Far end', '40');
c = await cover();
t('a 40 ft giant behind it has less: the lines come down over the bank', c && c.blocked < 4, c && c.text);
const giant = await coverOf(sq(2, 8), sq(10, 8), { eye: 5, eyeTo: 40 });
t('the tool reads the far end\'s height from the panel, as the function does', c && giant && c.blocked === giant.blocked, c && giant && c.blocked + ' vs ' + giant.blocked);
await setOption('The same at the far end', true);
c = await cover();
t('ticked again, one height for both, and the bank hides it again', c && c.grade === 'total', c && c.text);

/* ---- the picture --------------------------------------------------------------------------- */

await scene([], [[9, 5, 9, 12]]);
await drag(sq(2, 8), sq(10, 8));
await p.waitForTimeout(250);
// Inside the target's square, near its top-left, against the same spot in the
// square below it: tinted the total-cover red, whatever the ground under it.
const inTarget = await pixel(corner(10, 8), 6, 18);
const outside = await pixel(corner(10, 9), 6, 18);
const redder = (inTarget[0] - inTarget[1]) - (outside[0] - outside[1]);
t('the target\'s square is tinted the grade\'s colour', redder > 15, inTarget.join() + ' vs ' + outside.join());
// A blocked line is dashed red beyond the wall: look over the strip between
// the wall and the target for the reddest pixel.
const reds = await p.evaluate(([x0, y0, x1, y1]) => {
  const c = document.getElementById('canvas');
  const scale = c.width / c.getBoundingClientRect().width;
  const a = window.__cg.mapToScreen(x0, y0), z = window.__cg.mapToScreen(x1, y1);
  const d = c.getContext('2d').getImageData(Math.round(a.x * scale), Math.round(a.y * scale),
    Math.max(1, Math.round((z.x - a.x) * scale)), Math.max(1, Math.round((z.y - a.y) * scale))).data;
  let best = -999;
  for (let k = 0; k < d.length; k += 4) best = Math.max(best, d[k] - d[k + 1]);
  return best;
}, [...corner(9.2, 8), ...corner(9.8, 9)]);
t('and the lines past the wall are drawn red', reds > 60, reds);
if (shot) await p.screenshot({ path: shot });

/* ---- where the rule does not apply ---------------------------------------------------------- */

const self = await coverOf(sq(4, 4), [sq(4, 4)[0] + 3, sq(4, 4)[1] + 3]);
t('one square to itself has no answer', self === null, JSON.stringify(self));
const inf = await coverOf([Infinity, 0], sq(4, 4));
t('nor has an end at infinity', inf === null, JSON.stringify(inf));
const grades = await p.evaluate(async () => (await import('/js/doc.js')).COVER_GRADES.map((g) => g.id + ':' + g.bonus + ':' + g.upTo).join());
t('the grades: none, half +2, three-quarters +5, and four lines blocked total', grades === 'none:0:0,half:2:2,three-quarters:5:3,total:null:4', grades);
// A hex grid has no corners for the rule to use.
const hexAnswer = await p.evaluate(async ([a, z]) => {
  const D = await import('/js/doc.js');
  const doc = window.__cg.app.doc;
  const g = doc.layers.find((l) => l.kind === 'grid');
  const was = g.type;
  g.type = 'hex';
  const r = D.coverBetween(doc, { x: a[0], y: a[1] }, { x: z[0], y: z[1] });
  g.type = was;
  return r;
}, [sq(2, 8), sq(10, 8)]);
t('on a hex grid there is no answer', hexAnswer === null, JSON.stringify(hexAnswer));
t('none of it went into the history', (await past()) === history0, (await past()) + ' vs ' + history0);

/* ---- settings put back, and the extension API ---------------------------------------------- */

await p.evaluate(async () => {
  const A = await import('/js/app.js');
  A.setToolSetting('measure', 'sameEyes', true);
  A.setToolSetting('measure', 'eyeTo', null);
});
await setOption('Measure', 'route');
f = await fields();
t('back to a route, no heights are asked', !f.some((x) => x.includes('Eyes')), f.join(' | '));
t('and the route can be kept again', (await actions()).includes('keep-route'), (await actions()).join());
await p.keyboard.press('Escape');

const api1 = await p.evaluate(async () => (await import('/js/extensions.js')).API_VERSION);
t('API_VERSION stays 1', api1 === 1, api1);
const viaApi = await p.evaluate(async () => {
  const src = await (await fetch('/js/extensions.js')).text();
  const map = src.match(/map: \{[^}]*\}/)[0];
  return /coverBetween/.test(map) && /COVER_GRADES/.test(map) && /sightBetween/.test(map);
});
t('extensions reach it through api.map.coverBetween, and sightBetween is still there', viaApi, viaApi);

/* ---- art version 32 ------------------------------------------------------------------------ */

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
      return { id, ok: a.group === 'library', label: a.label, ink: ink / (d.width * d.height),
        variants: ['', '-2', '-3'].filter((v) => A.library.byId.has('starter/' + id + v)).length };
    }),
  };
}, [TEXTURES, STAMPS]);
t('the three textures are in the library, in their groups', art.textures.every((x) => x.ok), art.textures.map((x) => x.id + ':' + x.ok).join());
t('and no edge of one shows more than the lines within it', art.textures.every((x) => x.seamX <= x.inX * 1.05 && x.seamY <= x.inY * 1.05),
  art.textures.map((x) => x.ok && [x.seamX, x.inX, x.seamY, x.inY].map((v) => v.toFixed(0)).join('/')).join(' '));
t('the eight symbols for a library are in the library, in three variants each', art.stamps.every((x) => x.ok && x.variants === 3),
  art.stamps.map((x) => x.id + ':' + x.variants).join());
t('under the names they were given', art.stamps.map((x) => x.label).join() === LABELS.join(), art.stamps.map((x) => x.label).join());
// A pile of books is a few small shapes on a bigger box, so its share of ink
// is lower than a table's; a symbol with none would be 0.
t('and every one has ink on it', art.stamps.every((x) => x.ink > 0.05), art.stamps.map((x) => (x.ink || 0).toFixed(2)).join(' '));

t('no request leaves the machine', external.length === 0, external.slice(0, 3).join(' | '));
t('no console errors', errs.length === 0, errs.slice(0, 3).join(' | '));
report();
await b.close();
process.exit(fails ? 1 : 0);

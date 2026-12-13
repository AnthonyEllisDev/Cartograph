/* Gatehouses in a city wall, and the art for the road to the gate.
 *
 * Start the server first:  python3 app.py --no-browser --port 7871
 * Then:                    node test/gates.mjs [http://127.0.0.1:7871]
 *
 * A city wall held by the Select tool offers Add a gate. Each gate is a
 * fraction along the wall as drawn, with a shut box; it is drawn as a
 * gatehouse of two square towers either side of a paved passage, the round
 * tower it displaces left out but the wall's corners and ends kept. An open
 * gate lets the light through and a shut one does not; the tabletop file
 * gets every gate as a door. Every change is one step, a second edit made
 * from the panel does not undo the first, Run it the other way and a mirror
 * leave the gate where it is, other kinds ignore gates, a set of walls is not
 * offered them, and the map reloads pixel-identical. Then the art of
 * version 16.
 */

import { launch, base, ready, newMap } from './browser.mjs';

const out = [];
let fails = 0;
function t(name, pass, note) {
  out.push([pass ? 'PASS' : 'FAIL', name, note == null ? '' : String(note)]);
  if (!pass) fails++;
}

const b = await launch();
const p = await b.newPage({ viewport: { width: 1700, height: 1000 } });
const errs = [];
p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
await p.goto(base('http://127.0.0.1:7871/'), { waitUntil: 'networkidle' });
await ready(p);

// Every suite makes its own map: the editor reopens the last one saved.
await newMap(p, { name: 'At the Gate', kind: 'battle', size: '20x15' });

const M = (mx, my) => p.evaluate(([x, y]) => {
  const s = window.__cg.mapToScreen(x, y);
  const r = document.getElementById('canvas').getBoundingClientRect();
  return { x: r.left + s.x, y: r.top + s.y };
}, [mx, my]);
const tool = async (n) => { await p.click(`.tool[data-tool="${n}"]`); await p.waitForTimeout(190); };
const paths = () => p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'paths');
  return l ? JSON.parse(JSON.stringify(l.ops)) : null;
});
const wallNow = async () => (await paths()).find((o) => o.style === 'citywall' && o.id !== 'pSecond');
const steps = () => p.evaluate(() => window.__cg.history.past.length);
const lastStep = () => p.evaluate(() => {
  const h = window.__cg.history.past;
  return h.length ? h[h.length - 1].label : '';
});
const undo = async () => { await p.evaluate(async () => (await import('/js/history.js')).undo()); await p.waitForTimeout(250); };
const redo = async () => { await p.evaluate(async () => (await import('/js/history.js')).redo()); await p.waitForTimeout(250); };
const setting = (key, value) => p.evaluate(async ([k, v]) => {
  const { setToolSetting } = await import('/js/app.js');
  setToolSetting('path', k, v);
  window.dispatchEvent(new CustomEvent('cartograph:tool-options'));
}, [key, value]);
const options = (where) => p.evaluate((sel) => {
  const res = {};
  for (const s of document.querySelectorAll(`${sel} .field label span, ${sel} label.check span`)) {
    const box = s.closest('.field, label.check');
    const i = box.querySelector('input,select');
    if (!i) continue;
    res[s.textContent.replace(/ \(mixed\)$/, '')] = i.type === 'checkbox' ? i.checked
      : i.type === 'range' ? { value: +i.value, max: +i.max } : i.value;
  }
  return res;
}, where);
const setField = async (label, value) => {
  await p.evaluate(([lab, val]) => {
    const spans = [...document.querySelectorAll('#selection-props .field label span, #selection-props label.check span')];
    const s = spans.find((x) => x.textContent === lab);
    if (!s) throw new Error('no field ' + lab);
    const i = s.closest('.field, label.check').querySelector('input,select');
    if (i.type === 'checkbox') i.checked = !!val; else i.value = String(val);
    i.dispatchEvent(new Event('input', { bubbles: true }));
    i.dispatchEvent(new Event('change', { bubbles: true }));
  }, [label, value]);
  await p.waitForTimeout(250);
};
const press = async (sel) => { await p.click(sel); await p.waitForTimeout(300); };
const fingerprint = () => p.evaluate(() => {
  const c = window.__cg.R.flatten({ scale: 1, grid: false });
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let h = 0;
  for (let i = 0; i < d.length; i++) h = (h * 31 + d[i]) >>> 0;
  return h;
});
/** The paths layer at a point: how opaque, and how bright where opaque. */
const px = (x, y) => p.evaluate(([qx, qy]) => {
  const l = window.__cg.app.doc.layers.find((q) => q.kind === 'paths');
  window.__cg.R.rebuildLayer(l);
  const d = window.__cg.R.canvasFor(l).getContext('2d').getImageData(qx - 1, qy - 1, 3, 3).data;
  let a = 0, v = 0;
  for (let i = 0; i < d.length; i += 4) { a += d[i + 3]; v += (d[i] + d[i + 1] + d[i + 2]) / 3; }
  return { a: Math.round(a / 9), v: Math.round(v / 9) };
}, [Math.round(x), Math.round(y)]);
const lit = (x, y) => p.evaluate(([qx, qy]) => {
  const c = window.__cg.R.flatten({ scale: 1, grid: false, paper: false });
  const d = c.getContext('2d').getImageData(qx - 2, qy - 2, 5, 5).data;
  let s = 0;
  for (let i = 0; i < d.length; i += 4) s += (d[i] + d[i + 1] + d[i + 2]) / 3;
  return Math.round(s / (d.length / 4));
}, [x, y]);
/** Whether any light-blocking segment crosses the line between two points. */
const blocked = (a, z) => p.evaluate(([A, Z]) => {
  const cross = (p1, p2, p3, p4) => {
    const d = (p2.x - p1.x) * (p4.y - p3.y) - (p2.y - p1.y) * (p4.x - p3.x);
    if (Math.abs(d) < 1e-9) return false;
    const u = ((p3.x - p1.x) * (p4.y - p3.y) - (p3.y - p1.y) * (p4.x - p3.x)) / d;
    const v = ((p3.x - p1.x) * (p2.y - p1.y) - (p3.y - p1.y) * (p2.x - p1.x)) / d;
    return u >= 0 && u <= 1 && v >= 0 && v <= 1;
  };
  const A1 = { x: A[0], y: A[1] }, Z1 = { x: Z[0], y: Z[1] };
  return window.__cg.R.wallSegments(window.__cg.app.doc).some((s) => cross(A1, Z1, s.a, s.b));
}, [a, z]);
const vtt = () => p.evaluate(() => {
  const u = window.__cg.R.toUVTT('data:,');
  return { objects: u.objects_line_of_sight.length, portals: u.portals };
});
const clickAt = async (x, y) => { const s = await M(x, y); await p.mouse.click(s.x, s.y); await p.waitForTimeout(180); };
const held = () => p.evaluate(async () => {
  const T = await import('/js/tools.js');
  return T.selectedObjects().map((s) => s.item.id);
});
await p.evaluate(() => { window.__cg.app.doc.snap = 'off'; });

// The wall: west to east along y = 300, 1100 px long and 28 px wide, so its
// battlements face north. Towers every 10 widths put one at x = 700, right
// where the first gate will go. The gatehouse is 2.6 widths either side of
// its middle (73 px), the passage 0.8 widths (22 px), and its towers stand
// 1.25 widths out to the north and a little past the wall's face inside.
const Y = 300, X0 = 150, X1 = 1250, W = 28;
const HALF = 2.6 * W, PASS = 0.8 * W, TOWER_X = PASS + 0.9 * W;

await p.click('#btn-add-layer');
await p.waitForTimeout(300);
await p.selectOption('.modal select', 'paths');
await p.click('.modal .btn-primary');
await p.waitForTimeout(400);

await tool('path');
await setting('style', 'citywall');
await setting('width_citywall', W);
await p.waitForTimeout(150);
for (const [x, y] of [[X0, Y], [X1, Y]]) { const q = await M(x, y); await p.mouse.click(q.x, q.y); await p.waitForTimeout(120); }
await p.keyboard.press('Enter');
await p.waitForTimeout(300);
const wall = await wallNow();
t('a city wall is drawn to gate', wall && wall.width === W && !('gates' in wall), JSON.stringify(wall));

// A torch inside, to measure the light through the gate by.
await tool('light');
await clickAt(700, 440);
const THROUGH = [700, 200];
const dark0 = await lit(...THROUGH);

const roundTower0 = await px(700, Y + 30);
t('before a gate there is a round tower at x = 700', roundTower0.a > 200, JSON.stringify(roundTower0));
const walk0 = await px(700, Y);


/* ========================================================================== *
 * Adding a gate.
 * ========================================================================== */

await tool('select');
await clickAt(400, Y);
t('the Selected panel offers Add a gate for a city wall',
  await p.$('#selection-props button[data-action="add-gate"]') !== null);
const before = await steps();
await press('#selection-props button[data-action="add-gate"]');
let g = (await wallNow()).gates;
t('Add a gate puts one in the middle', JSON.stringify(g) === JSON.stringify([{ at: 0.5 }]), JSON.stringify(g));
t('as one step, an Edit path', (await steps()) === before + 1 && (await lastStep()) === 'Edit path',
  `${await steps() - before} ${await lastStep()}`);
let opts = await options('#selection-props');
t('the panel shows where it is and whether it is shut',
  opts['Gate 1 along the wall'] && opts['Gate 1 along the wall'].value === 0.5 && opts['Gate 1 shut'] === false,
  JSON.stringify(opts));

const walk1 = await px(700, Y);
t('the passage is open ground, darker than the wall-walk it replaces', walk1.a > 200 && walk1.v < walk0.v - 40,
  `${JSON.stringify(walk0)} -> ${JSON.stringify(walk1)}`);
const towerW = await px(700 - TOWER_X, Y - 30), towerE = await px(700 + TOWER_X, Y - 30);
t('a square tower stands either side of it, out past the wall\'s face',
  towerW.a > 200 && towerE.a > 200, `${JSON.stringify(towerW)} ${JSON.stringify(towerE)}`);
const roundTower1 = await px(700, Y + 30);
t('the round tower it stands on is left out', roundTower1.a < 30, JSON.stringify(roundTower1));
const ends = [await px(X0, Y - 30), await px(X1, Y - 30)];
t('the towers at the ends stay', ends.every((q) => q.a > 200), JSON.stringify(ends));
const wallAway = await px(560, Y);
t('and the wall beyond the gatehouse is still wall', wallAway.a > 200 && Math.abs(wallAway.v - walk0.v) < 12,
  JSON.stringify(wallAway));

t('an open gate lets the light through', !(await blocked([700, 440], THROUGH)));
t('while the wall either side of it still stops it', await blocked([700, 440], [560, 200]));
const open1 = await lit(...THROUGH);
t('so the ground beyond the gate is lit', open1 > dark0 + 25, `${dark0} -> ${open1}`);
let u = await vtt();
t('the tabletop file gets the wall in two pieces and the gate as an open door',
  u.objects === 2 && u.portals.length === 1 && u.portals[0].closed === false, JSON.stringify(u));
const cell = await p.evaluate(async () => (await import('/js/doc.js')).gridStepPx(window.__cg.app.doc));
const door = u.portals[0];
t('the door spans the passage', Math.abs(door.position.x * cell - 700) < 1 && Math.abs(door.position.y * cell - Y) < 1
  && Math.abs((door.bounds[1].x - door.bounds[0].x) * cell - 2 * PASS) < 1, JSON.stringify(door));

await setField('Gate 1 shut', true);
g = (await wallNow()).gates;
t('Gate 1 shut is kept on the gate', JSON.stringify(g) === JSON.stringify([{ at: 0.5, shut: true }]), JSON.stringify(g));
t('a shut gate stops the light', await blocked([700, 440], THROUGH));
const shut1 = await lit(...THROUGH);
t('and the ground beyond goes dark again', shut1 < open1 - 25, `${open1} -> ${shut1}`);
u = await vtt();
t('and goes to the tabletop file as a shut door', u.portals.length === 1 && u.portals[0].closed === true
  && u.objects === 2, JSON.stringify(u.portals));
await undo();
t('undo opens it again', JSON.stringify((await wallNow()).gates) === JSON.stringify([{ at: 0.5 }]),
  JSON.stringify((await wallNow()).gates));


/* ========================================================================== *
 * A second gate, edits that follow one another, and taking one away.
 * ========================================================================== */

await press('#selection-props button[data-action="add-gate"]');
g = (await wallNow()).gates;
t('a second gate goes in the middle of the widest stretch without one', g.length === 2 && g[1].at === 0.25,
  JSON.stringify(g));
opts = await options('#selection-props');
t('and gets its own fields', 'Gate 2 along the wall' in opts && 'Gate 2 shut' in opts, Object.keys(opts).join(', '));
const s0 = await steps();
await setField('Gate 2 along the wall', 0.8);
await setField('Gate 2 shut', true);
g = (await wallNow()).gates;
t('moving a gate and then shutting it keeps the move', JSON.stringify(g[1]) === JSON.stringify({ at: 0.8, shut: true }),
  JSON.stringify(g));
t('two edits, two steps', (await steps()) === s0 + 2, (await steps()) - s0);
const at08 = X0 + 0.8 * (X1 - X0);
t('the gate is drawn where it was moved to', (await px(at08, Y)).v < walk0.v - 40, JSON.stringify(await px(at08, Y)));
await undo();
t('undo unshuts it and leaves it moved', JSON.stringify((await wallNow()).gates[1]) === JSON.stringify({ at: 0.8 }),
  JSON.stringify((await wallNow()).gates));
await undo();
t('undo again puts it back', JSON.stringify((await wallNow()).gates[1]) === JSON.stringify({ at: 0.25 }),
  JSON.stringify((await wallNow()).gates));
await redo(); await redo();
t('and redo does both again', JSON.stringify((await wallNow()).gates[1]) === JSON.stringify({ at: 0.8, shut: true }),
  JSON.stringify((await wallNow()).gates));
opts = await options('#selection-props');
t('the panel follows undo and redo', opts['Gate 2 along the wall'] && opts['Gate 2 along the wall'].value === 0.8
  && opts['Gate 2 shut'] === true, JSON.stringify(opts));

u = await vtt();
t('two gates: three pieces of wall and two doors, one shut', u.objects === 3 && u.portals.length === 2
  && u.portals.filter((q) => q.closed).length === 1, JSON.stringify(u.portals.map((q) => q.closed)));

await press('#selection-props button[data-action="remove-gate"][data-gate="0"]');
g = (await wallNow()).gates;
t('Remove gate 1 takes that one away and keeps the other', JSON.stringify(g) === JSON.stringify([{ at: 0.8, shut: true }]),
  JSON.stringify(g));
opts = await options('#selection-props');
t('which the panel now calls gate 1', opts['Gate 1 along the wall'] && opts['Gate 1 along the wall'].value === 0.8
  && !('Gate 2 shut' in opts), JSON.stringify(opts));
t('and the round tower at x = 700 comes back', (await px(700, Y + 30)).a > 200, JSON.stringify(await px(700, Y + 30)));
await undo();
t('undo puts the gate back', (await wallNow()).gates.length === 2, JSON.stringify((await wallNow()).gates));
await redo();
await press('#selection-props button[data-action="remove-gate"][data-gate="0"]');
t('taking the last gate away leaves no gates field behind', !('gates' in (await wallNow())),
  JSON.stringify(await wallNow()));
await undo();


/* ========================================================================== *
 * Running it the other way, mirroring, and picking it up.
 * ========================================================================== */

// The gate at 0.8, shut. Outward is north while the wall runs west to east.
const n0 = await px(at08 - TOWER_X, Y - 30), s0b = await px(at08 - TOWER_X, Y + 30);
await setField('Run it the other way', true);
const n1 = await px(at08 - TOWER_X, Y - 30), s1 = await px(at08 - TOWER_X, Y + 30);
t('Run it the other way leaves the gate where it was', (await px(at08, Y)).v < walk0.v - 40,
  JSON.stringify(await px(at08, Y)));
t('and turns its towers to face the new outside', n0.a > 200 && s0b.a < 30 && s1.a > 200 && n1.a < 30,
  `before N${n0.a} S${s0b.a}, after N${n1.a} S${s1.a}`);
await undo();

await press('#selection-props button:has-text("Mirror")');
const mw = await wallNow();
const mx = mw.points[0].x + 0.8 * (mw.points[1].x - mw.points[0].x);
t('a mirrored wall keeps its gate the same fraction along, so it is mirrored too',
  JSON.stringify(mw.gates) === JSON.stringify([{ at: 0.8, shut: true }]) && (await px(mx, Y)).v < walk0.v - 40,
  `${JSON.stringify(mw.gates)} at ${Math.round(mx)}: ${JSON.stringify(await px(mx, Y))}`);
await undo();
await p.keyboard.press('Escape');
await p.waitForTimeout(150);

// The gatehouse's outer face is 1.25 widths out: clicking just inside it
// picks up the wall, where a plain city wall's reach (1.15 widths) stops.
await clickAt(700 - TOWER_X, Y - 1.2 * W);
t('clicking a gatehouse tower picks up its wall', JSON.stringify(await held()) === JSON.stringify([wall.id]),
  JSON.stringify(await held()));


/* ========================================================================== *
 * Other kinds, sets, and hand-edited gates.
 * ========================================================================== */

await p.evaluate(() => {
  const s = [...document.querySelectorAll('#selection-props .field label span')].find((x) => x.textContent === 'Kind');
  const i = s.closest('.field').querySelector('select');
  i.value = 'stonewall';
  i.dispatchEvent(new Event('change', { bubbles: true }));
});
await p.waitForTimeout(300);
opts = await options('#selection-props');
t('a wall turned into a stone wall offers no gates', !Object.keys(opts).some((k) => k.startsWith('Gate'))
  && !(await p.$('#selection-props button[data-action="add-gate"]')), Object.keys(opts).join(', '));
t('and casts as one unbroken line', (await vtt()).objects === 1 && (await vtt()).portals.length === 0,
  JSON.stringify(await vtt()));
const asStone = (await paths()).find((o) => o.id === wall.id);
t('though the gates stay in the file for when it is a city wall again', asStone.gates && asStone.gates.length === 1,
  JSON.stringify(asStone));
await undo();
t('undo makes it a city wall with its gate', (await wallNow()).gates.length === 1, JSON.stringify(await wallNow()));
await p.keyboard.press('Escape');

await p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'paths');
  l.ops.push({ id: 'pSecond', style: 'citywall', width: 20, color: '#b0a690', sharp: true, blocks: true,
    points: [{ x: 200, y: 900 }, { x: 1200, y: 900 }], gates: [{ at: 0.3 }] });
  window.__cg.R.invalidate(l);
});
await p.evaluate(async () => {
  const T = await import('/js/tools.js');
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'paths');
  T.selectObjects(l.ops.filter((o) => o.style === 'citywall').map((item) => ({ layer: l, item })));
});
await p.waitForTimeout(300);
opts = await options('#selection-props');
t('two city walls held together are not offered one set of gates',
  'Towers every' in opts && !Object.keys(opts).some((k) => k.startsWith('Gate'))
  && !(await p.$('#selection-props button[data-action="add-gate"]')), Object.keys(opts).join(', '));
await p.keyboard.press('Escape');

const hand = await p.evaluate(() => {
  const R = window.__cg.R;
  const line = [{ x: 0, y: 0 }, { x: 1000, y: 0 }];
  const item = (gates, extra = {}) => ({ style: 'citywall', width: 20, points: line, gates, ...extra });
  return {
    nan: R.gateSpans(item([{ at: 'x' }]), line).map((q) => Math.round(q.x)),
    end: R.gateSpans(item([{ at: 0 }, { at: 1 }]), line).map((q) => Math.round(q.x)),
    short: R.gateSpans({ ...item([{ at: 0.1 }]), points: [{ x: 0, y: 0 }, { x: 60, y: 0 }] },
      [{ x: 0, y: 0 }, { x: 60, y: 0 }]).map((q) => Math.round(q.x)),
    hedge: R.gateSpans({ ...item([{ at: 0.5 }]), style: 'hedge' }, line).length,
    junk: R.gateSpans(item([null, { at: 0.5 }]), line).length,
    half: R.gateHalf(20),
  };
});
t('a gate with no number goes in the middle', JSON.stringify(hand.nan) === '[500]', JSON.stringify(hand.nan));
t('a gate at an end is kept a whole gatehouse in', JSON.stringify(hand.end) === JSON.stringify([hand.half, 1000 - hand.half]),
  JSON.stringify(hand));
t('on a wall shorter than a gatehouse it goes in the middle', JSON.stringify(hand.short) === '[30]', JSON.stringify(hand.short));
t('other kinds have no gates, and a hand-edited null is skipped', hand.hedge === 0 && hand.junk === 1, JSON.stringify(hand));


/* ========================================================================== *
 * The round trip.
 * ========================================================================== */

const fpBefore = await fingerprint();
const opsBefore = JSON.stringify(await paths());
await p.evaluate(async () => { await (await import('/js/app.js')).saveProject({ silent: true }); });
const slug = await p.evaluate(() => window.__cg.app.slug);
await p.reload({ waitUntil: 'networkidle' });
await ready(p);
await p.waitForFunction((sl) => window.__cg.app.slug === sl, slug, { timeout: 20000 }).catch(() => {});
await p.waitForTimeout(1500);
t('the gates are kept in the map file', JSON.stringify(await paths()) === opsBefore);
const fpAfter = await fingerprint();
t('the gated map reloads pixel-identical', fpAfter === fpBefore, `${fpBefore} vs ${fpAfter}`);
if (process.env.CG_SHOT_GATES) {
  await p.evaluate(() => { window.__cg.R.compositeAll(); window.__cg.R.requestDraw(); });
  await p.waitForTimeout(300);
  await p.screenshot({ path: process.env.CG_SHOT_GATES });
}


/* ========================================================================== *
 * The art: version 16.
 * ========================================================================== */

const TEXTURES = ['rush-matting', 'leaf-litter', 'salt-flat'];
const TEX_GROUPS = ['floor', 'land', 'land'];
const TEX_LABELS = ['Rush Matting', 'Fallen Leaves', 'Salt Flat'];
const STAMPS = ['toll-gate', 'sentry-box', 'milestone', 'hitching-rail', 'maypole', 'dovecote', 'coach', 'beacon'];
const STAMP_LABELS = ['Toll Gate', 'Sentry Box', 'Milestone', 'Hitching Rail', 'Maypole', 'Dovecote', 'Coach', 'Beacon'];

const art = await p.evaluate(async () => {
  const j = await (await fetch('/api/packs')).json();
  return j.packs.find((k) => k.id === 'starter').artVersion;
});
t('the starter pack is at art version 16 or later', art >= 16, art);

const lib = await p.evaluate(async ([tex, st]) => {
  const A = await import('/js/assets.js');
  const get = (id) => A.library.byId.get(id);
  return {
    textures: tex.map((n) => get('starter/' + n)).map((a) => a && [a.kind, a.group, a.tileable, a.label]),
    stamps: st.map((n) => [0, 2, 3].map((v) => get('starter/' + n + (v ? '-' + v : '')))
      .map((a) => a && [a.kind, a.group, a.label])),
  };
}, [TEXTURES, STAMPS]);
t('three road textures are in the library, named',
  lib.textures.every((a, i) => a && a[0] === 'terrain' && a[1] === TEX_GROUPS[i] && a[2] === true && a[3] === TEX_LABELS[i]),
  JSON.stringify(lib.textures));
t('eight road symbols, three variants of each, named',
  lib.stamps.every((v, i) => v.every((a) => a && a[0] === 'stamp' && a[1] === 'road' && a[2] === STAMP_LABELS[i])),
  lib.stamps.map((v) => v.filter(Boolean).length).join(','));

const seams = await p.evaluate(async (tex) => {
  const A = await import('/js/assets.js');
  const res = {};
  for (const n of tex) {
    const img = await A.image('starter/' + n);
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    const W = c.width, H = c.height;
    const at = (i, j) => (j * W + i) * 4;
    const diff = (q, r) => Math.abs(d[q] - d[r]) + Math.abs(d[q + 1] - d[r + 1]) + Math.abs(d[q + 2] - d[r + 2]);
    const col = (i, k) => { let q = 0; for (let j = 0; j < H; j++) q += diff(at(i, j), at(k, j)); return q; };
    const row = (j, k) => { let q = 0; for (let i = 0; i < W; i++) q += diff(at(i, j), at(i, k)); return q; };
    let worstX = 0, worstY = 0;
    for (let i = 0; i < W - 1; i++) worstX = Math.max(worstX, col(i, i + 1));
    for (let j = 0; j < H - 1; j++) worstY = Math.max(worstY, row(j, j + 1));
    res[n] = { x: +(col(W - 1, 0) / Math.max(1, worstX)).toFixed(2),
               y: +(row(H - 1, 0) / Math.max(1, worstY)).toFixed(2), opaque: d[3] === 255 };
  }
  return res;
}, TEXTURES);
t('each texture meets its own opposite edge',
  Object.values(seams).every((q) => q.x <= 1 && q.y <= 1 && q.opaque), JSON.stringify(seams));

// The road stamps, put down with the Stamp tool on a map of their own.
await newMap(p, { name: 'Road Art Check', kind: 'battle', size: '20x15' });
await tool('stamp');
const spots = [[180, 200], [520, 200], [800, 200], [1100, 200], [250, 650], [600, 650], [900, 650], [1200, 650]];
for (let i = 0; i < STAMPS.length; i++) {
  await p.fill('#asset-picker input[type=text]', STAMP_LABELS[i].toLowerCase());
  await p.waitForTimeout(120);
  await p.click(`#asset-picker .asset[title="${STAMP_LABELS[i]}"] >> nth=0`);
  await p.waitForTimeout(120);
  const q = await M(...spots[i]);
  await p.mouse.click(q.x, q.y);
  await p.waitForTimeout(160);
}
await p.fill('#asset-picker input[type=text]', '');
await p.waitForTimeout(600);
const stamped = await p.evaluate(() => {
  const objs = window.__cg.app.doc.layers.find((l) => l.kind === 'objects');
  const ids = objs.ops.flatMap((o) => o.assets || (o.asset ? [o.asset] : []));
  return [...new Set(ids.map((id) => id.replace(/-\d+$/, '')))];
});
t('all eight can be placed with the Stamp tool',
  STAMPS.every((n) => stamped.includes('starter/' + n)), stamped.join(' '));
if (process.env.CG_SHOT_ROAD) {
  await p.keyboard.press('Escape');
  await p.screenshot({ path: process.env.CG_SHOT_ROAD });
}


/* ========================================================================== */

t('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
for (const [s, n, note] of out) console.log(`${s}  ${n}${note ? '  -- ' + note : ''}`);
console.log(`\n${out.length - fails}/${out.length} passed`);
await b.close();
process.exit(fails ? 1 : 0);

/* Names along paths, and the art for the churchyard.
 *
 * Start the server first:  python3 app.py --no-browser --port 7871
 * Then:                    node test/pathnames.mjs [http://127.0.0.1:7871]
 *
 * A path held by the Select tool takes a name, set along its own course at
 * draw time: beside the line (above it as it reads) or on it, on the
 * straightest stretch unless it has been moved along. It reads left to right
 * whichever way the path was drawn, follows the path when the path is moved,
 * hides with the layer's Show names, is one step to give and one to undo, is
 * not offered to a set as one name, can be suggested in a river's or a road's
 * words, and the map reloads pixel-identical. Then the art of version 17.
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
await newMap(p, { name: 'Named Waters', kind: 'region' });

const M = (mx, my) => p.evaluate(([x, y]) => {
  const s = window.__cg.mapToScreen(x, y);
  const r = document.getElementById('canvas').getBoundingClientRect();
  return { x: r.left + s.x, y: r.top + s.y };
}, [mx, my]);
const tool = async (n) => { await p.click(`.tool[data-tool="${n}"]`); await p.waitForTimeout(190); };
const paths = () => p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'paths');
  return JSON.parse(JSON.stringify(l.ops));
});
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
const setField = async (where, label, value) => {
  await p.evaluate(([sel, lab, val]) => {
    const spans = [...document.querySelectorAll(`${sel} .field label span, ${sel} label.check span`)];
    const s = spans.find((x) => x.textContent === lab);
    if (!s) throw new Error('no field ' + lab);
    const i = s.closest('.field, label.check').querySelector('input,select,textarea');
    if (i.type === 'checkbox') i.checked = !!val; else i.value = String(val);
    i.dispatchEvent(new Event('input', { bubbles: true }));
    i.dispatchEvent(new Event('change', { bubbles: true }));
  }, [where, label, value]);
  await p.waitForTimeout(250);
};
const fingerprint = () => p.evaluate(() => {
  const c = window.__cg.R.flatten({ scale: 1, grid: false });
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let h = 0;
  for (let i = 0; i < d.length; i++) h = (h * 31 + d[i]) >>> 0;
  return h;
});
/** How many pixels of the paths layer in a box have ink on them. */
const ink = (x0, y0, x1, y1) => p.evaluate(([a, b2, c, d]) => {
  const l = window.__cg.app.doc.layers.find((q) => q.kind === 'paths');
  window.__cg.R.rebuildLayer(l);
  const px = window.__cg.R.canvasFor(l).getContext('2d').getImageData(a, b2, c - a, d - b2).data;
  let n = 0;
  for (let i = 3; i < px.length; i += 4) if (px[i] > 60) n++;
  return n;
}, [x0, y0, x1, y1]);
const clickAt = async (x, y) => { const s = await M(x, y); await p.mouse.click(s.x, s.y); await p.waitForTimeout(200); };
const drawPath = async (pts) => {
  await tool('path');
  for (const [x, y] of pts) { const q = await M(x, y); await p.mouse.click(q.x, q.y); await p.waitForTimeout(110); }
  await p.keyboard.press('Enter');
  await p.waitForTimeout(300);
};
await p.evaluate(() => { window.__cg.app.doc.snap = 'off'; });


/* ========================================================================== *
 * Naming a river.
 * ========================================================================== */

// A straight river west to east along y = 400, 12 px wide. Its name, 22 px
// high, sits beside it: above the line as it reads, centred about 19 px up.
const Y = 400, X0 = 300, X1 = 1500, MID = (X0 + X1) / 2;
await setting('style', 'river');
await setting('width_river', 12);
await drawPath([[X0, Y], [X1, Y]]);
let river = (await paths()).find((o) => o.style === 'river');
t('a river is drawn to name', river && !('name' in river), JSON.stringify(river));
const fpBare = await fingerprint();
const above0 = await ink(MID - 80, Y - 34, MID + 80, Y - 12);
const below0 = await ink(MID - 80, Y + 12, MID + 80, Y + 34);
t('with no name there is nothing beside it', above0 === 0 && below0 === 0, `${above0} ${below0}`);

await tool('select');
await clickAt(500, Y);
let opts = await options('#selection-props');
t('the Selected panel offers a name and where it sits',
  'Name' in opts && 'Name size' in opts && opts['Name sits'] === 'beside' && 'Name along it' in opts && 'Name colour' in opts,
  Object.keys(opts).join(', '));
t('a river\'s name is lettered in water blue', opts['Name colour'] === '#2f5876', opts['Name colour']);
t('the panel shows a straight river\'s name in its middle', Math.abs(opts['Name along it'].value - 0.5) < 0.02,
  JSON.stringify(opts['Name along it']));

let before = await steps();
await setField('#selection-props', 'Name', 'the Silverrun');
river = (await paths()).find((o) => o.style === 'river');
t('the name is kept on the path', river.name === 'the Silverrun', river.name);
t('as one step, an Edit path', (await steps()) === before + 1 && (await lastStep()) === 'Edit path',
  `${await steps() - before} ${await lastStep()}`);
const above1 = await ink(MID - 80, Y - 34, MID + 80, Y - 12);
const below1 = await ink(MID - 80, Y + 12, MID + 80, Y + 34);
t('it is set beside the river, above the line', above1 > 300 && below1 === 0, `${above1} above, ${below1} below`);
const farEnd = await ink(X1 - 200, Y - 34, X1, Y - 12);
t('in the middle, not along the whole course', farEnd === 0, farEnd);

await setField('#selection-props', 'Name sits', 'on');
const aboveOn = await ink(MID - 80, Y - 40, MID + 80, Y - 20);
const onLine = await ink(MID - 80, Y - 6, MID + 80, Y + 6);
t('On the line moves it onto the river', aboveOn < above1 / 6 && onLine > 600, `${aboveOn} above, ${onLine} on`);
await setField('#selection-props', 'Name sits', 'beside');

await setField('#selection-props', 'Name size', 40);
const bigger = await ink(MID - 160, Y - 60, MID + 160, Y - 12);
t('Name size makes it bigger', bigger > above1 * 2, `${above1} -> ${bigger}`);
await undo();
river = (await paths()).find((o) => o.style === 'river');
t('and undoes on its own', !('nameSize' in river) && river.name === 'the Silverrun', JSON.stringify(river));


/* ========================================================================== *
 * Where along it.
 * ========================================================================== */

await p.keyboard.press('Escape');
await clickAt(500, Y);
before = await steps();
await setField('#selection-props', 'Name along it', 0.2);
river = (await paths()).find((o) => o.style === 'river');
t('Name along it moves the name and keeps the place', river.nameAlong === 0.2 && (await steps()) === before + 1,
  JSON.stringify(river));
const atFifth = await ink(X0 + 0.2 * (X1 - X0) - 60, Y - 34, X0 + 0.2 * (X1 - X0) + 60, Y - 12);
const atMid = await ink(MID - 60, Y - 34, MID + 60, Y - 12);
t('the name is drawn a fifth of the way along', atFifth > 300 && atMid === 0, `${atFifth} there, ${atMid} in the middle`);
t('a button hands its place back', !!(await p.$('#selection-props button[data-action="path-name-auto"]')));
await p.click('#selection-props button[data-action="path-name-auto"]');
await p.waitForTimeout(300);
river = (await paths()).find((o) => o.style === 'river');
t('which takes the place off the path, as a step', !('nameAlong' in river) && (await lastStep()) === 'Edit path',
  JSON.stringify(river));
t('and the name is back in the middle', (await ink(MID - 60, Y - 34, MID + 60, Y - 12)) > 300);
t('and the button goes', !(await p.$('#selection-props button[data-action="path-name-auto"]')));
await undo();
t('undo puts the place back', (await paths()).find((o) => o.style === 'river').nameAlong === 0.2);
await redo();
t('redo takes it off again', !('nameAlong' in (await paths()).find((o) => o.style === 'river')));

// The straightest stretch: a river that zigzags for its first third and runs
// straight after it gets its name on the straight.
const auto = await p.evaluate(() => {
  const R = window.__cg.R;
  // Straight for 600 px, then zigzagging for 1,340: the middle of the whole
  // course is deep in the zigzag, so a name merely centred would fail this.
  const zig = [{ x: 0, y: 600 }, { x: 300, y: 600 }, { x: 600, y: 600 }];
  for (let k = 1; k <= 10; k++) zig.push({ x: 600 + k * 60, y: k % 2 ? 480 : 600 });
  const zag = zig.slice().reverse();
  const line = [{ x: 0, y: 0 }, { x: 1000, y: 0 }];
  return {
    zig: R.pathNameAlong({ style: 'river', width: 10, points: zig, name: 'the Wending' }),
    zag: R.pathNameAlong({ style: 'river', width: 10, points: zag, name: 'the Wending' }),
    straight: R.pathNameAlong({ style: 'road', width: 7, points: line, name: 'the Long Road' }),
    long: R.pathNameAlong({ style: 'road', width: 7, points: [{ x: 0, y: 0 }, { x: 40, y: 0 }], name: 'A Name Far Longer Than Its Road' }),
    pinned: R.pathNameAlong({ style: 'road', width: 7, points: line, name: 'x', nameAlong: 0.3 }),
    nan: R.pathNameAlong({ style: 'road', width: 7, points: line, name: 'x', nameAlong: 'left' }),
    end: R.pathNameAlong({ style: 'road', width: 7, points: line, name: 'the Long Road', nameAlong: 0 }),
  };
});
// The straight is the first 0.31 of the way; a name 100-odd px long centred
// anywhere short of about 0.27 is wholly on it.
t('on its own a name finds the straightest stretch', auto.zig < 0.27, auto.zig);
t('measured the same from either end', Math.abs((1 - auto.zag) - auto.zig) < 0.02, `${auto.zig} ${auto.zag}`);
t('a ruler-straight path has its name in the middle', Math.abs(auto.straight - 0.5) < 0.01, auto.straight);
t('a name longer than its path is centred on it', Math.abs(auto.long - 0.5) < 0.01, auto.long);
t('a stored place is kept, a hand-edited one that is not a number ignored',
  Math.abs(auto.pinned - 0.3) < 0.001 && Math.abs(auto.nan - 0.5) < 0.01, JSON.stringify(auto));
t('a place at the very end is kept whole on the path', auto.end > 0.03 && auto.end < 0.12, auto.end);


/* ========================================================================== *
 * Reading the right way, and following the path.
 * ========================================================================== */

// Drawn east to west: the name still reads left to right, so "above as it
// reads" is still above on the page.
await p.keyboard.press('Escape');
const Y2 = 1100;
await drawPath([[1500, Y2], [300, Y2]]);
await p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'paths');
  const it = l.ops[l.ops.length - 1];
  it.name = 'the Backwater';
  window.__cg.R.invalidate(l);
});
const ab2 = await ink(MID - 80, Y2 - 34, MID + 80, Y2 - 12);
const be2 = await ink(MID - 80, Y2 + 12, MID + 80, Y2 + 34);
t('a river drawn east to west still has its name above it', ab2 > 300 && be2 === 0, `${ab2} above, ${be2} below`);

// A short stream that hooks back on itself, its name longer than it: set
// round the hook, the letters on its back would be upside down, so the name
// goes straight along the stretch instead. A U that only dips and climbs
// again keeps its curve, because none of it reads backwards.
const shapes = await p.evaluate(() => {
  const R = window.__cg.R;
  const hook = R.pathNameLine({ style: 'river', width: 6, name: 'the Long Hooked Brook',
    points: [{ x: 1650, y: 1250 }, { x: 1820, y: 1260 }, { x: 1870, y: 1320 }, { x: 1820, y: 1380 }, { x: 1700, y: 1370 }] });
  const dip = R.pathNameLine({ style: 'river', width: 6, name: 'the Dipping Brook',
    points: [{ x: 1500, y: 1250 }, { x: 1600, y: 1400 }, { x: 1700, y: 1450 }, { x: 1800, y: 1400 }, { x: 1900, y: 1250 }] });
  const forwards = (pts) => pts.every((q, k) => k === 0 || q.x - pts[k - 1].x > 0);
  // How far the line strays from the chord between its ends.
  const bend = (pts) => {
    const a = pts[0], z = pts[pts.length - 1];
    const L = Math.hypot(z.x - a.x, z.y - a.y);
    return Math.max(...pts.map((q) => Math.abs((z.x - a.x) * (a.y - q.y) - (a.x - q.x) * (z.y - a.y)) / L));
  };
  return { hookForwards: forwards(hook), hookBend: bend(hook), dipForwards: forwards(dip), dipBend: bend(dip) };
});
t('a name too long for a stream that hooks back is set straight, reading forwards',
  shapes.hookForwards && shapes.hookBend < 0.5, JSON.stringify(shapes));
t('while one on a stream that only dips keeps its curve', shapes.dipForwards && shapes.dipBend > 20,
  JSON.stringify(shapes));

// Moved with the Select tool, the name goes with it.
const fpNamed = await fingerprint();
await tool('select');
const from = await M(700, Y), to = await M(700, Y + 200);
await p.mouse.move(from.x, from.y);
await p.mouse.down();
await p.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
await p.mouse.move(to.x, to.y, { steps: 4 });
await p.mouse.up();
await p.waitForTimeout(400);
river = (await paths()).find((o) => o.style === 'river' && o.name === 'the Silverrun');
const moved = Math.round(river.points[0].y - Y);
const nowAbove = await ink(MID - 80, Y + moved - 34, MID + 80, Y + moved - 12);
const oldPlace = await ink(MID - 80, Y - 34, MID + 80, Y - 12);
t('a river moved takes its name with it', moved > 150 && nowAbove > 300 && oldPlace === 0,
  `moved ${moved}, ${nowAbove} at the new place, ${oldPlace} at the old`);
await undo();
t('and undoing the move brings both back', (await fingerprint()) === fpNamed);


/* ========================================================================== *
 * Showing and hiding, undo, sets, suggestions.
 * ========================================================================== */

await p.keyboard.press('Escape');
await p.evaluate(async () => {
  const app = await import('/js/app.js');
  app.setActiveLayer(window.__cg.app.doc.layers.find((l) => l.kind === 'paths').id);
});
await p.waitForTimeout(400);
const layerOpts = await options('#layer-props');
t('the paths layer has Show names', layerOpts['Show names'] === true, Object.keys(layerOpts).join(', '));
await setField('#layer-props', 'Show names', false);
t('turning it off hides every path name', (await ink(MID - 80, Y - 34, MID + 80, Y - 12)) === 0
  && (await ink(MID - 80, Y2 - 34, MID + 80, Y2 - 12)) === 0);
await setField('#layer-props', 'Show names', true);
t('and on brings them back', (await fingerprint()) === fpNamed);

// Undoing the name leaves the map as it was before it was given.
await p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'paths');
  l.ops.pop();
  window.__cg.R.invalidate(l);
});
await tool('select');
await clickAt(500, Y);
await setField('#selection-props', 'Name', '');
river = (await paths()).find((o) => o.style === 'river');
t('an empty name draws nothing', (await ink(MID - 80, Y - 34, MID + 80, Y - 12)) === 0, river.name);
const blank = await p.evaluate(() => window.__cg.R.pathNameAlong({ style: 'river', points: [{ x: 0, y: 0 }, { x: 9, y: 0 }], name: '   ' }));
t('nor does one of spaces', blank === 0.5, blank);
await undo();
t('undo gives the name back', (await paths()).find((o) => o.style === 'river').name === 'the Silverrun');

// A set of paths is offered the size and where the name sits, never one name.
await p.keyboard.press('Escape');
await setting('style', 'road');
await drawPath([[300, 800], [1500, 760]]);
await p.evaluate(async () => {
  const T = await import('/js/tools.js');
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'paths');
  T.selectObjects(l.ops.map((item) => ({ layer: l, item })));
});
await p.waitForTimeout(300);
opts = await options('#selection-props');
t('a set of paths is not offered one name or one place along',
  !('Name' in opts) && !('Name along it' in opts) && 'Name size' in opts && 'Name sits' in opts,
  Object.keys(opts).join(', '));
await p.keyboard.press('Escape');

// Suggest a name, in a road's words for a road.
await tool('select');
await clickAt(900, 780);
t('a held path offers Suggest a name', !!(await p.$('#selection-props button[data-action="suggest-name"]')));
before = await steps();
await p.click('#selection-props button[data-action="suggest-name"]');
await p.waitForSelector('.modal .name-chip');
const kind = await p.$eval('.modal select[data-names="kind"]', (s) => s.value);
const chip = await p.$eval('.modal .name-chip', (c) => c.dataset.name);
t('a road is offered names for a road', kind === 'road' && /Road|Way|Track/.test(chip), `${kind}: ${chip}`);
await p.click('.modal .name-chip');
await p.waitForTimeout(300);
const road = (await paths()).find((o) => o.style === 'road');
t('the one picked is the road\'s name, as one step', road.name === chip && (await steps()) === before + 1, road.name);
const kinds = await p.evaluate(async () => {
  const N = await import('/js/names.js');
  const R = window.__cg.R;
  return {
    map: Object.keys(R.PATH_STYLES).map((s) => s + ':' + N.kindForPathStyle(s)).join(' '),
    onMap: N.namesOnMap().includes('the Silverrun'),
    wall: N.suggestNames({ seed: 'w', kind: 'wall', count: 6 }),
  };
});
t('rivers, roads and walls each have their own words',
  kinds.map.includes('river:river') && kinds.map.includes('trail:road') && kinds.map.includes('citywall:wall'), kinds.map);
t('wall names are walls, dykes and edges', kinds.wall.length > 0 && kinds.wall.every((n) => /Wall|Dyke|Edge/.test(n)),
  kinds.wall.join(', '));
t('a path\'s name counts as one already on the map', kinds.onMap);
await p.keyboard.press('Escape');


/* ========================================================================== *
 * The round trip.
 * ========================================================================== */

const fpBefore = await fingerprint();
const opsBefore = JSON.stringify(await paths());
t('the names change the map', fpBefore !== fpBare);
await p.evaluate(async () => { await (await import('/js/app.js')).saveProject({ silent: true }); });
const slug = await p.evaluate(() => window.__cg.app.slug);
await p.reload({ waitUntil: 'networkidle' });
await ready(p);
await p.waitForFunction((sl) => window.__cg.app.slug === sl, slug, { timeout: 20000 }).catch(() => {});
await p.waitForTimeout(1500);
t('the names are kept in the map file', JSON.stringify(await paths()) === opsBefore);
const fpAfter = await fingerprint();
t('the named map reloads pixel-identical', fpAfter === fpBefore, `${fpBefore} vs ${fpAfter}`);
if (process.env.CG_SHOT_NAMES) {
  await p.evaluate(() => { window.__cg.R.compositeAll(); window.__cg.R.requestDraw(); });
  await p.waitForTimeout(300);
  await p.screenshot({ path: process.env.CG_SHOT_NAMES });
}


/* ========================================================================== *
 * The art of version 17: the churchyard.
 * ========================================================================== */

const TEXTURES = ['ledger-stones', 'moss', 'bone-field'];
const TEX_GROUPS = ['floor', 'land', 'land'];
const TEX_LABELS = ['Ledger Stones', 'Moss', 'Scattered Bones'];
const STAMPS = ['headstone', 'stone-cross', 'tomb-chest', 'mausoleum', 'lych-gate', 'yew', 'open-grave', 'coffin'];
const STAMP_LABELS = ['Grave', 'Churchyard Cross', 'Table Tomb', 'Mausoleum', 'Lych-gate', 'Yew', 'Open Grave', 'Coffin on a Bier'];

const art = await p.evaluate(async () => {
  const j = await (await fetch('/api/packs')).json();
  return j.packs.find((k) => k.id === 'starter').artVersion;
});
t('the starter pack is at art version 17 or later', art >= 17, art);

const lib = await p.evaluate(async ([tex, st]) => {
  const A = await import('/js/assets.js');
  const get = (id) => A.library.byId.get(id);
  return {
    textures: tex.map((n) => get('starter/' + n)).map((a) => a && [a.kind, a.group, a.tileable, a.label]),
    stamps: st.map((n) => [0, 2, 3].map((v) => get('starter/' + n + (v ? '-' + v : '')))
      .map((a) => a && [a.kind, a.group, a.label])),
  };
}, [TEXTURES, STAMPS]);
t('three churchyard textures are in the library, named',
  lib.textures.every((a, i) => a && a[0] === 'terrain' && a[1] === TEX_GROUPS[i] && a[2] === true && a[3] === TEX_LABELS[i]),
  JSON.stringify(lib.textures));
t('eight graveyard symbols, three variants of each, named',
  lib.stamps.every((v, i) => v.every((a) => a && a[0] === 'stamp' && a[1] === 'graveyard' && a[2] === STAMP_LABELS[i])),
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

// The symbols, put down with the Stamp tool on a battle map of their own.
await newMap(p, { name: 'Churchyard Art Check', kind: 'battle', size: '20x15' });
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
if (process.env.CG_SHOT_GRAVE) {
  await p.keyboard.press('Escape');
  await p.screenshot({ path: process.env.CG_SHOT_GRAVE });
}


/* ========================================================================== */

t('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
for (const [s, n, note] of out) console.log(`${s}  ${n}${note ? '  -- ' + note : ''}`);
console.log(`\n${out.length - fails}/${out.length} passed`);
await b.close();
process.exit(fails ? 1 : 0);

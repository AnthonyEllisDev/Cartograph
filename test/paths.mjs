/* Path kinds: fences, hedges, stone walls, palisades, cliffs and sea routes.
 *
 * Start the server first:  python3 app.py --no-browser --port 7871
 * Then:                    node test/paths.mjs [http://127.0.0.1:7871]
 *
 * A battle map gets a paths layer in one undoable step; the Path tool draws
 * every kind with its own width and colour; a cliff's teeth hang off the
 * right-hand side and "Run it the other way" moves them; a path can be picked
 * up anywhere along its line; a remembered or saved kind this build does not
 * know draws as a river; and a map with every kind reloads pixel-identical.
 * Then the garden art (version 13): three textures and eight symbols.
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
await newMap(p, { name: 'Hedge and Ditch', kind: 'battle', size: '20x15' });

const M = (mx, my) => p.evaluate(([x, y]) => {
  const s = window.__cg.mapToScreen(x, y);
  const r = document.getElementById('canvas').getBoundingClientRect();
  return { x: r.left + s.x, y: r.top + s.y };
}, [mx, my]);
const kinds = () => p.evaluate(() => window.__cg.app.doc.layers.map((l) => l.kind));
const paths = () => p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'paths');
  return l ? l.ops : null;
});
const steps = () => p.evaluate(() => window.__cg.history.past.length);
const lastStep = () => p.evaluate(() => {
  const h = window.__cg.history.past;
  return h.length ? h[h.length - 1].label : '';
});
const undo = () => p.evaluate(async () => (await import('/js/history.js')).undo());
const redo = () => p.evaluate(async () => (await import('/js/history.js')).redo());
const lastToast = () => p.evaluate(() => {
  const all = document.querySelectorAll('.toast');
  return all.length ? all[all.length - 1].textContent : '';
});
const setting = (key, value) => p.evaluate(async ([k, v]) => {
  const { setToolSetting } = await import('/js/app.js');
  setToolSetting('path', k, v);
  window.dispatchEvent(new CustomEvent('cartograph:tool-options'));
}, [key, value]);
const fingerprint = () => p.evaluate(() => {
  const c = window.__cg.R.flatten({ scale: 1, grid: false });
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let h = 0;
  for (let i = 0; i < d.length; i++) h = (h * 31 + d[i]) >>> 0;
  return h;
});
// How much of a small square of the paths layer is covered, 0 to 255: read
// from the layer itself so the floor under it cannot muddy the reading.
const ink = (x, y, r = 3) => p.evaluate(([mx, my, rr]) => {
  const R = window.__cg.R;
  const l = window.__cg.app.doc.layers.find((q) => q.kind === 'paths');
  const d = R.canvasFor(l).getContext('2d').getImageData(mx - rr, my - rr, rr * 2 + 1, rr * 2 + 1).data;
  let s = 0;
  for (let i = 3; i < d.length; i += 4) s += d[i];
  return Math.round(s / (d.length / 4));
}, [x, y, r]);
// The same over a band six pixels tall and six hundred long, either side of
// a cliff: wide enough that it does not matter where each tooth fell.
const strip = (y) => p.evaluate((my) => {
  const R = window.__cg.R;
  const l = window.__cg.app.doc.layers.find((q) => q.kind === 'paths');
  const d = R.canvasFor(l).getContext('2d').getImageData(400, my - 3, 600, 6).data;
  let s = 0;
  for (let i = 3; i < d.length; i += 4) s += d[i];
  return Math.round(s / (d.length / 4));
}, y);
const route = async (pts) => {
  for (const [x, y] of pts) {
    const q = await M(x, y);
    await p.mouse.click(q.x, q.y);
    await p.waitForTimeout(120);
  }
  await p.keyboard.press('Enter');
  await p.waitForTimeout(250);
};
// Snapping would move the clicks onto the grid; these checks want them where
// they were put.
await p.evaluate(() => { window.__cg.app.doc.snap = 'off'; });


/* ========================================================================== *
 * A paths layer for a battle map.
 * ========================================================================== */

t('a new battle map has no paths layer', !(await kinds()).includes('paths'), (await kinds()).join(' '));
await p.click('.tool[data-tool="path"]');
await p.waitForTimeout(200);
{
  const q = await M(300, 300);
  await p.mouse.click(q.x, q.y);
  await p.waitForTimeout(250);
}
t('the Path tool says where to get one', /\+ in the Layers panel/.test(await lastToast()), await lastToast());
await p.keyboard.press('Escape');

const before = await steps();
await p.click('#btn-add-layer');
await p.waitForTimeout(300);
await p.selectOption('.modal select', 'paths');
await p.click('.modal .btn-primary');
await p.waitForTimeout(400);
let ks = await kinds();
t('+ adds a paths layer', ks.filter((k) => k === 'paths').length === 1, ks.join(' '));
t('it goes directly under the stamps', ks.indexOf('paths') === ks.indexOf('objects') - 1, ks.join(' '));
t('adding it is one step in the history',
  (await steps()) === before + 1 && (await lastStep()) === 'Add paths layer', await lastStep());
await undo();
ks = await kinds();
t('undo takes it away', !ks.includes('paths'), ks.join(' '));
await redo();
ks = await kinds();
t('redo puts it back where it was', ks.indexOf('paths') === ks.indexOf('objects') - 1, ks.join(' '));
const active = await p.evaluate(() => {
  const a = window.__cg.app;
  return (a.doc.layers.find((l) => l.id === a.activeLayerId) || {}).kind;
});
t('and makes it the active layer', active === 'paths', active);
await p.keyboard.press('Control+k');
await p.waitForTimeout(250);
await p.keyboard.type('paths layer');
await p.waitForTimeout(250);
const inPalette = await p.evaluate(() => document.body.innerText.includes('Add a paths layer'));
await p.keyboard.press('Escape');
await p.waitForTimeout(150);
t('the command palette offers it too', inPalette);


/* ========================================================================== *
 * Every kind, drawn with the tool.
 * ========================================================================== */

await p.click('.tool[data-tool="path"]');
await p.waitForTimeout(200);
const offered = await p.evaluate(() => [...document.querySelectorAll('#tool-options select option')].map((o) => o.value));
const NEW = ['fence', 'hedge', 'stonewall', 'palisade', 'cliff', 'searoute'];
t('the Kind list has the six new kinds and the four old',
  ['river', 'road', 'trail', 'border', ...NEW].every((k) => offered.includes(k)), offered.join(' '));

await setting('style', 'fence');
await p.waitForTimeout(150);
const toolOpts = await p.evaluate(() => {
  const box = [...document.querySelectorAll('#tool-options label.check')].find((l) => l.textContent.includes('Sharp corners'));
  return box ? box.querySelector('input').checked : null;
});
t('the tool offers Sharp corners, ticked for a fence', toolOpts === true, toolOpts);

const PRESET = {
  fence: [6, '#8a5c38'], hedge: [24, '#3f6a34'], stonewall: [12, '#a09888'],
  palisade: [10, '#7a5634'], cliff: [18, '#3a2c1e'], searoute: [3, '#7a2f2a'],
};
const ROWS = { fence: 120, hedge: 260, stonewall: 400, palisade: 540, cliff: 680, searoute: 860 };
let drewAll = true;
const notes = [];
for (const k of NEW) {
  await setting('style', k);
  await p.waitForTimeout(100);
  const fp0 = await fingerprint();
  const n0 = await steps();
  const y = ROWS[k];
  await route([[120, y], [520, y + 30], [900, y - 20], [1280, y]]);
  const ops = await paths();
  const op = ops[ops.length - 1];
  const ok = op.style === k && op.width === PRESET[k][0] && op.color === PRESET[k][1]
    && op.points.length === 4 && (await steps()) === n0 + 1 && (await fingerprint()) !== fp0;
  if (!ok) { drewAll = false; notes.push(`${k}: ${JSON.stringify([op.style, op.width, op.color, op.points.length])}`); }
}
t('each kind draws with its own width and colour, one step each', drewAll, notes.join(' | '));
t('the step is labelled Path', (await lastStep()) === 'Path', await lastStep());

// The same layer rebuilt twice: nothing along a path is left to chance.
const again = await p.evaluate(() => {
  const R = window.__cg.R;
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'paths');
  const fp = () => {
    R.rebuildLayer(l); R.compositeAll();
    const c = R.flatten({ scale: 1, grid: false });
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let h = 0; for (let i = 0; i < d.length; i++) h = (h * 31 + d[i]) >>> 0; return h;
  };
  return [fp(), fp()];
});
t('a rebuild draws the jitter the same every time', again[0] === again[1], again.join(' vs '));

// A fence's posts: the ink at a post is darker than the ink halfway between.
const fenceInk = await ink(120, 120, 2);
t('the fence has a post where it starts', fenceInk > 60, fenceInk);


/* ========================================================================== *
 * Which side a cliff falls, and turning it round.
 * ========================================================================== */

await setting('style', 'cliff');
await route([[200, 960], [1200, 960]]);
const below = await strip(966), above = await strip(954);
t('a cliff drawn left to right hangs its teeth below the line', below > above + 10, `below ${below}, above ${above}`);

// Picked up mid-line, far from either clicked point.
await p.click('.tool[data-tool="select"]');
await p.waitForTimeout(200);
{
  const q = await M(700, 960);
  await p.mouse.click(q.x, q.y);
  await p.waitForTimeout(300);
}
const held = await p.evaluate(async () => {
  const T = await import('/js/tools.js');
  const s = T.selectedObject();
  return s ? [s.layer.kind, s.item.style, s.item.points.length] : null;
});
t('a path can be picked up halfway along', held && held[0] === 'paths' && held[1] === 'cliff', JSON.stringify(held));
const panel = await p.evaluate(() => [...document.querySelectorAll('#selection-props label, #selection-props option')].map((e) => e.textContent.trim()));
t('the Selected panel offers Run it the other way, Sharp corners and every kind',
  panel.includes('Run it the other way') && panel.includes('Sharp corners')
  && panel.includes('Hedge') && panel.includes('Sea route'), panel.join('|'));
t('a cliff is curved unless asked', held && !(await paths()).find((o) => o.style === 'cliff').sharp);

const n1 = await steps();
await p.click('#selection-props label.check:has-text("Run it the other way") input');
await p.waitForTimeout(300);
const flipped = await p.evaluate(async () => (await import('/js/tools.js')).selectedObject().item.flip);
const below2 = await strip(966), above2 = await strip(954);
t('Run it the other way moves the teeth above', flipped === true && above2 > below2 + 10, `below ${below2}, above ${above2}`);
t('as one step in the history', (await steps()) === n1 + 1 && (await lastStep()) === 'Edit path', await lastStep());
const ptsKept = await p.evaluate(async () => JSON.stringify((await import('/js/tools.js')).selectedObject().item.points
  .map((q) => [Math.round(q.x), Math.round(q.y)])));
t('and leaves the points as they were drawn', ptsKept === '[[200,960],[1200,960]]', ptsKept);
await undo();
const below3 = await strip(966), above3 = await strip(954);
t('undo puts them back below', below3 > above3 + 10, `below ${below3}, above ${above3}`);
await redo();

// Mirrored left for right, a cliff falls the same way it did: the teeth were
// above, and the mirror image of the cliff has them above.
await p.evaluate(async () => {
  const T = await import('/js/tools.js');
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'paths');
  T.selectObject(l, l.ops.find((o) => o.style === 'cliff' && o.points.length === 2));
  (await import('/js/transform.js')).mirrorSelection('x');
});
await p.waitForTimeout(300);
const below4 = await strip(966), above4 = await strip(954);
const mirrored = await p.evaluate(() => window.__cg.app.doc.layers.find((x) => x.kind === 'paths').ops
  .find((o) => o.style === 'cliff' && o.points.length === 2));
t('a mirrored cliff keeps its teeth on the same side',
  above4 > below4 + 10 && !mirrored.flip && Math.round(mirrored.points[0].x) === 1200,
  `below ${below4}, above ${above4}, flip ${mirrored.flip}`);
await undo();

// A two-post fence: grabbed between its posts.
await p.click('.tool[data-tool="path"]');
await setting('style', 'fence');
await route([[100, 40], [1300, 40]]);
await p.click('.tool[data-tool="select"]');
await p.waitForTimeout(200);
{
  const q = await M(704, 41);
  await p.mouse.click(q.x, q.y);
  await p.waitForTimeout(300);
}
const fenceHeld = await p.evaluate(async () => {
  const s = (await import('/js/tools.js')).selectedObject();
  return s && s.item.style;
});
t('a straight fence is picked up between its ends', fenceHeld === 'fence', fenceHeld);
{
  const q = await M(704, 90);
  await p.mouse.click(q.x, q.y);
  await p.waitForTimeout(300);
}
const missed = await p.evaluate(async () => {
  const s = (await import('/js/tools.js')).selectedObject();
  return s ? s.item.style : null;
});
t('but not from fifty pixels off it', missed !== 'fence', missed);

// Changing the kind of a drawn path is one step too.
await p.evaluate(async () => {
  const T = await import('/js/tools.js');
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'paths');
  T.selectObject(l, l.ops[l.ops.length - 1]);
});
await p.waitForTimeout(300);
const n2 = await steps();
await p.selectOption('#selection-props select >> nth=0', 'hedge');
await p.waitForTimeout(300);
const asHedge = (await paths()).slice(-1)[0].style;
t('the Selected panel turns a fence into a hedge in one step',
  asHedge === 'hedge' && (await steps()) === n2 + 1, `${asHedge}, ${(await steps()) - n2} steps`);
await undo();
t('and undo turns it back', (await paths()).slice(-1)[0].style === 'fence');


/* ========================================================================== *
 * Kinds this build does not know.
 * ========================================================================== */

await p.click('.tool[data-tool="path"]');
await setting('style', 'monorail');
await p.waitForTimeout(150);
await route([[1340, 100], [1340, 900]]);
const odd = (await paths()).slice(-1)[0];
t('a remembered kind this build lacks draws a river', odd.style === 'river' && odd.width === 14, JSON.stringify([odd.style, odd.width]));
const fromFile = await p.evaluate(() => {
  const R = window.__cg.R;
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'paths');
  l.ops.push({ id: 'p-odd', style: 'zipline', width: 5, color: '#123456', points: [{ x: 40, y: 200 }, { x: 40, y: 600 }] });
  try { R.rebuildLayer(l); R.compositeAll(); return 'ok'; } catch (e) { return String(e); }
  finally { l.ops.pop(); R.rebuildLayer(l); R.compositeAll(); }
});
t('a kind in a file this build lacks draws without an error', fromFile === 'ok', fromFile);

// A locked paths layer is said to be locked, not missing.
await p.evaluate(() => { window.__cg.app.doc.layers.find((x) => x.kind === 'paths').locked = true; });
{
  const q = await M(500, 500);
  await p.mouse.click(q.x, q.y);
  await p.waitForTimeout(250);
}
t('a locked paths layer is called locked', /locked/.test(await lastToast()), await lastToast());
await p.keyboard.press('Escape');
await p.evaluate(() => { window.__cg.app.doc.layers.find((x) => x.kind === 'paths').locked = false; });
await setting('style', 'river');


/* the round trip ----------------------------------------------------------- */

const fpBefore = await fingerprint();
const opsBefore = JSON.stringify(await paths());
await p.evaluate(async () => { await (await import('/js/app.js')).saveProject({ silent: true }); });
const slug = await p.evaluate(() => window.__cg.app.slug);
await p.reload({ waitUntil: 'networkidle' });
await ready(p);
await p.waitForFunction((sl) => window.__cg.app.slug === sl, slug, { timeout: 20000 }).catch(() => {});
await p.waitForTimeout(1500);
t('the paths are kept in the map file', JSON.stringify(await paths()) === opsBefore);
const fpAfter = await fingerprint();
t('a map with every kind reloads pixel-identical', fpAfter === fpBefore, `${fpBefore} vs ${fpAfter}`);
if (process.env.CG_SHOT_PATHS) await p.screenshot({ path: process.env.CG_SHOT_PATHS });


/* ========================================================================== *
 * The garden art (version 13): three textures and eight symbols.
 * ========================================================================== */

const TEXTURES = ['gravel', 'lawn', 'quarry-tiles'];
const TEX_GROUPS = ['floor', 'land', 'floor'];
const STAMPS = ['topiary', 'sundial', 'garden-bench', 'herb-bed', 'rose-arch', 'bird-bath', 'gazebo', 'cold-frame'];
const LABELS = ['Topiary', 'Sundial', 'Garden Bench', 'Herb Bed', 'Rose Arch', 'Bird Bath', 'Gazebo', 'Cold Frame'];

await newMap(p, { name: 'Garden Art Check', kind: 'battle', size: '20x15' });
const lib = await p.evaluate(async ([tex, st]) => {
  const A = await import('/js/assets.js');
  const get = (id) => A.library.byId.get(id);
  return {
    textures: tex.map((n) => get('starter/' + n)).map((a) => a && [a.kind, a.group, a.tileable]),
    stamps: st.map((n) => [0, 2, 3].map((v) => get('starter/' + n + (v ? '-' + v : '')))
      .map((a) => a && [a.kind, a.group])),
  };
}, [TEXTURES, STAMPS]);
t('three garden textures are in the library',
  lib.textures.every((a, i) => a && a[0] === 'terrain' && a[1] === TEX_GROUPS[i] && a[2] === true), JSON.stringify(lib.textures));
t('eight garden symbols, three variants of each',
  lib.stamps.every((v) => v.every((a) => a && a[0] === 'stamp' && a[1] === 'garden')),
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
    const diff = (a, b2) => Math.abs(d[a] - d[b2]) + Math.abs(d[a + 1] - d[b2 + 1]) + Math.abs(d[a + 2] - d[b2 + 2]);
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

// A garden: lawn and gravel from the Room tool, a scullery of quarry tiles,
// hedges and a fence round it, and the symbols stood in it.
const C = 70;
const drag = async (from, to) => {
  const a = await M(...from), z = await M(...to);
  await p.mouse.move(a.x, a.y);
  await p.mouse.down();
  for (let i = 1; i <= 6; i++) await p.mouse.move(a.x + (z.x - a.x) * i / 6, a.y + (z.y - a.y) * i / 6);
  await p.mouse.up();
  await p.waitForTimeout(300);
};
const room = (x0, y0, x1, y1) => drag([x0 * C + 9, y0 * C - 7], [x1 * C - 11, y1 * C + 6]);
const pickTexture = async (label) => {
  await p.fill('#asset-picker input[type=text]', label.toLowerCase());
  await p.waitForTimeout(250);
  await p.click(`#asset-picker .asset[title="${label}"] >> nth=0`);
  await p.waitForTimeout(400);
  await p.fill('#asset-picker input[type=text]', '');
};
await p.click('.tool[data-tool="room"]');
await p.waitForTimeout(200);
await p.evaluate(async () => {
  const { setToolSetting } = await import('/js/app.js');
  setToolSetting('room', 'mode', 'add');
  setToolSetting('room', 'shade', false);
  window.dispatchEvent(new CustomEvent('cartograph:tool-options'));
});
const TEX_LABELS = ['Striped Lawn', 'Garden Gravel', 'Quarry Tiles'];
const ROOMS = [[1, 1, 13, 14], [6, 1, 8, 14], [14, 1, 19, 8]];
for (let i = 0; i < TEX_LABELS.length; i++) {
  await pickTexture(TEX_LABELS[i]);
  await room(...ROOMS[i]);
}
const floors = await p.evaluate(() => window.__cg.app.doc.layers.find((l) => l.kind === 'raster').ops
  .filter((o) => o.gen && o.gen.kind === 'rooms').map((o) => o.tex));
t('each can floor a room', TEXTURES.every((n) => floors.includes('starter/' + n)), floors.join());

await p.evaluate(async () => (await import('/js/ui.js')).addPathsLayer());
await p.click('.tool[data-tool="path"]');
await p.evaluate(() => { window.__cg.app.doc.snap = 'off'; });
await setting('style', 'hedge');
await route([[70, 70], [70, 1000], [910, 1000], [910, 70]]);
await setting('style', 'stonewall');
await route([[980, 600], [1330, 600]]);
await setting('style', 'fence');
await route([[980, 680], [1330, 680], [1330, 1030]]);
await setting('style', 'palisade');
await route([[1000, 760], [1000, 1030]]);

// Field boundaries turn corners: the fence round the corner of the yard
// goes through the corner it was clicked at, and a curved one cuts it.
const corner = async (sharp) => p.evaluate(([sh]) => {
  const R = window.__cg.R;
  const l = window.__cg.app.doc.layers.find((q) => q.kind === 'paths');
  const f = l.ops.find((o) => o.style === 'fence');
  const was = f.sharp;
  if (sh) f.sharp = true; else delete f.sharp;
  R.rebuildLayer(l);
  const d = R.canvasFor(l).getContext('2d').getImageData(1307, 677, 7, 7).data;
  let a = 0; for (let i = 3; i < d.length; i += 4) a += d[i];
  if (was) f.sharp = was; else delete f.sharp;
  R.rebuildLayer(l); R.compositeAll();
  return [f.sharp === true, Math.round(a / 49)];
}, [sharp]);
const sharpCorner = await corner(true), roundCorner = await corner(false);
t('a fence is drawn with sharp corners, through the corner clicked',
  sharpCorner[0] && sharpCorner[1] > 100 && roundCorner[1] < 20, `${sharpCorner} / ${roundCorner}`);
const roads = await p.evaluate(() => window.__cg.app.doc.layers.find((q) => q.kind === 'paths').ops
  .map((o) => o.style + ':' + !!o.sharp).join(' '));
t('fences, hedges, walls and palisades are sharp by default', roads === 'hedge:true stonewall:true fence:true palisade:true', roads);

await p.evaluate(async () => {
  const A = await import('/js/app.js');
  A.setActiveLayer(A.app.doc.layers.find((l) => l.kind === 'objects').id);
});
await p.click('.tool[data-tool="stamp"]');
await p.waitForTimeout(200);
const spots = [[250, 250], [490, 500], [490, 160], [250, 820], [490, 960], [740, 250], [740, 760], [1150, 900]];
for (let i = 0; i < LABELS.length; i++) {
  await p.fill('#asset-picker input[type=text]', LABELS[i].toLowerCase());
  await p.waitForTimeout(120);
  await p.click(`#asset-picker .asset[title="${LABELS[i]}"] >> nth=0`);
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
if (process.env.CG_SHOT) await p.screenshot({ path: process.env.CG_SHOT });

t('no console errors', errs.length === 0, errs.join(' | '));

for (const [r, name, note] of out) console.log(`${r}  ${name}  ${note}`);
console.log(`\n${out.length - fails}/${out.length} passed`);
await b.close();
process.exit(fails ? 1 : 0);

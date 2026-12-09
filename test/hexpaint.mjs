/* Hex paint: whole hexes filled with a texture, a drag, a flood and a clear,
 * and the hex-crawl art that came with it.
 *
 * Start the server first:  python3 app.py --no-browser --port 7871
 * Then:                    node test/hexpaint.mjs [http://127.0.0.1:7871]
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

/* helpers ------------------------------------------------------------------ */

const M = (mx, my) => p.evaluate(([x, y]) => {
  const s = window.__cg.mapToScreen(x, y);
  const r = document.getElementById('canvas').getBoundingClientRect();
  return { x: r.left + s.x, y: r.top + s.y };
}, [mx, my]);
const tool = async (n) => { await p.click(`.tool[data-tool="${n}"]`); await p.waitForTimeout(200); };
const setOption = (key, value) => p.evaluate(async ([k, v]) => {
  const { setToolSetting } = await import('/js/app.js');
  setToolSetting('hexpaint', k, v);
  window.dispatchEvent(new CustomEvent('cartograph:tool-options'));
}, [key, value]);
const pickTexture = async (label) => {
  await p.fill('#asset-picker input[type=text]', label.toLowerCase());
  await p.waitForTimeout(250);
  await p.click(`#asset-picker .asset[title="${label}"] >> nth=0`);
  await p.waitForTimeout(400);
  await p.fill('#asset-picker input[type=text]', '');
};
/** The centre of hex (q, r) in map pixels. */
const centre = (q, r) => p.evaluate(async ([q, r]) => {
  const hex = await import('/js/hex.js');
  const { gridLayer } = await import('/js/doc.js');
  return hex.toPixel(gridLayer(window.__cg.app.doc), q, r);
}, [q, r]);
const clickHex = async (q, r) => {
  const c = await centre(q, r);
  const s = await M(c.x, c.y);
  await p.mouse.click(s.x, s.y);
  await p.waitForTimeout(300);
};
const dragHexes = async (a, z, steps = 3) => {
  const ca = await centre(...a), cz = await centre(...z);
  const sa = await M(ca.x, ca.y), sz = await M(cz.x, cz.y);
  await p.mouse.move(sa.x, sa.y);
  await p.mouse.down();
  // Few steps on purpose: the tool must fill the hexes between two pointer
  // events itself, not rely on an event landing in each one.
  for (let i = 1; i <= steps; i++) await p.mouse.move(sa.x + (sz.x - sa.x) * i / steps, sa.y + (sz.y - sa.y) * i / steps);
  await p.mouse.up();
  await p.waitForTimeout(350);
};
/** Which hexes the paint layer holds, read the way the tool reads them. */
const state = () => p.evaluate(async () => {
  const H = await import('/js/hexpaint.js');
  const d = window.__cg.app.doc;
  const paint = d.layers.find((l) => l.kind === 'raster');
  const grid = H.hexGrid(d);
  const hexes = grid ? Object.fromEntries(H.readHexes(grid, paint)) : {};
  return JSON.parse(JSON.stringify({
    fills: paint.ops.filter((o) => o.gen && o.gen.kind === 'hexes'),
    ops: paint.ops.map((o) => (o.gen && o.gen.kind) || o.t),
    hexes,
    history: window.__cg.history.past.length,
    label: (window.__cg.history.past[window.__cg.history.past.length - 1] || {}).label,
  }));
});
const flat = (x, y) => p.evaluate(([mx, my]) => {
  const c = window.__cg.R.flatten({ scale: 1, grid: false });
  const d = c.getContext('2d').getImageData(Math.round(mx), Math.round(my), 1, 1).data;
  return [d[0], d[1], d[2]];
}, [x, y]);
const fingerprint = () => p.evaluate(() => {
  const c = window.__cg.R.flatten({ scale: 0.125 });
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let h = 0;
  for (let i = 0; i < d.length; i++) h = (h * 31 + d[i]) >>> 0;
  return h;
});
const undo = () => p.evaluate(async () => (await import('/js/history.js')).undo());
const redo = () => p.evaluate(async () => (await import('/js/history.js')).redo());
const lastToast = () => p.evaluate(() => {
  const all = document.querySelectorAll('.toast');
  return all.length ? all[all.length - 1].textContent : '';
});
const same = (a, b) => a.every((v, i) => v === b[i]);



/* the tool ------------------------------------------------------------------ */

await newMap(p, { name: 'Hex Paint Check', kind: 'hex', size: '20x14' });
t('the hex paint tool is in the toolbar', await p.$('.tool[data-tool="hexpaint"]') !== null);
await p.mouse.move(5, 500);
await p.keyboard.press('x');
await p.waitForTimeout(200);
t('X picks it up', await p.evaluate(async () => (await import('/js/tools.js')).currentTool().id) === 'hexpaint');
await tool('hexpaint');
const banner = await p.evaluate(() => document.getElementById('tool-options').textContent);
t('its panel says it draws on the Terrain layer', /Terrain/.test(banner), banner.slice(0, 80));
t('and shows a texture picker', await p.$('#asset-picker .asset') !== null);
await setOption('mode', 'paint');
await setOption('radius', 0);
await pickTexture('Grassland');

/* one hex ------------------------------------------------------------------- */

const c55 = await centre(5, 5);
const c65 = await centre(6, 5);
const inBefore = await flat(c55.x, c55.y);
const nbBefore = await flat(c65.x, c65.y);
const h0 = (await state()).history;
await clickHex(5, 5);
let s = await state();
t('a click fills one hex', s.fills.length === 1 && s.fills[0].tex === 'starter/grass' && s.fills[0].rings.length === 1,
  JSON.stringify(s.hexes));
t('as one step in the history', s.history === h0 + 1 && s.label === 'Hex paint', s.label);
const ringOk = await p.evaluate(async (ring) => {
  const hex = await import('/js/hex.js');
  const { gridLayer } = await import('/js/doc.js');
  const cs = hex.corners(gridLayer(window.__cg.app.doc), 5, 5);
  return cs.every((c, i) => Math.abs(c.x - ring[2 * i]) < 0.01 && Math.abs(c.y - ring[2 * i + 1]) < 0.01);
}, s.fills[0].rings[0]);
t('its ring is that hex\'s six corners', ringOk);
t('the hex is drawn', !same(await flat(c55.x, c55.y), inBefore));
t('and its neighbour is not', same(await flat(c65.x, c65.y), nbBefore));
// Just inside the hex's own edge, on the side towards the neighbour: a round
// brush would have missed this, or spilled past it.
const edgeIn = await flat(c55.x + (c65.x - c55.x) * 0.45, c55.y + (c65.y - c55.y) * 0.45);
t('right out to its edge', !same(edgeIn, inBefore) || !same(edgeIn, nbBefore));

await clickHex(5, 5);
t('painting it again with the same texture pushes nothing', (await state()).history === h0 + 1);

/* a drag -------------------------------------------------------------------- */

await dragHexes([2, 9], [9, 6], 2);
s = await state();
const line = await p.evaluate(async () => {
  const hex = await import('/js/hex.js');
  return hex.line({ q: 2, r: 9 }, { q: 9, r: 6 }).map((h) => h.q + ',' + h.r);
});
t('a drag fills every hex along its line, with none missed between events',
  line.every((k) => s.hexes[k] === 'starter/grass'), line.filter((k) => !s.hexes[k]).join(' '));
t('and is still one op for the one texture', s.fills.length === 1);
t('and one step', s.label === 'Hex paint' && s.history === h0 + 2);

/* a second texture ---------------------------------------------------------- */

await pickTexture('Jungle');
await clickHex(5, 5);
s = await state();
t('a second texture is a second op', s.fills.length === 2 && s.fills.map((f) => f.tex).sort().join() === 'starter/grass,starter/jungle');
t('and the hex changes hands rather than being painted twice', s.hexes['5,5'] === 'starter/jungle'
  && s.fills.reduce((n, f) => n + f.rings.length, 0) === Object.keys(s.hexes).length);

await setOption('radius', 1);
await clickHex(12, 2);
s = await state();
const ring1 = ['12,2', '13,2', '13,1', '12,1', '11,2', '11,3', '12,3'];
t('a one-ring brush fills seven hexes', ring1.every((k) => s.hexes[k] === 'starter/jungle'), ring1.map((k) => s.hexes[k]).join());
await setOption('radius', 0);

/* undo and redo ------------------------------------------------------------- */

const before = await state();
await undo();
s = await state();
t('undo takes the brush stroke back', ring1.every((k) => !s.hexes[k]) && s.hexes['5,5'] === 'starter/jungle');
await redo();
s = await state();
t('and redo puts it back', JSON.stringify(s.fills) === JSON.stringify(before.fills));

/* clear --------------------------------------------------------------------- */

await setOption('mode', 'clear');
await clickHex(5, 5);
s = await state();
t('Clear takes a hex\'s fill off', !s.hexes['5,5'] && s.label === 'Clear hexes', s.label);
t('and the picture under it comes back', same(await flat(c55.x, c55.y), inBefore));
await setOption('radius', 1);
await clickHex(12, 2);
await setOption('radius', 0);
s = await state();
t('clearing a texture\'s last hexes drops its op', s.fills.length === 1 && s.fills[0].tex === 'starter/grass', s.fills.map((f) => f.tex).join());

/* fill ---------------------------------------------------------------------- */

await setOption('mode', 'fill');
await pickTexture('Heather Moor');
const onMap = await p.evaluate(async () => {
  const H = await import('/js/hexpaint.js');
  const d = window.__cg.app.doc;
  return H.hexesOnMap(d, H.hexGrid(d)).size;
});
const grassBefore = Object.values((await state()).hexes).filter((v) => v === 'starter/grass').length;
await clickHex(15, 3);
s = await state();
const heath = Object.values(s.hexes).filter((v) => v === 'starter/heath').length;
t('Fill on empty hexes fills every empty hex it can reach', heath === onMap - grassBefore && s.label === 'Fill hexes',
  `${heath} of ${onMap - grassBefore}`);
t('and leaves the painted ones alone', Object.values(s.hexes).filter((v) => v === 'starter/grass').length === grassBefore);
await pickTexture('Badlands');
await clickHex(2, 9);
s = await state();
t('Fill on a painted hex swaps the run joined to it', !Object.values(s.hexes).includes('starter/grass')
  && Object.values(s.hexes).filter((v) => v === 'starter/badlands').length === grassBefore);
await undo(); await undo();
s = await state();
t('each fill undoes as one step', Object.values(s.hexes).filter((v) => v === 'starter/grass').length === grassBefore
  && !Object.values(s.hexes).includes('starter/heath'));

/* the edge of the map ------------------------------------------------------- */

await setOption('mode', 'paint');
await pickTexture('Grassland');
const edge = await p.evaluate(async () => {
  const H = await import('/js/hexpaint.js');
  const hex = await import('/js/hex.js');
  const d = window.__cg.app.doc;
  const g = H.hexGrid(d);
  const h = hex.at(g, { x: 3, y: 3 });
  return { h, c: hex.toPixel(g, h.q, h.r), on: H.hexesOnMap(d, g).has(h.q + ',' + h.r) };
});
t('a half hex at the map\'s corner can be painted', edge.on, JSON.stringify(edge));
{
  const s0 = await M(6, 6);
  await p.mouse.click(s0.x, s0.y);
  await p.waitForTimeout(300);
}
s = await state();
t('and is', s.hexes[edge.h.q + ',' + edge.h.r] === 'starter/grass');

/* a second paint layer ------------------------------------------------------ */

// With another paint layer added and selected, the hexes are still read from
// and written to the layer they are on: Clear takes off what shows, and the
// banner says where the tool is drawing.
const twoLayers = await p.evaluate(async () => {
  const ui = await import('/js/ui.js');
  ui.addPaintLayer();
  const d = window.__cg.app.doc;
  return { n: d.layers.filter((l) => l.kind === 'raster').length, active: window.__cg.app.activeLayerId };
});
await tool('hexpaint');
const banner2 = await p.evaluate(() => document.getElementById('tool-options').textContent);
t('with a second paint layer selected the banner names the hexes\' layer', twoLayers.n === 2 && /Terrain/.test(banner2),
  banner2.slice(0, 90));
await setOption('mode', 'clear');
await clickHex(2, 9);
s = await state();
t('and Clear takes off a hex painted on the other one', !s.hexes['2,9'] && s.label === 'Clear hexes', s.label);
await setOption('mode', 'paint');
await clickHex(2, 9);
const where2 = await p.evaluate(() => window.__cg.app.doc.layers.filter((l) => l.kind === 'raster')
  .map((l) => l.ops.filter((o) => o.gen && o.gen.kind === 'hexes').length));
t('and new hexes join the old ones rather than starting on the new layer', where2[0] >= 1 && where2[1] === 0, where2.join());
await p.evaluate(async () => {
  const d = window.__cg.app.doc;
  const extra = d.layers.filter((l) => l.kind === 'raster')[1];
  d.layers.splice(d.layers.indexOf(extra), 1);
  (await import('/js/app.js')).setActiveLayer(d.layers.find((l) => l.kind === 'raster').id);
});

/* Escape -------------------------------------------------------------------- */

{
  const hE = (await state()).history;
  const ca = await centre(9, 1), cz = await centre(11, 1);
  const sa = await M(ca.x, ca.y), sz = await M(cz.x, cz.y);
  await p.mouse.move(sa.x, sa.y);
  await p.mouse.down();
  await p.mouse.move(sz.x, sz.y);
  await p.keyboard.press('Escape');
  await p.mouse.up();
  await p.waitForTimeout(300);
  s = await state();
  t('Escape during a drag paints nothing', s.history === hE && !s.hexes['10,1']);
}

/* other paint keeps its place ----------------------------------------------- */

// A real stroke of the Terrain brush across the hexes, then another hex: the
// hexes are derived again, and the stroke has to stay where it was put.
await tool('brush');
{
  const a = await M(100, 100), z = await M(300, 120);
  await p.mouse.move(a.x, a.y);
  await p.mouse.down();
  for (let i = 1; i <= 6; i++) await p.mouse.move(a.x + (z.x - a.x) * i / 6, a.y + (z.y - a.y) * i / 6);
  await p.mouse.up();
  await p.waitForTimeout(400);
}
await tool('hexpaint');
const hTop = (await state()).history;
await clickHex(14, -2);
s = await state();
t('paint laid over the hexes stays on top of them', s.history === hTop + 1 && s.hexes['14,-2'] === 'starter/grass'
  && s.ops[s.ops.length - 1] === 'stroke' && s.ops.indexOf('hexes') < s.ops.length - 1, s.ops.join(' '));

/* refusals ------------------------------------------------------------------ */

const hL = (await state()).history;
await p.evaluate(() => { window.__cg.app.doc.layers.filter((l) => l.kind === 'raster').forEach((l) => { l.locked = true; }); });
await clickHex(3, 3);
t('with every paint layer locked nothing is drawn, and it says why',
  (await state()).history === hL && /paint layer/.test(await lastToast()), await lastToast());
await p.evaluate(() => { window.__cg.app.doc.layers.filter((l) => l.kind === 'raster').forEach((l) => { l.locked = false; }); });

/* the round trip ------------------------------------------------------------ */

const fpBefore = await fingerprint();
await p.evaluate(async () => { await (await import('/js/app.js')).saveProject({ silent: true }); });
const slug = await p.evaluate(() => window.__cg.app.slug);
await p.reload({ waitUntil: 'networkidle' });
await ready(p);
await p.waitForFunction((sl) => window.__cg.app.slug === sl, slug, { timeout: 20000 }).catch(() => {});
await p.waitForTimeout(1500);
const fpAfter = await fingerprint();
t('a painted hex map reloads pixel-identical', fpAfter === fpBefore && (await p.evaluate(() => window.__cg.app.slug)) === slug,
  `${fpBefore} vs ${fpAfter}`);
const nAfter = Object.keys((await state()).hexes).length;
await tool('hexpaint');
await setOption('mode', 'paint');
await setOption('radius', 0);
await pickTexture('Grassland');
await clickHex(16, 4);
s = await state();
t('and the hexes read back from the file can be added to', Object.keys(s.hexes).length === nAfter + 1 && s.hexes['16,4'] === 'starter/grass');

/* a grid changed after painting ------------------------------------------- */

const oldFills = JSON.stringify((await state()).fills);
const oldSpot = await centre(14, -2);
await p.evaluate(() => {
  const g = window.__cg.app.doc.layers.find((l) => l.kind === 'grid');
  g.size = 130;
  window.__cg.R.invalidate(g);
});
await clickHex(3, 2);
s = await state();
t('on a resized grid the hexes painted before are left exactly as drawn',
  JSON.stringify(s.fills).startsWith(oldFills.slice(0, -1)) && s.fills.length === JSON.parse(oldFills).length + 1,
  s.fills.map((f) => f.gen.grid + ':' + f.rings.length).join(' | '));
t('and the new hex is laid on the new grid', String(s.fills[s.fills.length - 1].gen.grid || '').startsWith('130 ') && s.hexes['3,2'] === 'starter/grass');
await undo();
t('which undoes on its own', JSON.stringify((await state()).fills) === oldFills);
await setOption('mode', 'clear');
const hOld = (await state()).history;
{
  const q = await M(oldSpot.x, oldSpot.y);
  await p.mouse.click(q.x, q.y);
  await p.waitForTimeout(300);
}
t('Clear on a hex painted before the grid changed says why it does nothing',
  (await state()).history === hOld && /before the grid changed/.test(await lastToast()), await lastToast());
await setOption('mode', 'paint');

/* a square grid ------------------------------------------------------------- */

await newMap(p, { name: 'Hex Paint Squares', kind: 'battle', size: '20x15' });
await tool('hexpaint');
await pickTexture('Grassland');
const hSq = (await state()).history;
{
  const q = await M(300, 300);
  await p.mouse.click(q.x, q.y);
  await p.waitForTimeout(300);
}
t('a square-grid map is refused, with a reason', (await state()).history === hSq && /hex grid/.test(await lastToast()), await lastToast());

/* the hex-crawl art --------------------------------------------------------- */

const TEXTURES = ['badlands', 'heath', 'jungle'];
const TEX_LABELS = ['Badlands', 'Heather Moor', 'Jungle'];
const STAMPS = ['barrow', 'temple', 'obelisk', 'lair', 'mesa', 'oasis', 'crater', 'inn'];
const LABELS = ['Barrow', 'Temple', 'Obelisk', 'Monster Lair', 'Mesa', 'Oasis', 'Crater', 'Wayside Inn'];

await newMap(p, { name: 'Wilds Art Check', kind: 'hex', size: '20x14' });
const lib = await p.evaluate(async ([tex, st]) => {
  const A = await import('/js/assets.js');
  const get = (id) => A.library.byId.get(id);
  return {
    textures: tex.map((n) => get('starter/' + n)).map((a) => a && [a.kind, a.group, a.tileable]),
    stamps: st.map((n) => [0, 2, 3].map((v) => get('starter/' + n + (v ? '-' + v : '')))
      .map((a) => a && [a.kind, a.group])),
  };
}, [TEXTURES, STAMPS]);
t('three land textures are in the library',
  lib.textures.every((a) => a && a[0] === 'terrain' && a[1] === 'land' && a[2] === true), JSON.stringify(lib.textures));
t('eight wilds symbols, three variants of each',
  lib.stamps.every((v) => v.every((a) => a && a[0] === 'stamp' && a[1] === 'wilds')),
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

// A small hex crawl: the three new grounds round the old ones, and the eight
// symbols stood in hexes of their own.
await tool('hexpaint');
await setOption('mode', 'fill');
await pickTexture('Grassland');
await clickHex(1, 1);
await setOption('mode', 'paint');
await setOption('radius', 1);
const blots = [[3, 2], [8, 1], [13, 0], [4, 7], [10, 5], [15, 4]];
const blotTex = ['Badlands', 'Heather Moor', 'Jungle', 'Jungle', 'Badlands', 'Heather Moor'];
for (let i = 0; i < blots.length; i++) {
  await pickTexture(blotTex[i]);
  await clickHex(...blots[i]);
}
await setOption('radius', 0);
s = await state();
t('each can paint a hex', TEXTURES.every((n) => Object.values(s.hexes).includes('starter/' + n)),
  [...new Set(Object.values(s.hexes))].join());
await p.evaluate(async () => {
  const A = await import('/js/app.js');
  A.setActiveLayer(A.app.doc.layers.find((l) => l.kind === 'objects').id);
});
await tool('stamp');
const spots = [[3, 2], [8, 1], [13, 0], [4, 7], [10, 5], [15, 4], [6, 4], [12, 3]];
for (let i = 0; i < LABELS.length; i++) {
  await p.fill('#asset-picker input[type=text]', LABELS[i].toLowerCase());
  await p.waitForTimeout(120);
  await p.click(`#asset-picker .asset[title="${LABELS[i]}"] >> nth=0`);
  await p.waitForTimeout(120);
  await clickHex(...spots[i]);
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
await tool('hexpaint');
await pickTexture('Jungle');
// The drag preview: the hexes under a held button show the texture already.
{
  const ca = await centre(2, 4), cz = await centre(3, 4);
  const sa = await M(ca.x, ca.y), sz = await M(cz.x, cz.y);
  await p.mouse.move(sa.x, sa.y);
  await p.mouse.down();
  await p.mouse.move(sz.x, sz.y);
  await p.waitForTimeout(300);
  if (process.env.CG_SHOT) await p.screenshot({ path: process.env.CG_SHOT });
  const live = await p.evaluate(async () => (await import('/js/tools.js')).TOOLS.hexpaint.state.points.length);
  await p.mouse.up();
  await p.waitForTimeout(300);
  t('a held drag shows the hexes it will fill', live >= 2, live);
}

t('no console errors', errs.length === 0, errs.join(' | '));

await b.close();
for (const [r, name, note] of out) console.log(`${r}  ${name}  ${note}`);
console.log(`\n${out.length - fails}/${out.length} passed`);
process.exit(fails ? 1 : 0);

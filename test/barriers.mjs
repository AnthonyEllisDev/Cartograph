/* Hedges, stone walls and palisades that stop the light.
 *
 * Start the server first:  python3 app.py --no-browser --port 7871
 * Then:                    node test/barriers.mjs [http://127.0.0.1:7871]
 *
 * The Path tool offers "Blocks light and sight" for the four field
 * boundaries and the cliff, ticked by default for the three that are solid; a
 * blocking hedge casts a shadow and goes to a virtual tabletop as an object
 * that blocks sight; every route that changes it -- the Selected panel, a
 * move, a hidden or GM-only layer, deleting the layer, undo -- relights; a
 * river, or a hedge drawn before this existed, casts nothing; a mixed set of
 * paths can still be edited together; and the map reloads pixel-identical.
 * Then the art of version 14.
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
await newMap(p, { name: 'Behind the Hedge', kind: 'battle', size: '20x15' });

const M = (mx, my) => p.evaluate(([x, y]) => {
  const s = window.__cg.mapToScreen(x, y);
  const r = document.getElementById('canvas').getBoundingClientRect();
  return { x: r.left + s.x, y: r.top + s.y };
}, [mx, my]);
const tool = async (n) => { await p.click(`.tool[data-tool="${n}"]`); await p.waitForTimeout(190); };
const pathsLayer = () => p.evaluate(() => window.__cg.app.doc.layers.find((x) => x.kind === 'paths'));
const paths = () => p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'paths');
  return l ? l.ops : null;
});
const lastStep = () => p.evaluate(() => {
  const h = window.__cg.history.past;
  return h.length ? h[h.length - 1].label : '';
});
const undo = () => p.evaluate(async () => (await import('/js/history.js')).undo());
const redo = () => p.evaluate(async () => (await import('/js/history.js')).redo());
const setting = (key, value) => p.evaluate(async ([k, v]) => {
  const { setToolSetting } = await import('/js/app.js');
  setToolSetting('path', k, v);
  window.dispatchEvent(new CustomEvent('cartograph:tool-options'));
}, [key, value]);
const optionLabels = () => p.$$eval('#tool-options .field label span, #tool-options label.check span',
  (els) => els.map((e) => e.textContent));
const fieldLabels = () => p.$$eval('#selection-props .field label span, #selection-props label.check span',
  (els) => els.map((e) => e.textContent));
const setField = async (label, value) => {
  await p.evaluate(([lab, val]) => {
    const spans = [...document.querySelectorAll('#selection-props .field label span, #selection-props label.check span')];
    const s = spans.find((x) => x.textContent === lab || x.textContent === lab + ' (mixed)');
    if (!s) throw new Error('no field ' + lab);
    const i = s.closest('.field, label.check').querySelector('input,select');
    i.checked = !!val;
    i.dispatchEvent(new Event('change', { bubbles: true }));
  }, [label, value]);
  await p.waitForTimeout(200);
};
/** Brightness of a small square of the flattened map, 0-255, with the grid
 *  and the paper left out so the lighting is what is measured. */
const lit = (x, y) => p.evaluate(([px, py]) => {
  const c = window.__cg.R.flatten({ scale: 1, grid: false, paper: false });
  const d = c.getContext('2d').getImageData(px - 2, py - 2, 5, 5).data;
  let s = 0;
  for (let i = 0; i < d.length; i += 4) s += (d[i] + d[i + 1] + d[i + 2]) / 3;
  return Math.round(s / (d.length / 4));
}, [x, y]);
const uvtt = (players = false) => p.evaluate((pl) => {
  const v = window.__cg.R.toUVTT('data:,', { players: pl });
  return { sight: v.line_of_sight.length, objects: v.objects_line_of_sight };
}, players);
const fingerprint = () => p.evaluate(() => {
  const c = window.__cg.R.flatten({ scale: 1, grid: false });
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let h = 0;
  for (let i = 0; i < d.length; i++) h = (h * 31 + d[i]) >>> 0;
  return h;
});
const route = async (pts) => {
  for (const [x, y] of pts) {
    const q = await M(x, y);
    await p.mouse.click(q.x, q.y);
    await p.waitForTimeout(120);
  }
  await p.keyboard.press('Enter');
  await p.waitForTimeout(250);
};
const clickAt = async (x, y) => { const s = await M(x, y); await p.mouse.click(s.x, s.y); await p.waitForTimeout(150); };
await p.evaluate(() => { window.__cg.app.doc.snap = 'off'; });

// The geometry every check below leans on. A torch at (560, 500); a hedge
// at x = 700 from top to bottom of the room; the two sample points sit the
// same distance from the torch, one either side of the hedge.
const TEXTURES = ['wharf-boards', 'fan-setts', 'kelp-wrack'];
const TEX_GROUPS = ['floor', 'floor', 'land'];
const TEX_LABELS = ['Wharf Boards', 'Fan Setts', 'Kelp Wrack'];
const STAMP_LABELS = ['Stacked Crates', 'Harbour Crane', 'Lobster Pots', 'Bollard', 'Capstan',
  'Net Drying Rack', 'Fish Stall', 'Coil of Rope'];
const STAMPS = ['crate-stack', 'harbour-crane', 'lobster-pots', 'bollard', 'capstan',
  'net-rack', 'fish-stall', 'rope-coil'];
const LX = 560, LY = 500, HX = 700;
const SHADE = [840, 500], OPEN = [280, 500];


/* ========================================================================== *
 * The tool.
 * ========================================================================== */

await p.click('#btn-add-layer');
await p.waitForTimeout(300);
await p.selectOption('.modal select', 'paths');
await p.click('.modal .btn-primary');
await p.waitForTimeout(400);
t('the battle map has a paths layer', !!(await pathsLayer()));

await tool('path');
await setting('style', 'river');
await p.waitForTimeout(150);
t('a river does not offer to block the light', !(await optionLabels()).includes('Blocks light and sight'),
  (await optionLabels()).join(', '));
await setting('style', 'hedge');
await p.waitForTimeout(150);
const hedgeOpt = await p.evaluate(() => {
  const s = [...document.querySelectorAll('#tool-options label span')].find((x) => x.textContent === 'Blocks light and sight');
  const i = s && s.closest('.field, label.check').querySelector('input');
  return i ? i.checked : null;
});
t('a hedge offers it, ticked', hedgeOpt === true, hedgeOpt);
await setting('style', 'fence');
await p.waitForTimeout(150);
const fenceOpt = await p.evaluate(() => {
  const s = [...document.querySelectorAll('#tool-options label span')].find((x) => x.textContent === 'Blocks light and sight');
  const i = s && s.closest('.field, label.check').querySelector('input');
  return i ? i.checked : null;
});
t('a fence offers it, unticked -- you can see through a fence', fenceOpt === false, fenceOpt);

// The light first, so the shadow is something to measure.
await tool('light');
await clickAt(LX, LY);
const shadeNoHedge = await lit(...SHADE);
const openNoHedge = await lit(...OPEN);
t('with nothing in the way both sides are lit', shadeNoHedge > 90 && openNoHedge > 90,
  `${shadeNoHedge} and ${openNoHedge}`);

await tool('path');
await setting('style', 'hedge');
await route([[HX, 60], [HX, 940]]);
const hedge = (await paths()).at(-1);
t('the hedge is written with blocks: true', hedge && hedge.style === 'hedge' && hedge.blocks === true,
  JSON.stringify(hedge && { style: hedge.style, blocks: hedge.blocks }));
const shade = await lit(...SHADE), open = await lit(...OPEN);
t('the hedge throws a shadow behind it', shade < open - 25, `behind ${shade}, in front ${open}`);
t('and leaves the near side as lit as it was', Math.abs(open - openNoHedge) < 4, `${open} vs ${openNoHedge}`);


/* ========================================================================== *
 * The tabletop export.
 * ========================================================================== */

const v1 = await uvtt();
t('the hedge goes to the tabletop as an object that blocks sight', v1.objects.length === 1,
  JSON.stringify(v1.objects).slice(0, 120));
t('not as a wall', v1.sight === 0, v1.sight + ' walls');
const cell = await p.evaluate(() => window.__cg.app.doc.scale.cellPx);
const ends = v1.objects[0] ? [v1.objects[0][0], v1.objects[0].at(-1)] : [];
t('in grid cells, end to end where it was drawn',
  ends.length === 2 && Math.abs(ends[0].x - HX / cell) < 1e-3 && Math.abs(ends[0].y - 60 / cell) < 1e-3
  && Math.abs(ends[1].y - 940 / cell) < 1e-3, JSON.stringify(ends));
const agree = await p.evaluate(() => {
  const R = window.__cg.R;
  const segs = R.wallSegments(window.__cg.app.doc).length;
  const objs = R.toUVTT('data:,').objects_line_of_sight.reduce((n, l) => n + l.length - 1, 0);
  return [segs, objs];
});
t('the lighting and the export cast from the same line', agree[0] === agree[1], agree.join(' vs '));

// A curved hedge is walked coarsely for the shadow: a handful of segments,
// not the hundred the picture uses.
const curvy = await p.evaluate(() => window.__cg.R.pathShadowLine({ style: 'hedge', blocks: true,
  points: [{ x: 100, y: 100 }, { x: 400, y: 300 }, { x: 700, y: 100 }, { x: 1000, y: 300 }] }).length);
t('a curved hedge casts from a modest polyline', curvy > 8 && curvy < 60, curvy + ' points');


/* ========================================================================== *
 * Every route that changes it relights.
 * ========================================================================== */

// The Selected panel.
await tool('select');
await clickAt(HX, 300);
const fields = await fieldLabels();
t('the Selected panel offers it for the hedge', fields.includes('Blocks light and sight'), fields.join(', '));
await setField('Blocks light and sight', false);
t('unticking it lets the light through at once', Math.abs((await lit(...SHADE)) - shadeNoHedge) < 4, await lit(...SHADE));
t('as one undo step', (await lastStep()) === 'Edit path', await lastStep());
t('it is not exported either', (await uvtt()).objects.length === 0);
await undo(); await p.waitForTimeout(200);
t('undo puts the shadow back', (await lit(...SHADE)) < open - 25, await lit(...SHADE));
await redo(); await p.waitForTimeout(200);
t('redo takes it away again', Math.abs((await lit(...SHADE)) - shadeNoHedge) < 4, await lit(...SHADE));
await undo(); await p.waitForTimeout(200);

// Moving it out of the way with the Select tool.
{
  const a = await M(HX, 300), z = await M(HX + 400, 300);
  await p.mouse.move(a.x, a.y);
  await p.mouse.down();
  await p.mouse.move(z.x, z.y, { steps: 8 });
  await p.mouse.up();
  await p.waitForTimeout(300);
}
const movedX = (await paths()).at(-1).points[0].x;
t('the hedge can be dragged away', Math.abs(movedX - (HX + 400)) < 2, movedX);
t('and the light follows at once', Math.abs((await lit(...SHADE)) - shadeNoHedge) < 4, await lit(...SHADE));
await undo(); await p.waitForTimeout(250);
t('undoing the move casts the shadow again', (await lit(...SHADE)) < open - 25, await lit(...SHADE));
await p.keyboard.press('Escape');

// Hiding the paths layer with its eye: no hedge in the picture, no shadow
// and no object.
const eyeOf = (id) => p.evaluate((lid) => {
  const rows = [...document.querySelectorAll('#layer-list [data-id]')];
  const row = rows.find((r) => r.dataset.id === lid);
  if (!row) throw new Error('no row for ' + lid);
  row.querySelector('.eye').click();
}, id);
const pid = (await pathsLayer()).id;
await eyeOf(pid);
await p.waitForTimeout(300);
t('a hidden paths layer casts no shadow', Math.abs((await lit(...SHADE)) - shadeNoHedge) < 4, await lit(...SHADE));
t('and exports no objects', (await uvtt()).objects.length === 0);
await eyeOf(pid);
await p.waitForTimeout(300);
t('shown again, the shadow is back', (await lit(...SHADE)) < open - 25, await lit(...SHADE));

// In a group, the group's eye decides: render.relight has to know a group
// holding a paths layer is one that can change a shadow.
const gid = await p.evaluate(async () => {
  const ui = await import('/js/ui.js');
  const doc = window.__cg.app.doc;
  const l = doc.layers.find((x) => x.kind === 'paths');
  window.__cg.app.activeLayerId = l.id;
  const g = ui.addGroup();
  ui.setLayerGroup(l, g.id);
  return g.id;
});
await p.waitForTimeout(300);
await eyeOf(gid);
await p.waitForTimeout(300);
t("hiding the hedge's group lifts the shadow", Math.abs((await lit(...SHADE)) - shadeNoHedge) < 4, await lit(...SHADE));
await eyeOf(gid);
await p.waitForTimeout(300);
t('showing the group puts it back', (await lit(...SHADE)) < open - 25, await lit(...SHADE));
await p.evaluate(async () => {
  const ui = await import('/js/ui.js');
  ui.setLayerGroup(window.__cg.app.doc.layers.find((x) => x.kind === 'paths'), null);
});

// A GM-only paths layer: the GM's screen keeps the shadow, the players' copy
// neither draws the hedge nor is lit as though it were there.
await p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'paths');
  l.gm = true; window.__cg.R.invalidate(l);
});
const gm = await p.evaluate(([sx, sy, ox, oy]) => {
  const c = window.__cg.R.flatten({ scale: 1, grid: false, paper: false, players: true });
  const at = (x, y) => { const d = c.getContext('2d').getImageData(x, y, 1, 1).data; return (d[0] + d[1] + d[2]) / 3; };
  return [at(sx, sy), at(ox, oy)];
}, [...SHADE, ...OPEN]);
t("the players' copy is not lit against a GM-only hedge", Math.abs(gm[0] - shadeNoHedge) < 4,
  `${gm[0]} behind, ${shadeNoHedge} with no hedge`);
t("nor does its export carry it", (await uvtt(true)).objects.length === 0);
t("the GM's own export still does", (await uvtt()).objects.length === 1);
await p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'paths');
  delete l.gm; window.__cg.R.invalidate(l);
});

/* ========================================================================== *
 * What does not block.
 * ========================================================================== */

await p.evaluate(([hx]) => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'paths');
  for (const o of l.ops) o.blocks = false;
  // A river carrying a stray tick, and a hedge from a map saved before this
  // existed: neither may cast.
  l.ops.push({ id: 'pRiv', style: 'river', width: 14, color: '#4d7fa0', blocks: true,
    points: [{ x: hx, y: 60 }, { x: hx, y: 940 }] });
  l.ops.push({ id: 'pOld', style: 'hedge', width: 24, color: '#3f6a34', sharp: true,
    points: [{ x: hx + 20, y: 60 }, { x: hx + 20, y: 940 }] });
  window.__cg.R.invalidate(l);
}, [HX]);
await p.waitForTimeout(200);
t('a river never casts, whatever it carries', Math.abs((await lit(...SHADE)) - shadeNoHedge) < 4, await lit(...SHADE));
t('nor does a hedge saved before it could', (await uvtt()).objects.length === 0);

// A set of a river and a hedge: the fields they share, and no crash on the
// field only one of them has.
await p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'paths');
  l.ops = l.ops.filter((o) => o.id === 'pRiv' || o.id === 'pOld');
  window.__cg.R.invalidate(l);
});
await tool('select');
{
  const a = await M(HX - 60, 30), z = await M(HX + 80, 990);
  await p.mouse.move(a.x, a.y);
  await p.mouse.down();
  await p.mouse.move(z.x, z.y, { steps: 8 });
  await p.mouse.up();
  await p.waitForTimeout(300);
}
const held = await p.evaluate(() => {
  const n = document.querySelector('[data-selection-count]');
  return n ? n.getAttribute('data-selection-count') : null;
});
const setLabels = await fieldLabels();
t('a river and a hedge can be held together', held === '2', held);
t('and their shared fields edited, without the one only the hedge has',
  setLabels.some((s) => /^Width/.test(s)) && !setLabels.some((s) => /Blocks light/.test(s)), setLabels.join(', '));
await p.keyboard.press('Escape');


/* ========================================================================== *
 * The round trip.
 * ========================================================================== */

await p.evaluate(([hx]) => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'paths');
  l.ops = [
    { id: 'pH', style: 'hedge', width: 24, color: '#3f6a34', sharp: true, blocks: true,
      points: [{ x: hx, y: 60 }, { x: hx, y: 420 }, { x: hx + 200, y: 640 }] },
    { id: 'pW', style: 'stonewall', width: 12, color: '#a09888', sharp: true, blocks: true,
      points: [{ x: 160, y: 760 }, { x: 520, y: 760 }] },
    { id: 'pP', style: 'palisade', width: 10, color: '#7a5634', blocks: true,
      points: [{ x: 120, y: 200 }, { x: 300, y: 120 }, { x: 460, y: 220 }] },
  ];
  window.__cg.R.invalidate(l);
}, [HX]);
await p.waitForTimeout(200);
const fpBefore = await fingerprint();
const opsBefore = JSON.stringify(await paths());
await p.evaluate(async () => { await (await import('/js/app.js')).saveProject({ silent: true }); });
const slug = await p.evaluate(() => window.__cg.app.slug);
await p.reload({ waitUntil: 'networkidle' });
await ready(p);
await p.waitForFunction((sl) => window.__cg.app.slug === sl, slug, { timeout: 20000 }).catch(() => {});
await p.waitForTimeout(1500);
t('the blocking paths are kept in the map file', JSON.stringify(await paths()) === opsBefore);
const fpAfter = await fingerprint();
t('the lit map reloads pixel-identical', fpAfter === fpBefore, `${fpBefore} vs ${fpAfter}`);
// A map with no walls but a hedged garden still has sight lines to send, so
// the export dialog offers the tabletop file ticked.
await p.click('#btn-export');
await p.waitForTimeout(400);
const vttBox = await p.evaluate(() => {
  const s = [...document.querySelectorAll('.modal label.check span')]
    .find((x) => /Universal VTT/.test(x.textContent));
  return s ? { on: s.parentElement.querySelector('input').checked, text: s.textContent } : null;
});
t('the export dialog ticks the tabletop file for a hedged map with no walls',
  !!vttBox && vttBox.on && !/no walls/.test(vttBox.text), JSON.stringify(vttBox));
await p.click('.modal .btn:not(.btn-primary)');
await p.waitForTimeout(250);

if (process.env.CG_SHOT_BARRIERS) {
  await p.evaluate(() => { window.__cg.R.compositeAll(); window.__cg.R.requestDraw(); });
  await p.waitForTimeout(300);
  await p.screenshot({ path: process.env.CG_SHOT_BARRIERS });
}


/* ========================================================================== *
 * The art: version 14.
 * ========================================================================== */

const art = await p.evaluate(async () => {
  const j = await (await fetch('/api/packs')).json();
  const starter = j.packs.find((k) => k.id === 'starter');
  return { ids: starter.assets.map((a) => a.id), version: starter.artVersion };
});
t('the starter pack is at art version 14 or later', art.version >= 14, art.version);

await newMap(p, { name: 'Harbour Art Check', kind: 'battle', size: '20x15' });
const lib = await p.evaluate(async ([tex, st]) => {
  const A = await import('/js/assets.js');
  const get = (id) => A.library.byId.get(id);
  return {
    textures: tex.map((n) => get('starter/' + n)).map((a) => a && [a.kind, a.group, a.tileable]),
    stamps: st.map((n) => [0, 2, 3].map((v) => get('starter/' + n + (v ? '-' + v : '')))
      .map((a) => a && [a.kind, a.group])),
  };
}, [TEXTURES, STAMPS]);
t('three harbour textures are in the library',
  lib.textures.every((a, i) => a && a[0] === 'terrain' && a[1] === TEX_GROUPS[i] && a[2] === true),
  JSON.stringify(lib.textures));
t('eight harbour symbols, three variants of each',
  lib.stamps.every((v) => v.every((a) => a && a[0] === 'stamp' && a[1] === 'harbour')),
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

// A quay: the tide line, a stone quay of setts and a timber wharf, floored
// with the Room tool; a stone wall along the quay's back and a torch; the
// symbols stood on it with the Stamp tool.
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
await tool('room');
await p.evaluate(async () => {
  const { setToolSetting } = await import('/js/app.js');
  setToolSetting('room', 'mode', 'add');
  setToolSetting('room', 'shade', false);
  window.dispatchEvent(new CustomEvent('cartograph:tool-options'));
});
const ROOMS = [[1, 11, 19, 14], [1, 1, 11, 10], [12, 1, 19, 10]];
for (let i = 0; i < TEX_LABELS.length; i++) {
  await pickTexture(TEX_LABELS[[2, 1, 0][i]]);
  await room(...ROOMS[i]);
}
const floors = await p.evaluate(() => window.__cg.app.doc.layers.find((l) => l.kind === 'raster').ops
  .filter((o) => o.gen && o.gen.kind === 'rooms').map((o) => o.tex));
t('each can floor a room', TEXTURES.every((n) => floors.includes('starter/' + n)), floors.join());

await p.evaluate(async () => {
  const A = await import('/js/app.js');
  A.setActiveLayer(A.app.doc.layers.find((l) => l.kind === 'objects').id);
});
await tool('stamp');
const spots = [[220, 200], [1000, 600], [1220, 300], [700, 640], [480, 420], [1150, 120], [300, 560], [880, 260]];
for (let i = 0; i < STAMP_LABELS.length; i++) {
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
if (process.env.CG_SHOT_HARBOUR) {
  await p.keyboard.press('Escape');
  await p.screenshot({ path: process.env.CG_SHOT_HARBOUR });
}


/* ========================================================================== */

t('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
for (const [s, n, note] of out) console.log(`${s}  ${n}${note ? '  -- ' + note : ''}`);
console.log(`\n${out.length - fails}/${out.length} passed`);
await b.close();
process.exit(fails ? 1 : 0);

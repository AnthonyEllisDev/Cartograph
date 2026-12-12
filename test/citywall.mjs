/* City walls with towers, and the siege art.
 *
 * Start the server first:  python3 app.py --no-browser --port 7871
 * Then:                    node test/citywall.mjs [http://127.0.0.1:7871]
 *
 * The Path tool offers a City wall: sharp, blocking and towered by default,
 * with "Towers every" in the tool and the Selected panel, and a width up to
 * a battle map's ten feet. Towers stand at the ends, at every corner and
 * evenly between; the battlements face the left of the way it was drawn,
 * Run it the other way and a mirror both keep that right; it stops the light
 * and goes to the tabletop file; a tower can be clicked to pick the wall up;
 * and the map reloads pixel-identical. Then the art of version 15.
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
await newMap(p, { name: 'Within the Walls', kind: 'battle', size: '20x15' });

const M = (mx, my) => p.evaluate(([x, y]) => {
  const s = window.__cg.mapToScreen(x, y);
  const r = document.getElementById('canvas').getBoundingClientRect();
  return { x: r.left + s.x, y: r.top + s.y };
}, [mx, my]);
const tool = async (n) => { await p.click(`.tool[data-tool="${n}"]`); await p.waitForTimeout(190); };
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
const setting = (key, value) => p.evaluate(async ([k, v]) => {
  const { setToolSetting } = await import('/js/app.js');
  setToolSetting('path', k, v);
  window.dispatchEvent(new CustomEvent('cartograph:tool-options'));
}, [key, value]);
/** The tool's option fields: label -> { value, max } (checked for a box). */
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
    const s = spans.find((x) => x.textContent === lab || x.textContent === lab + ' (mixed)');
    if (!s) throw new Error('no field ' + lab);
    const i = s.closest('.field, label.check').querySelector('input,select');
    if (i.type === 'checkbox') i.checked = !!val; else i.value = String(val);
    i.dispatchEvent(new Event('input', { bubbles: true }));
    i.dispatchEvent(new Event('change', { bubbles: true }));
  }, [label, value]);
  await p.waitForTimeout(250);
};
const fingerprint = () => p.evaluate(() => {
  const c = window.__cg.R.flatten({ scale: 1, grid: false });
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let h = 0;
  for (let i = 0; i < d.length; i++) h = (h * 31 + d[i]) >>> 0;
  return h;
});
/** Alpha of the paths layer itself at a point: is anything drawn there. */
const ink = (x, y) => p.evaluate(([px, py]) => {
  const l = window.__cg.app.doc.layers.find((q) => q.kind === 'paths');
  window.__cg.R.rebuildLayer(l);
  const d = window.__cg.R.canvasFor(l).getContext('2d').getImageData(px - 1, py - 1, 3, 3).data;
  let a = 0; for (let i = 3; i < d.length; i += 4) a += d[i];
  return Math.round(a / 9);
}, [x, y]);
/** Percentage of a horizontal strip of the paths layer that is merlon: lit
 *  stone, well above the wall's own shade, which is what a battlement is
 *  drawn in. */
const strip = (x0, x1, y) => p.evaluate(([a, z, yy]) => {
  const l = window.__cg.app.doc.layers.find((q) => q.kind === 'paths');
  window.__cg.R.rebuildLayer(l);
  const d = window.__cg.R.canvasFor(l).getContext('2d').getImageData(a, yy, z - a, 1).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && (d[i] + d[i + 1] + d[i + 2]) / 3 > 175) n++;
  return Math.round(100 * n / (d.length / 4));
}, [x0, x1, y]);
const lit = (x, y) => p.evaluate(([px, py]) => {
  const c = window.__cg.R.flatten({ scale: 1, grid: false, paper: false });
  const d = c.getContext('2d').getImageData(px - 2, py - 2, 5, 5).data;
  let s = 0;
  for (let i = 0; i < d.length; i += 4) s += (d[i] + d[i + 1] + d[i + 2]) / 3;
  return Math.round(s / (d.length / 4));
}, [x, y]);
const route = async (pts) => {
  for (const [x, y] of pts) {
    const q = await M(x, y);
    await p.mouse.click(q.x, q.y);
    await p.waitForTimeout(120);
  }
  await p.keyboard.press('Enter');
  await p.waitForTimeout(250);
};
const clickAt = async (x, y) => { const s = await M(x, y); await p.mouse.click(s.x, s.y); await p.waitForTimeout(180); };
const held = () => p.evaluate(async () => {
  const T = await import('/js/tools.js');
  return T.selectedObjects().map((s) => s.item.id);
});
await p.evaluate(() => { window.__cg.app.doc.snap = 'off'; });

// The wall: west to east along y = 200, then south down x = 900. Each run is
// 700 px, so at 14 px wide and a tower every 10 widths it has five bays.
const Y = 200, X0 = 200, X1 = 900, Y1 = 900;


/* ========================================================================== *
 * The tool.
 * ========================================================================== */

await p.click('#btn-add-layer');
await p.waitForTimeout(300);
await p.selectOption('.modal select', 'paths');
await p.click('.modal .btn-primary');
await p.waitForTimeout(400);

await tool('path');
const kinds = await p.evaluate(() => [...document.querySelectorAll('#tool-options select option')]
  .map((o) => [o.value, o.textContent]));
t('the Kind list offers a City wall', kinds.some(([v, l]) => v === 'citywall' && l === 'City wall'),
  kinds.map((k) => k[0]).join(' '));
await setting('style', 'hedge');
await p.waitForTimeout(150);
const hedgeOpts = await options('#tool-options');
t('a hedge offers no towers, and the old width', !('Towers every' in hedgeOpts) && hedgeOpts.Width.max === 60,
  JSON.stringify(hedgeOpts));
await setting('style', 'citywall');
await p.waitForTimeout(150);
const wallOpts = await options('#tool-options');
t('a city wall offers Towers every, at 10 widths', wallOpts['Towers every'] && wallOpts['Towers every'].value === 10,
  JSON.stringify(wallOpts['Towers every']));
t('sharp and blocking by default', wallOpts['Sharp corners'] === true && wallOpts['Blocks light and sight'] === true,
  JSON.stringify(wallOpts));
t('and a width up to a battle map\'s ten feet', wallOpts.Width.max === 160 && wallOpts.Width.value === 14,
  JSON.stringify(wallOpts.Width));

// A torch inside, so the shadow is something to measure: the two samples
// are the same distance from it, one outside the wall and one inside.
await tool('light');
await clickAt(550, 450);
const BEHIND = [550, 120], OPEN = [550, 780];
const behind0 = await lit(...BEHIND), open0 = await lit(...OPEN);

await tool('path');
const fp0 = await fingerprint();
const n0 = await steps();
await route([[X0, Y], [X1, Y], [X1, Y1]]);
const wall = (await paths()).at(-1);
t('the tool draws a city wall with its towers written down',
  wall && wall.style === 'citywall' && wall.width === 14 && wall.color === '#b0a690'
  && wall.sharp === true && wall.blocks === true && wall.towers === 10,
  JSON.stringify(wall));
t('as one step, labelled Path', (await steps()) === n0 + 1 && (await lastStep()) === 'Path', await lastStep());
t('and it is on the map', (await fingerprint()) !== fp0);


/* ========================================================================== *
 * The towers.
 * ========================================================================== */

const towersAt = (towers) => p.evaluate(([X0_, Y_, X1_, Y1_, tw]) => {
  const R = window.__cg.R;
  const a = { x: X0_, y: Y_ }, c = { x: X1_, y: Y_ }, z = { x: X1_, y: Y1_ };
  const item = { style: 'citywall', width: 14, sharp: true, towers: tw };
  return R.cityTowers(item, [a, c, c, z], null, 14).map((q) => [Math.round(q.x), Math.round(q.y)]);
}, [X0, Y, X1, Y1, towers]);
const t10 = await towersAt(10);
t('towers at both ends, the corner, and evenly between: eleven', t10.length === 11, JSON.stringify(t10));
t('the corner tower is shared, not doubled',
  t10.filter(([x, y]) => x === X1 && y === Y).length === 1, JSON.stringify(t10));
t('the first run is shared out evenly, a tower every 140 px',
  t10.slice(0, 6).every(([x, y], i) => Math.abs(x - (X0 + i * 140)) <= 1 && y === Y), JSON.stringify(t10.slice(0, 6)));
const t0 = await towersAt(0);
t('Towers every 0 leaves the ends and the corner', JSON.stringify(t0) === JSON.stringify([[X0, Y], [X1, Y], [X1, Y1]]),
  JSON.stringify(t0));
const curved = await p.evaluate(() => window.__cg.R.cityTowers({ style: 'citywall', width: 20 },
  [{ x: 0, y: 0 }, { x: 300, y: 300 }, { x: 600, y: 0 }],
  [{ x: 0, y: 0 }, { x: 300, y: 150 }, { x: 600, y: 0 }], 20).length);
t('a curved wall with no towers field gets the default spacing', curved >= 3 && curved <= 6, curved);

// In the picture: a tower stands out past the wall's face, the wall between
// towers does not. 12 px north of the line is past the wall (7 px) and
// inside a tower (16 px).
const atTower = await ink(X0 + 140, Y - 12), between = await ink(X0 + 70, Y - 12);
t('a tower is drawn where it stands', atTower > 200, atTower);
t('and nothing stands out between towers', between < 30, between);

// The battlements face the left of the way it was drawn: north, on a wall
// drawn west to east. Merlons are lighter than the wall, so the outer edge
// reads brighter than the inner.
const north = await strip(X0 + 30, X0 + 110, Y - 5), south = await strip(X0 + 30, X0 + 110, Y + 5);
t('the battlements are on the outside, to the left of the way it was drawn', north > 20 && south === 0,
  `north ${north}, south ${south}`);


/* ========================================================================== *
 * The Selected panel.
 * ========================================================================== */

await tool('select');
await clickAt(X0 + 300, Y);
const sel = await options('#selection-props');
t('the Selected panel offers Towers every for a city wall', sel['Towers every'] && sel['Towers every'].value === 10,
  JSON.stringify(sel['Towers every']));
t('with the wide width slider', sel.Width && sel.Width.max === 160, JSON.stringify(sel.Width));
await setField('Towers every', 0);
t('setting Towers every to 0 is one step', (await lastStep()) === 'Edit path', await lastStep());
t('and takes the towers off the middle of a run', (await ink(X0 + 140, Y - 12)) < 30, await ink(X0 + 140, Y - 12));
t('leaving the end tower', (await ink(X0, Y - 12)) > 200, await ink(X0, Y - 12));
await undo(); await p.waitForTimeout(250);
t('undo puts them back', (await ink(X0 + 140, Y - 12)) > 200 && (await paths()).at(-1).towers === 10,
  (await paths()).at(-1).towers);

await setField('Run it the other way', true);
const north2 = await strip(X0 + 30, X0 + 110, Y - 5), south2 = await strip(X0 + 30, X0 + 110, Y + 5);
t('Run it the other way turns the battlements inward', south2 > 20 && north2 === 0, `north ${north2}, south ${south2}`);
await undo(); await p.waitForTimeout(250);

// A mirror swaps left for right; the wall is turned round with it, so its
// battlements still face out of the mirrored town.
await p.click('#selection-props button:has-text("Mirror")');
await p.waitForTimeout(300);
const mirrored = (await paths()).at(-1);
const mx = mirrored.points.map((q) => Math.round(q.x));
const n3 = await strip(Math.min(...mx) + 30, Math.min(...mx) + 110, Y - 5);
const s3 = await strip(Math.min(...mx) + 30, Math.min(...mx) + 110, Y + 5);
t('a mirrored wall is turned round with it', mirrored.flip === true, JSON.stringify(mirrored.flip));
t('so its battlements still face out', n3 > 20 && s3 === 0, `north ${n3}, south ${s3}`);
await undo(); await p.waitForTimeout(250);
await p.keyboard.press('Escape');

// A tower is part of the wall: clicking its outer edge picks the wall up,
// 15 px from the line where a hedge's reach (11 px) would miss.
await clickAt(X0 + 420, Y - 15);
const got = await held();
t('clicking a tower picks up the wall', got.length === 1 && got[0] === wall.id, JSON.stringify(got));
await p.keyboard.press('Escape');


/* ========================================================================== *
 * Light, the tabletop file, and other kinds.
 * ========================================================================== */

const behind = await lit(...BEHIND), open = await lit(...OPEN);
t('the wall throws the torch\'s shadow outside it', behind < open - 25 && behind < behind0 - 25,
  `behind ${behind} (was ${behind0}), open ${open} (was ${open0})`);
const vtt = await p.evaluate(() => window.__cg.R.toUVTT('data:,').objects_line_of_sight.length);
t('and goes to the tabletop file as a line that blocks sight', vtt === 1, vtt);

// A hedge turned into a city wall in the Selected panel, with no towers
// field: it is drawn with the default spacing and does not throw.
await p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'paths');
  l.ops.push({ id: 'pHedge', style: 'hedge', width: 24, color: '#3f6a34', sharp: true,
    points: [{ x: 200, y: 600 }, { x: 700, y: 600 }] });
  window.__cg.R.invalidate(l);
});
await p.waitForTimeout(200);
await clickAt(450, 600);
await p.evaluate(() => {
  const s = [...document.querySelectorAll('#selection-props .field label span')].find((x) => x.textContent === 'Kind');
  const i = s.closest('.field').querySelector('select');
  i.value = 'citywall';
  i.dispatchEvent(new Event('change', { bubbles: true }));
});
await p.waitForTimeout(300);
const turned = (await paths()).find((o) => o.id === 'pHedge');
t('a hedge can be made a city wall in the Selected panel', turned.style === 'citywall', turned.style);
t('and is towered at the default spacing', (await ink(200, 600 - 26)) > 200, await ink(200, 600 - 26));
const sel2 = await options('#selection-props');
t('the panel offers it Towers every at once', sel2['Towers every'] && sel2['Towers every'].value === 10,
  JSON.stringify(sel2['Towers every']));
await undo(); await p.waitForTimeout(250);
await p.keyboard.press('Escape');

// Held with the hedge, the city wall's own field is left out of the set.
await p.evaluate(async () => {
  const T = await import('/js/tools.js');
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'paths');
  T.selectObjects([{ layer: l, item: l.ops[0] }, { layer: l, item: l.ops[1] }]);
});
await p.waitForTimeout(300);
const setOpts = await options('#selection-props');
t('a city wall and a hedge held together share Width but not Towers every',
  'Width' in setOpts && !('Towers every' in setOpts), Object.keys(setOpts).join(', '));
await p.keyboard.press('Escape');
await p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'paths');
  l.ops = l.ops.filter((o) => o.id !== 'pHedge');
  window.__cg.R.invalidate(l);
});


/* ========================================================================== *
 * The round trip.
 * ========================================================================== */

await p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'paths');
  l.ops.push({ id: 'pCurve', style: 'citywall', width: 40, color: '#9a8c74', towers: 6, blocks: true,
    points: [{ x: 300, y: 980 }, { x: 700, y: 820 }, { x: 1200, y: 960 }] });
  window.__cg.R.invalidate(l);
});
await p.waitForTimeout(200);
const fpBefore = await fingerprint();
const opsBefore = JSON.stringify(await paths());
await p.evaluate(async () => { await (await import('/js/app.js')).saveProject({ silent: true }); });
const slug = await p.evaluate(() => window.__cg.app.slug);
await p.reload({ waitUntil: 'networkidle' });
await ready(p);
await p.waitForFunction((sl) => window.__cg.app.slug === sl, slug, { timeout: 20000 }).catch(() => {});
await p.waitForTimeout(1500);
t('the walls are kept in the map file', JSON.stringify(await paths()) === opsBefore);
const fpAfter = await fingerprint();
t('the walled map reloads pixel-identical', fpAfter === fpBefore, `${fpBefore} vs ${fpAfter}`);
if (process.env.CG_SHOT_WALLS) {
  await p.evaluate(() => { window.__cg.R.compositeAll(); window.__cg.R.requestDraw(); });
  await p.waitForTimeout(300);
  await p.screenshot({ path: process.env.CG_SHOT_WALLS });
}


/* ========================================================================== *
 * The art: version 15.
 * ========================================================================== */

const TEXTURES = ['churned-mud', 'trampled-snow', 'charred-boards'];
const TEX_GROUPS = ['land', 'land', 'floor'];
const TEX_LABELS = ['Churned Mud', 'Trampled Snow', 'Charred Boards'];
const STAMPS = ['trebuchet', 'ballista', 'battering-ram', 'siege-tower', 'mantlet', 'gabion',
  'cheval-de-frise', 'shot-pile'];
const STAMP_LABELS = ['Trebuchet', 'Ballista', 'Battering Ram', 'Siege Tower', 'Mantlet', 'Gabion',
  'Cheval de Frise', 'Pile of Shot'];

const art = await p.evaluate(async () => {
  const j = await (await fetch('/api/packs')).json();
  return j.packs.find((k) => k.id === 'starter').artVersion;
});
t('the starter pack is at art version 15 or later', art >= 15, art);

await newMap(p, { name: 'Siege Art Check', kind: 'battle', size: '20x15' });
const lib = await p.evaluate(async ([tex, st]) => {
  const A = await import('/js/assets.js');
  const get = (id) => A.library.byId.get(id);
  return {
    textures: tex.map((n) => get('starter/' + n)).map((a) => a && [a.kind, a.group, a.tileable]),
    stamps: st.map((n) => [0, 2, 3].map((v) => get('starter/' + n + (v ? '-' + v : '')))
      .map((a) => a && [a.kind, a.group])),
  };
}, [TEXTURES, STAMPS]);
t('three siege textures are in the library',
  lib.textures.every((a, i) => a && a[0] === 'terrain' && a[1] === TEX_GROUPS[i] && a[2] === true),
  JSON.stringify(lib.textures));
t('eight siege symbols, three variants of each',
  lib.stamps.every((v) => v.every((a) => a && a[0] === 'stamp' && a[1] === 'siege')),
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

// A siege: the mud and the snow outside, a burnt gatehouse floor, floored
// with the Room tool; the engines stood on them with the Stamp tool.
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
const ROOMS = [[1, 1, 12, 14], [13, 1, 19, 8], [13, 9, 19, 14]];
for (let i = 0; i < TEX_LABELS.length; i++) {
  await pickTexture(TEX_LABELS[i]);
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
const spots = [[220, 300], [560, 200], [700, 520], [360, 640], [560, 820], [1000, 200], [1150, 450], [1100, 820]];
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
if (process.env.CG_SHOT_SIEGE) {
  await p.keyboard.press('Escape');
  await p.screenshot({ path: process.env.CG_SHOT_SIEGE });
}


/* ========================================================================== */

t('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
for (const [s, n, note] of out) console.log(`${s}  ${n}${note ? '  -- ' + note : ''}`);
console.log(`\n${out.length - fails}/${out.length} passed`);
await b.close();
process.exit(fails ? 1 : 0);

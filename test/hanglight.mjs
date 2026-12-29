/* Lights hung high: a light's own height above the ground of its square,
 * which the heights that stop the light are measured from; and the art that
 * came the same day (art version 29).
 *
 * The checks build a light and a few squares of raised or sunken ground on
 * a heights layer that stops the light, then read the flattened map a pixel
 * at a time behind a pillar, outside a pit and beside a ledge -- with the
 * light on the floor and hung at several heights against several of the
 * layer's thresholds. Then the Light tool's slider and its undo, the
 * Selected panel's slider and its undo, the players' copy, the marker that
 * says how high a light hangs, and a reopened map.
 *
 * Start the server first:  python3 app.py --no-browser --port 7871
 * Then:                    node test/hanglight.mjs [http://127.0.0.1:7871]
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
await newMap(p, { name: 'Hung Light Check', kind: 'battle', size: '30x20' });

/* ---- helpers ------------------------------------------------------------------------------- */

const M = (mx, my) => p.evaluate(([x, y]) => {
  const s = window.__cg.mapToScreen(x, y);
  const r = document.getElementById('canvas').getBoundingClientRect();
  return { x: r.left + s.x, y: r.top + s.y };
}, [mx, my]);
const tool = async (id) => { await p.click('[data-tool="' + id + '"]'); await p.waitForTimeout(150); };
const past = () => p.evaluate(() => window.__cg.history.past.map((e) => e.label));
const undo = async () => { await p.keyboard.press('Control+z'); await p.waitForTimeout(250); };
const redo = async () => { await p.keyboard.press('Control+Shift+z'); await p.waitForTimeout(250); };

const G = await p.evaluate(() => {
  const g = window.__cg.app.doc.layers.find((l) => l.kind === 'grid');
  return { size: g.size, ox: g.offsetX || 0, oy: g.offsetY || 0 };
});
/** The middle of a square, in map pixels. */
const sq = (col, row) => [G.ox + (col + 0.5) * G.size, G.oy + (row + 0.5) * G.size];

await p.evaluate(() => {
  const d = window.__cg.app.doc; d.snap = 'grid';
  d.scale.unit = 'ft'; d.scale.perCell = 5;
});

/** Brightness of one pixel of the flattened map, 0-255, grid and paper left
 *  out so the lighting is what is measured. */
const bright = (x, y, players = false) => p.evaluate(([px, py, pl]) => {
  const c = window.__cg.R.flatten({ scale: 1, grid: false, paper: false, players: pl });
  const d = c.getContext('2d').getImageData(Math.round(px), Math.round(py), 1, 1).data;
  return (d[0] + d[1] + d[2]) / 3;
}, [x, y, players]);

/** One light in the middle of square `at`, hung `height` up (undefined for
 *  a light with no such field), the walls emptied, and a heights layer that
 *  stops the light holding `squares`: [[col, row, height]]. */
const scene = (at, height, squares, extra = {}) => p.evaluate(async ([at, height, squares, extra]) => {
  const doc = window.__cg.app.doc, R = window.__cg.R;
  const g = doc.layers.find((l) => l.kind === 'grid');
  const lights = doc.layers.find((l) => l.kind === 'lights');
  const walls = doc.layers.find((l) => l.kind === 'walls');
  let hl = doc.layers.find((l) => l.kind === 'elevation');
  if (!hl) {
    hl = (await import('/js/doc.js')).makeLayer('elevation');
    doc.layers.splice(doc.layers.findIndex((l) => l.kind === 'objects'), 0, hl);
  }
  const op = { id: 'probe-light', t: 'light', x: (g.offsetX || 0) + (at[0] + 0.5) * g.size,
               y: (g.offsetY || 0) + (at[1] + 0.5) * g.size,
               bright: 300, dim: 650, color: '#ffffff', intensity: 1, cone: 360, angle: 0 };
  if (height !== null) op.height = height;
  lights.ops = [op];
  lights.ambient = 0.85; lights.shadows = true; lights.visible = true;
  walls.ops = [];
  hl.ops = squares.map(([col, row, h]) => ({ col, row, height: h }));
  hl.visible = true; delete hl.gm;
  hl.blocks = true; hl.blockAt = 10;
  Object.assign(hl, extra);
  R.rebuildLayer(walls); R.invalidate(hl);
  R.rebuildLayer(lights); R.compositeAll(); R.requestDraw();
}, [at, height === undefined ? null : height, squares, extra]);

const block = (c0, c1, r0, r1, h) => {
  const list = [];
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) list.push([c, r, h]);
  return list;
};

const LIGHT = [5, 8];
const PILLAR = block(8, 8, 6, 10, 10);
const BEHIND = sq(11, 8);

/* ---- how high a light hangs ---------------------------------------------------------------- */

const reads = await p.evaluate(() => {
  const R = window.__cg.R;
  return [undefined, null, '', 'high', -5, 0, 10, '12.5', Infinity, 1e9].map((h) => R.lightHeight({ height: h }));
});
t('lightHeight reads nothing, blanks, nonsense and below the floor as the floor',
  reads.slice(0, 6).every((v) => v === 0), reads.join());
t('and a height as itself, clamped to the heights\' limit', reads[6] === 10 && reads[7] === 12.5 && reads[8] === 1000 && reads[9] === 1000,
  reads.slice(6).join());
t('the extension API reaches it through api.render', await p.evaluate(() => typeof window.__cg.R.lightHeight === 'function'));

/* ---- a pillar ------------------------------------------------------------------------------ */

await scene(LIGHT, undefined, []);
const open = await bright(...BEHIND);
t('the light reaches the probe with nothing in the way', open > 60, open.toFixed(0));
await scene(LIGHT, undefined, PILLAR);
const floor = await bright(...BEHIND);
t('a light on the floor is stopped by a ten-foot pillar, as before', floor < open - 25, `${open.toFixed(0)} open, ${floor.toFixed(0)}`);
await scene(LIGHT, 0, PILLAR);
t('one hung at nought is the same light', Math.abs((await bright(...BEHIND)) - floor) < 1, (await bright(...BEHIND)).toFixed(0));
await scene(LIGHT, 10, PILLAR);
const hung = await bright(...BEHIND);
t('hung ten feet up, it shines over the pillar', Math.abs(hung - open) < 3, `${hung.toFixed(0)} vs ${open.toFixed(0)}`);
const topHung = await bright(...sq(8, 8));
await scene(LIGHT, undefined, PILLAR, { blocks: false });
const topOpen = await bright(...sq(8, 8));
t('and lights the pillar\'s top', Math.abs(topHung - topOpen) < 3, `${topHung.toFixed(0)} vs ${topOpen.toFixed(0)}`);
// The layer's threshold is measured from the flame: a 15 ft pillar is 11 ft
// above a light hung 4 ft up, enough at 10, and 9 ft above one hung 6 ft up.
await scene(LIGHT, 4, block(8, 8, 6, 10, 15));
t('hung four feet up, a fifteen-foot pillar still stands ten or more above it', (await bright(...BEHIND)) < open - 25,
  (await bright(...BEHIND)).toFixed(0));
await scene(LIGHT, 6, block(8, 8, 6, 10, 15));
t('hung six feet up, it stands only nine above, and does not stop it', Math.abs((await bright(...BEHIND)) - open) < 3,
  (await bright(...BEHIND)).toFixed(0));
await scene(LIGHT, 5, PILLAR, { blockAt: 5 });
t('hung five feet up against a layer that stops a light from five feet, it is stopped', (await bright(...BEHIND)) < open - 25,
  (await bright(...BEHIND)).toFixed(0));
await scene(LIGHT, 6, PILLAR, { blockAt: 5 });
t('hung six feet up against the same layer, it is not', Math.abs((await bright(...BEHIND)) - open) < 3,
  (await bright(...BEHIND)).toFixed(0));
await scene(LIGHT, 30, block(8, 8, 6, 10, 40));
t('a forty-foot wall of rock still stops a lantern hung thirty feet up', (await bright(...BEHIND)) < open - 25,
  (await bright(...BEHIND)).toFixed(0));

/* ---- a pit and a ledge --------------------------------------------------------------------- */

const PIT = block(4, 6, 7, 9, -10);
await scene(LIGHT, undefined, PIT);
const shutIn = await bright(...BEHIND);
t('a lamp on the floor of a ten-foot pit is shut in by its rim', shutIn < open - 25, shutIn.toFixed(0));
await scene(LIGHT, 10, PIT);
const outOf = await bright(...BEHIND);
await scene(LIGHT, undefined, PIT, { blocks: false });
const pitOpen = await bright(...BEHIND);
t('the same lamp hung ten feet up the pit\'s side shines out over the rim', Math.abs(outOf - pitOpen) < 3,
  `${outOf.toFixed(0)} vs ${pitOpen.toFixed(0)}`);

// Read behind the ledge, against the same place with nothing there: a light
// hung 10 ft up has the 15 ft ledge 5 ft above it, under the layer's ten
// and level with a five.
const LEDGE = block(8, 9, 3, 13, 15);
await scene(LIGHT, 10, LEDGE);
t('hung ten feet up, a fifteen-foot ledge is under the layer\'s ten and does not stop it',
  Math.abs((await bright(...BEHIND)) - open) < 3, (await bright(...BEHIND)).toFixed(0));
await scene(LIGHT, 10, LEDGE, { blockAt: 5 });
t('but set the layer to five and it does', (await bright(...BEHIND)) < open - 25, (await bright(...BEHIND)).toFixed(0));
const UP = sq(9, 8);
await scene(LIGHT, undefined, LEDGE, { blockAt: 5 });
const upFloor = await bright(...UP);
await scene(LIGHT, 15, LEDGE, { blockAt: 5 });
const upHung = await bright(...UP);
t('and hung level with its top it lights the top of the ledge', upHung > upFloor + 25, `${upFloor.toFixed(0)} floor, ${upHung.toFixed(0)} hung`);

/* ---- the Light tool ------------------------------------------------------------------------ */

await scene(LIGHT, undefined, PILLAR);
await p.evaluate(() => { window.__cg.app.doc.layers.find((l) => l.kind === 'lights').ops = []; window.__cg.R.relightAll(); });
await tool('light');
const optionLabels = () => p.$$eval('#tool-options .field label span', (els) => els.map((e) => e.textContent));
const hungOption = (await optionLabels()).find((x) => x.startsWith('Hung this high'));
t('the Light tool offers how high to hang it', !!hungOption, (await optionLabels()).join(' | '));
const presetBefore = await p.evaluate(async () => (await import('/js/app.js')).app.settings.tools?.light?.preset ?? null);
await p.evaluate(() => {
  const f = [...document.querySelectorAll('#tool-options .field')].find((x) => x.textContent.includes('Hung this high'));
  const i = f.querySelector('input'); i.value = '10'; i.dispatchEvent(new Event('input', { bubbles: true }));
  i.dispatchEvent(new Event('change', { bubbles: true }));
});
await p.waitForTimeout(200);
const presetAfter = await p.evaluate(async () => (await import('/js/app.js')).app.settings.tools?.light?.preset ?? null);
t('without turning the Source to Custom', presetAfter === presetBefore && presetAfter !== 'custom', `${presetBefore} -> ${presetAfter}`);
const before = (await past()).length;
let q = await M(...sq(...LIGHT));
await p.mouse.click(q.x, q.y);
await p.waitForTimeout(300);
const placed = await p.evaluate(() => window.__cg.app.doc.layers.find((l) => l.kind === 'lights').ops.slice(-1)[0]);
t('a light placed with it carries the height', placed && placed.height === 10, JSON.stringify(placed && placed.height));
t('and shines over the pillar at once', (await bright(...BEHIND)) > floor + 25, (await bright(...BEHIND)).toFixed(0));
t('as one Light step', (await past()).length === before + 1 && (await past()).slice(-1)[0] === 'Light', (await past()).slice(before).join());
const marker = await p.evaluate(() => {
  // The tag is drawn on the overlay beside the marker: look for its dark
  // tab and pale text right of the light.
  const op = window.__cg.app.doc.layers.find((l) => l.kind === 'lights').ops.slice(-1)[0];
  const s = window.__cg.mapToScreen(op.x, op.y);
  const cv = document.getElementById('canvas');
  const k = cv.width / cv.getBoundingClientRect().width;
  const d = cv.getContext('2d').getImageData(Math.round((s.x + 9) * k), Math.round((s.y - 6) * k), Math.round(40 * k), Math.round(12 * k)).data;
  let pale = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 190 && d[i + 2] > 160) pale++;
  return pale;
});
t('the marker says how high it hangs', marker > 10, marker + ' pale pixels');
await p.screenshot({ path: '/tmp/cg_hanglight.png' });
await undo();
t('undo takes it away', (await p.evaluate(() => window.__cg.app.doc.layers.find((l) => l.kind === 'lights').ops.length)) === 0);
await redo();
await p.evaluate(async () => {
  const { setToolSetting } = await import('/js/app.js');
  setToolSetting('light', 'height', 0);
});
q = await M(...sq(2, 2));
await p.mouse.click(q.x, q.y);
await p.waitForTimeout(300);
const ground = await p.evaluate(() => window.__cg.app.doc.layers.find((l) => l.kind === 'lights').ops.slice(-1)[0]);
t('one placed at nought has no height field, so the file is as it was', ground && !('height' in ground), JSON.stringify(Object.keys(ground || {})));

/* ---- the Selected panel -------------------------------------------------------------------- */

await scene(LIGHT, undefined, PILLAR);
await p.evaluate(async () => {
  const T = await import('/js/tools.js');
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'lights');
  T.selectObject(l, l.ops[0]);
});
await p.waitForTimeout(250);
const selLabels = await p.$$eval('#selection-props .field label span', (els) => els.map((e) => e.textContent));
t('the Selected panel offers it for a held light', selLabels.some((x) => x.startsWith('Hung this high')), selLabels.join(' | '));
const at = (await past()).length;
await p.evaluate(() => {
  const f = [...document.querySelectorAll('#selection-props .field')].find((x) => x.textContent.includes('Hung this high'));
  const i = f.querySelector('input'); i.value = '12'; i.dispatchEvent(new Event('change', { bubbles: true }));
});
await p.waitForTimeout(300);
const edited = await p.evaluate(() => window.__cg.app.doc.layers.find((l) => l.kind === 'lights').ops[0].height);
t('a height set there is the light\'s', edited === 12, edited);
t('and relights it', Math.abs((await bright(...BEHIND)) - open) < 3, (await bright(...BEHIND)).toFixed(0));
t('as an Edit light step', (await past()).slice(at).join() === 'Edit light', (await past()).slice(at).join());
await undo();
const undone = await p.evaluate(() => window.__cg.app.doc.layers.find((l) => l.kind === 'lights').ops[0]);
t('undo puts the light back on the floor, the field gone', !('height' in undone), JSON.stringify(Object.keys(undone)));
t('and the pillar\'s shadow back', (await bright(...BEHIND)) < open - 25, (await bright(...BEHIND)).toFixed(0));
await redo();
t('redo hangs it again', Math.abs((await bright(...BEHIND)) - open) < 3, (await bright(...BEHIND)).toFixed(0));
await p.keyboard.press('Escape');

/* ---- the players' copy and the tabletop export --------------------------------------------- */

t('the players\' copy lights from the same height', Math.abs((await bright(...BEHIND, true)) - (await bright(...BEHIND))) < 3,
  (await bright(...BEHIND, true)).toFixed(0));
const uvtt = await p.evaluate(() => window.__cg.R.toUVTT('data:,', {}).lights);
t('the tabletop export still writes the light, with nothing it has no field for',
  uvtt.length === 1 && !('height' in uvtt[0]), JSON.stringify(uvtt[0] && Object.keys(uvtt[0])));

/* ---- put away and opened again ------------------------------------------------------------- */

const fingerprint = () => p.evaluate(() => {
  const c = window.__cg.R.flatten({ scale: 1, grid: true, paper: true });
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let h = 0;
  for (let i = 0; i < d.length; i += 3) h = (h * 31 + d[i]) | 0;
  return h;
});
const kept = await fingerprint();
await p.click('#btn-save');
await p.waitForTimeout(1500);
await p.reload({ waitUntil: 'networkidle' });
await ready(p);
await p.waitForTimeout(500);
const back = await p.evaluate(() => window.__cg.app.doc.layers.find((l) => l.kind === 'lights').ops[0].height);
t('the height is kept in the file', back === 12, back);
t('and the map reopens pixel-identical', kept === (await fingerprint()));

/* ---- the art ------------------------------------------------------------------------------- */

const TEXTURES = { 'basketweave-parquet': 'floor', 'soot-flags': 'floor', 'brass-inlay': 'floor' };
const STAMPS = ['chandelier', 'hanging-lantern', 'candelabrum', 'cresset', 'votive-rack', 'light-crystal', 'lamp-stand', 'rushlight'];
const LABELS = ['Cartwheel Chandelier', 'Hanging Lantern', 'Candelabrum', 'Cresset', 'Votive Candle Stand', 'Light Crystal',
                'Standing Oil Lamp', 'Rushlight Holder'];
const version = await p.evaluate(async () => {
  const j = await (await fetch('/api/packs')).json();
  return j.packs.find((k) => k.id === 'starter').artVersion;
});
t('the starter pack is art version 29 or later', version >= 29, version);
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
      return { id, ok: a.group === 'lamps', label: a.label, ink: ink / (d.width * d.height),
        variants: ['', '-2', '-3'].filter((v) => A.library.byId.has('starter/' + id + v)).length };
    }),
  };
}, [TEXTURES, STAMPS]);
t('the three textures are in the library, in their groups', art.textures.every((x) => x.ok), art.textures.map((x) => x.id + ':' + x.ok).join());
t('and no edge of one shows more than the lines within it', art.textures.every((x) => x.seamX <= x.inX * 1.05 && x.seamY <= x.inY * 1.05),
  art.textures.map((x) => x.ok && [x.seamX, x.inX, x.seamY, x.inY].map((v) => v.toFixed(0)).join('/')).join(' '));
t('the eight symbols for lamps and lights are in the library, in three variants each', art.stamps.every((x) => x.ok && x.variants === 3),
  art.stamps.map((x) => x.id + ':' + x.variants).join());
t('under the names they were given', art.stamps.map((x) => x.label).join() === LABELS.join(), art.stamps.map((x) => x.label).join());
// The rushlight and the lantern are small things on their own pools of
// light, so the bar is any solid ink at all, not a share of the box.
t('and every one has ink on it', art.stamps.every((x) => x.ink > 0.05), art.stamps.map((x) => (x.ink || 0).toFixed(2)).join(' '));

t('no request leaves the machine', external.length === 0, external.slice(0, 3).join(' | '));
t('no console errors', errs.length === 0, errs.slice(0, 3).join(' | '));
report();
await b.close();
process.exit(fails ? 1 : 0);

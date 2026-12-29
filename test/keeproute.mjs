/* Keeping a measured route: the Measure tool's route, turned into a path on
 * the paths layer at a keystroke, named with its distance; and the art that
 * came the same day (art version 30).
 *
 * The checks measure a route of three legs, keep it with Enter, and read
 * the path that was made -- its kind, its corners, its name and its length
 * against the route's -- then its undo and redo, the panel's choice of kind
 * and of name, the button, what happens with no route, with a sight line
 * and with the paths layer locked, and a reopened map.
 *
 * Start the server first:  python3 app.py --no-browser --port 7871
 * Then:                    node test/keeproute.mjs [http://127.0.0.1:7871]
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
await newMap(p, { name: 'Kept Route Check', kind: 'region' });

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
  await p.waitForTimeout(120);
};
const click = async (a) => { const s = await M(...a); await p.mouse.click(s.x, s.y); await p.waitForTimeout(120); };
const key = async (k) => { await p.keyboard.press(k); await p.waitForTimeout(150); };
const past = () => p.evaluate(() => window.__cg.history.past.map((e) => e.label));
const undo = async () => { await p.keyboard.press('Control+z'); await p.waitForTimeout(250); };
const redo = async () => { await p.keyboard.press('Control+Shift+z'); await p.waitForTimeout(250); };
const reading = () => p.evaluate(async () => {
  const r = (await import('/js/tools.js')).TOOLS.measure.reading();
  return r && { text: r.text, cells: r.cells, legs: r.legs.length, points: r.points, daysText: r.daysText };
});
const stops = () => p.evaluate(async () => (await import('/js/tools.js')).TOOLS.measure.state.points.length);
const paths = () => p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'paths');
  return l.ops.map((o) => ({ ...o, length: window.__cg.R.pathLength(o) }));
});
const step = () => p.evaluate(async () => (await import('/js/doc.js')).gridStepPx(window.__cg.app.doc));
const setOption = (k, v) => p.evaluate(async ([k, v]) => {
  (await import('/js/app.js')).setToolSetting('measure', k, v);
}, [k, v]);
const toolPanel = () => p.evaluate(() => document.body.innerText);
const button = () => p.$('[data-action="keep-route"]');

await p.evaluate(() => {
  const d = window.__cg.app.doc; d.snap = 'off';
  d.scale.unit = 'mi'; d.scale.perCell = 5; d.scale.dayTravel = 24;
});

/* ---- a route, kept with Enter -------------------------------------------------------------- */

await tool('measure');
await setOption('mode', 'route');
await setOption('keepAs', 'trail');
await setOption('keepName', true);
await tool('select'); await tool('measure');
t('the Measure tool offers to keep the route', !!(await button()));
t('and asks what kind of path it becomes', (await toolPanel()).includes('Keep it as'));

const A = [300, 300], B = [900, 320], C = [920, 760], D = [1400, 700];
const before = (await paths()).length;
await drag(A, B);
await click(C);
await click(D);
const r = await reading();
t('a route of three legs is measured', r && r.legs === 3, r && r.legs);
await key('Enter');
let ps = await paths();
const kept = ps[ps.length - 1];
t('Enter keeps it as one new path', ps.length === before + 1, ps.length - before);
t('a trail, by default', kept && kept.style === 'trail', kept && kept.style);
t('with a corner at every stop and none between', kept && kept.points.length === 4
  && kept.points.every((q, i) => Math.hypot(q.x - r.points[i].x, q.y - r.points[i].y) < 1e-6), kept && kept.points.length);
t('drawn sharp, so its corners are the route\'s', kept && kept.sharp === true);
t('named with the distance and the days', kept && kept.name === r.text + ' \u00b7 ' + r.daysText, kept && kept.name + ' / ' + r.text);
const px = await step();
t('and as long as the route it was measured as', kept && Math.abs(kept.length / px - r.cells) < 1e-6,
  kept && (kept.length / px).toFixed(4) + ' vs ' + r.cells.toFixed(4));
t('in the width and colour the Path tool draws a trail in', await p.evaluate(async (k) => {
  const { toolSetting } = await import('/js/app.js');
  return k.width === toolSetting('path', 'width_trail', 4) && k.color === toolSetting('path', 'color_trail', '#6b5334');
}, kept), kept && kept.width + ' ' + kept.color);
t('the route is cleared once it is kept', (await stops()) === 0);
t('one step in the history', (await past()).slice(-1)[0] === 'Keep route', (await past()).slice(-1)[0]);

await undo();
t('undo takes the path away', (await paths()).length === before);
await redo();
ps = await paths();
t('redo puts the same path back', ps.length === before + 1 && ps[ps.length - 1].id === kept.id);

/* ---- the panel's choices ------------------------------------------------------------------- */

await setOption('keepAs', 'road');
await setOption('keepName', false);
await drag([300, 900], [800, 900]);
await p.click('[data-action="keep-route"]');
await p.waitForTimeout(200);
ps = await paths();
let last = ps[ps.length - 1];
t('the button keeps it too', ps.length === before + 2);
t('as a road when the panel says road', last.style === 'road', last.style);
t('and with no name when naming is off', last.name === undefined, last.name);

await setOption('keepAs', 'searoute');
await setOption('keepName', true);
await p.evaluate(() => { delete window.__cg.app.doc.scale.dayTravel; window.__cg.app.doc.scale.dayTravel = 0; });
await drag([1500, 200], [1500, 900]);
const r2 = await reading();
await key('Enter');
ps = await paths();
last = ps[ps.length - 1];
t('a sea route can be kept', last.style === 'searoute', last.style);
t('with only its distance when the map has no day\'s travel', last.name === r2.text, last.name + ' / ' + r2.text);

await setOption('keepAs', 'citywall');
await drag([300, 1000], [700, 1000]);
await key('Enter');
ps = await paths();
t('a kind nobody travels falls back to a trail', ps[ps.length - 1].style === 'trail', ps[ps.length - 1].style);
await setOption('keepAs', 'trail');

/* ---- when there is nothing to keep --------------------------------------------------------- */

let n = (await paths()).length;
await key('Escape');
await p.click('[data-action="keep-route"]');
await p.waitForTimeout(200);
t('with no route the button keeps nothing', (await paths()).length === n);
await key('Enter');
t('nor does Enter', (await paths()).length === n);

await setOption('mode', 'sight');
await tool('select'); await tool('measure');
t('a sight line offers no button', !(await button()));
await drag([300, 300], [800, 300]);
await key('Enter');
t('and Enter does not keep a sight line', (await paths()).length === n);
await key('Escape');
await setOption('mode', 'route');
await tool('select'); await tool('measure');

await p.evaluate(() => { window.__cg.app.doc.layers.find((l) => l.kind === 'paths').locked = true; });
await drag([300, 600], [800, 600]);
await key('Enter');
t('a locked paths layer is not drawn on', (await paths()).length === n);
t('and the route is left to try again', (await stops()) === 2);
await p.evaluate(() => { window.__cg.app.doc.layers.find((l) => l.kind === 'paths').locked = false; });
await key('Enter');
t('which works once the layer is unlocked', (await paths()).length === n + 1);

/* ---- kept in the file ---------------------------------------------------------------------- */

const fingerprint = () => p.evaluate(() => {
  const c = window.__cg.R.flatten({ scale: 1, grid: true, paper: true });
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let h = 0;
  for (let i = 0; i < d.length; i += 3) h = (h * 31 + d[i]) | 0;
  return h;
});
const print = await fingerprint();
const count = (await paths()).length;
await p.click('#btn-save');
await p.waitForTimeout(1500);
await p.reload({ waitUntil: 'networkidle' });
await ready(p);
await p.waitForTimeout(500);
const again = await paths();
t('the kept paths are in the file', again.length === count && again.some((x) => x.id === kept.id && x.name === kept.name), again.length);
t('and the map reopens pixel-identical', print === (await fingerprint()));

/* ---- the art ------------------------------------------------------------------------------- */

const TEXTURES = { duckboards: 'floor', 'wet-tiles': 'floor', 'hot-spring': 'water' };
const STAMPS = ['plunge-pool', 'sauna-stove', 'bath-bench', 'laver', 'towel-rack', 'soaking-tub', 'rubbing-slab', 'bath-buckets'];
const LABELS = ['Plunge Pool', 'Sauna Stove', 'Slatted Bath Bench', 'Stone Laver', 'Towel Rail', 'Wooden Soaking Tub',
                'Rubbing Slab', 'Buckets and Ladle'];
const version = await p.evaluate(async () => {
  const j = await (await fetch('/api/packs')).json();
  return j.packs.find((k) => k.id === 'starter').artVersion;
});
t('the starter pack is art version 30 or later', version >= 30, version);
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
      return { id, ok: a.group === 'bathhouse', label: a.label, ink: ink / (d.width * d.height),
        variants: ['', '-2', '-3'].filter((v) => A.library.byId.has('starter/' + id + v)).length };
    }),
  };
}, [TEXTURES, STAMPS]);
t('the three textures are in the library, in their groups', art.textures.every((x) => x.ok), art.textures.map((x) => x.id + ':' + x.ok).join());
t('and no edge of one shows more than the lines within it', art.textures.every((x) => x.seamX <= x.inX * 1.05 && x.seamY <= x.inY * 1.05),
  art.textures.map((x) => x.ok && [x.seamX, x.inX, x.seamY, x.inY].map((v) => v.toFixed(0)).join('/')).join(' '));
t('the eight symbols for a bathhouse are in the library, in three variants each', art.stamps.every((x) => x.ok && x.variants === 3),
  art.stamps.map((x) => x.id + ':' + x.variants).join());
t('under the names they were given', art.stamps.map((x) => x.label).join() === LABELS.join(), art.stamps.map((x) => x.label).join());
t('and every one has ink on it', art.stamps.every((x) => x.ink > 0.1), art.stamps.map((x) => (x.ink || 0).toFixed(2)).join(' '));

t('no request leaves the machine', external.length === 0, external.slice(0, 3).join(' | '));
t('no console errors', errs.length === 0, errs.slice(0, 3).join(' | '));
report();
await b.close();
process.exit(fails ? 1 : 0);

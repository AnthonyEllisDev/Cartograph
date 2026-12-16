/* A scale bar on the map, and the mine's art that came the same day (art
 * version 18).
 *
 * The bar over the canvas belongs to the window: it follows the zoom and is in
 * no export. This one is part of the picture. It is drawn on the frame layer
 * and worked out from the map's scale and grid when the frame draws, so this
 * suite checks that its length is the distance it claims, by its pixels and
 * against the measure tool; that a change to the scale or the grid takes it
 * along; that it keeps clear of the title, the references and the border; that
 * each change is one undo step; and that it exports and reloads. Then the
 * three textures and eight mine symbols.
 *
 * Start the server first:  python3 app.py --no-browser --port 7871
 * Then:                    node test/scalebar.mjs [http://127.0.0.1:7871]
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
process.on('unhandledRejection', (err) => {
  report();
  console.log('\nthrew: ' + (err && err.message));
  process.exit(1);
});

const TEXTURES = [['hewn-rock', 'floor'], ['ore-vein', 'floor'], ['coal-seam', 'floor']];
const STAMPS = ['mine-rails', 'mine-cart', 'windlass', 'ore-heap', 'timber-set', 'sluice-box', 'powder-kegs', 'crystal-cluster'];
const LABELS = ['Mine Rails', 'Ore Cart', 'Shaft and Windlass', 'Ore Heap', 'Timber Set', 'Sluice Box', 'Powder Kegs', 'Crystal Cluster'];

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
await newMap(p, { name: 'Scale Check', kind: 'region' });

/* ---- helpers ---------------------------------------------------------------- */

const frame = () => p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'frame');
  return l ? Object.assign({}, l, { ops: undefined }) : null;
});
const bar = () => p.evaluate(() => {
  const doc = window.__cg.app.doc;
  const l = doc.layers.find((x) => x.kind === 'frame');
  return l ? window.__cg.R.scaleBarBox(l, doc) : null;
});
const past = () => p.evaluate(() => window.__cg.history.past.length);
const undo = async () => { await p.evaluate(async () => { (await import('/js/history.js')).undo(); }); await p.waitForTimeout(250); };
const redo = async () => { await p.evaluate(async () => { (await import('/js/history.js')).redo(); }); await p.waitForTimeout(250); };
const hash = (fresh) => p.evaluate((fresh) => {
  const R = window.__cg.R;
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'frame');
  if (fresh) R.rebuildLayer(l);
  const c = R.canvasFor(l);
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let h = 0; for (let i = 0; i < d.length; i++) h = (h * 31 + d[i]) >>> 0;
  return h;
}, !!fresh);
const flatHash = (opts) => p.evaluate((opts) => {
  const c = window.__cg.R.flatten(Object.assign({ scale: 0.5 }, opts));
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let h = 0; for (let i = 0; i < d.length; i++) h = (h * 31 + d[i]) >>> 0;
  return h;
}, opts || {});
const panel = async (key, value) => {
  await p.evaluate(([key, v]) => {
    const i = document.querySelector('[data-frame="' + key + '"]').querySelector('input, select');
    i.value = String(v); i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change'));
  }, [key, value]);
  await p.waitForTimeout(250);
};
const labelled = async (label, value) => {
  await p.evaluate(([label, v]) => {
    const f = [...document.querySelectorAll('.field')].find((x) => {
      const s = x.querySelector('label span'); return s && s.textContent === label;
    });
    const i = f.querySelector('input, select');
    i.value = String(v); i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change'));
  }, [label, value]);
  await p.waitForTimeout(250);
};
const direct = (fields) => p.evaluate((f) => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'frame');
  Object.assign(l, f); window.__cg.R.invalidate(l);
}, fields);
const select = (kind) => p.evaluate(async (kind) => {
  const A = await import('/js/app.js');
  A.setActiveLayer(A.app.doc.layers.find((l) => l.kind === kind).id);
}, kind);
// The bar as the pixels have it: the longest run of ink along its top row,
// which the outline makes unbroken from one end to the other.
const drawnLength = () => p.evaluate(() => {
  const R = window.__cg.R, doc = window.__cg.app.doc;
  const l = doc.layers.find((x) => x.kind === 'frame');
  const s = R.scaleBarBox(l, doc);
  const y0 = Math.floor(s.y + s.size * 1.6), y1 = Math.ceil(s.y + s.size * 2.4);
  const x0 = Math.floor(s.x + s.size * 0.9), w = Math.ceil(s.w - s.size * 1.8);
  const d = R.canvasFor(l).getContext('2d').getImageData(x0, y0, w, y1 - y0).data;
  let best = 0;
  for (let y = 0; y < y1 - y0; y++) {
    let run = 0;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i] < 150 && d[i + 3] > 200) best = Math.max(best, ++run); else run = 0;
    }
  }
  return best;
});

/* ---- from the palette, on a map with no frame --------------------------------- */

const bare = await flatHash();
const exported0 = await flatHash({ paper: false });
const before = await past();
await p.keyboard.press('Control+k');
await p.waitForTimeout(250);
await p.keyboard.type('scale bar');
await p.waitForTimeout(200);
const offered = await p.evaluate(() => document.querySelector('.palette, #palette, [class*=palette]').textContent);
const at = [offered.indexOf('Show or hide the scale bar'), offered.indexOf('Put the scale on the map')];
t('"scale bar" in the palette offers both, the toggle that changes nothing first', at[0] >= 0 && at[1] > at[0], at.join(','));
await p.keyboard.press('Control+a');
await p.keyboard.type('put the scale');
await p.waitForTimeout(200);
await p.keyboard.press('Enter');
await p.waitForTimeout(500);
const made = await frame();
t('the palette puts a scale bar on a map with no frame', made && made.scaleBar === 'bottom-left' && made.style === 'none',
  JSON.stringify(made && [made.style, made.scaleBar]));
t('as one undo step', (await past()) === before + 1, (await past()) - before);
const first = await bar();
const edge = await p.evaluate((s) => {
  const doc = window.__cg.app.doc;
  const c = window.__cg.R.canvasFor(doc.layers.find((x) => x.kind === 'frame'));
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let out = 0;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    if (d[(y * c.width + x) * 4 + 3] && (x < s.x - 4 || x > s.x + s.w + 4 || y < s.y - 4 || y > s.y + s.h + 4)) out++;
  }
  return out;
}, first);
t('with no border drawn, only the bar', edge === 0, edge);
await undo();
t('undo takes it all away', (await frame()) === null && (await flatHash()) === bare);
await redo();
t('redo puts it back', (await frame()).scaleBar === 'bottom-left' && (await flatHash()) !== bare);

/* ---- it tells the truth --------------------------------------------------------- */

const truth = () => p.evaluate(async () => {
  const D = await import('/js/doc.js');
  const doc = window.__cg.app.doc;
  const s = window.__cg.R.scaleBarBox(doc.layers.find((x) => x.kind === 'frame'), doc);
  return { units: s.units, unit: doc.scale.unit, measured: D.measureBetween(doc, { x: 0, y: 0 }, { x: s.px, y: 0 }).text,
           label: D.distanceLabel(doc, s.px) };
});
const tr = await truth();
t('the bar is as long as the distance it claims, by the measure tool', tr.label === tr.units + ' ' + tr.unit, JSON.stringify(tr));
const drawn = await drawnLength();
t('and by its pixels', Math.abs(drawn - first.px) <= 5, drawn + ' drawn, ' + first.px.toFixed(1) + ' laid out');
const round = (n) => { const k = n / Math.pow(10, Math.floor(Math.log10(n) + 1e-9)); return [1, 2, 2.5, 5].some((x) => Math.abs(k - x) < 1e-6); };
t('a round distance', round(first.units), first.units);
t('numbered from nought to the whole of it', first.ticks[0] === '0' && first.ticks[first.ticks.length - 1] === String(first.units), first.ticks.join(' '));
if (process.env.CG_SHOT) await p.screenshot({ path: process.env.CG_SHOT.replace(/\.png$/, '-region.png') });

const sweep = await p.evaluate(() => {
  const R = window.__cg.R, doc = window.__cg.app.doc;
  const l = doc.layers.find((x) => x.kind === 'frame');
  const was = Object.assign({}, doc.scale);
  const bad = [];
  for (const per of [0.01, 0.03, 0.5, 1, 3, 5, 6, 7.5, 10, 24, 100, 333, 1000, 10000]) {
    doc.scale.perCell = per;
    const s = R.scaleBarBox(l, doc);
    const k = s && s.units / Math.pow(10, Math.floor(Math.log10(s.units) + 1e-9));
    if (!s || ![1, 2, 2.5, 5].some((x) => Math.abs(k - x) < 1e-6) || s.ticks.some((x) => x.replace('.', '').length > 8)
        || s.x < 0 || s.x + s.w > doc.width) bad.push([per, s && s.units, s && s.ticks]);
  }
  doc.scale.perCell = 10000;
  const big = R.scaleBarBox(l, doc).ticks.slice(-1)[0];
  Object.assign(doc.scale, was);
  return { bad, big };
});
t('round, tidy and on the map at every scale from a hundredth to ten thousand', sweep.bad.length === 0, JSON.stringify(sweep.bad));
t('thousands are set off with a comma', /^\d{1,3}(,\d{3})+$/.test(sweep.big), sweep.big);

/* ---- it follows the map ------------------------------------------------------------ */

await labelled('One cell is', 25);
const rescaled = await bar();
t('changing the scale changes the bar', rescaled.units !== first.units && (await truth()).label === rescaled.units + ' mi', rescaled.units);
t('and redraws it', (await hash()) === (await hash(true)));
const h25 = await hash();
await labelled('Unit', 'km');
t('so does changing the unit', (await bar()).unitText === 'Kilometres' && (await hash()) !== h25 && (await hash()) === (await hash(true)));
await labelled('Unit', 'mi');
await labelled('One cell is', '');
const kept = await p.evaluate(() => window.__cg.app.doc.scale.perCell);
t('an emptied scale box is put back, not stored', kept === 25, kept);
await labelled('One cell is', -4);
t('nor is a negative one', (await p.evaluate(() => window.__cg.app.doc.scale.perCell)) === 25);
await labelled('One cell is', 10);

/* ---- the panel -------------------------------------------------------------------------- */

await select('frame');
await p.waitForTimeout(250);
const places = await p.evaluate(() => [...document.querySelectorAll('[data-frame="scaleBar"] option')].map((o) => o.value));
t('six places and none', places.join(',') === 'none,bottom-left,bottom,bottom-right,top-left,top,top-right', places.join(','));
const n0 = await past();
const start = JSON.stringify(await bar()), startHash = await hash();
await panel('scaleBar', 'top-right');
const tr1 = await bar();
const size = await p.evaluate(() => ({ w: window.__cg.app.doc.width, h: window.__cg.app.doc.height }));
t('top right is top right', tr1.x > size.w / 2 && tr1.y < size.h / 4, [tr1.x, tr1.y].map(Math.round).join(','));
await panel('scaleSize', 1.6);
t('a bigger bar is bigger', (await bar()).size > tr1.size * 1.5);
await panel('dayTravel', 12);
const day = await bar();
t('a day\'s travel is ruled under it, to scale', day.days && Math.abs(day.days.px / day.days.n / 12 - day.px / day.units) < 1e-9,
  JSON.stringify(day.days));
t('and says how far a day is', /travel, 12 miles/.test(day.days.text), day.days.text);
t('three changes, three steps', (await past()) === n0 + 3, (await past()) - n0);
await undo(); await undo(); await undo();
t('and three undos go back', JSON.stringify(await bar()) === start && (await hash()) === startHash);
await panel('dayTravel', 100000);
t('a day too long for the bar is left off, and the panel says so', (await bar()).days === null
  && /left off/.test(await p.textContent('[data-frame-note="scale"]')));
await panel('dayTravel', '');
t('an empty day is no day', (await frame()).dayTravel === 0, (await frame()).dayTravel);

/* ---- keeping clear ------------------------------------------------------------------------- */

const clashes = await p.evaluate(() => {
  const R = window.__cg.R, doc = window.__cg.app.doc;
  const base = doc.layers.find((x) => x.kind === 'frame');
  const bad = []; let n = 0;
  for (const style of Object.keys(R.FRAME_STYLES)) for (const place of Object.keys(R.SCALE_PLACES)) {
    for (const cartouche of Object.keys(R.CARTOUCHE_PLACES)) for (const refs of ['none', 'sheet']) for (const scaleSize of [0.5, 1, 2]) {
      const l = Object.assign({}, base, { style, scaleBar: place, cartouche, refs, scaleSize, dayTravel: 24, title: 'The Sundered Coast and the Isles Beyond' });
      const s = R.scaleBarBox(l, doc), c = R.cartoucheBox(l, doc);
      if (place === 'none') { if (s) bad.push('drawn for none'); continue; }
      n++;
      const g = R.frameBand(l, doc.width, doc.height);
      if (!s) { bad.push([style, place, cartouche, 'missing'].join(' ')); continue; }
      if (s.x < g.inner || s.y < g.inner || s.x + s.w > doc.width - g.inner || s.y + s.h > doc.height - g.inner) bad.push([style, place, cartouche, 'over the border'].join(' '));
      if (c && s.x < c.x + c.w && s.x + s.w > c.x && s.y < c.y + c.h && s.y + s.h > c.y) bad.push([style, place, cartouche, 'over the title'].join(' '));
    }
  }
  return { bad: bad.slice(0, 5), count: bad.length, n };
});
t('clear of the title and the border in every place, style and size', clashes.count === 0, JSON.stringify(clashes));

const sane = await p.evaluate(() => {
  const R = window.__cg.R, doc = window.__cg.app.doc;
  const l = doc.layers.find((x) => x.kind === 'frame');
  const withScale = (scale) => R.scaleBarBox(l, Object.assign({}, doc, { scale }));
  return [R.frameValue({ scaleBar: 'toString' }, 'scaleBar'), R.frameValue({ scaleSize: 'x' }, 'scaleSize'),
          R.frameValue({ scaleSize: 99 }, 'scaleSize'), R.frameValue({ dayTravel: -5 }, 'dayTravel'),
          withScale(null), withScale({ unit: 'mi', perCell: null, cellPx: 96 }), withScale({ unit: 'mi', perCell: -1, cellPx: 96 }),
          withScale({ unit: 'constructor', perCell: 10, cellPx: 96 }).unitText];
});
t('a hand-edited file is held to sense', JSON.stringify(sane) === JSON.stringify(['none', 1, 2, 0, null, null, null, 'Constructor']), JSON.stringify(sane));

/* ---- exports ---------------------------------------------------------------------------------- */

t('it is in the export', (await flatHash()) !== bare);
t('and left off an export without the paper', (await flatHash({ paper: false })) === exported0);

const legacy = await p.evaluate(() => {
  const R = window.__cg.R;
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'frame');
  const shot = () => { R.rebuildLayer(l); const c = R.canvasFor(l); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let h = 0; for (let i = 0; i < d.length; i++) h = (h * 31 + d[i]) >>> 0; return h; };
  const was = Object.assign({}, l);
  Object.assign(l, { style: 'atlas', scaleBar: 'none' }); const now = shot();
  delete l.scaleBar; delete l.scaleSize; delete l.dayTravel; const then = shot();
  Object.assign(l, was); R.invalidate(l);
  return now === then;
});
t('a frame from before scale bars draws as it did', legacy);

/* ---- a battle map and its grid ------------------------------------------------------------------- */

await newMap(p, { name: 'Scale Squares', kind: 'battle', size: '40x30' });
await p.evaluate(async () => { (await import('/js/ui.js')).addFrame(); });
await p.waitForTimeout(400);
t('a new frame has no scale bar', (await bar()) === null && (await frame()).scaleBar === 'none');
const n1 = await past();
await p.evaluate(async () => { (await import('/js/ui.js')).addScaleBar(); });
await p.waitForTimeout(300);
t('asked for on a map with a frame, it goes on that frame, in one step',
  (await frame()).style === 'atlas' && (await frame()).scaleBar === 'bottom-left' && (await past()) === n1 + 1);
await panel('refs', 'grid');
await panel('scaleBar', 'bottom-right');
const sq = await bar();
const per = await p.evaluate(() => window.__cg.app.doc.scale.perCell);
const cells = sq.units / per / sq.divs;
t('on a battle map each division is whole squares', Number.isInteger(cells) && sq.unitText === 'Feet', JSON.stringify([sq.units, sq.divs]));
const r = await p.evaluate(() => { const d = window.__cg.app.doc; return window.__cg.R.frameRefs(d.layers.find((x) => x.kind === 'frame'), d); });
t('and it stands inside the grid references', sq.x + sq.w <= r.w - r.inner - r.strip && sq.y + sq.h <= r.h - r.inner - r.strip);
if (process.env.CG_SHOT) await p.screenshot({ path: process.env.CG_SHOT.replace(/\.png$/, '-battle.png') });
await panel('refs', 'none');
await select('grid');
await p.waitForTimeout(250);
const h0 = await hash();
await labelled('Cell size', 110);
t('changing the grid takes the bar with it', (await hash()) !== h0 && (await hash()) === (await hash(true)));
const sq2 = await truth();
t('and it still measures true', sq2.label === sq2.units + ' ft', JSON.stringify(sq2));

const saved = await flatHash();
await p.evaluate(async () => { const a = await import('/js/app.js'); await a.saveProject({ silent: true }); });
const slug = await p.evaluate(() => window.__cg.app.slug);
await p.reload({ waitUntil: 'networkidle' });
await ready(p);
await p.waitForFunction((s) => window.__cg.app.slug === s, slug, { timeout: 10000 }).catch(() => {});
await p.waitForTimeout(800);
t('a map with a scale bar reloads pixel-identical', !!slug && saved === (await flatHash()));

/* ---- hexes ---------------------------------------------------------------------------------------------- */

await newMap(p, { name: 'Scale Hexes', kind: 'hex' });
await p.evaluate(async () => { (await import('/js/ui.js')).addScaleBar(); });
await p.waitForTimeout(300);
const hx = await p.evaluate(async () => {
  const D = await import('/js/doc.js'), R = window.__cg.R, doc = window.__cg.app.doc;
  const l = doc.layers.find((x) => x.kind === 'frame');
  const out = [];
  for (const scaleSize of [0.5, 0.8, 1, 1.4, 2]) {
    const s = R.scaleBarBox(Object.assign({}, l, { scaleSize }), doc);
    out.push(s && [s.units, s.divs, Math.abs(s.px - s.units * D.gridStepPx(doc)) < 1e-6]);
  }
  return out;
});
t('on a hex map it counts whole hexes, centre to centre', hx.every((x) => !x || (Number.isInteger(x[0]) && Number.isInteger(x[0] / x[1]) && x[2])) && hx[2], JSON.stringify(hx));

/* ---- the art ------------------------------------------------------------------------------ */

await newMap(p, { name: 'Mine Art Check', kind: 'battle', size: '20x15' });
const lib = await p.evaluate(async ([tex, st]) => {
  const A = await import('/js/assets.js');
  const get = (id) => A.library.byId.get(id);
  return {
    textures: tex.map(([n]) => get('starter/' + n)).map((a) => a && [a.kind, a.group, a.tileable]),
    stamps: st.map((n) => [0, 2, 3].map((v) => get('starter/' + n + (v ? '-' + v : '')))
      .map((a) => a && [a.kind, a.group])),
  };
}, [TEXTURES, STAMPS]);
t('three new textures are in the library',
  lib.textures.every((a, i) => a && a[0] === 'terrain' && a[1] === TEXTURES[i][1] && a[2] === true),
  JSON.stringify(lib.textures));
t('eight mine symbols, three variants of each',
  lib.stamps.every((v) => v.every((a) => a && a[0] === 'stamp' && a[1] === 'mine')),
  lib.stamps.map((v) => v.filter(Boolean).length).join(','));

const seams = await p.evaluate(async (tex) => {
  const A = await import('/js/assets.js');
  const res = {};
  for (const [n] of tex) {
    const img = await A.image('starter/' + n);
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    const W = c.width, H = c.height;
    const at = (i, j) => (j * W + i) * 4;
    const diff = (a, b2) => Math.abs(d[a] - d[b2]) + Math.abs(d[a + 1] - d[b2 + 1]) + Math.abs(d[a + 2] - d[b2 + 2]);
    const col = (i, k) => { let s = 0; for (let j = 0; j < H; j++) s += diff(at(i, j), at(k, j)); return s; };
    const row = (j, k) => { let s = 0; for (let i = 0; i < W; i++) s += diff(at(i, j), at(i, k)); return s; };
    let worstX = 0, worstY = 0;
    for (let i = 0; i < W - 1; i++) worstX = Math.max(worstX, col(i, i + 1));
    for (let j = 0; j < H - 1; j++) worstY = Math.max(worstY, row(j, j + 1));
    res[n] = { x: +(col(W - 1, 0) / Math.max(1, worstX)).toFixed(2),
               y: +(row(H - 1, 0) / Math.max(1, worstY)).toFixed(2), opaque: d[3] === 255 };
  }
  return res;
}, TEXTURES);
t('each texture meets its own opposite edge',
  Object.values(seams).every((s) => s.x <= 1 && s.y <= 1 && s.opaque), JSON.stringify(seams));

const M = (mx, my) => p.evaluate(([x, y]) => {
  const s = window.__cg.mapToScreen(x, y);
  const r = document.getElementById('canvas').getBoundingClientRect();
  return { x: r.left + s.x, y: r.top + s.y };
}, [mx, my]);
await p.evaluate(async () => {
  const A = await import('/js/app.js');
  A.setActiveLayer(A.app.doc.layers.find((l) => l.kind === 'objects').id);
});
await p.click('.tool[data-tool="stamp"]');
await p.waitForTimeout(200);
const spots = [[175, 250], [385, 250], [665, 250], [1015, 250], [245, 700], [525, 700], [805, 700], [1085, 700]];
for (let i = 0; i < LABELS.length; i++) {
  await p.fill('#asset-picker input[type=text]', LABELS[i].toLowerCase());
  await p.waitForTimeout(120);
  await p.click(`#asset-picker .asset[title="${LABELS[i]}"] >> nth=0`);
  await p.waitForTimeout(120);
  const s = await M(...spots[i]);
  await p.mouse.click(s.x, s.y);
  await p.waitForTimeout(160);
}
await p.fill('#asset-picker input[type=text]', '');
await p.waitForTimeout(600);
const placed = await p.evaluate(() => {
  const objs = window.__cg.app.doc.layers.find((l) => l.kind === 'objects');
  const ids = objs.ops.flatMap((o) => o.assets || (o.asset ? [o.asset] : []));
  return [...new Set(ids.map((id) => id.replace(/-\d+$/, '')))];
});
t('all eight can be placed with the Stamp tool',
  STAMPS.every((n) => placed.includes('starter/' + n)), placed.join(' '));
if (process.env.CG_SHOT) await p.screenshot({ path: process.env.CG_SHOT });

t('no request leaves 127.0.0.1', external.length === 0, external.slice(0, 3).join(' '));
t('no console errors', errs.length === 0, errs.slice(0, 3).join(' | '));

report();
await b.close();
process.exit(fails ? 1 : 0);

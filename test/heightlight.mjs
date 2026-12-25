/* Heights that stop the light: raised squares on a heights layer casting
 * shadows on a battle map's lighting, worked out from where each light
 * stands; and the art that came the same day (art version 27).
 *
 * The checks build a light and a few squares of raised or sunken ground,
 * then read the flattened map a pixel at a time behind the ground, beside
 * it, on top of it and inside a pit -- with the setting off, on, at a lower
 * height, and for a light standing on a ledge. Then every route that has to
 * relight: the Height tool and its undo, hiding the layer, moving the grid,
 * the players' copy without a GM-only layer, and a reopened map.
 *
 * Start the server first:  python3 app.py --no-browser --port 7871
 * Then:                    node test/heightlight.mjs [http://127.0.0.1:7871]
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
await newMap(p, { name: 'Height Light Check', kind: 'battle', size: '30x20' });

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
  await p.waitForTimeout(200);
};
const past = () => p.evaluate(() => window.__cg.history.past.map((e) => e.label));
const undo = async () => { await p.keyboard.press('Control+z'); await p.waitForTimeout(250); };
const redo = async () => { await p.keyboard.press('Control+Shift+z'); await p.waitForTimeout(250); };

const G = await p.evaluate(() => {
  const g = window.__cg.app.doc.layers.find((l) => l.kind === 'grid');
  return { size: g.size, ox: g.offsetX || 0, oy: g.offsetY || 0, type: g.type };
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

/** One light in the middle of square `at`, the walls emptied, and the
 *  heights layer (made if need be) holding `squares`: [[col, row, height]]. */
const scene = (at, squares, extra = {}) => p.evaluate(async ([at, squares, extra]) => {
  const doc = window.__cg.app.doc, R = window.__cg.R;
  const g = doc.layers.find((l) => l.kind === 'grid');
  const lights = doc.layers.find((l) => l.kind === 'lights');
  const walls = doc.layers.find((l) => l.kind === 'walls');
  let hl = doc.layers.find((l) => l.kind === 'elevation');
  if (!hl) {
    hl = (await import('/js/doc.js')).makeLayer('elevation');
    doc.layers.splice(doc.layers.findIndex((l) => l.kind === 'objects'), 0, hl);
  }
  lights.ops = [{ id: 'probe-light', t: 'light', x: (g.offsetX || 0) + (at[0] + 0.5) * g.size,
                  y: (g.offsetY || 0) + (at[1] + 0.5) * g.size,
                  bright: 300, dim: 650, color: '#ffffff', intensity: 1, cone: 360, angle: 0 }];
  lights.ambient = 0.85; lights.shadows = true; lights.visible = true;
  walls.ops = [];
  hl.ops = squares.map(([col, row, height]) => ({ col, row, height }));
  hl.visible = true; delete hl.gm;
  Object.assign(hl, extra);
  R.rebuildLayer(walls); R.invalidate(hl);
  R.rebuildLayer(lights); R.compositeAll(); R.requestDraw();
}, [at, squares, extra]);

/** A block of squares, cols c0..c1 and rows r0..r1, all at `h`. */
const block = (c0, c1, r0, r1, h) => {
  const list = [];
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) list.push([c, r, h]);
  return list;
};

const LIGHT = [5, 8];
const PILLAR = block(8, 8, 6, 10, 10);   // a column of squares between the light and the probe
const BEHIND = sq(11, 8);                // straight past the pillar from the light
const BESIDE = sq(5, 2);                 // as far from the light, nothing between

/* ---- off by default ------------------------------------------------------------------------ */

await scene(LIGHT, []);
const openBehind = await bright(...BEHIND);
const openBeside = await bright(...BESIDE);
t('the light reaches the probe with no heights at all', openBehind > 60, openBehind.toFixed(0));

await scene(LIGHT, PILLAR);
const fresh = await p.evaluate(() => window.__cg.app.doc.layers.find((l) => l.kind === 'elevation').blocks);
t('a heights layer does not stop the light until asked', fresh !== true, String(fresh));
t('so raised ground with the setting off casts nothing', Math.abs((await bright(...BEHIND)) - openBehind) < 3,
  (await bright(...BEHIND)).toFixed(0) + ' vs ' + openBehind.toFixed(0));

/* ---- the Layers panel ---------------------------------------------------------------------- */

await p.evaluate(async () => {
  const doc = window.__cg.app.doc;
  (await import('/js/app.js')).setActiveLayer(doc.layers.find((l) => l.kind === 'elevation').id);
});
await p.click('.tab[data-tab="layers"]').catch(() => {});
await p.waitForTimeout(250);
const checks = () => p.evaluate(() => [...document.querySelectorAll('#layer-props label.check')].map((x) => x.textContent));
const fieldLabels = () => p.evaluate(() => [...document.querySelectorAll('#layer-props .field')].map((x) => x.textContent.trim()));
t('the Layers panel offers the setting', (await checks()).includes('Raised squares stop the light'), (await checks()).join(' | '));
t('with no height box until it is on', !(await fieldLabels()).some((x) => x.startsWith('Stops a light')));
const before = (await past()).length;
await p.evaluate(() => {
  const box = [...document.querySelectorAll('#layer-props label.check')].find((x) => x.textContent === 'Raised squares stop the light').querySelector('input');
  box.click();
});
await p.waitForTimeout(300);
const shut = await bright(...BEHIND);
t('turned on, a ten-foot pillar shadows what is behind it', shut < openBehind - 25,
  `${openBehind.toFixed(0)} open, ${shut.toFixed(0)} behind`);
t('and nothing beside it', Math.abs((await bright(...BESIDE)) - openBeside) < 3,
  `${openBeside.toFixed(0)} then ${(await bright(...BESIDE)).toFixed(0)}`);
const top = await bright(...sq(8, 8));
t('nor can a light at its foot see onto its top', top < openBehind - 25, top.toFixed(0));
t('the near ground up to its face stays lit', (await bright(G.ox + 8 * G.size - 6, sq(8, 8)[1])) > openBehind,
  (await bright(G.ox + 8 * G.size - 6, sq(8, 8)[1])).toFixed(0));
t('the setting is not an undo step, like the rest of the panel', (await past()).length === before,
  (await past()).slice(before).join());
const box = (await fieldLabels()).find((x) => x.startsWith('Stops a light'));
t('the height box appears, in the map\'s units', /\(ft\)/.test(box || ''), box);

/* ---- how high is high enough --------------------------------------------------------------- */

await scene(LIGHT, block(8, 8, 6, 10, 5), { blocks: true });
const low = await bright(...BEHIND);
t('a five-foot step does not stop it at the ten-foot default', Math.abs(low - openBehind) < 3,
  `${low.toFixed(0)} vs ${openBehind.toFixed(0)}`);
await p.evaluate(async () => {
  const doc = window.__cg.app.doc;
  (await import('/js/app.js')).setActiveLayer(doc.layers.find((l) => l.kind === 'elevation').id);
});
await p.waitForTimeout(150);
const setHeight = (v) => p.evaluate((val) => {
  const f = [...document.querySelectorAll('#layer-props .field')].find((x) => x.textContent.trim().startsWith('Stops a light'));
  const i = f.querySelector('input');
  i.value = val; i.dispatchEvent(new Event('change', { bubbles: true }));
}, String(v));
await setHeight(5);
await p.waitForTimeout(250);
t('set to five, it does', (await bright(...BEHIND)) < openBehind - 25, (await bright(...BEHIND)).toFixed(0));
await setHeight(0);
await p.waitForTimeout(150);
t('a height of nothing is refused and the old one kept',
  (await p.evaluate(() => window.__cg.app.doc.layers.find((l) => l.kind === 'elevation').blockAt)) === 5);

/* ---- where the light stands ---------------------------------------------------------------- */

// A light on a plateau shines down off its edge.
const PLATEAU = block(2, 8, 3, 13, 10);
await scene(LIGHT, PLATEAU, { blocks: true, blockAt: 10 });
const down = await bright(...BEHIND);
t('a light on a ledge shines down off it', Math.abs(down - openBehind) < 3, `${down.toFixed(0)} vs ${openBehind.toFixed(0)}`);
// The same plateau with the light at its foot.
await scene([11, 8], PLATEAU, { blocks: true, blockAt: 10 });
const across = await bright(...sq(4, 8));
await scene([11, 8], [], {});
const acrossOpen = await bright(...sq(4, 8));
t('one at its foot is kept off it', across < acrossOpen - 25, `${acrossOpen.toFixed(0)} open, ${across.toFixed(0)} with the ledge`);

// A light down a pit is shut in by its rim: the ground stands 10 ft above it.
await scene(LIGHT, block(4, 6, 7, 9, -10), { blocks: true, blockAt: 10 });
const rim = await bright(...BEHIND);
t('a light down a pit is shut in by its rim', rim < openBehind - 25, `${rim.toFixed(0)} vs ${openBehind.toFixed(0)}`);
// Read against the same pit with the setting off: a sunken square is washed
// darker by the layer itself, which is not the light's doing.
const floorShut = await bright(...sq(4, 7));
await scene(LIGHT, block(4, 6, 7, 9, -10), { blocks: false });
const floorOpen = await bright(...sq(4, 7));
t('and lights its own floor as brightly as ever', Math.abs(floorShut - floorOpen) < 3,
  `${floorShut.toFixed(0)} vs ${floorOpen.toFixed(0)}`);
// A light on the ground beside the same pit is not troubled by it.
await scene([2, 8], block(4, 6, 7, 9, -10), { blocks: true, blockAt: 10 });
const overPit = await bright(...sq(9, 8));
await scene([2, 8], [], {});
t('one beside the pit shines across it', Math.abs(overPit - (await bright(...sq(9, 8)))) < 3, overPit.toFixed(0));

/* ---- the edges ----------------------------------------------------------------------------- */

const edges = await p.evaluate(() => {
  const doc = window.__cg.app.doc, R = window.__cg.R;
  const hl = doc.layers.find((l) => l.kind === 'elevation');
  const g = doc.layers.find((l) => l.kind === 'grid');
  hl.blocks = true; hl.blockAt = 10;
  hl.ops = [];
  for (let r = 2; r <= 3; r++) for (let c = 10; c <= 12; c++) hl.ops.push({ col: c, row: r, height: 15 });
  hl.ops.push({ col: 20, row: 2, height: 5 });
  const at = { x: (g.offsetX || 0) + 0.5 * g.size, y: (g.offsetY || 0) + 0.5 * g.size };
  const segs = R.heightSegments(R.heightField(doc), at);
  return { n: segs.length, len: segs.reduce((s, x) => s + Math.hypot(x.b.x - x.a.x, x.b.y - x.a.y), 0) / g.size };
});
t('a three-by-two block is outlined in four joined edges, the short step in none',
  edges.n === 4 && Math.abs(edges.len - 10) < 1e-6, `${edges.n} edges, ${edges.len} squares long`);

/* ---- every route that must relight --------------------------------------------------------- */

await scene(LIGHT, [], { blocks: true, blockAt: 10 });
await tool('elevation');
await p.evaluate(() => {
  const f = [...document.querySelectorAll('#tool-options .field')].find((x) => x.textContent.includes('Height in'));
  const i = f.querySelector('input'); i.value = '10'; i.dispatchEvent(new Event('change', { bubbles: true }));
});
await drag(sq(8, 6), sq(8, 10));
const drawn = await bright(...BEHIND);
t('a pillar raised with the Height tool casts at once', drawn < openBehind - 25, drawn.toFixed(0));
t('as the tool\'s own undo step', (await past()).slice(-1)[0] === 'Set height', (await past()).slice(-1)[0]);
await undo();
t('undo takes the shadow away', Math.abs((await bright(...BEHIND)) - openBehind) < 3, (await bright(...BEHIND)).toFixed(0));
await redo();
t('redo puts it back', (await bright(...BEHIND)) < openBehind - 25, (await bright(...BEHIND)).toFixed(0));

const eye = async () => {
  await p.evaluate(() => {
    const id = window.__cg.app.doc.layers.find((l) => l.kind === 'elevation').id;
    document.querySelector(`#layer-list li.layer[data-id="${id}"] .eye`).click();
  });
  await p.waitForTimeout(250);
};
await p.click('.tab[data-tab="layers"]').catch(() => {});
await p.waitForTimeout(200);
await eye();
t('hiding the heights layer takes its shadows with it', Math.abs((await bright(...BEHIND)) - openBehind) < 3,
  (await bright(...BEHIND)).toFixed(0));
await eye();
t('showing it brings them back', (await bright(...BEHIND)) < openBehind - 25, (await bright(...BEHIND)).toFixed(0));

// Moving the grid moves every square, and the shadows with them: a probe
// just behind the pillar's right-hand face comes into the light when the
// pillar moves three squares to the right of where it was.
const NEAR = [G.ox + 9.5 * G.size, G.oy + 8.5 * G.size];
const nearShut = await bright(...NEAR);
await p.evaluate(() => {
  const doc = window.__cg.app.doc, R = window.__cg.R;
  const g = doc.layers.find((l) => l.kind === 'grid');
  g.offsetX = (g.offsetX || 0) + 3 * g.size;
  R.invalidate(g);
});
await p.waitForTimeout(200);
const nearMoved = await bright(...NEAR);
await p.evaluate(() => {
  const doc = window.__cg.app.doc, R = window.__cg.R;
  const g = doc.layers.find((l) => l.kind === 'grid');
  g.offsetX = (g.offsetX || 0) - 3 * g.size;
  R.invalidate(g);
});
await p.waitForTimeout(200);
t('moving the grid moves the shadows with the squares', nearShut < openBehind - 25 && nearMoved > nearShut + 25,
  `${nearShut.toFixed(0)} before, ${nearMoved.toFixed(0)} with the grid moved`);
t('and moving it back puts them where they were', Math.abs((await bright(...NEAR)) - nearShut) < 3,
  (await bright(...NEAR)).toFixed(0));

/* ---- the players' copy --------------------------------------------------------------------- */

await p.evaluate(() => {
  const doc = window.__cg.app.doc, R = window.__cg.R;
  doc.layers.find((l) => l.kind === 'elevation').gm = true;
  R.compositeAll();
});
const gmView = await bright(...BEHIND);
const playersView = await bright(...BEHIND, true);
t('a GM-only heights layer still casts on the GM\'s map', gmView < openBehind - 25, gmView.toFixed(0));
t('but not in the players\' copy, where its shadow would give it away', Math.abs(playersView - openBehind) < 3,
  `${playersView.toFixed(0)} vs ${openBehind.toFixed(0)}`);
await p.evaluate(() => {
  const doc = window.__cg.app.doc;
  delete doc.layers.find((l) => l.kind === 'elevation').gm;
  window.__cg.R.compositeAll();
});
t('shared with the players, it casts in their copy too', (await bright(...BEHIND, true)) < openBehind - 25,
  (await bright(...BEHIND, true)).toFixed(0));

/* ---- one layer's setting, another layer's pit ---------------------------------------------- */

// A pit on a second layer that does not stop the light: a lamp down it is
// not walled in by the ground, though the dais layer above does stop light.
const lampInPit = (pitLayerExtra) => p.evaluate(async (extra) => {
  const doc = window.__cg.app.doc, R = window.__cg.R;
  const D = await import('/js/doc.js');
  doc.layers.filter((l) => l.kind === 'elevation' && l.name === 'Pit').forEach((l) => doc.layers.splice(doc.layers.indexOf(l), 1));
  const pit = D.makeLayer('elevation', { name: 'Pit' });
  doc.layers.splice(doc.layers.findIndex((l) => l.kind === 'objects'), 0, pit);
  for (let r = 7; r <= 9; r++) for (let c = 4; c <= 6; c++) pit.ops.push({ col: c, row: r, height: -30 });
  Object.assign(pit, extra);
  R.invalidate(pit);
}, pitLayerExtra);
const dropPit = () => p.evaluate(() => {
  const doc = window.__cg.app.doc;
  doc.layers.filter((l) => l.name === 'Pit').forEach((l) => doc.layers.splice(doc.layers.indexOf(l), 1));
  window.__cg.R.relightAll(); window.__cg.R.compositeAll();
});
await scene(LIGHT, block(20, 20, 2, 3, 5), { blocks: true, blockAt: 10 });
await lampInPit({});
const outOfPit = await bright(...BEHIND);
t('a lamp down a pit on a layer that does not stop the light is not walled in by another layer\'s setting',
  Math.abs(outOfPit - openBehind) < 3, `${outOfPit.toFixed(0)} vs ${openBehind.toFixed(0)}`);
// The same pit kept from the players: a five-foot dais stands thirty-five
// above the lamp down it, so on the GM's map it shadows what is behind it;
// in the players' copy the pit is not there and the dais is too low to.
await scene([18, 2], block(20, 20, 1, 4, 5), { blocks: true, blockAt: 10 });
const PAST = sq(23, 2);
const pastOpen = await bright(...PAST);
await p.evaluate(async () => {
  const doc = window.__cg.app.doc, R = window.__cg.R;
  const D = await import('/js/doc.js');
  const pit = D.makeLayer('elevation', { name: 'Pit', gm: true });
  doc.layers.splice(doc.layers.findIndex((l) => l.kind === 'objects'), 0, pit);
  pit.ops.push({ col: 18, row: 2, height: -30 });
  R.invalidate(pit);
});
const gmPast = await bright(...PAST), plPast = await bright(...PAST, true);
t('a GM-only pit still sets the height of a lamp in it on the GM\'s map', gmPast < pastOpen - 25, `${gmPast.toFixed(0)} vs ${pastOpen.toFixed(0)}`);
t('and the players\' copy is lit as if it were not there', Math.abs(plPast - pastOpen) < 3, `${plPast.toFixed(0)} vs ${pastOpen.toFixed(0)}`);
await dropPit();

/* ---- the grid ------------------------------------------------------------------------------ */

// The editor offers no way to delete the grid, but an extension can, and
// layer deletion asks castsShadow before it goes: while heights stop the
// light the grid has to answer yes, or their shadows outlive it.
await scene(LIGHT, PILLAR, { blocks: true, blockAt: 10 });
const gridCasts = await p.evaluate(() => {
  const doc = window.__cg.app.doc, R = window.__cg.R;
  const g = doc.layers.find((l) => l.kind === 'grid'), hl = doc.layers.find((l) => l.kind === 'elevation');
  const on = R.castsShadow(g);
  hl.blocks = false;
  const off = R.castsShadow(g);
  hl.blocks = true;
  return [on, off];
});
t('the grid counts as casting while heights stop the light, and not otherwise', gridCasts[0] === true && gridCasts[1] === false, gridCasts.join());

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
const back = await p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'elevation');
  return l && { blocks: l.blocks, blockAt: l.blockAt };
});
t('the setting and its height are kept in the file', back && back.blocks === true && back.blockAt === 10, JSON.stringify(back));
t('and the map reopens pixel-identical', kept === (await fingerprint()));

await p.screenshot({ path: '/tmp/cg_heightlight.png' });

/* ---- the art ------------------------------------------------------------------------------- */

const TEXTURES = { 'bilge-water': 'water', 'copper-roof': 'roof', floorcloth: 'floor' };
const STAMPS = ['hammock', 'chart-table', 'sea-chest', 'box-bunk', 'stern-locker', 'binnacle', 'mess-table', 'chain-pump'];
const LABELS = ['Hammock', 'Chart Table', 'Sea Chest', 'Box Bunk', 'Stern Windows and Locker', 'Binnacle', 'Mess Table', 'Chain Pump'];
const version = await p.evaluate(async () => {
  const j = await (await fetch('/api/packs')).json();
  return j.packs.find((k) => k.id === 'starter').artVersion;
});
t('the starter pack is art version 27 or later', version >= 27, version);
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
      return { id, ok: a.group === 'cabin', label: a.label, ink: ink / (d.width * d.height),
        variants: ['', '-2', '-3'].filter((v) => A.library.byId.has('starter/' + id + v)).length };
    }),
  };
}, [TEXTURES, STAMPS]);
t('the three textures are in the library, in their groups', art.textures.every((x) => x.ok), art.textures.map((x) => x.id + ':' + x.ok).join());
t('and no edge of one shows more than the lines within it', art.textures.every((x) => x.seamX <= x.inX * 1.05 && x.seamY <= x.inY * 1.05),
  art.textures.map((x) => x.ok && [x.seamX, x.inX, x.seamY, x.inY].map((v) => v.toFixed(0)).join('/')).join(' '));
t('the eight symbols for a ship\'s cabin are in the library, in three variants each', art.stamps.every((x) => x.ok && x.variants === 3),
  art.stamps.map((x) => x.id + ':' + x.variants).join());
t('under the names they were given', art.stamps.map((x) => x.label).join() === LABELS.join(), art.stamps.map((x) => x.label).join());
// The hammock is a sling of canvas narrow at the ends on a long box, so its
// share of solid pixels is the smallest; everything else is a solid thing.
t('and every one has ink on it', art.stamps.every((x) => x.ink > 0.1), art.stamps.map((x) => (x.ink || 0).toFixed(2)).join(' '));

t('no request leaves the machine', external.length === 0, external.slice(0, 3).join(' | '));
t('no console errors', errs.length === 0, errs.slice(0, 3).join(' | '));
report();
await b.close();
process.exit(fails ? 1 : 0);

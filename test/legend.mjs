/* The legend on the map, and the shipyard's art that came the same day (art
 * version 19).
 *
 * A legend is made from what is on the map and nothing about its contents is
 * stored, so most of this is about the two ways that could go wrong: a route
 * that changes the map without the legend following, which is checked by
 * comparing the frame on screen with one drawn afresh after every one of
 * them; and a legend that tells the players what their copy of the map
 * leaves out. Then where it stands, what can be said about it in the panel,
 * undo, export and reload, and the three textures and eight symbols.
 *
 * Start the server first:  python3 app.py --no-browser --port 7871
 * Then:                    node test/legend.mjs [http://127.0.0.1:7871]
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

const TEXTURES = [['deck-planks', 'floor'], ['wood-shavings', 'floor'], ['sailcloth', 'floor']];
const STAMPS = ['ship-ribs', 'ship-mast', 'ships-wheel', 'deck-cannon', 'cargo-hatch', 'saw-pit', 'pitch-pot', 'timber-stack'];
const LABELS = ['Hull in Frame', 'Mast and Yard', 'Ship\'s Wheel', 'Deck Gun', 'Cargo Hatch', 'Saw Pit', 'Pitch Pot', 'Timber Stack'];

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
await newMap(p, { name: 'Legend Check', kind: 'region' });

/* ---- helpers ---------------------------------------------------------------- */

const past = () => p.evaluate(() => window.__cg.history.past.length);
const step = async (way) => { await p.evaluate(async (w) => { (await import('/js/history.js'))[w](); }, way); await p.waitForTimeout(250); };
const frame = () => p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'frame');
  return l ? JSON.parse(JSON.stringify(Object.assign({}, l, { ops: undefined }))) : null;
});
const listed = (opts) => p.evaluate((opts) => {
  const doc = window.__cg.app.doc, l = doc.layers.find((x) => x.kind === 'frame');
  return window.__cg.R.legendItems(l, doc, opts || {}).filter((i) => i.shown).map((i) => i.text);
}, opts);
const box = () => p.evaluate(() => {
  const doc = window.__cg.app.doc, l = doc.layers.find((x) => x.kind === 'frame');
  const g = window.__cg.R.legendBox(l, doc);
  return g && Object.assign({}, g, { items: g.items.map((i) => i.text) });
});
// Whether the frame on screen, and the flat map it is in, are what a rebuild
// from the document draws: the whole of "kept up as the map changes".
const current = () => p.evaluate(() => {
  const R = window.__cg.R, l = window.__cg.app.doc.layers.find((x) => x.kind === 'frame');
  const hash = (c) => {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let h = 0; for (let i = 0; i < d.length; i++) h = (h * 31 + d[i]) >>> 0;
    return h;
  };
  const was = [hash(R.canvasFor(l)), hash(R.view.flat)];
  R.rebuildLayer(l); R.compositeAll();
  return was[0] === hash(R.canvasFor(l)) && was[1] === hash(R.view.flat);
});
const flatHash = (opts) => p.evaluate((opts) => {
  const c = window.__cg.R.flatten(Object.assign({ scale: 0.5 }, opts));
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let h = 0; for (let i = 0; i < d.length; i++) h = (h * 31 + d[i]) >>> 0;
  return h;
}, opts || {});
const panel = async (key, value) => {
  await p.evaluate(([key, v]) => {
    const n = document.querySelector('[data-frame="' + key + '"]');
    const i = n.querySelector('input, select');
    if (i.type === 'checkbox') i.checked = v; else i.value = String(v);
    i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change'));
  }, [key, value]);
  await p.waitForTimeout(250);
};
const direct = (fields) => p.evaluate((f) => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'frame');
  Object.assign(l, f); window.__cg.R.invalidate(l);
}, fields);
const select = async (kind) => {
  await p.evaluate(async (kind) => {
    const A = await import('/js/app.js');
    A.setActiveLayer(A.app.doc.layers.find((l) => l.kind === kind).id);
  }, kind);
  await p.waitForTimeout(150);
};
const at = (x, y) => p.evaluate(([x, y]) => {
  const s = window.__cg.mapToScreen(x, y), r = document.getElementById('canvas').getBoundingClientRect();
  return { x: r.left + s.x, y: r.top + s.y };
}, [x, y]);
const click = async (x, y) => { const s = await at(x, y); await p.mouse.click(s.x, s.y); await p.waitForTimeout(350); };
const tool = async (id) => { await p.click('[data-tool="' + id + '"]'); await p.waitForTimeout(150); };
const pick = async (title) => {
  await p.evaluate(() => { const all = document.querySelector('.group-tabs button'); if (all) all.click(); });
  await p.click('#asset-picker .asset[title="' + title + '"]');
  await p.waitForTimeout(250);
};
const command = async (text) => {
  await p.keyboard.press('Control+k'); await p.waitForTimeout(150);
  await p.keyboard.type(text); await p.waitForTimeout(150);
  await p.keyboard.press('Enter'); await p.waitForTimeout(400);
};

/* ---- putting one on ---------------------------------------------------------- */

const before = await flatHash();
let n0 = await past();
await command('legend');
let f = await frame();
t('the palette puts a legend on a map with no frame', f && f.legend === 'bottom-right' && f.style === 'none', f && f.legend);
t('as one undo step', await past() === n0 + 1);
t('and an empty map gets no empty box', await box() === null && await flatHash() === before);
await p.evaluate(() => document.activeElement && document.activeElement.blur());

/* ---- following the map, by every route ---------------------------------------- */

await tool('stamp');
await pick('Village');
await click(400, 400);
t('a stamp put down with the mouse is listed', (await listed()).join() === 'Village', await listed());
t('and drawn at once', await box() !== null && await current());
await pick('Mountain');
await click(700, 400); await click(820, 420); await click(940, 400);
t('several variants of one symbol are one line, in the picker\'s order', (await listed()).join() === 'Mountain,Village', await listed());
t('still what a rebuild draws', await current());
await step('undo'); await step('undo'); await step('undo');
t('undoing the last of a symbol takes its line away', (await listed()).join() === 'Village' && await current(), await listed());
await step('redo');
t('and redo brings it back', (await listed()).join() === 'Mountain,Village' && await current());

await tool('path');
await click(300, 700); await click(600, 760); await click(900, 700);
await p.keyboard.press('Enter'); await p.waitForTimeout(300);
t('a path drawn is listed after the symbols', (await listed()).join() === 'Mountain,Village,River' && await current(), await listed());
await p.evaluate(() => {
  const R = window.__cg.R, l = window.__cg.app.doc.layers.find((x) => x.kind === 'paths');
  const line = (id, style, color, y) => ({ id, style, color, width: 6, points: [{ x: 200, y }, { x: 900, y }] });
  l.ops.push(line('b1', 'border', '#8a3b3b', 900), line('b2', 'border', '#2f4f86', 950), line('b3', 'border', '#2f4f86', 990));
  R.invalidate(l);
});
t('two colours of border are two lines, two of one colour are one', (await listed()).filter((x) => x === 'Border').length === 2 && await current());

const eye = async (kind) => {
  await p.evaluate((kind) => {
    const name = window.__cg.app.doc.layers.find((l) => l.kind === kind).name;
    const row = [...document.querySelectorAll('.layer')].find((r) => r.querySelector('.lname').textContent === name);
    row.querySelector('.eye').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  }, kind);
  await p.waitForTimeout(250);
};
await eye('objects');
t('hiding a layer from the panel takes its lines off', !(await listed()).includes('Village') && await current(), await listed());
await eye('objects');
t('and showing it puts them back', (await listed()).includes('Village') && await current());

await p.evaluate(async () => {
  const T = await import('/js/tools.js');
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'objects');
  T.selectObjects(l.ops.filter((o) => /village/.test(o.asset)).map((item) => ({ layer: l, item })));
  T.deleteSelection();
});
await p.waitForTimeout(250);
t('deleting the held stamp takes its line away', !(await listed()).includes('Village') && await current(), await listed());
await step('undo');
t('and undoing that brings it back', (await listed()).includes('Village') && await current());
// An extension may invalidate just the box it drew in, with the legend well
// outside it.
const boxed = (ops) => p.evaluate(async (ops) => {
  const as = await import('/js/assets.js'); await as.warm(['starter/cactus']);
  const R = window.__cg.R, l = window.__cg.app.doc.layers.find((x) => x.kind === 'objects');
  l.ops = l.ops.filter((o) => o.id !== 'cactus').concat(ops);
  R.invalidate(l, { x: 200, y: 150, x1: 400, y1: 350 });
}, ops);
await boxed([{ id: 'cactus', asset: 'starter/cactus', x: 300, y: 300, scale: 1 }]);
t('a change that only composites its own box still brings the legend along', (await listed()).includes('Cactus') && await current(), await listed());
await boxed([]);
t('and so does taking it away', !(await listed()).includes('Cactus') && await current());
t('a composite with nothing changed redraws nothing', await p.evaluate(() => {
  const R = window.__cg.R, l = window.__cg.app.doc.layers.find((x) => x.kind === 'frame');
  const g = R.canvasFor(l).getContext('2d');
  g.fillStyle = '#ff00ff'; g.fillRect(5, 5, 4, 4);
  R.compositeAll();
  const still = g.getImageData(6, 6, 1, 1).data[0] === 255;
  R.rebuildLayer(l); R.compositeAll();
  return still;
}));

/* ---- saying something about it ------------------------------------------------- */

await select('frame');
const rows = () => p.evaluate(() => [...document.querySelectorAll('[data-legend]')].map((r) => r.dataset.legend));
t('the panel has a row for every line', (await rows()).length === (await listed()).length, (await rows()).join(' '));
const named = p.locator('[data-legend="symbol:starter/village"] input[type=text]');
n0 = await past();
await named.fill('Elven hamlet');
await named.press('Tab'); await p.waitForTimeout(250);
t('a line can be called something else', (await listed()).includes('Elven hamlet') && await current(), await listed());
t('as one undo step', await past() === n0 + 1);
t('and the focus goes on to the next row, not away', await p.evaluate(() => !!document.activeElement.closest('.legend-row')));
await named.fill('Elven hamlet '); await named.press('Tab'); await p.waitForTimeout(150);
t('a name that comes to the same thing is no step', await past() === n0 + 1);
await named.fill(''); await named.press('Tab'); await p.waitForTimeout(250);
f = await frame();
t('an emptied name goes back to the symbol\'s own, and leaves nothing behind', (await listed()).includes('Village') && f.legendNames === undefined);
await step('undo');
t('undo gives the name back, on the map and in the box', (await listed()).includes('Elven hamlet') && await named.inputValue() === 'Elven hamlet');
await p.locator('[data-legend="path:border:#2f4f86"] input[type=checkbox]').click(); await p.waitForTimeout(250);
t('a line can be left out', (await listed()).filter((x) => x === 'Border').length === 1 && await current());
t('and its row is still there to put it back', (await rows()).includes('path:border:#2f4f86'));
await step('undo');
t('undone in one step', (await listed()).filter((x) => x === 'Border').length === 2);
await panel('legendLines', false);
t('a whole sort can be left out', !(await listed()).some((x) => ['Border', 'River'].includes(x)) && await current());
await step('undo');
await panel('legendTitle', 'Marks of the Realm');
t('the heading can be changed', (await box()).heading === 'Marks of the Realm');
await panel('legendTitle', '  ');
t('and goes back to Legend when emptied', (await box()).heading === 'Legend');

await tool('stamp'); await pick('Castle'); await click(1100, 400);
await select('frame');
t('a new symbol gets its row', (await rows()).includes('symbol:starter/castle'));
await p.evaluate(async () => {
  const as = await import('/js/assets.js'); await as.warm(['starter/compass-rose']);
  const R = window.__cg.R, l = window.__cg.app.doc.layers.find((x) => x.kind === 'objects');
  l.ops.push({ id: 'rose', asset: 'starter/compass-rose', x: 1300, y: 400, scale: 1 }); R.invalidate(l);
});
await p.waitForTimeout(250);
t('a compass rose is left out until it is asked for', !(await listed()).includes('Compass Rose') && (await rows()).includes('symbol:starter/compass-rose'));
await p.locator('[data-legend="symbol:starter/compass-rose"] input[type=checkbox]').click(); await p.waitForTimeout(250);
t('and can be ticked on', (await listed()).includes('Compass Rose') && await current());

await p.evaluate(async () => {
  const D = await import('/js/doc.js'), A = await import('/js/app.js');
  const l = D.makeLayer('regions');
  const sq = (x) => [{ x, y: 1000 }, { x: x + 200, y: 1000 }, { x: x + 200, y: 1200 }, { x, y: 1200 }];
  l.ops.push({ id: 'r1', name: 'Vael', color: '#8a3b3b', points: sq(200) }, { id: 'r2', name: '', color: '#2f4f86', points: sq(500) });
  A.app.doc.layers.splice(3, 0, l); window.__cg.R.invalidate(l); A.emit('layers');
});
await p.waitForTimeout(200);
t('territories are left out to begin with, being named on the map', !(await listed()).includes('Vael'));
await panel('legendRegions', true);
t('and listed by name when asked for, the nameless one not', (await listed()).at(-1) === 'Vael' && await current(), await listed());

/* ---- where it stands -------------------------------------------------------------- */

const layout = async (fields) => {
  await direct(fields);
  return p.evaluate(() => {
    const R = window.__cg.R, doc = window.__cg.app.doc, l = doc.layers.find((x) => x.kind === 'frame');
    const pick = (b) => b && { x: b.x, y: b.y, w: b.w, h: b.h };
    const band = R.frameBand(l, doc.width, doc.height), refs = R.frameRefs(l, doc);
    return { g: pick(R.legendBox(l, doc)), title: pick(R.cartoucheBox(l, doc)), bar: pick(R.scaleBarBox(l, doc)),
      lim: band.inner + (refs ? refs.strip : 0), w: doc.width, h: doc.height };
  });
};
const apart = (a, c) => !a || !c || a.x >= c.x + c.w || a.x + a.w <= c.x || a.y >= c.y + c.h || a.y + a.h <= c.y;
let bad = [];
for (const style of ['atlas', 'ornate']) {
  for (const legend of ['top-left', 'left', 'bottom-left', 'top-right', 'right', 'bottom-right']) {
    for (const other of ['top-left', 'bottom', 'bottom-right', 'top']) {
      const q = await layout({ style, legend, cartouche: other, scaleBar: other, refs: 'sheet' });
      if (!q.g || !apart(q.g, q.title) || !apart(q.g, q.bar) || q.g.x < q.lim || q.g.y < q.lim
        || q.g.x + q.g.w > q.w - q.lim || q.g.y + q.g.h > q.h - q.lim) bad.push([style, legend, other].join('/'));
    }
  }
}
t('in every place it clears the border, the references, the title and the scale bar', bad.length === 0, bad.join(' '));
const small = await layout({ style: 'rule', legend: 'left', cartouche: 'none', scaleBar: 'none', refs: 'none', legendSize: 0.6 });
const big = await layout({ legendSize: 1.2 });
t('the size slider changes it', big.g.w > small.g.w * 1.3, Math.round(small.g.w) + ' to ' + Math.round(big.g.w));
await direct({ legendSize: 1 });
// Forty symbols: more columns and smaller lettering, never over the edge.
await p.evaluate(async () => {
  const as = await import('/js/assets.js'), R = window.__cg.R;
  const ids = as.assetsOfKind('stamp').filter((a) => !a.variant && a.pack === 'starter').slice(40, 80).map((a) => a.id);
  await as.warm(ids);
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'objects');
  window.__was = l.ops; l.ops = l.ops.concat(ids.map((id, i) => ({ id: 'm' + i, asset: id, x: 100, y: 100, scale: 0.2 })));
  R.invalidate(l);
});
const many = await box();
t('forty symbols more are set in columns and all listed', many && many.cols > 1 && many.items.length > 44 && many.w < 2048 * 0.45,
  many && many.cols + ' by ' + many.rows);
await p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'objects');
  l.ops = window.__was; window.__cg.R.invalidate(l);
});
t('and it goes back when they do', (await box()).items.length < 12 && await current());
await direct({ legend: 'nonsense', legendSize: 'x', legendNames: 5, legendShow: null });
t('a hand-edited frame with nonsense in it draws no legend and no error', await box() === null && errs.length === 0);
await direct({ legend: 'bottom-right', legendSize: 1 });
t('and nonsense in what is said about it is passed over', (await listed()).includes('Village'));
t('the samples are ink, not blanks', await p.evaluate(() => {
  const R = window.__cg.R, doc = window.__cg.app.doc, l = doc.layers.find((x) => x.kind === 'frame');
  const g = R.legendBox(l, doc), c = R.canvasFor(l).getContext('2d');
  const left = g.x + (g.w - (g.cols * g.colW + (g.cols - 1) * g.between)) / 2;
  return g.items.every((it, i) => {
    const x = left + Math.floor(i / g.rows) * (g.colW + g.between), y = g.y + g.pad + g.size * 1.9 + (i % g.rows) * g.row;
    const d = c.getImageData(x, y, g.icon, g.row).data;
    const seen = new Set(); for (let k = 0; k < d.length; k += 4) seen.add((d[k] >> 4) + ',' + (d[k + 1] >> 4) + ',' + (d[k + 2] >> 4));
    return seen.size >= 3;
  });
}));

/* ---- saved, reopened, exported ------------------------------------------------------ */

await direct({ legendNames: { 'symbol:starter/village': 'Elven hamlet' }, legendShow: undefined });
t('leaving the paper and border out of an export leaves it out', await flatHash({ paper: false }) !== await flatHash());
const saved = await flatHash();
const list = await listed();
await p.evaluate(async () => { await (await import('/js/app.js')).saveProject(); });
const slug = await p.evaluate(() => window.__cg.app.slug);
await p.reload({ waitUntil: 'networkidle' }); await ready(p);
await p.waitForFunction((s) => window.__cg.app.slug === s, slug);
await p.waitForTimeout(400);
t('a reloaded map has the same legend', (await listed()).join() === list.join(), await listed());
t('and is the same picture', await flatHash() === saved);

/* ---- the players' copy ---------------------------------------------------------------- */

await newMap(p, { name: 'Legend Doors', kind: 'battle' });
await p.evaluate(async () => {
  const as = await import('/js/assets.js'); await as.warm(['starter/barrel', 'starter/chest']);
  const D = await import('/js/doc.js'), U = await import('/js/ui.js');
  const R = window.__cg.R, doc = window.__cg.app.doc, of = (k) => doc.layers.find((l) => l.kind === k);
  const run = (id, kind, x) => ({ id, kind, points: [{ x, y: 140 }, { x: x + 70, y: 140 }] });
  of('walls').ops.push(run('a', 'wall', 140), run('b', 'door', 210), run('c', 'secret', 280));
  of('objects').ops.push({ id: 'o', asset: 'starter/barrel', x: 210, y: 420, scale: 1 });
  const gm = D.makeLayer('objects', { name: 'Traps', gm: true });
  gm.ops.push({ id: 'g', asset: 'starter/chest', x: 350, y: 420, scale: 1 });
  doc.layers.splice(doc.layers.indexOf(of('objects')) + 1, 0, gm);
  for (const l of doc.layers) R.rebuildLayer(l);
  R.compositeAll(); U.addLegend();
});
await p.waitForTimeout(300);
t('doors are listed and plain walls are not', (await listed()).join() === 'Barrel,Chest,Door,Secret door', await listed());
t('the players\' legend has no secret door and nothing off a GM-only layer', (await listed({ players: true })).join() === 'Barrel,Door');
const legendOnly = (players) => p.evaluate((players) => {
  const R = window.__cg.R, doc = window.__cg.app.doc, l = doc.layers.find((x) => x.kind === 'frame');
  const g = R.legendBox(l, doc, { players });
  const c = R.flatten({ players, rect: { x: g.x - 80, y: g.y - 80, w: g.w + 80, h: g.h + 80 } });
  return c.toDataURL();
}, players);
const gmCopy = await legendOnly(false), playersCopy = await legendOnly(true);
t('and the players\' picture is drawn from that one', gmCopy !== playersCopy);
await p.evaluate(() => {
  const R = window.__cg.R, doc = window.__cg.app.doc;
  doc.layers = doc.layers.filter((l) => l.name !== 'Traps');
  const w = doc.layers.find((l) => l.kind === 'walls'); w.ops = w.ops.filter((o) => o.kind !== 'secret');
  R.invalidate(w);
});
t('it is the very picture of a map that never had them', await p.evaluate((was) => {
  const R = window.__cg.R, doc = window.__cg.app.doc, l = doc.layers.find((x) => x.kind === 'frame');
  const g = R.legendBox(l, doc);
  const c = R.flatten({ rect: { x: g.x - 80, y: g.y - 80, w: g.w + 80, h: g.h + 80 } });
  return c.toDataURL() === was;
}, playersCopy));

/* ---- the shipyard -------------------------------------------------------------------- */

const art = await p.evaluate(async ([textures, stamps]) => {
  const A = await import('/js/assets.js');
  await A.warm(textures.map((x) => 'starter/' + x[0]).concat(stamps.map((s) => 'starter/' + s)));
  const pixels = (img) => {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    return g.getImageData(0, 0, c.width, c.height);
  };
  return {
    textures: textures.map(([id, group]) => {
      const a = A.library.byId.get('starter/' + id), img = A.imageNow('starter/' + id);
      if (!a || !img) return { id, ok: false };
      const d = pixels(img), w = d.width, h = d.height;
      const diff = (x0, y0, x1, y1) => { let s = 0; for (let k = 0; k < 3; k++) s += Math.abs(d.data[(y0 * w + x0) * 4 + k] - d.data[(y1 * w + x1) * 4 + k]); return s; };
      const col = (x0, x1) => { let s = 0; for (let y = 0; y < h; y++) s += diff(x0, y, x1, y); return s / h; };
      const row = (y0, y1) => { let s = 0; for (let x = 0; x < w; x++) s += diff(x, y0, x, y1); return s / w; };
      let inX = 0, inY = 0;
      for (let x = 1; x < w; x++) inX = Math.max(inX, col(x - 1, x));
      for (let y = 1; y < h; y++) inY = Math.max(inY, row(y - 1, y));
      return { id, ok: a.group === group && a.kind === 'terrain', seamX: col(w - 1, 0), inX, seamY: row(h - 1, 0), inY };
    }),
    stamps: stamps.map((id) => {
      const a = A.library.byId.get('starter/' + id), img = A.imageNow('starter/' + id);
      if (!a || !img) return { id, ok: false };
      const d = pixels(img); let ink = 0;
      for (let i = 3; i < d.data.length; i += 4) if (d.data[i] > 40) ink++;
      return { id, ok: a.group === 'shipyard', label: a.label, ink: ink / (d.width * d.height),
        variants: ['', '-2', '-3'].filter((v) => A.library.byId.has('starter/' + id + v)).length };
    }),
  };
}, [TEXTURES, STAMPS]);
t('the three textures are in the library, as floors', art.textures.every((x) => x.ok), art.textures.map((x) => x.id).join(' '));
t('and no edge of one shows more than the lines within it', art.textures.every((x) => x.seamX <= x.inX * 1.05 && x.seamY <= x.inY * 1.05),
  art.textures.map((x) => x.ok && [x.seamX, x.inX, x.seamY, x.inY].map((v) => v.toFixed(0)).join('/')).join(' '));
t('the eight symbols are in the library, in three variants each', art.stamps.every((x) => x.ok && x.variants === 3));
t('under the names they were given', art.stamps.map((x) => x.label).join() === LABELS.join(), art.stamps.map((x) => x.label).join());
t('and every one has ink on it', art.stamps.every((x) => x.ink > 0.15), art.stamps.map((x) => (x.ink || 0).toFixed(2)).join(' '));

t('nothing was fetched from off this machine', external.length === 0, external[0]);
t('no errors on the page', errs.length === 0, errs[0]);
report();
await b.close();
process.exit(fails ? 1 : 0);

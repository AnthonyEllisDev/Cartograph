/* Coats of arms: a shield over each region, drawn from a few words of heraldry.
 *
 * Start the server first:  python3 app.py --no-browser --port 7871
 * Then:                    node test/arms.mjs [http://127.0.0.1:7871]
 *
 * The generator keeps the rule of tincture and repeats itself only for the
 * same seed; the blazon says what is drawn; the dialog, the Selected panel
 * and Arms for every region each make one step in the history; a file can
 * hold anything and draw nothing worse than a default shield; and a map with
 * arms reloads pixel-identical.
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
await newMap(p, { name: 'Heralds Roll', kind: 'region' });

const M = (mx, my) => p.evaluate(([x, y]) => {
  const s = window.__cg.mapToScreen(x, y);
  const r = document.getElementById('canvas').getBoundingClientRect();
  return { x: r.left + s.x, y: r.top + s.y };
}, [mx, my]);
const layer = () => p.evaluate(() => window.__cg.app.doc.layers.find((l) => l.kind === 'regions') || null);
const armsOf = async () => ((await layer()) || { ops: [] }).ops.map((o) => o.arms || null);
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
const flat = (x, y) => p.evaluate(([mx, my]) => {
  const c = window.__cg.R.flatten({ scale: 1, grid: false });
  const d = c.getContext('2d').getImageData(mx, my, 1, 1).data;
  return [d[0], d[1], d[2]];
}, [x, y]);
// Full size: a shield is small, and a coarse fingerprint can miss one.
const fingerprint = () => p.evaluate(() => {
  const c = window.__cg.R.flatten({ scale: 1 });
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let h = 0;
  for (let i = 0; i < d.length; i++) h = (h * 31 + d[i]) >>> 0;
  return h;
});
const near = (a, c, tol = 6) => a.every((v, i) => Math.abs(v - c[i]) <= tol);
const A = (fn, arg) => p.evaluate(async ([src, x]) => {
  const mod = await import('/js/arms.js');
  return new Function('A', 'x', 'return (' + src + ')(A, x)')(mod, x);
}, [fn.toString(), arg]);


/* ========================================================================== *
 * The module on its own.
 * ========================================================================== */

{
  const r = await A((M) => {
    const same = JSON.stringify(M.randomArms(12345)) === JSON.stringify(M.randomArms(12345));
    const seen = new Set();
    let invalid = 0, clash = 0, plain = 0;
    const metal = (t) => M.TINCTURES[t].metal;
    for (let s = 1; s <= 400; s++) {
      const a = M.randomArms(s * 2654435761);
      if (JSON.stringify(M.normaliseArms(a)) !== JSON.stringify(a)) invalid++;
      seen.add(M.blazon(a));
      if (a.division === 'none' && a.ordinary === 'none' && a.charge === 'none') plain++;
      // The rule of tincture where it matters at map scale: a charge against
      // what it lies on, an ordinary against the field.
      if (a.division === 'none') {
        if (a.ordinary !== 'none' && a.ordinary !== 'bordure' && metal(a.ordinaryTincture) === metal(a.field)) clash++;
        const onBand = M.ORDINARIES[a.ordinary].band && a.count === 1;
        const under = onBand ? a.ordinaryTincture : a.field;
        if (a.charge !== 'none' && metal(a.chargeTincture) === metal(under)) clash++;
        if (a.charge !== 'none' && a.ordinary === 'chief' && a.chargeTincture === a.ordinaryTincture) clash++;
      } else if (a.charge !== 'none' && (a.chargeTincture === a.field || a.chargeTincture === a.field2)) clash++;
    }
    return { same, distinct: seen.size, invalid, clash, plain };
  });
  t('the same seed gives the same arms', r.same);
  t('every generated coat is one the renderer would draw as it is', r.invalid === 0, r.invalid);
  t('the generator keeps the rule of tincture', r.clash === 0, r.clash + ' clashes in 400');
  t('and never gives a bare field', r.plain === 0, r.plain);
  t('400 seeds give at least 300 different coats', r.distinct >= 300, r.distinct);

  const avoid = await A((M) => {
    const first = M.randomArms(77);
    const again = M.randomArms(77, new Set([M.blazon(first)]));
    return M.blazon(first) !== M.blazon(again);
  });
  t('a coat already on the map is not drawn again', avoid);

  const words = await A((M) => [
    M.blazon({ field: 'azure', ordinary: 'bend', ordinaryTincture: 'or', charge: 'mullet', chargeTincture: 'argent', count: 2 }),
    M.blazon({ field: 'gules', ordinary: 'fess', ordinaryTincture: 'argent', charge: 'tower', chargeTincture: 'sable', count: 1 }),
    M.blazon({ field: 'vert', ordinary: 'bordure', ordinaryTincture: 'or', charge: 'roundel', chargeTincture: 'gules', count: 1 }),
    M.blazon({ field: 'azure', ordinary: 'chief', ordinaryTincture: 'argent', charge: 'crown', chargeTincture: 'or', count: 3 }),
    M.blazon({ field: 'or', division: 'pale', field2: 'gules' }),
    M.blazon({ field: 'sable', charge: 'sun', chargeTincture: 'or', count: 3 }),
  ]);
  const want = [
    'Azure, a bend Or between two mullets argent',
    'Gules, on a fess argent a tower sable',
    'Vert, a roundel gules, within a bordure Or',
    'Azure, three crowns Or, a chief argent',
    'Per pale Or and gules',
    'Sable, three suns in splendour Or',
  ];
  t('the blazon says what is drawn', JSON.stringify(words) === JSON.stringify(want), words.join(' | '));

  const junk = await A((M) => [
    M.normaliseArms(null), M.normaliseArms('Azure'),
    M.normaliseArms({ field: 'url(javascript:alert(1))', charge: 'dragon', ordinary: 'bend', count: 99 }),
  ]);
  t('anything that is not a coat normalises to none', junk[0] === null && junk[1] === null);
  t('an unknown tincture, charge or count is replaced from the tables',
    junk[2].field === 'azure' && junk[2].charge === 'none' && junk[2].count === 2, JSON.stringify(junk[2]));
}


/* ========================================================================== *
 * Two regions on a map.
 * ========================================================================== */

await p.click('.tool[data-tool="region"]');
await p.waitForTimeout(200);
await p.click('#tool-options .target button.link');
await p.waitForTimeout(400);
const SHAPES = [
  ['Duchy of Ashfen', [[300, 300], [900, 260], [950, 760], [350, 760]]],
  ['The Greymark', [[1100, 300], [1750, 300], [1750, 800], [1100, 760]]],
];
for (const [name, pts] of SHAPES) {
  for (const [x, y] of pts) { const s = await M(x, y); await p.mouse.click(s.x, s.y); await p.waitForTimeout(110); }
  await p.keyboard.press('Enter');
  await p.waitForTimeout(400);
  await p.fill('.modal input[type=text]', name);
  await p.click('.modal .btn-primary');
  await p.waitForTimeout(500);
}
t('two regions to give arms to', (await layer()).ops.length === 2);

// Where each shield's middle lands: above the name, by the size of both.
const shieldAt = (i) => p.evaluate((k) => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'regions');
  const it = l.ops[k];
  const at = it.at || window.__cg.R.regionCentroid(it.points);
  const size = it.nameSize || l.nameSize || 34;
  const h = l.armsSize || 72;
  return [Math.round(at.x), Math.round(at.y - size * 0.7 - h * 0.5)];
}, i);
const [sx, sy] = await shieldAt(0);
const bare = await flat(sx, sy);

await p.evaluate(async () => {
  const app = await import('/js/app.js');
  app.setActiveLayer(window.__cg.app.doc.layers.find((l) => l.kind === 'regions').id);
});
await p.waitForTimeout(400);
t('the regions layer panel offers arms for every region', await p.isVisible('[data-action="arms-all"]'));

let s0 = await steps();
await p.click('[data-action="arms-all"]');
await p.waitForTimeout(500);
let arms = await armsOf();
t('Arms for every region gives both a coat', arms.every(Boolean), JSON.stringify(arms));
t('no two alike', arms[0] && arms[1] && JSON.stringify(arms[0]) !== JSON.stringify(arms[1]));
t('as one step in the history', await steps() === s0 + 1 && await lastStep() === 'Arms for 2 regions', await lastStep());
const shielded = await flat(sx, sy);
t('a shield is drawn above the name', !near(shielded, bare), bare + ' -> ' + shielded);

await undo();
await p.waitForTimeout(300);
t('undo takes both away', (await armsOf()).every((a) => a === null));
t('and the map is as it was', near(await flat(sx, sy), bare, 2), await flat(sx, sy));
await redo();
await p.waitForTimeout(300);
t('redo puts the same two back', JSON.stringify(await armsOf()) === JSON.stringify(arms));

s0 = await steps();
await p.click('[data-action="arms-all"]');
await p.waitForTimeout(300);
t('asked again with every region done, nothing is pushed', await steps() === s0 && /already has arms/.test(await lastToast()), await lastToast());

/* the layer's settings ---------------------------------------------------- */

await p.click('#panel-layer label.check:has-text("Show arms") input').catch(async () => {
  await p.click('label.check:has-text("Show arms") input');
});
await p.waitForTimeout(300);
t('Show arms off hides the shields', near(await flat(sx, sy), bare, 2), await flat(sx, sy));
await p.click('label.check:has-text("Show arms") input');
await p.waitForTimeout(300);
t('and on brings them back', near(await flat(sx, sy), shielded, 2));

// A heater's top corner is field; a roundel's is not shield at all.
const h = await p.evaluate(() => window.__cg.app.doc.layers.find((l) => l.kind === 'regions').armsSize || 72);
const corner = [sx - Math.round(h / 1.2 * 0.44), sy - Math.round(h * 0.47)];
const heaterCorner = await flat(corner[0], corner[1]);
await p.selectOption('.field:has-text("Shield") select', 'round');
await p.waitForTimeout(300);
const roundCorner = await flat(corner[0], corner[1]);
t('the shield shape is the layer\'s, and changes every shield', !near(heaterCorner, roundCorner),
  heaterCorner + ' -> ' + roundCorner);
await p.selectOption('.field:has-text("Shield") select', 'heater');
await p.waitForTimeout(300);


/* ========================================================================== *
 * One region, from the Selected panel.
 * ========================================================================== */

await p.evaluate(async () => {
  const T = await import('/js/tools.js');
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'regions');
  T.selectObject(l, l.ops[0]);
});
await p.waitForTimeout(300);
t('a region held offers Coat of arms', await p.isVisible('[data-action="region-arms"]'));
t('and says its blazon', (await p.textContent('[data-arms="held-blazon"]')) === await A((M, a) => M.blazon(a), (await armsOf())[0]),
  await p.textContent('[data-arms="held-blazon"]'));

s0 = await steps();
await p.click('[data-action="region-arms"]');
await p.waitForSelector('.modal [data-arms="preview"]');
t('the dialog opens on the coat the region has',
  (await p.textContent('.modal [data-arms="blazon"]')) === await A((M, a) => M.blazon(a), (await armsOf())[0]));
await p.selectOption('.modal [data-arms="division"]', 'none');
await p.selectOption('.modal [data-arms="field"]', 'azure');
await p.selectOption('.modal [data-arms="ordinary"]', 'chevron');
await p.waitForTimeout(100);
const counts = await p.$$eval('.modal [data-arms="count"] option', (os) => os.map((o) => o.value));
t('a chevron offers only the counts it has room for', counts.join(',') === '1,3', counts.join(','));
await p.selectOption('.modal [data-arms="ordinaryTincture"]', 'or');
await p.selectOption('.modal [data-arms="charge"]', 'tower');
await p.selectOption('.modal [data-arms="chargeTincture"]', 'argent');
await p.selectOption('.modal [data-arms="count"]', '3');
await p.waitForTimeout(150);
t('the blazon follows the selects',
  (await p.textContent('.modal [data-arms="blazon"]')) === 'Azure, a chevron Or between three towers argent',
  await p.textContent('.modal [data-arms="blazon"]'));
const prev = await p.evaluate(() => {
  const c = document.querySelector('.modal [data-arms="preview"]');
  const d = c.getContext('2d').getImageData(c.width / 2, c.height / 2 - 30, 1, 1).data;
  return [d[0], d[1], d[2]];
});
t('and the preview draws it', near(prev, [0x2d, 0x58, 0x96], 60) || near(prev, [0xdc, 0xb0, 0x43], 60), prev);
await p.click('.modal .btn-primary');
await p.waitForTimeout(400);
let held = (await armsOf())[0];
t('Use these gives the region that coat', held.charge === 'tower' && held.count === 3 && held.ordinary === 'chevron',
  JSON.stringify(held));
t('as one step in the history', await steps() === s0 + 1 && await lastStep() === 'Edit region', await lastStep());

s0 = await steps();
await p.click('[data-action="region-arms"]');
await p.waitForSelector('.modal [data-arms="another"]');
const firstWords = await p.textContent('.modal [data-arms="blazon"]');
let changed = false;
for (let i = 0; i < 6 && !changed; i++) {
  await p.click('.modal [data-arms="another"]');
  await p.waitForTimeout(80);
  changed = (await p.textContent('.modal [data-arms="blazon"]')) !== firstWords;
}
t('Another draws a different coat', changed);
await p.keyboard.press('Escape');
await p.waitForTimeout(250);
t('and closing the dialog without a choice changes nothing',
  await steps() === s0 && JSON.stringify((await armsOf())[0]) === JSON.stringify(held));

await p.click('[data-action="region-arms"]');
await p.waitForSelector('.modal [data-arms="preview"]');
await p.click('.modal .btn:has-text("Remove")');
await p.waitForTimeout(350);
t('Remove takes the arms off', (await armsOf())[0] === null);
t('leaving no key behind in the file', await p.evaluate(() =>
  !('arms' in window.__cg.app.doc.layers.find((l) => l.kind === 'regions').ops[0])));
await undo();
await p.waitForTimeout(300);
t('and undo puts them back', JSON.stringify((await armsOf())[0]) === JSON.stringify(held));

/* a label held offers a name but no arms ------------------------------- */

const e0 = errs.length;
await p.keyboard.press('Escape');
await p.evaluate(async () => {
  const T = await import('/js/tools.js');
  const doc = window.__cg.app.doc;
  const labels = doc.layers.find((l) => l.kind === 'labels');
  labels.ops.push({ id: 't-arms', text: 'Ashfen', x: 600, y: 900, style: 'settlement', size: 26 });
  window.__cg.R.invalidate(labels);
  T.selectObject(labels, labels.ops[labels.ops.length - 1]);
});
await p.waitForTimeout(300);
t('a label held offers Suggest a name and no Coat of arms, without an error',
  await p.isVisible('[data-action="suggest-name"]') && !(await p.$('[data-action="region-arms"]')) && errs.length === e0,
  errs.slice(e0).join(' | '));
await p.evaluate(() => {
  const labels = window.__cg.app.doc.layers.find((l) => l.kind === 'labels');
  labels.ops = labels.ops.filter((o) => o.id !== 't-arms');
  window.__cg.R.invalidate(labels);
});

/* refusals and the palette ------------------------------------------------ */

await p.keyboard.press('Escape');
await p.waitForTimeout(200);
await p.evaluate(async () => (await import('/js/tools.js')).clearSelection());
await p.click('.tool[data-tool="brush"]');
await p.waitForTimeout(200);
await p.keyboard.press('Control+k');
await p.waitForTimeout(300);
await p.fill('.palette-head input', 'coat of arms');
await p.waitForTimeout(250);
const hit = await p.$$eval('.palette-item .ptitle', (ns) => ns.map((n) => n.textContent));
t('the palette has Coat of arms', hit.some((x) => /Coat of arms/.test(x)), hit.join(' | '));
await p.keyboard.press('Enter');
await p.waitForTimeout(300);
t('with nothing held it says what to hold', /single region/.test(await lastToast()) && !(await p.$('.modal')),
  await lastToast());

await p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'regions');
  delete l.ops[1].arms;
  l.locked = true;
});
s0 = await steps();
await p.evaluate(async () => {
  const ui = await import('/js/ui.js');
  ui.armsForAll(window.__cg.app.doc.layers.find((x) => x.kind === 'regions'));
});
await p.waitForTimeout(200);
t('a locked layer is refused', await steps() === s0 && (await armsOf())[1] === null, await lastToast());
await p.evaluate(() => { window.__cg.app.doc.layers.find((x) => x.kind === 'regions').locked = false; });

/* whatever a file holds ---------------------------------------------------- */

const e1 = errs.length;
await p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'regions');
  l.ops[1].arms = { field: 'url(javascript:alert(1))', division: 'sideways', charge: 'dragon', ordinary: 'bend', count: 'many' };
  window.__cg.R.invalidate(l);
});
await p.waitForTimeout(200);
const [jx, jy] = await shieldAt(1);
t('a coat the program never wrote draws a default shield, not an error',
  errs.length === e1 && !near(await flat(jx, jy), bare, 2), errs.slice(e1).join(' | '));
await p.evaluate(() => {
  const l = window.__cg.app.doc.layers.find((x) => x.kind === 'regions');
  l.ops[1].arms = { field: 'vert', charge: 'tree', chargeTincture: 'or', count: 1 };
  window.__cg.R.invalidate(l);
});

/* the round trip ----------------------------------------------------------- */

const fpBefore = await fingerprint();
const armsBefore = JSON.stringify(await armsOf());
await p.evaluate(async () => { await (await import('/js/app.js')).saveProject({ silent: true }); });
const slug = await p.evaluate(() => window.__cg.app.slug);
await p.reload({ waitUntil: 'networkidle' });
await ready(p);
await p.waitForFunction((sl) => window.__cg.app.slug === sl, slug, { timeout: 20000 }).catch(() => {});
await p.waitForTimeout(1500);
t('the arms are kept in the map file', JSON.stringify(await armsOf()) === armsBefore, await armsOf());
const fpAfter = await fingerprint();
t('a map with arms reloads pixel-identical', fpAfter === fpBefore, `${fpBefore} vs ${fpAfter}`);

if (process.env.CG_SHOT_ARMS) await p.screenshot({ path: process.env.CG_SHOT_ARMS });


/* ========================================================================== *
 * The keep art (version 12): three textures and eight symbols.
 * ========================================================================== */

const TEXTURES = ['chequer', 'encaustic', 'bath-water'];
const TEX_LABELS = ['Chequered Stone', 'Encaustic Tiles', 'Bath Water'];
const TEX_GROUPS = ['floor', 'floor', 'water'];
const STAMPS = ['throne', 'pew', 'lectern', 'bathtub', 'armour-stand', 'font', 'writing-desk', 'hearth'];
const LABELS = ['Throne', 'Pew', 'Lectern', 'Bathtub', 'Armour Stand', 'Font', 'Writing Desk', 'Hearth'];
const C = 70;

await newMap(p, { name: 'Keep Art Check', kind: 'battle', size: '20x15' });
const lib = await p.evaluate(async ([tex, st]) => {
  const A = await import('/js/assets.js');
  const get = (id) => A.library.byId.get(id);
  return {
    textures: tex.map((n) => get('starter/' + n)).map((a) => a && [a.kind, a.group, a.tileable]),
    stamps: st.map((n) => [0, 2, 3].map((v) => get('starter/' + n + (v ? '-' + v : '')))
      .map((a) => a && [a.kind, a.group])),
  };
}, [TEXTURES, STAMPS]);
t('three keep textures are in the library',
  lib.textures.every((a, i) => a && a[0] === 'terrain' && a[1] === TEX_GROUPS[i] && a[2] === true), JSON.stringify(lib.textures));
t('eight keep symbols, three variants of each',
  lib.stamps.every((v) => v.every((a) => a && a[0] === 'stamp' && a[1] === 'keep')),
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

// A hall, a chapel and a bathhouse, each floored with one of the new grounds
// by the Room tool, and the symbols stood in them.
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
  setToolSetting('room', 'shade', true);
  window.dispatchEvent(new CustomEvent('cartograph:tool-options'));
});
const ROOMS = [[1, 1, 9, 8], [10, 1, 19, 8], [6, 9, 14, 14]];
for (let i = 0; i < TEX_LABELS.length; i++) {
  await pickTexture(TEX_LABELS[i]);
  await room(...ROOMS[i]);
}
const floors = await p.evaluate(() => window.__cg.app.doc.layers.find((l) => l.kind === 'raster').ops
  .filter((o) => o.gen && o.gen.kind === 'rooms').map((o) => o.tex));
t('each can floor a room', floors.slice().sort().join() === TEXTURES.map((n) => 'starter/' + n).sort().join(), floors.join());
await p.evaluate(async () => {
  const A = await import('/js/app.js');
  A.setActiveLayer(A.app.doc.layers.find((l) => l.kind === 'objects').id);
});
await p.click('.tool[data-tool="stamp"]');
await p.waitForTimeout(200);
const spots = [[350, 150], [350, 330], [350, 480], [700, 860], [130, 300], [1050, 300], [1050, 470], [1050, 130]];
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

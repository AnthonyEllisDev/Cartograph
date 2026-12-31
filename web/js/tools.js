/* The tools.
 *
 * Each one owns its option schema (which builds its panel), the asset kind it
 * draws from, and its pointer behaviour. Painting happens on a scratch canvas
 * while the button is down and is merged into the layer on release, which is
 * what keeps a long stroke from compounding its own opacity.
 */

import { imageNow, library, warm } from './assets.js';
import { app, activeLayer, emit, markDirty, on, scheduleAutosave, setToolSetting, toolSetting } from './app.js';
import { DIFFICULT_COSTS, HEIGHT_LIMIT, LAYER_KINDS, NOTE_DEFAULTS, diagonalRule, elevationSquares, gridLayer, gridStepPx, layerVisible, measureRoute, sightBetween, coverBetween, squareAt } from './doc.js';
import { brushSquares, planSquares, squareGrid, squareLine, squaresOnMap } from './difficult.js';
import { cleanHeight, planHeights } from './elevation.js';
import * as hex from './hex.js';
import { pushEntry, restore, snapBytes, snapshot } from './history.js';
import * as R from './render.js';
import { generateDialog } from './generate.js';
import { dungeonDialog } from './dungeon.js';
import { riversDialog } from './rivers.js';
import { commitRooms, edgePoints, frame as roomFrame, nearestEdge, opEdges, paintCells, planPaint, planWalls, readCells, rectCells, roomPaintLayer } from './rooms.js';
import { brushHexes, commitHexes, floodHexes, hexGrid, hexLayer, hexesOnMap, oldFillAt, planHexes, readHexes, unkey } from './hexpaint.js';
import { kindForLabelStyle, nameChooser, takePendingName } from './names.js';
import { turnSelection } from './transform.js';
import { clamp, modal, el, toast, uid } from './util.js';

const BLENDS = [
  ['source-over', 'Normal'], ['multiply', 'Multiply'], ['overlay', 'Overlay'],
  ['screen', 'Screen'], ['soft-light', 'Soft light'], ['darken', 'Darken'], ['lighten', 'Lighten'],
];

const S = (tool, key, fallback) => toolSetting(tool, key, fallback);

const PATH_PRESETS = {
  river:     { width: 14, color: '#4d7fa0' },
  road:      { width: 8,  color: '#c8ab74' },
  trail:     { width: 4,  color: '#6b5334' },
  border:    { width: 5,  color: '#8a3b3b' },
  fence:     { width: 6,  color: '#8a5c38', sharp: true },
  hedge:     { width: 24, color: '#3f6a34', sharp: true },
  stonewall: { width: 12, color: '#a09888', sharp: true },
  palisade:  { width: 10, color: '#7a5634', sharp: true },
  citywall:  { width: 14, color: '#b0a690', sharp: true, towers: 10 },
  cliff:     { width: 18, color: '#3a2c1e' },
  searoute:  { width: 3,  color: '#7a2f2a' },
};

/* ------------------------------------------------------------ shared paint */

const live = {
  active: false, layer: null, points: [], op: null, box: null, snap: null, kind: null,
};

function boxOf(points, size, softness) {
  return R.strokeBox(points, size, softness);
}

function unionBox(a, b) {
  if (!a) return b;
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) };
}

function beginPaint(layer, op, kind) {
  live.active = true;
  live.layer = layer;
  live.op = op;
  live.kind = kind;
  live.box = null;
  R.view.liveLayer = layer.id;
  // compositeAll cannot lay a subtracting stroke over the layer it subtracts
  // from, so it is told which kind this is.
  R.view.liveErase = !!op.erase;
  // Nor lay a multiply stroke over it with source-over: the live canvas holds
  // the stroke drawn plainly, and compositeAll blends it onto a copy of the
  // layer the way the commit will.
  R.view.liveBlend = op.blend || 'source-over';
  R.view.liveCtx.clearRect(0, 0, R.view.live.width, R.view.live.height);
}

const LABELS = { stroke: 'Paint', shape: 'Fill', soften: 'Soften' };

/* A uniform widths array is dropped at endPaint, and strokePath picks a
 * different rasteriser depending on whether it is there: with widths it stamps
 * discs along the straight chords between points, without them it strokes the
 * corner-cutting spline. A mouse gives every point the same width, so that is
 * the ordinary case -- and it meant the stroke under the cursor was angular
 * and the committed one was smooth, changing shape the instant the button came
 * up. Dropping it here too costs the preview nothing and makes the two agree.
 */
function livePaintOp(op) {
  if (!op.widths || !op.widths.every((w) => Math.abs(w - op.widths[0]) < 0.01)) return op;
  // The width every point asked for, which is not op.size when a pen held
  // at one pressure asked for less -- see endPaint.
  const flat = Object.assign({}, op, { size: op.widths[0] });
  delete flat.widths;
  return flat;
}

function paintLive() {
  let op = livePaintOp(live.op);
  if (op.blend && op.blend !== 'source-over') op = Object.assign({}, op, { blend: 'source-over' });
  // This box is the whole stroke so far, not the segment just drawn, and the
  // comment below therefore describes an intention rather than the code. It
  // was tried the other way on 2026-09-23 and put back: applyStroke draws the
  // path into a canvas the size of the box it is given, so a per-segment box
  // clips the soft brush's blur at its own edge and leaves a faint seam at
  // every segment boundary -- measured mid-drag, the preview stopped being
  // pixel-identical to the committed result. Fixing it properly means letting
  // applyStroke draw into a padded canvas and blit only the middle, which is
  // a change to its contract rather than a one-line swap. See DAILY-LOG.
  const box = live.kind === 'shape' || op.mode === 'dabs'
    ? R.opBox(op)
    : boxOf(op.points, op.size, 1 - (op.hardness || 0));
  live.box = unionBox(live.box, box);
  const ctx = R.view.liveCtx;
  ctx.clearRect(box.x, box.y, box.x1 - box.x, box.y1 - box.y);
  // Only the rectangle this frame touched is re-composited. Compositing the
  // whole stroke every frame makes a long drag get slower the longer it gets.
  if (op.erase) {
    // The live canvas carries the stroke's *shape*, and compositeAll uses it
    // as a cutter -- source-over cannot subtract, so an erase laid over the
    // layer showed nothing. Running the destination-out here instead would
    // erase from an empty canvas and leave nothing to cut with.
    R.applyStroke(ctx, Object.assign({}, op, { erase: false, tex: null, color: '#000' }), box);
  } else if (live.kind === 'mask') {
    // landmass preview: the texture poured into the shape, coastline deferred
    const preview = Object.assign({}, op, { tex: live.layer.texture, scale: live.layer.scale });
    R.applyStroke(ctx, preview, box);
  } else if (live.kind === 'scatter') {
    ctx.clearRect(0, 0, R.view.live.width, R.view.live.height);
    R.applyScatter(ctx, op, live.layer);
  } else if (live.kind === 'soften') {
    ctx.clearRect(box.x, box.y, box.x1 - box.x, box.y1 - box.y);
    R.applySoften(ctx, R.canvasFor(live.layer), op, box);
  } else if (live.kind === 'shape') {
    ctx.clearRect(0, 0, R.view.live.width, R.view.live.height);
    R.applyStroke(ctx, op, R.opBox(op));
  } else {
    R.applyStroke(ctx, op, box);
  }
  R.compositeAll(live.kind === 'scatter' || live.kind === 'shape' ? live.box : box);
  R.requestDraw();
}

/** Everything about a landmass's look that a stroke's pixels bake in and a
 *  repaint from the mask would change. */
function landStyle(layer) {
  return JSON.stringify([layer.coast || null, layer.texture || null, layer.scale || 1, layer.color || null]);
}

function endPaint() {
  if (!live.active) return;
  const { layer, op } = live;
  live.active = false;
  R.view.liveLayer = null;
  R.view.liveErase = false;
  R.view.liveBlend = null;
  R.view.liveCtx.clearRect(0, 0, R.view.live.width, R.view.live.height);

  if (!op.points.length) { R.compositeAll(); R.requestDraw(); return; }

  // A mouse, or dynamics turned off, gives every point the same width. Keeping
  // the array would mean a different rendering path and a bigger file for no
  // difference at all, so it goes -- and the size becomes that width. A pen
  // held at one pressure gives every point the same width *below* the size,
  // and dropping the array alone drew it at the full slider width instead.
  // The width never exceeds op.size, so this only ever narrows the stroke
  // and every box measured from it (invariant (a1)).
  if (op.widths && op.widths.every((w) => Math.abs(w - op.widths[0]) < 0.01)) {
    op.size = op.widths[0];
    delete op.widths;
  }

  if (live.kind === 'mask') {
    // The coastline is derived from the mask, so both the mask and the drawn
    // layer have to be remembered — but only inside the rectangle the stroke
    // reached, widened by the shelf and the ink line it will grow.
    const coast = layer.coast || {};
    const pad = (coast.shallow ? (coast.shallowWidth || 26) : 0) + (coast.inkWidth || 0) + 10;
    const raw = boxOf(op.points, op.size, 1 - (op.hardness || 0));
    const box = {
      x: Math.max(0, raw.x - pad), y: Math.max(0, raw.y - pad),
      x1: Math.min(app.doc.width, raw.x1 + pad), y1: Math.min(app.doc.height, raw.y1 + pad),
    };
    const canvas = R.canvasFor(layer);
    const mask = R.maskFor(layer);
    const beforeLand = snapshot(canvas, box);
    const beforeMask = snapshot(mask, box);
    // A terrain fill bound to the landmass follows the new mask; if there is
    // one, it can have changed anywhere, so the whole map is composited.
    const landed = () => { R.compositeAll(R.followLand() ? undefined : box); R.requestDraw(); };
    // The snapshot is pixels drawn in the coast colours, shelf width and
    // ground texture of the moment. Change any of them and then undo, and the
    // restored rectangle kept the old look while the rest of the map took the
    // new one -- and a reload drew the new one everywhere. When the look has
    // moved on, the land is repainted from the (restored) mask as a colour
    // change would repaint it; when it has not, the snapshot is exact and fast.
    const style = landStyle(layer);
    // The restored pixels reach as far as the shelf did when they were drawn,
    // which a narrower shelf since then no longer does -- and repaintLand's
    // memory of the old reach was lowered the moment the shelf was narrowed --
    // so the repaint is told how far the snapshot can have painted.
    const reachThen = pad;
    const restyle = () => { if (landStyle(layer) !== style) R.repaintLand(layer, reachThen); };
    R.applyLandOp(layer, op);
    layer.ops.push(op);
    R.paintLand(layer, canvas.getContext('2d'), box, raw);
    landed();
    pushEntry({
      label: 'Landmass',
      bytes: snapBytes(beforeLand) + snapBytes(beforeMask),
      undo() {
        restore(canvas, beforeLand);
        restore(mask, beforeMask);
        const i = layer.ops.indexOf(op); if (i >= 0) layer.ops.splice(i, 1);
        R.invalidateCoast(layer, raw);
        restyle();
        landed();
      },
      redo() {
        R.applyLandOp(layer, op);
        layer.ops.push(op);
        R.paintLand(layer, canvas.getContext('2d'), box, raw);
        // The box above was padded for the shelf as it was; a wider one now
        // reaches past it.
        restyle();
        landed();
      },
    });
  } else if (live.kind === 'scatter') {
    const target = layer;
    const items = R.scatterItems(op).map((it) => Object.assign({ id: uid('o') }, it));
    const before = target.ops.slice();
    target.ops.push(...items);
    R.invalidate(target);
    pushEntry({
      label: 'Stamp',
      bytes: 0,
      undo() { target.ops = before.slice(); R.invalidate(target); },
      redo() { target.ops = before.concat(items); R.invalidate(target); },
    });
  } else {
    const canvas = R.canvasFor(layer);
    const box = live.box || R.opBox(op);
    const before = snapshot(canvas, box);
    const draw = () => {
      if (op.t === 'soften') R.applySoften(canvas.getContext('2d'), canvas, op, box);
      else R.applyStroke(canvas.getContext('2d'), op, box);
    };
    draw();
    layer.ops.push(op);
    R.compositeAll(box);
    R.requestDraw();
    pushEntry({
      label: op.erase ? 'Erase' : (LABELS[op.t] || 'Paint'),
      bytes: snapBytes(before),
      // A snapshot of a layer bound to the landmass holds that fill as it was
      // against the land of the moment; if the land has moved since, putting
      // the pixels back puts the old coastline back with them. Such a layer is
      // rebuilt from its ops instead.
      undo() {
        restore(canvas, before);
        const i = layer.ops.indexOf(op); if (i >= 0) layer.ops.splice(i, 1);
        if (R.followsLand(layer)) { R.rebuildLayer(layer); R.compositeAll(); } else R.compositeAll(box);
        R.requestDraw();
      },
      redo() {
        draw(); layer.ops.push(op);
        if (R.followsLand(layer)) { R.rebuildLayer(layer); R.compositeAll(); } else R.compositeAll(box);
        R.requestDraw();
      },
    });
  }
  markDirty();
  scheduleAutosave();
  emit('layers');
}

/* ------------------------------------------------------- brush dynamics */

/* Width only, never opacity.
 *
 * Painting is mask-then-texture precisely so that overlapping parts of one
 * stroke do not darken each other at any opacity below 1. Varying the opacity
 * along a stroke would put that back, so the brush tapers and nothing else.
 *
 * The width is also never allowed above the size on the slider, which is what
 * lets strokeBox keep using it: a box drawn for `size` always reaches, so a
 * full rebuild lands where the live repaint did. */
const dyn = { last: null, speed: 0 };

function beginDynamics() { dyn.last = null; dyn.speed = 0; }

function dynamicWidth(toolId, size, pt, ev) {
  const mode = S(toolId, 'dynamics', 'pressure');
  if (mode === 'off') return size;
  const amount = S(toolId, 'dynAmount', 0.6);
  let f = 1;
  if (mode === 'pressure') {
    // A mouse reports a flat 0.5 however hard it is pressed, so there is
    // nothing to read from it. Only a pen has anything to say here.
    if (!ev || ev.pointerType !== 'pen') return size;
    f = clamp(ev.pressure, 0, 1);
  } else {
    const now = ev && ev.timeStamp != null ? ev.timeStamp : performance.now();
    if (dyn.last) {
      const dt = Math.max(1, now - dyn.last.t);
      const v = Math.hypot(pt.x - dyn.last.x, pt.y - dyn.last.y) / dt;
      // A running average: a raw per-event speed jitters enough to leave the
      // stroke visibly corrugated.
      dyn.speed = dyn.speed * 0.7 + v * 0.3;
    }
    dyn.last = { x: pt.x, y: pt.y, t: now };
    f = clamp(1 - dyn.speed / 1.6, 0.12, 1);
  }
  return size * (1 - amount + amount * f);
}

/** The two option rows every dynamic brush shares. */
function dynamicOptions(toolId) {
  return [
    { key: 'dynamics', type: 'select', label: 'Dynamics', value: S(toolId, 'dynamics', 'pressure'),
      options: [['off', 'Off'], ['pressure', 'Pen pressure'], ['speed', 'Speed']] },
    { key: 'dynAmount', type: 'range', label: 'Variation', min: 0, max: 1, step: 0.05,
      value: S(toolId, 'dynAmount', 0.6), percent: true },
  ];
}

function targetLayer(kinds) {
  const current = activeLayer();
  if (current && kinds.includes(current.kind) && !current.locked) return current;
  const found = app.doc.layers.find((l) => kinds.includes(l.kind) && !l.locked);
  return found || null;
}

function requireAsset(kind, layer) {
  const id = app.settings[kind === 'terrain' ? 'activeTexture' : 'activeStamp'];
  // Only a click in the picker decoded a texture, and a stroke laid down with
  // one not yet decoded fell back to flat grey -- while the op saved its name,
  // so the same map reopened textured. The texture remembered from the last
  // session, a preset's, and the dungeon's floor all reached here undecoded.
  // Start the decode now and rebuild the layer once it lands, as the Stamp
  // tool does for a variant.
  if (id && kind === 'terrain' && layer && !imageNow(id)) {
    warm([id]).then(() => {
      if (app.doc && app.doc.layers.includes(layer) && layer.ops.some((o) => o.tex === id)) {
        R.invalidate(layer);
      }
    });
  }
  return id || null;
}

/* --------------------------------------------------------------- the tools */

export const TOOLS = {};

function define(tool) { TOOLS[tool.id] = tool; return tool; }

define({
  id: 'brush',
  label: 'Terrain',
  icon: 'brush',
  assetKind: 'terrain',
  hint: 'Paint terrain. [ and ] change the size.',
  options: () => ([
    { key: 'size', type: 'range', label: 'Size', min: 4, max: 600, step: 1, value: S('brush', 'size', 90), suffix: 'px' },
    { key: 'hardness', type: 'range', label: 'Hardness', min: 0, max: 1, step: 0.01, value: S('brush', 'hardness', 0.55), percent: true },
    { key: 'opacity', type: 'range', label: 'Opacity', min: 0.02, max: 1, step: 0.01, value: S('brush', 'opacity', 1), percent: true },
    { key: 'texScale', type: 'range', label: 'Texture scale', min: 0.25, max: 3, step: 0.05, value: S('brush', 'texScale', 1), suffix: '×' },
    { key: 'blend', type: 'select', label: 'Blend', options: BLENDS, value: S('brush', 'blend', 'source-over') },
    ...dynamicOptions('brush'),
  ]),
  writesTo: ['raster'],
  down(pt, ev) {
    beginDynamics();
    const layer = targetLayer(['raster']);
    if (!layer) return toast('The terrain brush needs a paint layer — add one with + in the Layers panel', 'bad');
    const tex = requireAsset('terrain', layer);
    if (!tex) return toast('Pick a terrain texture first', 'bad');
    beginPaint(layer, {
      t: 'stroke', tex, scale: S('brush', 'texScale', 1),
      size: S('brush', 'size', 90), hardness: S('brush', 'hardness', 0.55),
      opacity: S('brush', 'opacity', 1), blend: S('brush', 'blend', 'source-over'),
      points: [pt], widths: [dynamicWidth('brush', S('brush', 'size', 90), pt, ev)],
    }, 'paint');
    paintLive();
  },
  move(pt, ev) {
    if (!live.active) return;
    // The op's size, not the slider's: [ and ] still work mid-drag, and a
    // width past op.size runs outside every box measured from it -- clipped
    // on screen, and on the land layer an undo that left ghost land behind.
    const size = live.op.size;
    pushPoint(pt, size, dynamicWidth('brush', size, pt, ev));
    paintLive();
  },
  up() { endPaint(); },
});

define({
  id: 'erase',
  label: 'Erase',
  icon: 'erase',
  assetKind: null,
  hint: 'Rub out paint on the selected layer.',
  options: () => ([
    { key: 'size', type: 'range', label: 'Size', min: 4, max: 600, step: 1, value: S('erase', 'size', 120), suffix: 'px' },
    { key: 'hardness', type: 'range', label: 'Hardness', min: 0, max: 1, step: 0.01, value: S('erase', 'hardness', 0.6), percent: true },
    { key: 'opacity', type: 'range', label: 'Strength', min: 0.05, max: 1, step: 0.01, value: S('erase', 'opacity', 1), percent: true },
    ...dynamicOptions('erase'),
  ]),
  writesTo: ['raster', 'land'],
  down(pt, ev) {
    beginDynamics();
    const layer = targetLayer(['raster', 'land']);
    if (!layer) return toast('Nothing to erase on this layer', 'bad');
    beginPaint(layer, {
      t: 'stroke', erase: true, size: S('erase', 'size', 120),
      hardness: S('erase', 'hardness', 0.6), opacity: S('erase', 'opacity', 1), points: [pt],
      widths: [dynamicWidth('erase', S('erase', 'size', 120), pt, ev)],
    }, layer.kind === 'land' ? 'mask' : 'paint');
    paintLive();
  },
  move(pt, ev) {
    if (!live.active) return;
    const size = live.op.size;                       // see the brush's move
    pushPoint(pt, size, dynamicWidth('erase', size, pt, ev));
    paintLive();
  },
  up() { endPaint(); },
});

define({
  id: 'land',
  label: 'Landmass',
  icon: 'land',
  assetKind: 'terrain',
  // The texture list under this tool sets the ground the whole continent is
  // made of, not a brush colour. Picking one used to look like it did nothing,
  // because the landmass brush paints a shape and the shape is filled from the
  // layer — so now the picker says what it is for and writes there directly.
  assetTarget: 'layer',
  assetLabel: 'Ground for this landmass',
  writesTo: ['land'],
  applyAsset(id) {
    const layer = app.doc.layers.find((l) => l.kind === 'land');
    if (!layer) return;
    layer.texture = id;
    warm([id]).then(() => { R.repaintLand(layer); markDirty(); scheduleAutosave(); });
  },
  currentAsset() {
    const layer = app.doc.layers.find((l) => l.kind === 'land');
    return layer ? layer.texture : null;
  },
  hint: 'Paint continents. The coastline and shallows are drawn for you.',
  actions: () => ([
    { label: 'Generate land…', id: 'generate-land', run: generateDialog },
  ]),
  options: () => ([
    { key: 'size', type: 'range', label: 'Size', min: 10, max: 900, step: 1, value: S('land', 'size', 260), suffix: 'px' },
    { key: 'hardness', type: 'range', label: 'Edge', min: 0, max: 1, step: 0.01, value: S('land', 'hardness', 0.85), percent: true },
    { key: 'erase', type: 'toggle', label: 'Carve sea instead', value: S('land', 'erase', false) },
    ...dynamicOptions('land'),
  ]),
  down(pt, ev) {
    beginDynamics();
    const layer = app.doc.layers.find((l) => l.kind === 'land');
    if (!layer) return toast('This map has no landmass layer', 'bad');
    if (layer.locked) return toast('The landmass layer is locked', 'bad');
    beginPaint(layer, {
      t: 'stroke', size: S('land', 'size', 260), hardness: S('land', 'hardness', 0.85),
      opacity: 1, erase: !!S('land', 'erase', false), points: [pt],
      widths: [dynamicWidth('land', S('land', 'size', 260), pt, ev)],
    }, 'mask');
    paintLive();
  },
  move(pt, ev) {
    if (!live.active) return;
    const size = live.op.size;                       // see the brush's move
    pushPoint(pt, size, dynamicWidth('land', size, pt, ev));
    paintLive();
  },
  up() { endPaint(); },
});

define({
  id: 'stamp',
  snaps: true,
  snapTo: 'centre',
  writesTo: ['objects'],
  label: 'Stamp',
  icon: 'stamp',
  assetKind: 'stamp',
  hint: 'Click to place a symbol, drag to scatter a row of them.',
  options: () => ([
    { key: 'scale', type: 'range', label: 'Size', min: 0.2, max: 6, step: 0.05, value: S('stamp', 'scale', 1), suffix: '×' },
    { key: 'spacing', type: 'range', label: 'Spacing', min: 6, max: 200, step: 1, value: S('stamp', 'spacing', 46), suffix: 'px' },
    { key: 'jitter', type: 'range', label: 'Scatter', min: 0, max: 2, step: 0.02, value: S('stamp', 'jitter', 0.35), percent: true },
    { key: 'sizeJitter', type: 'range', label: 'Size variation', min: 0, max: 1, step: 0.02, value: S('stamp', 'sizeJitter', 0.35), percent: true },
    { key: 'rotJitter', type: 'range', label: 'Tilt', min: 0, max: 0.6, step: 0.01, value: S('stamp', 'rotJitter', 0.06) },
    { key: 'flip', type: 'toggle', label: 'Mirror some', value: S('stamp', 'flip', true) },
    { key: 'useVariants', type: 'toggle', label: 'Mix the variants', value: S('stamp', 'useVariants', true) },
  ]),
  down(pt) {
    const layer = targetLayer(['objects']);
    if (!layer) return toast('This map has no objects layer', 'bad');
    const asset = requireAsset('stamp');
    if (!asset) return toast('Pick a stamp first', 'bad');
    const assets = S('stamp', 'useVariants', true) ? variantsOf(asset) : [asset];
    // invalidate, not requestDraw: renderObjects skips an asset imageNow has
    // not decoded, and the objects layer is built once at release -- so a
    // variant whose decode landed after pointerup was in project.json and
    // missing from the map until something else rebuilt that layer.
    warm(assets).then(() => { if (app.doc.layers.includes(layer)) R.invalidate(layer); });
    beginPaint(layer, {
      t: 'scatter', assets, points: [pt],
      size: 40 * S('stamp', 'scale', 1),
      spacing: S('stamp', 'spacing', 46),
      scale: S('stamp', 'scale', 1),
      jitter: S('stamp', 'jitter', 0.35),
      sizeJitter: S('stamp', 'sizeJitter', 0.35),
      rotJitter: S('stamp', 'rotJitter', 0.06),
      flip: S('stamp', 'flip', true),
      seed: (Math.random() * 4294967295) >>> 0,
    }, 'scatter');
    paintLive();
  },
  move(pt) { if (live.active) { pushPoint(pt, 8); paintLive(); } },
  up() { endPaint(); },
});

/** starter/pine, starter/pine-2, starter/pine-3 are the same symbol drawn three
 *  times. Scattering a mix of them is what stops a forest looking stencilled. */
function variantsOf(id) {
  const base = id.replace(/-\d+$/, '');
  const found = [];
  for (const key of library.byId.keys()) {
    if (key === base || key.startsWith(base + '-')) {
      const tail = key.slice(base.length);
      if (tail === '' || /^-\d+$/.test(tail)) found.push(key);
    }
  }
  return found.length ? found : [id];
}

define({
  id: 'scatter',
  label: 'Scatter',
  icon: 'scatter',
  assetKind: 'terrain',
  writesTo: ['raster'],
  hint: 'Dabs of texture instead of a solid stroke — for broken ground, scrub, gravel.',
  options: () => ([
    { key: 'size', type: 'range', label: 'Size', min: 8, max: 500, step: 1, value: S('scatter', 'size', 120), suffix: 'px' },
    { key: 'density', type: 'range', label: 'Density', min: 1, max: 12, step: 1, value: S('scatter', 'density', 3) },
    { key: 'spacing', type: 'range', label: 'Spacing', min: 0.05, max: 2, step: 0.05, value: S('scatter', 'spacing', 0.45), percent: true },
    { key: 'jitter', type: 'range', label: 'Spread', min: 0, max: 1.6, step: 0.02, value: S('scatter', 'jitter', 0.7), percent: true },
    { key: 'sizeJitter', type: 'range', label: 'Dab variation', min: 0, max: 1, step: 0.02, value: S('scatter', 'sizeJitter', 0.5), percent: true },
    { key: 'opacity', type: 'range', label: 'Opacity', min: 0.05, max: 1, step: 0.01, value: S('scatter', 'opacity', 0.85), percent: true },
    { key: 'texScale', type: 'range', label: 'Texture scale', min: 0.25, max: 3, step: 0.05, value: S('scatter', 'texScale', 1), suffix: '×' },
  ]),
  down(pt) {
    const layer = targetLayer(['raster']);
    if (!layer) return toast('The scatter brush needs a paint layer', 'bad');
    const tex = requireAsset('terrain', layer);
    if (!tex) return toast('Pick a terrain texture first', 'bad');
    beginPaint(layer, {
      t: 'stroke', mode: 'dabs', tex, scale: S('scatter', 'texScale', 1),
      size: S('scatter', 'size', 120), density: S('scatter', 'density', 3),
      spacing: S('scatter', 'spacing', 0.45), jitter: S('scatter', 'jitter', 0.7),
      sizeJitter: S('scatter', 'sizeJitter', 0.5), hardness: 0.5,
      opacity: S('scatter', 'opacity', 0.85),
      seed: (Math.random() * 4294967295) >>> 0, points: [pt],
    }, 'paint');
    paintLive();
  },
  move(pt) { if (live.active) { pushPoint(pt, S('scatter', 'size', 120) * 0.25); paintLive(); } },
  up() { endPaint(); },
});

define({
  id: 'soften',
  label: 'Soften',
  icon: 'soften',
  assetKind: null,
  writesTo: ['raster'],
  hint: 'Blur what is already there — for feathering a hard edge between two grounds.',
  options: () => ([
    { key: 'size', type: 'range', label: 'Size', min: 8, max: 400, step: 1, value: S('soften', 'size', 140), suffix: 'px' },
    { key: 'strength', type: 'range', label: 'Strength', min: 0.05, max: 1, step: 0.01, value: S('soften', 'strength', 0.5), percent: true },
  ]),
  down(pt) {
    const layer = targetLayer(['raster']);
    if (!layer) return toast('The soften brush needs a paint layer', 'bad');
    beginPaint(layer, {
      t: 'soften', size: S('soften', 'size', 140),
      strength: S('soften', 'strength', 0.5), points: [pt],
    }, 'soften');
    paintLive();
  },
  move(pt) { if (live.active) { pushPoint(pt, S('soften', 'size', 140)); paintLive(); } },
  up() { endPaint(); },
});

define({
  id: 'fill',
  wantsHover: true,
  label: 'Fill',
  icon: 'fill',
  assetKind: 'terrain',
  writesTo: ['raster'],
  hint: 'Flood a whole region with one texture. "Inside the landmass" tracks the coast if you redraw it.',
  options: () => ([
    { key: 'region', type: 'select', label: 'Region', value: S('fill', 'region', 'land'),
      options: [['land', 'Inside the landmass'], ['sea', 'Outside the landmass'],
                ['all', 'The whole layer'], ['poly', 'An outline I draw']] },
    { key: 'opacity', type: 'range', label: 'Opacity', min: 0.05, max: 1, step: 0.01, value: S('fill', 'opacity', 1), percent: true },
    { key: 'feather', type: 'range', label: 'Feather', min: 0, max: 1, step: 0.01, value: S('fill', 'feather', 0.1), percent: true },
    { key: 'texScale', type: 'range', label: 'Texture scale', min: 0.25, max: 3, step: 0.05, value: S('fill', 'texScale', 1), suffix: '×' },
    { key: 'blend', type: 'select', label: 'Blend', options: BLENDS, value: S('fill', 'blend', 'source-over') },
  ]),
  state: { points: [] },
  down(pt, ev) {
    const region = S('fill', 'region', 'land');
    if (region === 'poly') {
      if (ev.detail >= 2) return this.finish();
      this.state.points.push(pt);
      R.requestDraw();
      return;
    }
    this.commit(region, []);
  },
  move(pt) { this.state.hover = pt; if (this.state.points.length) R.requestDraw(); },
  up() {},
  key(ev) {
    if (!this.state.points.length) return false;
    if (ev.key === 'Enter') { this.finish(); return true; }
    if (ev.key === 'Escape') { this.state.points = []; R.requestDraw(); return true; }
    if (ev.key === 'Backspace') { this.state.points.pop(); R.requestDraw(); return true; }
    return false;
  },
  finish() {
    const pts = this.state.points;
    this.state.points = [];
    if (pts.length >= 3) this.commit('poly', pts);
    R.requestDraw();
  },
  commit(region, points) {
    const layer = targetLayer(['raster']);
    if (!layer) return toast('The fill tool needs a paint layer', 'bad');
    const tex = requireAsset('terrain', layer);
    if (!tex) return toast('Pick a terrain texture first', 'bad');
    const op = {
      t: 'stroke', mode: 'shape', shape: region, tex,
      scale: S('fill', 'texScale', 1), opacity: S('fill', 'opacity', 1),
      blend: S('fill', 'blend', 'source-over'),
      hardness: 1 - S('fill', 'feather', 0.1), size: 0, points,
    };
    const canvas = R.canvasFor(layer);
    const box = R.opBox(op);
    const before = snapshot(canvas, box);
    R.applyStroke(canvas.getContext('2d'), op, box);
    layer.ops.push(op);
    R.compositeAll(box); R.requestDraw();
    pushEntry({
      label: 'Fill',
      bytes: snapBytes(before),
      undo() {
        restore(canvas, before);
        const i = layer.ops.indexOf(op); if (i >= 0) layer.ops.splice(i, 1);
        R.compositeAll(box); R.requestDraw();
      },
      redo() {
        R.applyStroke(canvas.getContext('2d'), op, box);
        layer.ops.push(op);
        R.compositeAll(box); R.requestDraw();
      },
    });
    markDirty(); scheduleAutosave(); emit('layers');
  },
  overlay(ctx) {
    const pts = this.state.points;
    if (!pts.length) return;
    const all = this.state.hover ? pts.concat([this.state.hover]) : pts;
    ctx.save();
    ctx.beginPath();
    all.forEach((pt, i) => {
      const sp = R.mapToScreen(pt.x, pt.y);
      if (i === 0) ctx.moveTo(sp.x, sp.y); else ctx.lineTo(sp.x, sp.y);
    });
    ctx.closePath();
    ctx.fillStyle = 'rgba(217,164,65,.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(217,164,65,.95)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.restore();
  },
});

define({
  id: 'shape',
  snaps: true,
  wantsHover: true,
  label: 'Shape',
  icon: 'shape',
  assetKind: 'terrain',
  writesTo: ['raster'],
  hint: 'Drag out a rectangle or an ellipse of texture. Hold Shift to keep it square.',
  options: () => ([
    { key: 'shape', type: 'select', label: 'Shape', value: S('shape', 'shape', 'rect'),
      options: [['rect', 'Rectangle'], ['ellipse', 'Ellipse']] },
    { key: 'feather', type: 'range', label: 'Feather', min: 0, max: 1, step: 0.01, value: S('shape', 'feather', 0.06), percent: true },
    { key: 'opacity', type: 'range', label: 'Opacity', min: 0.05, max: 1, step: 0.01, value: S('shape', 'opacity', 1), percent: true },
    { key: 'texScale', type: 'range', label: 'Texture scale', min: 0.25, max: 3, step: 0.05, value: S('shape', 'texScale', 1), suffix: '×' },
    { key: 'blend', type: 'select', label: 'Blend', options: BLENDS, value: S('shape', 'blend', 'source-over') },
  ]),
  down(pt) {
    const layer = targetLayer(['raster']);
    if (!layer) return toast('The shape tool needs a paint layer', 'bad');
    const tex = requireAsset('terrain', layer);
    if (!tex) return toast('Pick a terrain texture first', 'bad');
    beginPaint(layer, {
      t: 'stroke', mode: 'shape', shape: S('shape', 'shape', 'rect'), tex,
      scale: S('shape', 'texScale', 1), opacity: S('shape', 'opacity', 1),
      blend: S('shape', 'blend', 'source-over'),
      hardness: 1 - S('shape', 'feather', 0.06), size: 0,
      points: [pt, pt],
    }, 'shape');
  },
  move(pt, ev) {
    if (!live.active) return;
    const a = live.op.points[0];
    let b = { x: pt.x, y: pt.y };
    if (ev && ev.shiftKey) {
      const d = Math.max(Math.abs(pt.x - a.x), Math.abs(pt.y - a.y));
      b = { x: a.x + Math.sign(pt.x - a.x) * d, y: a.y + Math.sign(pt.y - a.y) * d };
    }
    live.op.points[1] = b;
    paintLive();
  },
  up() {
    // down() seeds both corners at the same point, so a click with no drag
    // reaches endPaint with two points and a zero-area shape: it drew
    // nothing, but it pushed a "Fill" step that undid nothing, evicted a
    // real step off the 32-slot stack and marked the document dirty.
    const p = live.active && live.op.points;
    if (p && Math.abs(p[1].x - p[0].x) < 0.5 && Math.abs(p[1].y - p[0].y) < 0.5) {
      live.op.points = [];
    }
    endPaint();
  },
});

// A battle map starts without a paths layer, and fences and hedges are why
// one would want it, so the refusal says where to get one -- or, when there
// is one and it is locked, says that instead.
function noPaths() {
  return app.doc.layers.some((l) => l.kind === 'paths')
    ? 'The paths layer is locked'
    : 'This map has no paths layer to draw on -- add one with + in the Layers panel';
}

/** The kind the Path tool draws: a remembered setting naming a kind this
 *  build does not have (an older or newer copy's) falls back to a river
 *  rather than drawing nothing. */
function pathStyle() {
  const style = S('path', 'style', 'river');
  return PATH_PRESETS[style] ? style : 'river';
}

define({
  id: 'path',
  snaps: true,
  wantsHover: true,
  writesTo: ['paths'],
  label: 'Path',
  icon: 'path',
  assetKind: null,
  hint: 'Click along the route. Enter or double-click finishes it, Esc cancels.',
  actions: () => ([
    { label: 'Generate rivers\u2026', id: 'generate-rivers', run: riversDialog },
  ]),
  options() {
    // Colour and width are remembered per kind: a road should not inherit the
    // blue you last picked for a river.
    const style = pathStyle();
    const preset = PATH_PRESETS[style];
    return [
      { key: 'style', type: 'select', label: 'Kind', value: style, rerender: true,
        options: Object.keys(PATH_PRESETS).map((id) => [id, R.PATH_STYLES[id].label]) },
      { key: 'width_' + style, type: 'range', label: 'Width', min: 1, max: R.pathWidthMax(style), step: 0.5,
        value: S('path', 'width_' + style, preset.width), suffix: 'px' },
      { key: 'color_' + style, type: 'color', label: 'Colour',
        value: S('path', 'color_' + style, preset.color) },
      // Field boundaries turn corners; rivers and cliffs do not.
      { key: 'sharp_' + style, type: 'toggle', label: 'Sharp corners',
        value: !!S('path', 'sharp_' + style, !!preset.sharp) },
      // Only the kinds that could stand in a torch's way offer it.
      ...(R.PATH_STYLES[style].barrier === undefined ? [] : [
        { key: 'blocks_' + style, type: 'toggle', label: 'Blocks light and sight',
          value: !!S('path', 'blocks_' + style, R.PATH_STYLES[style].barrier) }]),
      // In wall widths rather than pixels, so a thicker wall keeps its
      // proportions; 0 is towers at the ends and corners only.
      ...(R.PATH_STYLES[style].towered ? [
        { key: 'towers_' + style, type: 'range', label: 'Towers every', min: 0, max: 30, step: 1,
          value: S('path', 'towers_' + style, preset.towers), suffix: ' widths' }] : []),
    ];
  },
  state: { points: [] },
  down(pt, ev) {
    const layer = targetLayer(['paths']);
    if (!layer) return toast(noPaths(), 'bad');
    if (ev.detail >= 2) return this.finish();
    this.state.points.push(pt);
    R.requestDraw();
  },
  move(pt) { this.state.hover = pt; if (this.state.points.length) R.requestDraw(); },
  up() {},
  key(ev) {
    if (ev.key === 'Enter') { this.finish(); return true; }
    if (ev.key === 'Escape') { this.state.points = []; R.requestDraw(); return true; }
    if (ev.key === 'Backspace' && this.state.points.length) { this.state.points.pop(); R.requestDraw(); return true; }
    return false;
  },
  finish() {
    const pts = this.state.points;
    this.state.points = [];
    if (pts.length < 2) { R.requestDraw(); return; }
    // targetLayer skips a locked layer, so locking the paths layer part way
    // through a route threw here rather than saying so. wall.finish has had
    // this guard all along.
    const layer = targetLayer(['paths']);
    if (!layer) { R.requestDraw(); return toast(noPaths(), 'bad'); }
    const style = pathStyle();
    const preset = PATH_PRESETS[style];
    const item = {
      id: uid('p'), style,
      width: S('path', 'width_' + style, preset.width),
      color: S('path', 'color_' + style, preset.color),
      points: pts,
    };
    // Only when set, so a curved path is written exactly as it always was.
    if (S('path', 'sharp_' + style, !!preset.sharp)) item.sharp = true;
    // Likewise, and only for a kind that can: see R.pathBlocks.
    if (R.PATH_STYLES[style].barrier !== undefined
        && S('path', 'blocks_' + style, R.PATH_STYLES[style].barrier)) item.blocks = true;
    if (R.PATH_STYLES[style].towered) item.towers = S('path', 'towers_' + style, preset.towers);
    const before = layer.ops.slice();
    layer.ops.push(item);
    R.invalidate(layer);
    // Emitted both ways: a road coming or going changes which boxes the
    // Map panel's Going section offers.
    pushEntry({
      label: 'Path',
      undo() { layer.ops = before.slice(); R.invalidate(layer); emit('layers'); },
      redo() { layer.ops = before.concat([item]); R.invalidate(layer); emit('layers'); },
    });
    markDirty(); scheduleAutosave(); emit('layers');
  },
  overlay(ctx) {
    const pts = this.state.points;
    if (!pts.length) return;
    const all = this.state.hover ? pts.concat([this.state.hover]) : pts;
    ctx.save();
    ctx.beginPath();
    all.forEach((p, i) => {
      const s = R.mapToScreen(p.x, p.y);
      if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
    });
    ctx.strokeStyle = 'rgba(217,164,65,.95)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const p of pts) {
      const s = R.mapToScreen(p.x, p.y);
      ctx.beginPath();
      ctx.arc(s.x, s.y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#d9a441';
      ctx.fill();
    }
    ctx.restore();
  },
});

/* ------------------------------------------------------------------ lights */

/* Radii are set in whatever the map measures in, because that is how every
   rulebook describes a light source and how anyone running an encounter
   thinks. The document stores pixels, like all other geometry. */
const LIGHT_PRESETS = {
  candle:   { label: 'Candle',        bright: 5,  dim: 10,  color: '#ffd9a0', intensity: 0.8 },
  torch:    { label: 'Torch',         bright: 20, dim: 40,  color: '#ffb663', intensity: 1 },
  lantern:  { label: 'Hooded lantern', bright: 30, dim: 60, color: '#ffd9a0', intensity: 1 },
  spell:    { label: 'Light spell',   bright: 20, dim: 40,  color: '#e8f0ff', intensity: 1 },
  fire:     { label: 'Campfire',      bright: 20, dim: 40,  color: '#ff8a3c', intensity: 1 },
  daylight: { label: 'Daylight',      bright: 60, dim: 120, color: '#fff6e0', intensity: 1 },
};

/** Pixels per map unit — a foot, a mile, whatever the scale says. */
export function unitPx(doc = app.doc) {
  const scale = (doc && doc.scale) || {};
  return gridStepPx(doc) / (scale.perCell || 1);
}

const unitName = () => ((app.doc && app.doc.scale && app.doc.scale.unit) || 'units');

/* ----------------------------------------------------------- region tool */

/* Territories: click the border out, name it, and it is shaded and outlined.
 * It shares the path tool's click-to-place behaviour deliberately -- the two
 * are the same gesture and having them differ would be gratuitous. */

const REGION_PALETTE = [
  ['#8a3b3b', 'Crimson'], ['#3f6b8a', 'Slate blue'], ['#5c7a44', 'Moss'],
  ['#8a6a2f', 'Ochre'],   ['#6b4a7a', 'Heather'],    ['#3f7a72', 'Verdigris'],
];

define({
  id: 'region',
  label: 'Region',
  icon: 'region',
  assetKind: null,
  snaps: true,
  snapTo: 'corner',
  wantsHover: true,
  writesTo: ['regions'],
  hint: 'Click round the border of a territory. Enter or double-click closes it, Esc cancels.',
  options: () => ([
    { key: 'color', type: 'select', label: 'Colour', value: S('region', 'color', R.REGION_DEFAULTS.color),
      options: REGION_PALETTE },
    { key: 'custom', type: 'color', label: 'Or pick one', value: S('region', 'custom', R.REGION_DEFAULTS.color) },
    { key: 'opacity', type: 'range', label: 'Fill', min: 0, max: 0.8, step: 0.02,
      value: S('region', 'opacity', R.REGION_DEFAULTS.opacity), percent: true },
    { key: 'border', type: 'select', label: 'Border', value: S('region', 'border', R.REGION_DEFAULTS.border),
      options: Object.keys(R.REGION_BORDERS).map((k) => [k, R.REGION_BORDERS[k].label]) },
    { key: 'width', type: 'range', label: 'Border width', min: 1, max: 14, step: 0.5,
      value: S('region', 'width', R.REGION_DEFAULTS.width), suffix: 'px' },
  ]),
  // The palette menu and the colour picker are two ways to say one thing, so
  // whichever was touched last wins. The old rule -- the picker wins unless
  // it holds exactly the default crimson -- made the menu dead for good the
  // first time anyone picked a custom colour.
  onOption(key, value) {
    setToolSetting('region', key, value);
    if (key === 'color' || key === 'custom') setToolSetting('region', 'colorFrom', key);
  },
  state: { points: [] },
  down(pt, ev) {
    const layer = targetLayer(['regions']);
    if (!layer) return toast('This map has no regions layer', 'bad');
    if (ev.detail >= 2) return this.finish();
    this.state.points.push(pt);
    R.requestDraw();
  },
  move(pt) { this.state.hover = pt; if (this.state.points.length) R.requestDraw(); },
  up() {},
  key(ev) {
    if (ev.key === 'Enter') { this.finish(); return true; }
    if (ev.key === 'Escape') { this.state.points = []; R.requestDraw(); return true; }
    if (ev.key === 'Backspace' && this.state.points.length) { this.state.points.pop(); R.requestDraw(); return true; }
    return false;
  },
  async finish() {
    const pts = this.state.points;
    this.state.points = [];
    R.requestDraw();
    // Two points enclose nothing, and a region with no area is a border with
    // a name on it -- which is what the path tool's Border style is for.
    if (pts.length < 3) return;
    const layer = targetLayer(['regions']);
    if (!layer) return toast('This map has no regions layer', 'bad');
    const name = await askForRegionName();
    if (name === null) return;                       // cancelled, not unnamed
    const item = {
      id: uid('rg'), name, points: pts,
      color: regionColour(),
      opacity: S('region', 'opacity', R.REGION_DEFAULTS.opacity),
      border: S('region', 'border', R.REGION_DEFAULTS.border),
      width: S('region', 'width', R.REGION_DEFAULTS.width),
    };
    const before = layer.ops.slice();
    layer.ops.push(item);
    R.invalidate(layer);
    pushEntry({
      label: 'Region',
      bytes: 0,
      undo() { layer.ops = before.slice(); R.invalidate(layer); },
      redo() { layer.ops = before.concat([item]); R.invalidate(layer); },
    });
    markDirty(); scheduleAutosave(); emit('layers');
  },
  overlay(ctx) {
    const pts = this.state.points;
    if (!pts.length) return;
    const all = this.state.hover ? pts.concat([this.state.hover]) : pts;
    ctx.save();
    // The outline is closed in the preview as well, because what is being
    // drawn is an area: an open polyline would say the wrong thing about it.
    ctx.beginPath();
    all.forEach((p, i) => {
      const s = R.mapToScreen(p.x, p.y);
      if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
    });
    if (all.length > 2) ctx.closePath();
    ctx.fillStyle = 'rgba(217,164,65,.12)';
    if (all.length > 2) ctx.fill();
    ctx.strokeStyle = 'rgba(217,164,65,.95)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const p of pts) {
      const s = R.mapToScreen(p.x, p.y);
      ctx.beginPath();
      ctx.arc(s.x, s.y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#d9a441';
      ctx.fill();
    }
    ctx.restore();
  },
});

/** An unnamed region is a perfectly reasonable thing to want, so an empty box
 *  is accepted and only Cancel abandons the outline. */
function regionColour() {
  const custom = S('region', 'custom', R.REGION_DEFAULTS.color);
  const picked = S('region', 'color', R.REGION_DEFAULTS.color);
  const from = toolSetting('region', 'colorFrom', null);
  if (from === 'custom') return custom;
  if (from === 'color') return picked;
  // Settings saved before colorFrom existed keep the rule they were made under.
  return custom !== R.REGION_DEFAULTS.color ? custom : picked;
}

async function askForRegionName() {
  const input = el('input', { type: 'text', placeholder: 'Kingdom, duchy, wood...', value: takePendingName() });
  let name = null;
  await modal({
    title: 'Name this region',
    body: el('div', {}, [
      el('div', { class: 'field' }, [el('label', { text: 'Name' }), input]),
      el('p', { class: 'muted', text: 'Leave it empty for an area with no name on it.' }),
      nameChooser({ kind: 'region', onPick: (n) => { input.value = n; input.focus(); } }),
    ]),
    buttons: [
      { label: 'Cancel' },
      { label: 'Add region', class: 'btn-primary', onClick: () => { name = input.value.trim(); } },
    ],
  });
  return name;
}

define({
  id: 'light',
  label: 'Light',
  icon: 'light',
  assetKind: null,
  writesTo: ['lights'],
  snaps: true,
  snapTo: 'centre',
  wantsHover: true,
  hint: 'Click to drop a light. Drag to aim a shuttered one. Walls cast the shadows.',
  options: () => {
    const preset = S('light', 'preset', 'torch');
    return [
      { key: 'preset', type: 'select', label: 'Source', value: preset, rerender: true,
        options: Object.entries(LIGHT_PRESETS).map(([id, k]) => [id, k.label]).concat([['custom', 'Custom']]) },
      // These three flip the Source menu to "Custom", and a rerender rebuilds
      // the panel -- so they have to fire on release. Without `commit` the
      // first pixel of a drag destroyed the slider being dragged.
      { key: 'bright', type: 'range', label: 'Bright', min: 1, max: 200, step: 1,
        value: S('light', 'bright', 20), suffix: unitName(), rerender: true, commit: true },
      { key: 'dim', type: 'range', label: 'Dim', min: 1, max: 400, step: 1,
        value: S('light', 'dim', 40), suffix: unitName(), rerender: true, commit: true },
      { key: 'color', type: 'color', label: 'Colour', value: S('light', 'color', '#ffb663'),
        rerender: true, commit: true },
      { key: 'intensity', type: 'range', label: 'Intensity', min: 0.1, max: 1, step: 0.02,
        value: S('light', 'intensity', 1), percent: true },
      { key: 'cone', type: 'range', label: 'Spread', min: 15, max: 360, step: 5,
        value: S('light', 'cone', 360), suffix: '°' },
      // Not one of the preset's fields, so it never flips Source to Custom: a
      // torch in a high sconce is still a torch.
      { key: 'height', type: 'range', label: 'Hung this high', min: 0, max: 60, step: 1,
        value: S('light', 'height', 0), suffix: unitName() },
    ];
  },
  onOption(key, value) {
    setToolSetting('light', key, value);
    if (key === 'preset') {
      const k = LIGHT_PRESETS[value];
      if (k) for (const f of ['bright', 'dim', 'color', 'intensity']) setToolSetting('light', f, k[f]);
    } else if (['bright', 'dim', 'color'].includes(key)) {
      // Editing a number by hand means this is no longer a torch. Saying so is
      // kinder than leaving the menu claiming otherwise.
      setToolSetting('light', 'preset', 'custom');
    }
  },
  state: { placing: null, hover: null },
  down(pt, ev, layer) {
    const target = layer && layer.kind === 'lights' ? layer : targetLayer(['lights']);
    if (!target) return toast('This map has no lighting layer — start a battle map, or add one', 'bad');
    const px = unitPx();
    this.state.placing = {
      layer: target,
      op: {
        id: uid('o'), t: 'light',
        x: pt.x, y: pt.y,
        bright: Math.max(1, S('light', 'bright', 20) * px),
        dim: Math.max(1, S('light', 'dim', 40) * px),
        color: S('light', 'color', '#ffb663'),
        intensity: S('light', 'intensity', 1),
        cone: S('light', 'cone', 360),
        angle: 0,
      },
    };
    // Only written when it is off the floor, so a map that never hangs a
    // light saves the same JSON it always did.
    const height = R.lightHeight({ height: S('light', 'height', 0) });
    if (height > 0) this.state.placing.op.height = height;
    R.requestDraw();
  },
  move(pt) {
    this.state.hover = pt;
    const placing = this.state.placing;
    if (placing) {
      const dx = pt.x - placing.op.x, dy = pt.y - placing.op.y;
      // Aiming only kicks in past a few pixels, so an ordinary click does not
      // pick up a random facing from the hand wobbling on the mouse button.
      if (Math.hypot(dx, dy) > 8) placing.op.angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    }
    R.requestDraw();
  },
  up() {
    const placing = this.state.placing;
    if (!placing) return;
    this.state.placing = null;
    const { layer, op } = placing;
    const before = layer.ops.slice();
    const wasAmbient = layer.ambient;
    // Tested on the op list, not on the ambient value: someone who pulls
    // Darkness to nought to look at the art underneath had the map snap back
    // to night on the very next light they placed.
    const isFirst = !before.length;
    const wasVisible = layer.visible;
    const after = before.concat([op]);
    // A light on a map with no darkness does nothing at all. Rather than leave
    // someone hunting for the slider that makes their first light work, the
    // first one turns the night on — and undo puts it back.
    const apply = () => {
      layer.ops = after.slice();
      if (isFirst && !wasAmbient) layer.ambient = 0.8;
      layer.visible = true;
      R.invalidate(layer);
      emit('layers');
    };
    apply();
    pushEntry({
      label: 'Light',
      bytes: 0,
      undo() {
        layer.ops = before.slice();
        layer.ambient = wasAmbient;
        // apply() turns the layer on; undo has to turn it back off, or undoing
        // the first light leaves the map in darkness it was never put into.
        layer.visible = wasVisible;
        R.invalidate(layer);
        emit('layers');
      },
      redo: apply,
    });
    markDirty();
    scheduleAutosave();
  },
  overlay(ctx) {
    const layer = targetLayer(['lights']);
    if (!layer) return;
    const placing = this.state.placing;
    ctx.save();
    // Every light on the map, marked, because a light is otherwise only
    // visible by the hole it makes and you cannot click what you cannot find.
    for (const op of layer.ops) {
      const s = R.mapToScreen(op.x, op.y);
      ctx.beginPath();
      ctx.arc(s.x, s.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = op.on === false ? 'rgba(120,130,150,.7)' : (op.color || '#ffb663');
      ctx.fill();
      ctx.strokeStyle = 'rgba(10,12,16,.85)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // A hung light shadows differently from one on the floor and looks the
      // same from above, so the height is written beside the ones that have it.
      const up = R.lightHeight(op);
      if (up > 0) heightTag(ctx, s, up);
    }
    const preview = placing ? placing.op : null;
    if (preview) drawLightPreview(ctx, preview);
    ctx.restore();
  },
});

/** "10 ft up" beside a light's marker, on a dark tab so it reads over any
 *  floor and any darkness. */
function heightTag(ctx, s, up) {
  const text = (Math.round(up * 10) / 10) + ' ' + unitName() + ' up';
  ctx.save();
  ctx.font = '600 11px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 8;
  ctx.fillStyle = 'rgba(10,12,16,.78)';
  ctx.fillRect(s.x + 8, s.y - 8, w, 16);
  ctx.fillStyle = '#f2e6c8';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, s.x + 12, s.y);
  ctx.restore();
}

/** The reach of the light being placed, so its size is chosen against the map
 *  rather than against a number in a panel. */
function drawLightPreview(ctx, op) {
  const s = R.mapToScreen(op.x, op.y);
  const zoom = R.view.zoom;
  ctx.save();
  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = op.color || '#ffb663';
  for (const r of [op.bright, op.dim]) {
    ctx.beginPath();
    ctx.lineWidth = r === op.bright ? 1.6 : 1;
    ctx.arc(s.x, s.y, r * zoom, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  if (op.cone < 360) {
    const facing = (op.angle * Math.PI) / 180;
    const half = ((op.cone * Math.PI) / 180) / 2;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.arc(s.x, s.y, op.dim * zoom, facing - half, facing + half);
    ctx.closePath();
    ctx.fillStyle = 'rgba(217,164,65,.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(217,164,65,.7)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

define({
  id: 'wall',
  snaps: true,
  wantsHover: true,
  label: 'Wall',
  icon: 'wall',
  assetKind: null,
  writesTo: ['walls'],
  hint: 'Click along a run of wall; Enter finishes it, Esc cancels. Snapping keeps it on the grid.',
  actions: () => ([
    { label: 'Generate dungeon…', id: 'generate-dungeon', run: dungeonDialog },
  ]),
  options: () => ([
    { key: 'kind', type: 'select', label: 'Kind', value: S('wall', 'kind', 'wall'),
      options: [['wall', 'Wall'], ['door', 'Door'], ['secret', 'Secret door'], ['window', 'Window']] },
    { key: 'thickness', type: 'range', label: 'Thickness', min: 2, max: 20, step: 0.5,
      value: S('wall', 'thickness', 7), suffix: 'px' },
  ]),
  state: { points: [] },
  down(pt, ev) {
    const layer = targetLayer(['walls']);
    if (!layer) return toast('This map has no walls layer — start a battle map, or add one', 'bad');
    if (ev && ev.detail >= 2) return this.finish();
    this.state.points.push(pt);
    // a door or a window is one segment: two clicks and it is placed
    if (S('wall', 'kind', 'wall') !== 'wall' && this.state.points.length === 2) this.finish();
    R.requestDraw();
  },
  move(pt) { this.state.hover = pt; if (this.state.points.length) R.requestDraw(); },
  up() {},
  key(ev) {
    if (!this.state.points.length) return false;
    if (ev.key === 'Enter') { this.finish(); return true; }
    if (ev.key === 'Escape') { this.state.points = []; R.requestDraw(); return true; }
    if (ev.key === 'Backspace') { this.state.points.pop(); R.requestDraw(); return true; }
    return false;
  },
  finish() {
    const pts = this.state.points;
    this.state.points = [];
    if (pts.length < 2) { R.requestDraw(); return; }
    const layer = targetLayer(['walls']);
    if (!layer) return;
    const item = { id: uid('w'), kind: S('wall', 'kind', 'wall'), points: pts };
    const before = layer.ops.slice();
    // Thickness is a property of the whole layer, so drawing one wall restyles
    // every wall already on it. The undo entry has to carry it, or undoing the
    // new wall leaves the old ones at a thickness nothing can put back.
    const thickBefore = layer.thickness;
    const thickAfter = S('wall', 'thickness', 7);
    layer.thickness = thickAfter;
    layer.ops.push(item);
    R.invalidate(layer);
    pushEntry({
      label: 'Wall',
      undo() { layer.ops = before.slice(); layer.thickness = thickBefore; R.invalidate(layer); },
      redo() { layer.ops = before.concat([item]); layer.thickness = thickAfter; R.invalidate(layer); },
    });
    markDirty(); scheduleAutosave(); emit('layers');
  },
  overlay(ctx) {
    const pts = this.state.points;
    if (!pts.length) return;
    const all = this.state.hover ? pts.concat([this.state.hover]) : pts;
    ctx.save();
    ctx.beginPath();
    all.forEach((pt, i) => {
      const sp = R.mapToScreen(pt.x, pt.y);
      if (i === 0) ctx.moveTo(sp.x, sp.y); else ctx.lineTo(sp.x, sp.y);
    });
    ctx.strokeStyle = 'rgba(217,164,65,.95)';
    ctx.lineWidth = 2;
    ctx.stroke();
    for (const pt of pts) {
      const sp = R.mapToScreen(pt.x, pt.y);
      ctx.fillStyle = '#d9a441';
      ctx.fillRect(sp.x - 3, sp.y - 3, 6, 6);
    }
    ctx.restore();
  },
});

define({
  id: 'room',
  // A door goes on the wall edge nearest the pointer, and a pointer snapped
  // to a corner is equally near two of them.
  get snaps() { return S('room', 'mode', 'add') !== 'door'; },
  snapTo: 'corner',
  wantsHover: true,
  label: 'Room',
  icon: 'room',
  assetKind: 'terrain',
  writesTo: ['walls'],
  hint: 'Drag out a room: a floor with walls round it. Rooms that touch become one. Door mode puts a door in a room\'s wall.',
  options: () => ([
    { key: 'mode', type: 'select', label: 'Mode', value: S('room', 'mode', 'add'), rerender: true,
      options: [['add', 'Add a room'], ['remove', 'Carve back to rock'], ['door', 'Put in a door']] },
  ].concat(S('room', 'mode', 'add') === 'door' ? [
    { key: 'doorKind', type: 'select', label: 'Door', value: S('room', 'doorKind', 'door'),
      options: [['door', 'Door'], ['secret', 'Secret door'], ['window', 'Window']] },
  ] : [
    // Read when a room is drawn or carved, and applied to the whole outline:
    // the shade is the rock round every room, not something one room has.
    { key: 'shade', type: 'toggle', label: 'Shade the rock', value: S('room', 'shade', false) },
  ])),
  state: { from: null },
  // The room tool needs the square grid and both layers; this says which is
  // missing, or returns what it works on.
  where() {
    const doc = app.doc;
    const f = roomFrame(doc);
    if (!f) { toast('Rooms are laid out on a square grid; this map has a hex grid', 'bad'); return null; }
    const walls = targetLayer(['walls']);
    if (!walls) { toast('This map has no walls layer — start a battle map, or add one', 'bad'); return null; }
    const paint = roomPaintLayer(doc);
    if (!paint) { toast('The room tool needs a paint layer for the floor', 'bad'); return null; }
    if (paint.locked) { toast('The rooms\' paint layer, ' + paint.name + ', is locked', 'bad'); return null; }
    return { doc, f, walls, paint };
  },
  down(pt) {
    if (S('room', 'mode', 'add') === 'door') { this.door(pt); return; }
    this.state.from = pt;
    this.state.hover = pt;
  },
  move(pt) { this.state.hover = pt; R.requestDraw(); },
  up(pt) {
    const from = this.state.from;
    this.state.from = null;
    R.requestDraw();
    if (!from) return;
    const at = this.where();
    if (!at) return;
    const box = rectCells(at.f, from, pt);
    if (!box) return;
    const mode = S('room', 'mode', 'add');
    let tex = null;
    if (mode === 'add') {
      tex = requireAsset('terrain', at.paint);
      if (!tex) return toast('Pick a floor texture first', 'bad');
    }
    const before = readCells(at.f, at.paint);
    const cells = paintCells(before, at.f, box, tex);
    const paintAfter = planPaint(at.doc, at.f, at.paint, cells, S('room', 'shade', false));
    const wallsAfter = planWalls(at.f, at.walls, cells);
    commitRooms(mode === 'add' ? 'Room' : 'Carve room', at.paint, paintAfter, at.walls, wallsAfter);
  },
  door(pt) {
    const at = this.where();
    if (!at) return;
    const cells = readCells(at.f, at.paint);
    const key = nearestEdge(at.f, cells, pt);
    if (!key) return toast('Click on a room\'s wall to put a door in it', 'bad');
    // A door already there comes out again, whoever put it in: the tool is a
    // toggle along the wall.
    const there = at.walls.ops.filter((op) => op.kind !== 'wall' && opEdges(at.f, op).includes(key));
    let extra = null;
    let ops = at.walls.ops;
    if (there.length) ops = ops.filter((op) => !there.includes(op));
    else extra = { id: uid('w'), kind: S('room', 'doorKind', 'door'), points: edgePoints(at.f, key), gen: 'rooms' };
    const after = planWalls(at.f, Object.assign({}, at.walls, { ops }), cells, extra);
    commitRooms(there.length ? 'Remove door' : 'Door', null, null, at.walls, after);
  },
  overlay(ctx) {
    const f = app.doc && roomFrame(app.doc);
    const hover = this.state.hover;
    if (!f || !hover) return;
    const mode = S('room', 'mode', 'add');
    ctx.save();
    if (mode === 'door') {
      // Read once per change, not once a frame: the cells come from testing
      // every cell against the floor's rings. Any change to the rooms gives
      // the layer a new ops array (commitRooms and every undo copy it).
      const paint = roomPaintLayer(app.doc);
      const fkey = f.cell + ',' + f.ox + ',' + f.oy + ',' + f.cols + ',' + f.rows;
      const seen = this.state.cells;
      if (!seen || seen.ops !== (paint && paint.ops) || seen.fkey !== fkey) {
        this.state.cells = { ops: paint && paint.ops, fkey, cells: readCells(f, paint) };
      }
      const key = nearestEdge(f, this.state.cells.cells, hover);
      if (key) {
        const [a, b] = edgePoints(f, key).map((p) => R.mapToScreen(p.x, p.y));
        ctx.strokeStyle = 'rgba(217,164,65,.95)';
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    } else if (this.state.from) {
      const box = rectCells(f, this.state.from, hover);
      if (box) {
        const a = R.mapToScreen(f.ox + box.x0 * f.cell, f.oy + box.y0 * f.cell);
        const b = R.mapToScreen(f.ox + box.x1 * f.cell, f.oy + box.y1 * f.cell);
        ctx.fillStyle = mode === 'add' ? 'rgba(217,164,65,.18)' : 'rgba(190,70,60,.22)';
        ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
        ctx.strokeStyle = mode === 'add' ? 'rgba(217,164,65,.95)' : 'rgba(210,90,80,.95)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
      }
    }
    ctx.restore();
  },
});

define({
  id: 'hexpaint',
  label: 'Hex paint',
  icon: 'hexpaint',
  assetKind: 'terrain',
  writesTo: ['raster'],
  // Every hex the pointer is in is the hex it means; a pointer snapped to a
  // centre would be the same hex, and one snapped to a corner three.
  snaps: false,
  wantsHover: true,
  hint: 'Fill whole hexes with a texture: click or drag across them. Fill mode floods a run of alike hexes; Clear takes the fill off.',
  options: () => ([
    { key: 'mode', type: 'select', label: 'Mode', value: S('hexpaint', 'mode', 'paint'), rerender: true,
      options: [['paint', 'Paint hexes'], ['fill', 'Fill alike hexes'], ['clear', 'Clear hexes']] },
  ].concat(S('hexpaint', 'mode', 'paint') === 'fill' ? [] : [
    // Rings of hexes round the one under the pointer: 0 is one hex, 1 seven.
    { key: 'radius', type: 'range', label: 'Rings round it', min: 0, max: 3, step: 1, value: S('hexpaint', 'radius', 0) },
  ])),
  // `from` marks a stroke in progress and `points` holds the hexes it has
  // covered, as 'q,r' keys: both names the 'document' listener clears.
  state: { from: null, points: [], hover: null },
  finish() { this.state.points = []; this.state.from = null; },
  where() {
    const doc = app.doc;
    const grid = hexGrid(doc);
    if (!grid) { toast('Hex paint works on a hex grid; on squares, use the Room or Terrain tool', 'bad'); return null; }
    const layer = hexLayer(doc, grid, targetLayer(['raster']));
    if (!layer) { toast('Hex paint needs a paint layer — add one with + in the Layers panel', 'bad'); return null; }
    if (layer.locked) { toast('The hexes\' paint layer, ' + layer.name + ', is locked', 'bad'); return null; }
    return { doc, grid, layer, onMap: hexesOnMap(doc, grid) };
  },
  // The banner names the layer the hexes are really on, which is not always
  // the one selected.
  target() {
    const grid = app.doc && hexGrid(app.doc);
    return grid ? hexLayer(app.doc, grid, null) : null;
  },
  key(ev) {
    if (ev.key !== 'Escape' || !this.state.from) return false;
    this.finish();
    R.requestDraw();
    return true;
  },
  /** The hexes under the brush at `pt`, as keys, if any are on the map. */
  under(at, pt) {
    const h = hex.at(at.grid, pt);
    return brushHexes(h, S('hexpaint', 'mode', 'paint') === 'fill' ? 0 : S('hexpaint', 'radius', 0), at.onMap);
  },
  down(pt) {
    const at = this.where();
    if (!at) return;
    const mode = S('hexpaint', 'mode', 'paint');
    let tex = null;
    if (mode !== 'clear') {
      tex = requireAsset('terrain', at.layer);
      if (!tex) return toast('Pick a texture first', 'bad');
    }
    if (mode === 'fill') {
      const run = floodHexes(readHexes(at.grid, at.layer), at.onMap, hex.at(at.grid, pt));
      if (run.length) this.commit(at, run, tex, 'Fill hexes');
      return;
    }
    this.state.from = { at, tex, mode, start: pt, last: hex.at(at.grid, pt) };
    this.state.points = this.under(at, pt);
    this.state.hover = pt;
    R.requestDraw();
  },
  move(pt) {
    this.state.hover = pt;
    const s = this.state.from;
    if (s) {
      // Walk the hex line from the last hex to this one, so a quick drag
      // across the map leaves no hex out between two pointer events.
      const h = hex.at(s.at.grid, pt);
      const seen = new Set(this.state.points);
      for (const step of hex.line(s.last, h)) {
        for (const k of brushHexes(step, S('hexpaint', 'radius', 0), s.at.onMap)) {
          if (!seen.has(k)) { seen.add(k); this.state.points.push(k); }
        }
      }
      s.last = h;
    }
    R.requestDraw();
  },
  up() {
    const s = this.state.from;
    const keys = this.state.points;
    this.finish();
    R.requestDraw();
    if (!s || !keys.length) return;
    // The layer can have gone, or been locked, while the button was down.
    if (!app.doc.layers.includes(s.at.layer) || s.at.layer.locked) return;
    const changed = this.commit(s.at, keys, s.tex, s.mode === 'clear' ? 'Clear hexes' : 'Hex paint');
    if (!changed && s.mode === 'clear' && oldFillAt(s.at.grid, s.at.layer, s.start)) {
      toast('These hexes were painted before the grid changed and are kept as they were drawn; the eraser can take them off', 'bad');
    }
  },
  commit(at, keys, tex, label) {
    const painted = readHexes(at.grid, at.layer);
    for (const k of keys) {
      if (tex) painted.set(k, tex); else painted.delete(k);
    }
    return commitHexes(label, at.layer, planHexes(at.grid, at.layer, painted));
  },
  overlay(ctx) {
    const doc = app.doc;
    const grid = doc && hexGrid(doc);
    const hover = this.state.hover;
    if (!grid || !hover) return;
    const s = this.state.from;
    let keys = this.state.points;
    if (!s) {
      const onMap = (this.state.map && this.state.map.doc === doc && this.state.map.w === doc.width
        && this.state.map.h === doc.height && this.state.map.grid === JSON.stringify([grid.size, grid.orientation, grid.offsetX, grid.offsetY]))
        ? this.state.map.set : null;
      const set = onMap || hexesOnMap(doc, grid);
      if (!onMap) this.state.map = { doc, w: doc.width, h: doc.height, grid: JSON.stringify([grid.size, grid.orientation, grid.offsetX, grid.offsetY]), set };
      keys = brushHexes(hex.at(grid, hover), S('hexpaint', 'mode', 'paint') === 'fill' ? 0 : S('hexpaint', 'radius', 0), set);
    }
    if (!keys.length) return;
    const zoom = R.view.zoom;
    const o = R.mapToScreen(0, 0);
    ctx.save();
    ctx.beginPath();
    for (const k of keys) {
      const { q, r } = unkey(k);
      hex.corners(grid, q, r).forEach((p, i) => {
        const sp = R.mapToScreen(p.x, p.y);
        if (i === 0) ctx.moveTo(sp.x, sp.y); else ctx.lineTo(sp.x, sp.y);
      });
      ctx.closePath();
    }
    // While painting, the hexes show the texture they are about to get, laid
    // on the same lattice the layer will tile it on, so the release changes
    // nothing that was not already on screen.
    const img = s && s.tex && imageNow(s.tex);
    if (img) {
      if (!this.state.pat || this.state.pat.img !== img) {
        this.state.pat = { img, pattern: ctx.createPattern(img, 'repeat') };
      }
      const pat = this.state.pat.pattern;
      pat.setTransform(new DOMMatrix([zoom, 0, 0, zoom, o.x, o.y]));
      ctx.fillStyle = pat;
      ctx.fill();
    } else if (s && s.mode === 'clear') {
      ctx.fillStyle = 'rgba(190,70,60,.28)';
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(217,164,65,.16)';
      ctx.fill();
    }
    ctx.strokeStyle = s && s.mode === 'clear' ? 'rgba(210,90,80,.95)' : 'rgba(217,164,65,.95)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  },
});

/* Difficult terrain is the Hex paint gesture on squares: click or drag across
 * them, and the release is one undo step. Nothing goes on the layer until
 * then; the squares under the stroke are shown as it goes. */
define({
  id: 'difficult',
  label: 'Difficult',
  icon: 'difficult',
  assetKind: null,
  writesTo: ['difficult'],
  snaps: false,
  wantsHover: true,
  hint: 'Mark difficult terrain square by square: click or drag across the squares. The Measure tool prices a route over them once the map counts squares (Map panel, Diagonals).',
  options: () => ([
    { key: 'mode', type: 'select', label: 'Mark as', value: S('difficult', 'mode', '2'),
      options: Object.entries(DIFFICULT_COSTS).concat([['clear', 'Clear squares']]) },
    { key: 'radius', type: 'range', label: 'Squares round it', min: 0, max: 3, step: 1, value: S('difficult', 'radius', 0) },
  ]),
  // `from` marks a stroke in progress and `points` holds the squares it has
  // covered, as 'col,row' keys: both names the 'document' listener clears.
  state: { from: null, points: [], hover: null },
  finish() { this.state.points = []; this.state.from = null; },
  where() {
    const doc = app.doc;
    const grid = squareGrid(doc);
    if (!grid) { toast('Difficult terrain is marked on a square grid; on hexes, Hex paint and the going do this', 'bad'); return null; }
    const layer = targetLayer(['difficult']);
    if (!layer) { toast('Add a difficult terrain layer first — the tool panel has a link for one', 'bad'); return null; }
    return { doc, grid, layer, on: squaresOnMap(doc, grid) };
  },
  key(ev) {
    if (ev.key !== 'Escape' || !this.state.from) return false;
    this.finish();
    R.requestDraw();
    return true;
  },
  down(pt) {
    const at = this.where();
    if (!at) return;
    const mode = S('difficult', 'mode', '2');
    const sq = squareAt(at.grid, pt);
    this.state.from = { at, cost: mode === 'clear' ? 1 : Number(mode) || 2, last: sq };
    this.state.points = brushSquares(sq, S('difficult', 'radius', 0), at.on);
    this.state.hover = pt;
    R.requestDraw();
  },
  move(pt) {
    this.state.hover = pt;
    const s = this.state.from;
    if (s) {
      const sq = squareAt(s.at.grid, pt);
      const seen = new Set(this.state.points);
      for (const step of squareLine(s.last, sq)) {
        for (const k of brushSquares(step, S('difficult', 'radius', 0), s.at.on)) {
          if (!seen.has(k)) { seen.add(k); this.state.points.push(k); }
        }
      }
      s.last = sq;
    }
    R.requestDraw();
  },
  up() {
    const s = this.state.from;
    const keys = this.state.points;
    this.finish();
    R.requestDraw();
    if (!s || !keys.length) return;
    // The layer can have gone, or been locked, while the button was down.
    if (!app.doc.layers.includes(s.at.layer) || s.at.layer.locked) return;
    const first = !s.at.layer.ops.length;
    // Hex paint's commit, which knows nothing of hexes: one undo entry for
    // the stroke, and none for a stroke that changed nothing.
    const changed = commitHexes(s.cost > 1 ? 'Difficult terrain' : 'Clear difficult terrain', s.at.layer,
                                planSquares(s.at.layer, keys, s.cost));
    // Painted on a map that measures the straight line, the marks would
    // change no reading, and nothing on screen would say why.
    if (changed && first && s.cost > 1 && diagonalRule(app.doc) === 'exact') {
      toast('Marked. The Measure tool prices it once the map counts squares: Map panel, Diagonals');
    }
  },
  overlay(ctx) {
    const doc = app.doc;
    const grid = doc && squareGrid(doc);
    const hover = this.state.hover;
    if (!grid || !hover) return;
    const s = this.state.from;
    const keys = s ? this.state.points
      : brushSquares(squareAt(grid, hover), S('difficult', 'radius', 0), squaresOnMap(doc, grid));
    if (!keys.length) return;
    const size = grid.size || 64, ox = grid.offsetX || 0, oy = grid.offsetY || 0;
    const clear = s ? s.cost <= 1 : S('difficult', 'mode', '2') === 'clear';
    ctx.save();
    ctx.beginPath();
    for (const k of keys) {
      const [c, r] = k.split(',').map(Number);
      const a = R.mapToScreen(ox + c * size, oy + r * size), b = R.mapToScreen(ox + (c + 1) * size, oy + (r + 1) * size);
      ctx.rect(a.x, a.y, b.x - a.x, b.y - a.y);
    }
    ctx.fillStyle = clear ? 'rgba(190,70,60,.24)' : 'rgba(217,164,65,.2)';
    ctx.fill();
    ctx.strokeStyle = clear ? 'rgba(210,90,80,.95)' : 'rgba(217,164,65,.95)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  },
});

/* Heights are the Difficult tool's gesture with a number in place of a
 * cost: click or drag across the squares, and the release is one undo step.
 * Nothing goes on the layer until then; the squares under the stroke are
 * shown as it goes. */
define({
  id: 'elevation',
  label: 'Height',
  icon: 'elevation',
  assetKind: null,
  writesTo: ['elevation'],
  snaps: false,
  wantsHover: true,
  hint: 'Raise or sink the ground square by square: set a height, then click or drag across the squares; below ground is a negative height. The Measure tool says how far a route climbs and drops.',
  options: () => {
    const scale = (app.doc && app.doc.scale) || {};
    const step = Number(scale.perCell) > 0 ? Number(scale.perCell) : 5;
    return [
      { key: 'mode', type: 'select', label: 'Mode', value: S('elevation', 'mode', 'set'),
        options: [['set', 'Set the height'], ['clear', 'Back to ground level']] },
      { key: 'height', type: 'number', label: 'Height in ' + (scale.unit || 'units'), min: -HEIGHT_LIMIT, max: HEIGHT_LIMIT,
        step, value: S('elevation', 'height', step * 2) },
      { key: 'radius', type: 'range', label: 'Squares round it', min: 0, max: 3, step: 1, value: S('elevation', 'radius', 0) },
    ];
  },
  // `from` marks a stroke in progress and `points` holds the squares it has
  // covered, as 'col,row' keys: both names the 'document' listener clears.
  state: { from: null, points: [], hover: null },
  finish() { this.state.points = []; this.state.from = null; },
  /** The height a stroke sets now: 0 for Back to ground level. */
  height() {
    return S('elevation', 'mode', 'set') === 'clear' ? 0 : cleanHeight(S('elevation', 'height', 10), HEIGHT_LIMIT);
  },
  where() {
    const doc = app.doc;
    const grid = squareGrid(doc);
    if (!grid) { toast('Heights are set on a square grid; this map has none', 'bad'); return null; }
    const layer = targetLayer(['elevation']);
    if (!layer) { toast('Add a heights layer first \u2014 the tool panel has a link for one', 'bad'); return null; }
    return { doc, grid, layer, on: squaresOnMap(doc, grid) };
  },
  key(ev) {
    if (ev.key !== 'Escape' || !this.state.from) return false;
    this.finish();
    R.requestDraw();
    return true;
  },
  down(pt) {
    const at = this.where();
    if (!at) return;
    const sq = squareAt(at.grid, pt);
    this.state.from = { at, height: this.height(), last: sq };
    this.state.points = brushSquares(sq, S('elevation', 'radius', 0), at.on);
    this.state.hover = pt;
    R.requestDraw();
  },
  move(pt) {
    this.state.hover = pt;
    const s = this.state.from;
    if (s) {
      const sq = squareAt(s.at.grid, pt);
      const seen = new Set(this.state.points);
      for (const step of squareLine(s.last, sq)) {
        for (const k of brushSquares(step, S('elevation', 'radius', 0), s.at.on)) {
          if (!seen.has(k)) { seen.add(k); this.state.points.push(k); }
        }
      }
      s.last = sq;
    }
    R.requestDraw();
  },
  up() {
    const s = this.state.from;
    const keys = this.state.points;
    this.finish();
    R.requestDraw();
    if (!s || !keys.length) return;
    // The layer can have gone, or been locked, while the button was down.
    if (!app.doc.layers.includes(s.at.layer) || s.at.layer.locked) return;
    commitHexes(s.height ? 'Set height' : 'Clear heights', s.at.layer, planHeights(s.at.layer, keys, s.height));
  },
  overlay(ctx) {
    const doc = app.doc;
    const grid = doc && squareGrid(doc);
    const hover = this.state.hover;
    if (!grid || !hover) return;
    const s = this.state.from;
    const keys = s ? this.state.points
      : brushSquares(squareAt(grid, hover), S('elevation', 'radius', 0), squaresOnMap(doc, grid));
    if (!keys.length) return;
    const size = grid.size || 64, ox = grid.offsetX || 0, oy = grid.offsetY || 0;
    const h = s ? s.height : this.height();
    ctx.save();
    ctx.beginPath();
    for (const k of keys) {
      const [c, r] = k.split(',').map(Number);
      const a = R.mapToScreen(ox + c * size, oy + r * size), b = R.mapToScreen(ox + (c + 1) * size, oy + (r + 1) * size);
      ctx.rect(a.x, a.y, b.x - a.x, b.y - a.y);
    }
    ctx.fillStyle = !h ? 'rgba(190,70,60,.24)' : h > 0 ? 'rgba(240,226,190,.28)' : 'rgba(40,30,20,.32)';
    ctx.fill();
    ctx.strokeStyle = !h ? 'rgba(210,90,80,.95)' : 'rgba(217,164,65,.95)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  },
});

/* ------------------------------------------------------- keeping a route */

/* The kinds a measured journey can become. A wall, a hedge or a border is
   not somewhere anybody travels, and a river is not drawn by where the party
   went. */
const KEEP_KINDS = ['trail', 'road', 'searoute'];

function keepKind() {
  const kind = S('measure', 'keepAs', 'trail');
  return KEEP_KINDS.includes(kind) ? kind : 'trail';
}

/** The path a route becomes, in the Path tool's own style for that kind so a
 *  kept trail matches one drawn by hand. Always sharp: a route is straight
 *  legs between stops, and smoothing the corners would make the path's own
 *  length (the Selected panel reads it) shorter than the distance in its
 *  name. Stops on top of each other are dropped; null if nothing is left. */
function routePath(points, kind, name) {
  const pts = [];
  for (const p of points) {
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) >= 0.01) pts.push({ x: p.x, y: p.y });
  }
  if (pts.length < 2) return null;
  const preset = PATH_PRESETS[kind];
  const item = {
    id: uid('p'), style: kind,
    width: S('path', 'width_' + kind, preset.width),
    color: S('path', 'color_' + kind, preset.color),
    points: pts,
    sharp: true,
  };
  if (name) item.name = name;
  return item;
}

/** The name a kept route carries: its distance, and its days when the map
 *  has a day's travel. The legs and the going are left out -- they describe
 *  the measuring, and a name is read from the map. */
function routeName(reading) {
  return reading.text + (reading.daysText ? ' \u00b7 ' + reading.daysText : '');
}

/* A measurement is a route: a drag measures one leg as it always did, and a
 * click adds a stop from the last one, so a road with three bends is three
 * clicks rather than three measurements added up in the head. Measuring puts
 * nothing into the map; the route lives on the tool until it is cleared,
 * which is why none of it is an undo step. Keeping it is the one exception,
 * and that is the Path tool's kind of step, not the Measure tool's. */
define({
  id: 'measure',
  snaps: true,
  // Squares are counted from the square a stop is in, so a map that counts
  // them puts the stops in the middle of one, where a token stands; one
  // measured as a straight line keeps the corners it always had -- unless
  // it has heights, whose climb is a token's too: a line run along a grid
  // line could be in the squares either side of it, and a ledge is not.
  // Corner to corner and middle to middle are the same distance.
  get snapTo() {
    // A sight line runs between two creatures, which stand mid-square too.
    return app.doc && (diagonalRule(app.doc) !== 'exact' || elevationSquares(app.doc).size || this.sight()) ? 'centre' : 'corner';
  },
  label: 'Measure',
  icon: 'measure',
  assetKind: null,
  hint: 'Drag to measure. Click to add stops along a route; Backspace takes the last off, Esc clears, Enter keeps it as a path. Line of sight and cover: drag or click from one creature to another.',
  // A sight line is a question about one moment, not a way anyone walks, so
  // only a route can be kept.
  actions() {
    return this.sight() ? [] : [{ label: 'Keep the route as a path', id: 'keep-route', run: () => this.keep() }];
  },
  options: () => {
    const scale = (app.doc && app.doc.scale) || {};
    const step = Number(scale.perCell) > 0 ? Number(scale.perCell) : 5;
    const out = [
      { key: 'mode', type: 'select', label: 'Measure', value: S('measure', 'mode', 'route'), rerender: true,
        options: [['route', 'Distance along a route'], ['sight', 'Line of sight'], ['cover', 'Cover (four-corner rule)']] },
    ];
    // One cell's worth is a person on a five-foot square, and in step with
    // the Height tool, whose heights this is read against.
    // Cover is counted along sight lines, so it reads the same eye heights.
    const twoEnded = ['sight', 'cover'].includes(S('measure', 'mode', 'route'));
    if (!twoEnded) {
      out.push(
        { key: 'keepAs', type: 'select', label: 'Keep it as', value: keepKind(),
          options: KEEP_KINDS.map((id) => [id, R.PATH_STYLES[id].label]) },
        { key: 'keepName', type: 'toggle', label: 'Name it with the distance',
          value: !!S('measure', 'keepName', true) });
    }
    if (twoEnded) {
      const unit = ' (' + (scale.unit || 'units') + ')';
      const same = !!S('measure', 'sameEyes', true);
      out.push(
        { key: 'eye', type: 'number', label: (same ? 'Eyes this high above the ground' : 'Near end: eyes this high') + unit,
          min: 0, max: HEIGHT_LIMIT, step: step / 2, value: S('measure', 'eye', step) },
        { key: 'sameEyes', type: 'toggle', label: 'The same at the far end', value: same, rerender: true });
      // The far end starts at the near end's height, so unticking the box
      // changes nothing until a number is changed.
      if (!same) {
        out.push({ key: 'eyeTo', type: 'number', label: 'Far end: this high' + unit,
          min: 0, max: HEIGHT_LIMIT, step: step / 2, value: S('measure', 'eyeTo', S('measure', 'eye', step)) });
      }
    }
    return out;
  },
  /** Line of sight or cover rather than a route: two ends and no stops
   *  between. */
  sight() { return ['sight', 'cover'].includes(S('measure', 'mode', 'route')); },
  /** Cover by the four-corner rule: the two ends are an attacker's square and
   *  a target's. */
  cover() { return S('measure', 'mode', 'route') === 'cover'; },
  state: { points: [], down: null, dragged: false },
  down(pt) {
    const st = this.state;
    st.down = pt; st.dragged = false;
    // A sight line has two ends, so a click once both are down starts a new
    // one rather than adding a stop nobody can see along.
    if (this.sight() && st.points.length >= 2) st.points = [];
    // A click carries on from where the route ends; a drag (decided in move)
    // starts a new one from here.
    if (!st.points.length) st.points = [pt];
    st.points.push(pt);
    R.requestDraw();
  },
  move(pt) {
    const st = this.state;
    if (!st.down) return;
    // A few screen pixels of wobble is still a click.
    if (!st.dragged && Math.hypot(pt.x - st.down.x, pt.y - st.down.y) * (R.view.zoom || 1) > 4) {
      st.dragged = true;
      st.points = [st.down, pt];
    }
    if (st.dragged) st.points[st.points.length - 1] = pt;
    R.requestDraw();
  },
  up() {
    const st = this.state;
    if (st.down && !st.dragged) {
      // The click's own point is the new stop; one on top of the last stop
      // (a double click) adds nothing.
      const pts = st.points, n = pts.length;
      if (n >= 2 && Math.hypot(pts[n - 1].x - pts[n - 2].x, pts[n - 1].y - pts[n - 2].y) < 0.01) pts.pop();
    }
    st.down = null;
    R.requestDraw();
  },
  key(ev) {
    const st = this.state;
    if (ev.key === 'Enter' && !this.sight() && st.points.length >= 2 && !st.down) { this.keep(); return true; }
    if (ev.key === 'Escape' && st.points.length) { st.points = []; st.down = null; R.requestDraw(); return true; }
    if (ev.key === 'Backspace' && st.points.length && !st.down) {
      // A sight line has no stops to take off one at a time; one end gone is
      // no line at all.
      if (this.sight()) { st.points = []; R.requestDraw(); return true; }
      st.points.pop();
      if (st.points.length < 2) st.points = [];
      R.requestDraw();
      return true;
    }
    return false;
  },
  /** The route as a path on the paths layer, one undo step, and the route
   *  cleared: left up, its dashes would sit on top of the path they became. */
  keep() {
    const reading = this.sight() ? null : this.reading();
    if (!reading) return toast('Measure a route first: drag, then click for each stop', 'bad');
    const layer = targetLayer(['paths']);
    if (!layer) return toast(noPaths(), 'bad');
    const item = routePath(this.state.points, keepKind(),
      S('measure', 'keepName', true) ? routeName(reading) : '');
    if (!item) return toast('That route has no length to keep', 'bad');
    const before = layer.ops.slice();
    layer.ops.push(item);
    R.invalidate(layer);
    this.state.points = [];
    this.state.down = null;
    // Emitted both ways, as the Path tool does: a road coming or going
    // changes which boxes the Map panel's Going section offers.
    pushEntry({
      label: 'Keep route',
      undo() { layer.ops = before.slice(); R.invalidate(layer); emit('layers'); },
      redo() { layer.ops = before.concat([item]); R.invalidate(layer); emit('layers'); },
    });
    markDirty(); scheduleAutosave(); emit('layers');
    toast('Kept as a ' + R.PATH_STYLES[item.style].label.toLowerCase() + ' on ' + layer.name);
    R.requestDraw();
  },
  /** The line of sight as it stands now, for the overlay and for tests. */
  sightReading() {
    const pts = this.state.points;
    if (!this.sight() || pts.length < 2) return null;
    const a = pts[0], b = pts[pts.length - 1];
    if (Math.hypot(b.x - a.x, b.y - a.y) < 0.01) return null;
    // The walls the light is stopped by stop the eye, as the GM sees them.
    return sightBetween(app.doc, a, b, this.eyes());
  },
  /** The eye heights and walls a sight line or a cover count is asked with. */
  eyes() {
    // A cleared box is NaN in this session and null once saved; both mean
    // the default, never a height of 0.
    const read = (key) => {
      const raw = S('measure', key, null);
      return raw === null || raw === '' || !Number.isFinite(Number(raw)) ? undefined : Number(raw);
    };
    // The far end left unset when the box is ticked, so the two ends cannot
    // disagree through a far height remembered from before it was ticked again.
    return { eye: read('eye'), eyeTo: S('measure', 'sameEyes', true) ? undefined : read('eyeTo'),
      walls: R.wallSegments(app.doc) };
  },
  /** The cover the far end has from the near one, for the overlay and for
   *  tests: null outside cover mode, and on a grid the rule has no corners
   *  on, which the overlay says in words. */
  coverReading() {
    const pts = this.state.points;
    if (!this.cover() || pts.length < 2) return null;
    return coverBetween(app.doc, pts[0], pts[pts.length - 1], this.eyes());
  },
  /** The route as measured now, for the overlay and for tests. */
  reading() {
    const pts = this.state.points;
    const r = pts.length >= 2 ? measureRoute(app.doc, pts) : null;
    // A press that has not moved yet is a stop, not a leg.
    return r && r.legs.length ? r : null;
  },
  overlay(ctx) {
    const pts = this.state.points;
    if (!pts.length) return;
    if (this.cover()) { this.coverOverlay(ctx); return; }
    if (this.sight()) { this.sightOverlay(ctx); return; }
    const reading = this.reading();
    const scr = pts.map((q) => R.mapToScreen(q.x, q.y));
    ctx.save();
    // On a hex grid the answer is a count of hexes, so show which ones: a
    // straight line labelled "4 hexes" is the one place a measurement can look
    // like it is lying when it is not.
    if (reading && reading.path && reading.square) {
      // The same on a square grid that counts squares: the squares charged
      // for, with the dog-leg a rule that allows no diagonals walks.
      const grid = gridLayer(app.doc);
      const size = grid.size || 64, ox = grid.offsetX || 0, oy = grid.offsetY || 0;
      ctx.fillStyle = 'rgba(217,164,65,.18)';
      ctx.strokeStyle = 'rgba(217,164,65,.5)';
      ctx.lineWidth = 1;
      reading.path.forEach((cell, k) => {
        const p = R.mapToScreen(ox + cell.col * size, oy + cell.row * size);
        const q = R.mapToScreen(ox + (cell.col + 1) * size, oy + (cell.row + 1) * size);
        // A square entered over difficult ground is shaded darker, so where
        // the price went up is on the map and not only in the sum.
        ctx.fillStyle = reading.onDifficult && reading.onDifficult[k] ? 'rgba(200,96,52,.34)' : 'rgba(217,164,65,.18)';
        ctx.fillRect(p.x, p.y, q.x - p.x, q.y - p.y);
        ctx.strokeRect(p.x + 0.5, p.y + 0.5, q.x - p.x - 1, q.y - p.y - 1);
      });
    } else if (reading && reading.path) {
      const grid = gridLayer(app.doc);
      ctx.fillStyle = 'rgba(217,164,65,.18)';
      ctx.strokeStyle = 'rgba(217,164,65,.5)';
      ctx.lineWidth = 1;
      reading.path.forEach((cell, k) => {
        const cs = hex.corners(grid, cell.q, cell.r).map((p) => R.mapToScreen(p.x, p.y));
        ctx.beginPath();
        for (let i = 0; i < cs.length; i++) {
          if (i === 0) ctx.moveTo(cs[i].x, cs[i].y); else ctx.lineTo(cs[i].x, cs[i].y);
        }
        ctx.closePath();
        // A hex entered along a road is shaded paler, so where the count
        // got cheaper is on the map and not only in the sum.
        ctx.fillStyle = reading.alongRoad && reading.alongRoad[k] ? 'rgba(240,226,170,.34)' : 'rgba(217,164,65,.18)';
        ctx.fill();
        ctx.stroke();
      });
    }
    ctx.strokeStyle = '#d9a441';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    scr.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    ctx.stroke();
    ctx.setLineDash([]);
    scr.forEach((q, i) => {
      ctx.beginPath();
      ctx.arc(q.x, q.y, i === 0 || i === scr.length - 1 ? 4 : 3, 0, Math.PI * 2);
      ctx.fillStyle = '#d9a441';
      ctx.fill();
    });
    if (!reading) { ctx.restore(); return; }
    ctx.font = '600 12px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tag = (text, x, y, strong) => {
      const w = ctx.measureText(text).width + 14;
      // Held on the canvas: a route near the edge used to put its reading
      // half off it, and the longer the reading the worse that got.
      const room = ctx.canvas.clientWidth || ctx.canvas.width;
      if (room > w + 8) x = Math.min(Math.max(x, w / 2 + 4), room - w / 2 - 4);
      ctx.fillStyle = strong ? 'rgba(16,18,22,.9)' : 'rgba(16,18,22,.7)';
      ctx.strokeStyle = '#3d4450';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(x - w / 2, y - 10, w, 20, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = strong ? '#e7eaf0' : '#b9bfca';
      ctx.fillText(text, x, y);
    };
    if (reading.legs.length === 1) {
      // One leg reads as it always did, over the middle of the line.
      const a = scr[0], b = scr[scr.length - 1];
      const text = reading.text + (reading.goingText ? '  \u00b7  ' + reading.goingText : '')
        + (reading.climbText ? '  \u00b7  ' + reading.climbText : '')
        + (reading.roadText ? '  \u00b7  ' + reading.roadText : '')
        + (reading.daysText ? '  \u00b7  ' + reading.daysText : '');
      tag(text, (a.x + b.x) / 2, (a.y + b.y) / 2 - 12, true);
    } else {
      // The running total at every stop, so "how far to the ford" is on the
      // way to "how far to the city"; the whole at the end.
      ctx.font = '500 11px ui-monospace, monospace';
      for (let i = 0; i < reading.legs.length - 1; i++) {
        const q = R.mapToScreen(reading.legs[i].to.x, reading.legs[i].to.y);
        tag(reading.legs[i].text, q.x, q.y - 16, false);
      }
      ctx.font = '600 12px ui-monospace, monospace';
      const end = R.mapToScreen(reading.points[reading.points.length - 1].x, reading.points[reading.points.length - 1].y);
      const text = reading.text + '  \u00b7  ' + reading.legs.length + ' legs'
        + (reading.goingText ? '  \u00b7  ' + reading.goingText : '')
        + (reading.climbText ? '  \u00b7  ' + reading.climbText : '')
        + (reading.roadText ? '  \u00b7  ' + reading.roadText : '')
        + (reading.daysText ? '  \u00b7  ' + reading.daysText : '');
      tag(text, end.x, end.y - 18, true);
    }
    ctx.restore();
  },
  coverOverlay(ctx) {
    const pts = this.state.points;
    const a = pts[0], b = pts[pts.length - 1];
    const sa = R.mapToScreen(a.x, a.y), sb = R.mapToScreen(b.x, b.y);
    // Half way through a click-click measurement there is only the attacker,
    // and nothing yet to say about squares: a dot, as a sight line shows.
    if (pts.length < 2 || Math.hypot(b.x - a.x, b.y - a.y) < 0.01) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(sa.x, sa.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#9fd48f';
      ctx.fill();
      ctx.restore();
      return;
    }
    const cover = this.coverReading();
    const grid = gridLayer(app.doc);
    ctx.save();
    ctx.font = '600 12px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const box = (text, x, y, edge) => {
      const w = ctx.measureText(text).width + 14;
      const room = ctx.canvas.clientWidth || ctx.canvas.width;
      if (room > w + 8) x = Math.min(Math.max(x, w / 2 + 4), room - w / 2 - 4);
      // Held on the canvas downward too: two squares at the top of the view
      // would put an answer set above them off it.
      y = Math.max(y, 14);
      ctx.fillStyle = 'rgba(16,18,22,.9)';
      ctx.strokeStyle = edge;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(x - w / 2, y - 10, w, 20, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e7eaf0';
      ctx.fillText(text, x, y);
    };
    if (!cover) {
      // Said rather than drawn as a sight line, so nobody reads a sight line's
      // green as "no cover".
      ctx.strokeStyle = '#d9a441';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(sa.x, sa.y); ctx.lineTo(sb.x, sb.y); ctx.stroke();
      ctx.setLineDash([]);
      const why = !grid || grid.type !== 'square' ? 'Cover is counted on a square grid'
        : 'Attacker and target need squares of their own';
      box(why, (sa.x + sb.x) / 2, (sa.y + sb.y) / 2 - 12, '#3d4450');
      ctx.restore();
      return;
    }
    // One colour per grade, used for the target's square and the answer's
    // border, so the grade reads at a glance before the words do.
    const colour = { none: '#9fd48f', half: '#d9c441', 'three-quarters': '#d9873f', total: '#d0503f' }[cover.grade];
    const size = grid.size || 64, ox = grid.offsetX || 0, oy = grid.offsetY || 0;
    const square = (sq, fill, edge) => {
      const p = R.mapToScreen(ox + sq.col * size, oy + sq.row * size);
      const q = R.mapToScreen(ox + (sq.col + 1) * size, oy + (sq.row + 1) * size);
      ctx.fillStyle = fill;
      ctx.fillRect(p.x, p.y, q.x - p.x, q.y - p.y);
      ctx.strokeStyle = edge;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(p.x + 0.75, p.y + 0.75, q.x - p.x - 1.5, q.y - p.y - 1.5);
      return { p, q };
    };
    square(cover.fromSquare, 'rgba(159,212,143,.12)', 'rgba(159,212,143,.75)');
    const target = square(cover.toSquare, colour + '33', colour);
    // Each of the four lines clear as far as it goes, then dashed red past
    // what stopped it, as a single sight line reads.
    ctx.lineWidth = 1.5;
    for (const line of cover.lines) {
      const p = R.mapToScreen(line.a.x, line.a.y), q = R.mapToScreen(line.b.x, line.b.y);
      const m = line.clear ? q : R.mapToScreen(line.at.x, line.at.y);
      ctx.strokeStyle = '#9fd48f';
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(m.x, m.y); ctx.stroke();
      if (!line.clear) {
        ctx.strokeStyle = '#d0503f';
        ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(q.x, q.y); ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(m.x - 4, m.y - 4); ctx.lineTo(m.x + 4, m.y + 4);
        ctx.moveTo(m.x + 4, m.y - 4); ctx.lineTo(m.x - 4, m.y + 4);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(q.x, q.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = line.clear ? '#9fd48f' : '#d0503f';
      ctx.fill();
    }
    // The corner the count was taken from: the attacker's choice, so marked.
    const c = R.mapToScreen(cover.corner.x, cover.corner.y);
    ctx.beginPath();
    ctx.arc(c.x, c.y, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#9fd48f';
    ctx.fill();
    ctx.strokeStyle = 'rgba(16,18,22,.9)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const route = measureRoute(app.doc, [a, b]);
    const text = cover.text + (route && route.legs.length ? '  \u00b7  ' + route.text : '');
    // Above whichever of the two squares is higher, clear of all four lines.
    const from = R.mapToScreen(ox + cover.fromSquare.col * size, oy + cover.fromSquare.row * size);
    box(text, (sa.x + sb.x) / 2, Math.min(target.p.y, from.y) - 18, colour);
    ctx.restore();
  },
  sightOverlay(ctx) {
    const pts = this.state.points;
    const a = pts[0], b = pts[pts.length - 1];
    const sa = R.mapToScreen(a.x, a.y), sb = R.mapToScreen(b.x, b.y);
    const sight = this.sightReading();
    let above = Infinity;
    ctx.save();
    // The squares that stand above the line, so which ledge is in the way is
    // on the map and not only in the words.
    if (sight && sight.squares.length) {
      const grid = gridLayer(app.doc);
      const size = grid.size || 64, ox = grid.offsetX || 0, oy = grid.offsetY || 0;
      ctx.fillStyle = 'rgba(200,72,60,.22)';
      ctx.strokeStyle = 'rgba(200,72,60,.7)';
      ctx.lineWidth = 1;
      for (const cell of sight.squares) {
        const p = R.mapToScreen(ox + cell.col * size, oy + cell.row * size);
        const q = R.mapToScreen(ox + (cell.col + 1) * size, oy + (cell.row + 1) * size);
        ctx.fillRect(p.x, p.y, q.x - p.x, q.y - p.y);
        ctx.strokeRect(p.x + 0.5, p.y + 0.5, q.x - p.x - 1, q.y - p.y - 1);
        above = Math.min(above, p.y);
      }
    }
    // Seen as far as it is stopped, and dashed red beyond: Terrain Height
    // Tools' ruler reads the same way, so a table that knows one knows this.
    const t = sight ? sight.t : 1;
    const sm = { x: sa.x + (sb.x - sa.x) * t, y: sa.y + (sb.y - sa.y) * t };
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#9fd48f';
    ctx.beginPath(); ctx.moveTo(sa.x, sa.y); ctx.lineTo(sm.x, sm.y); ctx.stroke();
    if (t < 1) {
      ctx.strokeStyle = '#d0503f';
      ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(sm.x, sm.y); ctx.lineTo(sb.x, sb.y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(sm.x - 5, sm.y - 5); ctx.lineTo(sm.x + 5, sm.y + 5);
      ctx.moveTo(sm.x + 5, sm.y - 5); ctx.lineTo(sm.x - 5, sm.y + 5);
      ctx.stroke();
    }
    for (const [q, colour] of [[sa, '#9fd48f'], [sb, t < 1 ? '#d0503f' : '#9fd48f']]) {
      ctx.beginPath();
      ctx.arc(q.x, q.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = colour;
      ctx.fill();
    }
    if (!sight) { ctx.restore(); return; }
    // Two heights are two creatures, and which end is the tall one is not
    // something to remember from the panel: each end says its own.
    if (Math.abs(sight.eye - sight.eyeTo) > 1e-9) {
      const unit = ' ' + ((app.doc.scale && app.doc.scale.unit) || 'units');
      ctx.font = '600 11px ui-monospace, monospace';
      ctx.textBaseline = 'middle';
      for (const [q, other, h] of [[sa, sb, sight.eye], [sb, sa, sight.eyeTo]]) {
        // Set beyond the end, away from the line, so it covers neither.
        const dx = q.x - other.x, dy = q.y - other.y, len = Math.hypot(dx, dy) || 1;
        const tx = q.x + dx / len * 16, ty = q.y + dy / len * 16;
        const tag = Math.round(h * 100) / 100 + unit;
        const tw = ctx.measureText(tag).width + 10;
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(16,18,22,.85)';
        ctx.beginPath();
        ctx.roundRect(tx - tw / 2, ty - 8, tw, 16, 4);
        ctx.fill();
        ctx.fillStyle = '#e7eaf0';
        ctx.fillText(tag, tx, ty);
      }
    }
    const route = measureRoute(app.doc, [a, b]);
    const text = sight.text + (route && route.legs.length ? '  \u00b7  ' + route.text : '');
    ctx.font = '600 12px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + 14;
    const room = ctx.canvas.clientWidth || ctx.canvas.width;
    let x = (sa.x + sb.x) / 2;
    if (room > w + 8) x = Math.min(Math.max(x, w / 2 + 4), room - w / 2 - 4);
    // Lifted clear of the squares in the way, whose height label is the
    // other half of the answer and was hidden under the box.
    const y = Math.min((sa.y + sb.y) / 2 - 12, above - 13);
    ctx.fillStyle = 'rgba(16,18,22,.9)';
    ctx.strokeStyle = sight.clear ? '#4f6b48' : '#7a3a32';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - 10, w, 20, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e7eaf0';
    ctx.fillText(text, x, y);
    ctx.restore();
  },
});

define({
  id: 'label',
  writesTo: ['labels'],
  label: 'Label',
  icon: 'text',
  assetKind: null,
  hint: 'Click where the name goes, or drag a curve for it to follow.',
  options: () => ([
    { key: 'style', type: 'select', label: 'Style', value: S('label', 'style', 'settlement'),
      options: [['title', 'Map title'], ['region', 'Region'], ['settlement', 'Settlement'], ['water', 'Water']] },
    { key: 'size', type: 'range', label: 'Size', min: 8, max: 160, step: 1, value: S('label', 'size', 24), suffix: 'px' },
    { key: 'color', type: 'color', label: 'Colour', value: S('label', 'color', '#3a2c1e') },
    { key: 'halo', type: 'toggle', label: 'Halo behind text', value: S('label', 'halo', true) },
  ]),
  state: { drag: null },
  down(pt) {
    const layer = targetLayer(['labels']);
    if (!layer) return toast('This map has no labels layer', 'bad');
    // Click or drag is decided on release: a click places a straight label and
    // a drag places one along the curve, with no mode to remember.
    this.state.drag = { layer, points: [pt] };
    R.requestDraw();
  },
  move(pt) {
    const drag = this.state.drag;
    if (!drag) return;
    const last = drag.points[drag.points.length - 1];
    if (Math.hypot(pt.x - last.x, pt.y - last.y) >= 6) drag.points.push(pt);
    R.requestDraw();
  },
  async up() {
    const drag = this.state.drag;
    if (!drag) return;
    this.state.drag = null;
    R.requestDraw();
    const { layer, points } = drag;
    const curved = pathLength(points) > 30;
    const text = await askForText(curved);
    if (!text) return;
    const item = {
      id: uid('t'), text, x: points[0].x, y: points[0].y,
      style: S('label', 'style', 'settlement'), size: S('label', 'size', 24),
      color: S('label', 'color', '#3a2c1e'), halo: S('label', 'halo', true), rot: 0,
    };
    if (curved) item.points = points.map((q) => ({ x: q.x, y: q.y }));
    const before = layer.ops.slice();
    layer.ops.push(item);
    R.invalidate(layer);
    pushEntry({
      label: 'Label',
      undo() { layer.ops = before.slice(); R.invalidate(layer); },
      redo() { layer.ops = before.concat([item]); R.invalidate(layer); },
    });
    markDirty(); scheduleAutosave(); emit('layers');
  },
  overlay(ctx) {
    const drag = this.state.drag;
    if (!drag || drag.points.length < 2) return;
    ctx.save();
    ctx.strokeStyle = '#d9a441';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    drag.points.forEach((q, i) => {
      const s = R.mapToScreen(q.x, q.y);
      if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
    });
    ctx.stroke();
    ctx.restore();
  },
});

function pathLength(points) {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return total;
}

async function askForText(curved) {
  const input = el('input', { type: 'text', placeholder: 'Name', value: takePendingName() });
  // A chip fills the box rather than placing the label, so a suggestion can
  // be the start of a name as well as the whole of one.
  const fillIn = (name) => { input.value = name; input.focus(); };
  const body = el('div', {}, [
    el('div', { class: 'field' }, [el('label', { text: 'Text' }), input]),
    curved ? el('p', { class: 'muted', text: 'This one will follow the curve you drew.' }) : null,
    nameChooser({ kind: kindForLabelStyle(S('label', 'style', 'settlement')), onPick: fillIn }),
  ]);
  let text = null;
  await modal({
    title: curved ? 'Add a label along the curve' : 'Add a label', body,
    buttons: [
      { label: 'Cancel' },
      { label: 'Place', class: 'btn-primary', onClick: () => { text = input.value.trim(); } },
    ],
  });
  return text;
}

/* -------------------------------------------------------------- note tool */

/* A numbered pin with a title and a note under it: the room key of a dungeon,
 * the points of interest on a hex crawl. Click to place one; the Selected
 * panel edits it afterwards, and the export can set the whole key beside the
 * picture. */

async function askForNote() {
  const title = el('input', { type: 'text', placeholder: 'The drowned chapel', value: '' });
  const body = el('textarea', { rows: 5, placeholder: 'What is here, who is here, what happens.' });
  let note = null;
  await modal({
    title: 'Add a note',
    body: el('div', {}, [
      el('div', { class: 'field' }, [el('label', { text: 'Title' }), title]),
      el('div', { class: 'field' }, [el('label', { text: 'Note' }), body]),
      el('p', { class: 'muted', text: 'The pin is numbered by its place in the list. Both can be changed later with Select.' }),
    ]),
    buttons: [
      { label: 'Cancel' },
      { label: 'Add note', class: 'btn-primary',
        onClick: () => { note = { title: title.value.trim(), body: body.value.trim() }; } },
    ],
  });
  return note;
}

define({
  id: 'note',
  label: 'Note',
  icon: 'pin',
  assetKind: null,
  snaps: true,
  snapTo: 'centre',
  wantsHover: true,
  writesTo: ['notes'],
  hint: 'Click to pin a numbered note. The export can put the key beside the image.',
  options: () => ([
    { key: 'color', type: 'color', label: 'Pin colour', value: S('note', 'color', NOTE_DEFAULTS.color) },
  ]),
  state: { hover: null, busy: false },
  down() {},
  move(pt) { this.state.hover = pt; R.requestDraw(); },
  async up(pt) {
    // One dialog at a time: a second click while it is open would otherwise
    // queue a second note at the same spot.
    if (this.state.busy) return;
    const layer = targetLayer(['notes']);
    if (!layer) return toast('This map has no notes layer — add one from the Note tool panel', 'bad');
    this.state.busy = true;
    let note;
    try { note = await askForNote(); } finally { this.state.busy = false; }
    if (!note) return;
    // The dialog can outlive the map it was opened on.
    if (!app.doc || !app.doc.layers.includes(layer)) return;
    const item = {
      id: uid('n'), x: pt.x, y: pt.y,
      title: note.title || 'Note ' + (layer.ops.length + 1),
      body: note.body,
      color: S('note', 'color', NOTE_DEFAULTS.color),
    };
    const before = layer.ops.slice();
    layer.ops.push(item);
    const after = layer.ops.slice();
    R.invalidate(layer);
    pushEntry({
      label: 'Note',
      bytes: 0,
      undo() { layer.ops = before.slice(); R.invalidate(layer); emit('layers'); },
      redo() { layer.ops = after.slice(); R.invalidate(layer); emit('layers'); },
    });
    markDirty(); scheduleAutosave(); emit('layers');
  },
  overlay(ctx) {
    const at = this.state.hover;
    const layer = toolTarget(this);
    if (!at || !layer || this.state.busy) return;
    const s = R.mapToScreen(at.x, at.y);
    const size = (layer.pinSize || NOTE_DEFAULTS.pinSize) * R.view.zoom;
    ctx.save();
    ctx.globalAlpha = 0.55;
    R.drawPin(ctx, s.x, s.y, layer.ops.length + 1, S('note', 'color', NOTE_DEFAULTS.color), size);
    ctx.restore();
  },
});

define({
  id: 'select',
  label: 'Select',
  icon: 'select',
  assetKind: null,
  hint: 'Click a stamp, path, region, wall, light, label or note to pick it up; its properties appear in the right rail. Shift-click adds or removes one, and dragging on empty map picks up everything inside the box. Drag any of them to move them all; R turns them, Shift+R the other way. Delete removes them, Ctrl+C / Ctrl+V copy and paste, Ctrl+D duplicates, Ctrl+A picks up everything and Escape puts it all down.',
  options: () => ([]),
  // `grabbed`/`layer` is the primary: the one the Selected panel edits and the
  // extension API's selectedObject() reports. `more` is the rest of the set.
  state: { grabbed: null, layer: null, more: [], marquee: null, moving: null },
  down(pt, ev) {
    const hit = hitTest(pt);
    const shift = !!(ev && ev.shiftKey);
    this.state.moving = null;
    this.state.marquee = null;
    if (hit && shift) {
      // Shift-click toggles one thing and moves nothing, so a set can be
      // built up without nudging what is already in it.
      toggleSelected(hit.layer, hit.item);
      R.requestDraw();
      return;
    }
    if (hit) {
      // A click on something already in the set keeps the set, so it can be
      // dragged as a whole; it becomes the primary, which is what a person
      // clicking it expects the panel to be about.
      if (isSelected(hit.item)) makePrimary(hit.layer, hit.item);
      else setSelection([hit]);
      this.state.moving = { from: pt, items: selectedObjects().map((s) => ({ ...s, before: JSON.parse(JSON.stringify(s.item)) })) };
    } else {
      if (!shift) setSelection([]);
      this.state.marquee = { x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y, add: shift };
    }
    R.requestDraw();
  },
  move(pt) {
    const { moving, marquee } = this.state;
    if (marquee) { marquee.x1 = pt.x; marquee.y1 = pt.y; R.requestDraw(); return; }
    if (!moving) return;
    // Measured from each thing's own snapshot rather than added up frame by
    // frame, so a long drag lands exactly where the pointer says and a set
    // keeps its shape to the pixel.
    const dx = pt.x - moving.from.x, dy = pt.y - moving.from.y;
    const layers = new Set();
    for (const m of moving.items) {
      // One delta for everything the item has: a curved label has both an
      // anchor and a curve, and moving one without the other tears it.
      if (m.item.x != null) { m.item.x = m.before.x + dx; m.item.y = m.before.y + dy; }
      if (m.item.points) m.item.points.forEach((p, i) => { p.x = m.before.points[i].x + dx; p.y = m.before.points[i].y + dy; });
      layers.add(m.layer);
    }
    invalidateAll(layers);
  },
  up() {
    const { moving, marquee } = this.state;
    this.state.moving = null;
    this.state.marquee = null;
    if (marquee) {
      const w = Math.abs(marquee.x1 - marquee.x0) * R.view.zoom, h = Math.abs(marquee.y1 - marquee.y0) * R.view.zoom;
      // A click on empty map that barely moved is putting things down, which
      // down() has already done; a box a few pixels wide is not a request.
      if (w >= 4 || h >= 4) {
        const found = insideBox(marquee);
        setSelection(marquee.add ? selectedObjects().concat(found) : found);
      }
      R.requestDraw();
      return;
    }
    if (!moving) return;
    // Ctrl+Z mid-drag can undo the very thing being dragged (a duplicate made
    // a moment before). It is off the map now; put it back where it was, so a
    // redo restores it there, and push no Move for it -- that entry undid
    // nothing and threw the redo away.
    const gone = moving.items.filter((m) => !app.doc.layers.includes(m.layer) || !m.layer.ops.includes(m.item));
    for (const m of gone) setPlace(m.item, placeOf(m.before));
    // Where things are, and nothing else. Ctrl+Z mid-drag can also undo an
    // edit made to the thing being dragged (Lit unticked, say); the snapshot
    // was taken before that undo, so a Move that restored the whole item put
    // the undone edit back, with no step left that could take it off again.
    const changed = moving.items.filter((m) => !gone.includes(m)
      && JSON.stringify(placeOf(m.before)) !== JSON.stringify(placeOf(m.item)));
    // Selecting is not moving. An entry per click filled the 32-slot stack
    // with steps that undid nothing and pushed the real ones off the bottom.
    if (!changed.length) return;
    const steps = changed.map((m) => ({ layer: m.layer, item: m.item, before: placeOf(m.before), after: placeOf(m.item) }));
    // Deep copies on the way back too (setPlace copies): assigning the
    // snapshot's own points array onto the item let the next drag rewrite a
    // snapshot that the history was still holding.
    const put = (which) => {
      for (const st of steps) setPlace(st.item, st[which]);
      invalidateAll(new Set(steps.map((st) => st.layer)));
    };
    pushEntry({
      label: 'Move',
      undo() { put('before'); },
      redo() { put('after'); },
    });
    markDirty(); scheduleAutosave();
  },
  key(ev) {
    if (ev.key === 'Escape') {
      if (!selectedObjects().length) return false;
      setSelection([]);
      return true;
    }
    // R turns what is held, Shift+R the other way, as in Dungeon Scrawl. Only
    // with something held: otherwise R is still the Shape tool's letter.
    if ((ev.key === 'r' || ev.key === 'R') && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      // Mid-drag it does nothing, but it is still eaten: falling through would
      // pick up the Shape tool with the set in the air.
      if (this.state.moving) return true;
      if (!selectedObjects().length) return false;
      return turnSelection(ev.shiftKey ? -1 : 1);
    }
    if (ev.key !== 'Delete' && ev.key !== 'Backspace') return false;
    if (!selectedObjects().length) return false;
    return deleteSelection();
  },
  overlay(ctx) {
    // Checked against the document, as the panel is: undo a paste and the
    // ring went on marking the spot where the copy had been.
    const set = selectedObjects();
    set.forEach((s, i) => drawRing(ctx, s.layer, s.item, i === 0 && set.length > 1));
    const m = this.state.marquee;
    if (m) {
      const a = R.mapToScreen(Math.min(m.x0, m.x1), Math.min(m.y0, m.y1));
      const b = R.mapToScreen(Math.max(m.x0, m.x1), Math.max(m.y0, m.y1));
      ctx.save();
      ctx.fillStyle = 'rgba(217, 164, 65, 0.10)';
      ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
      ctx.strokeStyle = '#d9a441';
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(a.x + 0.5, a.y + 0.5, b.x - a.x, b.y - a.y);
      ctx.restore();
    }
  },
});

/** The selection mark for one thing. The primary of a set of several gets a
 *  heavier line, so it is clear which one the Selected panel is about. */
function drawRing(ctx, layer, g, primary) {
  ctx.save();
  ctx.strokeStyle = '#d9a441';
  ctx.lineWidth = primary ? 2.5 : 1.5;
  if (g.points) {
    ctx.beginPath();
    g.points.forEach((p, i) => {
      const s = R.mapToScreen(p.x, p.y);
      if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
    });
    ctx.stroke();
  } else if (['notes', 'lights'].includes(layer.kind)) {
    // A pin and a light are centred on their point; the box below is for a
    // stamp, which stands on it. A light's ring is its 16-px grab radius.
    const s = R.mapToScreen(g.x, g.y);
    const r = layer.kind === 'lights' ? 16 * R.view.zoom + 3
      : ((layer.pinSize || NOTE_DEFAULTS.pinSize) / 2) * R.view.zoom + 5;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // A stamp stands on its point, so the box is above it -- above in the
    // stamp's own frame, which a turn has rotated.
    const s = R.mapToScreen(g.x, g.y);
    ctx.translate(s.x, s.y);
    if (g.rot) ctx.rotate(g.rot);
    ctx.strokeRect(-14, -26, 28, 28);
  }
  ctx.restore();
}

/** A point in a stamp's own frame: origin at its foot, y up its height. */
function stampLocal(item, pt) {
  const dx = pt.x - item.x, dy = pt.y - item.y;
  const a = -(item.rot || 0);
  return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) };
}

/** Where a thing is, as a deep copy: its anchor and its points, which are all
 *  a move changes. */
function placeOf(item) {
  const out = {};
  if (item.x != null) { out.x = item.x; out.y = item.y; }
  if (item.points) out.points = item.points.map((p) => ({ ...p }));
  return out;
}

function setPlace(item, place) {
  if (place.x != null) { item.x = place.x; item.y = place.y; }
  if (place.points) item.points = place.points.map((p) => ({ ...p }));
}

/** Rebuild each layer once. Walls and paths go last, because invalidating
 *  either relights, and the light has to be cast against where they are now. */
export function invalidateAll(layers) {
  const list = [...layers];
  for (const l of list) if (!R.castsShadow(l)) R.invalidate(l);
  for (const l of list) if (R.castsShadow(l)) R.invalidate(l);
}

define({
  id: 'pan',
  label: 'Pan',
  icon: 'pan',
  assetKind: null,
  hint: 'Drag to move the map. Space does this from any tool.',
  options: () => ([]),
  down() {}, move() {}, up() {},
});

/* ------------------------------------------------------------- hit testing */

function hitTest(pt) {
  for (let i = app.doc.layers.length - 1; i >= 0; i--) {
    const layer = app.doc.layers[i];
    // layerVisible: a stamp on a layer whose group is hidden must not be
    // selectable, or you can drag and delete things you cannot see.
    if (!layerVisible(app.doc, layer) || layer.locked) continue;
    if (layer.kind === 'objects') {
      for (let j = layer.ops.length - 1; j >= 0; j--) {
        const item = layer.ops[j];
        const img = imageNow(item.asset);
        const w = (img ? img.width : 40) * item.scale, h = (img ? img.height : 40) * item.scale;
        // In the stamp's own frame, which a turn or a tilt has rotated: a
        // stamp turned on its side is clicked where it is drawn.
        const l = stampLocal(item, pt);
        if (l.x >= -w / 2 && l.x <= w / 2 && l.y >= -h && l.y <= 0) {
          return { layer, item };
        }
      }
    } else if (layer.kind === 'labels') {
      for (let j = layer.ops.length - 1; j >= 0; j--) {
        const item = layer.ops[j];
        const reach = (item.size || 24) * 0.8;
        if (item.points && item.points.length > 1) {
          // A label on a curve sits along the curve, not at its anchor.
          if (item.points.some((q) => Math.hypot(q.x - pt.x, q.y - pt.y) < reach)) {
            return { layer, item };
          }
          continue;
        }
        const w = (item.text || '').length * (item.size || 24) * 0.62;
        if (Math.abs(pt.x - item.x) < w / 2 && Math.abs(pt.y - item.y) < reach) {
          return { layer, item };
        }
      }
    } else if (layer.kind === 'notes') {
      const reach = (layer.pinSize || NOTE_DEFAULTS.pinSize) / 2 + 4;
      for (let j = layer.ops.length - 1; j >= 0; j--) {
        const item = layer.ops[j];
        if (Math.hypot(item.x - pt.x, item.y - pt.y) < reach) return { layer, item };
      }
    } else if (layer.kind === 'lights') {
      for (let j = layer.ops.length - 1; j >= 0; j--) {
        const item = layer.ops[j];
        if (Math.hypot(item.x - pt.x, item.y - pt.y) < 16) return { layer, item };
      }
    } else if (layer.kind === 'paths') {
      for (let j = layer.ops.length - 1; j >= 0; j--) {
        const item = layer.ops[j];
        // Along the drawn line, not only at the clicked points: a fence of
        // two posts forty feet apart could otherwise be grabbed only at its
        // ends. A cliff's teeth reach a whole width to one side, and a city
        // wall's towers further than the wall itself, and its gatehouses
        // further again.
        const kind = R.PATH_STYLES[item.style] || {};
        const gated = kind.towered && Array.isArray(item.gates) && item.gates.length;
        const reach = Math.max(10, item.width || 0)
          * (gated ? 1.25 : kind.towered ? 1.15 : item.style === 'cliff' ? 1 : 0.5) + 4;
        if (R.pathDistance(item, pt) < Math.max(10, reach)) return { layer, item };
      }
    } else if (layer.kind === 'walls') {
      for (let j = layer.ops.length - 1; j >= 0; j--) {
        const item = layer.ops[j];
        for (const p of (item.points || [])) {
          if (Math.hypot(p.x - pt.x, p.y - pt.y) < Math.max(10, (layer.thickness || 7) + 4)) {
            return { layer, item };
          }
        }
      }
    } else if (layer.kind === 'regions') {
      // By a vertex, not by the filled area: a region covers half the map and
      // grabbing anything dropped on top of it would make the fill a trap.
      for (let j = layer.ops.length - 1; j >= 0; j--) {
        const item = layer.ops[j];
        for (const p of (item.points || [])) {
          if (Math.hypot(p.x - pt.x, p.y - pt.y) < Math.max(12, item.width || 3)) return { layer, item };
        }
      }
    }
  }
  return null;
}

/* ------------------------------------------------------------------ helper */

function pushPoint(pt, size, width) {
  const pts = live.op.points;
  const last = pts[pts.length - 1];
  const min = Math.max(1.2, size * 0.06);
  if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= min) {
    pts.push(pt);
    if (live.op.widths) live.op.widths.push(width != null ? width : size);
  }
}

/* ------------------------------------------------------------ selection */

// Layer kinds the Select tool can pick things off, as hitTest knows them.
const SELECTABLE = new Set(['objects', 'labels', 'paths', 'regions', 'walls', 'lights', 'notes']);

/** Whether a held thing can still be held: its layer is in this document, the
 *  item is still on it, and the layer is drawn and unlocked. hitTest refuses
 *  hidden and locked layers, and the selection has to agree with it --
 *  something picked up before its layer was locked or hidden could otherwise
 *  still be deleted, cut, moved or edited through the Selected panel. */
function holdable(layer, item) {
  if (!item || !layer || !app.doc || !app.doc.layers.includes(layer)) return false;
  if (!layer.ops || !layer.ops.includes(item)) return false;
  return !layer.locked && layerVisible(app.doc, layer);
}

/** What the Select tool is holding, or null. With a set picked up, this is
 *  the primary: the one the Selected panel edits.
 *
 * Checked against the document every time rather than trusted: the layer can
 * be deleted, the item can be undone away, and a panel bound to something that
 * is no longer on the map would edit a ghost. Only the Select tool has a
 * selection, so picking up any other tool puts the panel away.
 */
export function selectedObject() {
  if (app.tool !== 'select') return null;
  const { grabbed, layer } = TOOLS.select.state;
  if (!holdable(layer, grabbed)) return null;
  return { layer, item: grabbed };
}

/** Everything the Select tool is holding, the primary first, each checked as
 *  selectedObject() checks it. The set is not stored twice: this is the only
 *  reading of it, and anything no longer on the map simply drops out. */
export function selectedObjects() {
  if (app.tool !== 'select') return [];
  const st = TOOLS.select.state;
  const out = [];
  const seen = new Set();
  const add = (layer, item) => {
    if (seen.has(item) || !holdable(layer, item)) return;
    seen.add(item);
    out.push({ layer, item });
  };
  add(st.layer, st.grabbed);
  for (const m of st.more) add(m.layer, m.item);
  return out;
}

function isSelected(item) { return selectedObjects().some((s) => s.item === item); }

/** Replace the whole set. The first entry becomes the primary. */
export function selectObjects(list) {
  const ok = [];
  const seen = new Set();
  for (const s of list || []) {
    if (!s || seen.has(s.item) || !holdable(s.layer, s.item)) continue;
    seen.add(s.item);
    ok.push({ layer: s.layer, item: s.item });
  }
  if (ok.length && app.tool !== 'select') setTool('select');
  setSelection(ok);
  return ok.length;
}

function setSelection(list) {
  const st = TOOLS.select.state;
  // A box dragged with Shift over things already held would otherwise list
  // them twice, and the set would say it held more than it does.
  const seen = new Set();
  list = list.filter((s) => !seen.has(s.item) && seen.add(s.item));
  st.grabbed = list.length ? list[0].item : null;
  st.layer = list.length ? list[0].layer : null;
  st.more = list.slice(1).map((s) => ({ layer: s.layer, item: s.item }));
  emit('selection');
  R.requestDraw();
}

function toggleSelected(layer, item) {
  const set = selectedObjects();
  if (set.some((s) => s.item === item)) setSelection(set.filter((s) => s.item !== item));
  else setSelection(set.concat([{ layer, item }]));
}

function makePrimary(layer, item) {
  const set = selectedObjects();
  setSelection([{ layer, item }].concat(set.filter((s) => s.item !== item)));
}

/** Where a thing is, as the points a box has to enclose to take it: a stamp,
 *  light or pin by the spot it stands on, anything drawn by all of its points
 *  (and a curved label by its anchor as well as its curve). */
function extentPoints(item) {
  const pts = item.points && item.points.length ? item.points.slice() : [];
  if (item.x != null) pts.push({ x: item.x, y: item.y });
  return pts;
}

/** Everything a dragged box wholly encloses, on every layer the Select tool
 *  can pick from. Wholly, not touching: a region covers half the map, and a
 *  box drawn round three doors must not pick up the kingdom they are in. */
function insideBox(box) {
  const x0 = Math.min(box.x0, box.x1), x1 = Math.max(box.x0, box.x1);
  const y0 = Math.min(box.y0, box.y1), y1 = Math.max(box.y0, box.y1);
  const out = [];
  const doc = app.doc;
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    const layer = doc.layers[i];
    if (!SELECTABLE.has(layer.kind) || !layerVisible(doc, layer) || layer.locked) continue;
    for (let j = layer.ops.length - 1; j >= 0; j--) {
      const item = layer.ops[j];
      const pts = extentPoints(item);
      if (pts.length && pts.every((p) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1)) {
        out.push({ layer, item });
      }
    }
  }
  return out;
}

/** Pick up everything on every drawn, unlocked layer the Select tool can
 *  pick from. */
export function selectAll() {
  if (!app.doc) return 0;
  const box = { x0: -Infinity, y0: -Infinity, x1: Infinity, y1: Infinity };
  return selectObjects(insideBox(box));
}

/** Pick up `item` as though it had been clicked with Select -- how the notes
 *  list in the Layers panel hands a note to the Selected panel. Replaces any
 *  set, as a plain click does. */
export function selectObject(layer, item) {
  if (!layer || !layer.ops || !layer.ops.includes(item)) return false;
  if (layer.locked || !layerVisible(app.doc, layer)) return false;
  if (app.tool !== 'select') setTool('select');
  setSelection([{ layer, item }]);
  return true;
}

/** Take what the Select tool is holding off the map, as one undo step
 *  however many layers the set spans. The Delete key, the Selected panel's
 *  button and Cut all come through here. */
export function deleteSelection() {
  // selectedObjects() checks against the document and the tool's state does
  // not: undo the placement of the thing in hand, press Delete, and a dead
  // entry was pushed that threw away the redo of it and one of the 32 slots.
  const set = selectedObjects();
  if (!set.length) { setSelection([]); return false; }
  const gone = new Set(set.map((s) => s.item));
  const layers = [...new Set(set.map((s) => s.layer))];
  const before = new Map(layers.map((l) => [l, l.ops.slice()]));
  for (const l of layers) l.ops = l.ops.filter((o) => !gone.has(o));
  const after = new Map(layers.map((l) => [l, l.ops.slice()]));
  setSelection([]);
  const apply = (ops) => {
    for (const l of layers) l.ops = ops.get(l).slice();
    invalidateAll(layers);
    emit('layers');
  };
  invalidateAll(layers);
  emit('layers');
  pushEntry({
    label: 'Delete',
    undo() { apply(before); },
    redo() { apply(after); },
  });
  markDirty(); scheduleAutosave();
  return true;
}

export function clearSelection() {
  setSelection([]);
}

export function currentTool() { return TOOLS[app.tool] || TOOLS.brush; }

/** The layer a tool will actually write to, given what is selected. */
export function toolTarget(tool) {
  if (!tool.writesTo || !app.doc) return null;
  // A tool that keeps its work on one particular layer says which.
  const own = tool.target && tool.target();
  if (own) return own;
  const current = activeLayer();
  if (current && tool.writesTo.includes(current.kind)) return current;
  return app.doc.layers.find((l) => tool.writesTo.includes(l.kind)) || null;
}

/** Given a layer, the tool that edits it. Used when selecting a layer whose
 *  contents the current tool cannot touch. */
export function toolForLayer(layer) {
  if (!layer) return null;
  for (const tool of Object.values(TOOLS)) {
    if (tool.writesTo && tool.writesTo[0] === layer.kind) return tool.id;
  }
  return null;
}

export function setTool(id) {
  const previous = TOOLS[app.tool];
  if (previous && previous.finish && previous.state && previous.state.points && previous.state.points.length) {
    previous.finish();
  }
  app.tool = TOOLS[id] ? id : 'brush';
  emit('tool');
  R.requestDraw();
}

/* A path, wall or region half clicked out belongs to the map it was started
   on. Left in the tool, it carried over into the next map opened or created,
   and Enter committed the old map's coordinates into the new one. */
on('document', () => {
  for (const tool of Object.values(TOOLS)) {
    if (!tool.state) continue;
    if (Array.isArray(tool.state.points)) tool.state.points = [];
    // A press carried over would start the next map's measurement from the
    // old map's point.
    if ('down' in tool.state) tool.state.down = null;
    if ('placing' in tool.state) tool.state.placing = null;
    if ('from' in tool.state) tool.state.from = null;
    if ('grabbed' in tool.state) { tool.state.grabbed = null; tool.state.layer = null; }
    if ('more' in tool.state) tool.state.more = [];
    if ('marquee' in tool.state) tool.state.marquee = null;
    if ('moving' in tool.state) tool.state.moving = null;
  }
});

export { live, endPaint };

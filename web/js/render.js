/* The renderer.
 *
 * Every layer owns an offscreen canvas at map resolution. Those are composited
 * into one flat canvas, and the flat canvas is what gets blitted to the screen
 * under the view transform — so panning and zooming never re-run any painting,
 * and a brush stroke only re-composites the rectangle it touched.
 */

import { imageNow, library, pattern } from './assets.js';
import { HEIGHT_LIMIT, LAYER_KINDS, NOTE_DEFAULTS, gridLayer, gridStepPx, layerAlpha, layerGM, layerVisible } from './doc.js';
import * as hex from './hex.js';
import * as light from './light.js';
import { forgetGround, groundShowing } from './ground.js';
import { ARMS_DEFAULTS, drawArms } from './arms.js';
import { drawTrace } from './trace.js';
import { clamp, makeCanvas, rng } from './util.js';
import { flattenSpline, sharpen, splineCourse } from './course.js';

export const view = {
  canvas: null, ctx: null, dpr: 1,
  x: 0, y: 0, zoom: 1,
  doc: null,
  flat: null, flatCtx: null,
  live: null, liveCtx: null,          // the stroke in progress
  liveLayer: null, liveErase: false,
  cursor: null,                        // {x, y, r} in map space, for the brush ring
  onAfterDraw: null,
};

const layerCanvases = new Map();
let drawQueued = false;

/* Scratch canvases, kept and reused. Allocating a two-megapixel canvas costs
   more than most of the drawing done on it, and the coastline needs several
   per repaint. */
const scratchPool = new Map();
function scratch(slot, w, h) {
  const key = slot + ':' + w + 'x' + h;
  let c = scratchPool.get(key);
  if (!c) {
    c = makeCanvas(w, h);
    scratchPool.set(key, c);
    if (scratchPool.size > 24) scratchPool.delete(scratchPool.keys().next().value);
  }
  const ctx = c.getContext('2d');
  // Reset the transform before clearing, not after: a pooled canvas that came
  // back with a translate on it cleared the wrong rectangle and left the
  // previous user's pixels behind.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.filter = 'none';
  return c;
}

/** Round a rectangle out to a grid. Two things fall out of this: scratch
 *  canvases come in repeatable sizes so the pool actually hits, and the
 *  downscaled shelf lands on whole source pixels, which is what keeps a
 *  partial repaint identical to a full one. */
function snapBox(box, grid) {
  return {
    x: Math.max(0, Math.floor(box.x / grid) * grid),
    y: Math.max(0, Math.floor(box.y / grid) * grid),
    x1: Math.min(view.doc.width, Math.ceil(box.x1 / grid) * grid),
    y1: Math.min(view.doc.height, Math.ceil(box.y1 / grid) * grid),
  };
}

/* ------------------------------------------------------------------ set-up */

export function initRender(canvasEl) {
  view.canvas = canvasEl;
  view.ctx = canvasEl.getContext('2d');
  resize();
  window.addEventListener('resize', () => { resize(); requestDraw(); });
}

export function resize() {
  const c = view.canvas;
  const rect = c.parentElement.getBoundingClientRect();
  view.dpr = Math.min(window.devicePixelRatio || 1, 2);
  c.width = Math.max(1, Math.round(rect.width * view.dpr));
  c.height = Math.max(1, Math.round(rect.height * view.dpr));
}

export function setDocument(doc) {
  view.doc = doc;
  layerCanvases.clear();
  coastReach.clear();
  legendDrawn.clear();
  forgetGround();
  view.flat = makeCanvas(doc.width, doc.height);
  view.flatCtx = view.flat.getContext('2d');
  view.live = makeCanvas(doc.width, doc.height);
  view.liveCtx = view.live.getContext('2d');
  // The landmass first: a terrain fill bound to it reads its mask, and a map
  // with the terrain layer below the landmass rebuilt that fill against an
  // empty mask and opened with the fill gone.
  for (const layer of doc.layers) if (layer.kind === 'land') rebuildLayer(layer);
  for (const layer of doc.layers) if (layer.kind !== 'land') rebuildLayer(layer);
  compositeAll();
}

/* How far the coast reached the last time each land layer was painted.
 *
 * repaintLand clears only the rectangle it is about to draw, and that
 * rectangle is grown from the *current* shelf and ink widths. Narrow them --
 * or turn the shallow water off -- and the wider band painted a moment ago
 * falls outside the clear and stays on the canvas, in 64-px steps, until
 * something forces a full rebuild. A rebuild clears the whole canvas, so the
 * map came back from disk without the band that was on screen, which is
 * invariant (a). Clearing as far as the widest reach so far costs one number
 * a layer.
 */
const coastReach = new Map();

export function canvasFor(layer) {
  let c = layerCanvases.get(layer.id);
  if (!c) {
    c = makeCanvas(view.doc.width, view.doc.height);
    layerCanvases.set(layer.id, c);
  }
  return c;
}

export function maskFor(layer) {
  const key = layer.id + ':mask';
  let c = layerCanvases.get(key);
  if (!c) {
    c = makeCanvas(view.doc.width, view.doc.height);
    layerCanvases.set(key, c);
  }
  return c;
}

/* --------------------------------------------------------------- view maths */

export function screenToMap(sx, sy) {
  return { x: (sx - view.x) / view.zoom, y: (sy - view.y) / view.zoom };
}

export function mapToScreen(mx, my) {
  return { x: mx * view.zoom + view.x, y: my * view.zoom + view.y };
}

export function fitView(margin = 28) {
  const w = view.canvas.width / view.dpr, h = view.canvas.height / view.dpr;
  const z = Math.min((w - margin * 2) / view.doc.width, (h - margin * 2) / view.doc.height);
  view.zoom = z;
  view.x = (w - view.doc.width * z) / 2;
  view.y = (h - view.doc.height * z) / 2;
  requestDraw();
}

/** Bring a map point into view, if it is not already comfortably in it. A
 *  view that jumps when what you asked for was already on screen loses your
 *  place for nothing. */
export function centreOn(mx, my) {
  const w = view.canvas.width / view.dpr, h = view.canvas.height / view.dpr;
  const s = mapToScreen(mx, my);
  if (s.x > w * 0.1 && s.x < w * 0.9 && s.y > h * 0.1 && s.y < h * 0.9) return;
  view.x = w / 2 - mx * view.zoom;
  view.y = h / 2 - my * view.zoom;
  requestDraw();
}

export function zoomAt(sx, sy, factor) {
  const before = screenToMap(sx, sy);
  view.zoom = clamp(view.zoom * factor, 0.03, 16);
  const after = screenToMap(sx, sy);
  view.x += (after.x - before.x) * view.zoom;
  view.y += (after.y - before.y) * view.zoom;
  requestDraw();
}

/* -------------------------------------------------------------- brush paths */

function strokePath(ctx, points, width, softness, widths) {
  if (widths && widths.length === points.length) return taperedPath(ctx, points, widths, softness);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = width;
  ctx.strokeStyle = '#fff';
  ctx.fillStyle = '#fff';
  if (softness > 0.01) ctx.filter = `blur(${(softness * width * 0.25).toFixed(2)}px)`;
  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(points[0].x, points[0].y, width / 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length - 1; i++) {
      const mx = (points[i].x + points[i + 1].x) / 2;
      const my = (points[i].y + points[i + 1].y) / 2;
      ctx.quadraticCurveTo(points[i].x, points[i].y, mx, my);
    }
    const last = points[points.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  }
  ctx.restore();
}

/** A stroke whose width changes along its length.
 *
 * It cannot be one stroked polyline, so it is stamped: overlapping discs whose
 * radius follows the recorded width. They go down opaque into a buffer and the
 * buffer is blurred once on the way in — blurring each disc as it is drawn
 * instead makes their soft edges add up, and a soft brush comes out hard. */
function taperedPath(ctx, points, widths, softness) {
  const src = ctx.canvas;
  const tmp = makeCanvas(src.width, src.height);
  const t = tmp.getContext('2d');
  t.setTransform(ctx.getTransform());
  t.fillStyle = '#fff';
  const dab = (x, y, w) => {
    t.beginPath();
    t.arc(x, y, Math.max(0.5, w / 2), 0, Math.PI * 2);
    t.fill();
  };
  if (points.length === 1) {
    dab(points[0].x, points[0].y, widths[0]);
  } else {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      const wa = widths[i - 1], wb = widths[i];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      // A fifth of the narrower radius keeps the run smooth at any width.
      const step = Math.max(0.8, Math.min(wa, wb) * 0.2);
      const n = Math.max(1, Math.ceil(len / step));
      for (let k = 0; k <= n; k++) {
        const u = k / n;
        dab(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, wa + (wb - wa) * u);
      }
    }
  }
  const widest = Math.max.apply(null, widths);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (softness > 0.01) ctx.filter = `blur(${(softness * widest * 0.25).toFixed(2)}px)`;
  ctx.drawImage(tmp, 0, 0);
  ctx.restore();
}

/** Every brush here is the same pipeline — draw a shape, pour a texture into
 *  it — and they differ only in the shape. This is that shape. */
function drawBrushMask(ctx, op) {
  const soft = op.hardness != null ? 1 - op.hardness : 0.35;
  if (op.mode === 'dabs') return dabMask(ctx, op, soft);
  if (op.mode === 'shape') return shapeMask(ctx, op, soft);
  return strokePath(ctx, op.points, op.size, soft, op.widths);
}

/** Separate dabs rather than a continuous line: broken, mottled coverage, the
 *  way ground cover actually reads on a map. */
function dabMask(ctx, op, soft) {
  const rand = rng(op.seed || 1);
  const spacing = Math.max(2, op.size * (op.spacing != null ? op.spacing : 0.5));
  const jitter = op.jitter != null ? op.jitter : 0.7;
  ctx.save();
  ctx.fillStyle = '#fff';
  if (soft > 0.01) ctx.filter = 'blur(' + (soft * op.size * 0.16).toFixed(2) + 'px)';
  const dab = (x, y) => {
    const r = (op.size / 2) * (0.3 + rand() * 0.5) * (1 + (op.sizeJitter || 0) * (rand() - 0.5) * 2);
    ctx.beginPath();
    ctx.arc(x + (rand() - 0.5) * op.size * jitter, y + (rand() - 0.5) * op.size * jitter,
            Math.max(1, r), 0, Math.PI * 2);
    ctx.fill();
  };
  const pts = op.points;
  const density = Math.max(1, op.density || 3);
  if (pts.length === 1) for (let i = 0; i < density * 3; i++) dab(pts[0].x, pts[0].y);
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    let t = carry;
    while (t < seg) {
      const f = t / (seg || 1);
      for (let k = 0; k < density; k++) dab(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f);
      t += spacing;
    }
    carry = t - seg;
  }
  ctx.restore();
}

function shapeMask(ctx, op, soft) {
  const pts = op.points;
  ctx.save();
  ctx.fillStyle = '#fff';
  if (soft > 0.01) ctx.filter = 'blur(' + (soft * 14).toFixed(2) + 'px)';
  ctx.beginPath();
  if (op.shape === 'ellipse' && pts.length >= 2) {
    ctx.ellipse((pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2,
                Math.abs(pts[1].x - pts[0].x) / 2, Math.abs(pts[1].y - pts[0].y) / 2,
                0, 0, Math.PI * 2);
  } else if (op.shape === 'rect' && pts.length >= 2) {
    ctx.rect(Math.min(pts[0].x, pts[1].x), Math.min(pts[0].y, pts[1].y),
             Math.abs(pts[1].x - pts[0].x), Math.abs(pts[1].y - pts[0].y));
  } else if (op.shape === 'land' || op.shape === 'sea') {
    // Bound to the landmass rather than to a frozen outline: redraw the coast
    // and the fill follows it, which is what you want when the whole point of
    // the fill was "this continent is grassland".
    const land = view.doc.layers.find((l) => l.kind === 'land');
    ctx.restore();
    if (!land) return;
    const mask = maskFor(land);
    if (op.shape === 'land') {
      ctx.drawImage(mask, 0, 0);
    } else {
      ctx.save();
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, view.doc.width, view.doc.height);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.drawImage(mask, 0, 0);
      ctx.restore();
    }
    return;
  } else if (op.shape === 'all') {
    ctx.rect(0, 0, view.doc.width, view.doc.height);
  } else if (op.rings) {
    // A generated dungeon floor (dungeon.js): closed rings of cell corners,
    // filled even-odd as generated land is, so a pillar of rock inside a hall
    // is a hole and the rock around a dungeon is the frame minus its rings.
    for (const ring of op.rings) {
      for (let i = 0; i + 1 < ring.length; i += 2) {
        if (i === 0) ctx.moveTo(ring[0], ring[1]); else ctx.lineTo(ring[i], ring[i + 1]);
      }
      ctx.closePath();
    }
    ctx.fill('evenodd');
    ctx.restore();
    return;
  } else {
    pts.forEach((pt, i) => (i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y)));
    ctx.closePath();
  }
  ctx.fill();
  ctx.restore();
}

export function shapeBox(op, pad = 30) {
  if (op.shape === 'land' || op.shape === 'sea' || op.shape === 'all' || !op.points.length) {
    return { x: 0, y: 0, x1: view.doc.width, y1: view.doc.height };
  }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const pt of op.points) {
    x0 = Math.min(x0, pt.x); x1 = Math.max(x1, pt.x);
    y0 = Math.min(y0, pt.y); y1 = Math.max(y1, pt.y);
  }
  return {
    x: Math.max(0, Math.floor(x0 - pad)), y: Math.max(0, Math.floor(y0 - pad)),
    x1: Math.min(view.doc.width, Math.ceil(x1 + pad)),
    y1: Math.min(view.doc.height, Math.ceil(y1 + pad)),
  };
}

/** The reach of a stroke. Any box function must agree with this one, or a
 *  full rebuild clips what the incremental repaint drew. A tapered stroke is
 *  measured by its widest point, which is the only width that reaches. */
export function strokeBox(points, width, softness, pad = 4) {
  const grow = width / 2 + softness * width * 0.5 + pad;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of points) {
    if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x;
    if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y;
  }
  return {
    x: Math.max(0, Math.floor(x0 - grow)),
    y: Math.max(0, Math.floor(y0 - grow)),
    w: 0, h: 0,
    x1: Math.min(view.doc.width, Math.ceil(x1 + grow)),
    y1: Math.min(view.doc.height, Math.ceil(y1 + grow)),
  };
}

/** Paint one stroke op onto a context, textured and soft-edged.
 *  The mask is drawn first and the texture poured into it, so overlapping
 *  segments inside a single stroke never darken each other. */
export function applyStroke(targetCtx, op, box) {
  const w = view.doc.width, h = view.doc.height;
  const bx = box ? box.x : 0, by = box ? box.y : 0;
  const bw = box ? box.x1 - box.x : w, bh = box ? box.y1 - box.y : h;
  if (bw <= 0 || bh <= 0) return;

  const mask = makeCanvas(bw, bh);
  const mctx = mask.getContext('2d');
  mctx.translate(-bx, -by);
  drawBrushMask(mctx, op);

  if (op.erase) {
    targetCtx.save();
    targetCtx.globalCompositeOperation = 'destination-out';
    targetCtx.globalAlpha = op.opacity != null ? op.opacity : 1;
    targetCtx.drawImage(mask, bx, by);
    targetCtx.restore();
    return;
  }

  const paint = makeCanvas(bw, bh);
  const pctx = paint.getContext('2d');
  const pat = op.tex ? pattern(pctx, op.tex, op.scale || 1) : null;
  if (pat) {
    pctx.save();
    pctx.translate(-bx, -by);
    pctx.fillStyle = pat;
    pctx.fillRect(bx, by, bw, bh);
    pctx.restore();
  } else {
    pctx.fillStyle = op.color || '#888';
    pctx.fillRect(0, 0, bw, bh);
  }
  pctx.globalCompositeOperation = 'destination-in';
  pctx.drawImage(mask, 0, 0);

  targetCtx.save();
  targetCtx.globalCompositeOperation = op.blend || 'source-over';
  targetCtx.globalAlpha = op.opacity != null ? op.opacity : 1;
  targetCtx.drawImage(paint, bx, by);
  targetCtx.restore();
}

/** A mask-only stroke, for the landmass layer. */
export function applyMaskStroke(maskCtx, op, box) {
  const bx = box ? box.x : 0, by = box ? box.y : 0;
  maskCtx.save();
  maskCtx.globalCompositeOperation = op.erase ? 'destination-out' : 'source-over';
  maskCtx.globalAlpha = op.opacity != null ? op.opacity : 1;
  if (op.rings) {
    // Generated land (generate.js): closed polygons, filled even-odd so a lake
    // inside a continent, and an island inside the lake, come out as holes and
    // land again without anyone having to say which ring is which.
    maskCtx.fillStyle = '#fff';
    maskCtx.beginPath();
    for (const ring of op.rings) {
      for (let i = 0; i + 1 < ring.length; i += 2) {
        if (i === 0) maskCtx.moveTo(ring[0], ring[1]); else maskCtx.lineTo(ring[i], ring[i + 1]);
      }
      maskCtx.closePath();
    }
    maskCtx.fill('evenodd');
    maskCtx.restore();
    return;
  }
  // op.widths, like drawBrushMask: without them the mask was always stroked
  // at a uniform op.size, so a tapered coastline under the cursor snapped to
  // full width the instant the button came up.
  strokePath(maskCtx, op.points, op.size, op.hardness != null ? 1 - op.hardness : 0.2, op.widths);
  maskCtx.restore();
}

/* ------------------------------------------------------------ scatter brush */

export function applyScatter(ctx, op, style) {
  const rand = rng(op.seed || 1);
  for (const item of scatterItems(op, rand)) {
    const img = imageNow(item.asset);
    if (!img) continue;
    // The style is the layer: drop shadow and tint live there, and leaving it
    // off here meant a scatter previewed flat and then gained every shadow at
    // once on release. renderObjects has always passed it.
    drawSprite(ctx, img, item, style);
  }
}

export function scatterItems(op, rand = rng(op.seed || 1)) {
  const out = [];
  const spacing = Math.max(4, op.spacing || op.size * 0.5);
  let carry = 0;
  const pts = op.points;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    let t = carry;
    while (t < seg) {
      const f = t / (seg || 1);
      const jitter = (op.jitter || 0) * op.size;
      out.push({
        asset: op.assets[(rand() * op.assets.length) | 0],
        x: a.x + (b.x - a.x) * f + (rand() - 0.5) * jitter,
        y: a.y + (b.y - a.y) * f + (rand() - 0.5) * jitter,
        scale: (op.scale || 1) * (1 + (rand() - 0.5) * (op.sizeJitter || 0)),
        rot: (rand() - 0.5) * (op.rotJitter || 0),
        flip: op.flip && rand() < 0.5,
      });
      t += spacing * (0.7 + rand() * 0.6);
    }
    carry = t - seg;
  }
  if (!out.length && pts.length) {
    out.push({ asset: op.assets[0], x: pts[0].x, y: pts[0].y, scale: op.scale || 1, rot: 0 });
  }
  return out;
}

/* A silhouette of a sprite in one flat colour, which is all both the shadow
   and the tint need. Cached, because a forest is hundreds of stamps drawn from
   a handful of images, and rebuilding the silhouette for each one is the
   difference between instant and noticeable. */
const spriteFx = new Map();

function silhouette(img, key, colour) {
  const cached = spriteFx.get(key);
  if (cached) return cached;
  const c = makeCanvas(img.width, img.height);
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = colour;
  x.fillRect(0, 0, c.width, c.height);
  spriteFx.set(key, c);
  if (spriteFx.size > 160) spriteFx.delete(spriteFx.keys().next().value);
  return c;
}

/** Rescanning the asset folder can put different art behind the same id. */
export function forgetSpriteFx() { spriteFx.clear(); }

export function drawSprite(ctx, img, item, style) {
  const w = img.width * item.scale;
  const h = img.height * item.scale;
  const alpha = item.opacity != null ? item.opacity : 1;
  const shadow = style && style.shadow > 0 ? style.shadow : 0;
  const tint = style && style.tintStrength > 0 && style.tint ? style.tintStrength : 0;

  if (shadow && item.asset) {
    const colour = style.shadowColor || '#241c10';
    const ang = ((style.shadowAngle != null ? style.shadowAngle : 55) * Math.PI) / 180;
    const dist = h * (style.shadowLength != null ? style.shadowLength : 0.16);
    const blur = h * (style.shadowBlur != null ? style.shadowBlur : 0.05);
    ctx.save();
    ctx.globalAlpha = alpha * shadow;
    if (blur > 0.3) ctx.filter = `blur(${blur.toFixed(2)}px)`;
    ctx.translate(item.x + Math.cos(ang) * dist, item.y + Math.sin(ang) * dist);
    if (item.rot) ctx.rotate(item.rot);
    if (item.flip) ctx.scale(-1, 1);
    ctx.drawImage(silhouette(img, item.asset + '|s|' + colour, colour), -w / 2, -h, w, h);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(item.x, item.y);
  if (item.rot) ctx.rotate(item.rot);
  if (item.flip) ctx.scale(-1, 1);
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, -w / 2, -h, w, h);      // anchored at the foot, like a map symbol
  if (tint && item.asset) {
    // A wash of colour over the symbol rather than a replacement of it: the
    // linework has to stay readable, or a tinted forest is a green blob.
    ctx.globalAlpha = alpha * tint;
    ctx.drawImage(silhouette(img, item.asset + '|t|' + style.tint, style.tint), -w / 2, -h, w, h);
  }
  ctx.restore();
}

/* ------------------------------------------------------------ layer drawing */

export function rebuildLayer(layer) {
  forgetGround();
  const c = canvasFor(layer);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);

  switch (layer.kind) {
    case 'water':
    case 'floor':   return renderFill(layer, ctx);
    case 'land':    return renderLand(layer, ctx);
    case 'raster':  return renderRaster(layer, ctx);
    case 'objects': return renderObjects(layer, ctx);
    case 'paths':   return renderPaths(layer, ctx);
    case 'regions': return renderRegions(layer, ctx);
    case 'difficult': return renderDifficult(layer, ctx);
    case 'elevation': return renderElevation(layer, ctx);
    case 'walls':   return renderWalls(layer, ctx);
    case 'lights':  return renderLights(layer, ctx);
    case 'labels':  return renderLabels(layer, ctx);
    case 'notes':   return renderNotes(layer, ctx);
    case 'group':   return undefined;              // a folder draws nothing
    case 'grid':    return renderGrid(layer, ctx);
    case 'paper':   return renderPaper(layer, ctx);
    case 'frame':   return renderFrame(layer, ctx);
    case 'trace':   return renderTrace(layer, ctx);
    default:
      // A kind an extension taught us about.
      if (view.renderCustomLayer) view.renderCustomLayer(layer, ctx);
      return undefined;
  }
}

/* A trace image arrives after the rebuild that asked for it: the file is read
 * from the map's folder on first draw. When it lands the layer is rebuilt --
 * if it is still on the map on screen, since another map may have been opened
 * in the meantime -- and anyone listening (the Layers panel, which says when a
 * picture is missing) is told. */
function renderTrace(layer, ctx) {
  const doc = view.doc;
  drawTrace(ctx, layer, doc, () => {
    if (view.doc !== doc || !doc.layers.includes(layer)) return;
    rebuildLayer(layer);
    compositeAll(); requestDraw();
    if (view.onTraceLoaded) view.onTraceLoaded(layer);
  });
}

function renderFill(layer, ctx) {
  const pat = layer.texture ? pattern(ctx, layer.texture, layer.scale || 1) : null;
  ctx.fillStyle = pat || layer.color || '#2a4f74';
  ctx.fillRect(0, 0, view.doc.width, view.doc.height);
}

export function opBox(op) {
  if (op.mode === 'shape') return shapeBox(op);
  if (op.mode === 'dabs') return dabsBox(op);
  return strokeBox(op.points, op.size, 1 - (op.hardness || 0));
}

/** A dab lands up to half the jitter off the path and is wider than the brush
 *  is soft, so strokeBox's reach cut dabs off along a straight edge -- on
 *  screen and on reload alike. The numbers are dabMask's own: the furthest
 *  centre, the largest radius, and three deviations of its blur. */
function dabsBox(op) {
  const jitter = op.jitter != null ? op.jitter : 0.7;
  const soft = op.hardness != null ? 1 - op.hardness : 0.35;
  const reach = op.size * (0.5 * jitter + 0.4 * (1 + (op.sizeJitter || 0)) + 0.48 * soft);
  return strokeBox(op.points, 0, 0, reach + 4);
}

/** Blur what is already on the layer, under the brush. Unlike every other
 *  brush this one reads the layer it draws on, which is why it has to be
 *  replayed in order when a layer is rebuilt from its ops. */
export function applySoften(targetCtx, canvas, op, box) {
  const bw = box.x1 - box.x, bh = box.y1 - box.y;
  if (bw <= 0 || bh <= 0) return;
  // The soften brush is a live drag tool, so this box grows with the stroke
  // and would churn the scratch pool a frame at a time. See compositeAll.
  const blurred = makeCanvas(bw, bh);
  const bctx = blurred.getContext('2d');
  bctx.filter = 'blur(' + Math.max(0.5, (op.strength || 0.5) * 10).toFixed(1) + 'px)';
  bctx.drawImage(canvas, box.x, box.y, bw, bh, 0, 0, bw, bh);
  bctx.filter = 'none';
  const mask = makeCanvas(bw, bh);
  const mctx = mask.getContext('2d');
  mctx.save();
  mctx.translate(-box.x, -box.y);
  strokePath(mctx, op.points, op.size, 0.7);
  mctx.restore();
  bctx.globalCompositeOperation = 'destination-in';
  bctx.drawImage(mask, 0, 0);
  targetCtx.drawImage(blurred, box.x, box.y);
}

function renderRaster(layer, ctx) {
  for (const op of layer.ops) {
    if (op.t === 'soften') applySoften(ctx, ctx.canvas, op, opBox(op));
    else if (op.t === 'stroke') applyStroke(ctx, op, opBox(op));
    else if (op.t === 'scatter') applyScatter(ctx, op);
    else if (op.t === 'fill') {
      ctx.save();
      ctx.fillStyle = pattern(ctx, op.tex, op.scale || 1) || op.color || '#888';
      ctx.globalAlpha = op.opacity != null ? op.opacity : 1;
      ctx.fillRect(0, 0, view.doc.width, view.doc.height);
      ctx.restore();
    } else if (op.t === 'clear') {
      ctx.clearRect(0, 0, view.doc.width, view.doc.height);
    }
  }
}

/* The coastline is expensive to grow and cheap to recolour, so the two are
   separated: the shelf and the ink line are cached as plain alpha, keyed to the
   geometry that produced them, and colour is applied when they are drawn. That
   is why dragging a colour picker is instant while dragging a width slider is
   not. */
function geometryKey(layer) {
  const c = layer.coast || {};
  return [c.shallow ? 1 : 0, c.shallowWidth || 0, c.shallowSteps || 0,
          c.ink ? 1 : 0, c.inkWidth || 0].join('/');
}

/* The shelf and the ink line are kept as plain alpha, and colour is applied
   when they are drawn. Three different things can invalidate them, and they
   cost very different amounts:
     - a coast colour changed        nothing to rebuild
     - a stroke was painted          the shelf, and the ink under that stroke
     - a width or the whole map      everything
   Treating those as one case is what made dragging a colour picker crawl. */
function coastShape(layer, mask, dirty) {
  const slot = layer.id + ':shape';
  let shape = layerCanvases.get(slot);
  const key = geometryKey(layer);
  const coast = layer.coast || {};

  if (!shape || shape.key !== key || shape.width !== mask.width) {
    shape = {
      key,
      width: mask.width,
      shelf: makeCanvas(Math.ceil(mask.width * SHELF_SCALE), Math.ceil(mask.height * SHELF_SCALE)),
      ink: makeCanvas(mask.width, mask.height),
    };
    layerCanvases.set(slot, shape);
    dirty = { x: 0, y: 0, x1: mask.width, y1: mask.height };
  }
  if (!dirty) return shape;

  if (coast.shallow) growShelf(layer, mask, coast, shape.shelf);
  else shape.shelf.getContext('2d').clearRect(0, 0, shape.shelf.width, shape.shelf.height);

  if (coast.ink) growInk(mask, coast, shape.ink, dirty);
  else shape.ink.getContext('2d').clearRect(0, 0, shape.ink.width, shape.ink.height);

  return shape;
}

/** Concentric dilations of the mask, stacked. A sea chart shows depth in steps,
 *  and the banding is what reads as shallow water rather than as a halo. Always
 *  whole-canvas: it is small enough that partial work would not pay, and the
 *  fixed grid is what keeps a repaint identical to a fresh load. */
function growShelf(layer, mask, coast, out) {
  const ctx = out.getContext('2d');
  ctx.clearRect(0, 0, out.width, out.height);
  const small = smallMask(layer, mask);
  const width = coast.shallowWidth || 26;
  const steps = Math.max(1, coast.shallowSteps || 3);
  for (let i = steps; i >= 1; i--) {
    const grown = dilate(small, width * (i / steps) * SHELF_SCALE, 12, 'band');
    ctx.globalAlpha = 0.34;
    ctx.drawImage(grown, 0, 0);
  }
  ctx.globalAlpha = 1;
}

/** The ring between the mask and itself grown by the line width, rebuilt only
 *  inside the rectangle the mask actually changed. The crop carries a margin
 *  the width of the line, so the ring inside that rectangle is what a
 *  whole-canvas rebuild would have produced. */
function growInk(mask, coast, out, dirty) {
  const r = coast.inkWidth || 2.5;
  // The ring stands up to r outside the mask, so it can change past the
  // stroke's own reach. Snapping alone usually hid that; a stroke ending a few
  // pixels short of a grid line left the new ring beyond it out of the cache
  // until a reload drew it.
  const grow = Math.ceil(r) + 1;
  const box = snapBox({ x: dirty.x - grow, y: dirty.y - grow,
                        x1: dirty.x1 + grow, y1: dirty.y1 + grow }, SHELF_GRID);
  const m = SHELF_GRID;
  const wide = snapBox({ x: box.x - m, y: box.y - m, x1: box.x1 + m, y1: box.y1 + m }, SHELF_GRID);
  const bw = box.x1 - box.x, bh = box.y1 - box.y;
  if (bw <= 0 || bh <= 0) return;
  const crop = region(mask, wide, 1, 'inkcrop');
  const ring = dilate(crop, r, 8, 'ink');
  const rctx = ring.getContext('2d');
  rctx.globalCompositeOperation = 'destination-out';
  rctx.drawImage(crop, 0, 0);
  const ctx = out.getContext('2d');
  ctx.clearRect(box.x, box.y, bw, bh);
  ctx.drawImage(ring, box.x - wide.x, box.y - wide.y, bw, bh, box.x, box.y, bw, bh);
}

/** Draw a region of a cached alpha mask, tinted. */
function tintInto(ctx, alpha, srcScale, colour, box, bw, bh) {
  const tint = scratch('tint', bw, bh);
  const tctx = tint.getContext('2d');
  tctx.drawImage(alpha,
                 box.x * srcScale, box.y * srcScale, bw * srcScale, bh * srcScale,
                 0, 0, bw, bh);
  tctx.globalCompositeOperation = 'source-in';
  tctx.fillStyle = colour;
  tctx.fillRect(0, 0, bw, bh);
  ctx.drawImage(tint, box.x, box.y);
}

export function rebuildLandMask(layer) {
  const mask = maskFor(layer);
  const mctx = mask.getContext('2d');
  mctx.clearRect(0, 0, mask.width, mask.height);
  for (const op of layer.ops) {
    if (op.t === 'stroke') applyMaskStroke(mctx, op, null);
    else if (op.t === 'clear') mctx.clearRect(0, 0, mask.width, mask.height);
  }
  layer.__maskVersion = (layer.__maskVersion | 0) + 1;
  return mask;
}

/** The area a layer's strokes actually cover, so none of the coastline work
 *  touches the empty half of a 2048-pixel canvas. */
function opsBox(layer, pad) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const op of layer.ops) {
    // The same reach strokeBox uses. A soft brush lays down alpha well beyond
    // half its width, and a box that stops at the nominal edge clips the mask —
    // which showed up as a map that changed slightly when it was reloaded.
    const soft = 1 - (op.hardness || 0);
    const grow = (op.size || 0) / 2 + soft * (op.size || 0) * 0.5 + 4;
    for (const pt of op.points || []) {
      if (pt.x - grow < x0) x0 = pt.x - grow;
      if (pt.x + grow > x1) x1 = pt.x + grow;
      if (pt.y - grow < y0) y0 = pt.y - grow;
      if (pt.y + grow > y1) y1 = pt.y + grow;
    }
  }
  if (x1 < x0) return null;
  return {
    x: Math.max(0, Math.floor(x0 - pad)),
    y: Math.max(0, Math.floor(y0 - pad)),
    x1: Math.min(view.doc.width, Math.ceil(x1 + pad)),
    y1: Math.min(view.doc.height, Math.ceil(y1 + pad)),
  };
}

/** Copy a rectangle of a mask into its own canvas, optionally shrunk. Working
 *  small is what makes the shelf affordable: it is a soft, large-scale feature
 *  and nobody can tell it was computed at a third of the resolution. */
function region(mask, box, scale, slot) {
  const bw = box.x1 - box.x, bh = box.y1 - box.y;
  const c = scratch(slot || 'region', Math.max(1, Math.ceil(bw * scale)), Math.max(1, Math.ceil(bh * scale)));
  c.getContext('2d').drawImage(mask, box.x, box.y, bw, bh, 0, 0, c.width, c.height);
  return c;
}

const SHELF_SCALE = 0.25;
const SHELF_GRID = 64;      // boxes snap to this, so 0.25 lands on whole pixels

/** A whole-canvas copy of the land mask at shelf resolution, refreshed in one
 *  draw whenever the coastline is repainted. */
function smallMask(layer, mask) {
  const key = layer.id + ':small';
  let c = layerCanvases.get(key);
  if (!c || c.width !== Math.ceil(mask.width * SHELF_SCALE)) {
    c = makeCanvas(Math.ceil(mask.width * SHELF_SCALE), Math.ceil(mask.height * SHELF_SCALE));
    layerCanvases.set(key, c);
  }
  const cx = c.getContext('2d');
  cx.clearRect(0, 0, c.width, c.height);
  cx.drawImage(mask, 0, 0, c.width, c.height);
  return c;
}

/** Grow a mask by r pixels by stamping it round a circle. */
function dilate(src, r, steps, slot) {
  const out = scratch(slot || 'dilate', src.width, src.height);
  const ctx = out.getContext('2d');
  ctx.drawImage(src, 0, 0);
  if (r <= 0.4) return out;
  const n = steps || Math.max(8, Math.min(20, Math.ceil(r * 2)));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    ctx.drawImage(src, Math.cos(a) * r, Math.sin(a) * r);
  }
  return out;
}

/** The landmass layer is the reason maps made here look like maps: a painted
 *  mask, a banded shallow-water shelf derived from it, the land texture poured
 *  into it, and an ink line traced round the edge. */
function renderLand(layer, ctx) {
  rebuildLandMask(layer);
  const coast = layer.coast || {};
  const pad = (coast.shallow ? (coast.shallowWidth || 26) : 0) + (coast.inkWidth || 0) + 8;
  // rebuildLayer has just cleared the whole canvas, so nothing older survives
  // and the reach starts again from this one.
  coastReach.set(layer.id, pad);
  // The cached ink is wiped first so nothing survives from a shape that has
  // since been undone -- and before the early return, not after it: a cleared
  // landmass has no box, so the old coast's ink stayed cached under an
  // unchanged geometry key and came back in pieces round the next thing
  // painted near it, or everywhere at the next colour change.
  const shape = layerCanvases.get(layer.id + ':shape');
  if (shape && shape.ink) shape.ink.getContext('2d').clearRect(0, 0, shape.ink.width, shape.ink.height);
  const box = opsBox(layer, pad);
  if (!box) return;
  // A full rebuild only has to regrow the coast where there is any coast.
  paintLand(layer, ctx, box, opsBox(layer, (layer.coast || {}).inkWidth || 4));
}

/** Redraw the land layer inside one rectangle. Releasing a brush only changes
 *  the ground under that stroke, so rebuilding the whole coastline — shelf,
 *  ink and all — for every dab is work nobody asked for. */
export function paintLand(layer, ctx, box, dirty) {
  const mask = maskFor(layer);
  const coast = layer.coast || {};
  box = snapBox(box, SHELF_GRID);
  const bw = box.x1 - box.x, bh = box.y1 - box.y;
  if (bw <= 0 || bh <= 0) return;
  const shape = coastShape(layer, mask, dirty);
  ctx.clearRect(box.x, box.y, bw, bh);

  if (shape.shelf) {
    tintInto(ctx, shape.shelf, SHELF_SCALE, coast.shallowColor || '#7fb4cd', box, bw, bh);
  }

  const land = scratch('land', bw, bh);
  const lctx = land.getContext('2d');
  const pat = layer.texture ? pattern(lctx, layer.texture, layer.scale || 1) : null;
  lctx.save();
  lctx.translate(-box.x, -box.y);
  lctx.fillStyle = pat || layer.color || '#7c9a52';
  lctx.fillRect(box.x, box.y, bw, bh);
  lctx.restore();
  lctx.globalCompositeOperation = 'destination-in';
  lctx.drawImage(mask, box.x, box.y, bw, bh, 0, 0, bw, bh);
  ctx.drawImage(land, box.x, box.y);

  if (shape.ink) {
    tintInto(ctx, shape.ink, 1, coast.inkColor || '#4a3a24', box, bw, bh);
  }
}

/** Redraw the landmass from the mask it already has.
 *
 * Changing a coast colour, a shelf width or the ground texture does not change
 * the shape anyone painted, so there is no reason to replay every stroke to
 * find out what that shape was. Colour changes hit the cached alpha and cost
 * two tint passes; width changes regrow the shape but still skip the mask. */
export function repaintLand(layer, reachThen = 0) {
  const coast = layer.coast || {};
  const pad = (coast.shallow ? (coast.shallowWidth || 26) : 0) + (coast.inkWidth || 0) + 8;
  // Cleared as far as the coast has ever reached on this layer, drawn as far
  // as it reaches now -- see coastReach. The box is still snapped to
  // SHELF_GRID inside paintLand, so widening it by whole grid steps moves
  // nothing the shelf downscale depends on. `reachThen` is for an undo that
  // has just put back pixels drawn under an older, wider shelf.
  const reach = Math.max(pad, coastReach.get(layer.id) || 0, reachThen);
  coastReach.set(layer.id, pad);
  const box = opsBox(layer, reach);
  if (!box) return;
  paintLand(layer, canvasFor(layer).getContext('2d'), box);
  compositeAll(snapBox(box, SHELF_GRID));
  requestDraw();
}

/** Undo restored mask pixels behind the renderer's back; tell the coast cache
 *  which rectangle it can no longer trust. */
export function invalidateCoast(layer, dirty) {
  const mask = maskFor(layer);
  coastShape(layer, mask, dirty || { x: 0, y: 0, x1: mask.width, y1: mask.height });
}

/** Add one stroke to the persistent land mask, without replaying the rest. */
export function applyLandOp(layer, op) {
  applyMaskStroke(maskFor(layer).getContext('2d'), op, null);
  layer.__maskVersion = (layer.__maskVersion | 0) + 1;
}

function renderObjects(layer, ctx) {
  const items = layer.ops.slice().sort((a, b) => a.y - b.y);   // painter's order
  for (const item of items) {
    const img = imageNow(item.asset);
    if (img) drawSprite(ctx, img, item, layer);
  }
}

export function pathGeometry(item) {
  const pts = item.points;
  if (pts.length < 2) return null;
  return pts;
}

/* ----------------------------------------------------- difficult terrain */

/* Each marked square drawn where the grid has it, in the conventions printed
 * battle maps use: hatching (crossed for the worst ground), a triangle to a
 * square, or a plain wash. Hatching is laid along lines of the whole map, not
 * of each square, so a run of marked squares reads as one patch of ground,
 * and its rim is drawn only where it meets unmarked squares for the same
 * reason. Drawn from the ops and the grid alone, so a reopened map matches. */

export const DIFFICULT_DEFAULTS = { color: '#8c4a2f', mark: 'hatch' };

/* ---------------------------------------------------------------- heights */

/* A raised square is washed lighter and a sunken one darker, the more the
 * further it stands from the ground. Wherever two squares stand at different
 * heights the edge between them is inked, with hachures running down the
 * side that falls away, which is how a printed battle map draws a ledge; and
 * each patch of level ground is numbered once, in the middle of its first
 * square, where no hachure reaches whichever side of it falls away. Drawn
 * from the ops and the grid alone -- not from the scale, which can change
 * without this layer being redrawn -- so a reopened map matches. */

export const ELEVATION_DEFAULTS = { color: '#3a2c1e', shade: true, numbers: true };

function renderElevation(layer, ctx) {
  const grid = gridLayer(view.doc);
  if (!grid || grid.type !== 'square' || !layer.ops.length) return;
  const size = grid.size || 64, ox = grid.offsetX || 0, oy = grid.offsetY || 0;
  const colour = layer.color || ELEVATION_DEFAULTS.color;
  const height = new Map();
  for (const op of layer.ops) {
    if (!op || !Number.isInteger(op.col) || !Number.isInteger(op.row)) continue;
    const h = Number(op.height);
    if (!Number.isFinite(h) || h === 0) continue;
    height.set(op.col + ',' + op.row, Math.max(-HEIGHT_LIMIT, Math.min(HEIGHT_LIMIT, h)));
  }
  if (!height.size) return;
  const at = (c, r) => height.get(c + ',' + r) || 0;
  // In reading order whatever order the file is in, so the numbering lands
  // on the same square every time.
  const squares = [...height.entries()]
    .map(([k, h]) => { const [c, r] = k.split(',').map(Number); return { c, r, h }; })
    .sort((a, b) => a.r - b.r || a.c - b.c);
  let reach = 0;
  for (const q of squares) reach = Math.max(reach, Math.abs(q.h));
  const lw = Math.max(1.5, size / 24);

  ctx.save();
  if (layer.shade !== false) {
    for (const q of squares) {
      const t = Math.abs(q.h) / reach;
      ctx.fillStyle = q.h > 0 ? '#fff6e0' : '#140e08';
      ctx.globalAlpha = q.h > 0 ? 0.12 + 0.22 * t : 0.14 + 0.3 * t;
      ctx.fillRect(ox + q.c * size, oy + q.r * size, size, size);
    }
    ctx.globalAlpha = 1;
  }

  // The ledges. An edge between two marked squares is met from both sides,
  // so it is drawn from the one above or to the left of it only.
  const sides = [[1, 0, true], [0, 1, true], [-1, 0, false], [0, -1, false]];
  const edges = new Path2D(), ticks = new Path2D();
  for (const q of squares) {
    for (const [dc, dr, first] of sides) {
      const nh = at(q.c + dc, q.r + dr);
      if (nh === q.h || (!first && height.has((q.c + dc) + ',' + (q.r + dr)))) continue;
      // The shared edge, from one corner to the other.
      const x0 = ox + (q.c + (dc > 0 ? 1 : 0)) * size, y0 = oy + (q.r + (dr > 0 ? 1 : 0)) * size;
      const x1 = dc ? x0 : x0 + size, y1 = dr ? y0 : y0 + size;
      edges.moveTo(x0, y0); edges.lineTo(x1, y1);
      // Hachures go into whichever square is lower, longer for a deeper drop.
      const into = nh < q.h ? 1 : -1;
      const len = size * (0.12 + 0.16 * Math.min(1, Math.abs(q.h - nh) / reach));
      for (let i = 0; i < 4; i++) {
        const t = (i + 0.5) / 4;
        const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
        ticks.moveTo(x, y); ticks.lineTo(x + dc * into * len, y + dr * into * len);
      }
    }
  }
  ctx.strokeStyle = colour;
  ctx.lineCap = 'square';
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = lw;
  ctx.stroke(edges);
  ctx.lineCap = 'butt';
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = lw * 0.6;
  ctx.stroke(ticks);

  if (layer.numbers !== false) {
    // One number to a patch of level ground: flood each patch from its first
    // square in reading order, and write the height in that square.
    const seen = new Set();
    const fontPx = Math.max(9, Math.round(size * 0.24));
    ctx.font = '600 ' + fontPx + 'px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const q of squares) {
      const k0 = q.c + ',' + q.r;
      if (seen.has(k0)) continue;
      const todo = [q];
      seen.add(k0);
      while (todo.length) {
        const p = todo.pop();
        for (const [dc, dr] of sides) {
          const k = (p.c + dc) + ',' + (p.r + dr);
          if (!seen.has(k) && height.get(k) === q.h) { seen.add(k); todo.push({ c: p.c + dc, r: p.r + dr }); }
        }
      }
      const text = (q.h > 0 ? '+' : '\u2212') + (Math.round(Math.abs(q.h) * 100) / 100);
      const x = ox + (q.c + 0.5) * size, y = oy + (q.r + 0.5) * size;
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = '#f4ecd8';
      ctx.lineWidth = Math.max(2, fontPx / 5);
      ctx.strokeText(text, x, y);
      ctx.globalAlpha = 1;
      ctx.fillStyle = colour;
      ctx.fillText(text, x, y);
    }
  }
  ctx.restore();
}

function renderDifficult(layer, ctx) {
  const grid = gridLayer(view.doc);
  if (!grid || grid.type !== 'square' || !layer.ops.length) return;
  const size = grid.size || 64, ox = grid.offsetX || 0, oy = grid.offsetY || 0;
  const colour = layer.color || DIFFICULT_DEFAULTS.color;
  const mark = layer.mark || DIFFICULT_DEFAULTS.mark;
  const cost = new Map();
  for (const op of layer.ops) {
    if (!op || !Number.isInteger(op.col) || !Number.isInteger(op.row) || !(op.cost > 1)) continue;
    const k = op.col + ',' + op.row;
    cost.set(k, Math.max(cost.get(k) || 1, op.cost));
  }
  if (!cost.size) return;
  const squares = [...cost.keys()].map((k) => { const [c, r] = k.split(',').map(Number); return { c, r, n: cost.get(k) }; });
  const lw = Math.max(1.25, size / 30);

  ctx.save();
  ctx.fillStyle = colour;
  ctx.globalAlpha = mark === 'tint' ? 0.34 : 0.14;
  ctx.beginPath();
  for (const q of squares) ctx.rect(ox + q.c * size, oy + q.r * size, size, size);
  ctx.fill();
  ctx.restore();

  if (mark === 'hatch') {
    for (const worst of [false, true]) {
      const set = squares.filter((q) => (q.n > 2) === worst);
      if (!set.length) continue;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      ctx.save();
      ctx.beginPath();
      for (const q of set) {
        const x = ox + q.c * size, y = oy + q.r * size;
        ctx.rect(x, y, size, size);
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + size); y1 = Math.max(y1, y + size);
      }
      ctx.clip();
      ctx.strokeStyle = colour;
      ctx.globalAlpha = 0.62;
      ctx.lineWidth = lw;
      const sp = size / 5;
      ctx.beginPath();
      // Lines x + y = k * sp, and for the worst ground x - y = k * sp across
      // them; both counted from the map's corner, so neighbours line up.
      for (let k = Math.floor((x0 + y0) / sp); k * sp <= x1 + y1; k++) {
        ctx.moveTo(k * sp - y0, y0); ctx.lineTo(k * sp - y1, y1);
      }
      if (worst) {
        for (let k = Math.floor((x0 - y1) / sp); k * sp <= x1 - y0; k++) {
          ctx.moveTo(k * sp + y0, y0); ctx.lineTo(k * sp + y1, y1);
        }
      }
      ctx.stroke();
      ctx.restore();
    }
  } else if (mark === 'triangles') {
    ctx.save();
    ctx.strokeStyle = colour;
    ctx.fillStyle = colour;
    ctx.lineWidth = lw * 1.2;
    ctx.lineJoin = 'round';
    ctx.globalAlpha = 0.85;
    for (const q of squares) {
      const cx = ox + (q.c + 0.5) * size, cy = oy + (q.r + 0.5) * size, t = size * 0.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - t);
      ctx.lineTo(cx + t * 0.94, cy + t * 0.66);
      ctx.lineTo(cx - t * 0.94, cy + t * 0.66);
      ctx.closePath();
      // Filled for the worst ground, so the two read apart at a glance.
      if (q.n > 2) ctx.fill(); else ctx.stroke();
    }
    ctx.restore();
  }

  // The rim: only the edges that face unmarked ground.
  ctx.save();
  ctx.strokeStyle = colour;
  ctx.globalAlpha = 0.8;
  ctx.lineWidth = lw;
  ctx.lineCap = 'square';
  ctx.beginPath();
  for (const q of squares) {
    const x = ox + q.c * size, y = oy + q.r * size;
    if (!cost.has(q.c + ',' + (q.r - 1))) { ctx.moveTo(x, y); ctx.lineTo(x + size, y); }
    if (!cost.has(q.c + ',' + (q.r + 1))) { ctx.moveTo(x, y + size); ctx.lineTo(x + size, y + size); }
    if (!cost.has((q.c - 1) + ',' + q.r)) { ctx.moveTo(x, y); ctx.lineTo(x, y + size); }
    if (!cost.has((q.c + 1) + ',' + q.r)) { ctx.moveTo(x + size, y); ctx.lineTo(x + size, y + size); }
  }
  ctx.stroke();
  ctx.restore();
}

/* --------------------------------------------------------------- regions */

/* A region is a closed area with a name: a kingdom, a duchy, a wood, a
 * territory. It is a tint over what is already there rather than paint of its
 * own, which is why the fill is drawn at a low alpha and the border carries
 * most of the reading. Every other map maker of this kind has some form of it
 * and Cartograph had none. */

export const REGION_BORDERS = {
  solid:  { label: 'Solid',  dash: null },
  dashed: { label: 'Dashed', dash: [14, 9] },
  dotted: { label: 'Dotted', dash: [2, 7] },
  none:   { label: 'None',   dash: null },
};

export const REGION_DEFAULTS = { color: '#8a3b3b', opacity: 0.28, width: 3, border: 'dashed' };

/** Close the quadratic-midpoint spline renderPaths uses, so a territory's
 *  outline curves through its own first point instead of showing the corner
 *  where the drawing started. */
function traceClosedSpline(ctx, pts) {
  const n = pts.length;
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  ctx.beginPath();
  if (n < 3) {
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < n; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    return;
  }
  const start = mid(pts[n - 1], pts[0]);
  ctx.moveTo(start.x, start.y);
  for (let i = 0; i < n; i++) {
    const m = mid(pts[i], pts[(i + 1) % n]);
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, m.x, m.y);
  }
  ctx.closePath();
}

/** The area-weighted centroid, which is where a person would write the name.
 *  The mean of the vertices is not: it drags towards whichever stretch of
 *  coast was clicked most finely, and lands outside anything crescent-shaped. */
export function regionCentroid(pts) {
  let a2 = 0, cx = 0, cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    const cross = p.x * q.y - q.x * p.y;
    a2 += cross;
    cx += (p.x + q.x) * cross;
    cy += (p.y + q.y) * cross;
  }
  if (Math.abs(a2) < 1e-6) {
    // A degenerate outline has no area to weight by; the mean is all there is.
    return { x: pts.reduce((t, p) => t + p.x, 0) / pts.length,
             y: pts.reduce((t, p) => t + p.y, 0) / pts.length };
  }
  return { x: cx / (3 * a2), y: cy / (3 * a2) };
}

function renderRegions(layer, ctx) {
  const items = layer.ops.filter((it) => it.points && it.points.length >= 3);

  for (const item of items) {
    const colour = item.color || REGION_DEFAULTS.color;
    ctx.save();
    traceClosedSpline(ctx, item.points);
    if (item.fill !== false) {
      ctx.globalAlpha = item.opacity != null ? item.opacity : REGION_DEFAULTS.opacity;
      ctx.fillStyle = colour;
      ctx.fill();
    }
    const border = REGION_BORDERS[item.border] || REGION_BORDERS.dashed;
    if (item.border !== 'none') {
      ctx.globalAlpha = 1;
      ctx.lineWidth = item.width || REGION_DEFAULTS.width;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = colour;
      if (border.dash) ctx.setLineDash(border.dash.map((d) => d * Math.max(1, ctx.lineWidth / 3)));
      ctx.lineCap = item.border === 'dotted' ? 'round' : 'butt';
      ctx.stroke();
    }
    ctx.restore();
  }

  // Shields go on after every fill and before any name, so a long name that
  // runs under a neighbour's shield still reads across it.
  if (layer.showArms !== false) {
    const height = layer.armsSize || ARMS_DEFAULTS.size;
    for (const item of items) {
      if (!item.arms) continue;
      const at = item.at || regionCentroid(item.points);
      // Above the name when there is one to sit above, on the spot otherwise.
      const named = item.name && layer.showNames !== false;
      const size = item.nameSize || layer.nameSize || 34;
      const y = named ? at.y - size * 0.7 - height * 0.5 : at.y;
      drawArms(ctx, item.arms, at.x, y, height, layer.armsShield);
    }
  }

  // Names go on after every fill, or a neighbour drawn later sits over the
  // name of the one drawn before it.
  if (layer.showNames === false) return;
  for (const item of items) {
    if (!item.name) continue;
    const at = item.at || regionCentroid(item.points);
    const size = item.nameSize || layer.nameSize || 34;
    const style = LABEL_STYLES.region;
    ctx.save();
    ctx.font = style.font.replace('%s', size);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.translate(at.x, at.y);
    const spaced = spaceOut(item.name, size * style.spacing);
    ctx.lineWidth = Math.max(2, size * 0.16);
    ctx.strokeStyle = 'rgba(244,236,216,.85)';
    ctx.lineJoin = 'round';
    drawSpaced(ctx, spaced, true);
    ctx.fillStyle = item.nameColor || '#3a2c1e';
    drawSpaced(ctx, spaced, false);
    ctx.restore();
  }
}

function renderPaths(layer, ctx) {
  for (const item of layer.ops) {
    let pts = pathGeometry(item);
    if (!pts) continue;
    // Turned round at draw time rather than in the data, so a cliff's teeth,
    // a sea route's arrows and a river's widening all follow one tick-box and
    // the points stay as they were drawn.
    if (item.flip) pts = pts.slice().reverse();
    if (item.sharp) pts = sharpen(pts);
    const style = PATH_STYLES[item.style] || PATH_STYLES.river;
    style.draw(ctx, item, pts);
  }
  // Names go on after every path, as a region's do, or a road drawn later
  // would run straight through the name of the river it crosses.
  if (layer.showNames === false) return;
  for (const item of layer.ops) drawPathName(ctx, item);
}


/* ------------------------------------------------------ names along a path */

/* A river's name belongs to the river. Every other map maker sets it as a
 * separate curved label laid over the line by hand, and the two part company
 * the first time the river is reshaped. Here the name is a field of the path
 * and is set from the path's own course every time the layer is drawn, so it
 * follows whatever the river does. Placement is the cartographer's rule (and
 * ArcGIS's "river placement"): along the straightest stretch, beside the line
 * rather than on it, nudged towards the middle when two stretches tie. */

const WATER_PATHS = new Set(['river', 'searoute']);

export const PATH_NAME_DEFAULTS = { size: 22, place: 'beside' };

/** How far a kind's ink reaches either side of its centre line, in widths: a
 *  name set beside a city wall has to clear the towers, not just the wall. */
function pathReach(item) {
  const w = item.width || 10;
  return w * ((PATH_STYLES[item.style] || {}).towered ? 1.25 : 0.6);
}

function pathNameFont(item) {
  return WATER_PATHS.has(item.style) ? LABEL_STYLES.water : LABEL_STYLES.settlement;
}

/** The default lettering colour: blue for water, as every atlas does it. */
export function pathNameColour(item) {
  return item.nameColor || (WATER_PATHS.has(item.style) ? '#2f5876' : '#3a2c1e');
}

let nameMeasure = null;

/**
 * Where a path's name goes: the distance along the course (in drawn order)
 * that its middle sits at, and what drawing it needs. Null for a path with no
 * name or no length. Pure but for the text measuring, which is why it takes a
 * context; the Selected panel asks with one of its own.
 */
function pathNameLayout(ctx, item) {
  if (!item || !item.name || !String(item.name).trim() || !item.points || item.points.length < 2) return null;
  const line = pathCourse(item);
  const total = lineLength(line);
  if (total < 1) return null;
  const font = pathNameFont(item);
  const size = clamp(Number(item.nameSize) || PATH_NAME_DEFAULTS.size, 6, 200);
  const gap = size * font.spacing;
  ctx.save();
  ctx.font = font.font.replace('%s', size);
  const chars = Array.from(String(item.name));
  const run = chars.reduce((a, ch) => a + ctx.measureText(ch).width, 0) + gap * Math.max(0, chars.length - 1);
  ctx.restore();
  const lo = run / 2, hi = total - run / 2;
  let c;
  if (typeof item.nameAlong === 'number' && Number.isFinite(item.nameAlong)) {
    c = clamp(item.nameAlong, 0, 1) * total;
  } else {
    c = straightestStretch(line, total, run + size, size);
  }
  // A name longer than its path is centred and runs off both ends; one that
  // fits is kept wholly on the path wherever it was asked to go.
  c = hi >= lo ? clamp(c, lo, hi) : total / 2;
  return { line, total, c, run, size, gap, font };
}

/** The middle of the window of length `span` along the line that turns least.
 *  Turning is summed as absolute heading change, by prefix sums so a long
 *  river costs one pass; a small pull towards the middle breaks ties, so a
 *  ruler-straight road gets its name in the centre and not at one end. */
function straightestStretch(line, total, span, size) {
  if (span >= total) return total / 2;
  const step = Math.max(3, size * 0.25);
  const pts = walkLine(line, step);
  if (pts.length < 3) return total / 2;
  const turn = [0];
  for (let i = 1; i < pts.length; i++) {
    let d = Math.atan2(pts[i].dy, pts[i].dx) - Math.atan2(pts[i - 1].dy, pts[i - 1].dx);
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    turn.push(turn[i - 1] + Math.abs(d));
  }
  const half = Math.ceil(span / 2 / step);
  let best = total / 2, bestScore = Infinity;
  for (let i = half; i < pts.length - half; i++) {
    const score = (turn[i + half] - turn[i - half]) + 0.6 * Math.abs(pts[i].s - total / 2) / total;
    if (score < bestScore - 1e-9) { bestScore = score; best = pts[i].s; }
  }
  return best;
}

/** A path's line as it is drawn, as points a few pixels apart.
 *
 * A river (and any kind this build does not know, which is drawn as one) is
 * stroked straight from point to point, every other kind along the spline.
 * Its name and its length are both read off this, so neither can be
 * measured along a line that is not the one on the map. */
export function pathCourse(item) {
  if (!item || !item.points || item.points.length < 2) return [];
  const polyline = item.style === 'river' || !PATH_STYLES[item.style];
  return polyline ? item.points.map((q) => ({ x: q.x, y: q.y }))
    : splineCourse(item, 4);
}

/** How long a path is, in pixels along the line it is drawn as. */
export function pathLength(item) {
  return lineLength(pathCourse(item));
}

/** Where along its path (0 to 1, drawn order) a name is set now: the stored
 *  place if there is one, the straightest stretch if not. The panel's slider
 *  shows this, so touching it starts from where the name already is. */
export function pathNameAlong(item) {
  if (!nameMeasure) nameMeasure = makeCanvas(4, 4).getContext('2d');
  const lay = pathNameLayout(nameMeasure, item);
  return lay ? lay.c / lay.total : 0.5;
}

/** The line a path's name is lettered along, offset and turned to read left
 *  to right, with what drawing it needs; null for a path with no name. */
function pathNameBaseline(ctx, item) {
  const lay = pathNameLayout(ctx, item);
  if (!lay) return null;
  const { line, c, run, size, gap, font } = lay;
  const walk = pathWalker(line);
  // The stretch the name sits on, a letter's height past each end so the
  // end letters are turned by the line under them and not by the cut, and
  // a little more either side for the smoothing to reach into.
  const STEP = 3;
  const reachK = Math.max(2, Math.round(size * 1.2 / STEP));
  const from = c - run / 2 - size, to = c + run / 2 + size;
  const raw = [];
  for (let d = from - reachK * STEP; d <= to + reachK * STEP + 0.01; d += STEP) {
    const q = walk.at(d);
    if (q) raw.push(q);
  }
  if (raw.length < 2 * reachK + 2) return null;
  // Lettered along the course with its small wiggles averaged out -- what
  // ArcGIS calls generalising the turns. Following every kink of a meander
  // set each letter at its own angle and ran the name into its own river.
  let pts = [];
  for (let k = reachK; k < raw.length - reachK; k++) {
    let x = 0, y = 0;
    for (let j = k - reachK; j <= k + reachK; j++) { x += raw[j].x; y += raw[j].y; }
    pts.push({ x: x / (2 * reachK + 1), y: y / (2 * reachK + 1), raw: raw[k] });
  }
  // Turned round by its own stretch, not the whole path's ends: a river that
  // starts in the east and loops back west still reads left to right where
  // its name is.
  if (pts[pts.length - 1].x < pts[0].x) pts.reverse();
  let heading = (k) => {
    const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)];
    return Math.atan2(b.y - a.y, b.x - a.x);
  };
  let back = false;
  for (let k = 0; k < pts.length; k++) if (Math.cos(heading(k)) < -0.1) back = true;
  if (back) {
    // A stretch that runs back the way it came anywhere under the name -- a
    // short hooked stream, a name longer than its path -- would set those
    // letters upside down. It goes straight instead, along the stretch's
    // main direction (the long axis of its points) through their middle. A
    // U that only dips and climbs again keeps its curve: no letter of it is
    // upside down.
    let mx = 0, my = 0;
    for (const q of pts) { mx += q.raw.x; my += q.raw.y; }
    mx /= pts.length; my /= pts.length;
    let sxx = 0, syy = 0, sxy = 0;
    for (const q of pts) {
      const dx = q.raw.x - mx, dy = q.raw.y - my;
      sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
    }
    let a = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    if (Math.cos(a) < 0) a += Math.PI;
    const half = run / 2 + size, raws = pts.map((q) => q.raw);
    pts = [];
    for (let d = -half; d <= half + 0.01; d += STEP) {
      pts.push({ x: mx + Math.cos(a) * d, y: my + Math.sin(a) * d,
                 raw: { x: mx + Math.cos(a) * d, y: my + Math.sin(a) * d } });
    }
    heading = () => a;
    // Every point of the bend counts for the clearance, not only the ones
    // level with a letter.
    const up = { x: Math.sin(a), y: -Math.cos(a) };
    const far = raws.reduce((m, q) => Math.max(m, (q.x - mx) * up.x + (q.y - my) * up.y), 0);
    pts[0].raw = { x: mx + up.x * far, y: my + up.y * far };
  }
  if ((item.namePlace || PATH_NAME_DEFAULTS.place) === 'beside') {
    // Above the line as it reads (the normal to the left of the heading),
    // clear of the widest the real line swings towards the name.
    const ups = pts.map((q, k) => { const a = heading(k); return { x: Math.sin(a), y: -Math.cos(a) }; });
    let swing = 0;
    pts.forEach((q, k) => {
      swing = Math.max(swing, (q.raw.x - q.x) * ups[k].x + (q.raw.y - q.y) * ups[k].y);
    });
    const off = pathReach(item) + size * 0.55 + swing;
    pts = pts.map((q, k) => ({ x: q.x + ups[k].x * off, y: q.y + ups[k].y * off }));
  }
  return { pts: pts.map((q) => ({ x: q.x, y: q.y })), size, gap, font };
}

/** The baseline a name is set along, for the tests and for anything that
 *  wants to know where a path's name is on the map. */
export function pathNameLine(item) {
  if (!nameMeasure) nameMeasure = makeCanvas(4, 4).getContext('2d');
  const b = pathNameBaseline(nameMeasure, item);
  return b ? b.pts : null;
}

function drawPathName(ctx, item) {
  const base = pathNameBaseline(ctx, item);
  if (!base) return;
  const { pts, size, gap, font } = base;
  ctx.save();
  ctx.font = font.font.replace('%s', size);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(2, size * 0.16);
  ctx.strokeStyle = 'rgba(244,236,216,.85)';
  ctx.lineJoin = 'round';
  drawOnPath(ctx, String(item.name), gap, pts, size, true);
  ctx.fillStyle = pathNameColour(item);
  drawOnPath(ctx, String(item.name), gap, pts, size, false);
  ctx.restore();
}

/* -------------------------------------------------- walking along a path */

/* The kinds below set things along a path -- posts, stakes, stones, teeth --
 * so they need the curve as positions a known distance apart, not as the
 * quadratic segments the canvas strokes. flattenSpline walks the same spline
 * traceSpline draws, so a fence's posts sit on its rails. It lives in
 * course.js with sharpen, which doc.js reads too. */

/** Points every `step` pixels along a polyline, each with the direction of
 *  travel there (dx, dy, a unit vector) and its distance from the start. */
function walkLine(poly, step, start = 0) {
  const out = [];
  let at = start, run = 0;
  for (let i = 0; i < poly.length - 1; i++) {
    const a = poly[i], b = poly[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1e-6) continue;
    const dx = (b.x - a.x) / len, dy = (b.y - a.y) / len;
    while (at <= run + len) {
      const t = (at - run) / len;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, dx, dy, s: at });
      at += step;
    }
    run += len;
  }
  return out;
}

function lineLength(poly) {
  let n = 0;
  for (let i = 0; i < poly.length - 1; i++) n += Math.hypot(poly[i + 1].x - poly[i].x, poly[i + 1].y - poly[i].y);
  return n;
}

/* The jitter in a hedge or a wall has to be the same every time the layer is
 * rebuilt -- a reloaded map is pixel-identical to the saved one -- so it comes
 * from a hash of the path's id and the step, never from Math.random. */
function jitter(item, i, salt = 0) {
  let h = 2166136261 ^ salt;
  const id = String(item.id || '');
  for (let k = 0; k < id.length; k++) h = Math.imul(h ^ id.charCodeAt(k), 16777619);
  h = Math.imul(h ^ (i + 1), 2246822519);
  h ^= h >>> 13; h = Math.imul(h, 3266489917); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** A colour lightened (k > 0) or darkened (k < 0), for a lit or shaded side. */
function tone(colour, k) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(colour || ''));
  const v = m ? parseInt(m[1], 16) : 0x777777;
  const ch = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((c) =>
    Math.round(k >= 0 ? c + (255 - c) * k : c * (1 + k)));
  return `rgb(${ch[0]},${ch[1]},${ch[2]})`;
}

const PATH_INK = '#2c2218';

function traceSpline(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  if (pts.length === 2) { ctx.lineTo(pts[1].x, pts[1].y); return; }
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2;
    const my = (pts[i].y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
}

/** Rivers widen as they run: draw the spline in slices, each a little fatter. */
function taperedStroke(ctx, pts, from, to, colour) {
  const slices = Math.max(2, Math.min(48, pts.length * 2));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = colour;
  for (let s = 0; s < slices; s++) {
    const a = s / slices, b = (s + 1) / slices;
    const i0 = Math.floor(a * (pts.length - 1));
    const i1 = Math.min(pts.length - 1, Math.ceil(b * (pts.length - 1)));
    ctx.lineWidth = from + (to - from) * ((a + b) / 2);
    ctx.beginPath();
    ctx.moveTo(pts[i0].x, pts[i0].y);
    for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
  }
}

/* --------------------------------------------------------- gatehouses */

/* A town wall with no way through it is a prison. A gate is stored on the
 * wall as `gates: [{ at, shut }]`, `at` being how far along the wall it
 * stands as a fraction of its length, measured in the order the points were
 * drawn. A fraction rather than pixels, so a wall that is scaled, mirrored or
 * has a corner dragged keeps its gate in proportion; and in drawn order
 * rather than run order, so ticking "Run it the other way" turns the
 * battlements round without walking the gate to the far end of the wall.
 *
 * The drawing, the lighting and the tabletop export all ask gateSpans where
 * the gates are, so the three cannot disagree about where the hole is. */

const GATE_PASSAGE = 1.6;  // the passage between the towers, in wall widths
const GATE_TOWER = 0.9;    // half a flanking tower's length along the wall
const GATE_OUT = 0.35;     // how far the towers stand proud of the wall's face

/** Half a gatehouse's length along its wall, passage and both towers. */
export function gateHalf(w) {
  return (GATE_PASSAGE / 2 + GATE_TOWER * 2) * w;
}

/** The point `s` pixels along a polyline, with its direction of travel. */
function pointAlong(poly, s) {
  let run = 0;
  let last = null;
  for (let i = 0; i < poly.length - 1; i++) {
    const a = poly[i], b = poly[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1e-6) continue;
    last = { a, b, len };
    if (s <= run + len) {
      const t = Math.max(0, (s - run) / len);
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, dx: (b.x - a.x) / len, dy: (b.y - a.y) / len };
    }
    run += len;
  }
  if (!last) return null;
  return { x: last.b.x, y: last.b.y, dx: (last.b.x - last.a.x) / last.len, dy: (last.b.y - last.a.y) / last.len };
}

/** Where each of a towered wall's gates stands on `poly`: its middle and
 *  direction, and the stretch of the line its passage opens (`from`, `to`,
 *  in pixels along it). `reversed` says the line runs the other way from the
 *  points as drawn, as a flipped wall's does when it is drawn. A gate is kept
 *  a whole gatehouse from either end when the wall is long enough, so its
 *  towers never hang off the end. Exported for the tests. */
export function gateSpans(item, poly, reversed = false) {
  const kind = PATH_STYLES[item && item.style];
  if (!kind || !kind.towered || !Array.isArray(item.gates) || !item.gates.length) return [];
  if (!poly || poly.length < 2) return [];
  const w = item.width || 14;
  const len = lineLength(poly);
  const half = gateHalf(w);
  const pass = (GATE_PASSAGE / 2) * w;
  const out = [];
  for (const g of item.gates) {
    if (!g) continue;
    let t = Number(g.at);
    // A hand-edited gate with no number goes in the middle, not at NaN.
    if (!Number.isFinite(t)) t = 0.5;
    t = Math.min(1, Math.max(0, t));
    if (reversed) t = 1 - t;
    const s = len >= half * 2 ? Math.min(len - half, Math.max(half, t * len)) : len / 2;
    const p = pointAlong(poly, s);
    if (!p) continue;
    out.push({ x: p.x, y: p.y, dx: p.dx, dy: p.dy, s, from: s - pass, to: s + pass,
               shut: !!g.shut, w, half, pass });
  }
  return out;
}

/** A polyline with the stretches between `from` and `to` of each span taken
 *  out, as the separate pieces that are left. */
function cutLine(line, spans) {
  if (!spans.length) return [line];
  const inGap = (d) => spans.some((g) => d > g.from && d < g.to);
  const out = [];
  let cur = [];
  let run = 0;
  const flush = () => { if (cur.length > 1) out.push(cur); cur = []; };
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    // Every place inside this piece where the line enters or leaves a gap.
    const cuts = [];
    for (const g of spans) for (const d of [g.from, g.to]) if (d > run && d < run + len) cuts.push(d);
    cuts.sort((p, q) => p - q);
    const at = (d) => ({ x: a.x + (b.x - a.x) * ((d - run) / len), y: a.y + (b.y - a.y) * ((d - run) / len) });
    let d0 = run;
    if (!inGap(d0 + 1e-9) && !cur.length) cur.push({ x: a.x, y: a.y });
    for (const d of cuts.concat([run + len])) {
      const mid = (d0 + d) / 2;
      const p = d === run + len ? { x: b.x, y: b.y } : at(d);
      if (inGap(mid)) flush();
      else { if (!cur.length) cur.push(at(d0)); cur.push(p); }
      d0 = d;
    }
    run += len;
  }
  flush();
  return out;
}

/** The shadow line of a blocking path as the pieces that block: a city
 *  wall's open gates let the light through, and with `all` its shut ones
 *  are taken out too, for the tabletop export, which sends every gate
 *  across as a door of its own. */
export function pathShadowRuns(item, { all = false } = {}) {
  const line = pathShadowLine(item);
  if (line.length < 2) return [];
  const spans = gateSpans(item, line).filter((g) => all || !g.shut);
  return cutLine(line, spans);
}

/** The four corners of a gatehouse's footprint, in map pixels. */
function gateBox(g) {
  const { w, half } = g;
  const top = -(GATE_OUT + GATE_TOWER) * w;
  const bot = gateInner(w);
  const nx = -g.dy, ny = g.dx;
  return [[-half, top], [-half, bot], [half, bot], [half, top]].map(([u, v]) =>
    ({ x: g.x + g.dx * u + nx * v, y: g.y + g.dy * u + ny * v }));
}

/** How far the gatehouse reaches on the town side of the wall's centre: a
 *  little past the wall's own inked edge, so none of the wall shows
 *  between the towers' feet. */
function gateInner(w) {
  return 0.5 * w + Math.max(0.05 * w, 2.5);
}

/** A square tower in the gatehouse's own frame, x along the wall. */
function drawSquareTower(ctx, cx, cy, hx, hy, w, c) {
  ctx.fillStyle = tone(c, -0.12);
  ctx.fillRect(cx - hx, cy - hy, hx * 2, hy * 2);
  ctx.lineWidth = Math.max(1, w * 0.12); ctx.strokeStyle = PATH_INK;
  ctx.strokeRect(cx - hx, cy - hy, hx * 2, hy * 2);
  const inset = Math.min(hx, hy) * 0.34;
  ctx.fillStyle = tone(c, 0.08);
  ctx.fillRect(cx - hx + inset, cy - hy + inset, (hx - inset) * 2, (hy - inset) * 2);
  ctx.lineWidth = Math.max(0.5, w * 0.05);
  ctx.strokeRect(cx - hx + inset, cy - hy + inset, (hx - inset) * 2, (hy - inset) * 2);
  // Merlons round all four sides of the rim, a merlon apart, as on the wall.
  const m = Math.max(1.5, w * 0.3);
  const rim = inset * 0.5;
  ctx.fillStyle = tone(c, 0.22);
  const edge = (x0, y0, x1, y1) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(2, Math.round(len / (m * 2)));
    for (let k = 0; k <= n; k++) {
      const x = x0 + (x1 - x0) * (k / n), y = y0 + (y1 - y0) * (k / n);
      ctx.fillRect(x - m * 0.45, y - m * 0.45, m * 0.9, m * 0.9);
      ctx.strokeRect(x - m * 0.45, y - m * 0.45, m * 0.9, m * 0.9);
    }
  };
  const l = cx - hx + rim, r = cx + hx - rim, t = cy - hy + rim, b = cy + hy - rim;
  edge(l, t, r, t); edge(r, t, r, b); edge(r, b, l, b); edge(l, b, l, t);
}

/** A gatehouse from above: two square towers standing out from the wall's
 *  outer face, the paved passage between them, the portcullis slot near the
 *  outer mouth, and the gate's two leaves -- across the passage when it is
 *  shut, swung back against the towers when it is open. */
function drawGatehouse(ctx, g, c) {
  const { w, half, pass } = g;
  const top = -(GATE_OUT + GATE_TOWER) * w;
  const bot = gateInner(w);
  const ang = Math.atan2(g.dy, g.dx);
  ctx.save();
  // Its shadow falls south-east like everything else's, so it is cast in
  // the map's frame before the gatehouse is turned to its wall.
  ctx.save();
  ctx.translate(g.x + w * 0.16, g.y + w * 0.2);
  ctx.rotate(ang);
  ctx.fillStyle = 'rgba(30,24,16,0.3)';
  ctx.fillRect(-half, top, half * 2, bot - top);
  ctx.restore();
  ctx.translate(g.x, g.y);
  ctx.rotate(ang);
  // The passage, paved in setts, the joints across it.
  ctx.fillStyle = tone(c, -0.38);
  ctx.fillRect(-pass, top, pass * 2, bot - top);
  ctx.strokeStyle = 'rgba(44,34,24,0.45)'; ctx.lineWidth = Math.max(0.5, w * 0.04);
  for (let v = top + w * 0.3; v < bot; v += w * 0.3) {
    ctx.beginPath(); ctx.moveTo(-pass, v); ctx.lineTo(pass, v); ctx.stroke();
  }
  // The portcullis slot, a dark groove across the passage by its mouth.
  const slot = top + w * 0.28;
  ctx.fillStyle = PATH_INK;
  ctx.fillRect(-pass, slot - w * 0.05, pass * 2, w * 0.1);
  // The two leaves, hung a little behind the portcullis.
  const hinge = top + w * 0.6;
  const leaf = Math.max(1.5, w * 0.16);
  ctx.fillStyle = '#7a5634'; ctx.strokeStyle = PATH_INK; ctx.lineWidth = Math.max(0.6, w * 0.06);
  if (g.shut) {
    ctx.fillRect(-pass, hinge, pass * 2, leaf);
    ctx.strokeRect(-pass, hinge, pass * 2, leaf);
    ctx.beginPath(); ctx.moveTo(0, hinge); ctx.lineTo(0, hinge + leaf); ctx.stroke();
  } else {
    for (const side of [-1, 1]) {
      const x = side < 0 ? -pass : pass - leaf;
      ctx.fillRect(x, hinge, leaf, pass);
      ctx.strokeRect(x, hinge, leaf, pass);
    }
  }
  const hx = GATE_TOWER * w, hy = (bot - top) / 2, cy = (top + bot) / 2;
  for (const side of [-1, 1]) drawSquareTower(ctx, side * (pass + hx), cy, hx, hy, w, c);
  ctx.restore();
}

/** Where a city wall's towers stand: at both ends, at every corner of a
 *  sharp wall, and shared out evenly along each run between at roughly
 *  `towers` widths apart (0 for ends and corners only). A run is shared out
 *  evenly rather than stepped from its start, so the last bay is never a
 *  stub. Exported for the tests. */
export function cityTowers(item, pts, poly, w) {
  // Closer than a width apart the towers would stand inside each other, and
  // a hand-edited 0.001 would ask for tens of thousands of them.
  const every = item.towers != null ? (item.towers > 0 ? Math.max(1, item.towers) : 0) : 10;
  const runs = [];
  if (item.sharp) {
    for (let i = 0; i < pts.length - 1; i++) if (pts[i] !== pts[i + 1]) runs.push([pts[i], pts[i + 1]]);
  } else runs.push(poly);
  const out = [];
  for (const run of runs) {
    const len = lineLength(run);
    const bays = every > 0 ? Math.max(1, Math.round(len / (w * every))) : 1;
    const at = walkLine(run, len / bays);
    // walkLine can lose the far end of a run to rounding; it is a tower.
    const end = run[run.length - 1];
    if (at.length < bays + 1) at.push({ x: end.x, y: end.y });
    // The ends of a run are the wall's ends and corners, which a gatehouse
    // beside them must not take away; the ones between are only spacing.
    const mine = at.slice(0, bays + 1).map((p, k) => ({ ...p, fixed: k === 0 || k === bays }));
    out.push(...(out.length ? mine.slice(1) : mine));
  }
  return out;
}

/** A round tower from above: its shadow, the drum, the wall-walk round the
 *  top inside its parapet, and the merlons round the rim. */
function drawTower(ctx, x, y, w, c) {
  const r = w * 1.15;
  ctx.save();
  ctx.beginPath(); ctx.arc(x + w * 0.2, y + w * 0.25, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30,24,16,0.3)'; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = tone(c, -0.12); ctx.fill();
  ctx.lineWidth = Math.max(1, w * 0.12); ctx.strokeStyle = PATH_INK; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r * 0.66, 0, Math.PI * 2);
  ctx.fillStyle = tone(c, 0.08); ctx.fill();
  ctx.lineWidth = Math.max(0.5, w * 0.05); ctx.stroke();
  const m = Math.max(1.5, w * 0.3);
  const n = Math.max(6, Math.round((Math.PI * 2 * r * 0.83) / (m * 2)));
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    ctx.save();
    ctx.translate(x + Math.cos(a) * r * 0.83, y + Math.sin(a) * r * 0.83);
    ctx.rotate(a);
    ctx.fillStyle = tone(c, 0.22);
    ctx.fillRect(-m * 0.45, -m / 2, m * 0.9, m);
    ctx.strokeRect(-m * 0.45, -m / 2, m * 0.9, m);
    ctx.restore();
  }
  // Lit on its north-west shoulder, like every symbol in the pack.
  ctx.beginPath(); ctx.arc(x, y, r * 0.95, Math.PI * 1.05, Math.PI * 1.45);
  ctx.lineWidth = Math.max(0.8, w * 0.1); ctx.strokeStyle = 'rgba(255,248,230,0.35)'; ctx.stroke();
  ctx.restore();
}

export const PATH_STYLES = {
  river: {
    label: 'River',
    draw(ctx, item, pts) {
      const w = item.width || 10;
      ctx.save();
      taperedStroke(ctx, pts, Math.max(1, w * 0.18), w, item.color || '#4d7fa0');
      ctx.globalAlpha = 0.5;
      taperedStroke(ctx, pts, Math.max(0.6, w * 0.09), w * 0.45, item.highlight || '#8fc0d8');
      ctx.restore();
    },
  },
  road: {
    label: 'Road',
    draw(ctx, item, pts) {
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      traceSpline(ctx, pts);
      ctx.lineWidth = (item.width || 7) + 2.5;
      ctx.strokeStyle = item.edge || '#4a3a24';
      ctx.stroke();
      ctx.lineWidth = item.width || 7;
      ctx.strokeStyle = item.color || '#c8ab74';
      ctx.stroke();
      ctx.restore();
    },
  },
  trail: {
    label: 'Trail',
    draw(ctx, item, pts) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.setLineDash([(item.width || 4) * 1.4, (item.width || 4) * 1.9]);
      traceSpline(ctx, pts);
      ctx.lineWidth = item.width || 4;
      ctx.strokeStyle = item.color || '#6b5334';
      ctx.stroke();
      ctx.restore();
    },
  },
  border: {
    label: 'Border',
    draw(ctx, item, pts) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.85;
      ctx.setLineDash([(item.width || 5) * 2.4, (item.width || 5) * 1.2, 0.1, (item.width || 5) * 1.2]);
      traceSpline(ctx, pts);
      ctx.lineWidth = item.width || 5;
      ctx.strokeStyle = item.color || '#8a3b3b';
      ctx.stroke();
      ctx.restore();
    },
  },

  /* The kinds below are drawn as things set along the line rather than as a
   * stroke: the fences, hedges and walls that divide a battle map's fields
   * and gardens, and the cliffs and sea lanes of a region. Dungeondraft and
   * Wonderdraft do this with path textures bought as asset packs; these are
   * drawn in code, so the licence is this program's. */

  fence: {
    label: 'Fence',
    barrier: false,
    draw(ctx, item, pts) {
      const w = item.width || 6;
      const c = item.color || '#8a5c38';
      const poly = flattenSpline(pts);
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      // Two rails, seen from above as one with a lit edge, then the posts.
      traceSpline(ctx, pts);
      ctx.lineWidth = w * 0.55 + 2; ctx.strokeStyle = PATH_INK; ctx.stroke();
      ctx.lineWidth = w * 0.55; ctx.strokeStyle = c; ctx.stroke();
      ctx.lineWidth = Math.max(0.6, w * 0.14); ctx.strokeStyle = tone(c, 0.35); ctx.stroke();
      // A post at every corner of a sharp fence, then the bays between
      // shared out evenly; a curved one shares them along its whole length.
      const runs = [];
      if (item.sharp) {
        for (let i = 0; i < pts.length - 1; i++) if (pts[i] !== pts[i + 1]) runs.push([pts[i], pts[i + 1]]);
      } else runs.push(poly);
      const posts = [];
      for (const run of runs) {
        const len = lineLength(run);
        const bays = Math.max(1, Math.round(len / (w * 7)));
        const at = walkLine(run, len / bays);
        // The last post of one run is the first of the next.
        posts.push(...(posts.length ? at.slice(1) : at));
      }
      for (const p of posts) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.atan2(p.dy, p.dx));
        ctx.fillStyle = tone(c, -0.25);
        ctx.strokeStyle = PATH_INK; ctx.lineWidth = 1;
        ctx.fillRect(-w / 2, -w / 2, w, w);
        ctx.strokeRect(-w / 2, -w / 2, w, w);
        ctx.fillStyle = tone(c, 0.2);
        ctx.fillRect(-w / 2 + 1, -w / 2 + 1, w * 0.45, w * 0.45);
        ctx.restore();
      }
      ctx.restore();
    },
  },

  hedge: {
    label: 'Hedge',
    barrier: true,
    draw(ctx, item, pts) {
      const w = item.width || 24;
      const c = item.color || '#3f6a34';
      const poly = flattenSpline(pts);
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      // Its shadow to the south-east, then a dark body, then the clumps of
      // leaf that break the edge, lit on the side towards the light.
      ctx.save();
      ctx.translate(w * 0.14, w * 0.18);
      traceSpline(ctx, pts);
      ctx.lineWidth = w; ctx.strokeStyle = 'rgba(30,24,16,0.3)'; ctx.stroke();
      ctx.restore();
      traceSpline(ctx, pts);
      ctx.lineWidth = w + 2; ctx.strokeStyle = PATH_INK; ctx.stroke();
      ctx.lineWidth = w; ctx.strokeStyle = tone(c, -0.2); ctx.stroke();
      const steps = walkLine(poly, Math.max(2, w * 0.3));
      steps.forEach((p, i) => {
        const nx = -p.dy, ny = p.dx;
        const off = (jitter(item, i) - 0.5) * w * 0.5;
        const r = w * (0.2 + jitter(item, i, 1) * 0.14);
        const x = p.x + nx * off, y = p.y + ny * off;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = tone(c, (jitter(item, i, 2) - 0.5) * 0.25); ctx.fill();
        ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.45, 0, Math.PI * 2);
        ctx.fillStyle = tone(c, 0.28); ctx.fill();
      });
      ctx.restore();
    },
  },

  stonewall: {
    label: 'Stone wall',
    barrier: true,
    draw(ctx, item, pts) {
      const w = item.width || 12;
      const c = item.color || '#a09888';
      const poly = flattenSpline(pts);
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      traceSpline(ctx, pts);
      ctx.lineWidth = w + 2.5; ctx.strokeStyle = PATH_INK; ctx.stroke();
      ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke();
      // The coping stones, two courses side by side with their joints
      // staggered: each stone a quad from one joint to the next in its own
      // shade, so the wall reads as laid by hand and not as a railway.
      const fine = walkLine(poly, Math.max(1, w * 0.2));
      const h = w / 2;
      for (const [side, salt] of [[1, 0], [-1, 7]]) {
        let i = salt ? 2 : 0, k = 0;
        while (i < fine.length - 1) {
          const n = Math.max(2, Math.round((0.6 + jitter(item, k, salt) * 0.9) * 5));
          const j = Math.min(fine.length - 1, i + n);
          const a = fine[i], b = fine[j];
          const ax = -a.dy * h * side, ay = a.dx * h * side;
          const bx = -b.dy * h * side, by = b.dx * h * side;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.lineTo(b.x + bx, b.y + by);
          ctx.lineTo(a.x + ax, a.y + ay);
          ctx.closePath();
          ctx.fillStyle = tone(c, (jitter(item, k, salt + 3) - 0.5) * 0.5);
          ctx.fill();
          ctx.lineWidth = 0.8; ctx.strokeStyle = 'rgba(44,34,24,0.5)'; ctx.stroke();
          i = j; k++;
        }
      }
      ctx.restore();
    },
  },

  palisade: {
    label: 'Palisade',
    barrier: true,
    draw(ctx, item, pts) {
      const w = item.width || 10;
      const c = item.color || '#7a5634';
      const poly = flattenSpline(pts);
      ctx.save();
      ctx.save();
      ctx.translate(w * 0.2, w * 0.25);
      ctx.lineCap = 'round';
      traceSpline(ctx, pts);
      ctx.lineWidth = w; ctx.strokeStyle = 'rgba(30,24,16,0.3)'; ctx.stroke();
      ctx.restore();
      // Stakes shoulder to shoulder, each a sawn top seen end-on.
      walkLine(poly, w * 0.92).forEach((p, i) => {
        const r = w * (0.44 + jitter(item, i) * 0.08);
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fillStyle = tone(c, (jitter(item, i, 1) - 0.5) * 0.3); ctx.fill();
        ctx.lineWidth = 1; ctx.strokeStyle = PATH_INK; ctx.stroke();
        ctx.beginPath(); ctx.arc(p.x - r * 0.25, p.y - r * 0.25, r * 0.4, 0, Math.PI * 2);
        ctx.fillStyle = tone(c, 0.3); ctx.fill();
      });
      ctx.restore();
    },
  },

  /* A town's curtain wall, the thing Wonderdraft and Inkarnate users build
   * from bought rampart packs: a broad wall with a walk along its top,
   * battlements on the outer edge, and round towers at its ends, at every
   * corner and at intervals between. The battlements face the left of the
   * way it was drawn, so a town walled clockwise faces its enemies; Run it
   * the other way turns them round. */
  citywall: {
    label: 'City wall',
    barrier: true,
    sided: true,
    towered: true,
    draw(ctx, item, pts) {
      const w = item.width || 14;
      const c = item.color || '#b0a690';
      const poly = flattenSpline(pts);
      // pts arrive turned round when the wall is flipped; the gates are
      // stored against the points as drawn.
      const gates = gateSpans(item, poly, !!item.flip);
      ctx.save();
      ctx.lineCap = 'butt'; ctx.lineJoin = item.sharp ? 'miter' : 'round';
      ctx.save();
      if (gates.length) {
        // The wall is drawn with each gatehouse's footprint cut out of it,
        // so the passage is open ground and not wall painted over.
        ctx.beginPath();
        ctx.rect(-1e6, -1e6, 3e6, 3e6);
        for (const g of gates) {
          const box = gateBox(g);
          ctx.moveTo(box[0].x, box[0].y);
          for (let k = 1; k < 4; k++) ctx.lineTo(box[k].x, box[k].y);
          ctx.closePath();
        }
        ctx.clip('evenodd');
      }
      ctx.save();
      ctx.translate(w * 0.16, w * 0.2);
      traceSpline(ctx, pts);
      ctx.lineWidth = w; ctx.strokeStyle = 'rgba(30,24,16,0.3)'; ctx.stroke();
      ctx.restore();
      traceSpline(ctx, pts);
      ctx.lineWidth = w + 2.5; ctx.strokeStyle = PATH_INK; ctx.stroke();
      ctx.lineWidth = w; ctx.strokeStyle = tone(c, -0.12); ctx.stroke();
      // The wall-walk, worn paler down the middle by the watch.
      ctx.lineWidth = w * 0.42; ctx.strokeStyle = tone(c, 0.1); ctx.stroke();
      // Merlons and crenels along the outer edge, a merlon's width apart.
      const m = Math.max(1.5, w * 0.3);
      walkLine(poly, m * 2, m * 0.5).forEach((p) => {
        const nx = p.dy, ny = -p.dx;
        const off = w / 2 - m * 0.45;
        ctx.save();
        ctx.translate(p.x + nx * off, p.y + ny * off);
        ctx.rotate(Math.atan2(p.dy, p.dx));
        ctx.fillStyle = tone(c, 0.22);
        ctx.fillRect(-m / 2, -m * 0.45, m, m * 0.9);
        ctx.lineWidth = Math.max(0.5, w * 0.05); ctx.strokeStyle = PATH_INK;
        ctx.strokeRect(-m / 2, -m * 0.45, m, m * 0.9);
        ctx.restore();
      });
      ctx.restore();
      // A round tower between corners that would stand in or against a
      // gatehouse is left out, the gatehouse's own towers doing its work. A
      // corner or an end keeps its tower unless the gatehouse stands right
      // over it: the corner is still there, and wants holding.
      const clear = (t) => gates.every((g) => {
        const u = (t.x - g.x) * g.dx + (t.y - g.y) * g.dy;
        const v = -(t.x - g.x) * g.dy + (t.y - g.y) * g.dx;
        return Math.abs(u) > g.half + (t.fixed ? 0 : w * 1.15) || Math.abs(v) > w * 2;
      });
      for (const t of cityTowers(item, pts, poly, w)) if (clear(t)) drawTower(ctx, t.x, t.y, w, c);
      for (const g of gates) drawGatehouse(ctx, g, c);
      ctx.restore();
    },
  },

  cliff: {
    label: 'Cliff',
    barrier: false,
    // Which side of the line it draws on matters; transform.js reads this.
    sided: true,
    draw(ctx, item, pts) {
      const w = item.width || 18;
      const c = item.color || '#3a2c1e';
      const poly = flattenSpline(pts);
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      // The scarp's teeth hang off the right-hand side of the direction it
      // was drawn in -- downhill -- each a narrow wedge of its own length,
      // the old engraver's way of drawing a drop. Run it the other way puts
      // them on the left.
      ctx.fillStyle = c;
      walkLine(poly, Math.max(2, w * 0.3)).forEach((p, i) => {
        const nx = -p.dy, ny = p.dx;
        const len = w * (0.4 + jitter(item, i) * 0.6);
        const half = w * 0.09;
        ctx.beginPath();
        ctx.moveTo(p.x - p.dx * half, p.y - p.dy * half);
        ctx.lineTo(p.x + p.dx * half, p.y + p.dy * half);
        ctx.lineTo(p.x + nx * len, p.y + ny * len);
        ctx.closePath();
        ctx.globalAlpha = 0.85;
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      traceSpline(ctx, pts);
      ctx.lineWidth = Math.max(1.5, w * 0.13); ctx.strokeStyle = c; ctx.stroke();
      ctx.restore();
    },
  },

  searoute: {
    label: 'Sea route',
    draw(ctx, item, pts) {
      const w = item.width || 3;
      const c = item.color || '#7a2f2a';
      const poly = flattenSpline(pts);
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.setLineDash([w * 3, w * 2.6]);
      traceSpline(ctx, pts);
      ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke();
      ctx.setLineDash([]);
      // Chevrons along it saying which way the ships sail, starting half a
      // gap in so a short route still gets one in its middle.
      const len = lineLength(poly);
      const gap = Math.max(60, w * 40);
      const marks = walkLine(poly, gap, Math.min(gap / 2, len / 2));
      const arrow = (p) => {
        const s = w * 2.4, nx = -p.dy, ny = p.dx;
        ctx.beginPath();
        ctx.moveTo(p.x - p.dx * s + nx * s, p.y - p.dy * s + ny * s);
        ctx.lineTo(p.x, p.y);
        ctx.lineTo(p.x - p.dx * s - nx * s, p.y - p.dy * s - ny * s);
        ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke();
      };
      marks.forEach(arrow);
      ctx.restore();
    },
  },
};

/** The widest a path of this kind can be made. A curtain wall on a battle
 *  map is ten feet thick, 140 px at the usual scale; every other kind is
 *  narrow enough for the old 60. */
export function pathWidthMax(style) {
  return PATH_STYLES[style] && PATH_STYLES[style].towered ? 160 : 60;
}

/** Distance from a point to a path as drawn: its polyline, not just the
 *  points that were clicked, so a fence can be picked up mid-bay. */
export function pathDistance(item, pt) {
  const pts = pathGeometry(item);
  if (!pts) return Infinity;
  const poly = flattenSpline(item.sharp ? sharpen(pts) : pts);
  let best = Infinity;
  for (let i = 0; i < poly.length - 1; i++) {
    const a = poly[i], b = poly[i + 1];
    const dx = b.x - a.x, dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / l2)) : 0;
    best = Math.min(best, Math.hypot(a.x + dx * t - pt.x, a.y + dy * t - pt.y));
  }
  return best;
}

/* --------------------------------------------- paths that stop the light */

/* A hedge, a stone wall or a palisade is as much in the way of a torch as a
 * wall is, and in Dungeondraft the path tool's "Block light" is how a garden
 * becomes something to fight through. Only the kinds with a `barrier` say in
 * PATH_STYLES can do it -- a river that cast a shadow would be a bug -- and
 * only a path that carries `blocks: true`. The default lives in the tool, not
 * here, so a hedge drawn before this existed keeps lighting as it did. */

export function pathBlocks(item) {
  const kind = PATH_STYLES[item && item.style];
  return !!(item && item.blocks && kind && kind.barrier !== undefined);
}

/** The line a blocking path stops light along, as a polyline.
 *
 * The spline the renderer strokes, walked more coarsely: a shadow's edge
 * moves by well under a pixel, and every extra segment is three more rays
 * for every light. The lighting and the tabletop export both take it from
 * here, so the two cannot disagree about where a hedge is. */
export function pathShadowLine(item) {
  const pts = pathGeometry(item);
  if (!pts) return [];
  const poly = flattenSpline(item.sharp ? sharpen(pts) : pts, 16);
  // A sharp corner is given twice, which flattens to zero-length pieces; a
  // zero-length wall is harmless to the caster but noise in the export.
  const out = [poly[0]];
  for (let i = 1; i < poly.length; i++) {
    const a = out[out.length - 1], b = poly[i];
    if (Math.hypot(b.x - a.x, b.y - a.y) > 0.01) out.push(b);
  }
  return out.length > 1 ? out : [];
}

/** The paths layers whose blocking paths count: drawn, and in the players'
 *  copy only those the players are shown. */
function shadowPathLayers(doc, players) {
  return doc.layers.filter((l) => l.kind === 'paths' && layerVisible(doc, l)
    && !(players && layerGM(doc, l)));
}

/** Whether changing this layer can change a shadow. Every route that edits a
 *  layer and asks "was that the walls?" should be asking this instead. */
export function castsShadow(layer) {
  // A heights layer counts whether or not it stops the light just now: turning
  // that off has to relight as surely as turning it on, and the panel toggle
  // is not the only route -- a hidden layer, a deleted group, an undo. The
  // grid counts while heights stop the light, since the squares are the
  // grid's: deleting it takes every height shadow with it.
  return !!layer && (layer.kind === 'walls' || layer.kind === 'paths' || layer.kind === 'elevation'
    || (layer.kind === 'grid' && heightsStopLight(view.doc)));
}

/* Walls, doors and windows.
 *
 * These are the one part of a map that a virtual tabletop cares about as data
 * rather than as pixels: exported to Universal VTT they become line-of-sight
 * blockers and openable portals in Foundry or Roll20. So they are stored as
 * segments with a kind, not painted, and drawn from that. */
export const WALL_KINDS = {
  wall:   { label: 'Wall',        blocks: true,  portal: false },
  door:   { label: 'Door',        blocks: true,  portal: true },
  secret: { label: 'Secret door', blocks: true,  portal: true },
  window: { label: 'Window',      blocks: false, portal: false },
};

function renderWalls(layer, ctx) {
  const thick = layer.thickness || 7;
  // Under the walls, so the line is drawn over the ends of the strokes.
  renderHatching(layer, ctx);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const item of layer.ops) {
    drawWall(ctx, layer, item, thick);
  }
  ctx.setLineDash([]);
  ctx.restore();
}

/** One wall, door or window, in its layer's colours. The legend draws its
 *  samples with this too, so a door in the key is the door on the map. */
function drawWall(ctx, layer, item, thick) {
  const pts = item.points;
  if (!pts || pts.length < 2) return;
  const kind = item.kind || 'wall';
  if (kind === 'wall') {
    ctx.setLineDash([]);
    ctx.strokeStyle = layer.color || '#20242c';
    ctx.lineWidth = thick;
    strokeRun(ctx, pts);
    ctx.strokeStyle = 'rgba(255,255,255,.10)';
    ctx.lineWidth = Math.max(1, thick * 0.3);
    strokeRun(ctx, pts);
  } else if (kind === 'window') {
    ctx.setLineDash([]);
    ctx.strokeStyle = layer.color || '#20242c';
    ctx.lineWidth = thick;
    strokeRun(ctx, pts);
    ctx.strokeStyle = '#9fd0e8';
    ctx.lineWidth = Math.max(1, thick * 0.45);
    strokeRun(ctx, pts);
  } else {
    // a door: the wall is cut and a leaf drawn across the gap
    ctx.setLineDash(kind === 'secret' ? [6, 5] : []);
    ctx.strokeStyle = layer.doorColor || '#a8763c';
    ctx.lineWidth = thick * 0.9;
    strokeRun(ctx, pts);
    ctx.setLineDash([]);
    const a = pts[0], b = pts[pts.length - 1];
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(ang);
    ctx.strokeStyle = layer.color || '#20242c';
    ctx.lineWidth = Math.max(1, thick * 0.35);
    ctx.strokeRect(-len / 2, -thick * 0.6, len, thick * 1.2);
    ctx.restore();
  }
}

function strokeRun(ctx, pts) {
  ctx.beginPath();
  pts.forEach((pt, i) => (i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y)));
  ctx.stroke();
}

/* ----------------------------------------------------------------- hatching */

/** The look of the old hand-drawn dungeon plan: short bundles of parallel
 *  strokes hugging the outside of the walls, the rock beyond left bare.
 *
 * Which side of a wall is rock is not stored anywhere, so it is worked out.
 * The walls are rasterised small and the gaps between them labelled as
 * regions. Whatever touches the edge of the map is rock. From there a region
 * on the far side of a wall is the opposite of the one it was reached from,
 * and one on the far side of a door is the same -- a door joins floor to
 * floor -- taking the fewest walls over any route. So a room is floor, the
 * corridor through its door is floor, and a pocket of rock that a ring of
 * corridors closes off is rock again, which a plain flood from the edge of
 * the map took for one more room and left bare.
 *
 * A lone wall in the rock is hatched on both sides, which is what it is; a
 * room left open to the edge of the map is rock as far as this can tell, and
 * hatched inside.
 *
 * Each bundle is placed and turned from a hash of its lattice position, not
 * from a running random sequence, so adding a wall in one corner does not
 * reshuffle the hatching in every other. That also makes the rebuild a pure
 * function of the layer's own ops and settings, which is invariant (a). */
export const HATCH_DEFAULTS = { width: 36, size: 22 };
const HATCH_CELL = 4;      // px per cell of the region grid

// The panel's sliders keep to these, but a map file is other people's data:
// the work grows with 1/size^2, so a stroke length of 0.05 typed into a
// project.json would hang the tab as the map opened.
const HATCH_RANGE = { width: [8, 160], size: [8, 60] };
const hatchValue = (v, key) => (Number.isFinite(v) && v > 0
  ? Math.min(HATCH_RANGE[key][1], Math.max(HATCH_RANGE[key][0], v)) : HATCH_DEFAULTS[key]);

function hatchSettings(layer) {
  return {
    width: !layer.hatch ? 0 : hatchValue(layer.hatchWidth, 'width'),
    size: hatchValue(layer.hatchSize, 'size'),
    color: layer.hatchColor || layer.color || '#20242c',
  };
}

/** Rock (`out`) and near a wall (`near`), one entry per HATCH_CELL square. */
function hatchFields(layer, width) {
  const W = view.doc.width, H = view.doc.height, s = HATCH_CELL;
  const cw = Math.ceil(W / s), ch = Math.ceil(H / s);
  const c = makeCanvas(cw, ch);
  const g = c.getContext('2d');
  g.scale(1 / s, 1 / s);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = '#000';
  const runs = layer.ops.filter((o) => o.points && o.points.length >= 2);
  // At least two and a half cells wide, so a diagonal wall has no gap at the
  // corners of the small grid for a region to leak through.
  const barrier = Math.max(layer.thickness || 7, s * 2.5);
  g.lineWidth = barrier;
  for (const o of runs) strokeRun(g, o.points);
  const wall = g.getImageData(0, 0, cw, ch).data;
  g.clearRect(0, 0, W, H);
  g.lineWidth = width * 2;
  for (const o of runs) strokeRun(g, o.points);
  const near = g.getImageData(0, 0, cw, ch).data;

  // Regions: the gaps between walls, four-connected.
  const n = cw * ch;
  const label = new Int32Array(n).fill(-1);
  const queue = new Int32Array(n);
  let regions = 0;
  for (let start = 0; start < n; start++) {
    if (label[start] >= 0 || wall[start * 4 + 3]) continue;
    let head = 0, tail = 0;
    label[start] = regions; queue[tail++] = start;
    while (head < tail) {
      const i = queue[head++], x = i % cw;
      const go = (k) => { if (label[k] < 0 && !wall[k * 4 + 3]) { label[k] = regions; queue[tail++] = k; } };
      if (x > 0) go(i - 1);
      if (x < cw - 1) go(i + 1);
      if (i >= cw) go(i - cw);
      if (i < n - cw) go(i + cw);
    }
    regions++;
  }

  // Which regions face each other across which run, probed a little way out
  // from both sides of it -- past the barrier, so the probe lands in a gap.
  const links = Array.from({ length: regions }, () => []);
  const at = (x, y) => {
    const cx = Math.floor(x / s), cy = Math.floor(y / s);
    return cx < 0 || cy < 0 || cx >= cw || cy >= ch ? -1 : label[cy * cw + cx];
  };
  // A door in a building's outside wall still has rock on one side of it, so
  // it costs a wall there; costing nothing, it gave the room behind it the
  // outside's parity, and every room beyond was hatched through.
  const framed = new Uint8Array(regions);
  const onEdge = (i) => { if (label[i] >= 0) framed[label[i]] = 1; };
  for (let x = 0; x < cw; x++) { onEdge(x); onEdge((ch - 1) * cw + x); }
  for (let y = 0; y < ch; y++) { onEdge(y * cw); onEdge(y * cw + cw - 1); }
  // A wall drawn all the way round the frame leaves no region on the edge to
  // start from, and every region came out unreached -- no hatching anywhere.
  // Such a wall is the map's edge drawn in ink, so what lies just inside it
  // starts the walk instead, as it would with the wall a cell further out. It
  // has to count as framed too, or a door in a room's outside wall costs
  // nothing again and the room behind it is hatched as rock.
  const inside = [];
  if (!framed.some((f) => f)) {
    const depth = Math.ceil(barrier / s) + 2;
    const inward = (x, y, dx, dy) => {
      for (let t = 0; t <= depth; t++) {
        const xx = x + dx * t, yy = y + dy * t;
        if (xx < 0 || yy < 0 || xx >= cw || yy >= ch) return;
        const i = yy * cw + xx;
        if (label[i] >= 0) { inside.push(i); framed[label[i]] = 1; return; }
      }
    };
    for (let x = 0; x < cw; x++) { inward(x, 0, 0, 1); inward(x, ch - 1, 0, -1); }
    for (let y = 0; y < ch; y++) { inward(0, y, 1, 0); inward(cw - 1, y, -1, 0); }
  }
  const reach = barrier / 2 + s * 1.5;
  for (const o of runs) {
    const portal = !!(WALL_KINDS[o.kind] && WALL_KINDS[o.kind].portal);
    for (let k = 0; k + 1 < o.points.length; k++) {
      const a = o.points[k], b = o.points[k + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 1e-6) continue;
      const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
      for (let d = Math.min(len / 2, reach); d <= len - Math.min(len / 2, reach) + 1e-6; d += s * 2) {
        const px = a.x + ux * d, py = a.y + uy * d;
        const l = at(px - uy * reach, py + ux * reach), r = at(px + uy * reach, py - ux * reach);
        if (l < 0 || r < 0 || l === r) continue;
        const cost = portal && !framed[l] && !framed[r] ? 0 : 1;
        links[l].push(r, cost);
        links[r].push(l, cost);
      }
    }
  }

  // Fewest walls from the edge: a 0-1 walk, doors costing nothing. A region
  // nothing reaches keeps -1, which the parity test below reads as floor.
  const dist = new Int32Array(regions).fill(-1);
  // A region can be queued once per improvement, so the deque is sized by the
  // links rather than the regions, with room to grow at either end.
  let pushes = regions;
  for (const ls of links) pushes += ls.length / 2;
  const deque = new Int32Array(pushes * 2 + 2);
  let front = pushes + 1, back = pushes + 1;
  const edgeRegion = (i) => { const r = label[i]; if (r >= 0 && dist[r] < 0) { dist[r] = 0; deque[back++] = r; } };
  for (let x = 0; x < cw; x++) { edgeRegion(x); edgeRegion((ch - 1) * cw + x); }
  for (let y = 0; y < ch; y++) { edgeRegion(y * cw); edgeRegion(y * cw + cw - 1); }
  for (const i of inside) edgeRegion(i);
  const done = new Uint8Array(regions);
  while (front < back) {
    const r = deque[front++];
    if (done[r]) continue;
    done[r] = 1;
    const ls = links[r];
    for (let k = 0; k < ls.length; k += 2) {
      const q = ls[k], nd = dist[r] + ls[k + 1];
      if (dist[q] >= 0 && dist[q] <= nd) continue;
      dist[q] = nd;
      if (ls[k + 1] === 0) deque[--front] = q; else deque[back++] = q;
    }
  }

  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (label[i] >= 0 && !(dist[label[i]] & 1)) out[i] = 1;
  // The wall's own cells on the rock side count as rock, so the strokes run
  // right up under the line instead of stopping a few pixels short.
  const edge = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (label[i] >= 0) continue;
    const x = i % cw;
    if ((x > 0 && out[i - 1]) || (x < cw - 1 && out[i + 1])
        || (i >= cw && out[i - cw]) || (i < n - cw && out[i + cw])) edge[i] = 1;
  }
  return { cw, ch, out, edge, near };
}

function hatchHash(i, j) {
  let h = Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ 0x5bd1e995;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return (h ^ (h >>> 12)) >>> 0;
}

function renderHatching(layer, ctx) {
  const set = hatchSettings(layer);
  if (!set.width) return;
  const W = view.doc.width, H = view.doc.height, s = HATCH_CELL;
  const f = hatchFields(layer, set.width);
  const rock = (x, y) => {
    const cx = Math.floor(x / s), cy = Math.floor(y / s);
    if (cx < 0 || cy < 0 || cx >= f.cw || cy >= f.ch) return false;
    const k = cy * f.cw + cx;
    return f.out[k] === 1 || f.edge[k] === 1;
  };
  // How far a stroke can run from its middle before it leaves the rock: a
  // bundle by a wall reaches across it, and is cut back to the wall here
  // rather than by compositing a mask over the whole map afterwards, which
  // cost more than drawing the strokes did.
  const run = (x, y, dx, dy, half) => {
    let t = 0;
    while (t < half) {
      const nt = Math.min(half, t + s / 2);
      if (!rock(x + dx * nt, y + dy * nt)) break;
      t = nt;
    }
    return t;
  };

  ctx.save();
  ctx.strokeStyle = set.color;
  ctx.lineWidth = Math.max(1, set.size * 0.065);
  ctx.lineCap = 'butt';
  ctx.beginPath();
  const step = set.size * 0.8;
  const cols = Math.ceil(W / step) + 1, rows = Math.ceil(H / step) + 1;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const r = rng(hatchHash(i, j));
      const x = (i + 0.15 + r() * 0.7) * step, y = (j + 0.15 + r() * 0.7) * step;
      const cx = Math.floor(x / s), cy = Math.floor(y / s);
      if (cx < 0 || cy < 0 || cx >= f.cw || cy >= f.ch) continue;
      const k = cy * f.cw + cx;
      // Placed by its middle, so the band ends raggedly a bundle at a time,
      // as a pen leaves it, rather than along a ruled line.
      if (!(f.out[k] || f.edge[k]) || !f.near[k * 4 + 3]) continue;
      const ang = r() * Math.PI;
      const dx = Math.cos(ang), dy = Math.sin(ang);
      const count = 3 + Math.floor(r() * 3);
      const gap = set.size * 0.24;
      for (let m = 0; m < count; m++) {
        const off = (m - (count - 1) / 2) * gap;
        const half = set.size * (0.38 + r() * 0.16);
        const px = x - dy * off, py = y + dx * off;
        if (!rock(px, py)) continue;
        const fwd = run(px, py, dx, dy, half), back = run(px, py, -dx, -dy, half);
        if (fwd + back < 1) continue;
        ctx.moveTo(px - dx * back, py - dy * back);
        ctx.lineTo(px + dx * fwd, py + dy * fwd);
      }
    }
  }
  ctx.stroke();
  ctx.restore();
}

/* ----------------------------------------------------------------- lighting */

/** The segments a light can be stopped by.
 *
 * `blocks` on WALL_KINDS already knows which ones those are: a window is a
 * wall you can see through, and it should light the room behind it. */
export function wallSegments(doc, { players = false } = {}) {
  const target = doc || view.doc;
  const out = [];
  const layer = target.layers.find((l) => l.kind === 'walls');
  // layerVisible, never layer.visible: a group vetoes what its members draw,
  // and a wall nobody can see must not go on casting a shadow either. Nor, in
  // the players' copy, may a wall the GM keeps to themselves: its shadow
  // would draw the very wall the copy leaves out.
  if (layer && layerVisible(target, layer) && !(players && layerGM(target, layer))) {
    for (const item of layer.ops) {
      if (!(WALL_KINDS[item.kind] || WALL_KINDS.wall).blocks) continue;
      const pts = item.points || [];
      for (let i = 1; i < pts.length; i++) out.push({ a: pts[i - 1], b: pts[i] });
    }
  }
  // The same two rules for hedges and walls drawn as paths.
  for (const l of shadowPathLayers(target, players)) {
    for (const item of l.ops) {
      if (!pathBlocks(item)) continue;
      // An open gate lets the light through; a shut one is wall like the rest.
      for (const line of pathShadowRuns(item)) {
        for (let i = 1; i < line.length; i++) out.push({ a: line[i - 1], b: line[i] });
      }
    }
  }
  return out;
}

/* Heights that stop the light.
 *
 * Foundry's Elevated Vision and Terrain Height Tools both let raised ground
 * hide what is behind it, and a map with a dais and a pit but light that
 * ignores them tells the table something false. Which squares are in the way
 * depends on where the light stands -- a lamp on a ledge shines down off it, a
 * lamp at its foot is shut out by it -- so these segments are worked out per
 * light, unlike the walls, which stop every light alike. A square stops a
 * light when it stands at least the layer's `blockAt` above the square the
 * light is in; the light then reaches its edge and no further, top included,
 * since a light below a ledge cannot see onto it. */

export const HEIGHT_SHADOW_DEFAULT = 10;

/** Every square on a heights layer that may stop the light, with the height
 *  each stands at. The same reading as elevationSquares -- upper layer wins,
 *  hidden layers count for nothing -- plus, in the players' copy, nothing
 *  from a layer the GM keeps to themselves, or its shadow would draw it. A
 *  square set by a layer that does not stop the light, over one that does,
 *  does not stop it: the upper layer is the one the map shows. */
export function heightField(doc, { players = false } = {}) {
  const target = doc || view.doc;
  const grid = gridLayer(target);
  const squares = new Map();
  if (!grid || grid.type !== 'square') return { grid, squares, any: false };
  for (const layer of target.layers) {
    if (layer.kind !== 'elevation' || !layerVisible(target, layer)) continue;
    if (players && layerGM(target, layer)) continue;
    const stops = layer.blocks === true;
    const at = Math.max(0.01, Number(layer.blockAt) || HEIGHT_SHADOW_DEFAULT);
    for (const op of layer.ops || []) {
      if (!op || !Number.isInteger(op.col) || !Number.isInteger(op.row)) continue;
      const h = Number(op.height);
      if (!Number.isFinite(h) || h === 0) continue;
      squares.set(op.col + ',' + op.row,
        { h: Math.max(-HEIGHT_LIMIT, Math.min(HEIGHT_LIMIT, h)), stops, at });
    }
  }
  let any = false;
  for (const s of squares.values()) if (s.stops) { any = true; break; }
  return { grid, squares, any };
}

/** The edges that stop one light: the outline of every square standing high
 *  enough above the light -- its own square's ground plus the height it hangs
 *  at -- with runs along one grid line joined so a long ledge costs the
 *  shadow caster two corners, not one per square. When the open ground
 *  itself is high enough -- the light is down a pit -- the squares that stop
 *  it are endless, so the outline is drawn round the few that do not
 *  instead; it is the same set of edges either way. Only a pit
 *  on a layer that stops the light is walled in by the ground round it, and
 *  by that layer's own height: one layer's setting must not shut in the
 *  lights standing in another's pits. */
export function heightSegments(field, op) {
  if (!field || !field.any) return [];
  const g = field.grid, size = g.size || 64, ox = g.offsetX || 0, oy = g.offsetY || 0;
  const here = Math.floor((op.x - ox) / size + 1e-6) + ',' + Math.floor((op.y - oy) / size + 1e-6);
  const own = field.squares.get(here);
  // A light hung up a wall stands that much higher than the floor under it,
  // and every test below is against where the flame is, not where its
  // square is. Adding it here rather than to the field keeps one light's
  // height from moving the ground under every other light.
  const base = (own ? own.h : 0) + lightHeight(op);
  const groundStops = !!own && own.stops && 0 - base >= own.at;
  const stops = (key) => {
    const s = field.squares.get(key);
    return s ? s.stops && s.h - base >= s.at : groundStops;
  };
  // The finite side of the outline: the squares that stop the light, or,
  // when the ground does, the squares that do not.
  const side = [];
  for (const key of field.squares.keys()) if (stops(key) !== groundStops) side.push(key);
  if (!side.length) return [];
  // Unit edges keyed by the grid line they lie on, then joined along it.
  const rows = new Map(), cols = new Map();
  const add = (m, line, at) => { if (!m.has(line)) m.set(line, []); m.get(line).push(at); };
  for (const key of side) {
    const [c, r] = key.split(',').map(Number);
    const mine = stops(key);
    if (stops(c + ',' + (r - 1)) !== mine) add(rows, r, c);
    if (stops(c + ',' + (r + 1)) !== mine) add(rows, r + 1, c);
    if (stops((c - 1) + ',' + r) !== mine) add(cols, c, r);
    if (stops((c + 1) + ',' + r) !== mine) add(cols, c + 1, r);
  }
  const out = [];
  const join = (m, make) => {
    for (const [line, list] of m) {
      list.sort((a, b) => a - b);
      let start = list[0], end = list[0];
      for (let i = 1; i <= list.length; i++) {
        if (i < list.length && list[i] === end + 1) { end = list[i]; continue; }
        out.push(make(line, start, end + 1));
        if (i < list.length) start = end = list[i];
      }
    }
  };
  join(rows, (r, c0, c1) => ({ a: { x: ox + c0 * size, y: oy + r * size }, b: { x: ox + c1 * size, y: oy + r * size } }));
  join(cols, (c, r0, r1) => ({ a: { x: ox + c * size, y: oy + r0 * size }, b: { x: ox + c * size, y: oy + r1 * size } }));
  return out;
}

/** How far above the ground of its own square a light hangs, in the map's
 *  units. Absent, blank or nonsense is the floor, so every light placed
 *  before lights could hang casts exactly the shadows it always did; too
 *  high is the heights' own limit, as an eye height is. */
export function lightHeight(op) {
  const h = Number(op && op.height);
  return h > 0 ? Math.min(HEIGHT_LIMIT, h) : 0;
}

/** Does any visible heights layer stop the light? Asked before relighting on
 *  a grid change, which moves every square and so every edge. */
function heightsStopLight(doc) {
  return !!doc && doc.layers.some((l) => l.kind === 'elevation' && l.blocks === true
    && (l.ops || []).length && layerVisible(doc, l));
}

export function lightRadii(op) {
  const bright = Math.max(1, op.bright || 120);
  return { bright, dim: Math.max(bright, op.dim || bright * 2) };
}

/** Lighting is one layer of darkness that every light cuts a hole in.
 *
 * Doing it this way rather than additively is what keeps it composable with
 * the rest of the stack: the result is an ordinary RGBA layer with an ordinary
 * blend mode, so it exports, flattens and reorders like any other. */
function renderLights(layer, ctx, { players = false } = {}) {
  const doc = view.doc;
  const ambient = layer.ambient != null ? layer.ambient : 0;
  const glow = layer.glow != null ? layer.glow : 0.15;
  const walls = layer.shadows === false ? [] : wallSegments(doc, { players });
  const field = layer.shadows === false ? null : heightField(doc, { players });
  // Worked out once a light, since both passes clip to the same shape.
  const cast = new Map();
  const segsFor = (op) => {
    if (!field || !field.any) return walls;
    if (!cast.has(op)) cast.set(op, walls.concat(heightSegments(field, op)));
    return cast.get(op);
  };

  if (ambient > 0) {
    ctx.save();
    ctx.globalAlpha = ambient;
    ctx.fillStyle = layer.color || '#060912';
    ctx.fillRect(0, 0, doc.width, doc.height);
    ctx.restore();
  }

  // Pass one: erase the darkness inside each light's reach.
  for (const op of layer.ops) {
    if (op.on === false) continue;
    const { bright, dim } = lightRadii(op);
    const k = op.intensity != null ? op.intensity : 1;
    if (k <= 0) continue;
    ctx.save();
    clipLight(ctx, op, dim, segsFor(op));
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = falloff(ctx, op, bright, dim, '0,0,0', k);
    ctx.fillRect(op.x - dim, op.y - dim, dim * 2, dim * 2);
    ctx.restore();
  }

  // Pass two: the colour of the light itself. Without this every lamp is a
  // grey hole, and a torch and a moonbeam look identical.
  if (glow > 0) {
    for (const op of layer.ops) {
      if (op.on === false) continue;
      const { bright, dim } = lightRadii(op);
      const k = (op.intensity != null ? op.intensity : 1) * glow;
      if (k <= 0) continue;
      ctx.save();
      clipLight(ctx, op, dim, segsFor(op));
      ctx.fillStyle = falloff(ctx, op, bright, dim, rgbTriplet(op.color || '#ffd9a0'), k);
      ctx.fillRect(op.x - dim, op.y - dim, dim * 2, dim * 2);
      ctx.restore();
    }
  }
}

/** Full strength out to the bright radius, then down to nothing at the dim
 *  one — the two-radius falloff every tabletop rulebook describes. */
function falloff(ctx, op, bright, dim, triplet, alpha) {
  const g = ctx.createRadialGradient(op.x, op.y, 0, op.x, op.y, dim);
  const inner = Math.min(0.995, bright / dim);
  g.addColorStop(0, `rgba(${triplet},${alpha})`);
  g.addColorStop(inner, `rgba(${triplet},${alpha})`);
  g.addColorStop(1, `rgba(${triplet},0)`);
  return g;
}

function clipLight(ctx, op, radius, segs) {
  light.litPath(ctx, op, radius, segs);
  ctx.clip();
  // A second clip intersects the first, so a shuttered lantern is the wedge of
  // what it faces and the walls, not one or the other.
  if (light.isCone(op)) { light.conePath(ctx, op, radius); ctx.clip(); }
}

function rgbTriplet(hex) {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex || '');
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)].join(',') : '255,217,160';
}

export const LABEL_STYLES = {
  title:      { font: '600 %spx Georgia, "Times New Roman", serif', spacing: 0.14, size: 64 },
  region:     { font: 'italic 500 %spx Georgia, "Times New Roman", serif', spacing: 0.3, size: 38 },
  settlement: { font: '500 %spx Georgia, "Times New Roman", serif', spacing: 0.06, size: 22 },
  water:      { font: 'italic 400 %spx Georgia, "Times New Roman", serif', spacing: 0.22, size: 28 },
};

function renderLabels(layer, ctx) {
  for (const item of layer.ops) {
    const style = LABEL_STYLES[item.style] || LABEL_STYLES.settlement;
    const size = item.size || style.size;
    const gap = style.spacing > 0.01 ? size * style.spacing : 0;
    const text = item.text || '';
    // A label with points follows them; one without sits on a straight
    // baseline at x,y, exactly as it always has.
    const curve = item.points && item.points.length > 1 ? readable(item.points) : null;
    const halo = item.halo !== false;

    ctx.save();
    ctx.font = style.font.replace('%s', size);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (halo) {
      ctx.lineWidth = Math.max(2, size * 0.16);
      ctx.strokeStyle = item.haloColor || 'rgba(244,236,216,.85)';
      ctx.lineJoin = 'round';
    }
    if (curve) {
      if (halo) drawOnPath(ctx, text, gap, curve, size, true);
      ctx.fillStyle = item.color || '#3a2c1e';
      drawOnPath(ctx, text, gap, curve, size, false);
    } else {
      ctx.translate(item.x, item.y);
      if (item.rot) ctx.rotate(item.rot);
      const spaced = gap ? spaceOut(text, gap) : text;
      if (halo) drawSpaced(ctx, spaced, true);
      ctx.fillStyle = item.color || '#3a2c1e';
      drawSpaced(ctx, spaced, false);
    }
    ctx.restore();
  }
}

/* ------------------------------------------------------- text along a path */

/** A curve drawn right to left would set its text upside down. Nobody wants
 *  that, and nobody wants to have to draw their curves in a particular
 *  direction either, so it is turned round here. */
function readable(points) {
  const a = points[0], b = points[points.length - 1];
  return b.x < a.x ? points.slice().reverse() : points;
}

/** Walk a polyline by distance travelled rather than by index, which is what
 *  spaces letters evenly regardless of how the points happen to fall. */
function pathWalker(points) {
  const segs = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1e-6) continue;
    segs.push({ a, b, len, at: total });
    total += len;
  }
  // Past either end the walk carries straight on along the end segment. A
  // name longer than its curve used to stop dead at the ends, and every letter
  // that did not fit was drawn on top of the last one there.
  const along = (s, d) => {
    const t = (d - s.at) / s.len;
    return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t };
  };
  const at = (d) => {
    if (!segs.length) return null;
    if (d <= 0) return along(segs[0], d);
    for (const s of segs) if (d <= s.at + s.len) return along(s, d);
    return along(segs[segs.length - 1], d);
  };
  return {
    total,
    at,
    /** The tangent, measured across a span rather than at a point. Taking it
     *  from one segment makes every letter jitter wherever a hand-drawn curve
     *  has a kink in it. */
    angleAt(d, span) {
      // Off the end, the end segment's own heading: clamping both ends of the
      // span there would measure it backwards.
      if (d < 0 || d > total) {
        const s = d < 0 ? segs[0] : segs[segs.length - 1];
        return s ? Math.atan2(s.b.y - s.a.y, s.b.x - s.a.x) : 0;
      }
      const a = at(Math.max(0, d - span)), b = at(Math.min(total, d + span));
      return a && b ? Math.atan2(b.y - a.y, b.x - a.x) : 0;
    },
  };
}

function drawOnPath(ctx, text, gap, points, size, stroke) {
  const walk = pathWalker(points);
  if (!walk.total) return;
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const run = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, chars.length - 1);
  // Centred on the curve, so a name sits in the middle of the coast it names
  // rather than starting wherever the drag happened to begin.
  let d = (walk.total - run) / 2;
  const span = Math.max(4, size * 0.4);
  for (let i = 0; i < chars.length; i++) {
    const mid = d + widths[i] / 2;
    const pos = walk.at(mid);
    if (!pos) break;
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(walk.angleAt(mid, span));
    if (stroke) ctx.strokeText(chars[i], 0, 0); else ctx.fillText(chars[i], 0, 0);
    ctx.restore();
    d += widths[i] + gap;
  }
}

function spaceOut(text, px) {
  return { text, px };
}

function drawSpaced(ctx, spaced, stroke) {
  const { text, px } = spaced.px != null ? spaced : { text: spaced, px: 0 };
  if (!px) {
    if (stroke) ctx.strokeText(text, 0, 0); else ctx.fillText(text, 0, 0);
    return;
  }
  // By code point, as the letters are drawn: text.length counts UTF-16 units,
  // so a name in astral letters had a gap too many per letter in its width.
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + px * (chars.length - 1);
  let x = -total / 2;
  chars.forEach((ch, i) => {
    const w = widths[i];
    if (stroke) ctx.strokeText(ch, x + w / 2, 0); else ctx.fillText(ch, x + w / 2, 0);
    x += w + px;
  });
}

function renderGrid(layer, ctx) {
  if (!layer.type || layer.type === 'none') return;
  const w = view.doc.width, h = view.doc.height;
  const size = Math.max(4, layer.size || 64);
  ctx.save();
  ctx.strokeStyle = layer.color || '#3a2c1e';
  // No globalAlpha here. compositeAll applies layerAlpha to this canvas, so
  // baking the opacity in as well squared it -- a grid set to 34% drew at 12%,
  // and the Opacity slider changed only one of the two factors, so the map
  // came back looking different after a reload.
  ctx.lineWidth = layer.lineWidth || 1;
  const ox = layer.offsetX || 0, oy = layer.offsetY || 0;
  ctx.beginPath();
  if (layer.type === 'square') {
    for (let x = ox % size; x <= w; x += size) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, h); }
    for (let y = oy % size; y <= h; y += size) { ctx.moveTo(0, y + 0.5); ctx.lineTo(w, y + 0.5); }
  } else {
    // The geometry lives in hex.js so that what is drawn here and what the
    // snapping picks can never drift apart.
    hex.forEach(layer, w, h, (cx, cy, col, row, q, r) => {
      const pts = hex.corners(layer, q, r);
      for (let i = 0; i < 6; i++) {
        if (i === 0) ctx.moveTo(pts[i].x, pts[i].y); else ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.closePath();
    });
  }
  ctx.stroke();
  ctx.restore();
}

function renderPaper(layer, ctx) {
  const w = view.doc.width, h = view.doc.height;
  const pat = layer.texture ? pattern(ctx, layer.texture, layer.scale || 1) : null;
  if (pat) {
    ctx.save();
    // See renderGrid: the layer's opacity belongs to compositeAll alone.
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  if (layer.vignette > 0) {
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.32,
                                       w / 2, h / 2, Math.max(w, h) * 0.72);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(38,26,10,${layer.vignette})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  if (layer.edge > 0) {
    const inset = Math.min(w, h) * 0.02;
    ctx.save();
    ctx.globalAlpha = layer.edge;
    ctx.strokeStyle = 'rgba(58,44,30,.9)';
    ctx.lineWidth = Math.max(2, Math.min(w, h) * 0.004);
    ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
    ctx.lineWidth = Math.max(1, ctx.lineWidth * 0.34);
    ctx.strokeRect(inset * 1.9, inset * 1.9, w - inset * 3.8, h - inset * 3.8);
    ctx.restore();
  }
}

/* ------------------------------------------------------------------- frame */

/* A decorative border round the whole map, the way an atlas plate or a
 * module's poster map is framed. Its own layer rather than more options on the
 * paper: the paper is composited at low opacity with Multiply, which turns a
 * frame's light colours into nothing and its dark ones into a grey, and a
 * frame has to sit over the land rather than under the ink.
 *
 * Everything is measured from the shorter side of the map, so a frame keeps
 * its proportions when the canvas is resized, and nothing in it is random
 * except through a fixed seed: a reloaded map must draw the same frame. */

export const FRAME_STYLES = {
  // For a title or a scale bar on a map that wants no border round it.
  none:   { label: 'No border' },
  rule:   { label: 'Double rule' },
  atlas:  { label: 'Atlas bars' },
  ornate: { label: 'Ornate corners' },
  rope:   { label: 'Rope' },
  stone:  { label: 'Stone blocks' },
};

/* Where the title cartouche sits. Top and bottom straddle the frame's band,
 * as the plate on an atlas sheet does; the corners sit just inside it. 'none'
 * is the default, so a frame saved before cartouches existed draws as it did. */
export const CARTOUCHE_PLACES = {
  none:           { label: 'No title' },
  top:            { label: 'Top, across the frame' },
  bottom:         { label: 'Bottom, across the frame' },
  'top-left':     { label: 'Top left, inside' },
  'top-right':    { label: 'Top right, inside' },
  'bottom-left':  { label: 'Bottom left, inside' },
  'bottom-right': { label: 'Bottom right, inside' },
};

/* Grid references round the inside of the frame: letters across, numbers
 * down, so "the inn at C4" means one square on the table. 'sheet' divides the
 * map into squares of its own, as an atlas plate is; 'grid' letters the map's
 * own grid, square or hex. 'none' is the default, so a frame saved before
 * references existed draws as it did. */
export const FRAME_REFS = {
  none:  { label: 'None' },
  sheet: { label: 'Divide the sheet' },
  grid:  { label: 'Follow the map\'s grid' },
};

/* Where the scale bar sits: always inside the band, and inside the grid
 * references when there are any. 'none' is the default, so a frame saved
 * before scale bars existed draws as it did. */
export const SCALE_PLACES = {
  none:           { label: 'No scale bar' },
  'bottom-left':  { label: 'Bottom left' },
  bottom:         { label: 'Bottom, in the middle' },
  'bottom-right': { label: 'Bottom right' },
  'top-left':     { label: 'Top left' },
  top:            { label: 'Top, in the middle' },
  'top-right':    { label: 'Top right' },
};

/* Where the legend sits: inside the band and the references, as the scale bar
 * is. 'none' is the default, so a frame saved before legends existed draws as
 * it did. */
export const LEGEND_PLACES = {
  none:           { label: 'No legend' },
  'top-left':     { label: 'Top left' },
  left:           { label: 'Left, half way down' },
  'bottom-left':  { label: 'Bottom left' },
  'top-right':    { label: 'Top right' },
  right:          { label: 'Right, half way down' },
  'bottom-right': { label: 'Bottom right' },
};

export const FRAME_DEFAULTS = {
  style: 'atlas', size: 1, margin: 1, color: '#3a2c1e', accent: '#efe3c6', mat: true,
  cartouche: 'none', title: '', subtitle: '', titleSize: 1,
  refs: 'none', refCols: 8,
  scaleBar: 'none', scaleSize: 1, dayTravel: 0,
  legend: 'none', legendTitle: '', legendSize: 1,
  legendGround: true, legendSymbols: true, legendLines: true, legendRegions: false,
};

const FRAME_RANGE = {
  size: [0.4, 3], margin: [0, 4], titleSize: [0.5, 2], refCols: [2, 26],
  scaleSize: [0.5, 2], dayTravel: [0, 100000], legendSize: [0.5, 2],
};

// Long enough for any real title; short enough that a pasted paragraph does
// not become a plate wider than the map.
const CARTOUCHE_MAX_CHARS = 80;
const LEGEND_MAX_CHARS = 40;
const shortText = (v, most) => (typeof v === 'string' ? Array.from(v.trim()).slice(0, most).join('') : '');

/** A frame field as the renderer will use it: defaulted, and held to range so
 *  a hand-edited file cannot ask for a band wider than the map. */
export function frameValue(layer, key) {
  const v = layer[key];
  if (key === 'style') return FRAME_STYLES[v] ? v : FRAME_DEFAULTS.style;
  if (key === 'cartouche') return Object.hasOwn(CARTOUCHE_PLACES, v) ? v : FRAME_DEFAULTS.cartouche;
  if (key === 'title' || key === 'subtitle') return shortText(v, CARTOUCHE_MAX_CHARS);
  if (key === 'legend') return Object.hasOwn(LEGEND_PLACES, v) ? v : FRAME_DEFAULTS.legend;
  if (key === 'legendTitle') return shortText(v, LEGEND_MAX_CHARS);
  if (key === 'scaleBar') return Object.hasOwn(SCALE_PLACES, v) ? v : FRAME_DEFAULTS.scaleBar;
  if (key === 'refs') return Object.hasOwn(FRAME_REFS, v) ? v : FRAME_DEFAULTS.refs;
  // A count of squares has to be whole, or the last one is a sliver.
  if (key === 'refCols') return Number.isFinite(v) ? Math.round(clamp(v, 2, 26)) : FRAME_DEFAULTS.refCols;
  if (typeof FRAME_DEFAULTS[key] === 'boolean') return v === undefined ? FRAME_DEFAULTS[key] : !!v;
  if (FRAME_RANGE[key]) {
    return Number.isFinite(v) ? clamp(v, FRAME_RANGE[key][0], FRAME_RANGE[key][1]) : FRAME_DEFAULTS[key];
  }
  return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : FRAME_DEFAULTS[key];
}

/** Where the frame's band lies: `outer` and `inner` are insets from the edge
 *  of the map. Exported for the tests, which check the band by its pixels. */
export function frameBand(layer, w, h) {
  const unit = Math.min(w, h) * 0.02;
  const outer = unit * frameValue(layer, 'margin');
  const band = unit * 1.1 * frameValue(layer, 'size');
  return { outer, inner: outer + band, band, unit };
}

function frameRect(ctx, inset, w, h) {
  ctx.rect(inset, inset, w - inset * 2, h - inset * 2);
}

/** The four sides of the band as runs: where each starts, which way it goes,
 *  and how long it is between the corner squares. */
function frameSides(o, i, w, h) {
  const b = i - o;
  return [
    { x: o + b, y: o, dx: 1, dy: 0, len: w - 2 * i, across: [0, 1] },
    { x: w - o, y: o + b, dx: 0, dy: 1, len: h - 2 * i, across: [-1, 0] },
    { x: w - o - b, y: h - o, dx: -1, dy: 0, len: w - 2 * i, across: [0, -1] },
    { x: o, y: h - o - b, dx: 0, dy: -1, len: h - 2 * i, across: [1, 0] },
  ];
}

function frameCorners(o, i, w, h) {
  const b = i - o;
  return [[o, o], [w - o - b, o], [w - o - b, h - o - b], [o, h - o - b]].map(([x, y]) => ({ x, y, b }));
}

const FRAME_DRAW = {
  none() {},

  rule(ctx, g, w, h, ink) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(2, g.band * 0.22);
    ctx.beginPath(); frameRect(ctx, g.outer + ctx.lineWidth / 2, w, h); ctx.stroke();
    ctx.lineWidth = Math.max(1, g.band * 0.08);
    ctx.beginPath(); frameRect(ctx, g.inner - ctx.lineWidth / 2, w, h); ctx.stroke();
  },

  atlas(ctx, g, w, h, ink, accent) {
    // The graduated border of an old survey sheet: blocks alternating dark
    // and light, each side divided into a whole number of them so the run
    // finishes cleanly at the corner square.
    const b = g.band;
    for (const s of frameSides(g.outer, g.inner, w, h)) {
      const n = Math.max(3, Math.round(s.len / (b * 2.6)));
      const step = s.len / n;
      for (let k = 0; k < n; k++) {
        const along = k * step;
        const x0 = s.x + s.dx * along, y0 = s.y + s.dy * along;
        const x1 = x0 + s.dx * step + s.across[0] * b, y1 = y0 + s.dy * step + s.across[1] * b;
        ctx.fillStyle = k % 2 ? ink : accent;
        ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
      }
    }
    ctx.fillStyle = ink;
    for (const c of frameCorners(g.outer, g.inner, w, h)) ctx.fillRect(c.x, c.y, c.b, c.b);
    // A thin rule through the middle of the blocks, as the originals had, so
    // the band reads as two scales side by side.
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1, b * 0.07);
    ctx.beginPath(); frameRect(ctx, g.outer + b / 2, w, h); ctx.stroke();
    ctx.lineWidth = Math.max(1.5, b * 0.12);
    ctx.beginPath(); frameRect(ctx, g.outer, w, h); ctx.stroke();
    ctx.beginPath(); frameRect(ctx, g.inner, w, h); ctx.stroke();
  },

  ornate(ctx, g, w, h, ink, accent) {
    const b = g.band;
    ctx.fillStyle = accent;
    ctx.beginPath(); frameRect(ctx, g.outer, w, h); frameRect(ctx, g.inner, w, h); ctx.fill('evenodd');
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(2, b * 0.16);
    ctx.beginPath(); frameRect(ctx, g.outer, w, h); ctx.stroke();
    ctx.lineWidth = Math.max(1, b * 0.07);
    ctx.beginPath(); frameRect(ctx, g.outer + b * 0.28, w, h); ctx.stroke();
    ctx.beginPath(); frameRect(ctx, g.inner - b * 0.28, w, h); ctx.stroke();
    ctx.lineWidth = Math.max(1.5, b * 0.12);
    ctx.beginPath(); frameRect(ctx, g.inner, w, h); ctx.stroke();
    // Beads down the middle of the band, a whole number to each side.
    ctx.fillStyle = ink;
    for (const s of frameSides(g.outer, g.inner, w, h)) {
      const n = Math.max(4, Math.round(s.len / (b * 1.2)));
      for (let k = 1; k < n; k++) {
        const along = (k / n) * s.len;
        const cx = s.x + s.dx * along + s.across[0] * b / 2, cy = s.y + s.dy * along + s.across[1] * b / 2;
        ctx.beginPath(); ctx.arc(cx, cy, Math.max(0.8, b * 0.07), 0, Math.PI * 2); ctx.fill();
      }
      // A lozenge at the middle of each side.
      const mx = s.x + s.dx * s.len / 2 + s.across[0] * b / 2, my = s.y + s.dy * s.len / 2 + s.across[1] * b / 2;
      const r = b * 0.9;
      lozenge(ctx, mx, my, s.dx ? r * 1.5 : r * 0.62, s.dx ? r * 0.62 : r * 1.5, ink, accent, b);
    }
    // A boss in each corner: a square turned to a diamond, a ring, a dot.
    for (const c of frameCorners(g.outer, g.inner, w, h)) {
      const cx = c.x + c.b / 2, cy = c.y + c.b / 2, r = c.b * 0.95;
      ctx.fillStyle = accent; ctx.strokeStyle = ink; ctx.lineWidth = Math.max(1, b * 0.1);
      ctx.fillRect(c.x, c.y, c.b, c.b);
      lozenge(ctx, cx, cy, r, r, ink, accent, b);
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.42, 0, Math.PI * 2);
      ctx.fillStyle = accent; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.16, 0, Math.PI * 2);
      ctx.fillStyle = ink; ctx.fill();
    }
  },

  rope(ctx, g, w, h, ink, accent) {
    const b = g.band;
    ctx.save();
    ctx.beginPath(); frameRect(ctx, g.outer, w, h); frameRect(ctx, g.inner, w, h);
    ctx.clip('evenodd');
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, w, h);
    // The lay of the rope: strands at a slant, one twist per band-width and a
    // little, each side fitted to a whole number of twists.
    for (const s of frameSides(g.outer, g.inner, w, h)) {
      const n = Math.max(4, Math.round(s.len / (b * 0.75)));
      const step = s.len / n;
      ctx.lineCap = 'round';
      for (let k = -2; k <= n + 2; k++) {
        const a0 = k * step, a1 = a0 + step * 1.6;
        const x0 = s.x + s.dx * a0, y0 = s.y + s.dy * a0;
        const x1 = s.x + s.dx * a1 + s.across[0] * b, y1 = s.y + s.dy * a1 + s.across[1] * b;
        ctx.strokeStyle = ink;
        ctx.lineWidth = Math.max(1, b * 0.12);
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,.35)';
        ctx.lineWidth = Math.max(1, b * 0.08);
        ctx.beginPath();
        ctx.moveTo(x0 + s.dx * step * 0.35, y0 + s.dy * step * 0.35);
        ctx.lineTo(x1 + s.dx * step * 0.35, y1 + s.dy * step * 0.35);
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1.5, b * 0.1);
    ctx.beginPath(); frameRect(ctx, g.outer, w, h); ctx.stroke();
    ctx.beginPath(); frameRect(ctx, g.inner, w, h); ctx.stroke();
    // A whipped knot over each corner, where the rope is turned.
    for (const c of frameCorners(g.outer, g.inner, w, h)) {
      ctx.beginPath(); ctx.arc(c.x + c.b / 2, c.y + c.b / 2, c.b * 0.62, 0, Math.PI * 2);
      ctx.fillStyle = accent; ctx.fill();
      ctx.lineWidth = Math.max(1, b * 0.1); ctx.stroke();
      ctx.beginPath(); ctx.arc(c.x + c.b / 2, c.y + c.b / 2, c.b * 0.34, 0, Math.PI * 2); ctx.stroke();
    }
  },

  stone(ctx, g, w, h, ink, accent) {
    // Dressed blocks of uneven length, for a dungeon level framed as if it
    // were cut into the rock. The seed is fixed: the frame of a reloaded map
    // has to be the frame that was saved.
    const b = g.band;
    const r = rng(0x5713);
    ctx.lineWidth = Math.max(1, b * 0.08);
    for (const s of frameSides(g.outer, g.inner, w, h)) {
      const cuts = [0];
      let at = 0;
      while (at < s.len - b * 1.6) { at += b * (1.1 + r() * 1.4); cuts.push(Math.min(at, s.len)); }
      cuts[cuts.length - 1] = s.len;
      for (let k = 0; k + 1 < cuts.length; k++) {
        const x0 = s.x + s.dx * cuts[k], y0 = s.y + s.dy * cuts[k];
        const x1 = s.x + s.dx * cuts[k + 1] + s.across[0] * b, y1 = s.y + s.dy * cuts[k + 1] + s.across[1] * b;
        const rx = Math.min(x0, x1), ry = Math.min(y0, y1), rw = Math.abs(x1 - x0), rh = Math.abs(y1 - y0);
        ctx.fillStyle = accent;
        ctx.fillRect(rx, ry, rw, rh);
        const shade = r() * 0.28;
        ctx.fillStyle = `rgba(30,24,18,${shade.toFixed(3)})`;
        ctx.fillRect(rx, ry, rw, rh);
        // Lit from the north-west, like every symbol in the pack.
        ctx.fillStyle = 'rgba(255,255,255,.22)';
        ctx.fillRect(rx, ry, rw, Math.max(1, b * 0.1));
        ctx.fillRect(rx, ry, Math.max(1, b * 0.1), rh);
        ctx.strokeStyle = ink;
        ctx.strokeRect(rx, ry, rw, rh);
      }
    }
    for (const c of frameCorners(g.outer, g.inner, w, h)) {
      ctx.fillStyle = accent; ctx.fillRect(c.x, c.y, c.b, c.b);
      ctx.fillStyle = 'rgba(30,24,18,.35)'; ctx.fillRect(c.x, c.y, c.b, c.b);
      ctx.strokeStyle = ink; ctx.strokeRect(c.x, c.y, c.b, c.b);
    }
    ctx.lineWidth = Math.max(1.5, b * 0.12);
    ctx.beginPath(); frameRect(ctx, g.outer, w, h); ctx.stroke();
    ctx.beginPath(); frameRect(ctx, g.inner, w, h); ctx.stroke();
  },
};

function lozenge(ctx, cx, cy, rx, ry, ink, accent, b) {
  ctx.beginPath();
  ctx.moveTo(cx - rx, cy); ctx.lineTo(cx, cy - ry); ctx.lineTo(cx + rx, cy); ctx.lineTo(cx, cy + ry);
  ctx.closePath();
  ctx.fillStyle = accent; ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = Math.max(1, b * 0.1); ctx.stroke();
}

function renderFrame(layer, ctx, { players = false } = {}) {
  // Noted before anything can return early, or a frame with no room for its
  // legend would look out of date, and be drawn again, at every composite.
  if (!players) legendDrawn.set(layer.id, legendKey(layer, view.doc));
  const w = view.doc.width, h = view.doc.height;
  const g = frameBand(layer, w, h);
  const ink = frameValue(layer, 'color'), accent = frameValue(layer, 'accent');
  if (g.inner * 2 >= Math.min(w, h)) return;
  ctx.save();
  // The mat: the margin outside the band, filled so the land stops at the
  // frame instead of running on underneath it to the edge of the sheet.
  if (frameValue(layer, 'mat') && g.outer > 0 && frameValue(layer, 'style') !== 'none') {
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.rect(0, 0, w, h); frameRect(ctx, g.outer, w, h);
    ctx.fill('evenodd');
  }
  ctx.lineJoin = 'miter';
  FRAME_DRAW[frameValue(layer, 'style')](ctx, g, w, h, ink, accent);
  ctx.restore();
  // Before the plate, so a title across the top lies over the letters under
  // it rather than the other way round.
  const refs = frameRefs(layer, view.doc);
  if (refs) {
    ctx.save();
    drawRefs(ctx, refs, ink, accent);
    ctx.restore();
  }
  const plate = cartoucheBox(layer, view.doc);
  if (plate) {
    ctx.save();
    drawCartouche(ctx, plate, frameValue(layer, 'style'), ink, accent);
    ctx.restore();
  }
  const bar = scaleBarBox(layer, view.doc);
  if (bar) {
    ctx.save();
    drawMapScale(ctx, bar, frameValue(layer, 'style'), ink, accent);
    ctx.restore();
  }
  const legend = legendBox(layer, view.doc, { players });
  if (legend) {
    ctx.save();
    drawLegend(ctx, legend, frameValue(layer, 'style'), ink, accent);
    ctx.restore();
  }
}

/* ---------------------------------------------------------- grid references */

/* Letters along the top and bottom, numbers down the sides, set just inside
 * the band with a tick at every division. In 'grid' mode they are read from
 * the grid layer when the frame is drawn, never copied into the frame, so the
 * two cannot disagree; invalidate() redraws a frame that follows the grid
 * whenever the grid is rebuilt. A reference is the grid's own cell index --
 * column 0 is the one that starts at the left edge of the map, under the frame
 * or not -- so widening the frame never renames a square someone has already
 * written in their notes. */

/** Column letters as a spreadsheet writes them: A..Z, then AA, AB... */
export function refLetters(n) {
  let s = '';
  n = Math.floor(n);
  do { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1; } while (n >= 0);
  return s;
}

/** Whether this frame's picture depends on the grid layer: lettered from it,
 *  or carrying a scale bar, whose length is counted in its cells. */
export function frameFollowsGrid(layer) {
  return layer.kind === 'frame' && (frameValue(layer, 'refs') === 'grid' || frameFollowsScale(layer));
}

/** Whether this frame's picture depends on the map's scale. */
export function frameFollowsScale(layer) {
  return layer.kind === 'frame' && frameValue(layer, 'scaleBar') !== 'none';
}

/* Cells of `len` along an axis from `start`, numbered from the first one that
 * reaches into the map, kept where enough of them shows inside the band to
 * hold a label. */
function refRun(start, len, lo, hi, limit) {
  const out = [];
  let first = start - Math.ceil(start / len) * len;
  if (first + len <= 0) first += len;
  for (let k = 0, a = first; a < limit && k < 4096; k++, a += len) {
    const x0 = Math.max(a, lo), x1 = Math.min(a + len, hi);
    if (x1 - x0 >= len * 0.5) out.push({ i: k, a: x0, b: x1 });
  }
  return out;
}

/** The references as they will be drawn, or null for none. `cols` and `rows`
 *  each hold `{ i, a, b, label }` -- the index, the run it covers along its
 *  side clipped to inside the band, and the text. `mode` is what was used:
 *  'grid' falls back to 'sheet' on a map with no grid to follow. Exported for
 *  the tests and the panel. */
export function frameRefs(layer, doc) {
  const want = frameValue(layer, 'refs');
  if (want === 'none' || !doc) return null;
  const w = doc.width, h = doc.height;
  const g = frameBand(layer, w, h);
  if (g.inner * 2 >= Math.min(w, h)) return null;
  const lo = g.inner, hiX = w - g.inner, hiY = h - g.inner;
  const grid = want === 'grid' ? gridLayer(doc) : null;
  let cols, rows, cell, mode = 'sheet';
  if (grid && grid.type === 'square') {
    const size = Math.max(4, grid.size || 64);
    cell = size;
    cols = refRun(grid.offsetX || 0, size, lo, hiX, w);
    rows = refRun(grid.offsetY || 0, size, lo, hiY, h);
    mode = 'grid';
  } else if (grid && grid.type === 'hex') {
    // Offset coordinates, the ones the hex-coordinates extension prints: a
    // column is read where row 0 crosses it and a row where column 0 does,
    // which on a staggered axis is the unshifted line.
    const sp = hex.spacing(grid);
    cell = Math.min(sp.col, sp.row);
    const centre = (col, row) => { const { q, r } = hex.fromOffset(grid, col, row); return hex.toPixel(grid, q, r); };
    const run = (n, at, len, hi) => {
      const out = [];
      for (let k = 0; k < n; k++) {
        const c = at(k);
        const x0 = Math.max(c - len / 2, lo), x1 = Math.min(c + len / 2, hi);
        if (x1 - x0 >= len * 0.5) out.push({ i: k, a: x0, b: x1 });
      }
      return out;
    };
    cols = run(Math.min(4096, Math.ceil(w / sp.col) + 2), (k) => centre(k, 0).x, sp.col, hiX);
    rows = run(Math.min(4096, Math.ceil(h / sp.row) + 2), (k) => centre(0, k).y, sp.row, hiY);
    mode = 'grid';
  } else {
    const n = frameValue(layer, 'refCols');
    const cw = (hiX - lo) / n;
    const m = Math.max(1, Math.round((hiY - lo) / cw));
    const rh = (hiY - lo) / m;
    cell = Math.min(cw, rh);
    cols = Array.from({ length: n }, (_, k) => ({ i: k, a: lo + k * cw, b: lo + (k + 1) * cw }));
    rows = Array.from({ length: m }, (_, k) => ({ i: k, a: lo + k * rh, b: lo + (k + 1) * rh }));
  }
  for (const c of cols) c.label = refLetters(c.i);
  for (const r of rows) r.label = String(r.i + 1);
  // Lettering sized from the band, smaller only where the squares are; and on
  // a grid too fine to letter every square, every second or fifth one. Sized
  // from a whole square, not the sliver the band leaves of the first one.
  const size = Math.max(6, Math.min(g.unit * 0.72, cell * 0.5));
  const stride = [1, 2, 5, 10, 20].find((s) => cell * s >= size * 1.9) || 50;
  // Wide enough for the widest number down the side, and never less than a
  // little more than the lettering is tall.
  const digits = String(rows.length ? rows[rows.length - 1].i + 1 : 1).length;
  const strip = size * Math.max(1.7, 0.62 * digits + 0.7);
  // A map too small to hold the strips inside the frame gets none, rather
  // than strips that cross over each other.
  if ((g.inner + strip) * 2 >= Math.min(w, h)) return null;
  return { mode, cols, rows, size, stride, strip, inner: g.inner, unit: g.unit, w, h };
}

/* The references sit on a strip of the frame's ground just inside the band,
 * ruled off from the map, so a letter reads the same over sea, forest or a
 * battle map's floor. Ticks cross the strip at every division. The strips
 * meet in a plain square at each corner, and a label that would run into one
 * is left off rather than set on top of its neighbour from the other side. */
function drawRefs(ctx, r, ink, accent) {
  const { inner, w, h, size, strip } = r;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.rect(inner, inner, w - 2 * inner, h - 2 * inner);
  ctx.rect(inner + strip, inner + strip, w - 2 * (inner + strip), h - 2 * (inner + strip));
  ctx.fill('evenodd');
  ctx.strokeStyle = ink;
  ctx.lineCap = 'butt';
  ctx.lineWidth = Math.max(1, r.unit * 0.06);
  ctx.beginPath();
  ctx.rect(inner + strip, inner + strip, w - 2 * (inner + strip), h - 2 * (inner + strip));
  const edges = (list) => [...new Set(list.flatMap((c) => [c.a, c.b]))];
  for (const x of edges(r.cols)) {
    if (x <= inner + strip || x >= w - inner - strip) continue;
    ctx.moveTo(x, inner); ctx.lineTo(x, inner + strip);
    ctx.moveTo(x, h - inner); ctx.lineTo(x, h - inner - strip);
  }
  for (const y of edges(r.rows)) {
    if (y <= inner + strip || y >= h - inner - strip) continue;
    ctx.moveTo(inner, y); ctx.lineTo(inner + strip, y);
    ctx.moveTo(w - inner, y); ctx.lineTo(w - inner - strip, y);
  }
  ctx.stroke();
  ctx.font = refFont(size);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = ink;
  const mid = inner + strip / 2;
  const lo = inner + strip, hiX = w - inner - strip, hiY = h - inner - strip;
  for (const c of r.cols) {
    if (c.i % r.stride) continue;
    const x = (c.a + c.b) / 2, half = ctx.measureText(c.label).width / 2;
    if (x - half < lo || x + half > hiX) continue;
    ctx.fillText(c.label, x, mid); ctx.fillText(c.label, x, h - mid);
  }
  for (const c of r.rows) {
    if (c.i % r.stride) continue;
    const y = (c.a + c.b) / 2;
    if (y - size / 2 < lo || y + size / 2 > hiY) continue;
    ctx.fillText(c.label, mid, y); ctx.fillText(c.label, w - mid, y);
  }
}

function refFont(size) {
  return '600 ' + size.toFixed(2) + 'px Georgia, "Times New Roman", serif';
}

/* ---------------------------------------------------------------- cartouche */

/* The title plate. It belongs to the frame rather than being a label because
 * it is laid out from the frame -- across its band, or tucked inside it -- and
 * drawn in the frame's style and colours, so changing the frame changes both.
 *
 * With no title of its own it shows the map's name. That is read at draw time
 * and never copied into the layer, so the two cannot disagree; the one thing
 * that has to happen is that renaming the map redraws the frame, which the
 * name field does through frameFollowsName(). */

/** What the plate says: its own title, or the map's name. */
export function cartoucheText(layer, doc) {
  const own = frameValue(layer, 'title');
  if (own) return own;
  return Array.from(String((doc && doc.name) || '').trim()).slice(0, CARTOUCHE_MAX_CHARS).join('');
}

/** Whether this frame's picture depends on the map's name. */
export function frameFollowsName(layer) {
  return layer.kind === 'frame' && frameValue(layer, 'cartouche') !== 'none' && !frameValue(layer, 'title');
}

let measureCtx = null;

/** Where the plate goes and how its text is set, or null for no plate.
 *  Exported for the tests, which look for it by its pixels. */
export function cartoucheBox(layer, doc) {
  const place = frameValue(layer, 'cartouche');
  if (place === 'none') return null;
  const title = cartoucheText(layer, doc);
  const sub = frameValue(layer, 'subtitle');
  if (!title && !sub) return null;
  const w = doc.width, h = doc.height;
  const g = frameBand(layer, w, h);
  if (g.inner * 2 >= Math.min(w, h)) return null;
  const across = place === 'top' || place === 'bottom';
  // The widest the plate may be: most of the map across the top or bottom,
  // under half of it in a corner, so two corners never meet.
  const room = (w - 2 * g.inner) * (across ? 0.8 : 0.44);
  if (!measureCtx) measureCtx = makeCanvas(4, 4).getContext('2d');
  const m = measureCtx;
  const style = LABEL_STYLES.title;
  let size = g.unit * 2.2 * frameValue(layer, 'titleSize');
  const measure = (px) => {
    m.font = style.font.replace('%s', px.toFixed(2));
    const tw = title ? spacedWidth(m, title, px * style.spacing) : 0;
    m.font = 'italic 400 ' + (px * 0.46).toFixed(2) + 'px Georgia, "Times New Roman", serif';
    const sw = sub ? spacedWidth(m, sub, px * 0.46 * 0.08) : 0;
    return Math.max(tw, sw);
  };
  let text = measure(size);
  const padX = () => size * 1.1;
  // Shrink a title that will not fit rather than let the plate run off the
  // map; never below a size that still reads at print scale.
  if (text + padX() * 2 > room) {
    size = Math.max(g.unit * 0.6, size * (room / (text + padX() * 2)));
    text = measure(size);
  }
  const bw = Math.min(room, text + padX() * 2);
  const bh = size * (title && sub ? 2.2 : 1.7);
  // The ornate plate's ribbon ends show past its sides; a corner plate is
  // moved in by that much so they do not lie over the band.
  const tail = frameValue(layer, 'style') === 'ornate' ? bh * 0.52 : 0;
  const inset = g.inner + g.unit * 1.2 + tail;
  let x, y;
  if (across) {
    x = (w - bw) / 2;
    // Centred on the band's middle line and pushed a quarter of its own
    // height inwards, so it overlaps the band without leaving the sheet.
    const mid = g.outer + g.band / 2;
    y = place === 'top' ? Math.max(0, mid - bh * 0.25) : Math.min(h - bh, h - mid - bh * 0.75);
  } else {
    x = place.endsWith('left') ? inset : w - inset - bw;
    y = place.startsWith('top') ? inset : h - inset - bh;
  }
  return { x, y, w: bw, h: bh, size, title, sub, place };
}

function spacedWidth(ctx, text, px) {
  const chars = Array.from(text);
  return chars.reduce((a, ch) => a + ctx.measureText(ch).width, 0) + px * Math.max(0, chars.length - 1);
}

/* One plate, five dresses: each frame style gives the plate the same edge the
 * band has, so a map never has a stone frame round a rope-edged title. */
function drawCartouche(ctx, p, style, ink, accent) {
  const { x, y, w, h, size } = p;
  const lw = Math.max(1.5, size * 0.07);
  ctx.lineJoin = 'miter';
  ctx.strokeStyle = ink;
  ctx.fillStyle = accent;
  if (style === 'ornate') {
    // A scroll: the plate, with a swallow-tailed end showing behind it on
    // each side and the roll of the ribbon where it turns under.
    const r = h * 0.32;
    for (const side of [-1, 1]) {
      const cx = side < 0 ? x : x + w;
      ctx.beginPath();
      ctx.moveTo(cx, y + h * 0.18);
      ctx.lineTo(cx + side * r * 1.6, y + h * 0.18 + r * 0.4);
      ctx.lineTo(cx + side * r * 0.9, y + h * 0.5 + r * 0.2);
      ctx.lineTo(cx + side * r * 1.6, y + h * 0.82 + r * 0.4);
      ctx.lineTo(cx, y + h * 0.82 + r * 0.4);
      ctx.closePath();
      ctx.fill(); ctx.lineWidth = lw; ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, y + h * 0.82 + r * 0.05, r * 0.36, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.fill(); ctx.lineWidth = lw * 1.3; ctx.stroke();
    ctx.lineWidth = lw * 0.6;
    ctx.beginPath(); ctx.rect(x + size * 0.22, y + size * 0.22, w - size * 0.44, h - size * 0.44); ctx.stroke();
    for (const side of [-1, 1]) {
      const cx = side < 0 ? x + size * 0.22 : x + w - size * 0.22;
      lozenge(ctx, cx, y + h / 2, size * 0.2, size * 0.32, ink, accent, size * 0.5);
    }
  } else if (style === 'rope') {
    const r = Math.min(h / 2, size * 0.6);
    roundRect(ctx, x, y, w, h, r); ctx.fill();
    ctx.lineWidth = lw * 2.2; ctx.stroke();
    ctx.strokeStyle = accent; ctx.lineWidth = lw * 0.8; ctx.setLineDash([lw * 1.6, lw * 2.2]);
    roundRect(ctx, x, y, w, h, r); ctx.stroke();
    ctx.setLineDash([]); ctx.strokeStyle = ink;
    ctx.lineWidth = lw * 0.6;
    roundRect(ctx, x + size * 0.25, y + size * 0.25, w - size * 0.5, h - size * 0.5, r * 0.6); ctx.stroke();
  } else if (style === 'stone') {
    // A tablet with a bevelled edge, lit from the north-west like the band.
    const b = Math.min(h * 0.18, size * 0.3);
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,255,255,.28)';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - b, y + b);
    ctx.lineTo(x + b, y + b); ctx.lineTo(x + b, y + h - b); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(30,24,18,.3)';
    ctx.beginPath(); ctx.moveTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x + b, y + h - b);
    ctx.lineTo(x + w - b, y + h - b); ctx.lineTo(x + w - b, y + b); ctx.closePath(); ctx.fill();
    ctx.lineWidth = lw; ctx.strokeRect(x, y, w, h); ctx.strokeRect(x + b, y + b, w - 2 * b, h - 2 * b);
  } else {
    ctx.fillRect(x, y, w, h);
    ctx.lineWidth = lw * 1.4; ctx.strokeRect(x, y, w, h);
    ctx.lineWidth = lw * 0.6;
    const i = size * 0.2;
    // One plain line where there is no border for a second to echo.
    if (style !== 'none') ctx.strokeRect(x + i, y + i, w - 2 * i, h - 2 * i);
    if (style === 'atlas') {
      // The corner blocks of the band, repeated small on the plate.
      ctx.fillStyle = ink;
      const c = size * 0.36;
      for (const [cx, cy] of [[x, y], [x + w - c, y], [x, y + h - c], [x + w - c, y + h - c]]) ctx.fillRect(cx, cy, c, c);
    }
  }
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const st = LABEL_STYLES.title;
  const cx = x + w / 2;
  if (p.title) {
    ctx.save();
    ctx.translate(cx, y + (p.sub ? h * 0.4 : h / 2));
    ctx.font = st.font.replace('%s', size.toFixed(2));
    drawSpaced(ctx, spaceOut(p.title, size * st.spacing), false);
    ctx.restore();
  }
  if (p.sub) {
    const ss = size * 0.46;
    ctx.save();
    ctx.translate(cx, p.title ? y + h * 0.76 : y + h / 2);
    ctx.font = 'italic 400 ' + ss.toFixed(2) + 'px Georgia, "Times New Roman", serif';
    drawSpaced(ctx, spaceOut(p.sub, ss * 0.08), false);
    ctx.restore();
  }
}

/* --------------------------------------------------------------- scale bar */

/* A scale bar that is part of the map, so it is in the export and the print.
 * (drawScaleBar, further down, is the one over the canvas that follows the
 * zoom; it belongs to the window and is never in a picture.)
 *
 * Nothing about distance is kept in the frame. The bar is worked out from the
 * map's scale and its grid when the frame draws, so it cannot disagree with
 * the measure tool; what that asks is that changing either redraws the frame,
 * which invalidate() does for the grid and the Map panel does for the scale. */

const SCALE_UNITS = {
  ft: ['foot', 'feet'], m: ['metre', 'metres'], mi: ['mile', 'miles'],
  km: ['kilometre', 'kilometres'], hex: ['hex', 'hexes'],
};

function unitWord(unit, n) {
  const w = Object.hasOwn(SCALE_UNITS, unit) ? SCALE_UNITS[unit] : [unit || 'unit', unit || 'units'];
  return w[n === 1 ? 0 : 1];
}

/* Written out here rather than by toLocaleString, which would draw the same
 * map differently on a machine set to another language. */
function plainNumber(n) {
  const [whole, part] = String(parseFloat(n.toPrecision(6))).split('.');
  return whole.replace(/\B(?=(\d{3})+$)/g, ',') + (part ? '.' + part : '');
}

/* How many pieces a bar of `n` is ruled into. Whole cells where there are a
 * handful of them, because a ruled piece that is a square on the table is
 * worth more than a round number; otherwise whatever keeps every mark round. */
function scaleDivisions(n, perCell) {
  const cells = n / perCell;
  if (cells <= 5.001 && cells >= 1.999 && Math.abs(cells - Math.round(cells)) < 1e-6) return Math.round(cells);
  if (perCell === n) return 1;
  const lead = n / Math.pow(10, Math.floor(Math.log10(n) + 1e-9));
  return Math.abs(lead - 2) < 1e-6 ? 4 : 5;
}

const scaleFont = (px) => '600 ' + px.toFixed(2) + 'px Georgia, "Times New Roman", serif';
const scaleNote = (px) => 'italic 400 ' + px.toFixed(2) + 'px Georgia, "Times New Roman", serif';

/** The scale bar as it will be drawn, or null for none: the plate's box, the
 *  bar's length in pixels (`px`) and in map units (`units`), its divisions,
 *  and the line of days' travel under it when one is asked for and fits.
 *  Exported for the tests and the panel. */
export function scaleBarBox(layer, doc) {
  const place = frameValue(layer, 'scaleBar');
  const scale = doc && doc.scale;
  if (place === 'none' || !scale || !(scale.perCell > 0) || !Number.isFinite(scale.perCell)) return null;
  const w = doc.width, h = doc.height;
  const g = frameBand(layer, w, h);
  if (g.inner * 2 >= Math.min(w, h)) return null;
  const refs = frameRefs(layer, doc);
  const inset = g.inner + (refs ? refs.strip : 0) + g.unit * 1.2;
  const inside = w - 2 * inset;
  const middle = place === 'top' || place === 'bottom';
  // Under half the map in a corner, so a bar and a title in two corners
  // never meet.
  const room = inside * (middle ? 0.7 : 0.44);
  const perUnit = gridStepPx(doc) / scale.perCell;
  const day = frameValue(layer, 'dayTravel');
  if (!measureCtx) measureCtx = makeCanvas(4, 4).getContext('2d');
  const m = measureCtx;
  const textWidth = (font, text) => { m.font = font; return m.measureText(text).width; };

  const lay = (size) => {
    const pad = size * 1.5;
    const longest = Math.min(room - 2 * pad, inside * 0.26 * frameValue(layer, 'scaleSize'));
    if (longest < size * 2) return null;
    // The longest round distance that fits: 1, 2, 2.5 or 5 times a power of
    // ten, and never part of a hex.
    const most = longest / perUnit * (1 + 1e-9);
    const mag = Math.pow(10, Math.floor(Math.log10(most)));
    const units = [...NICE].reverse().map((n) => parseFloat((n * mag).toPrecision(6)))
      .find((n) => n <= most && (scale.unit !== 'hex' || Number.isInteger(n)));
    if (!units) return null;
    const px = units * perUnit;
    const divs = scaleDivisions(units, scale.perCell);
    const ticks = Array.from({ length: divs + 1 }, (_, k) => plainNumber(units * k / divs));
    const font = scaleFont(size);
    const widest = Math.max(...ticks.map((s) => textWidth(font, s)));
    // Every mark is numbered where the numbers have air between them; on a
    // short bar only its two ends are.
    const every = widest + size * 0.5 <= px / divs;
    let days = null;
    if (day > 0) {
      const one = day * perUnit;
      const n = [10, 7, 5, 4, 3, 2, 1, 0.5, 0.25].find((k) => k * one <= longest * (1 + 1e-9));
      if (n) {
        const what = n === 0.5 ? 'Half a day\'s travel' : n === 0.25 ? 'A quarter of a day\'s travel'
          : n === 1 ? 'A day\'s travel' : n + ' days\' travel';
        days = { n, px: n * one, text: what + ', ' + plainNumber(day) + ' ' + unitWord(scale.unit, day)
          + (n === 1 ? '' : ' a day') };
      }
    }
    const word = unitWord(scale.unit, units);
    const unitText = word.charAt(0).toUpperCase() + word.slice(1);
    const bw = Math.max(px + Math.max(0, textWidth(font, ticks[divs]) - size), days ? days.px : 0,
      textWidth(scaleNote(size * 0.82), unitText),
      days ? textWidth(scaleNote(size * 0.82), days.text) : 0) + 2 * pad;
    return { size, w: bw, h: size * (days ? 5.7 : 3.9), units, px, divs, ticks, every, days, unitText };
  };

  // Lettering that makes the plate too wide for its place is set smaller,
  // rather than letting a long line of days run over the middle of the map.
  let size = g.unit * 0.8 * frameValue(layer, 'scaleSize');
  let box = lay(size);
  for (let k = 0; k < 4 && box && box.w > room; k++) {
    size *= room / box.w * 0.98;
    box = lay(size);
  }
  if (!box || box.w > room || size < 4) return null;
  const top = place.startsWith('top');
  let x = middle ? (w - box.w) / 2 : place.endsWith('left') ? inset : w - inset - box.w;
  let y = top ? inset : h - inset - box.h;
  // A title in the same place keeps it, and the bar stands clear of it on the
  // map's side.
  const plate = cartoucheBox(layer, doc);
  if (plate) {
    const gap = g.unit * 0.6;
    const tail = frameValue(layer, 'style') === 'ornate' ? plate.h * 0.52 : 0;
    if (x < plate.x + plate.w + tail + gap && x + box.w > plate.x - tail - gap
        && y < plate.y + plate.h + gap && y + box.h > plate.y - gap) {
      y = top ? plate.y + plate.h + gap : plate.y - gap - box.h;
    }
  }
  // No room between the top and the bottom for it: better no bar than one
  // over the border.
  if (y < g.inner || y + box.h > h - g.inner) return null;
  return Object.assign(box, { x, y, place });
}

function drawMapScale(ctx, s, style, ink, accent) {
  // The title's plate with nothing written on it, so the two are a pair. The
  // ornate one's ribbon ends are a title's; a scale in that style is ruled.
  drawCartouche(ctx, { x: s.x, y: s.y, w: s.w, h: s.h, size: s.size * 1.4 },
    style === 'ornate' ? 'rule' : style, ink, accent);
  const { size, px, divs } = s;
  // The bar and the days under it start at one mark, so they can be read
  // against each other, and the longer of the two is what is centred.
  const cx = s.x + s.w / 2, x0 = cx - Math.max(px, s.days ? s.days.px : 0) / 2;
  const line = Math.max(1, size * 0.07);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineCap = 'butt';
  ctx.fillStyle = ink;
  ctx.strokeStyle = ink;
  ctx.font = scaleFont(size);
  for (let k = 0; k <= divs; k++) {
    if (s.every || k === 0 || k === divs) ctx.fillText(s.ticks[k], x0 + px * k / divs, s.y + size * 1.5);
  }
  // Two rows counter-changed, as engraved scales were: it stays a ruler when
  // the print is small enough for one row to run together.
  const y = s.y + size * 1.75, row = size * 0.24, step = px / divs;
  ctx.fillStyle = accent;
  ctx.fillRect(x0, y, px, row * 2);
  ctx.fillStyle = ink;
  for (let k = 0; k < divs; k++) ctx.fillRect(x0 + k * step, y + (k % 2 ? row : 0), step, row);
  ctx.lineWidth = line;
  ctx.strokeRect(x0, y, px, row * 2);
  ctx.beginPath();
  for (let k = 0; k <= divs; k++) {
    ctx.moveTo(x0 + k * step, y - size * 0.1); ctx.lineTo(x0 + k * step, y + row * 2);
  }
  ctx.stroke();
  ctx.font = scaleNote(size * 0.82);
  ctx.fillText(s.unitText, x0 + px / 2, s.y + size * 3.02);
  if (!s.days) return;
  // Days are a bare rule with a tick at each.
  const dy = s.y + size * 3.85, d = s.days, marks = Math.max(1, Math.floor(d.n));
  ctx.beginPath();
  ctx.moveTo(x0, dy); ctx.lineTo(x0 + d.px, dy);
  for (let k = 0; k <= marks; k++) {
    const tx = x0 + d.px * k / marks, tall = k === 0 || k === marks ? 0.3 : 0.18;
    ctx.moveTo(tx, dy - size * tall); ctx.lineTo(tx, dy + size * tall);
  }
  ctx.lineWidth = line * 1.3;
  ctx.stroke();
  ctx.fillText(d.text, cx, s.y + size * 4.95);
}

/* ----------------------------------------------------------------- legend */

/* What the marks on this map mean, made from the marks that are on it.
 *
 * Nobody keeps a hand-built legend up to date: a symbol is added, the box is
 * not, and the two part company. So nothing about the contents is stored. The
 * list is read from the layers when the frame draws, and all the frame keeps
 * is what a person has said about it -- which lines to leave out, and what to
 * call the rest.
 *
 * What that asks is that the frame is redrawn when the list changes, and there
 * are dozens of routes that can change it: a stamp placed, a layer hidden, an
 * undo, an extension. They have one thing in common, which is that the map is
 * composited afterwards, so that is where it is checked (followLegend). */

// The list as each frame last drew it, by layer id.
const legendDrawn = new Map();

// A compass rose is decoration and explains itself; it can be ticked back on.
const LEGEND_SHY = new Set(['decor']);

/** The symbol a variant is a drawing of: starter/pine for starter/pine-3. An
 *  imported file that merely ends in a number, with nothing it could be a
 *  variant of, is a symbol of its own. */
function symbolOf(id) {
  const base = id.replace(/-\d+$/, '');
  return library.byId.has(base) ? base : id;
}

/** Everything on the map a legend could list, in the order it lists them:
 *  hexes of terrain as the texture picker has them, symbols as the Stamp
 *  picker does, then lines, then doors, then territories. Each is `{ key, label, text, shown }` and what its sample is
 *  drawn from; `label` is the program's word for it and `text` the one to
 *  write. Exported for the panel, which needs the ones left out as well. */
export function legendItems(layer, doc, { players = false } = {}) {
  if (frameValue(layer, 'legend') === 'none' || !doc) return [];
  const drawn = doc.layers.filter((l) => l.ops && layerVisible(doc, l)
    && layerAlpha(doc, l) > 0 && !(players && layerGM(doc, l)));
  const on = drawn.filter((l) => l.ops.length);
  const found = new Map();

  // Of the ground, only what was painted by the hex: ground.js says why. The
  // layers with no ops are asked about too, a sea or a floor being one.
  if (frameValue(layer, 'legendGround')) {
    const ground = groundShowing(doc, drawn);
    if (ground.size) {
      for (const [id, asset] of library.byId) {
        const it = ground.get(id);
        if (it && imageNow(id)) found.set('ground:' + id, { sample: 'ground', tex: id, grid: it.grid, scale: it.scale, label: asset.label || id });
      }
    }
  }

  if (frameValue(layer, 'legendSymbols')) {
    const seen = new Map();
    for (const l of on) {
      if (l.kind !== 'objects') continue;
      for (const id of new Set(l.ops.map((op) => op.asset))) {
        // Only what is drawn: renderObjects skips an image it does not have.
        if (!id || !imageNow(id)) continue;
        const base = symbolOf(id);
        const was = seen.get(base);
        // Of the variants in use, always the same one, whatever order they
        // were put down in; and one in use, because only those are decoded
        // when the map is next opened.
        if (!was || id.length < was.asset.length || (id.length === was.asset.length && id < was.asset)) {
          seen.set(base, { asset: id, tint: l.tintStrength > 0 ? l.tint : null, tintStrength: l.tintStrength || 0 });
        }
      }
    }
    if (seen.size) {
      for (const [id, asset] of library.byId) {
        const it = seen.get(id);
        if (it) found.set('symbol:' + id, Object.assign(it, { sample: 'symbol',
          label: asset.label || id, shy: LEGEND_SHY.has(asset.group) }));
      }
    }
  }

  if (frameValue(layer, 'legendLines')) {
    const lines = new Map();
    for (const l of on) {
      if (l.kind !== 'paths') continue;
      for (const op of l.ops) {
        if (!op.points || op.points.length < 2) continue;
        const style = PATH_STYLES[op.style] ? op.style : 'river';
        // Two colours of one kind are two marks: a red border and a blue one
        // are not the same border.
        const key = 'path:' + style + ':' + (op.color || '');
        const was = lines.get(key);
        if (!was) lines.set(key, { sample: 'path', style, color: op.color, width: op.width || 0, label: PATH_STYLES[style].label });
        else was.width = Math.max(was.width, op.width || 0);
      }
    }
    for (const style of Object.keys(PATH_STYLES)) {
      for (const key of [...lines.keys()].sort()) if (lines.get(key).style === style) found.set(key, lines.get(key));
    }
    for (const kind of Object.keys(WALL_KINDS)) {
      // A wall is what the rest of the plan is made of and needs no telling.
      if (kind === 'wall' || (players && kind === 'secret')) continue;
      const l = on.find((x) => x.kind === 'walls' && x.ops.some((op) => op.kind === kind && op.points && op.points.length > 1));
      if (l) found.set('wall:' + kind, { sample: 'wall', kind, color: l.color, doorColor: l.doorColor, label: WALL_KINDS[kind].label });
    }
  }

  if (frameValue(layer, 'legendRegions')) {
    for (const l of on) {
      if (l.kind !== 'regions') continue;
      for (const op of l.ops) {
        const name = shortText(op.name, LEGEND_MAX_CHARS);
        if (!name || !op.points || op.points.length < 3 || found.has('region:' + name)) continue;
        found.set('region:' + name, { sample: 'region', color: op.color, opacity: op.opacity, fill: op.fill,
          border: op.border, width: op.width, label: name });
      }
    }
  }

  const said = (bag, key) => (bag && typeof bag === 'object' && Object.hasOwn(bag, key) ? bag[key] : undefined);
  return [...found].map(([key, it]) => {
    const show = said(layer.legendShow, key);
    return Object.assign(it, { key, text: shortText(said(layer.legendNames, key), LEGEND_MAX_CHARS) || it.label,
      shown: typeof show === 'boolean' ? show : !it.shy });
  });
}

/** What a legend is drawn from, as a string to compare. The lines left out
 *  are in it too: the panel lists them, and is told by the same comparison. */
function legendKey(layer, doc, opts) {
  return JSON.stringify(legendItems(layer, doc, opts));
}

/** Redraw any frame whose legend no longer says what is on the map. True if
 *  there was one, in which case the whole map has to be composited. */
function followLegend() {
  const doc = view.doc;
  let did = false;
  for (const l of doc.layers) {
    if (l.kind !== 'frame' || !layerVisible(doc, l)) continue;
    if (frameValue(l, 'legend') === 'none' || legendDrawn.get(l.id) === legendKey(l, doc)) continue;
    rebuildLayer(l);
    did = true;
    if (view.onLegend) view.onLegend(l);
  }
  return did;
}

const legendFont = (px) => '400 ' + px.toFixed(2) + 'px Georgia, "Times New Roman", serif';

/** The legend as it will be drawn, or null for none: its box, the size of its
 *  lettering, its columns and rows, and the lines in it. Exported for the
 *  tests and the panel. */
export function legendBox(layer, doc, opts) {
  const place = frameValue(layer, 'legend');
  const items = legendItems(layer, doc, opts).filter((it) => it.shown);
  if (place === 'none' || !items.length) return null;
  const w = doc.width, h = doc.height;
  const g = frameBand(layer, w, h);
  if (g.inner * 2 >= Math.min(w, h)) return null;
  const refs = frameRefs(layer, doc);
  const inset = g.inner + (refs ? refs.strip : 0) + g.unit * 1.2;
  const heading = frameValue(layer, 'legendTitle') || 'Legend';
  if (!measureCtx) measureCtx = makeCanvas(4, 4).getContext('2d');
  const m = measureCtx;

  // The title and the scale bar were there first, and it stands clear of both.
  const gap = g.unit * 0.6;
  const taken = [cartoucheBox(layer, doc), scaleBarBox(layer, doc)].filter(Boolean).map((b) => {
    const tail = b.title !== undefined && frameValue(layer, 'style') === 'ornate' ? b.h * 0.52 : 0;
    return { x0: b.x - tail - gap, x1: b.x + b.w + tail + gap, y0: b.y - gap, y1: b.y + b.h + gap };
  });
  const stand = (bw, bh) => {
    const x = place.endsWith('left') ? inset : w - inset - bw;
    const want = place.startsWith('top') ? inset : place.startsWith('bottom') ? h - inset - bh : (h - bh) / 2;
    const free = (y) => y >= inset - 0.01 && y + bh <= h - inset + 0.01
      && taken.every((t) => x >= t.x1 || x + bw <= t.x0 || y >= t.y1 - 0.01 || y + bh <= t.y0 + 0.01);
    const at = [want, ...taken.flatMap((t) => [t.y1, t.y0 - bh])].filter(free)
      .sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0];
    return at === undefined ? null : { x, y: at };
  };

  // As few columns as keep it to a little over half the height of the map,
  // then as many as fit at all, then the same again with smaller lettering.
  // Under half the width, so the map is still what the sheet is of.
  const full = g.unit * 0.7 * frameValue(layer, 'legendSize');
  const room = (w - 2 * inset) * 0.44;
  for (let size = full; size >= Math.max(5, g.unit * 0.28); size *= 0.9) {
    m.font = legendFont(size);
    const text = Math.max(...items.map((it) => m.measureText(it.text).width));
    m.font = scaleFont(size * 1.15);
    const head = m.measureText(heading).width;
    const pad = size * 1.2, row = size * 2.35, icon = size * 2.9, between = size * 1.5;
    const colW = icon + size * 0.7 + text;
    for (const tall of [0.6, 1]) {
      for (let cols = 1; cols <= Math.min(4, items.length); cols++) {
        const rows = Math.ceil(items.length / cols);
        const bw = Math.max(head, cols * colW + (cols - 1) * between) + 2 * pad;
        const bh = 2 * pad + size * 1.9 + rows * row;
        if (bw > room || bh > (h - 2 * inset) * tall) continue;
        const at = stand(bw, bh);
        if (at) return Object.assign(at, { w: bw, h: bh, size, pad, row, icon, between, colW, cols, rows, heading, items, place });
      }
    }
  }
  return null;
}

/** One line's sample, centred on (cx, cy) in a space `iw` by `ih`. Each is
 *  drawn by whatever draws the thing itself, never by a likeness of it. */
function drawLegendSample(ctx, it, cx, cy, iw, ih) {
  if (it.sample === 'symbol') {
    const img = imageNow(it.asset);
    if (!img) return;
    const scale = Math.min(iw / img.width, ih / img.height);
    drawSprite(ctx, img, { asset: it.asset, x: cx, y: cy + (img.height * scale) / 2, scale }, it);
    return;
  }
  if (it.sample === 'ground') return drawGroundSample(ctx, it, cx, cy, iw, ih);
  ctx.save();
  ctx.beginPath(); ctx.rect(cx - iw / 2, cy - ih / 2, iw, ih); ctx.clip();
  const x0 = cx - iw / 2, u = iw / 8;
  if (it.sample === 'path') {
    const style = PATH_STYLES[it.style];
    // A broken line is thinned until there are a few dashes to see.
    const most = it.style === 'trail' || it.style === 'border' ? 0.1 : 0.36;
    const width = clamp(it.width || ih * 0.2, ih * 0.07, ih * most);
    // A bend in it, because a river and a road are both a bar without one; a
    // curtain wall straight, or its towers are all there is to see.
    const bend = style.towered ? 0 : ih * 0.15, from = style.towered ? 1.2 : 0.6;
    const points = Array.from({ length: 13 }, (_, k) => ({
      x: x0 + (from + (8 - 2 * from) * k / 12) * u, y: cy - bend * Math.sin(k / 12 * Math.PI * 2 - 0.5) }));
    style.draw(ctx, { id: 'legend', style: it.style, color: it.color, width, points }, points);
  } else if (it.sample === 'wall') {
    const thick = ih * 0.2;
    const run = (kind, a, b) => drawWall(ctx, it, { kind, points: [{ x: x0 + a * u, y: cy }, { x: x0 + b * u, y: cy }] }, thick);
    run('wall', 0.6, 2); run('wall', 6, 7.4); run(it.kind, 2, 6);
  } else if (it.sample === 'region') {
    const ry = ih * 0.36, rx = iw * 0.42;
    ctx.beginPath(); ctx.rect(cx - rx, cy - ry, rx * 2, ry * 2);
    ctx.fillStyle = ctx.strokeStyle = it.color || REGION_DEFAULTS.color;
    if (it.fill !== false) {
      ctx.globalAlpha = it.opacity != null ? it.opacity : REGION_DEFAULTS.opacity;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    const border = REGION_BORDERS[it.border] || REGION_BORDERS.dashed;
    if (it.border !== 'none') {
      const lw = ctx.lineWidth = clamp(it.width || REGION_DEFAULTS.width, 1, ih * 0.14);
      if (border.dash) ctx.setLineDash(border.dash.map((d) => d * lw / 3));
      ctx.lineCap = it.border === 'dotted' ? 'round' : 'butt';
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** One hex of the ground, the way up its grid has it. The texture is brought
 *  down with the hex, but only so far: at a third of its size a wood is green
 *  and a marsh is green, and the two lines say the same thing. */
function drawGroundSample(ctx, it, cx, cy, iw, ih) {
  const [size, orientation] = it.grid.split(' ');
  const grid = { type: 'hex', size: Number(size) > 0 ? Number(size) : 110, orientation };
  const at = hex.toPixel(grid, 0, 0), corners = hex.corners(grid, 0, 0);
  const rx = Math.max(...corners.map((p) => Math.abs(p.x - at.x))), ry = Math.max(...corners.map((p) => Math.abs(p.y - at.y)));
  const k = Math.min(iw / 2 / rx, ih / 2 / ry) * 0.97;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  for (const p of corners) ctx.lineTo((p.x - at.x) * k, (p.y - at.y) * k);
  ctx.closePath();
  ctx.fillStyle = pattern(ctx, it.tex, it.scale * clamp(k, 0.5, 1)) || '#888';
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,30,18,.7)';
  ctx.lineWidth = Math.max(1, ih * 0.035);
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawLegend(ctx, b, style, ink, accent) {
  const { x, y, size, pad, row, icon } = b;
  // The title's plate, empty, so all three are a set; ruled where the title's
  // has ribbon ends, as the scale bar's is.
  drawCartouche(ctx, { x, y, w: b.w, h: b.h, size: size * 1.2 },
    style === 'ornate' ? 'rule' : style, ink, accent);
  ctx.fillStyle = ink;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.font = scaleFont(size * 1.15);
  ctx.fillText(b.heading, x + b.w / 2, y + pad + size * 0.6);
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(1, size * 0.06);
  ctx.beginPath();
  ctx.moveTo(x + pad, y + pad + size * 1.5); ctx.lineTo(x + b.w - pad, y + pad + size * 1.5);
  ctx.stroke();
  const top = y + pad + size * 1.9;
  const left = x + (b.w - (b.cols * b.colW + (b.cols - 1) * b.between)) / 2;
  b.items.forEach((it, i) => {
    const ix = left + Math.floor(i / b.rows) * (b.colW + b.between);
    const iy = top + (i % b.rows + 0.5) * row;
    ctx.save();
    drawLegendSample(ctx, it, ix + icon / 2, iy, icon, row * 0.84);
    ctx.restore();
    ctx.font = legendFont(size);
    ctx.textAlign = 'left';
    ctx.fillStyle = ink;
    ctx.fillText(it.text, ix + icon + size * 0.7, iy);
  });
}

/* ------------------------------------------------------------------- notes */

/* A numbered pin, drawn the same way on the map and in the exported key so
 * that "3" in one is plainly "3" in the other. The number is the note's place
 * in its layer, never a stored field -- see noteKey in doc.js. */

/** Dark or light ink for a number on a pin of this colour. */
function pinInk(colour) {
  const m = /^#?([0-9a-f]{6})$/i.exec(colour || '');
  if (!m) return '#f8f1de';
  const v = parseInt(m[1], 16);
  const lum = 0.2126 * ((v >> 16) & 255) + 0.7152 * ((v >> 8) & 255) + 0.0722 * (v & 255);
  return lum > 150 ? '#241c10' : '#f8f1de';
}

export function drawPin(ctx, x, y, n, colour, size) {
  const r = size / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(20,14,6,.45)';
  ctx.shadowBlur = r * 0.35;
  ctx.shadowOffsetY = r * 0.12;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  // A pale ring, then a dark hairline outside it: the pin has to read on dark
  // sea and on pale parchment alike.
  ctx.lineWidth = Math.max(1.5, r * 0.16);
  ctx.strokeStyle = '#f4ecd8';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r + ctx.lineWidth / 2, 0, Math.PI * 2);
  ctx.lineWidth = Math.max(1, r * 0.07);
  ctx.strokeStyle = 'rgba(36,28,16,.8)';
  ctx.stroke();
  const digits = String(n).length;
  ctx.font = `700 ${Math.round(r * (digits > 2 ? 0.8 : digits > 1 ? 0.95 : 1.15))}px Georgia, "Times New Roman", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = pinInk(colour);
  ctx.fillText(String(n), x, y + r * 0.06);
  ctx.restore();
}

function renderNotes(layer, ctx) {
  const size = layer.pinSize || NOTE_DEFAULTS.pinSize;
  layer.ops.forEach((item, i) => {
    if (!isFinite(item.x) || !isFinite(item.y)) return;
    const colour = item.color || NOTE_DEFAULTS.color;
    drawPin(ctx, item.x, item.y, i + 1, colour, size);
    if (!layer.showTitles || !item.title) return;
    // The title beside the pin, with the same halo a label has, for a map
    // that is read on screen rather than beside a printed key.
    const fs = Math.round(size * 0.62);
    ctx.save();
    ctx.font = LABEL_STYLES.settlement.font.replace('%s', fs);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(2, fs * 0.2);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(244,236,216,.9)';
    ctx.strokeText(item.title, item.x + size * 0.72, item.y);
    ctx.fillStyle = '#3a2c1e';
    ctx.fillText(item.title, item.x + size * 0.72, item.y);
    ctx.restore();
  });
}


/* ------------------------------------------------------------- compositing */

export function compositeAll(box) {
  // Before anything is copied: a legend that has changed is redrawn, and it
  // can be anywhere on the map, so the caller's box no longer covers it.
  if (followLegend()) box = undefined;
  const ctx = view.flatCtx;
  // Out to whole pixels. A box padded by an ink width of 2.5 has fractional
  // edges, and a fractional clip and clearRect half-blend the pixels along
  // them: a one-pixel seam round every landmass stroke that stayed on screen
  // until something composited the whole map. This box only says what to
  // redraw from canvases already rendered -- it never reaches applyStroke --
  // so growing it cannot change what is drawn, only how much is copied.
  const x = box ? Math.floor(box.x) : 0, y = box ? Math.floor(box.y) : 0;
  const w = box ? Math.ceil(box.x1) - x : view.doc.width;
  const h = box ? Math.ceil(box.y1) - y : view.doc.height;
  if (w <= 0 || h <= 0) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.clearRect(x, y, w, h);
  for (const layer of view.doc.layers) {
    if (layer.kind === 'group') continue;            // a folder draws nothing
    if (!layerVisible(view.doc, layer)) continue;
    ctx.globalAlpha = layerAlpha(view.doc, layer);
    ctx.globalCompositeOperation = layer.blend || 'source-over';
    const liveHere = view.liveLayer === layer.id && view.live;
    const liveOp = view.liveErase ? 'destination-out' : (view.liveBlend || 'source-over');
    const layerBlends = (layer.blend || 'source-over') !== 'source-over';
    if (liveHere && (liveOp !== 'source-over' || ctx.globalAlpha < 1 || layerBlends)) {
      // An erase cannot be laid over the layer it is erasing from: source-over
      // does not subtract, so drawing the live canvas on top showed nothing
      // and the eraser appeared to do nothing until the button came up. The
      // box is copied, the stroke is cut out of the copy, and the copy is what
      // gets drawn. A brush with a blend mode, or any stroke on a layer below
      // full opacity, has the same problem in another form -- the stroke is
      // blended onto (or faded with) the layer only at commit -- and is
      // previewed the same way. So is any stroke on a layer that is itself
      // set to Multiply or the like: drawn separately, the stroke was blended
      // with the map once and the layer under it again, and the preview came
      // out darker than the stroke that landed.
      // makeCanvas, not scratch: this box is the live repaint box and its
      // size changes every frame, so the pool would mint an entry per frame
      // and evict the coastline's, which are what it exists for.
      const cut = makeCanvas(w, h);
      const cctx = cut.getContext('2d');
      cctx.drawImage(canvasFor(layer), x, y, w, h, 0, 0, w, h);
      cctx.save();
      cctx.globalCompositeOperation = liveOp;
      cctx.drawImage(view.live, x, y, w, h, 0, 0, w, h);
      cctx.restore();
      ctx.drawImage(cut, 0, 0, w, h, x, y, w, h);
    } else {
      ctx.drawImage(canvasFor(layer), x, y, w, h, x, y, w, h);
      if (liveHere) ctx.drawImage(view.live, x, y, w, h, x, y, w, h);
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

export function invalidate(layer, box) {
  if (layer) rebuildLayer(layer);
  // A frame lettering the grid reads it when it draws, so a grid that moved
  // has to take the frame with it; this is the one place every route that
  // changes the grid passes through, the extension API's included.
  if (layer && layer.kind === 'grid' && view.doc) {
    for (const l of view.doc.layers) if (frameFollowsGrid(l)) { rebuildLayer(l); box = undefined; }
    // Marked squares are kept as squares of the grid, so they go where it goes.
    for (const l of view.doc.layers) if (l.kind === 'difficult' || l.kind === 'elevation') { rebuildLayer(l); box = undefined; }
    // And so do the shadows the heights cast.
    if (heightsStopLight(view.doc) && relightAll()) box = undefined;
  }
  if (layer && layer.kind === 'land' && followLand()) box = undefined;
  // A shadow reaches as far as the light that casts it, which is nothing like
  // the box the caller just edited, so a relight has to composite the lot.
  if (relight(layer)) box = undefined;
  compositeAll(box);
  requestDraw();
}

/* A Fill with Region "Inside" or "Outside the landmass" is bound to the land
 * mask rather than to a frozen outline -- see shapeMask -- but it is baked into
 * its raster layer's pixels like any other stroke. Nothing redrew that layer
 * when the mask changed, so painting more land left the old fill on screen
 * while a reload drew the new one: invariant (a). Every route that changes the
 * mask calls this afterwards. */
function boundToLand(layer) {
  return layer.kind === 'raster' && layer.ops.some((op) =>
    op.mode === 'shape' && (op.shape === 'land' || op.shape === 'sea'));
}

export function followsLand(layer) {
  return !!layer && boundToLand(layer);
}

/** Rebuild every raster layer bound to the landmass. True if there was one,
 *  in which case the caller has to composite the whole map. */
export function followLand() {
  const doc = view.doc;
  if (!doc) return false;
  let did = false;
  for (const l of doc.layers) if (boundToLand(l)) { rebuildLayer(l); did = true; }
  return did;
}

/** Rebuild the lighting if `layer` is something the shadows are derived from.
 *
 * Shadows come from the walls, so a wall that moves -- or is merely hidden --
 * without the lighting following it leaves light spilling through a wall that
 * is no longer there. Every route that can change that has to come through
 * here; hiding the layer from the Layers panel is one, and used to not be.
 */
export function relight(layer) {
  const doc = view.doc;
  if (!doc || !layer) return false;
  const touchesWalls = castsShadow(layer)
    || (layer.kind === 'group' && doc.layers.some((l) => l.group === layer.id && castsShadow(l)));
  return touchesWalls ? relightAll() : false;
}

/** Rebuild every lighting layer, no questions asked.
 *
 * `relight` decides from the layer in front of it, which is no use to a caller
 * that has already done the thing -- deleting a group frees its members first,
 * so by the time it could ask, nothing points at the group any more. Such a
 * caller works out whether the walls were involved before it mutates, and
 * calls this afterwards.
 */
export function relightAll() {
  const doc = view.doc;
  if (!doc) return false;
  let did = false;
  for (const lit of doc.layers) {
    if (lit.kind === 'lights' && lit.ops.length) { rebuildLayer(lit); did = true; }
  }
  return did;
}

/** Drop the offscreen canvases a layer owns. A deleted layer used to leave
 *  every one of them in the map, which at a full canvas each is megabytes a
 *  time on a session where somebody tries a few compositions. */
export function forgetLayer(id) {
  const kept = new Map();
  for (const key of [id, id + ':mask', id + ':shape', id + ':small']) {
    if (layerCanvases.has(key)) kept.set(key, layerCanvases.get(key));
    layerCanvases.delete(key);
  }
  coastReach.delete(id);
  legendDrawn.delete(id);
  return kept;
}

/** Put back the canvases forgetLayer returned. An undo of a layer delete needs
 *  the *same* canvas objects, not fresh ones: every paint entry for that layer
 *  further down the stack is a closure over the canvas it snapshotted, and
 *  restoring into one that is no longer drawn leaves the stroke on screen
 *  while taking its op out of the document. */
export function adoptLayer(kept) {
  for (const [key, canvas] of kept) layerCanvases.set(key, canvas);
}

/* ------------------------------------------------------------------ display */

export function requestDraw() {
  if (drawQueued) return;
  drawQueued = true;
  requestAnimationFrame(() => { drawQueued = false; draw(); });
}

export function draw() {
  const ctx = view.ctx;
  if (!ctx || !view.doc) return;
  const W = view.canvas.width, H = view.canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  ctx.scale(view.dpr, view.dpr);

  const z = view.zoom;
  ctx.imageSmoothingEnabled = z < 3;
  ctx.imageSmoothingQuality = 'high';

  // paper drop-shadow so the sheet reads as an object on the desk
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.55)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = '#0b0d10';
  ctx.fillRect(view.x, view.y, view.doc.width * z, view.doc.height * z);
  ctx.restore();

  ctx.drawImage(view.flat, view.x, view.y, view.doc.width * z, view.doc.height * z);

  ctx.strokeStyle = 'rgba(255,255,255,.10)';
  ctx.lineWidth = 1;
  ctx.strokeRect(view.x + 0.5, view.y + 0.5, view.doc.width * z - 1, view.doc.height * z - 1);

  if (view.cursor && view.cursor.r > 0) {
    const s = mapToScreen(view.cursor.x, view.cursor.y);
    ctx.beginPath();
    ctx.arc(s.x, s.y, Math.max(2, view.cursor.r * z), 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,.75)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,.55)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  if (view.overlay) view.overlay(ctx);
  if (view.showScaleBar !== false) drawScaleBar(ctx, W / view.dpr, H / view.dpr);
  ctx.restore();
  if (view.onAfterDraw) view.onAfterDraw();
}

/* A scale bar, the thing that makes a picture of a place into a map.
 *
 * It picks the roundest distance whose on-screen length lands in a sensible
 * band, so it stays readable at every zoom instead of reading "43.7 miles". */
const NICE = [1, 2, 2.5, 5];

function drawScaleBar(ctx, w, h) {
  const doc = view.doc;
  const scale = doc && doc.scale;
  if (!scale || !scale.perCell) return;
  const unitsPerPx = scale.perCell / (gridStepPx(doc) || 64);

  // Aim for ~150 screen pixels, then round the distance it represents up to a
  // 1 / 2 / 2.5 / 5 times a power of ten.
  const rawUnits = 150 / view.zoom * unitsPerPx;
  const mag = Math.pow(10, Math.floor(Math.log10(rawUnits)));
  let units = NICE[NICE.length - 1] * mag;
  for (const n of NICE) if (n * mag >= rawUnits) { units = n * mag; break; }
  const px = units / unitsPerPx * view.zoom;
  if (!isFinite(px) || px < 24 || px > w - 60) return;

  const label = (units >= 1 ? (Math.round(units * 100) / 100) : units.toPrecision(2))
    + ' ' + (scale.unit || 'units');
  const x = w - px - 22;
  const y = h - 26;

  ctx.save();
  ctx.font = '11px ui-monospace, Menlo, Consolas, monospace';
  const tw = ctx.measureText(label).width;
  ctx.fillStyle = 'rgba(12,14,18,.66)';
  roundRect(ctx, x - 10, y - 17, Math.max(px, tw) + 20, 32, 5);
  ctx.fill();

  // A checkered bar: five alternating segments read as a ruler at a glance.
  const segs = 5, sw = px / segs;
  for (let i = 0; i < segs; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,.92)' : 'rgba(0,0,0,.55)';
    ctx.fillRect(x + i * sw, y, sw, 5);
  }
  ctx.strokeStyle = 'rgba(255,255,255,.92)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, px - 1, 4);

  ctx.fillStyle = 'rgba(255,255,255,.92)';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(label, x, y - 5);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* --------------------------------------------------------------- exporting */

/** The map as one picture. `rect`, in map pixels, takes a piece of it instead:
 *  printing at scale wants a 60-cm map one page at a time, and flattening the
 *  whole of it at 300 dpi first would be a canvas no browser will make. */
export function flatten({ scale = 1, grid = true, paper = true, lights = true, notes = true, rect = null,
                          players = false, trace = false } = {}) {
  const r = rect || { x: 0, y: 0, w: view.doc.width, h: view.doc.height };
  const w = Math.max(1, Math.round(r.w * scale));
  const h = Math.max(1, Math.round(r.h * scale));
  const out = makeCanvas(w, h);
  const ctx = out.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  for (const layer of view.doc.layers) {
    if (layer.kind === 'group') continue;
    if (!layerVisible(view.doc, layer)) continue;
    if (layer.kind === 'grid' && !grid) continue;
    if ((layer.kind === 'paper' || layer.kind === 'frame') && !paper) continue;
    if (layer.kind === 'lights' && !lights) continue;
    if (layer.kind === 'notes' && !notes) continue;
    // Off unless asked for by name: every export, print and thumbnail goes
    // through here, and a tracing aid in any of them is a mistake.
    if (layer.kind === 'trace' && !trace) continue;
    if (players && !forPlayers(layer)) continue;
    const src = players ? playersCanvas(layer) : canvasFor(layer);
    ctx.globalAlpha = layerAlpha(view.doc, layer);
    ctx.globalCompositeOperation = layer.blend || 'source-over';
    if (rect) ctx.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, w, h);
    else ctx.drawImage(src, 0, 0, w, h);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  return out;
}

/* ------------------------------------------------------- the players' copy */

/* The map the GM keeps and the map the players are shown are not the same
 * picture. The players' copy leaves out every layer marked GM-only and every
 * note pin -- the numbers are the GM's key, and a numbered room is a spoiler
 * -- and draws a secret door as the plain wall the players believe it to be.
 * It is made at export time from the same layers, never stored: one map, two
 * ways of looking at it, so the two copies cannot drift apart. */

/** Whether a layer goes into the players' copy at all. */
export function forPlayers(layer) {
  if (layer.kind === 'notes') return false;
  return !layerGM(view.doc, layer);
}

/** The ops a players' copy draws for a walls layer: every secret door as a
 *  wall. The same array when there is nothing to hide. */
export function playersWalls(ops) {
  if (!ops.some((o) => o && o.kind === 'secret')) return ops;
  return ops.map((o) => (o && o.kind === 'secret' ? Object.assign({}, o, { kind: 'wall' }) : o));
}

// One redrawn walls canvas per layer, kept while the layer is unchanged: a
// print asks for it once a sheet, and the hatching under it is not cheap.
const playersCache = new Map();

/** A layer's canvas as the players see it. Only a walls layer holding a
 *  secret door differs from what is already on screen -- and a lights layer
 *  whose shadows come from walls marked GM-only. */
function playersCanvas(layer) {
  if (layer.kind === 'lights') return playersLights(layer);
  if (layer.kind === 'frame') return playersFrame(layer);
  if (layer.kind !== 'walls') return canvasFor(layer);
  const ops = playersWalls(layer.ops);
  if (ops === layer.ops) return canvasFor(layer);
  const key = JSON.stringify([view.doc.width, view.doc.height, layer]);
  const hit = playersCache.get(layer.id);
  if (hit && hit.key === key) return hit.canvas;
  const c = makeCanvas(view.doc.width, view.doc.height);
  renderWalls(Object.assign({}, layer, { ops }), c.getContext('2d'));
  for (const id of playersCache.keys()) {
    if (!view.doc.layers.some((l) => l.id === id)) playersCache.delete(id);
  }
  playersCache.set(layer.id, { key, canvas: c });
  return c;
}

/** The lighting relit without the shadows of GM-only walls. Lit against them,
 *  the players' copy showed a hard-edged dark shape exactly where the hidden
 *  walls were -- the picture gave away what the copy leaves out. */
function playersLights(layer) {
  // Only a map with something hidden from the players that casts a shadow
  // needs a second lighting; every other map shares the one on screen.
  const walls = view.doc.layers.find((l) => l.kind === 'walls');
  const hiddenWalls = walls && layerVisible(view.doc, walls) && layerGM(view.doc, walls);
  const hiddenPaths = view.doc.layers.some((l) => l.kind === 'paths' && layerVisible(view.doc, l)
    && layerGM(view.doc, l) && l.ops.some(pathBlocks));
  // Any GM-only heights at all, once some layer stops the light: a pit the
  // players are not shown still sets the height of a lamp standing in it.
  const hiddenHeights = heightsStopLight(view.doc) && view.doc.layers.some((l) => l.kind === 'elevation'
    && (l.ops || []).length && layerVisible(view.doc, l) && layerGM(view.doc, l));
  if (layer.shadows === false || !(hiddenWalls || hiddenPaths || hiddenHeights)) return canvasFor(layer);
  // The key holds the segments the players' copy is lit against: with the
  // walls left out, the hedges they can see still cast, and moving one has to
  // miss the cache. The heights the players see go in whole, since their
  // edges differ light by light.
  const field = heightField(view.doc, { players: true });
  const key = JSON.stringify([view.doc.width, view.doc.height, layer,
    wallSegments(view.doc, { players: true }), field.grid, [...field.squares]]);
  const hit = playersCache.get(layer.id);
  if (hit && hit.key === key) return hit.canvas;
  const c = makeCanvas(view.doc.width, view.doc.height);
  renderLights(layer, c.getContext('2d'), { players: true });
  for (const id of playersCache.keys()) {
    if (!view.doc.layers.some((l) => l.id === id)) playersCache.delete(id);
  }
  playersCache.set(layer.id, { key, canvas: c });
  return c;
}

/** The frame with a legend of only what the players are shown. Sharing the one
 *  on screen would list the secret doors, and every symbol on a GM-only layer,
 *  beside the picture they were left out of. */
function playersFrame(layer) {
  if (legendKey(layer, view.doc, { players: true }) === legendKey(layer, view.doc)) return canvasFor(layer);
  const key = JSON.stringify([view.doc.width, view.doc.height, view.doc.name, view.doc.scale,
    gridLayer(view.doc), layer, legendKey(layer, view.doc, { players: true })]);
  const hit = playersCache.get(layer.id);
  if (hit && hit.key === key) return hit.canvas;
  const c = makeCanvas(view.doc.width, view.doc.height);
  renderFrame(layer, c.getContext('2d'), { players: true });
  playersCache.set(layer.id, { key, canvas: c });
  return c;
}

/* --------------------------------------------------------------- the key */

/* Nobody else puts the key on the picture. A numbered map is half a thing
 * without the list that says what the numbers are, and "keep the notes in
 * another file and hope" is how that list goes missing at the table. So the
 * export can set the key down the right-hand side of the image itself, on
 * the same parchment, in the same pins. */

/** Break a paragraph into lines that fit `width` in the context's font. */
function wrapText(ctx, text, width) {
  const lines = [];
  for (const para of String(text).split(/\n/)) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) { lines.push(''); continue; }
    let line = '';
    for (const word of words) {
      const next = line ? line + ' ' + word : word;
      if (line && ctx.measureText(next).width > width) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

/** `image` with the key beside it, or `image` itself when there is no key.
 *  Everything is measured from the key's width, which is measured from the
 *  image, so a half-size export gets a half-size key rather than a squashed
 *  full-size one. */
export function withKey(image, sections, title) {
  if (!sections || !sections.length) return image;
  const w = image.width, h = image.height;
  const kw = Math.round(Math.max(260, Math.min(w * 0.34, 900)));
  const u = kw / 400;                                    // one unit at a 400-px key
  const pad = 26 * u, pin = 26 * u, gap = 12 * u;
  const titleFont = `600 ${Math.round(26 * u)}px Georgia, "Times New Roman", serif`;
  const headFont = `italic 500 ${Math.round(17 * u)}px Georgia, "Times New Roman", serif`;
  const nameFont = `600 ${Math.round(16 * u)}px Georgia, "Times New Roman", serif`;
  const bodyFont = `400 ${Math.round(14 * u)}px Georgia, "Times New Roman", serif`;
  const textX = pad + pin + gap, textW = kw - textX - pad;

  // Lay out first, on a scratch context, so the canvas can be made tall
  // enough: a long key runs on below the map rather than being cut off.
  const m = makeCanvas(1, 1).getContext('2d');
  const blocks = [];
  let y = pad + 44 * u;
  for (const section of sections) {
    if (sections.length > 1) { blocks.push({ kind: 'head', text: section.name, y: y + 18 * u }); y += 34 * u; }
    for (const e of section.entries) {
      m.font = nameFont;
      const names = wrapText(m, e.title, textW);
      m.font = bodyFont;
      const body = e.body ? wrapText(m, e.body, textW) : [];
      const lh = 21 * u, bh = 19 * u;
      const height = Math.max(pin, names.length * lh + body.length * bh + (body.length ? 4 * u : 0));
      blocks.push({ kind: 'note', e, names, body, y, lh, bh });
      y += height + 16 * u;
    }
  }
  const H = Math.max(h, Math.ceil(y + pad));

  const out = makeCanvas(w + kw, H);
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#efe4c8';
  ctx.fillRect(0, 0, w + kw, H);
  ctx.drawImage(image, 0, 0);
  ctx.fillStyle = '#3a2c1e';
  ctx.fillRect(w, 0, Math.max(1, Math.round(2 * u)), H);

  ctx.save();
  ctx.translate(w, 0);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#3a2c1e';
  ctx.font = titleFont;
  ctx.fillText(title || 'Key', pad, pad + 20 * u, kw - pad * 2);
  for (const b of blocks) {
    if (b.kind === 'head') {
      ctx.font = headFont;
      ctx.fillStyle = '#6a5638';
      ctx.fillText(b.text, pad, b.y, kw - pad * 2);
      continue;
    }
    drawPin(ctx, pad + pin / 2, b.y + pin / 2, b.e.n, b.e.color, pin);
    let ty = b.y + 15 * u;
    ctx.fillStyle = '#2c2216';
    ctx.font = nameFont;
    for (const line of b.names) { ctx.fillText(line, textX, ty); ty += b.lh; }
    ctx.fillStyle = '#4a3b27';
    ctx.font = bodyFont;
    if (b.body.length) ty += 4 * u - (b.lh - b.bh);
    for (const line of b.body) { ctx.fillText(line, textX, ty); ty += b.bh; }
  }
  ctx.restore();
  return out;
}

/* ------------------------------------------------------- virtual tabletop */

/** Universal VTT: the interchange format Foundry and Roll20 modules read.
 *
 * The point of it is that the walls travel with the picture. A map exported
 * here drops into a virtual tabletop with its line of sight and its doors
 * already built, instead of someone tracing them by hand for half an hour.
 *
 * Coordinates are in grid cells, not pixels, which is why the map needs a real
 * scale before this means anything.
 */
export function toUVTT(dataUrl, { bakedLighting = true, players = false } = {}) {
  const doc = view.doc;
  const cell = gridStepPx(doc) || 64;
  // The players' copy: a GM-only layer is not in the picture, so it is not in
  // the data either.
  const usable = (l) => !players || forPlayers(l);
  const wallLayer = doc.layers.find((l) => l.kind === 'walls');
  const lightLayer = doc.layers.find((l) => l.kind === 'lights');
  const toCell = (pt) => ({ x: +(pt.x / cell).toFixed(4), y: +(pt.y / cell).toFixed(4) });

  const sight = [];
  const objects = [];
  const portals = [];
  // layerVisible, as the lights loop below and ambientArgb already do: the
  // picture half of this export goes through flatten, which drops a hidden
  // layer, so exporting sight lines for walls that are not in the image
  // stops tokens dead at a barrier nobody can see.
  const wallsShown = wallLayer && layerVisible(doc, wallLayer) && usable(wallLayer);
  // A secret door in the players' copy is drawn as a wall, so it goes across
  // as one: a portal would put a door icon on the tabletop and give it away.
  const wallOps = !wallsShown ? [] : players ? playersWalls(wallLayer.ops) : wallLayer.ops;
  for (const item of wallOps) {
    const kind = WALL_KINDS[item.kind] || WALL_KINDS.wall;
    // Guarded as renderWalls and wallSegments already guard: the wall tool
    // cannot make a one-point wall, but a hand-edited map or an extension can,
    // and this is the one of the three that threw rather than skipped.
    if (!item.points || item.points.length < 2) continue;
    const pts = item.points.map(toCell);
    if (kind.portal) {
      const a = pts[0], b = pts[pts.length - 1];
      portals.push({
        position: { x: +((a.x + b.x) / 2).toFixed(4), y: +((a.y + b.y) / 2).toFixed(4) },
        bounds: [a, b],
        rotation: +Math.atan2(b.y - a.y, b.x - a.x).toFixed(4),
        closed: true,
        freestanding: false,
      });
    } else if (kind.blocks) {
      sight.push(pts);
    }
  }

  // A hedge or a stone wall that stops the light goes across as an object
  // that blocks sight, which is what the format's second list is for and
  // where Dungeondraft sends a path with "Block light" on. Same line, same
  // layers, as wallSegments casts against.
  for (const l of shadowPathLayers(doc, players)) {
    for (const item of l.ops) {
      if (!pathBlocks(item)) continue;
      for (const line of pathShadowRuns(item, { all: true })) objects.push(line.map(toCell));
      // Every gate in a city wall goes across as a door the tabletop can
      // open and shut, rather than as a gap or as more wall: that is what a
      // gate is in a game, and the format's portals are how a door says so.
      const line = pathShadowLine(item);
      for (const g of gateSpans(item, line)) {
        const a = pointAlong(line, g.from), b = pointAlong(line, g.to);
        if (!a || !b) continue;
        const ca = toCell(a), cb = toCell(b);
        portals.push({
          position: { x: +((ca.x + cb.x) / 2).toFixed(4), y: +((ca.y + cb.y) / 2).toFixed(4) },
          bounds: [ca, cb],
          rotation: +Math.atan2(cb.y - ca.y, cb.x - ca.x).toFixed(4),
          closed: g.shut,
          freestanding: false,
        });
      }
    }
  }

  // The format takes ranges in grid cells like everything else, and colours as
  // eight hex digits with the alpha first.
  const lights = [];
  for (const op of (lightLayer && layerVisible(doc, lightLayer) && usable(lightLayer) ? lightLayer.ops : [])) {
    if (op.on === false) continue;
    const { dim } = lightRadii(op);
    lights.push({
      position: toCell(op),
      range: +(dim / cell).toFixed(4),
      intensity: +(op.intensity != null ? op.intensity : 1).toFixed(3),
      color: argb(op.color || '#ffd9a0'),
      shadows: !lightLayer || lightLayer.shadows !== false,
    });
  }

  return {
    format: 0.3,
    resolution: {
      map_origin: { x: 0, y: 0 },
      map_size: { x: Math.round(doc.width / cell), y: Math.round(doc.height / cell) },
      pixels_per_grid: Math.round(cell),
    },
    line_of_sight: sight,
    objects_line_of_sight: objects,
    portals,
    // If the darkness is painted into the image AND the lights are sent as
    // data, a tabletop lights the map twice and it comes out washed out. The
    // caller decides which, and says so here.
    environment: {
      baked_lighting: bakedLighting,
      ambient_light: ambientArgb(doc, lightLayer && usable(lightLayer) ? lightLayer : null),
    },
    lights,
    image: dataUrl.split(',')[1],
  };
}

function argb(hex) {
  const m = /^#?([\da-f]{6})$/i.exec(hex || '');
  return 'ff' + (m ? m[1].toLowerCase() : 'ffffff');
}

/** What an unlit part of the map should look like to the tabletop. With no
 *  lighting layer that is plain white, which is what it has always been. */
function ambientArgb(doc, layer) {
  // The picture half of this export goes through flatten, which honours a
  // group's visibility. The data half has to agree with it, or the tabletop
  // is handed lights for a layer the map was deliberately exported without.
  const ambient = layer && layerVisible(doc, layer) ? (layer.ambient || 0) : 0;
  if (ambient <= 0) return 'ffffffff';
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(layer.color || '#060912');
  const dark = m ? [1, 2, 3].map((i) => parseInt(m[i], 16)) : [6, 9, 18];
  const mix = dark.map((c) => Math.round(255 + (c - 255) * ambient));
  return 'ff' + mix.map((c) => c.toString(16).padStart(2, '0')).join('');
}

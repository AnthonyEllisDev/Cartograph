/* What ground on the map still shows.
 *
 * Paint can be painted over, so the textures a layer's ops name are not the
 * textures anyone can see, and asking the pixels would mean reading back a
 * whole map at every composite. But hexes are countable. Each one the hex
 * brush filled is a known shape in a known place, so the question comes down
 * to a handful of points in it: is there anything over this one? That can be
 * answered from the ops, in the same terms they were painted in.
 *
 * It is an answer about points and not about pixels, and it leans towards
 * "still there": only paint at full strength hides what is under it. A glaze,
 * a scatter of dabs or a soft brush's edge lets the ground be read through
 * it, and a legend with a line too many does less harm than one that leaves
 * out a country the reader is looking at.
 */

import { layerAlpha } from './doc.js';

// Below this a stroke is a glaze over what is there, not a replacement.
const SOLID = 0.95;

const strong = (op) => (op.opacity != null ? op.opacity : 1) >= SOLID;
const plain = (thing) => (thing.blend || 'source-over') === 'source-over';

function insideRings(rings, x, y) {
  let inside = false;
  for (const ring of rings) {
    const n = ring.length >> 1;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = ring[2 * i], yi = ring[2 * i + 1], xj = ring[2 * j], yj = ring[2 * j + 1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

/** Whether (x, y) is under the solid middle of a brush stroke. The blur is a
 *  quarter of the softness in deviations, so this is as far in as it has all
 *  but run out. */
function underStroke(op, x, y, softly) {
  const pts = op.points;
  const soft = op.hardness != null ? 1 - op.hardness : softly;
  const core = 0.5 - 0.375 * soft;
  const widths = op.widths && op.widths.length === pts.length ? op.widths : null;
  const wide = (i) => (widths ? widths[i] : op.size);
  if (pts.length === 1) return Math.hypot(x - pts[0].x, y - pts[0].y) <= wide(0) * core;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = dx * dx + dy * dy;
    const u = len ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len)) : 0;
    if (Math.hypot(x - a.x - dx * u, y - a.y - dy * u) <= (wide(i - 1) + (wide(i) - wide(i - 1)) * u) * core) return true;
  }
  return false;
}

// Where an op can reach, so most of them are dismissed on four comparisons.
// Forgotten along with the answer below: an extension may change an op where it
// lies, and says so by invalidating its layer.
let boxes = new WeakMap();
function boxOf(op) {
  let b = boxes.get(op);
  if (!b) {
    const grow = op.mode === 'shape' ? 0 : (op.size || 0) / 2;
    b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const p of op.points) {
      b.x0 = Math.min(b.x0, p.x - grow); b.x1 = Math.max(b.x1, p.x + grow);
      b.y0 = Math.min(b.y0, p.y - grow); b.y1 = Math.max(b.y1, p.y + grow);
    }
    boxes.set(op, b);
  }
  return b;
}

/** What `op` leaves at a point: 'paint', 'bare' where it takes everything
 *  off, or null where it makes no difference worth the name. */
function leaves(op, x, y, layer, land) {
  if (op.t === 'clear') return 'bare';
  if (!strong(op)) return null;
  if (op.t === 'fill') return 'paint';
  if (op.t !== 'stroke' || !Array.isArray(op.points) || op.mode === 'dabs') return null;
  if (!op.erase && !plain(op)) return null;
  const result = op.erase ? 'bare' : 'paint';
  if (op.mode === 'shape') {
    if (op.shape === 'all') return result;
    if (op.shape === 'land' || op.shape === 'sea') {
      // A fill bound to the coast, which follows it (followLand in render.js).
      if (!land || layer === land) return null;
      return (topmost(land, x, y, 0, null) === 'paint') === (op.shape === 'land') ? result : null;
    }
  }
  const b = boxOf(op);
  if (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) return null;
  if (Array.isArray(op.rings)) return insideRings(op.rings, x, y) ? result : null;
  if (op.mode !== 'shape') return op.points.length && underStroke(op, x, y, layer.kind === 'land' ? 0.2 : 0.35) ? result : null;
  if (op.shape === 'rect') return result;
  if (op.shape === 'ellipse') {
    const rx = (b.x1 - b.x0) / 2, ry = (b.y1 - b.y0) / 2;
    return rx && ry && ((x - b.x0) / rx - 1) ** 2 + ((y - b.y0) / ry - 1) ** 2 <= 1 ? result : null;
  }
  return insideRings([op.points.flatMap((p) => [p.x, p.y])], x, y) ? result : null;
}

/** What is uppermost at a point among `layer`'s ops from number `from` on. */
function topmost(layer, x, y, from, land) {
  for (let i = layer.ops.length - 1; i >= from; i--) {
    const r = leaves(layer.ops[i], x, y, layer, land);
    if (r) return r;
  }
  return null;
}

/** The middle of a hex and six points well inside its corners, those of them
 *  that are on the map. A hex cut by the edge can have all seven off it, so its
 *  middle is brought to the nearest place that is on. */
function testPoints(ring, doc) {
  const n = ring.length >> 1;
  let cx = 0, cy = 0;
  for (let i = 0; i < n; i++) { cx += ring[2 * i] / n; cy += ring[2 * i + 1] / n; }
  const mx = Math.max(0.5, Math.min(doc.width - 0.5, cx)), my = Math.max(0.5, Math.min(doc.height - 0.5, cy));
  const out = insideRings([ring], mx, my) ? [[mx, my]] : [];
  for (let i = 0; i < n; i++) out.push([cx + (ring[2 * i] - cx) * 0.62, cy + (ring[2 * i + 1] - cy) * 0.62]);
  return out.filter(([x, y]) => x >= 0 && y >= 0 && x <= doc.width && y <= doc.height);
}

function work(doc, layers) {
  const land = doc.layers.find((l) => l.kind === 'land') || null;
  // What can hide the ground: only a layer that is itself solid and plain.
  const hides = layers.filter((l) => layerAlpha(doc, l) >= SOLID && plain(l));
  const found = new Map();
  layers.forEach((layer, at) => {
    if (layer.kind !== 'raster') return;
    const above = hides.filter((l) => layers.indexOf(l) > at);
    if (above.some((l) => l.kind === 'water' || l.kind === 'floor')) return;
    layer.ops.forEach((op, i) => {
      if (!op.gen || op.gen.kind !== 'hexes' || !op.tex || !Array.isArray(op.rings) || found.has(op.tex)) return;
      const shows = op.rings.some((ring) => testPoints(ring, doc).some(([x, y]) =>
        !topmost(layer, x, y, i + 1, land) && above.every((l) => topmost(l, x, y, 0, land) !== 'paint')));
      if (shows) found.set(op.tex, { grid: String(op.gen.grid || ''), scale: op.scale || 1 });
    });
  });
  return found;
}

/* The last answer, and everything it was worked out from. This is asked at
 * every composite, a frame at a time while someone is painting, so it has to
 * cost nothing while nothing has changed. An op is compared by which op it is
 * and not by what is in it, which forgetGround() makes safe: the renderer
 * calls it whenever it draws a layer afresh. */
let last = null;

export function forgetGround() { last = null; boxes = new WeakMap(); }

/** The textures of the hexes that still show somewhere, each with the grid it
 *  was laid on. `layers` are the ones being drawn, bottom first. */
export function groundShowing(doc, layers) {
  const of = layers.filter((l) => ['raster', 'land', 'water', 'floor'].includes(l.kind));
  if (!of.some((l) => l.kind === 'raster' && l.ops.some((op) => op.gen && op.gen.kind === 'hexes'))) return new Map();
  // The landmass counts even when it is hidden: a fill bound to it reads it.
  const land = doc.layers.find((l) => l.kind === 'land');
  const from = [doc, doc.width, doc.height];
  for (const l of of) {
    from.push(l, layerAlpha(doc, l), l.blend, l.ops.length);
    for (const op of l.ops) from.push(op);
  }
  if (land) { from.push(land); for (const op of land.ops) from.push(op); }
  if (last && last.from.length === from.length && last.from.every((v, i) => v === from[i])) return last.found;
  last = { from, found: work(doc, of) };
  return last.found;
}

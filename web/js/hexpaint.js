/* Terrain painted a hex at a time.
 *
 * Hexographer, Hex Kit, Worldographer and the hex-crawl plugins for Obsidian
 * and Foundry all start a hex map the same way: pick a kind of country and
 * click the hexes that are that kind. Cartograph's hex crawl had a grid you
 * could snap to and measure across, and nothing to fill a hex with but a
 * round brush -- which never lands on the hex's edges, however carefully it
 * is dragged.
 *
 * The design is the Room tool's, moved onto the hex lattice. What is stored
 * is ordinary ops: one `stroke`/`shape: 'generated'` op per texture on a paint
 * layer, its rings the six corners of each hex it covers, filled even-odd by
 * the renderer that already fills generated land and rooms. And the rings are
 * the only record of which hexes are painted: a ring counts for the hex its
 * corners centre on, provided that hex's centre is inside it, so there is no
 * list beside the picture to fall out of step with it.
 *
 * Each stroke reads the hexes back, changes some, and derives the layer's hex
 * ops again, in the place the old ones were -- so paint laid over the hexes
 * stays on top of them.
 */

import { app, emit, markDirty, scheduleAutosave } from './app.js';
import { gridLayer } from './doc.js';
import { pushEntry } from './history.js';
import * as hex from './hex.js';
import * as R from './render.js';

export const isHexFill = (op) => !!(op && op.gen && op.gen.kind === 'hexes');

/** The grid a fill was painted on, as a short string kept in its `gen`. A
 *  fill from another grid -- one since resized, turned or shifted -- is left
 *  exactly as it was drawn: re-deriving its rings on today's grid would move
 *  every hex in it, and drop the ones that no longer line up with a hex. */
export function gridKey(grid) {
  return [grid.size || 0, grid.orientation === 'pointy' ? 'pointy' : 'flat', grid.offsetX || 0, grid.offsetY || 0].join(' ');
}
const ownFill = (op, gk) => isHexFill(op) && op.gen.grid === gk;

/** The grid layer, if the map is laid out in hexes; null otherwise. */
export function hexGrid(doc) {
  const g = gridLayer(doc);
  return g && g.type === 'hex' ? g : null;
}

const key = (q, r) => q + ',' + r;
export const unkey = (k) => { const [q, r] = k.split(',').map(Number); return { q, r }; };


/* -------------------------------------------------------------- the hexes */

/** Every hex that shows on the map, as 'q,r' keys. A hex counts if any of
 *  it is on the paper, not only its centre: the half hexes along the edge
 *  are drawn by the grid, and leaving them unpaintable leaves a ragged rim. */
export function hexesOnMap(doc, grid) {
  const out = new Set();
  const m = hex.metrics(grid);
  const hw = m.pointy ? m.r * Math.sqrt(3) / 2 : m.r;
  const hh = m.pointy ? m.r : m.r * Math.sqrt(3) / 2;
  const cs = [{ x: 0, y: 0 }, { x: doc.width, y: 0 }, { x: 0, y: doc.height }, { x: doc.width, y: doc.height }]
    .map((p) => hex.at(grid, p));
  const q0 = Math.min(...cs.map((c) => c.q)) - 2, q1 = Math.max(...cs.map((c) => c.q)) + 2;
  const r0 = Math.min(...cs.map((c) => c.r)) - 2, r1 = Math.max(...cs.map((c) => c.r)) + 2;
  for (let q = q0; q <= q1; q++) {
    for (let r = r0; r <= r1; r++) {
      const c = hex.toPixel(grid, q, r);
      // A sliver under a pixel wide is not something anyone means to paint.
      if (c.x + hw > 1 && c.x - hw < doc.width - 1 && c.y + hh > 1 && c.y - hh < doc.height - 1) out.add(key(q, r));
    }
  }
  return out;
}

/** One hex's ring, as the flat [x, y, ...] list the renderer fills. Rounded
 *  to hundredths: the file stays small and the same hex always writes the
 *  same numbers. */
export function ringOf(grid, q, r) {
  const flat = [];
  for (const p of hex.corners(grid, q, r)) flat.push(Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100);
  return flat;
}

function insideRing(ring, px, py) {
  let inside = false;
  const n = ring.length >> 1;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = ring[2 * i], yi = ring[2 * i + 1], xj = ring[2 * j], yj = ring[2 * j + 1];
    if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Which hexes `layer` has painted on this grid, as a Map of 'q,r' to
 *  texture id. Read from the rings: each ring is given to the hex its corners centre on, and
 *  kept only if that hex's centre really is inside it, so a hand-edited ring
 *  is not credited to a hex it does not cover. A later op wins where two claim one hex, which only a
 *  hand-edited file makes. */
export function readHexes(grid, layer) {
  const out = new Map();
  if (!layer) return out;
  const gk = gridKey(grid);
  for (const op of layer.ops) {
    if (!ownFill(op, gk) || !Array.isArray(op.rings)) continue;
    for (const ring of op.rings) {
      const n = ring.length >> 1;
      if (n < 3) continue;
      let sx = 0, sy = 0;
      for (let i = 0; i < n; i++) { sx += ring[2 * i]; sy += ring[2 * i + 1]; }
      const h = hex.at(grid, { x: sx / n, y: sy / n });
      const c = hex.toPixel(grid, h.q, h.r);
      if (insideRing(ring, c.x, c.y)) out.set(key(h.q, h.r), op.tex || null);
    }
  }
  return out;
}

/** The paint layer the hexes are on: the one already holding fills laid on
 *  this grid, else whatever paint layer the tool would otherwise draw on.
 *  The fills on one grid live on one layer, so what the tool reads as painted
 *  is what is on the map: spread over two layers, Clear missed a hex that
 *  showed and Fill flooded across hexes it could not see. */
export function hexLayer(doc, grid, fallback) {
  const gk = gridKey(grid);
  return doc.layers.find((l) => l.kind === 'raster' && l.ops.some((op) => ownFill(op, gk))) || fallback || null;
}

/** Whether `layer` has a fill laid on some other grid covering `pt` -- the
 *  case where Clear has nothing of this grid's to take off, and should say
 *  why rather than do nothing in silence. */
export function oldFillAt(grid, layer, pt) {
  const gk = gridKey(grid);
  return !!layer && layer.ops.some((op) => isHexFill(op) && op.gen.grid !== gk && Array.isArray(op.rings)
    && op.rings.some((ring) => insideRing(ring, pt.x, pt.y)));
}

/** The hexes within `radius` steps of `h` that are on the map. */
export function brushHexes(h, radius, onMap) {
  const out = [];
  for (let dq = -radius; dq <= radius; dq++) {
    for (let dr = Math.max(-radius, -dq - radius); dr <= Math.min(radius, -dq + radius); dr++) {
      const k = key(h.q + dq, h.r + dr);
      if (onMap.has(k)) out.push(k);
    }
  }
  return out;
}

/** The run of hexes joined to `start` that hold what it holds -- the same
 *  texture, or nothing -- stopping at the edge of the map. */
export function floodHexes(painted, onMap, start) {
  const k0 = key(start.q, start.r);
  if (!onMap.has(k0)) return [];
  const want = painted.has(k0) ? painted.get(k0) : undefined;
  const seen = new Set([k0]);
  const queue = [start];
  while (queue.length) {
    const h = queue.pop();
    for (const n of hex.neighbours(h.q, h.r)) {
      const k = key(n.q, n.r);
      if (seen.has(k) || !onMap.has(k)) continue;
      if ((painted.has(k) ? painted.get(k) : undefined) !== want) continue;
      seen.add(k);
      queue.push(n);
    }
  }
  return [...seen];
}


/* ------------------------------------------------------------ the result */

/** `layer`'s ops with its hex fills derived again from `painted`, in the
 *  place the first old one was. One op per texture, the textures and each
 *  op's hexes sorted, so the same hexes always come out as the same ops
 *  whatever order they were painted in. */
export function planHexes(grid, layer, painted) {
  const gk = gridKey(grid);
  const rest = [];
  let at = -1;
  layer.ops.forEach((op) => {
    if (ownFill(op, gk)) { if (at < 0) at = rest.length; } else rest.push(op);
  });
  if (at < 0) at = rest.length;
  const byTex = new Map();
  for (const [k, tex] of painted) {
    if (!tex) continue;
    if (!byTex.has(tex)) byTex.set(tex, []);
    byTex.get(tex).push(unkey(k));
  }
  const made = [];
  for (const tex of [...byTex.keys()].sort()) {
    const cells = byTex.get(tex).sort((a, b) => a.r - b.r || a.q - b.q);
    const rings = cells.map((c) => ringOf(grid, c.q, c.r));
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const ring of rings) {
      for (let i = 0; i + 1 < ring.length; i += 2) {
        x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i]);
        y0 = Math.min(y0, ring[i + 1]); y1 = Math.max(y1, ring[i + 1]);
      }
    }
    made.push({
      t: 'stroke', mode: 'shape', shape: 'generated', gen: { kind: 'hexes', grid: gk }, rings,
      tex, scale: 1, opacity: 1, blend: 'source-over', hardness: 1, size: 0,
      points: [{ x: x0, y: y0 }, { x: x1, y: y1 }],
    });
  }
  return rest.slice(0, at).concat(made, rest.slice(at));
}

/** Put a new op list on `layer` as one undoable step. A change to nothing
 *  pushes nothing: at 32 slots a dead entry evicts a real one. Returns
 *  whether anything changed. */
export function commitHexes(label, layer, after) {
  const before = layer.ops.slice();
  const same = before.length === after.length
    && before.every((op, i) => op === after[i] || JSON.stringify(op) === JSON.stringify(after[i]));
  if (same) return false;
  const apply = (ops) => {
    // The layer can be deleted while this entry is still on the stack; its
    // own undo puts it back, and this one must not write into it meanwhile.
    if (!app.doc.layers.includes(layer)) return;
    layer.ops = ops.slice();
    R.invalidate(layer);
    R.compositeAll(); R.requestDraw();
    emit('layers');
  };
  apply(after);
  pushEntry({
    label,
    bytes: 0,
    undo() { apply(before); },
    redo() { apply(after); },
  });
  markDirty(); scheduleAutosave();
  return true;
}

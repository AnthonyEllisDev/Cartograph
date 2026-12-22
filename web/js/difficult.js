/* Difficult terrain, marked a square at a time.
 *
 * A battle map is moved over square by square, and some squares cost more
 * than others: rubble, a bog, a thicket, a shallow ford. The Measure tool has
 * counted squares since the diagonal rules went in, but counted every one of
 * them as open floor. This is the other half: a layer of marked squares, each
 * with what entering it costs, which the Measure tool prices a route by.
 *
 * What is stored is one op a square -- { col, row, cost } in the grid's own
 * columns and rows -- kept in reading order so the same marking always
 * writes the same file. The squares belong to the grid, not to the picture:
 * resize the grid and they go with it, as the hexes of a hex crawl do.
 */

import { gridLayer } from './doc.js';

/** The grid layer, if the map is laid out in squares; null otherwise. */
export function squareGrid(doc) {
  const g = gridLayer(doc);
  return g && g.type === 'square' ? g : null;
}

/** The columns and rows that show on the map. A square counts if any of it is
 *  on the paper: the part squares along an offset grid's edge are drawn, so
 *  leaving them unmarkable leaves a ragged rim. */
export function squaresOnMap(doc, grid) {
  const size = grid.size || 64, ox = grid.offsetX || 0, oy = grid.offsetY || 0;
  return {
    c0: Math.floor(-ox / size), c1: Math.ceil((doc.width - ox) / size) - 1,
    r0: Math.floor(-oy / size), r1: Math.ceil((doc.height - oy) / size) - 1,
  };
}

/** The squares within `radius` of `sq` (a square brush, 2r+1 across) that
 *  are on the map, as 'col,row' keys. */
export function brushSquares(sq, radius, on) {
  const out = [];
  for (let r = sq.row - radius; r <= sq.row + radius; r++) {
    if (r < on.r0 || r > on.r1) continue;
    for (let c = sq.col - radius; c <= sq.col + radius; c++) {
      if (c >= on.c0 && c <= on.c1) out.push(c + ',' + r);
    }
  }
  return out;
}

/** The squares the layer marks, as a Map of 'col,row' to cost. */
export function readSquares(layer) {
  const out = new Map();
  for (const op of (layer && layer.ops) || []) {
    if (op && Number.isInteger(op.col) && Number.isInteger(op.row) && op.cost > 1) {
      out.set(op.col + ',' + op.row, op.cost);
    }
  }
  return out;
}

/** The layer's ops with `keys` set to `cost`, or taken off for a cost of 1
 *  or less. Rows then columns, so a marking reads the same every time it
 *  is written. */
export function planSquares(layer, keys, cost) {
  const marked = readSquares(layer);
  for (const k of keys) {
    if (cost > 1) marked.set(k, cost); else marked.delete(k);
  }
  return [...marked.entries()]
    .map(([k, n]) => { const [col, row] = k.split(',').map(Number); return { col, row, cost: n }; })
    .sort((a, b) => a.row - b.row || a.col - b.col);
}

/** The squares on the straight line from one square to another, so a quick
 *  drag leaves none out between two pointer events. */
export function squareLine(a, b) {
  const dx = b.col - a.col, dy = b.row - a.row;
  const n = Math.max(Math.abs(dx), Math.abs(dy));
  const out = [];
  for (let i = 0; i <= n; i++) {
    out.push({ col: a.col + (n ? Math.round(dx * i / n) : 0), row: a.row + (n ? Math.round(dy * i / n) : 0) });
  }
  return out;
}

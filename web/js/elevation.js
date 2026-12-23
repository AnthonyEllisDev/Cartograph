/* Heights on a square battle map, set a square at a time.
 *
 * A dais, a gallery, a pit, the shelves of a cave climbing away from its
 * pool: ground that stands higher or lower than the floor round it, which a
 * printed battle map marks with a ledge line and hachures and which a
 * tabletop has to be told about before it can say what is in reach. What is
 * stored is one op a square -- { col, row, height } in the grid's columns
 * and rows and the map's own units -- in reading order, so the same heights
 * always write the same file. Ground level is no op at all.
 *
 * The squares are the Difficult tool's: the same grid, the same brush and
 * the same line between two pointer events, so both are found in one place.
 */

/** The squares the layer raises or sinks, as a Map of 'col,row' to height. */
export function readHeights(layer) {
  const out = new Map();
  for (const op of (layer && layer.ops) || []) {
    const h = op ? Number(op.height) : NaN;
    if (op && Number.isInteger(op.col) && Number.isInteger(op.row) && Number.isFinite(h) && h !== 0) {
      out.set(op.col + ',' + op.row, h);
    }
  }
  return out;
}

/** The layer's ops with `keys` set to `height`, or taken off for ground
 *  level. Rows then columns, so a marking reads the same every time. */
export function planHeights(layer, keys, height) {
  const marked = readHeights(layer);
  for (const k of keys) {
    if (height) marked.set(k, height); else marked.delete(k);
  }
  return [...marked.entries()]
    .map(([k, h]) => { const [col, row] = k.split(',').map(Number); return { col, row, height: h }; })
    .sort((a, b) => a.row - b.row || a.col - b.col);
}

/** A height as the tool panel takes it: a finite number inside the limit,
 *  rounded to a hundredth, since 2.5 m is a height and 2.4999 is a typo. */
export function cleanHeight(value, limit) {
  const v = Number(value);
  if (!Number.isFinite(v)) return 0;
  return Math.round(Math.max(-limit, Math.min(limit, v)) * 100) / 100;
}

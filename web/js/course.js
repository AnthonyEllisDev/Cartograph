/* The line a path is drawn along.
 *
 * The renderer strokes most path kinds as a spline through the midpoints
 * between clicks. Anything that needs to know where that line actually runs
 * -- posts set along a fence, a name set along a road, a route that follows
 * a road through the hexes -- has to walk the same curve, or it will be
 * measuring a line that is not the one on the map. These lived in render.js;
 * they are here because doc.js needs them and cannot import the renderer.
 */

/** The same points with every corner doubled. traceSpline curves through
 *  the midpoints between clicks, and with each corner given twice both
 *  curves either side of it collapse to straight lines meeting there -- so
 *  a sharp path is still drawn by the one spline, by every kind. */
export function sharpen(pts) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) out.push(pts[i], pts[i]);
  out.push(pts[pts.length - 1]);
  return out;
}

/** The spline traceSpline draws, as points about `step` pixels apart. */
export function flattenSpline(pts, step = 6) {
  const out = [{ x: pts[0].x, y: pts[0].y }];
  if (pts.length === 2) { out.push({ x: pts[1].x, y: pts[1].y }); return out; }
  let cur = out[0];
  for (let i = 1; i < pts.length - 1; i++) {
    const c = pts[i];
    const end = { x: (pts[i].x + pts[i + 1].x) / 2, y: (pts[i].y + pts[i + 1].y) / 2 };
    const len = Math.hypot(c.x - cur.x, c.y - cur.y) + Math.hypot(end.x - c.x, end.y - c.y);
    const n = Math.max(2, Math.min(32, Math.ceil(len / step)));
    for (let k = 1; k <= n; k++) {
      const t = k / n, u = 1 - t;
      out.push({ x: u * u * cur.x + 2 * u * t * c.x + t * t * end.x,
                 y: u * u * cur.y + 2 * u * t * c.y + t * t * end.y });
    }
    cur = end;
  }
  out.push({ x: pts[pts.length - 1].x, y: pts[pts.length - 1].y });
  return out;
}

/** A spline-drawn path's line: its corners sharpened if it asks for that. */
export function splineCourse(item, step = 4) {
  if (!item || !item.points || item.points.length < 2) return [];
  return flattenSpline(item.sharp ? sharpen(item.points) : item.points, step);
}

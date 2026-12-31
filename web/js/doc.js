/* The document: a plain object that is exactly what gets written to
   project.json. Every stroke, stamp, path and label is data, so a saved map is
   readable, diffable, and re-renders identically rather than being a flat
   picture of itself. */

import * as hex from './hex.js';
import { splineCourse } from './course.js';
import { uid } from './util.js';

export const FORMAT = 1;

export const LAYER_KINDS = {
  water:   { label: 'Water',    paint: false, icon: 'water' },
  floor:   { label: 'Floor',    paint: false, icon: 'floor' },
  land:    { label: 'Landmass', paint: true,  icon: 'land'  },
  raster:  { label: 'Paint',    paint: true,  icon: 'brush' },
  paths:   { label: 'Paths',    paint: false, icon: 'path'  },
  regions: { label: 'Regions',  paint: false, icon: 'region' },
  difficult: { label: 'Difficult terrain', paint: false, icon: 'difficult' },
  elevation: { label: 'Heights', paint: false, icon: 'elevation' },
  objects: { label: 'Objects',  paint: false, icon: 'stamp' },
  labels:  { label: 'Labels',   paint: false, icon: 'text'  },
  walls:   { label: 'Walls',    paint: false, icon: 'wall'  },
  lights:  { label: 'Lighting', paint: false, icon: 'light' },
  notes:   { label: 'Notes',    paint: false, icon: 'pin'   },
  group:   { label: 'Group',    paint: false, icon: 'group' },
  grid:    { label: 'Grid',     paint: false, icon: 'grid'  },
  paper:   { label: 'Paper',    paint: false, icon: 'paper' },
  frame:   { label: 'Frame',    paint: false, icon: 'frame' },
  trace:   { label: 'Trace image', paint: false, icon: 'trace' },
};

/** The entry for a layer's kind, or a usable stand-in.
 *
 *  A saved map can name a kind this program does not currently know: one an
 *  extension taught it and that is now switched off, or one from an
 *  extension that has been removed from the folder altogether. Every
 *  unguarded LAYER_KINDS[l.kind] was a throw on opening that map, which is
 *  also the state in which the user most needs to reach the layer. */
/** What one op on a layer of each object kind is called, in the Selected
 *  panel's summary of a set and in a prefab's description. One table, so the
 *  two cannot come to call the same thing different names. */
export const OBJECT_NOUNS = {
  objects: 'stamp', labels: 'label', paths: 'path',
  regions: 'region', walls: 'wall', lights: 'light', notes: 'note',
};

export function kindOf(layer) {
  return LAYER_KINDS[layer && layer.kind] || { label: (layer && layer.kind) || 'layer',
                                               paint: false, icon: 'group' };
}

export function makeLayer(kind, extra = {}) {
  const base = {
    id: uid('l'),
    kind,
    name: LAYER_KINDS[kind].label,
    visible: true,
    opacity: 1,
    blend: 'source-over',
    locked: false,
    ops: [],
  };
  // The sea tile is drawn large: at 1x the repeat is obvious across a whole map.
  if (kind === 'water') Object.assign(base, { texture: 'starter/ocean', scale: 2.5, color: '#2a4f74' });
  if (kind === 'floor') Object.assign(base, { texture: 'starter/rock', scale: 1, color: '#6d6a63' });
  if (kind === 'land') Object.assign(base, {
    texture: 'starter/grass', scale: 1, color: '#7c9a52',
    coast: { ink: true, inkWidth: 2.5, inkColor: '#4a3a24',
             shallow: true, shallowWidth: 34, shallowColor: '#7fb4cd', shallowSteps: 3 },
  });
  if (kind === 'raster') Object.assign(base, { texture: 'starter/forest', scale: 1 });
  // Shadow and tint live on the layer, not on each stamp: a map wants every
  // tree lit from the same direction, and setting that once is the difference
  // between a control and a chore.
  if (kind === 'objects') Object.assign(base, {
    shadow: 0, shadowAngle: 55, shadowLength: 0.16, shadowBlur: 0.05,
    shadowColor: '#241c10', tint: '#6f8a4a', tintStrength: 0,
  });
  // Marked squares on a square grid, one op a square: { col, row, cost }.
  if (kind === 'difficult') Object.assign(base, { color: '#8c4a2f', mark: 'hatch' });
  // Heights on a square grid, one op a square: { col, row, height } in map units.
  if (kind === 'elevation') Object.assign(base, { color: '#3a2c1e', shade: true, numbers: true });
  if (kind === 'walls') Object.assign(base, {
    color: '#20242c', thickness: 7, doorColor: '#a8763c',
  });
  // Darkness with holes in it: `ambient` is how dark the unlit map goes, and
  // every light op cuts its own reach back out of it. A new one starts at 0 —
  // an unlit map is a black rectangle, and nobody wants that by surprise, so
  // the light tool raises it when the first light is placed.
  if (kind === 'lights') Object.assign(base, {
    ambient: 0, color: '#060912', shadows: true, glow: 0.15,
  });
  // `size` is corner-to-corner on a hex grid, which is what it has always been;
  // `orientation` is only read when type is 'hex', and defaults to the flat-top
  // layout every existing document was drawn with.
  if (kind === 'grid') Object.assign(base, {
    type: 'none', size: 64, orientation: 'flat',
    color: '#3a2c1e', opacity: 0.25, offsetX: 0, offsetY: 0, lineWidth: 1,
  });
  // A group draws nothing itself. It is a folder: its members carry its id and
  // take their visibility and opacity through it.
  if (kind === 'group') Object.assign(base, { name: 'Group', collapsed: false });
  if (kind === 'paper') Object.assign(base, {
    texture: 'starter/parchment', scale: 2, opacity: 0.42, blend: 'multiply',
    vignette: 0.35, edge: 0.4,
  });
  // Mirrors render.FRAME_DEFAULTS, which doc.js cannot import without a cycle;
  // the renderer defaults every field again, so the two can only disagree
  // about what a brand-new frame looks like, never about a saved one.
  if (kind === 'frame') Object.assign(base, {
    style: 'atlas', size: 1, margin: 1, color: '#3a2c1e', accent: '#efe3c6', mat: true,
    cartouche: 'none', titleSize: 1, refs: 'none', refCols: 8,
    scaleBar: 'none', scaleSize: 1, dayTravel: 0,
    legend: 'none', legendSize: 1,
  });
  // Half opacity, because a picture drawn over at full strength hides the
  // very lines being drawn on top of it. `image` stays null until one is
  // chosen; see trace.js.
  if (kind === 'trace') Object.assign(base, {
    opacity: 0.5, image: null, zoom: 1, offsetX: 0, offsetY: 0,
  });
  return Object.assign(base, extra);
}

/* A battle map is the same engine with different defaults: a real-world scale,
   a grid that means something, snapping on, and a walls layer that exports to a
   virtual tabletop. A region map is the same document with the scale in miles
   and the grid off. */
export const MAP_KINDS = {
  region: {
    label: 'Region map',
    scale: { unit: 'mi', perCell: 10 },
    grid: { type: 'none', size: 96, opacity: 0.2 },
    snap: 'off',
    layers: ['water', 'land', 'terrain', 'paths', 'objects', 'labels', 'grid', 'paper'],
  },
  battle: {
    label: 'Battle map',
    scale: { unit: 'ft', perCell: 5 },
    grid: { type: 'square', size: 70, opacity: 0.34, color: '#1c2028' },
    snap: 'grid',
    layers: ['floor', 'terrain', 'objects', 'walls', 'lights', 'labels', 'grid', 'paper'],
  },
  // A hex crawl is a region map that counts in hexes: the grid is the unit, so
  // the scale is one hex per cell and snapping is on from the start.
  hex: {
    label: 'Hex crawl',
    scale: { unit: 'hex', perCell: 1 },
    // A hex crawl is read at a glance and often zoomed out, so the grid has to
    // survive being downscaled — a one-pixel line at 0.3 alpha does not.
    grid: { type: 'hex', size: 110, orientation: 'flat', opacity: 0.5,
            color: '#3d3018', lineWidth: 1.5 },
    snap: 'grid',
    layers: ['water', 'land', 'terrain', 'paths', 'objects', 'labels', 'grid', 'paper'],
  },
};

const LAYER_RECIPES = {
  water: () => makeLayer('water'),
  land: () => makeLayer('land'),
  terrain: () => makeLayer('raster', { name: 'Terrain', texture: 'starter/forest' }),
  floor: () => makeLayer('floor'),
  paths: () => makeLayer('paths'),
  regions: () => makeLayer('regions', { showNames: true, nameSize: 34 }),
  difficult: () => makeLayer('difficult'),
  elevation: () => makeLayer('elevation'),
  objects: () => makeLayer('objects'),
  walls: () => makeLayer('walls'),
  lights: () => makeLayer('lights'),
  labels: () => makeLayer('labels'),
  notes: () => makeLayer('notes', { pinSize: NOTE_DEFAULTS.pinSize, showTitles: false }),
  grid: () => makeLayer('grid'),
  paper: () => makeLayer('paper'),
  frame: () => makeLayer('frame'),
};

export function newDocument(opts = {}) {
  const kind = MAP_KINDS[opts.kind] ? opts.kind : 'region';
  const recipe = MAP_KINDS[kind];
  const width = opts.width || 2048;
  const height = opts.height || 1536;
  const doc = {
    format: FORMAT,
    kind,
    name: opts.name || 'Untitled Map',
    slug: null,
    width,
    height,
    // What one grid cell is worth on the ground. Everything that reports a
    // distance — the measure tool, the scale bar, the VTT export — reads this.
    scale: Object.assign({ cellPx: recipe.grid.size }, recipe.scale),
    snap: recipe.snap,
    view: { x: 0, y: 0, zoom: 0 },       // zoom 0 means "fit on open"
    layers: recipe.layers.map((name) => LAYER_RECIPES[name]()),
  };
  if (kind === 'battle' && opts.paper !== true) {
    const paper = doc.layers.find((l) => l.kind === 'paper');
    if (paper) { paper.opacity = 0.18; paper.vignette = 0.18; paper.edge = 0; }
  }
  const grid = doc.layers.find((l) => l.kind === 'grid');
  if (grid) Object.assign(grid, recipe.grid);
  // Only now is the grid layer real, and the grid is what decides how many
  // pixels a cell is worth — on a hex map that is not the same as its size.
  doc.scale.cellPx = gridStepPx(doc);
  return doc;
}

/** Snap a point to the grid.
 *
 * The document decides whether snapping is on and how fine; the tool decides
 * whether it wants corners or cell centres. A wall belongs on the line between
 * two squares, a token or a stamp belongs in the middle of one, and asking the
 * user to switch a global setting between the two would be absurd. */
export function snapPoint(doc, pt, prefer = 'corner') {
  const mode = doc.snap || 'off';
  if (mode === 'off') return pt;
  const grid = gridLayer(doc);
  if (grid && grid.type === 'hex') return hex.snap(grid, pt, prefer, mode);
  const size = (grid && grid.size) || (doc.scale && doc.scale.cellPx) || 64;
  const ox = (grid && grid.offsetX) || 0, oy = (grid && grid.offsetY) || 0;
  const step = mode === 'half' ? size / 2 : size;
  const bias = prefer === 'centre' ? step / 2 : 0;
  return {
    x: Math.round((pt.x - ox - bias) / step) * step + ox + bias,
    y: Math.round((pt.y - oy - bias) / step) * step + oy + bias,
  };
}

/** The nearest point of the grid's own lattice, whatever the snap setting:
 *  a cell centre or a corner, on a square grid or a hex one. A move by the
 *  difference of two cell centres is a translation of the grid onto itself,
 *  which is what keeps a whole set on the lines -- snapping one thing in it
 *  and moving the rest by the same amount only does that if the one thing
 *  was on the lattice to begin with. */
export function latticePoint(doc, pt, prefer = 'centre') {
  return snapPoint({ ...doc, snap: 'grid' }, pt, prefer);
}

/* ---------------------------------------------------------------- groups */

/* Membership is an id on the member, not a list on the group.
 *
 * Keeping doc.layers a flat array matters more than it looks: project.json is
 * the document verbatim, and everything in the program from compositing to
 * the VTT export walks that array. A tree would have meant rewriting all of
 * it to gain nothing a member field does not already give. */

export function groupOf(doc, layer) {
  if (!layer || !layer.group) return null;
  const g = doc.layers.find((l) => l.id === layer.group && l.kind === 'group');
  return g || null;
}

export function membersOf(doc, group) {
  return doc.layers.filter((l) => l.group === group.id);
}

/** Whether a layer is actually drawn, which its group can veto. */
export function layerVisible(doc, layer) {
  if (!layer.visible) return false;
  const g = groupOf(doc, layer);
  return !g || g.visible;
}

/** Whether a layer is for the GM's eyes only, which its group can decide for
 *  it. Read the way layerVisible is, so a group marked GM-only keeps every
 *  layer in it out of the players' copy without each needing the flag. */
export function layerGM(doc, layer) {
  if (layer.gm) return true;
  const g = groupOf(doc, layer);
  return !!(g && g.gm);
}

/** What the players' copy will leave out or change, for a dialog to say so
 *  before anyone prints forty sheets of it. Counts only what would be drawn. */
export function playersSummary(doc) {
  const shown = doc.layers.filter((l) => l.kind !== 'group' && layerVisible(doc, l));
  const gm = shown.filter((l) => layerGM(doc, l));
  const kept = shown.filter((l) => !layerGM(doc, l));
  const count = (kind, test) => kept.filter((l) => l.kind === kind)
    .reduce((n, l) => n + l.ops.filter(test).length, 0);
  return {
    layers: gm.map((l) => l.name),
    secret: count('walls', (o) => o && o.kind === 'secret'),
    pins: count('notes', () => true),
  };
}

/** The same, as a sentence. */
export function playersText(doc) {
  const s = playersSummary(doc);
  const parts = [];
  if (s.secret) parts.push(`${s.secret} secret door${s.secret === 1 ? ' drawn as a wall' : 's drawn as walls'}`);
  if (s.pins) parts.push(`${s.pins} note pin${s.pins === 1 ? '' : 's'} left off`);
  if (s.layers.length) parts.push(`GM-only ${s.layers.length === 1 ? 'layer' : 'layers'} left out (${s.layers.join(', ')})`);
  return parts.length ? 'The players\' copy: ' + parts.join('; ') + '.'
    : 'Nothing on this map is marked for the GM alone yet, so the players\' copy would be the same picture. '
      + 'Mark a layer GM only in its properties, or draw a secret door.';
}

/** A layer's opacity with its group's folded in. */
export function layerAlpha(doc, layer) {
  const own = layer.opacity != null ? layer.opacity : 1;
  const g = groupOf(doc, layer);
  return g ? own * (g.opacity != null ? g.opacity : 1) : own;
}

export function gridLayer(doc) {
  return (doc && doc.layers.find((l) => l.kind === 'grid')) || null;
}

/** How many pixels one cell step is.
 *
 * The grid layer is the authority, not `scale.cellPx`: the two start in sync
 * and the Map panel keeps them that way, but a document written before that
 * was true can have a stale `cellPx`, and a stale scale silently makes every
 * distance on the map wrong. On a hex grid the step is centre-to-centre, which
 * is shorter than the corner-to-corner `size` the layer stores. */
export function gridStepPx(doc) {
  const grid = gridLayer(doc);
  if (grid && grid.type === 'hex') return hex.step(grid);
  if (grid && grid.type === 'square' && grid.size) return grid.size;
  return (doc && doc.scale && doc.scale.cellPx) || (grid && grid.size) || 64;
}

function roundish(value) {
  return value >= 100 ? Math.round(value)
    : value >= 10 ? Math.round(value * 10) / 10 : Math.round(value * 100) / 100;
}

/** Distance in map units, for the scale bar and for anything holding only a
 *  length. Measurement between two known points should use `measureBetween`,
 *  which can count hexes properly. */
export function distanceLabel(doc, pixels) {
  const scale = (doc && doc.scale) || { unit: 'px', perCell: 1, cellPx: 64 };
  const cells = pixels / (gridStepPx(doc) || 64);
  return roundish(cells * (scale.perCell || 1)) + ' ' + (scale.unit || 'units');
}

/** Measure between two points on the map.
 *
 * On a square grid this is the straight-line distance, as it always was,
 * unless the map counts squares (`diagonalRule`), when it is the squares
 * moved over by that rule. On a hex grid it is the number of hexes you cross, which is a different number
 * and the only one a hex crawl cares about — three hexes is three hexes
 * whether they run east or north-east, and the pixel distance is not.
 *
 * Returns the path as well, so the measure tool can show its work. */
export function measureBetween(doc, from, to, opts) {
  const scale = (doc && doc.scale) || { unit: 'units', perCell: 1 };
  const pixels = Math.hypot(to.x - from.x, to.y - from.y);
  const grid = gridLayer(doc);
  const unit = scale.unit || 'units';
  const perCell = scale.perCell || 1;

  if (grid && grid.type === 'hex') {
    const a = hex.at(grid, from), b = hex.at(grid, to);
    const cells = hex.distance(a, b);
    const hexes = cells + (cells === 1 ? ' hex' : ' hexes');
    return {
      hex: true, cells, pixels, path: hex.line(a, b),
      text: unit === 'hex' ? hexes : roundish(cells * perCell) + ' ' + unit + '  ·  ' + hexes,
    };
  }
  const rule = diagonalRule(doc);
  if (rule !== 'exact') {
    const r = squareSteps(grid, from, to, rule, (opts && opts.diagonals) || 0);
    return {
      hex: false, square: true, cells: r.cells, pixels, path: r.path, diagonals: r.diagonals,
      text: squareWords(r.cells, unit, perCell),
    };
  }
  const cells = pixels / (gridStepPx(doc) || 64);
  return {
    hex: false, cells, pixels, path: null,
    text: roundish(cells * perCell) + ' ' + unit,
  };
}

/* ------------------------------------------------------------ diagonals */

/* How a square grid counts a diagonal. A battle map is moved over square by
 * square, and the games disagree about what a diagonal square costs: the
 * straight line (the old reading, and still the default, so a map nobody
 * chose for reads as it always did); every square one, as D&D 5e has it;
 * one then two in turn, as Pathfinder and 3.5 have it; or no diagonals at
 * all, as a game moved square to square along the sides counts. Foundry
 * and Owlbear Rodeo both offer the same four. Kept on the scale as
 * `scale.diagonals`, and only when it is not the straight line. */
export const DIAGONAL_RULES = {
  exact: 'Straight line',
  equal: 'Every square is one',
  alternate: 'One, then two, in turn',
  manhattan: 'Along the sides only',
};

/** The rule the map counts diagonals by: 'exact' off a square grid, or for
 *  anything the file holds that is not a rule. */
export function diagonalRule(doc) {
  const grid = gridLayer(doc);
  if (!grid || grid.type === 'hex') return 'exact';
  const r = doc && doc.scale && doc.scale.diagonals;
  return DIAGONAL_RULES[r] ? r : 'exact';
}

/** The square a point is in, as column and row of the grid layer. A point
 *  exactly on a corner goes to the square below and right of it, the same
 *  way for both ends of a leg, so the count between two corners is the
 *  count between the squares they top the left of. */
export function squareAt(grid, pt) {
  const size = (grid && grid.size) || 64;
  const ox = (grid && grid.offsetX) || 0, oy = (grid && grid.offsetY) || 0;
  return { col: Math.floor((pt.x - ox) / size + 1e-6), row: Math.floor((pt.y - oy) / size + 1e-6) };
}

/** The squares between two points and what moving over them costs.
 *
 * `path` starts on the square the leg starts in and steps one square at a
 * time, diagonally where the line runs diagonally, so it shows the squares
 * the count charged for. Under 'manhattan' a diagonal step is two, so the
 * path turns a corner there. `before` is how many diagonals the route has
 * already made: under 'alternate' the one-two count runs on across a stop,
 * as it does across a turn in the games that use it. */
export function squareSteps(grid, from, to, rule, before = 0) {
  const a = squareAt(grid, from), b = squareAt(grid, to);
  const dx = b.col - a.col, dy = b.row - a.row;
  const n = Math.max(Math.abs(dx), Math.abs(dy));
  const path = [{ col: a.col, row: a.row }];
  let diagonals = 0;
  for (let i = 1; i <= n; i++) {
    const c = a.col + Math.round(dx * i / n), r = a.row + Math.round(dy * i / n);
    const last = path[path.length - 1];
    if (c !== last.col && r !== last.row) {
      diagonals++;
      if (rule === 'manhattan') path.push({ col: c, row: last.row });
    }
    path.push({ col: c, row: r });
  }
  const straight = n - diagonals;
  let cells;
  if (rule === 'manhattan') cells = Math.abs(dx) + Math.abs(dy);
  else if (rule === 'alternate') cells = straight + diagonals + Math.floor((before + diagonals) / 2) - Math.floor(before / 2);
  else cells = n;
  return { cells, diagonals, path };
}

function squareWords(cells, unit, perCell) {
  const squares = cells + (cells === 1 ? ' square' : ' squares');
  return unit === 'hex' ? squares : roundish(cells * perCell) + ' ' + unit + '  \u00b7  ' + squares;
}

/** A day's travel in map units, or 0 for none.
 *
 * The map's own figure (Map panel, `scale.dayTravel`) first, then a scale
 * bar's: a map whose scale bar already says what a day is should not need
 * telling twice before a route can be counted in days. */
export function travelPerDay(doc) {
  const own = Number(doc && doc.scale && doc.scale.dayTravel);
  if (own > 0) return own;
  for (const l of (doc && doc.layers) || []) {
    if (l.kind === 'frame' && Number(l.dayTravel) > 0) return Number(l.dayTravel);
  }
  return 0;
}

/** "1 day", "2.5 days", "half a day" -- days written as a person would say
 *  them, to one place below ten and whole above. */
export function daysText(days) {
  if (!(days > 0)) return '';
  if (days < 0.05) return 'under an hour\'s travel';
  const d = days >= 10 ? Math.round(days) : Math.round(days * 10) / 10;
  if (d === 0.5) return 'half a day';
  return d + (d === 1 ? ' day' : ' days');
}

/** Measure a route through several points: each leg as `measureBetween`
 *  measures it, added up.
 *
 * Summed leg by leg, not measured end to end, because that is what a route
 * is -- and on a hex grid it keeps the count honest: a dog-leg of 3 and 4
 * hexes is 7 hexes even where the ends are 5 apart. Zero-length legs (a
 * double click, or two clicks snapped to one corner) are dropped. */
export function measureRoute(doc, points) {
  const scale = (doc && doc.scale) || { unit: 'units', perCell: 1 };
  const unit = scale.unit || 'units';
  const perCell = scale.perCell || 1;
  const pts = [];
  for (const q of points || []) {
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(q.x - last.x, q.y - last.y) > 0.01) pts.push({ x: q.x, y: q.y });
  }
  const legs = [];
  let cells = 0, pixels = 0, hexRoute = false, squareRoute = false, path = null, diagonals = 0;
  for (let i = 1; i < pts.length; i++) {
    const r = measureBetween(doc, pts[i - 1], pts[i], { diagonals });
    cells += r.cells; pixels += r.pixels;
    if (r.square) {
      squareRoute = true;
      diagonals += r.diagonals;
      path = path ? path.concat(r.path.slice(1)) : r.path.slice();
    }
    if (r.hex) {
      hexRoute = true;
      // Each leg's line starts on the hex the last one ended on.
      path = path ? path.concat(r.path.slice(1)) : r.path.slice();
    }
    legs.push({ from: pts[i - 1], to: pts[i], cells: r.cells, upTo: cells,
                steps: r.square ? r.path.length - 1 : r.cells });
  }
  const distance = cells * perCell;
  // What the going costs: each hex entered at the price of its country, so
  // three hexes of forest at 2 are six hexes' worth of a day. The hex the
  // route starts in is not entered, and a joint between legs was entered once.
  // A step that follows a road costs its share of that price: a road
  // through the forest makes it quicker going, not clear country.
  let effort = cells, byRoad = 0, alongRoad = null;
  const costs = hexRoute ? terrainCosts(doc) : null;
  const roadCost = hexRoute ? roadCosts(doc) : null;
  if ((costs && costs.size) || (roadCost && roadCost.size)) {
    const grid = gridLayer(doc);
    const painted = costs.size ? hex.readHexes(grid, hex.hexLayer(doc, grid, null)) : new Map();
    const roads = roadCost.size ? roadHexes(doc, grid) : new Map();
    const price = (k) => {
      const key = path[k].q + ',' + path[k].r;
      const base = costs.get(painted.get(key)) || 1;
      const here = roads.get(key), before = roads.get(path[k - 1].q + ',' + path[k - 1].r);
      if (!here || !before) return [base, false];
      // Following a road means one road runs through both hexes; two roads
      // that merely cross neighbouring hexes are not a way between them.
      let f = 1;
      for (const [id, kind] of here) if (before.has(id)) f = Math.min(f, roadCost.get(kind) || 1);
      return [base * f, f < 1];
    };
    effort = 0;
    alongRoad = path.map(() => false);
    // Legs carry the running total, so a stop can say it too. The start hex
    // is not entered, and a joint between legs was entered once.
    let k = 1;
    for (const leg of legs) {
      for (let j = 0; j < leg.cells; j++, k++) {
        const [c, road] = price(k);
        effort += c;
        if (road) { alongRoad[k] = true; byRoad++; }
      }
      leg.effortUpTo = effort;
    }
  }
  // The same on a square grid that counts squares: each square entered at
  // the rule's price for the step, times what the square is marked as. Under
  // one-then-two a diagonal into marked ground is the book's flat one and a
  // half times its cost -- three squares for difficult, as Pathfinder's
  // core rules have it -- and is left out of the one-two count, rather than
  // costing two or four by turns.
  let roughSteps = 0, onDifficult = null;
  const rough = squareRoute ? difficultSquares(doc) : null;
  if (rough && rough.size) {
    const rule = diagonalRule(doc);
    effort = 0;
    onDifficult = path.map(() => false);
    let k = 1, d = 0;
    for (const leg of legs) {
      for (let j = 0; j < leg.steps; j++, k++) {
        const a = path[k - 1], b = path[k];
        const m = rough.get(b.col + ',' + b.row) || 1;
        let c = 1;
        if (a.col !== b.col && a.row !== b.row && rule === 'alternate') {
          if (m > 1) c = 1.5;
          else if (++d % 2 === 0) c = 2;
        }
        if (m > 1) { onDifficult[k] = true; roughSteps++; }
        effort += c * m;
      }
      leg.effortUpTo = effort;
    }
  }
  // How far the route goes up and down, square by square, over the map's
  // heights. A map measuring the straight line has no square path of its
  // own, so its legs are walked square by square for this alone: the ledge
  // a line crosses is climbed whichever way the distance is counted.
  let climb = 0, drop = 0;
  const heights = elevationSquares(doc);
  if (heights.size && pts.length > 1) {
    let walk = squareRoute ? path : null;
    if (!walk) {
      const grid = gridLayer(doc);
      walk = [];
      for (let i = 1; i < pts.length; i++) {
        const seg = squaresAlong(grid, pts[i - 1], pts[i]);
        walk = walk.length ? walk.concat(seg.slice(1)) : seg;
      }
    }
    for (let k = 1; k < walk.length; k++) {
      const d = (heights.get(walk[k].col + ',' + walk[k].row) || 0)
        - (heights.get(walk[k - 1].col + ',' + walk[k - 1].row) || 0);
      if (d > 0) climb += d; else drop -= d;
    }
  }
  const costed = Math.abs(effort - cells) > 1e-9;
  const words = (c) => {
    if (hexRoute) {
      const n = Math.round(c);
      const hexes = n + (n === 1 ? ' hex' : ' hexes');
      return unit === 'hex' ? hexes : roundish(n * perCell) + ' ' + unit + '  \u00b7  ' + hexes;
    }
    if (squareRoute) return squareWords(Math.round(c), unit, perCell);
    return roundish(c * perCell) + ' ' + unit;
  };
  const perDay = travelPerDay(doc);
  const days = perDay > 0 ? effort * perCell / perDay : 0;
  for (const leg of legs) leg.text = words(leg.upTo);
  return {
    hex: hexRoute, square: squareRoute, diagonals, cells, pixels, distance, legs, path, points: pts, perDay, days,
    text: words(cells), daysText: daysText(days),
    effort, costed,
    goingText: costed ? (squareRoute ? movementText(effort, unit, perCell) : goingText(effort)) : '',
    roughSteps, onDifficult,
    climb, drop, climbText: climbText(climb, drop, unit),
    byRoad, alongRoad, roadText: byRoad ? byRoad + (byRoad === 1 ? ' hex' : ' hexes') + ' by road' : '',
    plainDays: perDay > 0 ? distance / perDay : 0,
  };
}

/** The going on a hex map: what a hex of each painted texture costs to enter,
 *  in hexes of clear country. Kept on the scale with the day's travel, as
 *  `scale.terrainCost` -- texture id to cost -- and only for the textures
 *  that are not 1, which is what an unpainted hex and an unlisted texture
 *  cost. Read here and nowhere else, so the Measure tool, the Map panel and
 *  an extension cannot disagree about what a forest costs. */
export function terrainCosts(doc) {
  const out = new Map();
  const table = doc && doc.scale && doc.scale.terrainCost;
  if (!table || typeof table !== 'object') return out;
  for (const [tex, v] of Object.entries(table)) {
    const n = Number(v);
    if (n > 0 && n !== 1) out.set(tex, Math.min(TERRAIN_COST_MAX, Math.max(TERRAIN_COST_MIN, n)));
  }
  return out;
}

export const TERRAIN_COST_MIN = 0.25;
export const TERRAIN_COST_MAX = 10;

/** The path kinds a traveller can follow, and what the Map panel calls them. */
export const ROAD_KINDS = { road: 'Along a road', trail: 'Along a trail' };
export const ROAD_COST_MIN = 0.1;

/** What a hex costs when a route follows a road through it, as a share of
 *  its going: path kind to a number under 1, kept as `scale.roadCost`.
 *  Hexcrawl rules mostly halve it. Only the kinds in ROAD_KINDS, and only
 *  shares below 1 -- a road that slowed the going would not be a road. */
export function roadCosts(doc) {
  const out = new Map();
  const table = doc && doc.scale && doc.scale.roadCost;
  if (!table || typeof table !== 'object') return out;
  for (const [kind, v] of Object.entries(table)) {
    const n = Number(v);
    if (ROAD_KINDS[kind] && n > 0 && n < 1) out.set(kind, Math.max(ROAD_COST_MIN, n));
  }
  return out;
}

/** The hexes each road and trail runs through, as a Map of 'q,r' to a Map of
 *  path id to kind. Walked along the line as it is drawn (course.js), a
 *  few samples to a hex, so a road clipping the corner of a hex is in it.
 *  A hidden layer's roads are not on the map, so they are not counted. */
export function roadHexes(doc, grid) {
  const out = new Map();
  if (!grid || grid.type !== 'hex') return out;
  const step = Math.max(2, (Number(grid.size) || 64) / 8);
  for (const layer of (doc && doc.layers) || []) {
    if (layer.kind !== 'paths' || !layerVisible(doc, layer)) continue;
    for (const item of layer.ops || []) {
      if (!item || !ROAD_KINDS[item.style]) continue;
      const line = splineCourse(item, step);
      const mark = (pt) => {
        const h = hex.at(grid, pt), key = h.q + ',' + h.r;
        let m = out.get(key);
        if (!m) out.set(key, (m = new Map()));
        m.set(item.id || item, item.style);
      };
      for (let i = 0; i < line.length; i++) {
        mark(line[i]);
        // The spline's own samples can be a few hexes apart on a long
        // straight; this fills them in.
        if (i) {
          const a = line[i - 1], b = line[i];
          const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step);
          for (let j = 1; j < n; j++) mark({ x: a.x + (b.x - a.x) * j / n, y: a.y + (b.y - a.y) * j / n });
        }
      }
    }
  }
  return out;
}

/* ------------------------------------------------------ difficult terrain */

/* Rubble, undergrowth, a shallow stream: ground a battle map is moved over at
 * a cost. Foundry's terrain modules and printed battle maps mark it, and
 * the games price it much the same way -- a square of it costs double, and
 * the worst of it triple. Marked square by
 * square on a `difficult` layer, one op a square, and read here and nowhere
 * else, so the picture, the Measure tool and an extension agree. */
export const DIFFICULT_COSTS = { 2: 'Difficult (costs double)', 3: 'Very difficult (costs triple)' };
export const DIFFICULT_MARKS = { hatch: 'Hatching', triangles: 'Triangles', tint: 'Tint only' };

/** Every marked square on a square grid, as a Map of 'col,row' to its cost.
 *  Where two visible layers mark one square the dearer counts. Nothing on a
 *  hex grid (the hex paint's going is the price there) or with no grid. */
export function difficultSquares(doc) {
  const out = new Map();
  const grid = gridLayer(doc);
  if (!grid || grid.type !== 'square') return out;
  for (const layer of (doc && doc.layers) || []) {
    if (layer.kind !== 'difficult' || !layerVisible(doc, layer)) continue;
    for (const op of layer.ops || []) {
      if (!op || !Number.isInteger(op.col) || !Number.isInteger(op.row)) continue;
      const c = Number(op.cost);
      if (!(c > 1)) continue;
      const key = op.col + ',' + op.row;
      out.set(key, Math.max(out.get(key) || 1, Math.min(DIFFICULT_COST_MAX, c)));
    }
  }
  return out;
}

export const DIFFICULT_COST_MAX = 4;

/* ---------------------------------------------------------------- heights */

/* How high the ground stands, square by square: a dais, a ledge, a pit, the
 * shelves of a cave climbing away from the water. Foundry's height modules
 * (Terrain Height Tools, Elevated Vision) paint it a grid square at a time,
 * and a printed battle map shows it with a ledge line and hachures on the
 * side that falls away. Kept on an `elevation` layer, one op a square, in
 * the map's own units, and read here and nowhere else. */
export const HEIGHT_LIMIT = 1000;

/** Every square with a height on a square grid, as a Map of 'col,row' to
 *  its height in map units; a square not in it is at ground level, 0. Where
 *  two visible layers set one square the upper one wins, as it would if
 *  they were painted. Nothing on a hex grid or with no grid. */
export function elevationSquares(doc) {
  const out = new Map();
  const grid = gridLayer(doc);
  if (!grid || grid.type !== 'square') return out;
  for (const layer of (doc && doc.layers) || []) {
    if (layer.kind !== 'elevation' || !layerVisible(doc, layer)) continue;
    for (const op of layer.ops || []) {
      if (!op || !Number.isInteger(op.col) || !Number.isInteger(op.row)) continue;
      const h = Number(op.height);
      if (!Number.isFinite(h) || h === 0) continue;
      out.set(op.col + ',' + op.row, Math.max(-HEIGHT_LIMIT, Math.min(HEIGHT_LIMIT, h)));
    }
  }
  return out;
}

/** The squares a straight line passes through, in order, from the one it
 *  starts in. Sampled at an eighth of a square, which can clip the corner of
 *  a square the line only grazes -- a hair's width of ledge nobody walks. */
function squaresAlong(grid, a, b) {
  const size = (grid && grid.size) || 64;
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (size / 8)));
  const out = [];
  for (let i = 0; i <= n; i++) {
    const sq = squareAt(grid, { x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n });
    const last = out[out.length - 1];
    if (!last || last.col !== sq.col || last.row !== sq.row) out.push(sq);
  }
  return out;
}

/* Line of sight over the heights.
 *
 * Terrain Height Tools gives Foundry a line-of-sight ruler that turns red
 * where raised ground cuts it, and a GM with a dais and a pit on the table
 * asks the same thing every round: can the archer on the ledge see the
 * goblin in the pit? The sight line runs from an eye standing `eye` above
 * one square to an eye `eye` above the other, straight in three dimensions,
 * and any square between whose ground stands above that line stops it.
 * The walls stop it too, at any height, as they stop the light. Neither
 * end's own square can stop the line: a creature stands on its own ground. */

/** Every interval of a straight line, as [t0, t1] along it, that lies in a
 *  single square, with that square. Exact, unlike `squaresAlong`: a sight
 *  line that only grazes a corner of a ledge is not stopped by it, and a
 *  sampled walk would say it was. */
function squareSpans(grid, a, b) {
  const size = (grid && grid.size) || 64;
  const ox = (grid && grid.offsetX) || 0, oy = (grid && grid.offsetY) || 0;
  // A line lying along a grid line is between two squares, in neither: it
  // could be said to be in the squares either side, and taking one side only
  // would let the ledge on that side stop it and the one opposite not.
  const on = (p, q, o) => Math.abs(p - q) < 1e-9 && Math.abs((p - o) / size - Math.round((p - o) / size)) < 1e-9;
  if (on(a.x, b.x, ox) || on(a.y, b.y, oy)) return [];
  const ts = [0, 1];
  const cuts = (p, q, o) => {
    if (Math.abs(q - p) < 1e-9) return;
    const lo = Math.min(p, q), hi = Math.max(p, q);
    for (let k = Math.ceil((lo - o) / size); o + k * size <= hi; k++) {
      const t = (o + k * size - p) / (q - p);
      if (t > 0 && t < 1) ts.push(t);
    }
  };
  cuts(a.x, b.x, ox);
  cuts(a.y, b.y, oy);
  ts.sort((m, n) => m - n);
  const out = [];
  for (let i = 1; i < ts.length; i++) {
    const t0 = ts[i - 1], t1 = ts[i];
    // A span of no length is the line passing exactly through a corner.
    if (t1 - t0 < 1e-9) continue;
    const tm = (t0 + t1) / 2;
    const sq = { col: Math.floor((a.x + (b.x - a.x) * tm - ox) / size), row: Math.floor((a.y + (b.y - a.y) * tm - oy) / size) };
    out.push({ t0, t1, col: sq.col, row: sq.row });
  }
  return out;
}

/** Where along a->b (0..1) the segment crosses c->d, or -1. */
function crossAt(a, b, c, d) {
  const rx = b.x - a.x, ry = b.y - a.y, sx = d.x - c.x, sy = d.y - c.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-12) return -1;
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den;
  const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : -1;
}

/** An eye height as asked for, in map units. A blank box, a null from a
 *  saved file and nonsense all mean `fallback`, never a height of 0, which
 *  is a creature lying flat and would hide it behind a kerb. */
function eyeHeight(v, fallback) {
  if (v === null || v === undefined || v === '' || Number.isNaN(Number(v))) return fallback;
  return Math.max(0, Math.min(HEIGHT_LIMIT, Number(v)));
}

/** Whether an eye above `from` sees an eye above `to`.
 *
 * `eye` is in map units (default one cell's worth, which is a person on a
 * five-foot square); `eyeTo` is the far end's, when the two are not the
 * same height -- a halfling looking for a giant sees over a wall the giant
 * stands behind -- and is `eye` when not given. `walls` is a list of
 * { a, b } segments, as render.js's `wallSegments` gives them, which stop
 * the line at any height. Returns `clear`; where it is first stopped (`at`,
 * a point, and `t`); what stopped it (`by`: 'height' or 'wall', with
 * `square` and its `height` for the first); every square whose ground
 * stands above the line (`squares`, for drawing); the heights asked for at
 * each end (`eye`, `eyeTo`), the eyes' heights above the floor of the map
 * (`fromEye`, `toEye`); and `text`. */
export function sightBetween(doc, from, to, { eye, eyeTo, walls = [] } = {}) {
  const scale = (doc && doc.scale) || {};
  const unit = scale.unit || 'units';
  const perCell = Number(scale.perCell) > 0 ? Number(scale.perCell) : 1;
  const tall = eyeHeight(eye, perCell);
  const tallTo = eyeHeight(eyeTo, tall);
  // An end at infinity would walk grid lines for ever.
  if (![from.x, from.y, to.x, to.y].every(Number.isFinite)) {
    return { clear: true, t: 1, at: null, by: null, square: null, height: null, squares: [], eye: tall, eyeTo: tallTo, fromEye: tall, toEye: tallTo, text: 'In sight' };
  }
  const grid = gridLayer(doc);
  const heights = elevationSquares(doc);
  const ground = (sq) => heights.get(sq.col + ',' + sq.row) || 0;
  const startSq = heights.size ? squareAt(grid, from) : null, endSq = heights.size ? squareAt(grid, to) : null;
  const za = (startSq ? ground(startSq) : 0) + tall, zb = (endSq ? ground(endSq) : 0) + tallTo;
  let first = null;
  const squares = [];
  if (heights.size && Math.hypot(to.x - from.x, to.y - from.y) > 0.01) {
    for (const span of squareSpans(grid, from, to)) {
      if ((span.col === startSq.col && span.row === startSq.row) || (span.col === endSq.col && span.row === endSq.row)) continue;
      const h = heights.get(span.col + ',' + span.row) || 0;
      const z0 = za + (zb - za) * span.t0, z1 = za + (zb - za) * span.t1;
      // The line is straight across a square, so its lowest point there is at
      // one edge. Ground level with the line only grazes it.
      if (h <= Math.min(z0, z1) + 1e-9) continue;
      squares.push({ col: span.col, row: span.row, height: h });
      const t = z0 < h ? span.t0 : span.t0 + (span.t1 - span.t0) * (z0 - h) / (z0 - z1);
      if (!first || t < first.t) first = { t, by: 'height', square: { col: span.col, row: span.row }, height: h };
    }
  }
  for (const w of walls || []) {
    if (!w || !w.a || !w.b) continue;
    const t = crossAt(from, to, w.a, w.b);
    if (t >= 0 && (!first || t < first.t)) first = { t, by: 'wall' };
  }
  const u = ' ' + unit;
  let text = 'In sight';
  if (first && first.by === 'wall') text = 'Out of sight: a wall in the way';
  else if (first) text = 'Out of sight: ground at ' + roundish(first.height) + u + ' in the way';
  return {
    clear: !first,
    t: first ? first.t : 1,
    at: first ? { x: from.x + (to.x - from.x) * first.t, y: from.y + (to.y - from.y) * first.t } : null,
    by: first ? first.by : null,
    square: first && first.square ? first.square : null,
    height: first && first.by === 'height' ? first.height : null,
    squares, eye: tall, eyeTo: tallTo, fromEye: za, toEye: zb, text,
  };
}

/* Cover, by the four-corner rule.
 *
 * A line of sight says whether a creature can be seen at all; the question
 * asked every round after it is how much of it can be hit. The fifth
 * edition DMG's rule for a grid: the attacker picks a corner of its square
 * and draws a line to each corner of the target's; one or two of the four
 * blocked is half cover, three is three-quarters. The DMG makes four
 * three-quarters too when the attack can still get through (an arrow slit),
 * and total cover a matter of the target being wholly hidden; a map's walls
 * are lines, with no slit to draw, so four here is total, as Simple Cover
 * 5e reads it. Foundry's cover modules (Simbul's "Four Corner" mode, Simple
 * Cover 5e) take the attacker corner that leaves the target the least
 * cover, as a player choosing would, and so does this. Each line is a sight line, so
 * the walls and the heights stop it exactly as they stop `sightBetween`. */

/** The grades, in order of how much they protect: the label, the bonus to
 *  AC and Dexterity saves, and the most blocked lines that grade allows. */
export const COVER_GRADES = [
  { id: 'none', label: 'No cover', bonus: 0, upTo: 0 },
  { id: 'half', label: 'Half cover', bonus: 2, upTo: 2 },
  { id: 'three-quarters', label: 'Three-quarters cover', bonus: 5, upTo: 3 },
  { id: 'total', label: 'Total cover', bonus: null, upTo: 4 },
];

/** How far inside its own square a corner is taken from, as a share of the
 *  square. On the corner itself a line would lie along a wall that runs on
 *  the grid line -- the edge of the target's own square, say -- and whether
 *  that counts as crossing it would be decided by rounding, not by the map. */
const CORNER_INSET = 0.02;

/** The cover a creature in the square `to` is in has from one in the square
 *  `from` is in, on a square grid.
 *
 * Takes the same `{ eye, eyeTo, walls }` as `sightBetween`, the eyes now at
 * the corners. Returns `grade` (one of COVER_GRADES' ids), `label`, `bonus`
 * (null for total), `blocked` (0..4, from the best corner), the attacker's
 * chosen `corner` (a point), `lines` (four of { a, b, clear, at, by }), both
 * squares (`fromSquare`, `toSquare`), `corners` (how many attacker corners
 * give that same count, so a table can see whether it was a choice) and
 * `text`. Null on a hex grid or with no grid, where the rule has no corners,
 * and for one square to itself. */
export function coverBetween(doc, from, to, { eye, eyeTo, walls = [] } = {}) {
  const grid = gridLayer(doc);
  if (!grid || grid.type !== 'square') return null;
  if (![from.x, from.y, to.x, to.y].every(Number.isFinite)) return null;
  const sa = squareAt(grid, from), sb = squareAt(grid, to);
  if (sa.col === sb.col && sa.row === sb.row) return null;
  const size = grid.size || 64, ox = grid.offsetX || 0, oy = grid.offsetY || 0;
  const inset = size * CORNER_INSET;
  const cornersOf = (sq) => {
    const x0 = ox + sq.col * size, y0 = oy + sq.row * size;
    return [[0, 0], [1, 0], [1, 1], [0, 1]].map(([i, j]) => ({
      x: x0 + i * size + (i ? -inset : inset), y: y0 + j * size + (j ? -inset : inset),
    }));
  };
  const targets = cornersOf(sb);
  const mid = { x: ox + (sb.col + 0.5) * size, y: oy + (sb.row + 0.5) * size };
  const tried = cornersOf(sa).map((c) => {
    const lines = targets.map((t) => {
      const s = sightBetween(doc, c, t, { eye, eyeTo, walls });
      return { a: c, b: t, clear: s.clear, at: s.at, by: s.by };
    });
    return { corner: c, lines, blocked: lines.filter((l) => !l.clear).length, near: Math.hypot(c.x - mid.x, c.y - mid.y) };
  });
  const least = Math.min(...tried.map((k) => k.blocked));
  const ties = tried.filter((k) => k.blocked === least).length;
  // Of the corners that leave the least cover, the one nearer the target:
  // the one a player would point at, and whose lines read best on screen.
  const best = tried.filter((k) => k.blocked === least).sort((p, q) => p.near - q.near)[0];
  const grade = COVER_GRADES.find((g) => best.blocked <= g.upTo);
  const text = grade.label + (grade.bonus ? ' (+' + grade.bonus + ' AC)' : grade.id === 'total' ? ' (cannot be targeted)' : '')
    + '  \u00b7  ' + best.blocked + ' of 4 lines blocked';
  return {
    grade: grade.id, label: grade.label, bonus: grade.bonus, blocked: best.blocked,
    corner: best.corner, lines: best.lines, corners: ties,
    fromSquare: sa, toSquare: sb, text,
  };
}

/** "climbs 10 ft, drops 5 ft", or nothing for a route on the level. */
export function climbText(climb, drop, unit) {
  const u = ' ' + (unit || 'units');
  const parts = [];
  if (climb > 1e-9) parts.push('climbs ' + roundish(climb) + u);
  if (drop > 1e-9) parts.push('drops ' + roundish(drop) + u);
  return parts.join(', ');
}

/** "moving costs 50 ft", a square route's price in the map's units. */
export function movementText(effort, unit, perCell) {
  // Not rounded to whole squares: a diagonal into triple ground is four and
  // a half, and saying five would be a price the rules never asked.
  const n = roundish(effort);
  if (unit === 'hex') return 'moving costs ' + n + (n === 1 ? ' square' : ' squares');
  return 'moving costs ' + roundish(effort * (perCell || 1)) + ' ' + (unit || 'units');
}

/** "going as 9 hexes", the route's length in hexes of clear country. */
export function goingText(effort) {
  const n = effort >= 10 ? Math.round(effort) : Math.round(effort * 10) / 10;
  return 'going as ' + n + (n === 1 ? ' hex' : ' hexes');
}

export function findLayer(doc, id) {
  return doc.layers.find((l) => l.id === id) || null;
}

export function layerIndex(doc, id) {
  return doc.layers.findIndex((l) => l.id === id);
}

/** Layers are listed top-first in the panel but drawn bottom-first. */
export function drawOrder(doc) {
  return doc.layers;
}

export function paintableLayers(doc) {
  return doc.layers.filter((l) => kindOf(l).paint);
}

/** Asset ids referenced anywhere in the document, so they can be preloaded. */
export function referencedAssets(doc) {
  const ids = new Set();
  for (const layer of doc.layers) {
    if (layer.texture) ids.add(layer.texture);
    for (const op of layer.ops || []) {
      if (op.tex) ids.add(op.tex);
      if (op.asset) ids.add(op.asset);
    }
  }
  return Array.from(ids);
}

export function serialise(doc) {
  return JSON.parse(JSON.stringify(doc));
}


/* ------------------------------------------------------------------- notes */

/* A note is a numbered pin with a title and a body: "3. The drowned chapel --
   the bell still rings at low tide." The number is not stored. It is the
   note's place in its layer, so there is nothing to renumber when one is
   deleted and nothing that can disagree with the order the key is written in.
   Each notes layer counts from 1, which keeps a layer's pins drawable from
   that layer alone; a map with two (the GM's and the players', say) gets a
   heading per layer in the key. */

export const NOTE_DEFAULTS = { color: '#8a3b3b', pinSize: 44 };

/** Every note the key should list: visible layers only, in stack order
 *  bottom-first, each with its number. The same rule the picture uses, so a
 *  hidden layer's pins are neither drawn nor keyed. */
export function noteKey(doc) {
  const out = [];
  for (const layer of doc.layers) {
    if (layer.kind !== 'notes' || !layerVisible(doc, layer)) continue;
    const entries = (layer.ops || []).map((item, i) => ({
      n: i + 1,
      title: String(item.title || '').trim() || 'Note ' + (i + 1),
      body: String(item.body || '').trim(),
      color: item.color || NOTE_DEFAULTS.color,
    }));
    if (entries.length) out.push({ name: layer.name || 'Notes', entries });
  }
  return out;
}

/** The key as Markdown: readable as it stands, and a heading per note so a
 *  table of contents falls out of any renderer. */
export function keyMarkdown(doc) {
  const sections = noteKey(doc);
  const lines = ['# ' + (doc.name || 'Map'), ''];
  for (const section of sections) {
    if (sections.length > 1) lines.push('## ' + section.name, '');
    for (const e of section.entries) {
      lines.push((sections.length > 1 ? '### ' : '## ') + e.n + '. ' + e.title, '');
      if (e.body) lines.push(e.body, '');
    }
  }
  return lines.join('\n').replace(/\n+$/, '') + '\n';
}

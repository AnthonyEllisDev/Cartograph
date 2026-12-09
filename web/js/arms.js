/* Coats of arms for regions.
 *
 * Azgaar's generator gives every state and town a coat of arms, and the
 * hand-drawn map makers leave it to asset packs bought from someone else,
 * whose licence has to be taken on trust. Here a coat of arms is a handful of
 * words in the map file -- a field, perhaps a division, an ordinary, a charge
 * -- and the shield is drawn from them in code, the way every other piece of
 * Cartograph's art is. So a map's heraldry is readable in project.json, costs
 * a few dozen bytes a region, and is as much the map's owner's as the map is.
 *
 * Everything read from a file goes through normaliseArms() before it is drawn:
 * a tincture becomes a fill colour, and only the table below may supply one. */

import { el, modal, rng } from './util.js';


/* ----------------------------------------------------------------- tables */

// Muted a little from the pure heraldic colours, so a shield sits on parchment
// rather than shouting from it.
export const TINCTURES = {
  or:      { label: 'Or (gold)',        colour: '#dcb043', metal: true },
  argent:  { label: 'Argent (silver)',  colour: '#efeadc', metal: true },
  gules:   { label: 'Gules (red)',      colour: '#b0372c', metal: false },
  azure:   { label: 'Azure (blue)',     colour: '#2d5896', metal: false },
  vert:    { label: 'Vert (green)',     colour: '#3b7838', metal: false },
  purpure: { label: 'Purpure (purple)', colour: '#6c3d7c', metal: false },
  sable:   { label: 'Sable (black)',    colour: '#2a2622', metal: false },
};
const METALS = ['or', 'argent'];
const COLOURS = ['gules', 'azure', 'vert', 'purpure', 'sable'];

export const SHIELDS = {
  heater:  { label: 'Heater' },
  spanish: { label: 'Round-based' },
  french:  { label: 'Square, pointed' },
  round:   { label: 'Round' },
  lozenge: { label: 'Lozenge' },
};

export const DIVISIONS = {
  none:         { label: 'Plain' },
  pale:         { label: 'Per pale',          blazon: 'Per pale' },
  fess:         { label: 'Per fess',          blazon: 'Per fess' },
  bend:         { label: 'Per bend',          blazon: 'Per bend' },
  bendSinister: { label: 'Per bend sinister', blazon: 'Per bend sinister' },
  quarterly:    { label: 'Quarterly',         blazon: 'Quarterly' },
  chevron:      { label: 'Per chevron',       blazon: 'Per chevron' },
  saltire:      { label: 'Per saltire',       blazon: 'Per saltire' },
};

// `counts` are the numbers of charges that have somewhere to go with this
// ordinary. On a band ordinary one charge sits on the band; more sit beside
// it, which is what "between" means in a blazon.
export const ORDINARIES = {
  none:         { label: 'None',          counts: [1, 2, 3, 4] },
  chief:        { label: 'Chief',         counts: [1, 2, 3] },
  fess:         { label: 'Fess',          counts: [1, 2, 3, 4], band: true },
  pale:         { label: 'Pale',          counts: [1, 2, 4], band: true },
  bend:         { label: 'Bend',          counts: [1, 2], band: true },
  bendSinister: { label: 'Bend sinister', counts: [1, 2], band: true },
  chevron:      { label: 'Chevron',       counts: [1, 3], band: true },
  cross:        { label: 'Cross',         counts: [1, 4], band: true },
  saltire:      { label: 'Saltire',       counts: [1, 4], band: true },
  pile:         { label: 'Pile',          counts: [1, 2], band: true },
  bordure:      { label: 'Bordure',       counts: [1, 2, 3, 4] },
};

export const CHARGES = {
  none:     { label: 'None' },
  mullet:   { label: 'Star (mullet)',   one: 'a mullet',            many: 'mullets' },
  crescent: { label: 'Crescent',        one: 'a crescent',          many: 'crescents' },
  roundel:  { label: 'Roundel',         one: 'a roundel',           many: 'roundels' },
  annulet:  { label: 'Ring (annulet)',  one: 'an annulet',          many: 'annulets' },
  lozenge:  { label: 'Lozenge',         one: 'a lozenge',           many: 'lozenges' },
  cross:    { label: 'Cross pattee',    one: 'a cross pattee',      many: 'crosses pattee' },
  tower:    { label: 'Tower',           one: 'a tower',             many: 'towers' },
  crown:    { label: 'Crown',           one: 'a crown',             many: 'crowns' },
  sun:      { label: 'Sun',             one: 'a sun in splendour',  many: 'suns in splendour' },
  tree:     { label: 'Tree',            one: 'a tree',              many: 'trees' },
};

const NUMBER_WORDS = ['', 'a', 'two', 'three', 'four'];

export const ARMS_DEFAULTS = { shield: 'heater', size: 72 };


/* ------------------------------------------------------------- the record */

const pick = (table, v, fallback) => (Object.prototype.hasOwnProperty.call(table, v) ? v : fallback);

/** The nearest number of charges this ordinary has room for. */
function fitCount(ordinary, n) {
  const counts = ORDINARIES[ordinary].counts;
  let best = counts[0];
  for (const c of counts) if (Math.abs(c - n) < Math.abs(best - n)) best = c;
  return best;
}

/** A coat of arms as the renderer may trust it, from whatever a file held.
 *  Null for anything that is not one, so a stray value draws no shield
 *  rather than a broken one. */
export function normaliseArms(a) {
  if (!a || typeof a !== 'object') return null;
  const field = pick(TINCTURES, a.field, 'azure');
  const ordinary = pick(ORDINARIES, a.ordinary, 'none');
  const charge = pick(CHARGES, a.charge, 'none');
  return {
    field,
    division: pick(DIVISIONS, a.division, 'none'),
    field2: pick(TINCTURES, a.field2, contrast(field)),
    ordinary,
    ordinaryTincture: pick(TINCTURES, a.ordinaryTincture, contrast(field)),
    charge,
    chargeTincture: pick(TINCTURES, a.chargeTincture, contrast(field)),
    count: fitCount(ordinary, Number(a.count) || 1),
  };
}

/** The first tincture of the other class: a metal for a colour and a colour
 *  for a metal, which is the rule of tincture at its plainest. */
function contrast(t) { return TINCTURES[t] && TINCTURES[t].metal ? 'gules' : 'or'; }


/* -------------------------------------------------------------- generator */

/**
 * A coat of arms from a seed, keeping the rule of tincture: metal is not put
 * on metal nor colour on colour, so every charge can be told from what it
 * lies on at the size of a map symbol. The same seed always gives the same
 * arms. `avoid` is a set of blazons already on the map; a repeat is redrawn.
 */
export function randomArms(seed, avoid = null) {
  let out = null;
  for (let attempt = 0; attempt < 24; attempt++) {
    out = drawLots(rng((seed >>> 0) + attempt * 7919));
    if (!avoid || !avoid.has(blazon(out))) break;
  }
  return out;
}

function drawLots(r) {
  const any = (list) => list[Math.floor(r() * list.length) % list.length];
  const other = (t) => (TINCTURES[t].metal ? any(COLOURS) : any(METALS));
  const fieldIsMetal = r() < 0.4;
  const field = fieldIsMetal ? any(METALS) : any(COLOURS);
  const a = { field, division: 'none', field2: other(field), ordinary: 'none',
              ordinaryTincture: other(field), charge: 'none', chargeTincture: other(field), count: 1 };

  if (r() < 0.3) {
    a.division = any(Object.keys(DIVISIONS).filter((d) => d !== 'none'));
    // A divided field is busy already: a bordure at most, and a charge only
    // now and then, in a tincture that is neither half.
    if (r() < 0.25) {
      a.ordinary = 'bordure';
      a.ordinaryTincture = any(Object.keys(TINCTURES).filter((t) => t !== a.field && t !== a.field2));
    }
    if (r() < 0.35) {
      a.charge = any(Object.keys(CHARGES).filter((c) => c !== 'none'));
      a.chargeTincture = any(Object.keys(TINCTURES).filter((t) => t !== a.field && t !== a.field2
                                                                && t !== a.ordinaryTincture));
      a.count = 1;
    }
    return a;
  }

  if (r() < 0.55) a.ordinary = any(Object.keys(ORDINARIES).filter((o) => o !== 'none'));
  // A plain field with nothing on it is a real coat, but a map full of them
  // says nothing, so a field with no ordinary always gets a charge.
  if (a.ordinary === 'none' || r() < 0.65) {
    a.charge = any(Object.keys(CHARGES).filter((c) => c !== 'none'));
    const counts = ORDINARIES[a.ordinary].counts;
    a.count = a.ordinary === 'none'
      ? any([1, 1, 1, 2, 3, 3, 3, 4]) : any(counts);
    const onBand = ORDINARIES[a.ordinary].band && a.count === 1;
    a.chargeTincture = onBand ? other(a.ordinaryTincture) : other(field);
    // Two metals or two colours side by side are allowed, but the same one
    // twice is not: a gold charge on a gold chief is invisible.
    if (a.chargeTincture === a.ordinaryTincture && a.ordinary !== 'none' && !onBand) {
      a.chargeTincture = TINCTURES[field].metal
        ? any(COLOURS.filter((t) => t !== a.ordinaryTincture))
        : any(METALS.filter((t) => t !== a.ordinaryTincture));
    }
  }
  return a;
}


/* ----------------------------------------------------------------- blazon */

const tinctureWord = (t) => (t === 'or' ? 'Or' : t);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** The coat in words, the way a herald would write it: "Azure, a bend Or
 *  between two mullets argent". Shown under the preview, and what tells two
 *  coats apart when the generator is avoiding repeats. */
export function blazon(raw) {
  const a = normaliseArms(raw);
  if (!a) return '';
  let s = a.division === 'none'
    ? cap(tinctureWord(a.field))
    : DIVISIONS[a.division].blazon + ' ' + tinctureWord(a.field) + ' and ' + tinctureWord(a.field2);
  const ord = ORDINARIES[a.ordinary];
  const ordWords = a.ordinary === 'none' ? '' : (a.ordinary === 'bordure' ? 'a bordure ' : 'a '
    + ord.label.toLowerCase() + ' ') + tinctureWord(a.ordinaryTincture);
  const ch = CHARGES[a.charge];
  const chWords = a.charge === 'none' ? ''
    : (a.count === 1 ? ch.one : NUMBER_WORDS[a.count] + ' ' + ch.many) + ' ' + tinctureWord(a.chargeTincture);

  if (a.ordinary === 'none') return s + (chWords ? ', ' + chWords : '');
  if (a.ordinary === 'bordure') return s + (chWords ? ', ' + chWords : '') + ', within ' + ordWords;
  if (a.ordinary === 'chief') return s + (chWords ? ', ' + chWords : '') + ', ' + ordWords;
  if (!chWords) return s + ', ' + ordWords;
  if (a.count === 1) return s + ', on ' + ordWords + ' ' + chWords;
  return s + ', ' + ordWords + ' between ' + chWords;
}


/* ---------------------------------------------------------------- shields */

/* Every shield is drawn in its own units: one wide and 1.2 high, centred on
 * the origin. drawArms scales that to the size asked for. */

function shieldPath(ctx, shape) {
  ctx.beginPath();
  switch (shape) {
    case 'round':
      ctx.arc(0, 0, 0.5, 0, Math.PI * 2);
      break;
    case 'lozenge':
      ctx.moveTo(0, -0.6); ctx.lineTo(0.5, 0); ctx.lineTo(0, 0.6); ctx.lineTo(-0.5, 0);
      break;
    case 'spanish':
      ctx.moveTo(-0.5, -0.6); ctx.lineTo(0.5, -0.6); ctx.lineTo(0.5, 0.1);
      ctx.arc(0, 0.1, 0.5, 0, Math.PI);
      break;
    case 'french':
      ctx.moveTo(-0.5, -0.6); ctx.lineTo(0.5, -0.6); ctx.lineTo(0.5, 0.38);
      ctx.quadraticCurveTo(0.5, 0.5, 0.14, 0.52);
      ctx.quadraticCurveTo(0.04, 0.53, 0, 0.6);
      ctx.quadraticCurveTo(-0.04, 0.53, -0.14, 0.52);
      ctx.quadraticCurveTo(-0.5, 0.5, -0.5, 0.38);
      break;
    default:   // heater
      ctx.moveTo(-0.5, -0.6); ctx.lineTo(0.5, -0.6); ctx.lineTo(0.5, 0);
      ctx.quadraticCurveTo(0.5, 0.38, 0, 0.6);
      ctx.quadraticCurveTo(-0.5, 0.38, -0.5, 0);
  }
  ctx.closePath();
}

// The lozenge and the roundel have less room in their corners than a heater,
// so what stands on them is drawn closer in and a little smaller.
const SHIELD_FIT = {
  heater: { x: 1, y: 1, s: 1 }, spanish: { x: 1, y: 1, s: 1 }, french: { x: 1, y: 1, s: 1 },
  round: { x: 0.92, y: 0.85, s: 0.92 }, lozenge: { x: 0.7, y: 0.75, s: 0.78 },
};


/* -------------------------------------------------------------- divisions */

function poly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
}

// The second half of each division, overdrawn well past the shield's edge:
// the shield is the clip, and a polygon stopping exactly on its corner leaves
// a hairline of the first tincture showing along the edge.
const DIVISION_SHAPES = {
  pale:         [0, -1, 1, -1, 1, 1, 0, 1],
  fess:         [-1, -0.05, 1, -0.05, 1, 1, -1, 1],
  bend:         [-1, -1.2, 1, 1.2, -1, 1.2],
  bendSinister: [1, -1.2, -1, 1.2, 1, 1.2],
  chevron:      [-1, 0.95, 0, -0.15, 1, 0.95, 1, 1.2, -1, 1.2],
};

function drawDivision(ctx, a) {
  ctx.fillStyle = TINCTURES[a.field2].colour;
  if (a.division === 'quarterly') {
    ctx.fillRect(0, -1, 1, 0.95);
    ctx.fillRect(-1, -0.05, 1, 1.2);
  } else if (a.division === 'saltire') {
    poly(ctx, [-1, -1.05, 1, -1.05, 0, -0.05]); ctx.fill();
    poly(ctx, [-1, 0.95, 1, 0.95, 0, -0.05]); ctx.fill();
  } else if (DIVISION_SHAPES[a.division]) {
    poly(ctx, DIVISION_SHAPES[a.division]); ctx.fill();
  }
}


/* ------------------------------------------------------------- ordinaries */

const BAND = 0.24;

function ordinaryPath(ctx, ordinary, shape) {
  switch (ordinary) {
    case 'chief': ctx.beginPath(); ctx.rect(-1, -1, 2, 0.68); return 'fill';
    case 'fess':  ctx.beginPath(); ctx.rect(-1, -0.05 - BAND / 2, 2, BAND); return 'fill';
    case 'pale':  ctx.beginPath(); ctx.rect(-BAND / 2, -1, BAND, 2); return 'fill';
    case 'cross':
      ctx.beginPath(); ctx.rect(-1, -0.05 - BAND / 2, 2, BAND); ctx.rect(-BAND / 2, -1, BAND, 2);
      return 'fill-nonzero';
    case 'bend':         ctx.beginPath(); ctx.moveTo(-0.8, -0.96); ctx.lineTo(0.8, 0.96); return 'stroke';
    case 'bendSinister': ctx.beginPath(); ctx.moveTo(0.8, -0.96); ctx.lineTo(-0.8, 0.96); return 'stroke';
    case 'saltire':
      ctx.beginPath(); ctx.moveTo(-0.8, -1.01); ctx.lineTo(0.8, 0.91);
      ctx.moveTo(0.8, -1.01); ctx.lineTo(-0.8, 0.91);
      return 'stroke';
    case 'chevron':
      ctx.beginPath(); ctx.moveTo(-0.75, 0.62); ctx.lineTo(0, -0.1); ctx.lineTo(0.75, 0.62);
      return 'stroke';
    case 'pile': poly(ctx, [-0.27, -1, 0.27, -1, 0, 0.36]); return 'fill';
    case 'bordure': shieldPath(ctx, shape); return 'border';
    default: return null;
  }
}

function drawOrdinary(ctx, a, shape, line) {
  const how = ordinaryPath(ctx, a.ordinary, shape);
  if (!how) return;
  ctx.fillStyle = ctx.strokeStyle = TINCTURES[a.ordinaryTincture].colour;
  if (how === 'stroke') {
    ctx.lineWidth = BAND; ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
    ctx.stroke();
    return;
  }
  if (how === 'border') {
    // Twice the width, half of it clipped away outside the shield.
    ctx.lineWidth = 0.2; ctx.lineJoin = 'round';
    ctx.stroke();
    return;
  }
  ctx.fill();
  // A chief and a pile end on a line across the field that wants marking, or
  // a gold chief on a silver field has no edge at all.
  if (a.ordinary === 'chief') {
    ctx.beginPath(); ctx.moveTo(-1, -0.32); ctx.lineTo(1, -0.32);
    ctx.strokeStyle = 'rgba(30,22,14,.55)'; ctx.lineWidth = line * 0.6; ctx.stroke();
  }
}


/* ---------------------------------------------------------------- charges */

/* Each charge is drawn about the origin in a box one unit across, then
 * scaled to its slot. A path that needs holes cut fills even-odd. */

function star(ctx, points, outer, inner, turn = -Math.PI / 2) {
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? inner : outer;
    const t = turn + (i * Math.PI) / points;
    const x = Math.cos(t) * r, y = Math.sin(t) * r;
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  }
  ctx.closePath();
}

/** A crescent, horns up: the outer circle's lower arc back along the inner
 *  circle's, between the two points where they cross. */
function crescent(ctx) {
  const r1 = 0.47, r2 = 0.4, d = 0.15;          // inner circle centred d above
  const y = (r2 * r2 - r1 * r1 - d * d) / (2 * d);
  const x = Math.sqrt(Math.max(0, r1 * r1 - y * y));
  const a1 = Math.atan2(y, x), a2 = Math.atan2(y, -x);
  const b1 = Math.atan2(y + d, -x), b2 = Math.atan2(y + d, x);
  ctx.beginPath();
  ctx.arc(0, 0.04, r1, a1, a2, false);
  ctx.arc(0, 0.04 - d, r2, b1, b2, true);
  ctx.closePath();
}

const CHARGE_PATHS = {
  mullet(ctx) { ctx.beginPath(); star(ctx, 5, 0.5, 0.2); return 'nonzero'; },
  crescent(ctx) { crescent(ctx); return 'nonzero'; },
  roundel(ctx) { ctx.beginPath(); ctx.arc(0, 0, 0.42, 0, Math.PI * 2); return 'nonzero'; },
  annulet(ctx) {
    ctx.beginPath(); ctx.arc(0, 0, 0.44, 0, Math.PI * 2);
    ctx.moveTo(0.27, 0); ctx.arc(0, 0, 0.27, 0, Math.PI * 2, true);
    return 'evenodd';
  },
  lozenge(ctx) { poly(ctx, [0, -0.5, 0.32, 0, 0, 0.5, -0.32, 0]); return 'nonzero'; },
  cross(ctx) {
    // Four arms flaring from a narrow middle to a wide end.
    ctx.beginPath();
    const n = 0.08, w = 0.24, L = 0.47;
    const arm = [[-w, -L], [w, -L], [n, -n]];
    for (let q = 0; q < 4; q++) {
      const c = Math.cos(q * Math.PI / 2), s = Math.sin(q * Math.PI / 2);
      for (const [px, py] of arm) {
        const x = px * c - py * s, y = px * s + py * c;
        if (q === 0 && px === -w) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
    }
    ctx.closePath();
    return 'nonzero';
  },
  tower(ctx) {
    ctx.beginPath();
    ctx.moveTo(-0.3, 0.48); ctx.lineTo(-0.3, -0.25);
    // Three merlons along the top.
    const top = -0.45, notch = -0.32;
    ctx.lineTo(-0.36, -0.25); ctx.lineTo(-0.36, top); ctx.lineTo(-0.2, top); ctx.lineTo(-0.2, notch);
    ctx.lineTo(-0.08, notch); ctx.lineTo(-0.08, top); ctx.lineTo(0.08, top); ctx.lineTo(0.08, notch);
    ctx.lineTo(0.2, notch); ctx.lineTo(0.2, top); ctx.lineTo(0.36, top); ctx.lineTo(0.36, -0.25);
    ctx.lineTo(0.3, -0.25); ctx.lineTo(0.3, 0.48); ctx.closePath();
    // The doorway, cut through so the field shows: that is how it is drawn
    // in a roll of arms, and it keeps the tower from reading as a block.
    ctx.moveTo(0.1, 0.48); ctx.lineTo(0.1, 0.24); ctx.arc(0, 0.24, 0.1, 0, Math.PI, true);
    ctx.lineTo(-0.1, 0.48); ctx.closePath();
    return 'evenodd';
  },
  crown(ctx) {
    ctx.beginPath();
    ctx.moveTo(-0.45, 0.32); ctx.lineTo(-0.45, -0.22); ctx.lineTo(-0.25, 0.0); ctx.lineTo(0, -0.34);
    ctx.lineTo(0.25, 0.0); ctx.lineTo(0.45, -0.22); ctx.lineTo(0.45, 0.32); ctx.closePath();
    for (const [x, y] of [[-0.45, -0.28], [0, -0.4], [0.45, -0.28]]) {
      ctx.moveTo(x + 0.08, y); ctx.arc(x, y, 0.08, 0, Math.PI * 2);
    }
    return 'nonzero';
  },
  sun(ctx) {
    ctx.beginPath(); star(ctx, 12, 0.5, 0.3, 0);
    ctx.moveTo(0.24, 0); ctx.arc(0, 0, 0.24, 0, Math.PI * 2);
    return 'nonzero';
  },
  tree(ctx) {
    ctx.beginPath();
    ctx.rect(-0.06, 0.05, 0.12, 0.43);
    ctx.moveTo(-0.24, 0.48); ctx.lineTo(0.24, 0.48); ctx.lineTo(0.24, 0.42); ctx.lineTo(-0.24, 0.42);
    for (const [x, y, r] of [[0, -0.22, 0.25], [-0.2, -0.02, 0.2], [0.2, -0.02, 0.2], [0, 0.02, 0.2]]) {
      ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    return 'nonzero';
  },
};

// Where the charges go, [x, y, size] in shield units, by ordinary and count.
const SLOTS = {
  none: {
    1: [[0, -0.04, 0.56]],
    2: [[0, -0.28, 0.34], [0, 0.18, 0.34]],
    3: [[-0.2, -0.24, 0.3], [0.2, -0.24, 0.3], [0, 0.17, 0.3]],
    4: [[-0.2, -0.27, 0.27], [0.2, -0.27, 0.27], [-0.2, 0.08, 0.27], [0.2, 0.08, 0.27]],
  },
  bordure: {
    1: [[0, -0.04, 0.44]],
    2: [[0, -0.24, 0.28], [0, 0.14, 0.28]],
    3: [[-0.16, -0.2, 0.24], [0.16, -0.2, 0.24], [0, 0.13, 0.24]],
    4: [[-0.16, -0.22, 0.22], [0.16, -0.22, 0.22], [-0.16, 0.06, 0.22], [0.16, 0.06, 0.22]],
  },
  chief: {
    1: [[0, 0.08, 0.44]],
    2: [[-0.2, 0.02, 0.3], [0.2, 0.02, 0.3]],
    3: [[-0.21, -0.07, 0.26], [0.21, -0.07, 0.26], [0, 0.27, 0.26]],
  },
  fess: {
    1: [[0, -0.05, 0.2]],
    2: [[0, -0.38, 0.26], [0, 0.3, 0.26]],
    3: [[-0.2, -0.38, 0.24], [0.2, -0.38, 0.24], [0, 0.3, 0.26]],
    4: [[-0.2, -0.38, 0.24], [0.2, -0.38, 0.24], [-0.15, 0.25, 0.22], [0.15, 0.25, 0.22]],
  },
  pale: {
    1: [[0, -0.05, 0.2]],
    2: [[-0.3, -0.12, 0.26], [0.3, -0.12, 0.26]],
    4: [[-0.3, -0.32, 0.22], [0.3, -0.32, 0.22], [-0.27, 0.1, 0.22], [0.27, 0.1, 0.22]],
  },
  bend: {
    1: [[0, 0, 0.2]],
    2: [[0.22, -0.3, 0.27], [-0.2, 0.22, 0.27]],
  },
  bendSinister: {
    1: [[0, 0, 0.2]],
    2: [[-0.22, -0.3, 0.27], [0.2, 0.22, 0.27]],
  },
  chevron: {
    1: [[0, 0.0, 0.18]],
    3: [[-0.25, -0.36, 0.24], [0.25, -0.36, 0.24], [0, 0.32, 0.24]],
  },
  cross: {
    1: [[0, -0.05, 0.2]],
    4: [[-0.27, -0.34, 0.2], [0.27, -0.34, 0.2], [-0.22, 0.24, 0.2], [0.22, 0.24, 0.2]],
  },
  saltire: {
    1: [[0, -0.05, 0.2]],
    4: [[0, -0.44, 0.2], [-0.33, -0.05, 0.2], [0.33, -0.05, 0.2], [0, 0.36, 0.2]],
  },
  pile: {
    1: [[0, -0.36, 0.26]],
    2: [[-0.3, 0.16, 0.24], [0.3, 0.16, 0.24]],
  },
};

function drawCharges(ctx, a, shape, line) {
  const draw = CHARGE_PATHS[a.charge];
  const slots = SLOTS[a.ordinary] && SLOTS[a.ordinary][a.count];
  if (!draw || !slots) return;
  const fit = SHIELD_FIT[shape] || SHIELD_FIT.heater;
  for (const [x, y, s0] of slots) {
    const s = s0 * fit.s;
    ctx.save();
    ctx.translate(x * fit.x, y * fit.y);
    ctx.scale(s, s);
    const rule = draw(ctx);
    // Outline first at twice the width, then the fill over it: only the half
    // outside the silhouette survives, so a tree's overlapping crowns read
    // as one canopy instead of a cluster of drawn circles.
    ctx.lineWidth = (line * 1.4) / s;
    ctx.strokeStyle = 'rgba(30,22,14,.8)';
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.fillStyle = TINCTURES[a.chargeTincture].colour;
    ctx.fill(rule);
    ctx.restore();
  }
}


/* ---------------------------------------------------------------- drawing */

/**
 * Draw a coat of arms centred on (x, y), `height` pixels tall. The shield's
 * shape is the layer's, not the coat's: a map whose shields are all one shape
 * reads as one realm's heraldry, and changing it is one setting rather than
 * a visit to every region.
 */
export function drawArms(ctx, raw, x, y, height, shape = ARMS_DEFAULTS.shield) {
  const a = normaliseArms(raw);
  if (!a || !(height > 0)) return;
  shape = SHIELDS[shape] ? shape : ARMS_DEFAULTS.shield;
  const k = height / 1.2;
  // The outline stays near a pixel and a half on a small shield and grows
  // slowly on a large one, as a pen line would.
  const line = Math.max(1.2, Math.sqrt(height) * 0.2) / k;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);

  // The shadow is cast once, by the bare shape, and everything after is
  // drawn without it: a shadow on every charge would muddy the field.
  ctx.save();
  shieldPath(ctx, shape);
  ctx.shadowColor = 'rgba(20,14,8,.38)';
  ctx.shadowBlur = Math.max(2, height * 0.08);
  ctx.shadowOffsetY = Math.max(1, height * 0.03);
  ctx.fillStyle = TINCTURES[a.field].colour;
  ctx.fill();
  ctx.restore();

  ctx.save();
  shieldPath(ctx, shape);
  ctx.clip();
  if (a.division !== 'none') drawDivision(ctx, a);
  drawOrdinary(ctx, a, shape, line);
  drawCharges(ctx, a, shape, line);
  // A little light from the top left, so the shield reads as a thing and not
  // a flag; the same light the stamps are drawn under.
  const g = ctx.createLinearGradient(-0.5, -0.6, 0.5, 0.6);
  g.addColorStop(0, 'rgba(255,255,255,.26)');
  g.addColorStop(0.45, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(0,0,0,.2)');
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();

  shieldPath(ctx, shape);
  ctx.lineWidth = line * 1.4;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#2a1f14';
  ctx.stroke();
  ctx.restore();
}


/* ----------------------------------------------------------------- dialog */

const options = (table, value) => Object.entries(table).map(([id, t]) =>
  el('option', { value: id, text: t.label, selected: id === value }));

/**
 * The coat-of-arms dialog: a preview, the blazon, a select for each part and
 * Another for a fresh draw. Resolves with `{ arms }` to set, `{ remove: true }`
 * to take the arms off, or null when closed without a choice.
 */
export async function armsDialog({ arms, shape, avoid, title = 'Coat of arms' } = {}) {
  let current = normaliseArms(arms) || randomArms(Math.floor(Math.random() * 4294967295), avoid);
  const preview = el('canvas', { width: 180, height: 216, class: 'arms-preview', 'data-arms': 'preview' });
  const words = el('p', { class: 'arms-blazon', 'data-arms': 'blazon' });
  const sel = {};
  const row = (key, label, table) => {
    sel[key] = el('select', { 'data-arms': key, onchange: () => { current[key] = sel[key].value; settle(); } });
    return el('label', { class: 'field arms-field' }, [el('span', { text: label }), sel[key]]);
  };
  const rows = [
    row('field', 'Field', TINCTURES),
    row('division', 'Division', DIVISIONS),
    row('field2', 'Second tincture', TINCTURES),
    row('ordinary', 'Ordinary', ORDINARIES),
    row('ordinaryTincture', 'Its tincture', TINCTURES),
    row('charge', 'Charge', CHARGES),
    row('chargeTincture', 'Its tincture', TINCTURES),
    row('count', 'How many', {}),
  ];
  const tables = { field: TINCTURES, division: DIVISIONS, field2: TINCTURES, ordinary: ORDINARIES,
                   ordinaryTincture: TINCTURES, charge: CHARGES, chargeTincture: TINCTURES };

  // Rebuilt from `current` after every change, so the selects can never show
  // a part the coat does not have -- a count the ordinary has no room for, a
  // second tincture on a plain field.
  function settle() {
    current.count = Number(current.count);
    current = normaliseArms(current);
    for (const [key, table] of Object.entries(tables)) {
      sel[key].innerHTML = '';
      for (const o of options(table, current[key])) sel[key].appendChild(o);
    }
    sel.count.innerHTML = '';
    for (const n of ORDINARIES[current.ordinary].counts) {
      sel.count.appendChild(el('option', { value: String(n), text: String(n), selected: n === current.count }));
    }
    sel.field2.disabled = current.division === 'none';
    sel.ordinaryTincture.disabled = current.ordinary === 'none';
    sel.chargeTincture.disabled = sel.count.disabled = current.charge === 'none';
    const ctx = preview.getContext('2d');
    ctx.clearRect(0, 0, preview.width, preview.height);
    drawArms(ctx, current, preview.width / 2, preview.height / 2 - 4, 180, shape);
    words.textContent = blazon(current);
  }

  const another = el('button', { class: 'btn', type: 'button', text: 'Another', 'data-arms': 'another',
    title: 'A fresh coat, keeping to the rule of tincture',
    onclick: () => { current = randomArms(Math.floor(Math.random() * 4294967295), avoid); settle(); } });
  const body = el('div', { class: 'arms-dialog' }, [
    el('div', { class: 'arms-left' }, [preview, words, another]),
    el('div', { class: 'arms-right' }, rows),
  ]);
  settle();

  const buttons = [{ label: 'Cancel' }];
  if (arms) buttons.push({ label: 'Remove', value: 'remove' });
  buttons.push({ label: 'Use these', class: 'btn-primary', value: 'use' });
  const choice = await modal({ title, body, buttons });
  if (choice === 'remove') return { remove: true };
  if (choice === 'use') return { arms: normaliseArms(current) };
  return null;
}

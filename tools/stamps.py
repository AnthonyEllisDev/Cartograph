"""Map symbols, generated as SVG.

Stamps are vector rather than raster on purpose: a map gets zoomed and exported
at print size, and a mountain drawn as a path stays crisp at any of it. It also
means a stamp is a few hundred bytes of readable XML that anyone can open and
edit, which matters more for an open-source tool than a folder of PNGs would.

Everything is drawn in one ink palette so a map made from mixed symbols still
looks like one cartographer drew it.
"""

import math
import random

INK = "#3a2c1e"          # outline
INK_SOFT = "#5c4732"     # secondary line
FILL_LIGHT = "#f0e2c4"   # lit face
FILL_MID = "#d8c39c"     # body
FILL_DARK = "#a98f68"    # shaded face
STONE = "#b9ae9c"
STONE_DARK = "#8a7f6e"
ROOF = "#8c4a3a"
LEAF = "#4d6b3f"
LEAF_DARK = "#35502c"
LEAF_LIGHT = "#6d8a4e"
TRUNK = "#5a4128"
SNOW = "#f4f6f8"
WATER = "#4a7d99"


def _svg(w, h, body, pad=2):
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="%d %d %d %d" width="%d" height="%d">'
        '<g fill="none" stroke-linecap="round" stroke-linejoin="round">%s</g></svg>'
    ) % (-pad, -pad, w + pad * 2, h + pad * 2, w + pad * 2, h + pad * 2, body)


def _pts(points):
    return " ".join("%.1f,%.1f" % (x, y) for x, y in points)


def _hatch(points, spacing, angle, colour=INK_SOFT, width=0.7, opacity=0.5):
    """Fill a polygon with parallel pen strokes, clipped by the polygon itself."""
    cid = "h%d" % (abs(hash(tuple(points))) % 100000)
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    diag = math.hypot(x1 - x0, y1 - y0) + spacing
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    ca, sa = math.cos(angle), math.sin(angle)
    lines = []
    n = int(diag / spacing) + 1
    for i in range(-n, n + 1):
        off = i * spacing
        ax, ay = cx + ca * -diag - sa * off, cy + sa * -diag + ca * off
        bx, by = cx + ca * diag - sa * off, cy + sa * diag + ca * off
        lines.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f"/>' % (ax, ay, bx, by))
    return ('<clipPath id="%s"><polygon points="%s"/></clipPath>'
            '<g clip-path="url(#%s)" stroke="%s" stroke-width="%.2f" opacity="%.2f">%s</g>'
            % (cid, _pts(points), cid, colour, width, opacity, "".join(lines)))


# ---------------------------------------------------------------- mountains

def mountain(rng, snow=False, peaks=1):
    w, h = 64, 48
    parts = []
    base = h - 2
    span = w / (peaks + 0.6)
    for p in range(peaks):
        cx = span * (p + 0.8)
        ph = h * rng.uniform(0.74, 1.0) if p == 0 else h * rng.uniform(0.52, 0.86)
        top = base - ph
        lw = span * rng.uniform(0.66, 0.84)
        rw = span * rng.uniform(0.66, 0.84)
        # The ridge is a short polyline with one kink in it, not a clean
        # triangle — a drawn mountain never has two straight sides.
        left = [(cx - lw, base),
                (cx - lw * rng.uniform(0.34, 0.5), top + ph * rng.uniform(0.3, 0.44)),
                (cx, top)]
        right = [(cx, top),
                 (cx + rw * rng.uniform(0.3, 0.48), top + ph * rng.uniform(0.28, 0.44)),
                 (cx + rw, base)]
        poly_l = left + [(cx, base)]
        poly_r = right + [(cx, base)]
        parts.append('<polygon points="%s" fill="%s"/>' % (_pts(poly_l), FILL_LIGHT))
        parts.append('<polygon points="%s" fill="%s"/>' % (_pts(poly_r), FILL_DARK))
        parts.append(_hatch(poly_r, 2.6, math.pi / 2.6, INK_SOFT, 0.7, 0.45))
        if snow:
            capy = top + ph * rng.uniform(0.26, 0.36)
            cap = [_along(left[::-1], capy), (cx, top), _along(right, capy)]
            # a ragged snow line, walked back down the two faces
            cap = [cap[0], (cx - 2.5, top + ph * 0.12), (cx, top),
                   (cx + 2.0, top + ph * 0.10), cap[2],
                   (cx + 1.5, capy + 2.5), (cx, capy - 1.0), (cx - 2.0, capy + 3.0)]
            parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="0.7" opacity="0.97"/>'
                         % (_pts(cap), SNOW, "#cdd6de"))
        parts.append('<polyline points="%s" stroke="%s" stroke-width="1.5"/>' % (_pts(left + right[1:]), INK))
    parts.append('<path d="M2,%d Q%d,%d %d,%d" stroke="%s" stroke-width="1.4" opacity="0.8"/>'
                 % (base, w / 2, base + 1.5, w - 2, base, INK))
    return _svg(w, h, "".join(parts))


def _along(pts, y):
    """Point on a polyline at height y, walking from the top down."""
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if (y0 - y) * (y1 - y) <= 0 and y1 != y0:
            t = (y - y0) / (y1 - y0)
            return (x0 + (x1 - x0) * t, y)
    return pts[-1]


def volcano(rng):
    w, h = 60, 46
    base, top = h - 2, 8
    left = [(4, base), (18, 20), (24, top)]
    right = [(36, top), (42, 20), (w - 4, base)]
    parts = ['<polygon points="%s" fill="%s"/>' % (_pts(left + [(30, base)]), FILL_MID),
             '<polygon points="%s" fill="%s"/>' % (_pts(right + [(30, base)]), FILL_DARK)]
    parts.append(_hatch(right + [(30, base)], 2.6, math.pi / 2.6))
    parts.append('<polygon points="24,%d 30,%d 36,%d" fill="#c9502e"/>' % (top, top + 4, top))
    parts.append('<polyline points="%s" stroke="%s" stroke-width="1.5"/>'
                 % (_pts(left + [(30, top + 3)] + right), INK))
    parts.append('<path d="M27,%d q-4,-6 1,-9 q3,4 6,-1 q3,7 -1,10" fill="#e9e3d6" opacity="0.85"/>' % (top - 1))
    return _svg(w, h, "".join(parts))


def hill(rng, wooded=False):
    w, h = 52, 30
    base = h - 3
    bumps = []
    x = 3.0
    while x < w - 8:
        r = rng.uniform(8, 12)
        bumps.append((x, r))
        x += r * 1.7
    d = ["M%.1f,%.1f" % (bumps[0][0], base)]
    for bx, r in bumps:
        d.append("L%.1f,%.1f" % (bx, base))
        d.append("Q%.1f,%.1f %.1f,%.1f" % (bx + r, base - r * 2.1, bx + r * 2, base))
    d.append("Z")
    body = " ".join(d)
    fill = LEAF_LIGHT if wooded else FILL_MID
    parts = ['<path d="%s" fill="%s" stroke="%s" stroke-width="1.5"/>' % (body, fill, INK)]
    for bx, r in bumps:
        parts.append('<path d="M%.1f,%.1f q%.1f,%.1f %.1f,%.1f" stroke="%s" stroke-width="0.9" opacity="0.55" fill="none"/>'
                     % (bx + r * 1.45, base - 1, -r * 0.25, -r * 0.55, -r * 0.6, -r * 0.62, INK_SOFT))
        if wooded:
            for k in range(3):
                tx = bx + r * (0.55 + k * 0.45) + rng.uniform(-1.5, 1.5)
                ty = base - r * (0.6 + rng.uniform(0, 0.7))
                parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.8"/>'
                             % (tx, ty, rng.uniform(2.4, 3.6), LEAF, INK))
    return _svg(w, h, "".join(parts))


# -------------------------------------------------------------------- trees

def pine(rng):
    w, h = 26, 40
    cx, base = w / 2, h - 3
    parts = ['<rect x="%.1f" y="%.1f" width="3" height="7" fill="%s"/>' % (cx - 1.5, base - 7, TRUNK)]
    tiers = 4
    for i in range(tiers):
        t = i / (tiers - 1)
        y = base - 7 - t * (h - 14)
        half = 10.5 * (1 - t * 0.66) * rng.uniform(0.92, 1.06)
        drop = 7.5 * (1 - t * 0.4)
        parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.1"/>'
                     % (_pts([(cx - half, y), (cx, y - drop - 3), (cx + half, y)]),
                        LEAF if i % 2 else LEAF_DARK, INK))
    return _svg(w, h, "".join(parts))


def broadleaf(rng):
    w, h = 30, 34
    cx, base = w / 2, h - 3
    parts = ['<path d="M%.1f,%.1f q-1.5,-6 0.5,-11 M%.1f,%.1f l-4,-4 M%.1f,%.1f l4,-4"'
             ' stroke="%s" stroke-width="2"/>'
             % (cx - 0.5, base, cx, base - 8, cx, base - 6, TRUNK)]
    lobes = []
    for i in range(5):
        a = math.pi * (0.15 + 0.7 * i / 4)
        r = 8.5 * rng.uniform(0.85, 1.1)
        lobes.append((cx - math.cos(a) * 9, base - 13 - math.sin(a) * 7, r))
    for lx, ly, r in lobes:
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s"/>' % (lx, ly, r, LEAF))
    for lx, ly, r in lobes:
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="none" stroke="%s" stroke-width="1.1"/>'
                     % (lx, ly, r, INK))
    parts.append('<circle cx="%.1f" cy="%.1f" r="6" fill="%s" opacity="0.5"/>' % (cx + 3, base - 16, LEAF_LIGHT))
    return _svg(w, h, "".join(parts))


def palm(rng):
    w, h = 30, 38
    cx, base = w / 2 - 2, h - 3
    parts = ['<path d="M%.1f,%.1f q3,-14 7,-22" stroke="%s" stroke-width="2.4"/>' % (cx, base, TRUNK)]
    tipx, tipy = cx + 7, base - 22
    for i in range(6):
        a = math.pi * (0.08 + 0.84 * i / 5) + math.pi
        ex, ey = tipx + math.cos(a) * 12 * rng.uniform(0.8, 1.15), tipy - math.sin(a) * 9 * rng.uniform(0.7, 1.2)
        parts.append('<path d="M%.1f,%.1f Q%.1f,%.1f %.1f,%.1f" stroke="%s" stroke-width="2.6" opacity="0.95"/>'
                     % (tipx, tipy, (tipx + ex) / 2, min(tipy, ey) - 5, ex, ey, LEAF_DARK if i % 2 else LEAF))
    parts.append('<circle cx="%.1f" cy="%.1f" r="2" fill="%s"/>' % (tipx, tipy, TRUNK))
    return _svg(w, h, "".join(parts))


def dead_tree(rng):
    w, h = 26, 34
    cx, base = w / 2, h - 3
    parts = ['<path d="M%.1f,%.1f l0,-16" stroke="%s" stroke-width="2.4"/>' % (cx, base, INK_SOFT)]
    for i in range(5):
        y = base - 8 - i * 4.5
        dx = 8 * rng.uniform(0.5, 1.0) * (1 if i % 2 else -1)
        parts.append('<path d="M%.1f,%.1f l%.1f,%.1f" stroke="%s" stroke-width="1.6"/>'
                     % (cx, y, dx, -5 - rng.uniform(0, 4), INK_SOFT))
    return _svg(w, h, "".join(parts))


def tree_cluster(rng, kind="pine"):
    w, h = 54, 40
    parts = []
    spots = [(12, 34), (27, 37), (42, 33), (20, 26), (35, 27)]
    rng.shuffle(spots)
    for sx, sy in spots:
        s = rng.uniform(0.55, 0.8)
        inner = (pine(rng) if kind == "pine" else broadleaf(rng))
        inner = inner[inner.index("<g"):inner.rindex("</svg>")]
        parts.append('<g transform="translate(%.1f,%.1f) scale(%.2f)">%s</g>'
                     % (sx - 13 * s, sy - 34 * s, s, inner))
    return _svg(w, h, "".join(parts))


# ---------------------------------------------------------------- buildings

def _roofed(x, y, bw, bh, rh, roof=ROOF, wall=FILL_LIGHT):
    return ('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" stroke="%s" stroke-width="1.2"/>'
            '<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.2"/>'
            % (x, y, bw, bh, wall, INK,
               _pts([(x - 1.5, y), (x + bw / 2, y - rh), (x + bw + 1.5, y)]), roof, INK))


def village(rng):
    w, h = 46, 34
    parts = []
    for x, y, bw, bh in [(6, 20, 12, 10), (22, 16, 13, 14), (30, 24, 11, 7)]:
        parts.append(_roofed(x, y, bw, bh, 7 + rng.uniform(0, 2)))
    parts.append('<path d="M2,%d q22,3 42,-1" stroke="%s" stroke-width="1.2" opacity="0.7"/>' % (h - 3, INK))
    return _svg(w, h, "".join(parts))


def town(rng):
    w, h = 58, 40
    parts = []
    for x, y, bw, bh in [(5, 24, 11, 12), (18, 18, 12, 18), (32, 22, 12, 14), (45, 27, 10, 9)]:
        parts.append(_roofed(x, y, bw, bh, 7))
    parts.append('<rect x="26" y="8" width="8" height="12" fill="%s" stroke="%s" stroke-width="1.2"/>' % (FILL_MID, INK))
    parts.append('<polygon points="24,8 30,0 36,8" fill="%s" stroke="%s" stroke-width="1.2"/>' % (ROOF, INK))
    parts.append('<path d="M2,%d q28,4 54,-1" stroke="%s" stroke-width="1.3" opacity="0.75"/>' % (h - 3, INK))
    return _svg(w, h, "".join(parts))


def city(rng):
    w, h = 70, 46
    parts = ['<path d="M4,%d L4,26 Q35,18 66,26 L66,%d Z" fill="%s" stroke="%s" stroke-width="1.4"/>'
             % (h - 4, h - 4, STONE, INK)]
    for i in range(7):
        x = 6 + i * 8.6
        parts.append('<rect x="%.1f" y="%.1f" width="5" height="5" fill="%s"/>' % (x, 22 + i % 2, STONE_DARK))
    for x, y, bw, bh in [(10, 18, 10, 12), (26, 12, 12, 18), (44, 16, 11, 14)]:
        parts.append(_roofed(x, y, bw, bh, 7))
    parts.append('<rect x="32" y="2" width="7" height="12" fill="%s" stroke="%s" stroke-width="1.2"/>' % (FILL_MID, INK))
    parts.append('<polygon points="30,2 35.5,-5 41,2" fill="%s" stroke="%s" stroke-width="1.2"/>' % (ROOF, INK))
    return _svg(w, h, "".join(parts))


def castle(rng):
    w, h = 62, 48
    base = h - 4
    parts = ['<rect x="14" y="18" width="34" height="%d" fill="%s" stroke="%s" stroke-width="1.4"/>'
             % (base - 18, STONE, INK)]
    for tx in (6, 44):
        parts.append('<rect x="%d" y="10" width="12" height="%d" fill="%s" stroke="%s" stroke-width="1.4"/>'
                     % (tx, base - 10, FILL_MID, INK))
        for i in range(3):
            parts.append('<rect x="%d" y="6" width="3" height="5" fill="%s" stroke="%s" stroke-width="1"/>'
                         % (tx + 1 + i * 4.2, FILL_MID, INK))
    for i in range(5):
        parts.append('<rect x="%d" y="14" width="4" height="5" fill="%s" stroke="%s" stroke-width="1"/>'
                     % (16 + i * 6.5, STONE, INK))
    parts.append('<path d="M28,%d l0,-9 a3,3 0 0 1 6,0 l0,9 z" fill="%s" stroke="%s" stroke-width="1.2"/>'
                 % (base, INK_SOFT, INK))
    parts.append('<path d="M50,10 l0,-8 l8,3 l-8,3" fill="#a33" stroke="%s" stroke-width="0.9"/>' % INK)
    parts.append(_hatch([(14, 18), (48, 18), (48, base), (14, base)], 3.4, math.pi / 3, INK_SOFT, 0.6, 0.28))
    return _svg(w, h, "".join(parts))


def tower(rng):
    w, h = 26, 46
    base = h - 3
    parts = ['<rect x="7" y="12" width="12" height="%d" fill="%s" stroke="%s" stroke-width="1.3"/>' % (base - 12, FILL_MID, INK)]
    for i in range(3):
        parts.append('<rect x="%.1f" y="8" width="3" height="5" fill="%s" stroke="%s" stroke-width="1"/>'
                     % (7.5 + i * 4.2, FILL_MID, INK))
    parts.append('<rect x="11" y="24" width="4" height="6" fill="%s"/>' % INK_SOFT)
    parts.append('<path d="M19,8 l0,-6 l7,2.5 l-7,2.5" fill="#a33" stroke="%s" stroke-width="0.8"/>' % INK)
    return _svg(w, h, "".join(parts))


def ruin(rng):
    w, h = 44, 32
    base = h - 3
    parts = []
    for x, top, bw in [(6, 12, 9), (19, 18, 8), (30, 8, 8)]:
        jag = [(x, base), (x, top + rng.uniform(0, 3)), (x + bw * 0.35, top - 2),
               (x + bw * 0.6, top + 3), (x + bw, top + 1), (x + bw, base)]
        parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.2"/>' % (_pts(jag), STONE, INK))
        parts.append(_hatch(jag, 3.0, math.pi / 3, INK_SOFT, 0.6, 0.35))
    parts.append('<path d="M2,%d q20,3 40,-1" stroke="%s" stroke-width="1.2" opacity="0.7"/>' % (base, INK))
    return _svg(w, h, "".join(parts))


def windmill(rng):
    w, h = 40, 46
    base = h - 3
    parts = ['<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.3"/>'
             % (_pts([(12, base), (14, 20), (26, 20), (28, base)]), FILL_LIGHT, INK),
             '<polygon points="10,20 20,12 30,20" fill="%s" stroke="%s" stroke-width="1.2"/>' % (ROOF, INK)]
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        parts.append('<path d="M20,15 l%.1f,%.1f" stroke="%s" stroke-width="2"/>'
                     % (math.cos(a) * 13, math.sin(a) * 13, INK))
    parts.append('<circle cx="20" cy="15" r="2" fill="%s"/>' % INK)
    return _svg(w, h, "".join(parts))


def lighthouse(rng):
    w, h = 28, 48
    base = h - 3
    parts = ['<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.3"/>'
             % (_pts([(8, base), (11, 14), (17, 14), (20, base)]), FILL_LIGHT, INK)]
    for i in range(3):
        y = 20 + i * 8
        parts.append('<path d="M%.1f,%.1f L%.1f,%.1f" stroke="#a33" stroke-width="3.2" opacity="0.85"/>'
                     % (9.4 + i * 0.55, y, 18.6 - i * 0.55, y))
    parts.append('<rect x="10" y="8" width="8" height="6" fill="#f2d98a" stroke="%s" stroke-width="1.1"/>' % INK)
    parts.append('<polygon points="8,8 14,3 20,8" fill="%s" stroke="%s" stroke-width="1.1"/>' % (INK_SOFT, INK))
    return _svg(w, h, "".join(parts))


def cave(rng):
    w, h = 36, 28
    base = h - 3
    parts = ['<path d="M3,%d Q4,10 18,7 Q32,10 33,%d Z" fill="%s" stroke="%s" stroke-width="1.3"/>'
             % (base, base, STONE, INK),
             '<path d="M12,%d Q13,17 18,15 Q23,17 24,%d Z" fill="%s"/>' % (base, base, "#241c14")]
    parts.append(_hatch([(3, base), (18, 7), (33, base)], 3.2, math.pi / 3, INK_SOFT, 0.6, 0.3))
    return _svg(w, h, "".join(parts))


def mine(rng):
    w, h = 34, 28
    base = h - 3
    parts = ['<path d="M4,%d L10,10 L24,10 L30,%d Z" fill="%s" stroke="%s" stroke-width="1.3"/>' % (base, base, FILL_MID, INK),
             '<rect x="13" y="14" width="8" height="%d" fill="#241c14"/>' % (base - 14),
             '<path d="M8,10 L26,10" stroke="%s" stroke-width="2"/>' % INK_SOFT]
    return _svg(w, h, "".join(parts))


def standing_stones(rng):
    w, h = 40, 30
    base = h - 4
    parts = ['<ellipse cx="20" cy="%d" rx="17" ry="4" fill="none" stroke="%s" stroke-width="1" opacity="0.6"/>' % (base, INK)]
    for i in range(5):
        a = math.pi * (0.12 + 0.76 * i / 4)
        x = 20 - math.cos(a) * 15
        y = base - math.sin(a) * 3
        hh = rng.uniform(9, 15)
        parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.1"/>'
                     % (_pts([(x - 2.5, y), (x - 2, y - hh), (x + 2, y - hh + 1), (x + 2.5, y)]), STONE, INK))
    return _svg(w, h, "".join(parts))


def bridge(rng):
    w, h = 46, 24
    parts = ['<path d="M3,18 Q23,2 43,18" stroke="%s" stroke-width="3" fill="none"/>' % FILL_MID,
             '<path d="M3,18 Q23,2 43,18" stroke="%s" stroke-width="1.2" fill="none"/>' % INK]
    for i in range(5):
        t = 0.15 + i * 0.175
        x = 3 + 40 * t
        y = 18 - 16 * (1 - (2 * t - 1) ** 2)
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1"/>' % (x, y, x, y + 5, INK_SOFT))
    return _svg(w, h, "".join(parts))


def ship(rng):
    w, h = 46, 40
    parts = [
        # hull: a shallow crescent, wider at the deck than the keel
        '<path d="M3,26 Q23,24 43,26 L37,36 Q23,40 9,36 Z" fill="%s" stroke="%s" stroke-width="1.4"/>' % (TRUNK, INK),
        '<path d="M6,29 Q23,31 40,29" stroke="%s" stroke-width="1" opacity="0.6" fill="none"/>' % FILL_MID,
        '<line x1="23" y1="26" x2="23" y2="3" stroke="%s" stroke-width="1.8"/>' % INK,
        '<line x1="12" y1="9" x2="34" y2="9" stroke="%s" stroke-width="1.4"/>' % INK,
        # a square mainsail bellied out on the yard, plus a foresail
        '<path d="M12,9 Q23,13 34,9 L32,22 Q23,26 14,22 Z" fill="%s" stroke="%s" stroke-width="1.3"/>' % (FILL_LIGHT, INK),
        '<path d="M15,13 Q23,16 31,13 M15,17 Q23,20 31,17" stroke="%s" stroke-width="0.8" opacity="0.5" fill="none"/>' % INK_SOFT,
        '<path d="M23,6 L23,22 L11,24 Z" fill="%s" stroke="%s" stroke-width="1.2" opacity="0.95"/>' % (FILL_MID, INK),
        '<path d="M23,3 l0,-3 l7,2 l-7,2" fill="#a33" stroke="%s" stroke-width="0.8"/>' % INK,
        '<path d="M1,33 q11,4 22,0 q11,-4 22,0" stroke="%s" stroke-width="1.2" opacity="0.65" fill="none"/>' % WATER,
    ]
    return _svg(w, h, "".join(parts))


def sea_serpent(rng):
    w, h = 70, 36
    coil = "M4,26 q9,-18 18,0 q9,18 18,0 q7,-14 14,-4"
    parts = [
        '<path d="%s" stroke="%s" stroke-width="5" fill="none"/>' % (coil, LEAF_DARK),
        '<path d="%s" stroke="%s" stroke-width="1.2" fill="none"/>' % (coil, INK),
        # head, jaw and eye
        '<path d="M54,22 q6,-8 13,-9 q-2,6 -5,8 q5,1 5,5 q-7,1 -13,-4 z" fill="%s" stroke="%s" stroke-width="1.2"/>'
        % (LEAF_DARK, INK),
        '<circle cx="62" cy="17" r="1.2" fill="%s"/>' % INK,
        '<path d="M8,26 q4,-6 8,-6 M26,26 q4,-6 8,-6" stroke="%s" stroke-width="1" opacity="0.7" fill="none"/>' % LEAF,
        '<path d="M2,31 q17,4 34,0 q17,-4 32,0" stroke="%s" stroke-width="1.2" opacity="0.6" fill="none"/>' % WATER,
    ]
    return _svg(w, h, "".join(parts))


def compass_rose(rng):
    w = h = 76
    c = w / 2
    parts = ['<circle cx="%g" cy="%g" r="30" fill="none" stroke="%s" stroke-width="1.2" opacity="0.8"/>' % (c, c, INK),
             '<circle cx="%g" cy="%g" r="25" fill="none" stroke="%s" stroke-width="0.7" opacity="0.6"/>' % (c, c, INK)]
    for i in range(8):
        a = i * math.pi / 4
        long_arm = (i % 2 == 0)
        r = 30 if long_arm else 19
        sw = 5.5 if long_arm else 3.5
        tipx, tipy = c + math.sin(a) * r, c - math.cos(a) * r
        lx, ly = c + math.sin(a + math.pi / 2) * sw, c - math.cos(a + math.pi / 2) * sw
        rx, ry = c + math.sin(a - math.pi / 2) * sw, c - math.cos(a - math.pi / 2) * sw
        parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="0.9"/>'
                     % (_pts([(tipx, tipy), (lx, ly), (c, c)]), FILL_LIGHT, INK))
        parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="0.9"/>'
                     % (_pts([(tipx, tipy), (rx, ry), (c, c)]), INK_SOFT, INK))
    parts.append('<circle cx="%g" cy="%g" r="3" fill="%s" stroke="%s" stroke-width="0.9"/>' % (c, c, FILL_LIGHT, INK))
    parts.append('<text x="%g" y="9" text-anchor="middle" font-family="Georgia,serif" font-size="9" fill="%s">N</text>' % (c, INK))
    return _svg(w, h, "".join(parts))


def swamp_tuft(rng):
    w, h = 34, 22
    parts = ['<path d="M3,%d q14,3 28,0" stroke="%s" stroke-width="1.2" opacity="0.7"/>' % (h - 4, WATER)]
    for i in range(7):
        x = 5 + i * 4 + rng.uniform(-1, 1)
        hh = rng.uniform(7, 14)
        parts.append('<path d="M%.1f,%.1f q%.1f,%.1f %.1f,%.1f" stroke="%s" stroke-width="1.4"/>'
                     % (x, h - 5, rng.uniform(-2, 2), -hh * 0.6, rng.uniform(-4, 4), -hh, LEAF_DARK))
    return _svg(w, h, "".join(parts))


def cactus(rng):
    w, h = 24, 34
    parts = ['<path d="M12,%d L12,10" stroke="%s" stroke-width="5.5"/>' % (h - 3, LEAF),
             '<path d="M12,20 q-6,0 -6,-6 M6,14 l0,4" stroke="%s" stroke-width="4"/>' % LEAF,
             '<path d="M12,24 q6,0 6,-7 M18,17 l0,5" stroke="%s" stroke-width="4"/>' % LEAF,
             '<path d="M12,%d L12,10" stroke="%s" stroke-width="1" opacity="0.5"/>' % (h - 3, INK)]
    return _svg(w, h, "".join(parts))


# ------------------------------------------------- furnishings, from above
#
# Everything above is drawn side-on, the way an atlas draws a mountain. A
# battle map is looked down on, so these are plans: drawn at five feet to
# seventy pixels, the scale of a new battle map, so a table is two squares long
# at a scale of 1. The light still comes from the north-west.

WOOD = "#9a6b42"
WOOD_LIGHT = "#b98a5a"
WOOD_DARK = "#6e4a2c"
IRON = "#4a4038"
BRASS = "#c9a24a"
CLOTHS = ["#8c4a3a", "#4a5f7d", "#5d7046", "#7a5a86", "#a07a3a"]


def _wood(rng):
    """One of three timbers, so a room of furniture is not one plank."""
    return rng.choice([(WOOD, WOOD_LIGHT, WOOD_DARK),
                       ("#8a5c38", "#a8784c", "#5e3e24"),
                       ("#a27c52", "#c29a6c", "#76573a")])


def _boards(x, y, w, h, n, along_x, colour, opacity=0.55):
    """Lines between n boards filling a rectangle."""
    out = []
    for k in range(1, n):
        if along_x:
            yy = y + h * k / n
            out.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f"/>' % (x, yy, x + w, yy))
        else:
            xx = x + w * k / n
            out.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f"/>' % (xx, y, xx, y + h))
    return '<g stroke="%s" stroke-width="0.9" opacity="%.2f">%s</g>' % (colour, opacity, "".join(out))


def barrel(rng):
    w = h = 48
    c, r = 24, 21
    body, light, dark = _wood(rng)
    cid = "b%d" % rng.randrange(100000)
    staves = []
    for k in range(1, 6):
        xx = c - r + 2 * r * k / 6 + rng.uniform(-0.6, 0.6)
        staves.append('<line x1="%.1f" y1="0" x2="%.1f" y2="%d"/>' % (xx, xx, h))
    parts = [
        '<circle cx="%d" cy="%d" r="%d" fill="%s"/>' % (c, c, r, body),
        '<clipPath id="%s"><circle cx="%d" cy="%d" r="%d"/></clipPath>' % (cid, c, c, r - 4),
        '<g clip-path="url(#%s)" stroke="%s" stroke-width="0.9" opacity="0.6">%s</g>' % (cid, dark, "".join(staves)),
        '<path d="M%.1f,%.1f A%d,%d 0 0 1 %.1f,%.1f" stroke="%s" stroke-width="2" opacity="0.5"/>'
        % (c - r * 0.8, c - r * 0.2, r - 3, r - 3, c + r * 0.2, c - r * 0.8, light),
        '<circle cx="%d" cy="%d" r="%d" stroke="%s" stroke-width="2.6"/>' % (c, c, r - 1.5, IRON),
        '<circle cx="%d" cy="%d" r="%d" stroke="%s" stroke-width="1.4" opacity="0.8"/>' % (c, c, r - 5, IRON),
        '<circle cx="%.1f" cy="%.1f" r="2.2" fill="%s" stroke="%s" stroke-width="0.8"/>'
        % (c + rng.uniform(-6, 6), c + rng.uniform(-6, 6), dark, INK),
        '<circle cx="%d" cy="%d" r="%d" stroke="%s" stroke-width="1.4"/>' % (c, c, r, INK),
    ]
    return _svg(w, h, "".join(parts))


def crate(rng):
    w = h = 52
    body, light, dark = _wood(rng)
    m = 5
    parts = [
        '<rect x="0" y="0" width="%d" height="%d" fill="%s"/>' % (w, h, body),
        _boards(m, m, w - 2 * m, h - 2 * m, rng.choice((3, 4)), rng.random() < 0.5, dark),
        # The frame round the lid, and a brace corner to corner.
        '<rect x="%.1f" y="%.1f" width="%d" height="%d" stroke="%s" stroke-width="%d" opacity="0.9"/>'
        % (m / 2, m / 2, w - m, h - m, light, m),
        '<path d="M%d,%d L%d,%d" stroke="%s" stroke-width="5" opacity="0.95"/>' % (m, m, w - m, h - m, light)
        if rng.random() < 0.5 else
        '<path d="M%d,%d L%d,%d" stroke="%s" stroke-width="5" opacity="0.95"/>' % (w - m, m, m, h - m, light),
        '<rect x="%d" y="%d" width="%d" height="%d" stroke="%s" stroke-width="0.8" opacity="0.7"/>'
        % (m, m, w - 2 * m, h - 2 * m, dark),
    ]
    for x, y in ((2.5, 2.5), (w - 2.5, 2.5), (2.5, h - 2.5), (w - 2.5, h - 2.5)):
        parts.append('<circle cx="%.1f" cy="%.1f" r="1" fill="%s"/>' % (x, y, IRON))
    parts.append('<rect x="0" y="0" width="%d" height="%d" stroke="%s" stroke-width="1.4"/>' % (w, h, INK))
    return _svg(w, h, "".join(parts))


def table(rng):
    w, h = 132, 66
    body, light, dark = _wood(rng)
    parts = [
        '<rect x="0" y="0" width="%d" height="%d" rx="3" fill="%s"/>' % (w, h, body),
        _boards(0, 0, w, h, 4, True, dark),
        '<rect x="2.5" y="2.5" width="%d" height="%d" rx="2" stroke="%s" stroke-width="1.6" opacity="0.6"/>'
        % (w - 5, h - 5, light),
    ]
    # Whatever was left on it: a plate, a tankard, a candle, or nothing.
    for _ in range(rng.randint(0, 3)):
        x, y = rng.uniform(16, w - 16), rng.uniform(14, h - 14)
        what = rng.random()
        if what < 0.4:
            parts.append('<circle cx="%.1f" cy="%.1f" r="7" fill="%s" stroke="%s" stroke-width="0.9"/>'
                         '<circle cx="%.1f" cy="%.1f" r="4.5" stroke="%s" stroke-width="0.6" opacity="0.6"/>'
                         % (x, y, FILL_LIGHT, INK, x, y, INK_SOFT))
        elif what < 0.75:
            parts.append('<circle cx="%.1f" cy="%.1f" r="4" fill="%s" stroke="%s" stroke-width="0.9"/>'
                         '<path d="M%.1f,%.1f q4,0 4,3" stroke="%s" stroke-width="1.2"/>'
                         % (x, y, STONE, INK, x + 3.5, y - 1, INK))
        else:
            parts.append('<circle cx="%.1f" cy="%.1f" r="3" fill="%s" stroke="%s" stroke-width="0.8"/>'
                         '<circle cx="%.1f" cy="%.1f" r="1.2" fill="#f2d98a"/>'
                         % (x, y, FILL_LIGHT, INK, x, y))
    parts.append('<rect x="0" y="0" width="%d" height="%d" rx="3" stroke="%s" stroke-width="1.5"/>' % (w, h, INK))
    return _svg(w, h, "".join(parts))


def bed(rng):
    w, h = 68, 132
    body, light, dark = _wood(rng)
    cloth = rng.choice(CLOTHS)
    fold = rng.uniform(46, 58)
    parts = [
        '<rect x="0" y="0" width="%d" height="%d" rx="2" fill="%s" stroke="%s" stroke-width="1.4"/>' % (w, h, dark, INK),
        '<rect x="0" y="0" width="%d" height="7" fill="%s" stroke="%s" stroke-width="1.2"/>' % (w, body, INK),
        '<rect x="4" y="9" width="%d" height="%d" rx="3" fill="%s" stroke="%s" stroke-width="1"/>'
        % (w - 8, h - 13, FILL_LIGHT, INK),
        '<rect x="10" y="13" width="%d" height="18" rx="7" fill="#f6efe0" stroke="%s" stroke-width="1"/>' % (w - 20, INK),
        # The blanket, turned back at the top.
        '<path d="M3,%.1f L%d,%.1f L%d,%d Q%d,%d %d,%d Z" fill="%s" stroke="%s" stroke-width="1.1"/>'
        % (fold, w - 3, fold, w - 3, h - 3, w / 2, h + 1, 3, h - 3, cloth, INK),
        '<rect x="3" y="%.1f" width="%d" height="6" fill="%s" stroke="%s" stroke-width="0.9"/>'
        % (fold - 6, w - 6, FILL_LIGHT, INK),
        '<path d="M%d,%.1f q4,%.1f 0,%.1f M%d,%.1f q-4,%.1f 0,%.1f" stroke="%s" stroke-width="0.9" opacity="0.45"/>'
        % (w / 3, fold + 8, 30, 60, 2 * w / 3, fold + 10, 26, 56, INK),
    ]
    return _svg(w, h, "".join(parts))


def chest(rng):
    w, h = 60, 40
    body, light, dark = _wood(rng)
    parts = [
        '<rect x="0" y="0" width="%d" height="%d" rx="2" fill="%s"/>' % (w, h, body),
        _boards(0, 0, w, h, 3, True, dark),
        '<path d="M0,%.1f L%d,%.1f" stroke="%s" stroke-width="1.4" opacity="0.7"/>' % (h * 0.32, w, h * 0.32, light),
    ]
    for bx in (9, w - 13):
        parts.append('<rect x="%d" y="0" width="4" height="%d" fill="%s"/>' % (bx, h, IRON))
        for by in (5, h / 2, h - 5):
            parts.append('<circle cx="%d" cy="%.1f" r="0.9" fill="%s"/>' % (bx + 2, by, BRASS))
    parts.append('<rect x="%.1f" y="%d" width="10" height="9" rx="1.5" fill="%s" stroke="%s" stroke-width="0.9"/>'
                 % (w / 2 - 5, h - 9, BRASS, INK))
    parts.append('<circle cx="%.1f" cy="%d" r="1.3" fill="%s"/>' % (w / 2, h - 5, INK))
    parts.append('<rect x="0" y="0" width="%d" height="%d" rx="2" stroke="%s" stroke-width="1.4"/>' % (w, h, INK))
    return _svg(w, h, "".join(parts))


def bookshelf(rng):
    w, h = 136, 30
    body, light, dark = _wood(rng)
    parts = ['<rect x="0" y="0" width="%d" height="%d" fill="%s" stroke="%s" stroke-width="1.4"/>' % (w, h, body, INK),
             '<rect x="3" y="3" width="%d" height="%d" fill="%s"/>' % (w - 6, h - 9, dark)]
    # The tops of the books, front edge down: varied widths, a few gaps, one
    # lying flat.
    x = 4.0
    while x < w - 6:
        bw = rng.uniform(3, 7)
        if rng.random() < 0.08:
            x += rng.uniform(4, 9)
            continue
        depth = rng.uniform(h - 16, h - 11)
        colour = rng.choice(CLOTHS + [FILL_MID, FILL_DARK])
        bw = min(bw, w - 4 - x)
        parts.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" stroke="%s" stroke-width="0.5"/>'
                     % (x, h - 6 - depth, bw, depth, colour, INK))
        x += bw + 0.3
    parts.append('<line x1="%.1f" y1="3" x2="%.1f" y2="%d" stroke="%s" stroke-width="2"/>' % (w / 2, w / 2, h - 6, body))
    parts.append('<rect x="0" y="%d" width="%d" height="6" fill="%s" stroke="%s" stroke-width="1.1"/>' % (h - 6, w, light, INK))
    return _svg(w, h, "".join(parts))


def rug(rng):
    w, h = 176, 116
    field, border = rng.sample(CLOTHS, 2)
    fringe = []
    for x in range(10, w - 9, 4):
        fringe.append('<line x1="%d" y1="0" x2="%d" y2="6"/>' % (x, x))
        fringe.append('<line x1="%d" y1="%d" x2="%d" y2="%d"/>' % (x, h - 6, x, h))
    parts = ['<g stroke="%s" stroke-width="1">%s</g>' % (FILL_MID, "".join(fringe))]
    parts.append('<rect x="6" y="6" width="%d" height="%d" fill="%s" stroke="%s" stroke-width="1.3"/>'
                 % (w - 12, h - 12, border, INK))
    parts.append('<rect x="16" y="16" width="%d" height="%d" fill="%s" stroke="%s" stroke-width="1"/>'
                 % (w - 32, h - 32, field, FILL_LIGHT))
    parts.append('<rect x="11" y="11" width="%d" height="%d" stroke="%s" stroke-width="1" stroke-dasharray="3 3" opacity="0.8"/>'
                 % (w - 22, h - 22, FILL_LIGHT))
    cx, cy = w / 2, h / 2
    rx, ry = rng.uniform(30, 40), rng.uniform(22, 28)
    parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="1"/>'
                 % (_pts([(cx - rx, cy), (cx, cy - ry), (cx + rx, cy), (cx, cy + ry)]), border, FILL_LIGHT))
    parts.append('<polygon points="%s" fill="%s"/>'
                 % (_pts([(cx - rx / 2.5, cy), (cx, cy - ry / 2.5), (cx + rx / 2.5, cy), (cx, cy + ry / 2.5)]), FILL_LIGHT))
    for qx, qy in ((24, 24), (w - 24, 24), (24, h - 24), (w - 24, h - 24)):
        parts.append('<circle cx="%d" cy="%d" r="3.5" fill="%s" stroke="%s" stroke-width="0.8"/>' % (qx, qy, border, FILL_LIGHT))
    return _svg(w, h, "".join(parts))


def well(rng):
    w = h = 100
    c = 50
    outer, inner = 46, 31
    parts = ['<circle cx="%d" cy="%d" r="%d" fill="%s"/>' % (c, c, outer, STONE_DARK)]
    # The coping, stone by stone: segments of the ring with a joint between.
    n = rng.randint(11, 14)
    start = rng.uniform(0, math.pi * 2)
    for k in range(n):
        a0 = start + k * 2 * math.pi / n + 0.035
        a1 = start + (k + 1) * 2 * math.pi / n - 0.035
        ro, ri = outer - 1.5, inner + 1.5
        pts = (c + math.cos(a0) * ro, c + math.sin(a0) * ro, ro, ro,
               c + math.cos(a1) * ro, c + math.sin(a1) * ro,
               c + math.cos(a1) * ri, c + math.sin(a1) * ri, ri, ri,
               c + math.cos(a0) * ri, c + math.sin(a0) * ri)
        shade = STONE if rng.random() < 0.7 else "#c8beac"
        parts.append('<path d="M%.1f,%.1f A%.1f,%.1f 0 0 1 %.1f,%.1f L%.1f,%.1f A%.1f,%.1f 0 0 0 %.1f,%.1f Z" '
                     'fill="%s" stroke="%s" stroke-width="0.8"/>' % (pts + (shade, INK_SOFT)))
    parts.append('<circle cx="%d" cy="%d" r="%d" fill="#2b4252" stroke="%s" stroke-width="1.2"/>' % (c, c, inner, INK))
    parts.append('<circle cx="%d" cy="%d" r="%d" fill="%s" opacity="0.8"/>' % (c + 3, c + 3, inner - 6, WATER))
    parts.append('<path d="M%d,%d q8,-4 16,0 M%d,%d q6,-3 12,0" stroke="#a9c8d8" stroke-width="1" opacity="0.7"/>'
                 % (c - 12, c + 6, c - 2, c + 14))
    # The winch: a beam on two posts, with the bucket hanging under it.
    ang = rng.choice((0, 90))
    parts.append('<g transform="rotate(%d %d %d)">'
                 '<rect x="2" y="%d" width="%d" height="8" fill="%s" stroke="%s" stroke-width="1.2"/>'
                 '<rect x="4" y="%d" width="8" height="12" fill="%s" stroke="%s" stroke-width="1"/>'
                 '<rect x="%d" y="%d" width="8" height="12" fill="%s" stroke="%s" stroke-width="1"/>'
                 '<circle cx="%d" cy="%d" r="6" fill="%s" stroke="%s" stroke-width="1"/>'
                 '<circle cx="%d" cy="%d" r="3.5" stroke="%s" stroke-width="0.8"/></g>'
                 % (ang, c, c, c - 4, w - 4, WOOD, INK, c - 6, WOOD_DARK, INK, w - 12, c - 6, WOOD_DARK, INK,
                    c + 14, c + 2, WOOD_LIGHT, INK, c + 14, c + 2, IRON))
    parts.append('<circle cx="%d" cy="%d" r="%d" stroke="%s" stroke-width="1.4"/>' % (c, c, outer, INK))
    return _svg(w, h, "".join(parts))


# ---------------------------------------------------------------- underground
#
# Plans again, at the furnishings' five feet to seventy pixels: what a cave or
# a crypt has in it that a house does not. Added 2026-10-07 (art version 3).

EMBER = "#e8862c"
FLAME = "#f6c74a"
FLAME_HOT = "#fff1b8"
CAVE = "#6f665b"
CAVE_LIGHT = "#968b7c"
CAVE_DARK = "#4c453d"
FUNGUS = ["#b9673f", "#c9a25a", "#8f6aa0", "#d6d0b8"]


def _rock(rng, cx, cy, r, sides=None, fill=STONE, stroke=INK, width=1.0):
    """An irregular stone outline: a polygon with its corners pulled about."""
    sides = sides or rng.randint(5, 8)
    start = rng.uniform(0, math.pi * 2)
    pts = []
    for k in range(sides):
        a = start + k * 2 * math.pi / sides + rng.uniform(-0.25, 0.25)
        rr = r * rng.uniform(0.72, 1.0)
        pts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr))
    return '<polygon points="%s" fill="%s" stroke="%s" stroke-width="%.1f"/>' % (_pts(pts), fill, stroke, width)


def pillar(rng):
    w = h = 70
    c = 35
    square = rng.random() < 0.34
    parts = []
    # The plinth, a little wider than the shaft, square in two of three.
    parts.append('<rect x="3" y="3" width="64" height="64" rx="%d" fill="%s" stroke="%s" stroke-width="1.3"/>'
                 % (3 if square else 32, CAVE_DARK, INK))
    if square:
        parts.append('<rect x="10" y="10" width="50" height="50" fill="%s" stroke="%s" stroke-width="1.2"/>' % (STONE, INK))
        parts.append('<path d="M10,60 L10,10 L60,10" stroke="#d6ccb8" stroke-width="2.4" opacity="0.8"/>')
        parts.append('<path d="M60,10 L60,60 L10,60" stroke="%s" stroke-width="2.4" opacity="0.7"/>' % STONE_DARK)
    else:
        r = rng.uniform(23, 26)
        parts.append('<circle cx="%d" cy="%d" r="%.1f" fill="%s" stroke="%s" stroke-width="1.2"/>' % (c, c, r, "#c8beac", INK))
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.45"/>' % (c + 4, c + 4, r - 6, STONE_DARK))
        # Flutes, seen end on: notches round the rim.
        flutes = rng.choice((0, 12, 16))
        for k in range(flutes):
            a = k * 2 * math.pi / flutes
            parts.append('<circle cx="%.1f" cy="%.1f" r="1.6" fill="%s"/>'
                         % (c + math.cos(a) * (r - 2.5), c + math.sin(a) * (r - 2.5), STONE_DARK))
        parts.append('<path d="M%.1f,%.1f A%.1f,%.1f 0 0 1 %.1f,%.1f" stroke="#d6ccb8" stroke-width="2.4" opacity="0.8"/>'
                     % (c - r * 0.85, c + r * 0.2, r - 4, r - 4, c + r * 0.2, c - r * 0.85))
    # A crack, now and then.
    if rng.random() < 0.5:
        x, y = c + rng.uniform(-8, 8), c + rng.uniform(-8, 8)
        parts.append('<path d="M%.1f,%.1f l%.1f,%.1f l%.1f,%.1f" stroke="%s" stroke-width="0.8" opacity="0.7"/>'
                     % (x, y, rng.uniform(-6, 6), rng.uniform(4, 9), rng.uniform(-6, 6), rng.uniform(3, 7), INK_SOFT))
    return _svg(w, h, "".join(parts))


def stalagmites(rng):
    w = h = 100
    parts = []
    spikes = []
    for _ in range(rng.randint(3, 6)):
        for _try in range(20):
            r = rng.uniform(8, 19)
            x, y = rng.uniform(r + 2, w - r - 2), rng.uniform(r + 2, h - r - 2)
            if all(math.hypot(x - sx, y - sy) > (r + sr) * 0.7 for sx, sy, sr in spikes):
                spikes.append((x, y, r))
                break
    # Seen from above, a stalagmite is rings closing on its tip, and the tip
    # sits towards the light.
    for x, y, r in sorted(spikes, key=lambda s: s[1]):
        parts.append('<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="%.1f" fill="#000" opacity="0.22"/>'
                     % (x + r * 0.25, y + r * 0.3, r, r * 0.9))
        parts.append(_rock(rng, x, y, r, rng.randint(7, 10), CAVE, INK, 1.1))
        tx, ty = x - r * 0.22, y - r * 0.25
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.6" opacity="0.9"/>'
                     % ((x + tx) / 2, (y + ty) / 2, r * 0.6, CAVE_LIGHT, INK_SOFT))
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#c3b8a6"/>' % (tx, ty, max(1.5, r * 0.22)))
    return _svg(w, h, "".join(parts))


def rubble(rng):
    w, h = 112, 88
    parts = []
    # A heap: big stones near the middle, chips thrown out round it.
    for _ in range(rng.randint(18, 26)):
        a = rng.uniform(0, math.pi * 2)
        d = abs(rng.gauss(0, 0.5))
        x = w / 2 + math.cos(a) * d * (w / 2 - 8)
        y = h / 2 + math.sin(a) * d * (h / 2 - 8)
        r = max(3.0, 17 * (1.0 - 0.7 * min(1.0, d)) * rng.uniform(0.55, 1.0))
        x = min(w - r - 1, max(r + 1, x))
        y = min(h - r - 1, max(r + 1, y))
        fill = rng.choice((CAVE, CAVE_LIGHT, STONE_DARK, STONE))
        parts.append((d, _rock(rng, x, y, r, None, fill, INK, 0.9)))
    parts.sort(key=lambda t: -t[0])
    return _svg(w, h, "".join(p for _, p in parts))


def campfire(rng):
    w = h = 70
    c = 35
    parts = ['<circle cx="%d" cy="%d" r="22" fill="#3b3029" opacity="0.85"/>' % (c, c)]
    n = rng.randint(8, 11)
    for k in range(n):
        a = k * 2 * math.pi / n + rng.uniform(-0.1, 0.1)
        parts.append(_rock(rng, c + math.cos(a) * 26, c + math.sin(a) * 26, rng.uniform(5, 7),
                           None, rng.choice((STONE, STONE_DARK)), INK, 0.9))
    # Logs crossed over the coals.
    turn = rng.uniform(0, 180)
    for k in range(rng.choice((2, 3))):
        ang = turn + k * 180 / 3 * (1 if k % 2 else -1)
        parts.append('<g transform="rotate(%.1f %d %d)"><rect x="%d" y="%d" width="32" height="7" rx="3" '
                     'fill="%s" stroke="%s" stroke-width="0.9"/><circle cx="%d" cy="%d" r="2.6" fill="#3a2c1e"/></g>'
                     % (ang, c, c, c - 16, c - 3.5, WOOD_DARK, INK, c + 13, c))
    for k in range(rng.randint(4, 6)):
        x, y = c + rng.uniform(-7, 7), c + rng.uniform(-7, 7)
        r = rng.uniform(4, 8)
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.85"/>' % (x, y, r, EMBER))
    parts.append('<circle cx="%d" cy="%d" r="6" fill="%s" opacity="0.95"/>' % (c, c, FLAME))
    parts.append('<circle cx="%.1f" cy="%.1f" r="2.6" fill="%s"/>' % (c - 1, c - 1, FLAME_HOT))
    return _svg(w, h, "".join(parts))


def altar(rng):
    w, h = 124, 66
    cloth = rng.choice(CLOTHS)
    parts = [
        '<rect x="0" y="0" width="%d" height="%d" rx="2" fill="%s" stroke="%s" stroke-width="1.4"/>' % (w, h, STONE_DARK, INK),
        '<rect x="5" y="5" width="%d" height="%d" fill="%s" stroke="%s" stroke-width="1"/>' % (w - 10, h - 10, STONE, INK_SOFT),
        '<path d="M5,%d L5,5 L%d,5" stroke="#d6ccb8" stroke-width="2" opacity="0.8"/>' % (h - 5, w - 5),
    ]
    if rng.random() < 0.67:
        # A runner laid across the top and hanging over the front.
        parts.append('<rect x="%.1f" y="0" width="30" height="%d" fill="%s" stroke="%s" stroke-width="1"/>'
                     % (w / 2 - 15, h + 4, cloth, INK))
        parts.append('<path d="M%.1f,%d l7.5,-4 l7.5,4 l7.5,-4 l7.5,4" stroke="%s" stroke-width="1" fill="%s"/>'
                     % (w / 2 - 15, h + 4, INK, cloth))
    else:
        parts.append('<circle cx="%.1f" cy="%.1f" r="10" fill="#7a2a22" stroke="%s" stroke-width="1"/>' % (w / 2, h / 2, INK))
        parts.append('<path d="M%.1f,%.1f l-6,9 M%.1f,%.1f l7,7" stroke="#7a2a22" stroke-width="2.4"/>'
                     % (w / 2 - 6, h / 2 + 6, w / 2 + 6, h / 2 + 6))
    for x in (16, w - 16):
        parts.append('<circle cx="%d" cy="%.1f" r="5.5" fill="%s" stroke="%s" stroke-width="0.9"/>'
                     '<circle cx="%d" cy="%.1f" r="2.4" fill="%s"/><circle cx="%d" cy="%.1f" r="1" fill="%s"/>'
                     % (x, h / 2, FILL_LIGHT, INK, x, h / 2, FLAME, x, h / 2, FLAME_HOT))
    return _svg(w, h, "".join(parts))


def stairs(rng):
    w, h = 70, 140
    steps = rng.choice((7, 8, 9))
    parts = ['<rect x="0" y="0" width="%d" height="%d" fill="%s" stroke="%s" stroke-width="1.4"/>' % (w, h, STONE_DARK, INK)]
    # Going down, each tread a little darker than the one above it.
    for k in range(steps):
        y = 4 + k * (h - 8) / steps
        sh = (h - 8) / steps
        t = k / max(1, steps - 1)
        grey = int(196 - 110 * t)
        parts.append('<rect x="5" y="%.1f" width="%d" height="%.1f" fill="rgb(%d,%d,%d)"/>'
                     % (y, w - 10, sh, grey, grey - 8, grey - 20))
        parts.append('<line x1="5" y1="%.1f" x2="%d" y2="%.1f" stroke="%s" stroke-width="1.1"/>' % (y + sh, w - 5, y + sh, INK))
        parts.append('<line x1="5" y1="%.1f" x2="%d" y2="%.1f" stroke="#e4dccb" stroke-width="0.8" opacity="0.6"/>'
                     % (y + 1, w - 5, y + 1))
    parts.append('<path d="M%.1f,%d l0,30 l-6,-7 M%.1f,%d l6,-7" stroke="%s" stroke-width="1.6" opacity="0.65"/>'
                 % (w / 2, 14, w / 2, 44, INK))
    parts.append('<rect x="5" y="4" width="%d" height="%d" stroke="%s" stroke-width="1"/>' % (w - 10, h - 8, INK))
    return _svg(w, h, "".join(parts))


def brazier(rng):
    w = h = 56
    c = 28
    parts = []
    turn = rng.uniform(0, 120)
    for k in range(3):
        a = math.radians(turn + k * 120)
        parts.append('<line x1="%d" y1="%d" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="3.2"/>'
                     % (c, c, c + math.cos(a) * 25, c + math.sin(a) * 25, IRON))
        parts.append('<circle cx="%.1f" cy="%.1f" r="2.4" fill="%s" stroke="%s" stroke-width="0.7"/>'
                     % (c + math.cos(a) * 25, c + math.sin(a) * 25, IRON, INK))
    parts.append('<circle cx="%d" cy="%d" r="17" fill="%s" stroke="%s" stroke-width="1.4"/>' % (c, c, IRON, INK))
    parts.append('<circle cx="%d" cy="%d" r="13" fill="#2b211b"/>' % (c, c))
    for _ in range(rng.randint(7, 11)):
        x, y = c + rng.uniform(-8, 8), c + rng.uniform(-8, 8)
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.9"/>'
                     % (x, y, rng.uniform(2, 4), rng.choice((EMBER, EMBER, "#b2441f", FLAME))))
    parts.append('<circle cx="%d" cy="%d" r="4" fill="%s" opacity="0.9"/>' % (c, c, FLAME_HOT))
    parts.append('<circle cx="%d" cy="%d" r="15.5" stroke="%s" stroke-width="1" opacity="0.6"/>' % (c, c, BRASS))
    return _svg(w, h, "".join(parts))


def mushrooms(rng):
    w = h = 84
    cap = rng.choice(FUNGUS)
    parts = []
    caps = []
    for _ in range(rng.randint(4, 8)):
        for _try in range(20):
            r = rng.uniform(7, 17)
            x, y = rng.uniform(r + 2, w - r - 2), rng.uniform(r + 2, h - r - 2)
            if all(math.hypot(x - cx, y - cy) > (r + cr) * 0.75 for cx, cy, cr in caps):
                caps.append((x, y, r))
                break
    for x, y, r in sorted(caps, key=lambda c: c[2]):
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#000" opacity="0.2"/>' % (x + r * 0.2, y + r * 0.25, r))
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="1"/>' % (x, y, r, cap, INK))
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#fff" opacity="0.18"/>'
                     % (x - r * 0.25, y - r * 0.3, r * 0.55))
        for _ in range(int(r / 4)):
            a, d = rng.uniform(0, math.pi * 2), rng.uniform(0.2, 0.7) * r
            parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#f4ecd8" opacity="0.85"/>'
                         % (x + math.cos(a) * d, y + math.sin(a) * d, rng.uniform(0.8, 1.8)))
    return _svg(w, h, "".join(parts))


# ------------------------------------------------------------------ fittings
#
# Plans at the same five feet to seventy pixels: what is built into a room
# rather than carried into it, and the heavier things a workshop or a keep has
# standing about. Added 2026-10-08 (art version 4).

STEEL = "#7c7a78"
STEEL_LIGHT = "#a9a6a2"
SOOT = "#2a2522"


def door(rng):
    # A door is drawn in its frame across a 70 px wall gap, the leaf swung open
    # a little, so it can be laid over a wall at a scale of 1.
    w, h = 84, 70
    body, light, dark = _wood(rng)
    swing = rng.uniform(10, 26)
    parts = [
        '<rect x="0" y="27" width="8" height="16" fill="%s" stroke="%s" stroke-width="1.2"/>' % (STONE_DARK, INK),
        '<rect x="%d" y="27" width="8" height="16" fill="%s" stroke="%s" stroke-width="1.2"/>' % (w - 8, STONE_DARK, INK),
        '<line x1="8" y1="35" x2="%d" y2="35" stroke="%s" stroke-width="1" stroke-dasharray="2 3" opacity="0.6"/>'
        % (w - 8, INK_SOFT),
        # The arc the leaf sweeps, so it reads as a door and not a plank.
        '<path d="M%d,35 A%d,%d 0 0 0 %.1f,%.1f" stroke="%s" stroke-width="0.9" stroke-dasharray="3 2" opacity="0.7"/>'
        % (w - 8, w - 16, w - 16, 8 + (w - 16) * math.cos(math.radians(swing)),
           35 - (w - 16) * math.sin(math.radians(swing)), INK_SOFT),
        '<g transform="rotate(%.1f 8 35)">' % -swing,
        '<rect x="8" y="31" width="%d" height="8" fill="%s" stroke="%s" stroke-width="1.2"/>' % (w - 16, body, INK),
        _boards(8, 31, w - 16, 8, 2, True, dark, 0.5),
        '<line x1="9" y1="32.5" x2="%d" y2="32.5" stroke="%s" stroke-width="1" opacity="0.7"/>' % (w - 9, light),
        '<rect x="13" y="30" width="5" height="10" fill="%s"/>' % IRON,
        '<rect x="%d" y="30" width="5" height="10" fill="%s"/>' % (w - 30, IRON),
        '<circle cx="%d" cy="35" r="2" fill="%s" stroke="%s" stroke-width="0.6"/>' % (w - 14, BRASS, INK),
        '</g>',
    ]
    return _svg(w, h, "".join(parts))


def portcullis(rng):
    w, h = 148, 40
    bars = rng.choice((6, 7, 8))
    parts = [
        '<rect x="0" y="8" width="14" height="24" fill="%s" stroke="%s" stroke-width="1.3"/>' % (STONE_DARK, INK),
        '<rect x="%d" y="8" width="14" height="24" fill="%s" stroke="%s" stroke-width="1.3"/>' % (w - 14, STONE_DARK, INK),
        # The slot the grate drops through, seen from above.
        '<rect x="14" y="15" width="%d" height="10" fill="%s" opacity="0.85"/>' % (w - 28, SOOT),
    ]
    for k in range(bars):
        x = 18 + (w - 36) * k / (bars - 1)
        parts.append('<rect x="%.1f" y="12" width="4" height="16" rx="1" fill="%s" stroke="%s" stroke-width="0.8"/>'
                     % (x - 2, STEEL, INK))
        parts.append('<path d="M%.1f,12 l2,-4 l2,4" fill="%s" stroke="%s" stroke-width="0.7"/>' % (x - 2, STEEL_LIGHT, INK))
    parts.append('<rect x="14" y="18" width="%d" height="4" fill="%s" stroke="%s" stroke-width="0.8"/>' % (w - 28, IRON, INK))
    for x in (6, w - 8):
        parts.append('<circle cx="%d" cy="20" r="2.4" fill="%s" stroke="%s" stroke-width="0.7"/>' % (x + 1, IRON, INK))
    if rng.random() < 0.5:
        parts.append('<path d="M%d,30 l6,4 l8,-2" stroke="%s" stroke-width="0.8" opacity="0.7"/>' % (w // 3, INK_SOFT))
    return _svg(w, h, "".join(parts))


def trapdoor(rng):
    w = h = 70
    body, light, dark = _wood(rng)
    open_ = rng.random() < 0.34
    parts = ['<rect x="2" y="2" width="66" height="66" fill="%s" stroke="%s" stroke-width="1.4"/>' % (dark, INK)]
    if open_:
        # The hatch thrown back, and a ladder going down into the dark.
        parts.append('<rect x="8" y="8" width="54" height="54" fill="%s"/>' % SOOT)
        for k in range(5):
            y = 14 + k * 10
            parts.append('<rect x="20" y="%d" width="30" height="3" fill="%s" opacity="%.2f"/>' % (y, body, 1 - k * 0.16))
        parts.append('<rect x="18" y="10" width="3" height="52" fill="%s"/><rect x="49" y="10" width="3" height="52" fill="%s"/>'
                     % (body, body))
    else:
        parts.append('<rect x="8" y="8" width="54" height="54" fill="%s" stroke="%s" stroke-width="1"/>' % (body, INK))
        parts.append(_boards(8, 8, 54, 54, rng.choice((4, 5)), rng.random() < 0.5, dark))
        for y in (16, 54):
            parts.append('<rect x="8" y="%d" width="54" height="4" fill="%s"/>' % (y - 2, IRON))
            for x in (12, 58):
                parts.append('<circle cx="%d" cy="%d" r="1" fill="%s"/>' % (x, y, BRASS))
        parts.append('<circle cx="35" cy="35" r="5" stroke="%s" stroke-width="2"/>' % IRON)
        parts.append('<path d="M8,62 L8,8 L62,8" stroke="%s" stroke-width="1.6" opacity="0.6"/>' % light)
    return _svg(w, h, "".join(parts))


def sconce(rng):
    # Set against the north edge of its box, which is where the wall goes: a
    # bracket off the stone, the torch in it, and the light it throws.
    w, h = 56, 48
    lit = rng.random() < 0.8
    parts = []
    if lit:
        parts.append('<circle cx="28" cy="20" r="18" fill="%s" opacity="0.18"/>' % FLAME)
        parts.append('<circle cx="28" cy="20" r="11" fill="%s" opacity="0.22"/>' % FLAME)
    parts += [
        '<rect x="16" y="0" width="24" height="6" fill="%s" stroke="%s" stroke-width="1.1"/>' % (IRON, INK),
        '<path d="M22,6 L25,16 M34,6 L31,16" stroke="%s" stroke-width="2.2"/>' % IRON,
        '<circle cx="28" cy="19" r="6" fill="%s" stroke="%s" stroke-width="1.1"/>' % (IRON, INK),
        '<circle cx="28" cy="19" r="3.6" fill="%s"/>' % (WOOD_DARK if not lit else EMBER),
    ]
    if lit:
        parts.append('<circle cx="28" cy="20" r="2.4" fill="%s"/>' % FLAME)
        parts.append('<circle cx="27.5" cy="19.5" r="1.1" fill="%s"/>' % FLAME_HOT)
    return _svg(w, h, "".join(parts))


def statue(rng):
    w = h = 92
    c = 46
    stone = rng.choice(((STONE, "#d6ccb8", STONE_DARK), ("#c8c2b4", "#e4ded0", "#948e80"),
                        ("#8f8a82", "#b2ada4", "#66625b")))
    body, light, dark = stone
    turn = rng.uniform(0, 360)
    parts = [
        '<rect x="4" y="4" width="84" height="84" rx="4" fill="%s" stroke="%s" stroke-width="1.4"/>' % (CAVE_DARK, INK),
        '<rect x="12" y="12" width="68" height="68" rx="2" fill="%s" stroke="%s" stroke-width="1.1"/>' % (dark, INK),
        '<path d="M12,80 L12,12 L80,12" stroke="%s" stroke-width="2" opacity="0.6"/>' % light,
        '<g transform="rotate(%.1f %d %d)">' % (turn, c, c),
        # A robed figure from above: the hem, the shoulders, the head, and one
        # arm held out with something in the hand.
        '<ellipse cx="%d" cy="%d" rx="24" ry="20" fill="%s" stroke="%s" stroke-width="1.1"/>' % (c, c + 3, body, INK),
        '<path d="M%d,%d q8,-6 16,0 M%d,%d q-8,6 -16,0" stroke="%s" stroke-width="0.8" opacity="0.7"/>'
        % (c - 18, c + 8, c + 18, c - 2, dark),
        '<ellipse cx="%d" cy="%d" rx="17" ry="9" fill="%s" stroke="%s" stroke-width="1"/>' % (c, c - 2, light, INK),
        '<circle cx="%d" cy="%d" r="7" fill="%s" stroke="%s" stroke-width="1"/>' % (c, c - 3, body, INK),
        '<path d="M%d,%d l16,-12" stroke="%s" stroke-width="4.5" stroke-linecap="round"/>' % (c + 12, c - 4, body),
        '<path d="M%d,%d l16,-12" stroke="%s" stroke-width="0.9" fill="none"/>' % (c + 12, c - 6.5, INK),
        '<circle cx="%d" cy="%d" r="%.1f" fill="%s" stroke="%s" stroke-width="0.9"/>'
        % (c + 29, c - 17, rng.uniform(3, 5), light, INK),
        '</g>',
    ]
    if rng.random() < 0.5:
        parts.append('<path d="M%d,%d l5,7 l-3,6" stroke="%s" stroke-width="0.8" opacity="0.7"/>'
                     % (rng.randint(20, 70), rng.randint(16, 30), INK_SOFT))
    return _svg(w, h, "".join(parts))


def anvil(rng):
    w, h = 84, 70
    parts = [
        # The stump it stands on, then the anvil across it: horn to the west.
        '<circle cx="46" cy="35" r="28" fill="%s" stroke="%s" stroke-width="1.2"/>' % (WOOD, INK),
        '<circle cx="46" cy="35" r="20" stroke="%s" stroke-width="0.8" opacity="0.6"/>' % WOOD_DARK,
        '<circle cx="46" cy="35" r="11" stroke="%s" stroke-width="0.8" opacity="0.6"/>' % WOOD_DARK,
        '<path d="M4,35 Q14,25 28,24 L72,24 L72,46 L28,46 Q14,45 4,35 Z" fill="%s" stroke="%s" stroke-width="1.3"/>'
        % (STEEL, INK),
        '<path d="M8,34 Q16,28 28,27.5 L70,27.5" stroke="%s" stroke-width="2" opacity="0.8"/>' % STEEL_LIGHT,
        '<rect x="60" y="30" width="5" height="5" fill="%s"/>' % SOOT,
        '<circle cx="54" cy="40" r="1.6" fill="%s"/>' % SOOT,
    ]
    if rng.random() < 0.6:
        # A hammer left on it.
        a = rng.uniform(-30, 30)
        parts.append('<g transform="rotate(%.1f 46 35)"><rect x="30" y="49" width="30" height="4" rx="1.5" fill="%s" '
                     'stroke="%s" stroke-width="0.8"/><rect x="56" y="45" width="8" height="12" rx="1" fill="%s" '
                     'stroke="%s" stroke-width="0.9"/></g>' % (a, WOOD_LIGHT, INK, IRON, INK))
    return _svg(w, h, "".join(parts))


def cauldron(rng):
    w = h = 76
    c = 38
    brew = rng.choice(("#5d7a3a", "#7a3a5a", "#3a6a7a", "#8a6a2a"))
    parts = []
    for k in range(3):
        a = math.radians(rng.uniform(0, 30) + k * 120)
        parts.append('<circle cx="%.1f" cy="%.1f" r="4" fill="%s" stroke="%s" stroke-width="0.8"/>'
                     % (c + math.cos(a) * 30, c + math.sin(a) * 30, IRON, INK))
    parts += [
        '<circle cx="%d" cy="%d" r="29" fill="%s" stroke="%s" stroke-width="1.4"/>' % (c, c, IRON, INK),
        '<path d="M%d,%d A26,26 0 0 1 %d,%d" stroke="%s" stroke-width="2" opacity="0.6"/>' % (c - 24, c + 4, c + 4, c - 24, STEEL),
        '<circle cx="%d" cy="%d" r="22" fill="%s" stroke="%s" stroke-width="1"/>' % (c, c, brew, SOOT),
    ]
    for _ in range(rng.randint(4, 7)):
        a, d = rng.uniform(0, math.pi * 2), rng.uniform(0, 15)
        r = rng.uniform(1.5, 4)
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" stroke="#ffffff" stroke-width="0.8" opacity="0.45"/>'
                     % (c + math.cos(a) * d, c + math.sin(a) * d, r))
    parts.append('<path d="M%d,%d q4,-4 8,0" stroke="#ffffff" stroke-width="1" opacity="0.35"/>' % (c - 10, c - 6))
    # The handle laid down across the rim.
    parts.append('<path d="M%d,%d A31,31 0 0 0 %d,%d" stroke="%s" stroke-width="2.2"/>' % (c - 29, c + 6, c + 29, c + 6, IRON))
    return _svg(w, h, "".join(parts))


def chair(rng):
    w, h = 44, 44
    body, light, dark = _wood(rng)
    back = rng.choice(("plain", "spindle"))
    parts = [
        '<rect x="5" y="9" width="34" height="31" rx="3" fill="%s" stroke="%s" stroke-width="1.2"/>' % (body, INK),
        _boards(5, 9, 34, 31, 3, False, dark, 0.45),
        '<path d="M6,39 L6,10 L38,10" stroke="%s" stroke-width="1.4" opacity="0.6"/>' % light,
        '<rect x="3" y="2" width="38" height="8" rx="2" fill="%s" stroke="%s" stroke-width="1.2"/>' % (dark, INK),
    ]
    if back == "spindle":
        for x in (12, 19, 26, 33):
            parts.append('<circle cx="%d" cy="6" r="1.4" fill="%s"/>' % (x, light))
    if rng.random() < 0.4:
        parts.append('<rect x="10" y="15" width="24" height="20" rx="4" fill="%s" stroke="%s" stroke-width="0.8" opacity="0.95"/>'
                     % (rng.choice(CLOTHS), INK))
    return _svg(w, h, "".join(parts))


# ---------------------------------------------- the camp and the market
#
# What stands outdoors on a battle map: the camp the party walks into, the
# market square, the road out of town. Plans again, at seventy pixels to five
# feet, lit from the north-west. Added 2026-10-09 (art version 5).

CANVAS = ["#d9c9a3", "#c2b48c", "#a99c7a", "#b58a5c", "#8c9a7a"]
HAY = "#d6b25e"
HAY_LIGHT = "#ecd38c"
HAY_DARK = "#a8843e"


def tent(rng):
    w = h = 140
    cloth = rng.choice(CANVAS)
    if rng.random() < 0.34:
        # A bell tent: a cone of canvas round one pole, its seams running in.
        c, r = 70, 54
        parts = []
        for k in range(10):
            a = math.radians(k * 36 + rng.uniform(-4, 4))
            px, py = c + math.cos(a) * (r + 10), c + math.sin(a) * (r + 10)
            parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.8" opacity="0.7"/>'
                         % (c + math.cos(a) * r, c + math.sin(a) * r, px, py, INK_SOFT))
            parts.append('<circle cx="%.1f" cy="%.1f" r="1.6" fill="%s"/>' % (px, py, WOOD_DARK))
        parts.append('<circle cx="%d" cy="%d" r="%d" fill="%s" stroke="%s" stroke-width="1.4"/>' % (c, c, r, cloth, INK))
        # The shaded half, away from the light.
        parts.append('<path d="M%.1f,%.1f A%d,%d 0 0 1 %.1f,%.1f L%d,%d Z" fill="%s" opacity="0.28"/>'
                     % (c + r * 0.707, c - r * 0.707, r, r, c - r * 0.707, c + r * 0.707, c, c, INK))
        for k in range(8):
            a = math.radians(k * 45 + 22.5)
            parts.append('<line x1="%d" y1="%d" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.8" opacity="0.6"/>'
                         % (c, c, c + math.cos(a) * r, c + math.sin(a) * r, INK_SOFT))
        # The door flap, tied back.
        parts.append('<path d="M%d,%d L%d,%d L%d,%d" fill="%s" stroke="%s" stroke-width="1"/>'
                     % (c - 9, c + r - 2, c, c + r + 8, c + 9, c + r - 2, FILL_DARK, INK))
        parts.append('<circle cx="%d" cy="%d" r="3.5" fill="%s" stroke="%s" stroke-width="0.8"/>' % (c, c, WOOD_LIGHT, INK))
        return _svg(w, h, "".join(parts))
    # A ridge tent: two pitched halves either side of the ridge pole, guy
    # ropes out to pegs, the flap open at the south end.
    x0, x1, y0, y1 = 34, 106, 18, 122
    parts = []
    for gx, gy, px, py in ((x0, y0 + 10, 8, y0), (x1, y0 + 10, 132, y0), (x0, y1 - 10, 8, y1),
                           (x1, y1 - 10, 132, y1), (x0, 70, 6, 70), (x1, 70, 134, 70)):
        parts.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="0.8" opacity="0.75"/>'
                     % (gx, gy, px, py, INK_SOFT))
        parts.append('<rect x="%d" y="%d" width="3" height="3" fill="%s"/>' % (px - 1, py - 1, WOOD_DARK))
    parts += [
        '<rect x="%d" y="%d" width="%d" height="%d" fill="%s" stroke="%s" stroke-width="1.4"/>'
        % (x0, y0, x1 - x0, y1 - y0, cloth, INK),
        '<rect x="70" y="%d" width="%d" height="%d" fill="%s" opacity="0.26"/>' % (y0, x1 - 70, y1 - y0, INK),
        '<line x1="70" y1="%d" x2="70" y2="%d" stroke="%s" stroke-width="2"/>' % (y0 - 4, y1 + 4, WOOD_DARK),
        '<line x1="%d" y1="%d" x2="68" y2="%d" stroke="%s" stroke-width="1.2" opacity="0.7"/>' % (x0 + 2, y0 + 2, y0 + 2, FILL_LIGHT),
    ]
    for k in range(1, 4):
        y = y0 + (y1 - y0) * k / 4
        parts.append('<line x1="%d" y1="%.1f" x2="%d" y2="%.1f" stroke="%s" stroke-width="0.7" opacity="0.5"/>'
                     % (x0, y, x1, y, INK_SOFT))
    parts.append('<path d="M70,%d L%d,%d L70,%d Z" fill="%s" stroke="%s" stroke-width="1"/>'
                 % (y1, x0 + 8, y1 + 12, y1 - 4, FILL_DARK, INK))
    if rng.random() < 0.5:
        parts.append('<path d="M%d,%d l6,6 l-3,3 l-6,-6 Z" fill="%s" stroke="%s" stroke-width="0.7"/>'
                     % (x1 - 18, y0 + 14, rng.choice(CLOTHS), INK))
    return _svg(w, h, "".join(parts))


def market_stall(rng):
    w, h = 140, 96
    cloth = rng.choice(CLOTHS)
    body, light, dark = _wood(rng)
    parts = [
        # The counter and the goods set out on it, south of the awning.
        '<rect x="8" y="56" width="124" height="30" fill="%s" stroke="%s" stroke-width="1.2"/>' % (body, INK),
        _boards(8, 56, 124, 30, 2, True, dark, 0.5),
    ]
    goods = rng.choice(("fruit", "cloth", "pots"))
    for k in range(5):
        cx = 18 + k * 26
        parts.append('<rect x="%d" y="60" width="22" height="22" fill="%s" stroke="%s" stroke-width="0.8"/>'
                     % (cx - 4, dark, INK))
        if goods == "fruit":
            col = rng.choice(("#b8442e", "#d79a2c", "#7a9a3a", "#8a3a5a"))
            for j in range(5):
                parts.append('<circle cx="%.1f" cy="%.1f" r="3.2" fill="%s" stroke="%s" stroke-width="0.5"/>'
                             % (cx + 2 + (j % 3) * 5, 65 + (j // 3) * 7 + (j % 2), col, INK))
        elif goods == "cloth":
            parts.append('<rect x="%d" y="63" width="16" height="16" fill="%s" stroke="%s" stroke-width="0.6"/>'
                         % (cx - 1, rng.choice(CLOTHS), INK))
            parts.append('<line x1="%d" y1="67" x2="%d" y2="67" stroke="#ffffff" stroke-width="0.8" opacity="0.4"/>' % (cx, cx + 14))
        else:
            parts.append('<circle cx="%d" cy="71" r="7" fill="#a8613f" stroke="%s" stroke-width="0.8"/>' % (cx + 7, INK))
            parts.append('<circle cx="%d" cy="71" r="3" fill="%s"/>' % (cx + 7, SOOT))
    # The awning: stripes of a dyed cloth and undyed, overhanging the back.
    parts.append('<rect x="2" y="4" width="136" height="50" fill="%s" stroke="%s" stroke-width="1.3"/>' % (FILL_LIGHT, INK))
    for k in range(0, 8, 2):
        parts.append('<rect x="%d" y="4" width="17" height="50" fill="%s"/>' % (2 + k * 17, cloth))
    parts.append('<rect x="2" y="29" width="136" height="25" fill="%s" opacity="0.22"/>' % INK)
    parts.append('<path d="M2,54 %s" stroke="%s" stroke-width="1.2"/>'
                 % (" ".join("q8.5,6 17,0" for _ in range(8)), INK))
    parts.append('<rect x="2" y="4" width="136" height="50" stroke="%s" stroke-width="1.3"/>' % INK)
    return _svg(w, h, "".join(parts))


def signpost(rng):
    w = h = 84
    c = 42
    body, light, dark = _wood(rng)
    parts = []
    arms = rng.choice((2, 3, 3, 4))
    start = rng.uniform(0, 360)
    # Two arms set straight across each other read as one plank, so a pair
    # is set at an angle; more than two share the circle out.
    spread = [0, rng.uniform(80, 140)] if arms == 2 else [k * 360 / arms + rng.uniform(-25, 25) for k in range(arms)]
    for k in range(arms):
        a = start + spread[k]
        parts.append('<g transform="rotate(%.1f %d %d)">' % (a, c, c))
        parts.append('<path d="M%d,%d L%d,%d L%d,%d L%d,%d L%d,%d Z" fill="%s" stroke="%s" stroke-width="1"/>'
                     % (c, c - 4, c + 30, c - 4, c + 37, c, c + 30, c + 4, c, c + 4, body, INK))
        parts.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="0.8" opacity="0.7"/>'
                     % (c + 4, c - 2.5, c + 30, c - 2.5, light))
        parts.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="0.7" opacity="0.6"/>'
                     % (c + 10, c + 1, c + 26, c + 1, INK_SOFT))
        parts.append('</g>')
    parts.append('<circle cx="%d" cy="%d" r="6" fill="%s" stroke="%s" stroke-width="1.2"/>' % (c, c, dark, INK))
    parts.append('<circle cx="%d" cy="%d" r="2.5" stroke="%s" stroke-width="0.7" opacity="0.7"/>' % (c, c, light))
    return _svg(w, h, "".join(parts))


def weapon_rack(rng):
    w, h = 112, 48
    body, light, dark = _wood(rng)
    parts = [
        '<rect x="2" y="8" width="108" height="8" fill="%s" stroke="%s" stroke-width="1.1"/>' % (body, INK),
        '<rect x="2" y="32" width="108" height="8" fill="%s" stroke="%s" stroke-width="1.1"/>' % (body, INK),
        '<rect x="2" y="8" width="6" height="32" fill="%s" stroke="%s" stroke-width="1"/>' % (dark, INK),
        '<rect x="104" y="8" width="6" height="32" fill="%s" stroke="%s" stroke-width="1"/>' % (dark, INK),
        '<line x1="3" y1="10" x2="109" y2="10" stroke="%s" stroke-width="1" opacity="0.7"/>' % light,
    ]
    x = 16
    while x < 100:
        kind = rng.choice(("spear", "sword", "axe", "spear"))
        if kind == "spear":
            parts.append('<line x1="%d" y1="0" x2="%d" y2="48" stroke="%s" stroke-width="2.4"/>' % (x, x, WOOD_DARK))
            parts.append('<path d="M%d,-2 l-3.5,8 l3.5,4 l3.5,-4 Z" fill="%s" stroke="%s" stroke-width="0.7"/>'
                         % (x, STEEL_LIGHT, INK))
            x += rng.randint(10, 14)
        elif kind == "sword":
            parts.append('<path d="M%d,2 l3,4 l0,30 l-6,0 l0,-30 Z" fill="%s" stroke="%s" stroke-width="0.7"/>'
                         % (x, STEEL_LIGHT, INK))
            parts.append('<rect x="%d" y="36" width="12" height="3" fill="%s" stroke="%s" stroke-width="0.6"/>' % (x - 6, BRASS, INK))
            parts.append('<rect x="%d" y="39" width="3" height="8" fill="%s"/>' % (x - 1.5, WOOD_DARK))
            x += rng.randint(13, 16)
        else:
            parts.append('<line x1="%d" y1="4" x2="%d" y2="46" stroke="%s" stroke-width="2.6"/>' % (x, x, WOOD))
            parts.append('<path d="M%d,6 q9,2 9,9 q-9,-1 -9,4 Z" fill="%s" stroke="%s" stroke-width="0.8"/>'
                         % (x, STEEL, INK))
            x += rng.randint(15, 18)
    return _svg(w, h, "".join(parts))


def bedroll(rng):
    w, h = 44, 92
    cloth = rng.choice(CLOTHS + CANVAS[:2])
    parts = []
    if rng.random() < 0.5:
        # Laid out to sleep in, the blanket turned back at the head.
        parts += [
            '<rect x="6" y="6" width="32" height="80" rx="5" fill="%s" stroke="%s" stroke-width="1.2"/>' % (cloth, INK),
            '<rect x="6" y="24" width="32" height="62" rx="4" fill="%s" opacity="0.25"/>' % INK,
            '<path d="M6,26 q16,-6 32,0" stroke="%s" stroke-width="1.4"/>' % INK,
            '<rect x="11" y="9" width="22" height="13" rx="5" fill="%s" stroke="%s" stroke-width="1"/>' % (FILL_LIGHT, INK),
            '<line x1="8" y1="40" x2="36" y2="40" stroke="%s" stroke-width="0.7" opacity="0.5"/>' % INK_SOFT,
            '<line x1="8" y1="62" x2="36" y2="62" stroke="%s" stroke-width="0.7" opacity="0.5"/>' % INK_SOFT,
        ]
    else:
        # Rolled and tied, with a pack beside it.
        parts += [
            '<rect x="4" y="30" width="36" height="22" rx="10" fill="%s" stroke="%s" stroke-width="1.2"/>' % (cloth, INK),
            '<path d="M8,34 q14,-4 28,0" stroke="#ffffff" stroke-width="1.2" opacity="0.35"/>',
            '<line x1="13" y1="30" x2="13" y2="52" stroke="%s" stroke-width="1.8"/>' % WOOD_DARK,
            '<line x1="31" y1="30" x2="31" y2="52" stroke="%s" stroke-width="1.8"/>' % WOOD_DARK,
            '<rect x="10" y="60" width="24" height="24" rx="5" fill="%s" stroke="%s" stroke-width="1.1"/>' % (WOOD_LIGHT, INK),
            '<path d="M10,68 q12,6 24,0" fill="%s" stroke="%s" stroke-width="0.9"/>' % (WOOD, INK),
            '<rect x="20" y="70" width="4" height="5" fill="%s"/>' % BRASS,
        ]
    return _svg(w, h, "".join(parts))


def haystack(rng):
    w = h = 92
    c = 46
    r = rng.uniform(36, 41)
    parts = ['<circle cx="%d" cy="%d" r="%.1f" fill="%s" stroke="%s" stroke-width="1.3"/>' % (c, c, r, HAY, INK)]
    # The thatch of the top, laid in rings round the crown.
    for ring in (0.82, 0.6, 0.38):
        rr = r * ring
        for k in range(int(28 * ring)):
            a = rng.uniform(0, math.pi * 2)
            ln = rng.uniform(0.3, 0.6)
            parts.append('<path d="M%.1f,%.1f A%.1f,%.1f 0 0 1 %.1f,%.1f" stroke="%s" stroke-width="0.9" opacity="0.8"/>'
                         % (c + math.cos(a) * rr, c + math.sin(a) * rr, rr, rr,
                            c + math.cos(a + ln) * rr, c + math.sin(a + ln) * rr,
                            HAY_DARK if k % 3 else HAY_LIGHT))
    parts.append('<path d="M%.1f,%.1f A%.1f,%.1f 0 0 1 %.1f,%.1f L%d,%d Z" fill="%s" opacity="0.22"/>'
                 % (c + r * 0.707, c - r * 0.707, r, r, c - r * 0.707, c + r * 0.707, c, c, INK))
    for _ in range(rng.randint(5, 9)):
        a = rng.uniform(0, math.pi * 2)
        d = r + rng.uniform(1, 6)
        b = a + rng.uniform(-0.6, 0.6)
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.9"/>'
                     % (c + math.cos(a) * d, c + math.sin(a) * d, c + math.cos(a) * d + math.cos(b) * 7,
                        c + math.sin(a) * d + math.sin(b) * 7, HAY_DARK))
    parts.append('<circle cx="%d" cy="%d" r="4" fill="%s" stroke="%s" stroke-width="0.8"/>' % (c, c, HAY_LIGHT, INK))
    return _svg(w, h, "".join(parts))


def cart(rng):
    w, h = 84, 150
    body, light, dark = _wood(rng)
    parts = [
        # Shafts out to the north, for the horse or the ox.
        '<line x1="30" y1="2" x2="34" y2="48" stroke="%s" stroke-width="3"/>' % dark,
        '<line x1="54" y1="2" x2="50" y2="48" stroke="%s" stroke-width="3"/>' % dark,
        '<line x1="30" y1="10" x2="54" y2="10" stroke="%s" stroke-width="2"/>' % dark,
        # The wheels, seen edge on, either side of the axle.
        '<rect x="2" y="78" width="9" height="44" rx="3" fill="%s" stroke="%s" stroke-width="1.1"/>' % (WOOD_DARK, INK),
        '<rect x="73" y="78" width="9" height="44" rx="3" fill="%s" stroke="%s" stroke-width="1.1"/>' % (WOOD_DARK, INK),
        '<rect x="4" y="78" width="5" height="44" fill="%s" opacity="0.8"/>' % IRON,
        '<rect x="75" y="78" width="5" height="44" fill="%s" opacity="0.8"/>' % IRON,
        '<rect x="12" y="44" width="60" height="102" fill="%s" stroke="%s" stroke-width="1.3"/>' % (body, INK),
        '<rect x="16" y="48" width="52" height="94" fill="%s" stroke="%s" stroke-width="0.9"/>' % (dark, INK),
        _boards(16, 48, 52, 94, 5, False, body, 0.6),
        '<line x1="13" y1="45" x2="71" y2="45" stroke="%s" stroke-width="1.2" opacity="0.8"/>' % light,
        '<line x1="13" y1="45" x2="13" y2="145" stroke="%s" stroke-width="1.2" opacity="0.8"/>' % light,
    ]
    load = rng.choice(("sacks", "barrels", "empty", "sacks"))
    if load == "sacks":
        for k in range(rng.randint(3, 5)):
            x, y = 20 + (k % 2) * 22, 54 + (k // 2) * 28 + rng.uniform(-3, 3)
            parts.append('<rect x="%.1f" y="%.1f" width="22" height="26" rx="8" fill="%s" stroke="%s" stroke-width="0.9"/>'
                         % (x, y, rng.choice(CANVAS), INK))
            parts.append('<path d="M%.1f,%.1f l4,-3 l4,3" stroke="%s" stroke-width="0.9"/>' % (x + 7, y + 4, INK_SOFT))
    elif load == "barrels":
        for k in range(4):
            x, y = 29 + (k % 2) * 26, 70 + (k // 2) * 40
            parts.append('<circle cx="%d" cy="%d" r="12" fill="%s" stroke="%s" stroke-width="1"/>' % (x, y, WOOD_LIGHT, INK))
            parts.append('<circle cx="%d" cy="%d" r="9" stroke="%s" stroke-width="1.2"/>' % (x, y, IRON))
    return _svg(w, h, "".join(parts))


def woodpile(rng):
    w, h = 96, 60
    parts = ['<rect x="2" y="6" width="92" height="50" rx="3" fill="%s" opacity="0.35"/>' % SOOT]
    for row in range(3):
        y = 8 + row * 16
        x = 4 + rng.uniform(-2, 3)
        while x < 86:
            ln = rng.uniform(26, 40)
            ln = min(ln, 92 - x)
            if ln < 12:
                break
            bark = rng.choice((WOOD_DARK, "#5e4630", TRUNK))
            parts.append('<rect x="%.1f" y="%d" width="%.1f" height="14" rx="6" fill="%s" stroke="%s" stroke-width="1"/>'
                         % (x, y, ln, bark, INK))
            parts.append('<line x1="%.1f" y1="%d" x2="%.1f" y2="%d" stroke="%s" stroke-width="0.8" opacity="0.6"/>'
                         % (x + 4, y + 4, x + ln - 6, y + 4, WOOD_LIGHT))
            # The sawn end, rings and all.
            parts.append('<ellipse cx="%.1f" cy="%d" rx="4" ry="6.5" fill="%s" stroke="%s" stroke-width="0.8"/>'
                         % (x + ln - 4, y + 7, "#d8b688", INK))
            parts.append('<ellipse cx="%.1f" cy="%d" rx="1.8" ry="3" stroke="%s" stroke-width="0.6"/>'
                         % (x + ln - 4, y + 7, WOOD))
            x += ln + rng.uniform(0, 3)
    if rng.random() < 0.5:
        parts.append('<g transform="rotate(%.1f 70 30)"><rect x="56" y="27" width="30" height="4" rx="1.5" fill="%s" '
                     'stroke="%s" stroke-width="0.8"/><path d="M84,23 l8,4 l0,4 l-8,4 Z" fill="%s" stroke="%s" '
                     'stroke-width="0.8"/></g>' % (rng.uniform(-30, 30), WOOD_LIGHT, INK, STEEL, INK))
    return _svg(w, h, "".join(parts))


# The coast, added 2026-10-10 (art version 6): what lies along a shore, at
# both scales -- boats, a jetty and its gear for a harbour battle map, and a
# reef, a sea cliff and a wreck for a chart.
SEA_FOAM = "#e8f1f2"
SEA_SHALLOW = "#7fb3c4"
ROPE = "#b89a62"
CORK = "#c8954e"


def rowboat(rng):
    w, h = 140, 64
    body, light, dark = _wood(rng)
    paint = rng.choice((body, "#4a5f7d", "#8c4a3a", "#5d7046"))
    # The hull from above: a pointed bow to the east, a square transom west.
    hull = "M14,14 C50,6 96,8 134,32 C96,56 50,58 14,50 Z"
    inner = "M20,19 C52,13 92,15 122,32 C92,49 52,51 20,45 Z"
    parts = [
        '<path d="%s" fill="%s" stroke="%s" stroke-width="1.6"/>' % (hull, paint, INK),
        '<path d="%s" fill="%s" stroke="%s" stroke-width="0.9"/>' % (inner, body, INK),
        # Planking follows the hull's curve.
        '<path d="M22,26 C54,20 90,22 118,32 M22,38 C54,44 90,42 118,32" stroke="%s" stroke-width="0.7" opacity="0.6"/>' % dark,
        '<path d="M20,19 C52,13 92,15 122,32" stroke="%s" stroke-width="1" opacity="0.7"/>' % light,
        '<rect x="12" y="14" width="5" height="36" fill="%s" stroke="%s" stroke-width="1"/>' % (dark, INK),
    ]
    for x in (44, 76):
        parts.append('<rect x="%d" y="14" width="7" height="36" fill="%s" stroke="%s" stroke-width="0.9"/>' % (x, light, INK))
    if rng.random() < 0.5:
        # Oars shipped, lying along the thwarts.
        for y in (26, 36):
            parts.append('<line x1="24" y1="%d" x2="110" y2="%d" stroke="%s" stroke-width="2.4"/>' % (y, y + 1, WOOD_LIGHT))
            parts.append('<ellipse cx="102" cy="%d" rx="10" ry="3" fill="%s" stroke="%s" stroke-width="0.8"/>' % (y, WOOD_LIGHT, INK))
    else:
        # Oars out, blades in the water.
        for side in (-1, 1):
            y0 = 32 + side * 16
            parts.append('<line x1="58" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="2.4"/>' % (32 + side * 8, 48, y0 + side * 10, WOOD_LIGHT))
            parts.append('<ellipse cx="46" cy="%d" rx="8" ry="3" fill="%s" stroke="%s" stroke-width="0.8" '
                         'transform="rotate(%d 46 %d)"/>' % (y0 + side * 11, WOOD_LIGHT, INK, side * 30, y0 + side * 11))
    if rng.random() < 0.6:
        parts.append('<circle cx="104" cy="32" r="5" stroke="%s" stroke-width="1.6"/>' % ROPE)
        parts.append('<circle cx="104" cy="32" r="2.4" stroke="%s" stroke-width="1.2"/>' % ROPE)
    return _svg(w, h, "".join(parts))


def jetty(rng):
    w, h = 150, 60
    body, light, dark = _wood(rng)
    parts = []
    # Piles first, standing in the water below the deck's edge.
    for x in range(10, 146, 34):
        for y in (8, 52):
            parts.append('<circle cx="%d" cy="%d" r="5" fill="%s" stroke="%s" stroke-width="1"/>' % (x, y, dark, INK))
            parts.append('<circle cx="%d" cy="%d" r="7.5" stroke="%s" stroke-width="0.8" opacity="0.6"/>' % (x, y, SEA_FOAM))
    parts.append('<rect x="2" y="10" width="146" height="40" fill="%s" stroke="%s" stroke-width="1.4"/>' % (body, INK))
    x = 2.0
    while x < 146:
        bw = rng.uniform(5, 7.5)
        tone = rng.choice((body, light, dark))
        parts.append('<rect x="%.1f" y="10" width="%.1f" height="40" fill="%s" opacity="0.45"/>' % (x, bw, tone))
        parts.append('<line x1="%.1f" y1="10" x2="%.1f" y2="50" stroke="%s" stroke-width="0.7" opacity="0.7"/>' % (x, x, INK_SOFT))
        if rng.random() < 0.7:
            parts.append('<circle cx="%.1f" cy="14" r="0.8" fill="%s"/><circle cx="%.1f" cy="46" r="0.8" fill="%s"/>'
                         % (x + bw / 2, IRON, x + bw / 2, IRON))
        x += bw
    parts.append('<rect x="2" y="10" width="146" height="40" stroke="%s" stroke-width="1.4"/>' % INK)
    # A bollard, and a coil of rope beside it some of the time.
    bx = rng.choice((40, 76, 110))
    parts.append('<circle cx="%d" cy="16" r="4" fill="%s" stroke="%s" stroke-width="1"/>' % (bx, IRON, INK))
    if rng.random() < 0.6:
        parts.append('<circle cx="%d" cy="36" r="7" stroke="%s" stroke-width="2"/><circle cx="%d" cy="36" r="3.5" '
                     'stroke="%s" stroke-width="1.6"/>' % (bx + 16, ROPE, bx + 16, ROPE))
    return _svg(w, h, "".join(parts))


def anchor(rng):
    w, h = 72, 96
    metal = rng.choice((IRON, STEEL, "#5a4a3a"))
    parts = [
        # The shank, the ring at the top, the stock across it.
        '<line x1="36" y1="16" x2="36" y2="82" stroke="%s" stroke-width="5"/>' % INK,
        '<line x1="36" y1="16" x2="36" y2="82" stroke="%s" stroke-width="3"/>' % metal,
        '<circle cx="36" cy="10" r="6" stroke="%s" stroke-width="4"/>' % INK,
        '<circle cx="36" cy="10" r="6" stroke="%s" stroke-width="2"/>' % metal,
        '<rect x="16" y="22" width="40" height="6" rx="2" fill="%s" stroke="%s" stroke-width="1.1"/>' % (WOOD_DARK, INK),
        # The arms and their flukes.
        '<path d="M10,62 Q14,86 36,86 Q58,86 62,62" stroke="%s" stroke-width="5"/>' % INK,
        '<path d="M10,62 Q14,86 36,86 Q58,86 62,62" stroke="%s" stroke-width="3"/>' % metal,
        '<path d="M4,66 L10,54 L16,64 Z" fill="%s" stroke="%s" stroke-width="1"/>' % (metal, INK),
        '<path d="M68,66 L62,54 L56,64 Z" fill="%s" stroke="%s" stroke-width="1"/>' % (metal, INK),
        '<line x1="35" y1="20" x2="35" y2="80" stroke="#ffffff" stroke-width="0.8" opacity="0.3"/>',
    ]
    if rng.random() < 0.6:
        # A length of chain from the ring, hanging off to one side.
        side = rng.choice((-1, 1))
        x, y = 36 + side * 5, 8
        for _ in range(rng.randint(3, 5)):
            nx, ny = x + side * rng.uniform(4, 6), y + rng.uniform(5, 7)
            parts.append('<ellipse cx="%.1f" cy="%.1f" rx="4" ry="2.4" stroke="%s" stroke-width="1.3" '
                         'transform="rotate(%.1f %.1f %.1f)"/>' % ((x + nx) / 2, (y + ny) / 2, INK,
                                                                     math.degrees(math.atan2(ny - y, nx - x)), (x + nx) / 2, (y + ny) / 2))
            x, y = nx, ny
    return _svg(w, h, "".join(parts))


def fishing_net(rng):
    w, h = 120, 90
    parts = []
    # A net spread to dry: a ragged sheet of mesh, corks along its head rope.
    pts = []
    for k in range(14):
        a = k / 14 * math.pi * 2
        r = rng.uniform(34, 44)
        pts.append((60 + math.cos(a) * r * 1.3, 45 + math.sin(a) * r * 0.95))
    cid = "net%d" % rng.randint(0, 99999)
    parts.append('<clipPath id="%s"><polygon points="%s"/></clipPath>' % (cid, _pts(pts)))
    parts.append('<polygon points="%s" fill="%s" opacity="0.25"/>' % (_pts(pts), ROPE))
    mesh = []
    for k in range(-12, 13):
        o = k * 6
        mesh.append('<line x1="%d" y1="0" x2="%d" y2="90"/>' % (o, o + 90))
        mesh.append('<line x1="%d" y1="0" x2="%d" y2="90"/>' % (o + 120, o + 30))
    parts.append('<g clip-path="url(#%s)" stroke="%s" stroke-width="0.7" opacity="0.85">%s</g>' % (cid, INK_SOFT, "".join(mesh)))
    parts.append('<polygon points="%s" stroke="%s" stroke-width="1.6" opacity="0.9"/>' % (_pts(pts), ROPE))
    for x, y in pts[::2]:
        parts.append('<ellipse cx="%.1f" cy="%.1f" rx="3.4" ry="2.2" fill="%s" stroke="%s" stroke-width="0.7"/>' % (x, y, CORK, INK))
    if rng.random() < 0.5:
        # A pole it is hung from, across the north.
        parts.append('<line x1="4" y1="10" x2="116" y2="14" stroke="%s" stroke-width="3"/>' % WOOD_DARK)
        for x in (6, 114):
            parts.append('<circle cx="%d" cy="%d" r="4" fill="%s" stroke="%s" stroke-width="1"/>' % (x, 10 if x < 60 else 14, WOOD, INK))
    return _svg(w, h, "".join(parts))


def buoy(rng):
    w = h = 48
    c = 24
    colours = rng.choice((("#b8442e", FILL_LIGHT), ("#d79a2c", SOOT), ("#3e6e4a", FILL_LIGHT), ("#b8442e", "#3e6e4a")))
    parts = [
        '<circle cx="%d" cy="%d" r="21" stroke="%s" stroke-width="1.2" opacity="0.7"/>' % (c, c, SEA_FOAM),
        '<circle cx="%d" cy="%d" r="16" fill="%s" stroke="%s" stroke-width="1.4"/>' % (c, c, colours[0], INK),
    ]
    # Quartered, as a channel mark is, so it reads from across the water.
    parts.append('<path d="M%d,%d L%d,%d A16,16 0 0 1 %d,%d Z" fill="%s"/>' % (c, c, c, c - 16, c + 16, c, colours[1]))
    parts.append('<path d="M%d,%d L%d,%d A16,16 0 0 1 %d,%d Z" fill="%s"/>' % (c, c, c, c + 16, c - 16, c, colours[1]))
    parts.append('<circle cx="%d" cy="%d" r="16" stroke="%s" stroke-width="1.4"/>' % (c, c, INK))
    parts.append('<circle cx="%d" cy="%d" r="5" fill="%s" stroke="%s" stroke-width="1"/>' % (c, c, IRON, INK))
    parts.append('<path d="M%d,%d A12,12 0 0 1 %d,%d" stroke="#ffffff" stroke-width="1.4" opacity="0.4"/>' % (c - 11, c - 4, c - 4, c - 11))
    if rng.random() < 0.5:
        parts.append('<path d="M%d,%d q4,6 0,12 q-4,6 0,12" stroke="%s" stroke-width="1.2"/>' % (c + 16, c, ROPE))
    return _svg(w, h, "".join(parts))


def reef(rng):
    w, h = 130, 80
    parts = []
    rocks = [(rng.uniform(18, 112), rng.uniform(18, 62), rng.uniform(5, 12)) for _ in range(rng.randint(6, 10))]
    # Broken water round the rocks first, then the rocks breaking it.
    for x, y, r in rocks:
        parts.append('<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="%.1f" fill="%s" opacity="0.55"/>' % (x, y, r + 7, (r + 7) * 0.7, SEA_SHALLOW))
    for x, y, r in rocks:
        parts.append('<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="%.1f" stroke="%s" stroke-width="1.3" opacity="0.9"/>'
                     % (x, y + 1, r + 4, (r + 4) * 0.68, SEA_FOAM))
        parts.append('<path d="M%.1f,%.1f q%.1f,-4 %.1f,0" stroke="%s" stroke-width="1" opacity="0.8"/>'
                     % (x - r - 6, y + r * 0.9, r + 6, 2 * r + 12, SEA_FOAM))
    for x, y, r in rocks:
        parts.append(_rock(rng, x, y, r, fill=rng.choice((STONE_DARK, CAVE, CAVE_DARK))))
    return _svg(w, h, "".join(parts))


def sea_cliff(rng):
    w, h = 150, 80
    # The land along the north, its edge ragged; the face falls south to a
    # line of surf, drawn in hatching the way a chart draws a cliff.
    top = [(0, 30)]
    x = 0
    while x < 150:
        x = min(150, x + rng.uniform(8, 16))
        top.append((x, 26 + rng.uniform(-6, 8)))
    foot = [(px_, py + rng.uniform(16, 26)) for px_, py in top]
    face = top + list(reversed(foot))
    parts = [
        '<polygon points="%s" fill="%s"/>' % (_pts([(0, 0), (150, 0)] + list(reversed(top))), LEAF_LIGHT),
        '<polygon points="%s" fill="%s" stroke="%s" stroke-width="1"/>' % (_pts(face), STONE, INK),
        _hatch(face, 3.2, math.radians(80), INK_SOFT, 0.8, 0.75),
    ]
    for (x0, y0), (x1, y1) in zip(top, foot):
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1" opacity="0.8"/>'
                     % (x0, y0, x1 + rng.uniform(-3, 3), y1, INK))
    parts.append('<polyline points="%s" stroke="%s" stroke-width="2"/>' % (_pts(top), INK))
    # Grass tufts along the top, scree and surf along the foot.
    for px_, py in top[1:-1]:
        parts.append('<path d="M%.1f,%.1f l-2,-5 M%.1f,%.1f l0,-6 M%.1f,%.1f l2,-5" stroke="%s" stroke-width="0.9"/>'
                     % (px_ - 2, py - 2, px_, py - 2, px_ + 2, py - 2, LEAF_DARK))
    for px_, py in foot:
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.6"/>'
                     % (px_ + rng.uniform(-4, 4), py + rng.uniform(1, 4), rng.uniform(1.2, 2.6), STONE_DARK, INK))
    surf = [(px_, py + 9 + rng.uniform(-1.5, 1.5)) for px_, py in foot]
    parts.append('<polyline points="%s" stroke="%s" stroke-width="1.6" opacity="0.9"/>' % (_pts(surf), WATER))
    parts.append('<polyline points="%s" stroke="%s" stroke-width="1" opacity="0.7"/>'
                 % (_pts([(px_, py + 6) for px_, py in surf]), WATER))
    return _svg(w, h, "".join(parts))


def shipwreck(rng):
    w, h = 150, 76
    body, light, dark = _wood(rng)
    tilt = rng.uniform(-14, 14)
    parts = ['<g transform="rotate(%.1f 75 38)">' % tilt]
    # Half a hull on its side: the planking stove in amidships, the ribs
    # showing through, the stern broken away to the west.
    hull = "M18,22 C60,10 104,10 140,36 C104,62 60,64 24,54 L30,46 L20,40 L28,32 Z"
    parts.append('<path d="%s" fill="%s" stroke="%s" stroke-width="1.5"/>' % (hull, dark, INK))
    parts.append('<path d="M40,20 C70,14 100,16 128,34 L120,40 C94,26 70,24 44,30 Z" fill="%s" stroke="%s" stroke-width="0.9"/>' % (body, INK))
    gap = rng.uniform(60, 90)
    parts.append('<ellipse cx="%.1f" cy="40" rx="18" ry="10" fill="%s" stroke="%s" stroke-width="1"/>' % (gap, SOOT, INK))
    for k in range(-2, 3):
        x = gap + k * 7
        parts.append('<path d="M%.1f,30 q3,10 0,20" stroke="%s" stroke-width="2.2"/>' % (x, light))
    parts.append('<path d="M30,32 C64,24 104,26 132,36" stroke="%s" stroke-width="0.7" opacity="0.6"/>' % light)
    parts.append('<path d="M28,46 C64,52 104,50 132,38" stroke="%s" stroke-width="0.7" opacity="0.6"/>' % INK_SOFT)
    parts.append('</g>')
    # The mast down across the water, its yard and a rag of sail.
    mx = rng.uniform(70, 100)
    parts.append('<line x1="%.1f" y1="38" x2="%.1f" y2="72" stroke="%s" stroke-width="3"/>' % (mx, mx - 30, WOOD_DARK))
    parts.append('<line x1="%.1f" y1="56" x2="%.1f" y2="68" stroke="%s" stroke-width="2"/>' % (mx - 28, mx - 6, WOOD_DARK))
    parts.append('<path d="M%.1f,58 l12,4 l-6,8 Z" fill="%s" stroke="%s" stroke-width="0.8" opacity="0.9"/>' % (mx - 22, rng.choice(CANVAS), INK))
    for x in range(8, 146, 22):
        parts.append('<path d="M%d,%.1f q5,-3 10,0" stroke="%s" stroke-width="1" opacity="0.7"/>' % (x, 70 + rng.uniform(-2, 3), WATER))
    return _svg(w, h, "".join(parts))


# The farm, added 2026-10-11 (art version 7): what stands round a farmhouse
# on a battle map -- a fence to keep it in, the crops and the beasts' trough,
# the bees, the barrow and the grain on its way to the mill.
SOIL = "#7a5a3c"
SOIL_DARK = "#5c4029"
CABBAGE = ["#7f9c5a", "#6d8a4e", "#93ab6a"]
PUMPKIN = "#d0823a"
SKEP = "#c9a25a"
SKEP_DARK = "#9c7a3c"


def fence(rng):
    w, h = 170, 26
    body, light, dark = _wood(rng)
    posts = rng.choice((4, 5, 6))
    gap = (w - 8) / (posts - 1)
    gate = rng.random() < 0.34
    broken = None if gate else (rng.randrange(posts - 1) if rng.random() < 0.5 else None)
    parts = []
    # Two rails, post to post. A broken bay has one rail down and askew.
    for k in range(posts - 1):
        x0, x1 = 4 + k * gap, 4 + (k + 1) * gap
        if gate and k == (posts - 2) // 2:
            # A field gate: a frame of lighter timber with its brace, and the
            # latch on the far post.
            parts.append('<rect x="%.1f" y="7" width="%.1f" height="12" fill="%s" stroke="%s" stroke-width="1"/>'
                         % (x0 + 4, gap - 8, light, INK))
            parts.append('<line x1="%.1f" y1="18" x2="%.1f" y2="8" stroke="%s" stroke-width="1.6"/>'
                         % (x0 + 5, x1 - 5, dark))
            parts.append('<line x1="%.1f" y1="13" x2="%.1f" y2="13" stroke="%s" stroke-width="1"/>'
                         % (x0 + 4, x1 - 4, dark))
            parts.append('<rect x="%.1f" y="11" width="3" height="4" fill="%s"/>' % (x1 - 7, IRON))
            continue
        for y in (8, 15):
            if broken == k and y == 15:
                parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="3.2"/>'
                             % (x0 + 3, 15, x1 - 6, 22, dark))
                continue
            parts.append('<line x1="%.1f" y1="%d" x2="%.1f" y2="%d" stroke="%s" stroke-width="4.2"/>' % (x0, y, x1, y, INK))
            parts.append('<line x1="%.1f" y1="%d" x2="%.1f" y2="%d" stroke="%s" stroke-width="2.6"/>' % (x0, y, x1, y, body))
            parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.8" opacity="0.8"/>'
                         % (x0 + 1, y - 0.8, x1 - 1, y - 0.8, light))
    for k in range(posts):
        x = 4 + k * gap
        parts.append('<rect x="%.1f" y="6" width="7" height="14" rx="1.5" fill="%s" stroke="%s" stroke-width="1.1"/>'
                     % (x - 3.5, dark, INK))
        parts.append('<circle cx="%.1f" cy="13" r="1.6" stroke="%s" stroke-width="0.6" opacity="0.7"/>' % (x, light))
    return _svg(w, h, "".join(parts))


def scarecrow(rng):
    w, h = 92, 92
    c = 46
    coat = rng.choice(CLOTHS)
    tilt = rng.uniform(-14, 14)
    parts = ['<ellipse cx="50" cy="52" rx="34" ry="12" fill="%s" opacity="0.2"/>' % INK,
             '<g transform="rotate(%.1f %d %d)">' % (tilt, c, c),
             # The crosspiece, and the coat hung on it, sleeves out.
             '<line x1="6" y1="%d" x2="86" y2="%d" stroke="%s" stroke-width="3"/>' % (c, c, TRUNK),
             '<path d="M10,%d L30,%d L36,%d L56,%d L62,%d L82,%d L82,%d L62,%d L58,%d L34,%d L30,%d L10,%d Z" '
             'fill="%s" stroke="%s" stroke-width="1.2"/>'
             % (c - 6, c - 7, c - 12, c - 12, c - 7, c - 6, c + 6, c + 7, c + 22, c + 22, c + 7, c + 6, coat, INK)]
    # A patch, and straw at the cuffs and the collar.
    parts.append('<rect x="%.1f" y="%.1f" width="9" height="8" fill="%s" stroke="%s" stroke-width="0.7"/>'
                 % (rng.uniform(38, 48), rng.uniform(c + 4, c + 12), rng.choice(CLOTHS), INK_SOFT))
    for x0, dx in ((10, -1), (82, 1)):
        for k in range(5):
            parts.append('<line x1="%d" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1"/>'
                         % (x0, c - 4 + k * 2, x0 + dx * rng.uniform(4, 8), c - 6 + k * 3, HAY_DARK))
    parts.append('</g>')
    # The hat, seen from above: brim and crown.
    parts.append('<circle cx="%d" cy="%d" r="13" fill="%s" stroke="%s" stroke-width="1.2"/>' % (c, c - 4, HAY, INK))
    parts.append('<circle cx="%d" cy="%d" r="7" fill="%s" stroke="%s" stroke-width="1"/>' % (c, c - 4, HAY_LIGHT, INK))
    for k in range(10):
        a = k * math.pi / 5 + rng.uniform(-0.2, 0.2)
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.7"/>'
                     % (c + math.cos(a) * 8, c - 4 + math.sin(a) * 8, c + math.cos(a) * 12.5,
                        c - 4 + math.sin(a) * 12.5, HAY_DARK))
    if rng.random() < 0.5:
        # A crow that is not fooled.
        bx, by = rng.choice(((74, 30), (18, 60), (70, 66)))
        parts.append('<path d="M%d,%d l6,-3 l4,2 l6,-1 l-5,3 l-3,4 Z" fill="%s" stroke="%s" stroke-width="0.6"/>'
                     % (bx, by, SOOT, INK))
    return _svg(w, h, "".join(parts))


def _skep(cx, cy, r, rng):
    """A straw hive from above: the coils of its rope wound to the crown."""
    out = ['<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.25"/>' % (cx + 2, cy + 3, r, INK),
           '<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="1.2"/>' % (cx, cy, r, SKEP, INK)]
    k = r - 2.5
    while k > 2:
        out.append('<circle cx="%.1f" cy="%.1f" r="%.1f" stroke="%s" stroke-width="0.9" opacity="0.85"/>'
                   % (cx - (r - k) * 0.12, cy - (r - k) * 0.12, k, SKEP_DARK))
        k -= 3.2
    out.append('<path d="M%.1f,%.1f A%.1f,%.1f 0 0 1 %.1f,%.1f" stroke="%s" stroke-width="1.4" opacity="0.7"/>'
               % (cx - r * 0.7, cy - r * 0.2, r * 0.75, r * 0.75, cx - r * 0.1, cy - r * 0.72, HAY_LIGHT))
    for _ in range(rng.randint(1, 3)):
        a = rng.uniform(0, math.pi * 2)
        d = r + rng.uniform(3, 8)
        bx, by = cx + math.cos(a) * d, cy + math.sin(a) * d
        out.append('<ellipse cx="%.1f" cy="%.1f" rx="1.8" ry="1.2" fill="%s"/>' % (bx, by, BRASS))
        out.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.6"/>'
                   % (bx - 0.6, by, bx + 0.6, by, SOOT))
    return "".join(out)


def beehive(rng):
    count = rng.choice((1, 2, 3))
    w, h = 40 + count * 34, 64
    body, light, dark = _wood(rng)
    parts = []
    if count > 1:
        # A bench for a row of them.
        parts.append('<rect x="4" y="18" width="%d" height="28" rx="2" fill="%s" stroke="%s" stroke-width="1.1"/>'
                     % (w - 8, body, INK))
        parts.append(_boards(4, 18, w - 8, 28, 3, True, dark, 0.6))
    for k in range(count):
        parts.append(_skep(w / 2 + (k - (count - 1) / 2.0) * 34, 32, rng.uniform(14, 16.5), rng))
    return _svg(w, h, "".join(parts))


def trough(rng):
    w, h = 120, 44
    body, light, dark = _wood(rng)
    ln = rng.uniform(96, 114)
    x0 = (w - ln) / 2
    parts = [
        '<rect x="%.1f" y="5" width="%.1f" height="34" rx="2" fill="%s" opacity="0.25"/>' % (x0 + 3, ln, INK),
        '<rect x="%.1f" y="3" width="%.1f" height="34" rx="2" fill="%s" stroke="%s" stroke-width="1.3"/>' % (x0, ln, body, INK),
        '<line x1="%.1f" y1="4" x2="%.1f" y2="4" stroke="%s" stroke-width="1" opacity="0.8"/>' % (x0 + 2, x0 + ln - 2, light),
    ]
    stone = rng.random() < 0.34
    if stone:
        parts[1] = '<rect x="%.1f" y="3" width="%.1f" height="34" rx="3" fill="%s" stroke="%s" stroke-width="1.3"/>' % (
            x0, ln, STONE, INK)
    level = rng.uniform(0.55, 0.9)
    parts.append('<rect x="%.1f" y="8" width="%.1f" height="24" rx="1.5" fill="%s" stroke="%s" stroke-width="0.9"/>'
                 % (x0 + 5, ln - 10, STONE_DARK if stone else dark, INK))
    parts.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="1.5" fill="%s"/>'
                 % (x0 + 6, 9 + 22 * (1 - level), ln - 12, 22 * level, WATER))
    for _ in range(3):
        y = rng.uniform(14, 28)
        x = rng.uniform(x0 + 12, x0 + ln - 30)
        parts.append('<path d="M%.1f,%.1f q5,-2 10,0 t10,0" stroke="%s" stroke-width="0.8" opacity="0.7"/>' % (x, y, SEA_FOAM))
    if not stone:
        # The iron bands that hold the planks together.
        for f in (0.2, 0.8):
            x = x0 + ln * f
            parts.append('<line x1="%.1f" y1="3" x2="%.1f" y2="37" stroke="%s" stroke-width="1.6"/>' % (x, x, IRON))
    if rng.random() < 0.5:
        parts.append('<path d="M%.1f,20 q4,-3 8,0 q-4,3 -8,0 Z" fill="%s" stroke="%s" stroke-width="0.6"/>'
                     % (x0 + ln * 0.62, LEAF_LIGHT, INK_SOFT))
    return _svg(w, h, "".join(parts))


def wheelbarrow(rng):
    w, h = 60, 112
    body, light, dark = _wood(rng)
    parts = [
        # Handles out behind, to the south.
        '<line x1="14" y1="40" x2="9" y2="108" stroke="%s" stroke-width="3.4"/>' % INK,
        '<line x1="46" y1="40" x2="51" y2="108" stroke="%s" stroke-width="3.4"/>' % INK,
        '<line x1="14" y1="40" x2="9" y2="108" stroke="%s" stroke-width="2"/>' % body,
        '<line x1="46" y1="40" x2="51" y2="108" stroke="%s" stroke-width="2"/>' % body,
        # The wheel in front, seen edge on.
        '<rect x="25" y="2" width="10" height="24" rx="4" fill="%s" stroke="%s" stroke-width="1.1"/>' % (WOOD_DARK, INK),
        '<rect x="27" y="2" width="6" height="24" rx="3" fill="%s" opacity="0.8"/>' % IRON,
        # The tray, wider at the back.
        '<path d="M16,16 L44,16 L54,74 L6,74 Z" fill="%s" stroke="%s" stroke-width="1.3"/>' % (body, INK),
        '<path d="M20,22 L40,22 L47,68 L13,68 Z" fill="%s" stroke="%s" stroke-width="0.9"/>' % (dark, INK),
        '<line x1="16" y1="16" x2="6" y2="74" stroke="%s" stroke-width="1" opacity="0.8"/>' % light,
    ]
    load = rng.choice(("earth", "stones", "empty", "turnips"))
    if load == "earth":
        parts.append('<path d="M19,30 q11,-8 22,0 l4,32 q-15,6 -30,0 Z" fill="%s" stroke="%s" stroke-width="0.8"/>'
                     % (SOIL, INK_SOFT))
        parts.append('<path d="M24,38 q4,-2 8,0 M28,50 q5,-2 9,1" stroke="%s" stroke-width="0.8"/>' % SOIL_DARK)
    elif load == "stones":
        for _ in range(6):
            parts.append(_rock(rng, rng.uniform(20, 40), rng.uniform(30, 62), rng.uniform(4, 6.5), width=0.8))
    elif load == "turnips":
        for _ in range(5):
            x, y = rng.uniform(20, 40), rng.uniform(30, 62)
            parts.append('<circle cx="%.1f" cy="%.1f" r="5" fill="%s" stroke="%s" stroke-width="0.8"/>' % (x, y, "#e6d6c8", INK))
            parts.append('<path d="M%.1f,%.1f a4,3 0 0 1 8,0 Z" fill="%s"/>' % (x - 4, y + 0.5, "#9a5a86"))
            parts.append('<path d="M%.1f,%.1f l-3,-6 M%.1f,%.1f l2,-7" stroke="%s" stroke-width="1.2"/>'
                         % (x, y - 4, x, y - 4, LEAF))
    return _svg(w, h, "".join(parts))


def crop_rows(rng):
    w, h = 120, 96
    crop = rng.choice(("cabbage", "carrot", "pumpkin"))
    rows = 4 if crop != "pumpkin" else 3
    parts = ['<rect x="3" y="3" width="114" height="90" rx="6" fill="%s" stroke="%s" stroke-width="1.1"/>' % (SOIL, INK)]
    pitch = 90.0 / rows
    for r in range(rows):
        y = 3 + pitch * (r + 0.5)
        # The ridge each row is planted along, and the furrow beside it.
        parts.append('<line x1="8" y1="%.1f" x2="112" y2="%.1f" stroke="%s" stroke-width="%.1f" opacity="0.55"/>'
                     % (y, y, SOIL_DARK, pitch * 0.35))
        n = 6 if crop == "cabbage" else 9 if crop == "carrot" else 4
        for k in range(n):
            x = 12 + (k + 0.5) * 96.0 / n + rng.uniform(-2, 2)
            if rng.random() < 0.08:
                continue      # one that did not come up
            if crop == "cabbage":
                rr = rng.uniform(6, 8)
                col = rng.choice(CABBAGE)
                parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.9"/>'
                             % (x, y, rr, col, INK))
                parts.append('<path d="M%.1f,%.1f q%.1f,-%.1f %.1f,0 M%.1f,%.1f l0,%.1f" stroke="%s" stroke-width="0.7"/>'
                             % (x - rr * 0.6, y, rr * 0.6, rr * 0.5, rr * 1.2, x, y - rr * 0.3, rr * 0.8, LEAF_DARK))
            elif crop == "carrot":
                for a in (-0.6, 0, 0.6):
                    parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.4"/>'
                                 % (x, y + 2, x + math.sin(a) * 6, y - math.cos(a) * 6, LEAF_LIGHT))
                parts.append('<circle cx="%.1f" cy="%.1f" r="1.6" fill="%s"/>' % (x, y + 2, PUMPKIN))
            else:
                rr = rng.uniform(7, 10)
                parts.append('<path d="M%.1f,%.1f q-14,-6 -24,4" stroke="%s" stroke-width="1.2"/>' % (x, y, LEAF))
                parts.append('<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="%.1f" fill="%s" stroke="%s" stroke-width="1"/>'
                             % (x, y, rr, rr * 0.85, PUMPKIN, INK))
                parts.append('<path d="M%.1f,%.1f q-3,%.1f 0,%.1f M%.1f,%.1f q3,%.1f 0,%.1f" stroke="%s" stroke-width="0.7"/>'
                             % (x - rr * 0.35, y - rr * 0.8, rr * 0.8, rr * 1.6, x + rr * 0.35, y - rr * 0.8,
                                rr * 0.8, rr * 1.6, "#9c5a24"))
                parts.append('<rect x="%.1f" y="%.1f" width="2.4" height="3.5" fill="%s"/>' % (x - 1.2, y - rr * 0.85 - 2, TRUNK))
    return _svg(w, h, "".join(parts))


def grain_sacks(rng):
    w, h = 96, 80
    parts = []
    spots = [(26, 26), (58, 24), (40, 52), (72, 52), (20, 56)]
    rng.shuffle(spots)
    for x, y in sorted(spots[:rng.randint(2, 5)], key=lambda p: p[1]):
        x += rng.uniform(-3, 3)
        y += rng.uniform(-3, 3)
        ang = rng.uniform(-35, 35)
        cloth = rng.choice(CANVAS)
        parts.append('<g transform="rotate(%.1f %.1f %.1f)">' % (ang, x, y))
        parts.append('<rect x="%.1f" y="%.1f" width="24" height="30" rx="9" fill="%s" opacity="0.25"/>' % (x - 10, y - 13, INK))
        parts.append('<rect x="%.1f" y="%.1f" width="24" height="30" rx="9" fill="%s" stroke="%s" stroke-width="1.1"/>'
                     % (x - 12, y - 15, cloth, INK))
        # The neck, tied, with the ear of the sack flopping over.
        parts.append('<path d="M%.1f,%.1f l3,-6 l6,0 l3,6" fill="%s" stroke="%s" stroke-width="0.9"/>'
                     % (x - 6, y - 14, cloth, INK))
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.4"/>'
                     % (x - 4, y - 16, x + 4, y - 16, ROPE))
        parts.append('<path d="M%.1f,%.1f q2,6 0,12 M%.1f,%.1f q-3,4 -2,9" stroke="%s" stroke-width="0.7" opacity="0.7"/>'
                     % (x + 5, y - 6, x - 5, y - 2, INK_SOFT))
        if rng.random() < 0.3:
            parts.append('<circle cx="%.1f" cy="%.1f" r="3" stroke="%s" stroke-width="0.8" opacity="0.8"/>' % (x, y + 2, ROOF))
        parts.append('</g>')
    if rng.random() < 0.6:
        # Spilled grain.
        for _ in range(14):
            parts.append('<ellipse cx="%.1f" cy="%.1f" rx="1.2" ry="0.7" fill="%s"/>'
                         % (rng.uniform(30, 80), rng.uniform(64, 76), HAY_DARK))
    return _svg(w, h, "".join(parts))


def millstone(rng):
    w = h = 96
    c = 48
    r = rng.uniform(40, 44)
    parts = ['<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.25"/>' % (c + 2, c + 3, r, INK),
             '<circle cx="%d" cy="%d" r="%.1f" fill="%s" stroke="%s" stroke-width="1.4"/>' % (c, c, r, STONE, INK)]
    # The dressing: harps of straight furrows, each run off the eye at a slant.
    harps = rng.choice((6, 8, 10))
    for k in range(harps):
        a0 = k * 2 * math.pi / harps
        for f in range(4):
            a = a0 + f * 0.09
            x0, y0 = c + math.cos(a) * 10, c + math.sin(a) * 10
            x1, y1 = c + math.cos(a + 0.35) * (r - 3), c + math.sin(a + 0.35) * (r - 3)
            parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.8" opacity="0.8"/>'
                         % (x0, y0, x1, y1, STONE_DARK))
    parts.append('<circle cx="%d" cy="%d" r="%.1f" stroke="%s" stroke-width="1" opacity="0.6"/>' % (c, c, r - 4, STONE_DARK))
    parts.append('<circle cx="%d" cy="%d" r="11" fill="%s" stroke="%s" stroke-width="1.1"/>' % (c, c, STONE_DARK, INK))
    parts.append('<rect x="%d" y="%d" width="10" height="10" fill="%s" stroke="%s" stroke-width="1"/>' % (c - 5, c - 5, SOOT, INK))
    if rng.random() < 0.5:
        # Cracked across, as an old stone set down by a barn is.
        a = rng.uniform(0, math.pi)
        parts.append('<path d="M%.1f,%.1f l%.1f,%.1f l%.1f,%.1f" stroke="%s" stroke-width="1"/>'
                     % (c + math.cos(a) * 12, c + math.sin(a) * 12, math.cos(a) * 14 + 3, math.sin(a) * 14,
                        math.cos(a) * 14 - 2, math.sin(a) * 14 + 2, INK))
    return _svg(w, h, "".join(parts))


# The river, added 2026-10-12 (art version 8): what stands in and beside a
# river on a battle map, for the rivers the generator now draws on a region
# map -- the falls and the rapids, a crossing on foot, by ferry or over a
# weir, the mill the water turns, the lilies in the still reaches and a trap
# for the eels in them.
RIVER = "#5b8fa8"
RIVER_DEEP = "#3f6f88"
LILY = ["#5f8a46", "#6f9a52", "#527a3e"]
BLOSSOM = ["#f4efe4", "#e8b6c4", "#f2dc8a"]
WICKER = "#a8844e"
WICKER_DARK = "#7a5c32"


def _ripple(cx, cy, rx, ry, opacity=0.7):
    return ('<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="%.1f" stroke="%s" stroke-width="1" opacity="%.2f"/>'
            % (cx, cy, rx, ry, SEA_FOAM, opacity))


def waterfall(rng):
    w, h = 150, 110
    parts = []
    # A ledge of rock across the middle, the river coming over it from the
    # north and landing in a pool of broken water to the south.
    lip = [(0, 44)]
    x = 0
    while x < 150:
        x = min(150, x + rng.uniform(10, 18))
        lip.append((x, 44 + rng.uniform(-4, 4)))
    foot = [(px_, py + rng.uniform(16, 22)) for px_, py in lip]
    ledge = lip + list(reversed(foot))
    x0 = rng.uniform(40, 56)
    x1 = x0 + rng.uniform(44, 60)
    parts.append('<rect x="%.1f" y="0" width="%.1f" height="50" fill="%s"/>' % (x0, x1 - x0, RIVER))
    parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.1"/>' % (_pts(ledge), STONE, INK))
    parts.append(_hatch(ledge, 3.4, math.radians(78), INK_SOFT, 0.8, 0.7))
    # The sheet of falling water, drawn over the rock in long pale streaks.
    parts.append('<rect x="%.1f" y="42" width="%.1f" height="28" fill="%s"/>' % (x0, x1 - x0, RIVER_DEEP))
    xs = x0 + 3
    while xs < x1 - 2:
        parts.append('<line x1="%.1f" y1="42" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%.1f" opacity="0.8"/>'
                     % (xs, xs + rng.uniform(-1, 1), rng.uniform(62, 70), SEA_FOAM, rng.uniform(0.8, 1.8)))
        xs += rng.uniform(3, 6)
    parts.append('<polyline points="%s" stroke="%s" stroke-width="1.8"/>' % (_pts(lip), INK))
    # The plunge pool: foam boiling where the water lands, rings going out.
    cx, cy = (x0 + x1) / 2, 84
    parts.append('<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="22" fill="%s"/>' % (cx, cy, (x1 - x0) * 0.75, RIVER))
    for k in range(3):
        parts.append(_ripple(cx, cy - 2, (x1 - x0) * (0.35 + k * 0.16), 8 + k * 5, 0.8 - k * 0.2))
    for _ in range(18):
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.85"/>'
                     % (rng.uniform(x0, x1), rng.uniform(70, 80), rng.uniform(1, 2.6), SEA_FOAM))
    # Banks: rocks either side of the pool.
    for side in (-1, 1):
        bx = cx + side * (x1 - x0) * 0.8
        parts.append(_rock(rng, bx, rng.uniform(80, 92), rng.uniform(7, 11), fill=rng.choice((STONE_DARK, STONE))))
    return _svg(w, h, "".join(parts))


def watermill(rng):
    w, h = 150, 110
    body, light, dark = _wood(rng)
    roof = rng.choice((ROOF, "#6e5a48", "#7a6a4a"))
    flip = rng.random() < 0.5
    parts = []
    # The mill race along the south side, the wheel standing in it.
    parts.append('<rect x="0" y="76" width="150" height="26" fill="%s"/>' % RIVER)
    parts.append('<line x1="0" y1="76" x2="150" y2="76" stroke="%s" stroke-width="1.4"/>' % INK)
    parts.append('<line x1="0" y1="102" x2="150" y2="102" stroke="%s" stroke-width="1.4"/>' % INK)
    for k in range(4):
        y = 82 + k * 5
        parts.append('<path d="M%d,%d q8,-2 16,0" stroke="%s" stroke-width="0.9" opacity="0.7"/>' % (8 + k * 30, y, SEA_FOAM))
    # The house: stone walls and a pitched roof seen from above.
    parts.append('<rect x="20" y="12" width="110" height="62" fill="%s" stroke="%s" stroke-width="1.4"/>' % (STONE, INK))
    parts.append('<polygon points="16,8 134,8 134,42 16,42" fill="%s" stroke="%s" stroke-width="1.2"/>' % (roof, INK))
    parts.append('<polygon points="16,42 134,42 134,78 16,78" fill="%s" stroke="%s" stroke-width="1.2" opacity="0.92"/>' % (_shade_hex(roof), INK))
    parts.append('<line x1="16" y1="42" x2="134" y2="42" stroke="%s" stroke-width="1.8"/>' % INK)
    for x in range(22, 134, 8):
        parts.append('<line x1="%d" y1="10" x2="%d" y2="40" stroke="%s" stroke-width="0.6" opacity="0.4"/>' % (x, x, INK))
    # The wheel: a broad drum on its axle, the paddles across it.
    wx = 34 if flip else 92
    parts.append('<rect x="%d" y="70" width="26" height="34" fill="%s" stroke="%s" stroke-width="1.3"/>' % (wx, body, INK))
    for k in range(7):
        y = 72 + k * 5
        parts.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="1.6"/>' % (wx, y, wx + 26, y, dark))
    parts.append('<line x1="%d" y1="87" x2="%d" y2="87" stroke="%s" stroke-width="3"/>' % (wx - 6, wx + 32, IRON))
    for k in range(5):
        parts.append('<circle cx="%.1f" cy="%.1f" r="1.4" fill="%s" opacity="0.9"/>' % (wx + rng.uniform(0, 26), rng.uniform(96, 102), SEA_FOAM))
    if rng.random() < 0.6:
        # Sacks waiting at the door.
        dx = 100 if flip else 40
        for k in range(rng.randint(1, 3)):
            parts.append('<ellipse cx="%d" cy="6" rx="6" ry="4.5" fill="%s" stroke="%s" stroke-width="0.9"/>' % (dx + k * 11, HAY_LIGHT, INK))
    return _svg(w, h, "".join(parts))


def _shade_hex(colour, k=-0.18):
    r, g, b = int(colour[1:3], 16), int(colour[3:5], 16), int(colour[5:7], 16)
    f = (lambda v: max(0, min(255, int(v * (1 + k)))))
    return "#%02x%02x%02x" % (f(r), f(g), f(b))


def stepping_stones(rng):
    w, h = 150, 64
    parts = []
    n = rng.randint(5, 7)
    stones = []
    for k in range(n):
        x = 12 + k * (126 / (n - 1))
        y = 32 + math.sin(k * 1.3 + rng.uniform(0, 1)) * 8
        stones.append((x, y, rng.uniform(8, 11)))
    # The river runs south across the crossing, so each stone throws a lip of
    # foam on its north side and a slack ripple on its south.
    for x, y, r in stones:
        parts.append('<path d="M%.1f,%.1f q%.1f,-%.1f %.1f,0" stroke="%s" stroke-width="1.4" opacity="0.85"/>'
                     % (x - r - 2, y - r * 0.5, r + 2, r * 0.9, 2 * r + 4, SEA_FOAM))
        parts.append('<path d="M%.1f,%.1f q%.1f,%.1f %.1f,0" stroke="%s" stroke-width="0.9" opacity="0.5"/>'
                     % (x - r * 0.6, y + r + 2, r * 0.6, r * 0.5, r * 1.2, SEA_FOAM))
    for x, y, r in stones:
        parts.append('<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="%.1f" fill="%s" opacity="0.3"/>' % (x + 1.5, y + 2, r, r * 0.8, INK))
        parts.append(_rock(rng, x, y, r, sides=rng.randint(7, 9), fill=rng.choice((STONE, STONE_DARK, "#a39886"))))
        parts.append('<path d="M%.1f,%.1f q%.1f,-%.1f %.1f,-%.1f" stroke="#ffffff" stroke-width="1" opacity="0.35"/>'
                     % (x - r * 0.5, y - r * 0.1, r * 0.2, r * 0.4, r * 0.6, r * 0.5))
        if rng.random() < 0.3:
            parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.7"/>' % (x + r * 0.2, y + r * 0.2, r * 0.3, LEAF_LIGHT))
    return _svg(w, h, "".join(parts))


def lily_pads(rng):
    w, h = 110, 84
    parts = []
    pads = []
    for _ in range(rng.randint(5, 8)):
        for _ in range(20):
            x, y, r = rng.uniform(14, 96), rng.uniform(14, 70), rng.uniform(7, 13)
            if all(math.hypot(x - a, y - b) > (r + c) * 0.8 for a, b, c in pads):
                pads.append((x, y, r))
                break
    for x, y, r in pads:
        parts.append(_ripple(x, y, r + 4, (r + 4) * 0.8, 0.45))
    for x, y, r in pads:
        # A disc with a wedge cut to its middle, and veins from the notch.
        a = rng.uniform(0, math.pi * 2)
        da = 0.32
        p0 = (x + math.cos(a - da) * r, y + math.sin(a - da) * r)
        p1 = (x + math.cos(a + da) * r, y + math.sin(a + da) * r)
        leaf = rng.choice(LILY)
        parts.append('<path d="M%.1f,%.1f L%.1f,%.1f A%.1f,%.1f 0 1 0 %.1f,%.1f Z" fill="%s" stroke="%s" stroke-width="0.9"/>'
                     % (x, y, p1[0], p1[1], r, r, p0[0], p0[1], leaf, INK))
        for k in range(5):
            b = a + math.pi * (0.4 + k * 0.3)
            parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.6" opacity="0.6"/>'
                         % (x, y, x + math.cos(b) * r * 0.85, y + math.sin(b) * r * 0.85, LEAF_DARK))
    for _ in range(rng.randint(1, 3)):
        x, y, r = rng.choice(pads)
        petal = rng.choice(BLOSSOM)
        for k in range(8):
            b = k * math.pi / 4
            parts.append('<ellipse cx="%.1f" cy="%.1f" rx="3.6" ry="1.7" fill="%s" stroke="%s" stroke-width="0.5" '
                         'transform="rotate(%.0f %.1f %.1f)"/>' % (x + math.cos(b) * 3, y + math.sin(b) * 3, petal, INK_SOFT,
                                                                 math.degrees(b), x + math.cos(b) * 3, y + math.sin(b) * 3))
        parts.append('<circle cx="%.1f" cy="%.1f" r="1.8" fill="%s"/>' % (x, y, FLAME))
    return _svg(w, h, "".join(parts))


def rapids(rng):
    w, h = 150, 80
    parts = ['<rect x="0" y="0" width="150" height="80" fill="%s" opacity="0.55"/>' % RIVER]
    # Standing waves: chevrons pointing downstream (south), pale on their
    # upstream faces, in ranks that do not quite line up.
    for row in range(5):
        y = 10 + row * 15 + rng.uniform(-2, 2)
        x = rng.uniform(-6, 6)
        while x < 150:
            span = rng.uniform(12, 20)
            parts.append('<path d="M%.1f,%.1f L%.1f,%.1f L%.1f,%.1f" stroke="%s" stroke-width="%.1f" opacity="%.2f"/>'
                         % (x, y, x + span / 2, y + rng.uniform(4, 7), x + span, y, SEA_FOAM,
                            rng.uniform(1, 2), rng.uniform(0.6, 0.95)))
            x += span + rng.uniform(2, 8)
    for _ in range(rng.randint(3, 6)):
        x, y, r = rng.uniform(14, 136), rng.uniform(14, 66), rng.uniform(5, 9)
        parts.append('<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="%.1f" fill="%s" opacity="0.9"/>' % (x, y - 1, r + 5, r + 2, SEA_FOAM))
        parts.append(_rock(rng, x, y, r, fill=rng.choice((STONE_DARK, CAVE, CAVE_LIGHT))))
        parts.append('<path d="M%.1f,%.1f q2,6 -2,12 M%.1f,%.1f q-2,6 2,12" stroke="%s" stroke-width="1" opacity="0.8"/>'
                     % (x - r * 0.6, y + r, x + r * 0.6, y + r, SEA_FOAM))
    return _svg(w, h, "".join(parts))


def ferry(rng):
    w, h = 150, 84
    body, light, dark = _wood(rng)
    parts = []
    # The rope the ferry is hauled along, bank to bank, between two posts.
    parts.append('<line x1="4" y1="14" x2="146" y2="14" stroke="%s" stroke-width="1.6"/>' % ROPE)
    for x in (6, 144):
        parts.append('<circle cx="%d" cy="14" r="5" fill="%s" stroke="%s" stroke-width="1.1"/>' % (x, dark, INK))
    # The raft: a deck of planks with a rail down each long side.
    x0 = rng.uniform(30, 52)
    parts.append('<rect x="%.1f" y="22" width="70" height="56" fill="%s" opacity="0.3" transform="translate(2 3)"/>' % (x0, INK))
    parts.append('<rect x="%.1f" y="22" width="70" height="56" fill="%s" stroke="%s" stroke-width="1.4"/>' % (x0, body, INK))
    for k in range(1, 10):
        x = x0 + k * 7
        parts.append('<line x1="%.1f" y1="22" x2="%.1f" y2="78" stroke="%s" stroke-width="0.7" opacity="0.6"/>' % (x, x, INK_SOFT))
    for y in (25, 75):
        parts.append('<line x1="%.1f" y1="%d" x2="%.1f" y2="%d" stroke="%s" stroke-width="2.4"/>' % (x0 + 3, y, x0 + 67, y, dark))
    # Two uprights carry it on the rope.
    for x in (x0 + 12, x0 + 58):
        parts.append('<line x1="%.1f" y1="14" x2="%.1f" y2="24" stroke="%s" stroke-width="1.4"/>' % (x, x, ROPE))
        parts.append('<rect x="%.1f" y="21" width="6" height="6" fill="%s" stroke="%s" stroke-width="0.9"/>' % (x - 3, dark, INK))
    load = rng.random()
    if load < 0.4:
        for k in range(rng.randint(2, 3)):
            cx, cy = x0 + 16 + k * 18, 50 + rng.uniform(-6, 6)
            parts.append('<rect x="%.1f" y="%.1f" width="13" height="13" fill="%s" stroke="%s" stroke-width="1"/>' % (cx - 6.5, cy - 6.5, light, INK))
            parts.append('<path d="M%.1f,%.1f l13,13 M%.1f,%.1f l-13,13" stroke="%s" stroke-width="0.7" opacity="0.6"/>'
                         % (cx - 6.5, cy - 6.5, cx + 6.5, cy - 6.5, dark))
    elif load < 0.7:
        parts.append('<circle cx="%.1f" cy="50" r="8" stroke="%s" stroke-width="2"/><circle cx="%.1f" cy="50" r="4" '
                     'stroke="%s" stroke-width="1.6"/>' % (x0 + 35, ROPE, x0 + 35, ROPE))
    # Wake at the bows, both ends, since a ferry goes either way.
    for y in (24, 76):
        parts.append('<path d="M%.1f,%d q-8,%d -16,%d" stroke="%s" stroke-width="1" opacity="0.6"/>'
                     % (x0, y, 4 if y > 50 else -4, 4 if y > 50 else -4, SEA_FOAM))
    return _svg(w, h, "".join(parts))


def weir(rng):
    w, h = 150, 64
    parts = ['<rect x="0" y="0" width="150" height="24" fill="%s" opacity="0.6"/>' % RIVER_DEEP,
             '<rect x="0" y="36" width="150" height="28" fill="%s" opacity="0.5"/>' % RIVER]
    timber = rng.random() < 0.4
    if timber:
        body, light, dark = _wood(rng)
        parts.append('<rect x="0" y="22" width="150" height="14" fill="%s" stroke="%s" stroke-width="1.3"/>' % (body, INK))
        for x in range(0, 150, 15):
            parts.append('<circle cx="%d" cy="29" r="2" fill="%s" stroke="%s" stroke-width="0.7"/>' % (x + 7, dark, INK))
    else:
        parts.append('<rect x="0" y="22" width="150" height="14" fill="%s" stroke="%s" stroke-width="1.3"/>' % (STONE, INK))
        x = 0.0
        while x < 150:
            bw = rng.uniform(10, 18)
            parts.append('<line x1="%.1f" y1="22" x2="%.1f" y2="36" stroke="%s" stroke-width="0.8" opacity="0.8"/>' % (x, x, INK_SOFT))
            x += bw
        parts.append('<line x1="0" y1="29" x2="150" y2="29" stroke="%s" stroke-width="0.6" opacity="0.5"/>' % INK_SOFT)
    # Smooth water sliding over the sill, then a churned line below it.
    for x in range(2, 150, 5):
        parts.append('<line x1="%d" y1="36" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1" opacity="0.75"/>'
                     % (x, x + rng.uniform(-1, 1), 40 + rng.uniform(0, 4), SEA_FOAM))
    for _ in range(26):
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.8"/>'
                     % (rng.uniform(2, 148), rng.uniform(41, 48), rng.uniform(0.8, 2), SEA_FOAM))
    if rng.random() < 0.5:
        # A sluice gate let into it, its paddle raised.
        gx = rng.uniform(40, 100)
        parts.append('<rect x="%.1f" y="18" width="16" height="22" fill="%s" stroke="%s" stroke-width="1.2"/>' % (gx, WOOD_DARK, INK))
        parts.append('<line x1="%.1f" y1="16" x2="%.1f" y2="42" stroke="%s" stroke-width="2"/>' % (gx + 8, gx + 8, IRON))
    return _svg(w, h, "".join(parts))


def fish_trap(rng):
    w, h = 110, 84
    parts = []
    stake = (14, 42)
    parts.append('<circle cx="%d" cy="%d" r="4.5" fill="%s" stroke="%s" stroke-width="1"/>' % (stake[0], stake[1], WOOD_DARK, INK))
    traps = rng.randint(1, 3)
    for k in range(traps):
        # A long wicker cone, mouth upstream, lying in the water on a line.
        cy = 42 + (k - (traps - 1) / 2) * 24
        ln = rng.uniform(56, 72)
        x0, x1 = 34, 34 + ln
        mouth = rng.uniform(9, 11)
        cone = [(x0, cy - mouth), (x1, cy - 3), (x1 + 4, cy), (x1, cy + 3), (x0, cy + mouth)]
        parts.append('<line x1="%d" y1="%d" x2="%d" y2="%.1f" stroke="%s" stroke-width="1"/>' % (stake[0], stake[1], x0, cy, ROPE))
        parts.append(_ripple((x0 + x1) / 2, cy, ln * 0.6, mouth + 5, 0.4))
        parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.2"/>' % (_pts(cone), WICKER, INK))
        weave = []
        for t in range(1, 12):
            x = x0 + ln * t / 12
            hh = mouth - (mouth - 3) * t / 12
            weave.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f"/>' % (x, cy - hh, x, cy + hh))
        for t in (-0.5, 0, 0.5):
            weave.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f"/>' % (x0, cy + mouth * t * 1.6, x1, cy + t * 3))
        parts.append('<g stroke="%s" stroke-width="0.8" opacity="0.8">%s</g>' % (WICKER_DARK, "".join(weave)))
        parts.append('<ellipse cx="%d" cy="%.1f" rx="3" ry="%.1f" fill="%s" stroke="%s" stroke-width="1.1"/>' % (x0, cy, mouth, SOOT, INK))
    if rng.random() < 0.4:
        # An eel that got away, or has yet to go in.
        y = rng.uniform(10, 74)
        parts.append('<path d="M70,%.1f q6,-5 12,0 t12,0 t10,0" stroke="%s" stroke-width="2.4"/>' % (y, "#4b4a3a"))
    return _svg(w, h, "".join(parts))


# ------------------------------------------------------------------- town

# The square of a village, at battle scale: where the water is drawn, the
# notices are read, the hens are kept and justice is seen to be done. Added
# 2026-10-13 (art version 9).

FOUNTAIN_BASIN = "#a39886"
FEATHER = ["#f2ead8", "#c48a4a", "#7a4a2a", "#e0d2b4"]
COMB = "#c0392b"
PAPER = ["#efe4c8", "#e6d6b0", "#f4ecd8", "#dccaa0"]
LAMPLIGHT = "#ffd27a"


def fountain(rng):
    w = h = 140
    c = 70
    sides = rng.choice((0, 6, 8))
    parts = []
    # The basin's rim: round, or a polygon of dressed stone.
    if sides:
        rim = [(c + math.cos(k * 2 * math.pi / sides + math.pi / sides) * 64,
                c + math.sin(k * 2 * math.pi / sides + math.pi / sides) * 64) for k in range(sides)]
        inner = [(c + (x - c) * 0.84, c + (y - c) * 0.84) for x, y in rim]
        parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.6"/>' % (_pts(rim), STONE, INK))
        for x, y in rim:
            parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.8"/>'
                         % (x, y, c + (x - c) * 0.84, c + (y - c) * 0.84, INK_SOFT))
        parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.2"/>' % (_pts(inner), WATER, INK))
    else:
        parts.append('<circle cx="%d" cy="%d" r="64" fill="%s" stroke="%s" stroke-width="1.6"/>' % (c, c, STONE, INK))
        n = rng.randint(14, 18)
        for k in range(n):
            a = k * 2 * math.pi / n
            parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.8"/>'
                         % (c + math.cos(a) * 54, c + math.sin(a) * 54, c + math.cos(a) * 64, c + math.sin(a) * 64, INK_SOFT))
        parts.append('<circle cx="%d" cy="%d" r="54" fill="%s" stroke="%s" stroke-width="1.2"/>' % (c, c, WATER, INK))
    # Rings spreading from where the jets land, then the pedestal and its bowl.
    for k in range(3):
        parts.append(_ripple(c, c, 22 + k * 9, 22 + k * 9, 0.75 - k * 0.2))
    tiers = rng.randint(1, 2)
    parts.append('<circle cx="%d" cy="%d" r="18" fill="%s" stroke="%s" stroke-width="1.3"/>' % (c, c, FOUNTAIN_BASIN, INK))
    parts.append('<circle cx="%d" cy="%d" r="13" fill="%s" stroke="%s" stroke-width="0.9"/>' % (c, c, RIVER, INK_SOFT))
    if tiers == 2:
        parts.append('<circle cx="%d" cy="%d" r="8" fill="%s" stroke="%s" stroke-width="1.1"/>' % (c, c, FOUNTAIN_BASIN, INK))
    parts.append('<circle cx="%d" cy="%d" r="3.5" fill="%s" stroke="%s" stroke-width="0.8"/>' % (c, c, SEA_FOAM, INK_SOFT))
    jets = rng.choice((4, 6, 8))
    for k in range(jets):
        a = k * 2 * math.pi / jets
        parts.append('<path d="M%.1f,%.1f Q%.1f,%.1f %.1f,%.1f" stroke="%s" stroke-width="1.6" opacity="0.6"/>'
                     % (c + math.cos(a) * 6, c + math.sin(a) * 6, c + math.cos(a + 0.12) * 15, c + math.sin(a + 0.12) * 15,
                        c + math.cos(a) * 22, c + math.sin(a) * 22, SEA_FOAM))
        parts.append('<circle cx="%.1f" cy="%.1f" r="2.2" fill="%s" opacity="0.8"/>'
                     % (c + math.cos(a) * 23, c + math.sin(a) * 23, SEA_FOAM))
    if rng.random() < 0.5:
        # A coin or two catching the light on the bottom.
        for _ in range(rng.randint(2, 5)):
            a, r = rng.uniform(0, 2 * math.pi), rng.uniform(26, 46)
            parts.append('<circle cx="%.1f" cy="%.1f" r="1.4" fill="%s"/>' % (c + math.cos(a) * r, c + math.sin(a) * r, BRASS))
    return _svg(w, h, "".join(parts))


def shrine(rng):
    w, h = 90, 100
    body, light, dark = _wood(rng)
    roof = rng.choice((ROOF, "#6e5a48", "#5d7046"))
    parts = []
    # A wayside shrine: a little roofed niche on a post, an offering ledge in
    # front of it, candles and flowers left by whoever passed.
    parts.append('<rect x="14" y="8" width="62" height="48" fill="%s" stroke="%s" stroke-width="1.3"/>' % (roof, INK))
    parts.append('<line x1="45" y1="8" x2="45" y2="56" stroke="%s" stroke-width="1.6"/>' % INK)
    parts.append('<rect x="45" y="8" width="31" height="48" fill="%s" opacity="0.35"/>' % INK)
    for y in range(14, 56, 7):
        parts.append('<line x1="14" y1="%d" x2="76" y2="%d" stroke="%s" stroke-width="0.6" opacity="0.45"/>' % (y, y, INK))
    parts.append('<rect x="20" y="56" width="50" height="14" fill="%s" stroke="%s" stroke-width="1.1"/>' % (STONE, INK))
    parts.append('<rect x="22" y="58" width="46" height="4" fill="%s" opacity="0.5"/>' % light)
    # What has been left on the ledge.
    for k in range(rng.randint(2, 4)):
        x = rng.uniform(26, 64)
        parts.append('<circle cx="%.1f" cy="65" r="2.6" fill="%s" stroke="%s" stroke-width="0.6"/>' % (x, "#efe6d0", INK_SOFT))
        parts.append('<circle cx="%.1f" cy="65" r="1.2" fill="%s"/>' % (x, LAMPLIGHT))
    for k in range(rng.randint(2, 5)):
        x, y = rng.uniform(20, 70), rng.uniform(74, 92)
        col = rng.choice(BLOSSOM + ["#c0392b", "#7a5a86"])
        parts.append('<circle cx="%.1f" cy="%.1f" r="2.2" fill="%s" stroke="%s" stroke-width="0.5"/>' % (x, y, col, INK_SOFT))
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.8"/>' % (x, y + 2, x + rng.uniform(-3, 3), y + 7, LEAF))
    if rng.random() < 0.5:
        parts.append('<ellipse cx="%.1f" cy="80" rx="7" ry="4.5" fill="%s" stroke="%s" stroke-width="0.8"/>' % (rng.uniform(30, 60), HAY_LIGHT, INK))
    return _svg(w, h, "".join(parts))


def gallows(rng):
    w, h = 120, 120
    body, light, dark = _wood(rng)
    parts = []
    # The platform, its boards, the steps up one side, and the beam with its
    # rope over the trap. Seen from above, the beam is what reads.
    parts.append('<rect x="14" y="20" width="80" height="80" fill="%s" stroke="%s" stroke-width="1.5"/>' % (body, INK))
    for x in range(24, 94, 10):
        parts.append('<line x1="%d" y1="21" x2="%d" y2="99" stroke="%s" stroke-width="0.8" opacity="0.6"/>' % (x, x, dark))
    steps = "right" if rng.random() < 0.6 else "bottom"
    if steps == "right":
        for k in range(4):
            parts.append('<rect x="%d" y="44" width="6" height="32" fill="%s" stroke="%s" stroke-width="0.9"/>' % (94 + k * 6, light, INK))
    else:
        for k in range(4):
            parts.append('<rect x="38" y="%d" width="32" height="5" fill="%s" stroke="%s" stroke-width="0.9"/>' % (100 + k * 5, light, INK))
    # The trap: a square set in the boards, hinged on one side.
    parts.append('<rect x="44" y="50" width="20" height="20" fill="%s" stroke="%s" stroke-width="1.2"/>' % (dark, INK))
    parts.append('<line x1="44" y1="60" x2="64" y2="60" stroke="%s" stroke-width="0.7" opacity="0.7"/>' % INK)
    parts.append('<rect x="18" y="24" width="8" height="8" fill="%s" stroke="%s" stroke-width="1"/>' % (dark, INK))
    parts.append('<rect x="18" y="24" width="38" height="7" fill="%s" stroke="%s" stroke-width="1.3"/>' % (light, INK))
    parts.append('<line x1="54" y1="28" x2="54" y2="60" stroke="%s" stroke-width="1.6"/>' % ROPE)
    parts.append('<circle cx="54" cy="60" r="4" stroke="%s" stroke-width="1.4"/>' % ROPE)
    if rng.random() < 0.4:
        parts.append('<path d="M84,30 l6,-6 m-6,0 l6,6" stroke="%s" stroke-width="1.6"/>' % "#2a2522")
    # Half of them mirrored, so a town with two does not have two of one.
    body_svg = "".join(parts)
    if rng.random() < 0.5:
        body_svg = '<g transform="translate(%d 0) scale(-1 1)">%s</g>' % (w, body_svg)
    return _svg(w, h, body_svg)


def banner(rng):
    w, h = 110, 70
    cloth = rng.choice(CLOTHS)
    trim = rng.choice([c for c in CLOTHS if c != cloth] + [BRASS])
    parts = []
    # A pole with its flag streaming in the wind, seen from above: the cloth
    # lies out on the air and ripples, its shadow on the ground beneath it.
    tail = rng.choice(("square", "swallow", "pennant"))
    wave = lambda x, y: y + math.sin(x * 0.11 + 0.6) * 4
    top = [(16 + k * 10, wave(16 + k * 10, 26)) for k in range(9)]
    bot = [(16 + k * 10, wave(16 + k * 10, 46)) for k in range(9)]
    if tail == "pennant":
        top = [(x, y + (x - 16) * 0.12) for x, y in top]
        bot = [(x, y - (x - 16) * 0.12) for x, y in bot]
    end = []
    if tail == "swallow":
        mx = top[-1][0] - 12
        end = [(mx, (top[-1][1] + bot[-1][1]) / 2)]
    poly = top + end + list(reversed(bot)) if tail == "swallow" else top + list(reversed(bot))
    shadow = [(x + 5, y + 6) for x, y in poly]
    parts.append('<polygon points="%s" fill="%s" opacity="0.22"/>' % (_pts(shadow), INK))
    parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.2"/>' % (_pts(poly), cloth, INK))
    # The folds, from edge to edge of the cloth wherever it has narrowed to.
    for k in range(1, 8, 2):
        (x, y0), (_, y1) = top[k], bot[k]
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.4" opacity="0.18"/>'
                     % (x, y0 + 1, x, y1 - 1, INK))
    parts.append('<polyline points="%s" stroke="%s" stroke-width="1.6" opacity="0.9"/>' % (_pts(top[:3]), trim))
    # A device on the cloth: a ring, a cross or a star, in the trim colour.
    cx, cy = 42, wave(42, 36)
    dev = rng.choice(("ring", "cross", "star"))
    if dev == "ring":
        parts.append('<circle cx="%.1f" cy="%.1f" r="5" stroke="%s" stroke-width="2"/>' % (cx, cy, trim))
    elif dev == "cross":
        parts.append('<path d="M%.1f,%.1f h12 M%.1f,%.1f v12" stroke="%s" stroke-width="2.2"/>' % (cx - 6, cy, cx, cy - 6, trim))
    else:
        star = [(cx + math.cos(k * math.pi / 5 - math.pi / 2) * (6 if k % 2 == 0 else 2.6),
                 cy + math.sin(k * math.pi / 5 - math.pi / 2) * (6 if k % 2 == 0 else 2.6)) for k in range(10)]
        parts.append('<polygon points="%s" fill="%s"/>' % (_pts(star), trim))
    parts.append('<circle cx="12" cy="36" r="6" fill="%s" stroke="%s" stroke-width="1.2"/>' % (WOOD_DARK, INK))
    parts.append('<circle cx="12" cy="36" r="2.5" fill="%s" stroke="%s" stroke-width="0.8"/>' % (BRASS, INK))
    return _svg(w, h, "".join(parts))


def chicken_coop(rng):
    w, h = 130, 110
    body, light, dark = _wood(rng)
    roof = rng.choice((ROOF, "#7a6a4a", HAY_DARK))
    parts = []
    # A run of wire and posts, the hen house in one corner, and the hens.
    parts.append('<rect x="8" y="8" width="114" height="94" fill="%s" opacity="0.55"/>' % SOIL)
    for x in range(8, 123, 6):
        parts.append('<line x1="%d" y1="8" x2="%d" y2="102" stroke="%s" stroke-width="0.4" opacity="0.4"/>' % (x, x, INK))
    for y in range(8, 103, 6):
        parts.append('<line x1="8" y1="%d" x2="122" y2="%d" stroke="%s" stroke-width="0.4" opacity="0.4"/>' % (y, y, INK))
    parts.append('<rect x="8" y="8" width="114" height="94" stroke="%s" stroke-width="1.3"/>' % INK)
    for x, y in ((8, 8), (122, 8), (8, 102), (122, 102), (65, 8), (65, 102)):
        parts.append('<circle cx="%d" cy="%d" r="2.6" fill="%s" stroke="%s" stroke-width="0.8"/>' % (x, y, dark, INK))
    hx = rng.choice((10, 70))
    parts.append('<rect x="%d" y="10" width="50" height="40" fill="%s" stroke="%s" stroke-width="1.3"/>' % (hx, roof, INK))
    parts.append('<line x1="%d" y1="30" x2="%d" y2="30" stroke="%s" stroke-width="1.4"/>' % (hx, hx + 50, INK))
    parts.append('<rect x="%d" y="30" width="50" height="20" fill="%s" opacity="0.3"/>' % (hx, INK))
    parts.append('<polygon points="%d,50 %d,50 %d,64 %d,64" fill="%s" stroke="%s" stroke-width="0.9"/>' % (hx + 20, hx + 30, hx + 30, hx + 20, light, INK))
    for k in range(rng.randint(3, 6)):
        x, y = rng.uniform(18, 112), rng.uniform(58, 94)
        a = rng.uniform(0, 360)
        col = rng.choice(FEATHER)
        parts.append('<g transform="rotate(%.1f %.1f %.1f)">' % (a, x, y))
        parts.append('<ellipse cx="%.1f" cy="%.1f" rx="6" ry="4" fill="%s" stroke="%s" stroke-width="0.8"/>' % (x, y, col, INK))
        parts.append('<circle cx="%.1f" cy="%.1f" r="2.3" fill="%s" stroke="%s" stroke-width="0.6"/>' % (x + 6, y, col, INK))
        parts.append('<circle cx="%.1f" cy="%.1f" r="0.9" fill="%s"/>' % (x + 6.6, y - 1, COMB))
        parts.append('<path d="M%.1f,%.1f l-3,-1.5 l0,3 Z" fill="%s"/>' % (x - 5.5, y, _shade_hex(col, -0.3)))
        parts.append('</g>')
    for _ in range(rng.randint(6, 12)):
        parts.append('<circle cx="%.1f" cy="%.1f" r="0.8" fill="%s"/>' % (rng.uniform(14, 116), rng.uniform(56, 98), HAY_LIGHT))
    return _svg(w, h, "".join(parts))


def stocks(rng):
    w, h = 100, 60
    body, light, dark = _wood(rng)
    parts = []
    holes = rng.choice((2, 3))
    # A heavy beam split along its length, holes for the ankles (or the wrists
    # and neck, if it is a pillory), on two stout posts.
    parts.append('<rect x="8" y="24" width="84" height="14" fill="%s" stroke="%s" stroke-width="1.4"/>' % (body, INK))
    parts.append('<line x1="8" y1="31" x2="92" y2="31" stroke="%s" stroke-width="1"/>' % INK)
    parts.append('<line x1="10" y1="26.5" x2="90" y2="26.5" stroke="%s" stroke-width="0.8" opacity="0.6"/>' % light)
    for k in range(holes):
        x = 50 + (k - (holes - 1) / 2) * 22
        parts.append('<circle cx="%.1f" cy="31" r="4" fill="%s" stroke="%s" stroke-width="0.9"/>' % (x, "#2a2522", INK))
    for x in (6, 86):
        parts.append('<rect x="%d" y="20" width="8" height="22" fill="%s" stroke="%s" stroke-width="1.2"/>' % (x, dark, INK))
    parts.append('<rect x="44" y="21" width="12" height="4" fill="%s" stroke="%s" stroke-width="0.8"/>' % (IRON, INK))
    # The bench behind it, and what the crowd has thrown.
    parts.append('<rect x="20" y="44" width="60" height="8" fill="%s" stroke="%s" stroke-width="1"/>' % (light, INK))
    for _ in range(rng.randint(1, 4)):
        x, y = rng.uniform(16, 84), rng.uniform(6, 18)
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.6"/>'
                     % (x, y, rng.uniform(2, 3.2), rng.choice(CABBAGE + ["#b0442e", "#d6b25e"]), INK_SOFT))
    return _svg(w, h, "".join(parts))


def notice_board(rng):
    w, h = 100, 50
    body, light, dark = _wood(rng)
    parts = []
    # A board on two legs with a little roof of its own, seen from above: the
    # roof is a strip, the notices show on the face below it.
    parts.append('<rect x="8" y="10" width="84" height="12" fill="%s" stroke="%s" stroke-width="1.3"/>' % (dark, INK))
    parts.append('<line x1="8" y1="16" x2="92" y2="16" stroke="%s" stroke-width="0.9" opacity="0.8"/>' % INK)
    parts.append('<rect x="10" y="22" width="80" height="18" fill="%s" stroke="%s" stroke-width="1.2"/>' % (body, INK))
    x = 13
    while x < 84:
        pw = rng.uniform(8, 15)
        if x + pw > 88:
            break
        col = rng.choice(PAPER)
        ang = rng.uniform(-8, 8)
        parts.append('<g transform="rotate(%.1f %.1f 31)"><rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" stroke="%s" stroke-width="0.6"/>'
                     % (ang, x + pw / 2, x, 24 + rng.uniform(0, 2), pw, rng.uniform(10, 14), col, INK_SOFT))
        for k in range(3):
            parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.5" opacity="0.6"/>'
                         % (x + 1.5, 28 + k * 3, x + pw - 1.5, 28 + k * 3, INK_SOFT))
        parts.append('<circle cx="%.1f" cy="26" r="0.9" fill="%s"/></g>' % (x + pw / 2, IRON))
        x += pw + rng.uniform(1, 4)
    for lx in (12, 84):
        parts.append('<rect x="%d" y="40" width="4" height="4" fill="%s" stroke="%s" stroke-width="0.8"/>' % (lx, dark, INK))
    return _svg(w, h, "".join(parts))


def street_lamp(rng):
    w = h = 80
    c = 40
    parts = []
    # A lamp on a post: the glow on the ground first, then the lantern's
    # square cap and its bracket, which is what a lamp is from above.
    for k in range(4):
        parts.append('<circle cx="%d" cy="%d" r="%d" fill="%s" opacity="%.2f"/>' % (c, c, 34 - k * 7, LAMPLIGHT, 0.08 + k * 0.04))
    arm = rng.choice((0, 90, 180, 270))
    parts.append('<g transform="rotate(%d %d %d)">' % (arm, c, c))
    parts.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="2.4"/>' % (c, c, c + 18, c, IRON))
    parts.append('<circle cx="%d" cy="%d" r="4.5" fill="%s" stroke="%s" stroke-width="1"/>' % (c, c, STEEL, INK))
    parts.append('</g>')
    lx = c + round(math.cos(math.radians(arm)) * 18)
    ly = c + round(math.sin(math.radians(arm)) * 18)
    parts.append('<rect x="%d" y="%d" width="12" height="12" fill="%s" stroke="%s" stroke-width="1.2"/>' % (lx - 6, ly - 6, LAMPLIGHT, INK))
    parts.append('<polygon points="%d,%d %d,%d %d,%d %d,%d" fill="%s" stroke="%s" stroke-width="1"/>'
                 % (lx - 7, ly - 7, lx + 7, ly - 7, lx + 4, ly - 4, lx - 4, ly - 4, SOOT, INK))
    parts.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="0.8"/>' % (lx - 6, ly - 6, lx + 6, ly + 6, INK_SOFT))
    parts.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="0.8"/>' % (lx + 6, ly - 6, lx - 6, ly + 6, INK_SOFT))
    parts.append('<circle cx="%d" cy="%d" r="2.4" fill="#fff6d8"/>' % (lx, ly))
    return _svg(w, h, "".join(parts))


# --------------------------------------------------------------- workshop

# The trades, at battle scale, for the rooms the Room tool draws: the smithy's
# hearth and its grindstone, the weaver's loom and wheel, the potter's wheel
# and kiln, the joiner's bench and the tanner's frame. Seen from above and lit
# from the north like everything else. Added 2026-10-14 (art version 10).

COAL = "#2e2724"
COAL_GLOW = "#f08a32"
CLAY = "#b7744a"
CLAY_LIGHT = "#d39468"
CLAY_DARK = "#8a5234"
KILN_BRICK = "#9c5a3e"
HIDE = "#c9a678"
HIDE_DARK = "#9c7a4e"
LEATHER = "#7a4e30"
WOOL = ["#efe8da", "#d9cbb0", "#8a7a68", "#c2a27a"]
YARN = ["#8c4a3a", "#4a5f7d", "#5d7046", "#a07a3a", "#7a5a86", "#d8c39c"]


def forge(rng):
    w, h = 150, 110
    parts = []
    # The hearth: a raised block of stone with the coal bed sunk in it, the
    # hood's footing along the back wall (north), the bellows to one side.
    parts.append('<rect x="22" y="14" width="106" height="82" rx="4" fill="%s" stroke="%s" stroke-width="1.4"/>'
                 % (STONE, INK))
    for x in range(22, 128, 18):
        parts.append('<line x1="%d" y1="14" x2="%d" y2="96" stroke="%s" stroke-width="0.7" opacity="0.5"/>' % (x, x, STONE_DARK))
    parts.append('<rect x="22" y="14" width="106" height="16" fill="%s" stroke="%s" stroke-width="1.2"/>' % (STONE_DARK, INK))
    parts.append('<rect x="42" y="38" width="66" height="46" rx="10" fill="%s" stroke="%s" stroke-width="1.2"/>'
                 % (COAL, INK))
    heat = rng.uniform(0.55, 1.0)
    parts.append('<ellipse cx="75" cy="61" rx="%.1f" ry="%.1f" fill="%s" opacity="%.2f"/>'
                 % (22 * heat, 14 * heat, COAL_GLOW, 0.55 + 0.3 * heat))
    parts.append('<ellipse cx="75" cy="61" rx="%.1f" ry="%.1f" fill="%s" opacity="0.8"/>' % (9 * heat, 5 * heat, FLAME))
    for _ in range(rng.randint(14, 22)):
        x, y = rng.uniform(46, 104), rng.uniform(42, 80)
        hot = math.hypot((x - 75) / 26, (y - 61) / 17) < heat
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.4"/>'
                     % (x, y, rng.uniform(1.6, 3.4), EMBER if hot and rng.random() < 0.6 else SOOT, INK))
    # The tuyere: where the bellows' blast comes in from the side.
    side = rng.choice((-1, 1))
    tx = 42 if side < 0 else 108
    parts.append('<rect x="%d" y="58" width="%d" height="6" fill="%s" stroke="%s" stroke-width="0.8"/>'
                 % (min(tx, tx + side * 22), 22, IRON, INK))
    bx = 4 if side < 0 else 128
    parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.2"/>'
                 % (_pts([(bx + (18 if side < 0 else 0), 52), (bx + (18 if side < 0 else 0), 70),
                          (bx + (0 if side < 0 else 18), 84), (bx + (0 if side < 0 else 18), 38)]), LEATHER, INK))
    hx = bx - 4 if side < 0 else bx + 22
    parts.append('<line x1="%d" y1="44" x2="%d" y2="78" stroke="%s" stroke-width="3"/>' % (hx, hx, WOOD_DARK))
    for k in range(3):
        y = 46 + k * 8
        parts.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="0.7" opacity="0.7"/>'
                     % (bx + 3, y + 2, bx + 15, y + 2, WOOD_DARK))
    if rng.random() < 0.7:
        # Tongs left across the rim.
        parts.append('<path d="M60,90 L96,80 M60,92 L96,86" stroke="%s" stroke-width="1.8"/>' % IRON)
    if rng.random() < 0.5:
        # A quench tub at the corner.
        parts.append('<circle cx="122" cy="94" r="12" fill="%s" stroke="%s" stroke-width="1.2"/>' % (WOOD_DARK, INK))
        parts.append('<circle cx="122" cy="94" r="9" fill="%s"/>' % WATER)
        parts.append('<path d="M116,92 q3,-3 6,0" stroke="#ffffff" stroke-width="0.8" opacity="0.5"/>')
    return _svg(w, h, "".join(parts))


def workbench(rng):
    w, h = 140, 66
    body, light, dark = _wood(rng)
    parts = [
        '<rect x="4" y="10" width="132" height="46" rx="2" fill="%s" stroke="%s" stroke-width="1.3"/>' % (body, INK),
        _boards(4, 10, 132, 46, 3, True, dark, 0.5),
        '<line x1="5" y1="12" x2="135" y2="12" stroke="%s" stroke-width="1.6" opacity="0.7"/>' % light,
    ]
    # A vice at one end, its screw and handle standing off the front edge.
    vx = rng.choice((10, 112))
    parts.append('<rect x="%d" y="48" width="18" height="12" fill="%s" stroke="%s" stroke-width="1"/>' % (vx, dark, INK))
    parts.append('<line x1="%d" y1="64" x2="%d" y2="64" stroke="%s" stroke-width="2"/>' % (vx - 4, vx + 22, IRON))
    tools = ["saw", "mallet", "chisels", "plane", "square"]
    rng.shuffle(tools)
    x = 34
    for tool in tools[:rng.randint(2, 4)]:
        if tool == "saw":
            parts.append('<polygon points="%d,18 %d,18 %d,30 %d,30" fill="%s" stroke="%s" stroke-width="0.8"/>'
                         % (x, x + 30, x + 30, x + 4, STEEL_LIGHT, INK))
            parts.append('<rect x="%d" y="16" width="9" height="16" rx="2" fill="%s" stroke="%s" stroke-width="0.8"/>'
                         % (x + 28, WOOD_LIGHT, INK))
            x += 44
        elif tool == "mallet":
            parts.append('<rect x="%d" y="30" width="22" height="4" rx="1.5" fill="%s" stroke="%s" stroke-width="0.7"/>'
                         % (x, WOOD_LIGHT, INK))
            parts.append('<rect x="%d" y="24" width="10" height="16" rx="2" fill="%s" stroke="%s" stroke-width="0.9"/>'
                         % (x + 20, dark, INK))
            x += 36
        elif tool == "chisels":
            for k in range(3):
                parts.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="2.4"/>'
                             % (x + k * 6, 20, x + k * 6, 30, WOOD_LIGHT))
                parts.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="1.8"/>'
                             % (x + k * 6, 30, x + k * 6, 38, STEEL))
            x += 24
        elif tool == "plane":
            parts.append('<rect x="%d" y="20" width="24" height="11" rx="3" fill="%s" stroke="%s" stroke-width="0.9"/>'
                         % (x, light, INK))
            parts.append('<rect x="%d" y="23" width="5" height="5" fill="%s"/>' % (x + 10, STEEL))
            x += 32
        else:
            parts.append('<path d="M%d,20 L%d,40 L%d,40" stroke="%s" stroke-width="2.4"/>' % (x, x, x + 14, STEEL))
            x += 22
        if x > 104:
            break
    # Shavings curled on the floor in front of it.
    for _ in range(rng.randint(3, 7)):
        sx, sy = rng.uniform(12, 128), rng.uniform(56, 64)
        parts.append('<path d="M%.1f,%.1f q2,-3 4,0 q-2,2 -3,0" stroke="%s" stroke-width="0.8" opacity="0.9"/>'
                     % (sx, sy, HAY_LIGHT))
    return _svg(w, h, "".join(parts))


def loom(rng):
    w, h = 120, 100
    body, light, dark = _wood(rng)
    warp = rng.choice(YARN)
    weft = rng.choice([c for c in YARN if c != warp])
    parts = [
        # The frame, the warp threads running front to back, the cloth already
        # woven wound towards the weaver's bench (south).
        '<rect x="10" y="8" width="100" height="72" fill="none" stroke="%s" stroke-width="5"/>' % body,
        '<rect x="10" y="8" width="100" height="72" fill="none" stroke="%s" stroke-width="0.9"/>' % INK,
    ]
    # The floor seen between the threads, so a pale warp still reads.
    parts.append('<rect x="13" y="11" width="94" height="66" fill="%s" opacity="0.45"/>' % SOOT)
    for k in range(17):
        x = 18 + k * 5
        parts.append('<line x1="%d" y1="12" x2="%d" y2="56" stroke="%s" stroke-width="1.1"/>' % (x, x, warp))
    woven = rng.uniform(56, 70)
    parts.append('<rect x="16" y="54" width="88" height="%.1f" fill="%s" stroke="%s" stroke-width="0.8"/>'
                 % (woven - 54 + 8, weft, INK))
    for y in range(56, int(woven + 8), 3):
        parts.append('<line x1="16" y1="%d" x2="104" y2="%d" stroke="%s" stroke-width="0.6" opacity="0.5"/>'
                     % (y, y, _shade_hex(weft, -0.25)))
    # The beater bar across the warp, and the shuttle resting on the cloth.
    parts.append('<rect x="12" y="48" width="96" height="5" fill="%s" stroke="%s" stroke-width="0.9"/>' % (dark, INK))
    sx = rng.uniform(30, 80)
    parts.append('<ellipse cx="%.1f" cy="%.1f" rx="9" ry="3" fill="%s" stroke="%s" stroke-width="0.8"/>'
                 % (sx, woven, light, INK))
    parts.append('<rect x="30" y="86" width="60" height="10" rx="2" fill="%s" stroke="%s" stroke-width="1.1"/>' % (dark, INK))
    return _svg(w, h, "".join(parts))


def spinning_wheel(rng):
    w, h = 90, 80
    body, light, dark = _wood(rng)
    wool = rng.choice(WOOL)
    parts = [
        # Seen from above a spinning wheel is mostly its table and the edge of
        # the wheel: a long slanted bench with the wheel's rim standing on it.
        '<polygon points="10,52 70,30 78,40 18,62" fill="%s" stroke="%s" stroke-width="1.2"/>' % (body, INK),
        '<line x1="12" y1="54" x2="72" y2="32" stroke="%s" stroke-width="1.2" opacity="0.6"/>' % light,
        '<ellipse cx="34" cy="36" rx="22" ry="7" transform="rotate(-20 34 36)" fill="none" stroke="%s" stroke-width="3"/>' % dark,
        '<ellipse cx="34" cy="36" rx="22" ry="7" transform="rotate(-20 34 36)" fill="none" stroke="%s" stroke-width="0.8"/>' % INK,
        '<line x1="14" y1="43" x2="54" y2="29" stroke="%s" stroke-width="1"/>' % INK_SOFT,
    ]
    # The flyer and its bobbin of spun yarn at the far end.
    parts.append('<rect x="64" y="40" width="14" height="7" rx="2" transform="rotate(-20 71 43)" fill="%s" stroke="%s" stroke-width="0.8"/>'
                 % (wool, INK))
    # A basket of fleece on the floor beside it.
    if rng.random() < 0.75:
        parts.append('<circle cx="70" cy="66" r="11" fill="%s" stroke="%s" stroke-width="1"/>' % (WICKER, INK))
        for _ in range(5):
            parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.95"/>'
                         % (70 + rng.uniform(-5, 5), 66 + rng.uniform(-5, 5), rng.uniform(3, 5), wool))
    parts.append('<circle cx="22" cy="70" r="7" fill="%s" stroke="%s" stroke-width="1"/>' % (dark, INK))
    return _svg(w, h, "".join(parts))


def potters_wheel(rng):
    w = h = 84
    c = 40
    parts = [
        # The kick wheel under the bench shows as a ring round the head.
        '<circle cx="%d" cy="%d" r="30" fill="%s" stroke="%s" stroke-width="1.3"/>' % (c, c, WOOD_DARK, INK),
        '<circle cx="%d" cy="%d" r="21" fill="%s" stroke="%s" stroke-width="1"/>' % (c, c, STONE, INK),
    ]
    # The pot on the wheel: rings of a thrown wall, and its open mouth.
    r = rng.uniform(9, 14)
    parts.append('<circle cx="%d" cy="%d" r="%.1f" fill="%s" stroke="%s" stroke-width="1"/>' % (c, c, r, CLAY, INK))
    parts.append('<circle cx="%d" cy="%d" r="%.1f" fill="%s" stroke="%s" stroke-width="0.6"/>' % (c, c, r * 0.65, CLAY_DARK, INK_SOFT))
    parts.append('<path d="M%.1f,%d A%.1f,%.1f 0 0 1 %d,%.1f" stroke="%s" stroke-width="1.4" opacity="0.8"/>'
                 % (c - r + 2, c, r - 2, r - 2, c, c - r + 2, CLAY_LIGHT))
    for k in range(rng.randint(0, 3)):
        a = math.radians(200 + k * 50 + rng.uniform(-10, 10))
        pr = rng.uniform(5, 7)
        x, y = c + math.cos(a) * 36, c + math.sin(a) * 36
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.9"/>' % (x, y, pr, CLAY_LIGHT, INK))
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s"/>' % (x, y, pr * 0.5, CLAY_DARK))
    parts.append('<rect x="62" y="56" width="18" height="22" rx="3" fill="%s" stroke="%s" stroke-width="1"/>' % (WOOD, INK))
    return _svg(w, h, "".join(parts))


def grindstone(rng):
    w, h = 90, 70
    body, light, dark = _wood(rng)
    parts = [
        # A frame of two rails, the stone standing in it on its axle -- from
        # above a thick dark slot -- and the crank at one end.
        '<rect x="8" y="12" width="74" height="8" fill="%s" stroke="%s" stroke-width="1"/>' % (body, INK),
        '<rect x="8" y="48" width="74" height="8" fill="%s" stroke="%s" stroke-width="1"/>' % (body, INK),
        '<line x1="14" y1="34" x2="80" y2="34" stroke="%s" stroke-width="3"/>' % IRON,
        '<rect x="30" y="20" width="30" height="28" fill="%s" stroke="%s" stroke-width="0.8" opacity="0.85"/>' % (WATER, INK_SOFT),
        '<rect x="38" y="16" width="14" height="36" rx="3" fill="%s" stroke="%s" stroke-width="1.3"/>' % (STONE, INK),
        '<line x1="41" y1="18" x2="41" y2="50" stroke="%s" stroke-width="1.2" opacity="0.7"/>' % STEEL_LIGHT,
    ]
    end = rng.choice((0, 1))
    cx = 80 if end else 10
    parts.append('<path d="M%d,34 L%d,34 L%d,24" stroke="%s" stroke-width="2.2"/>' % (cx, cx + (6 if end else -6), cx + (6 if end else -6), IRON))
    parts.append('<circle cx="%d" cy="22" r="2.4" fill="%s" stroke="%s" stroke-width="0.6"/>' % (cx + (6 if end else -6), light, INK))
    if rng.random() < 0.5:
        parts.append('<path d="M20,62 L46,58" stroke="%s" stroke-width="2.4"/>' % STEEL_LIGHT)
        parts.append('<path d="M46,58 L54,57" stroke="%s" stroke-width="3"/>' % WOOD_DARK)
    return _svg(w, h, "".join(parts))


def kiln(rng):
    w = h = 120
    c = 58
    parts = [
        # A bottle kiln from above: the brick dome in rings, the vent at the
        # crown, and the firing mouth on the south side, glowing when lit.
        '<circle cx="%d" cy="%d" r="48" fill="%s" stroke="%s" stroke-width="1.5"/>' % (c, c, KILN_BRICK, INK),
    ]
    for r in (40, 31, 22):
        parts.append('<circle cx="%d" cy="%d" r="%d" stroke="%s" stroke-width="0.9" opacity="0.7"/>' % (c, c, r, CLAY_DARK))
    for k in range(24):
        a = math.radians(k * 15 + rng.uniform(-3, 3))
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.7" opacity="0.6"/>'
                     % (c + math.cos(a) * 40, c + math.sin(a) * 40, c + math.cos(a) * 48, c + math.sin(a) * 48, CLAY_DARK))
    parts.append('<circle cx="%d" cy="%d" r="9" fill="%s" stroke="%s" stroke-width="1"/>' % (c, c, SOOT, INK))
    lit = rng.random() < 0.6
    parts.append('<rect x="%d" y="%d" width="18" height="16" rx="3" fill="%s" stroke="%s" stroke-width="1.2"/>'
                 % (c - 9, c + 42, COAL_GLOW if lit else SOOT, INK))
    if lit:
        parts.append('<rect x="%d" y="%d" width="10" height="8" rx="2" fill="%s"/>' % (c - 5, c + 46, FLAME))
        parts.append('<circle cx="%d" cy="%d" r="4" fill="%s" opacity="0.6"/>' % (c, c, EMBER))
    # Smoke, or a stack of fired pots waiting by the mouth.
    if rng.random() < 0.5:
        for k in range(3):
            parts.append('<circle cx="%d" cy="%d" r="%d" fill="#9a948c" opacity="%.2f"/>' % (c + 6 + k * 7, c - 4 - k * 6, 5 + k * 2, 0.35 - k * 0.08))
    else:
        for k in range(rng.randint(2, 4)):
            x = c + 20 + k * 9
            parts.append('<circle cx="%d" cy="%d" r="5" fill="%s" stroke="%s" stroke-width="0.8"/>' % (x, c + 50, CLAY_LIGHT, INK))
            parts.append('<circle cx="%d" cy="%d" r="2.2" fill="%s"/>' % (x, c + 50, CLAY_DARK))
    return _svg(w, h, "".join(parts))


def tanning_rack(rng):
    w, h = 110, 100
    body, light, dark = _wood(rng)
    hide = rng.choice((HIDE, "#b08a5e", "#d8c09a"))
    parts = [
        '<rect x="8" y="8" width="94" height="84" fill="none" stroke="%s" stroke-width="6"/>' % body,
        '<rect x="8" y="8" width="94" height="84" fill="none" stroke="%s" stroke-width="0.9"/>' % INK,
    ]
    # The hide, stretched by lacing to the frame: an irregular outline with
    # the legs pulled out to the corners.
    pts = []
    for k in range(16):
        a = math.pi * 2 * k / 16
        corner = abs(math.sin(2 * a)) > 0.85
        r = (38 if corner else 28) + rng.uniform(-3, 3)
        pts.append((55 + math.cos(a) * r * 1.05, 50 + math.sin(a) * r * 0.95))
    parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.1"/>' % (_pts(pts), hide, INK))
    parts.append('<ellipse cx="55" cy="50" rx="16" ry="20" fill="%s" opacity="0.35"/>' % HIDE_DARK)
    for x, y in pts[::2]:
        fx = 8 if x < 30 else 102 if x > 80 else x
        fy = 8 if y < 25 else 92 if y > 75 else y
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.8"/>' % (x, y, fx, fy, ROPE))
    if rng.random() < 0.5:
        parts.append('<path d="M70,36 L84,28" stroke="%s" stroke-width="2.2"/><path d="M84,28 L90,25" stroke="%s" stroke-width="3"/>'
                     % (STEEL_LIGHT, dark))
    return _svg(w, h, "".join(parts))


# -------------------------------------------------------------------- wilds
#
# Points of interest for a hex crawl, drawn at the scale of the mountains and
# the ruins -- side on, an inch across on a region map -- so one can stand in
# the middle of a hex and say what is there: a barrow, a temple, a lair. Added
# 2026-12-09 (art version 11), with the Hex paint tool. Each function takes
# only its own rng, so adding them leaves every older symbol's bytes alone.

SAND = "#d9c08c"
SAND_DARK = "#b39566"
MESA = "#b8714a"
MESA_LIGHT = "#d6976a"
MESA_DARK = "#8a4c30"
PALM_LEAF = "#5b7a3a"
BONE = "#ece3cc"
SHADOW = "#2a2018"


def barrow(rng):
    w, h = 50, 26
    base = h - 3
    top = rng.uniform(6, 9)
    parts = ['<path d="M3,%d Q25,%.1f 47,%d Z" fill="%s" stroke="%s" stroke-width="1.3"/>'
             % (base, top - 4, base, LEAF_LIGHT, INK)]
    # The quadratic's control point is above the mound; its crown is halfway
    # between that and the base, and the shading has to stop there.
    crown = (base + top - 4) / 2.0
    parts.append(_hatch([(25, crown + 1), (36, crown + 3), (44, base - 1), (25, base)], 2.6, math.pi / 2.6, INK_SOFT, 0.6, 0.4))
    # The way in: a dark doorway framed by three stones, set into the mound.
    if rng.random() < 0.7:
        dx = rng.uniform(19, 25)
        parts.append('<path d="M%.1f,%d v-7 h8 v7 Z" fill="%s"/>' % (dx, base, SHADOW))
        parts.append('<path d="M%.1f,%d v-8 M%.1f,%d v-8 M%.1f,%d h11" stroke="%s" stroke-width="2.2"/>'
                     % (dx - 1, base, dx + 9, base, dx - 1.5, base - 8, STONE_DARK))
    for k in range(rng.randint(1, 3)):
        x = rng.uniform(8, 42)
        parts.append('<path d="M%.1f,%.1f v-3" stroke="%s" stroke-width="2" />' % (x, base - 1, STONE))
    parts.append('<path d="M1,%d h48" stroke="%s" stroke-width="1.1" opacity="0.7"/>' % (base, INK))
    return _svg(w, h, "".join(parts))


def temple(rng):
    w, h = 48, 40
    base = h - 3
    cols = rng.choice((4, 5, 6))
    broken = rng.random() < 0.4
    parts = ['<rect x="4" y="%d" width="40" height="4" fill="%s" stroke="%s" stroke-width="1.1"/>' % (base - 4, STONE, INK),
             '<rect x="7" y="%d" width="34" height="3" fill="%s" stroke="%s" stroke-width="1"/>' % (base - 7, FILL_LIGHT, INK)]
    top = 14
    span = 30.0 / (cols - 1)
    for i in range(cols):
        x = 9 + i * span
        ch = top if not (broken and i == cols - 1) else top + rng.uniform(6, 11)
        parts.append('<rect x="%.1f" y="%.1f" width="3.4" height="%.1f" fill="%s" stroke="%s" stroke-width="0.9"/>'
                     % (x - 1.7, ch, base - 7 - ch, FILL_LIGHT, INK))
    roof_r = 43 if not broken else 33
    parts.append('<rect x="5" y="%d" width="%d" height="3" fill="%s" stroke="%s" stroke-width="1"/>' % (top - 3, roof_r - 5, FILL_MID, INK))
    parts.append('<polygon points="5,%d 24,3 %d,%d" fill="%s" stroke="%s" stroke-width="1.2"/>'
                 % (top - 3, roof_r if not broken else 31, top - 3 if not broken else 6, FILL_MID, INK))
    parts.append(_hatch([(24, 3), (roof_r, top - 3), (24, top - 3)], 2.4, math.pi / 2.6, INK_SOFT, 0.6, 0.4))
    if broken:
        for k in range(3):
            x = rng.uniform(36, 46)
            parts.append('<rect x="%.1f" y="%d" width="4" height="2.6" fill="%s" stroke="%s" stroke-width="0.7"/>' % (x, base - 2, STONE, INK))
    return _svg(w, h, "".join(parts))


def obelisk(rng):
    w, h = 24, 50
    base = h - 3
    tall = rng.uniform(34, 42)
    lean = rng.uniform(-1.5, 1.5)
    tw, bw = 3.2, 5.6
    body = [(12 - bw, base - 4), (12 - tw + lean, base - tall), (12 + tw + lean, base - tall), (12 + bw, base - 4)]
    parts = ['<rect x="3" y="%d" width="18" height="4" fill="%s" stroke="%s" stroke-width="1"/>' % (base - 4, STONE_DARK, INK),
             '<polygon points="%s" fill="%s"/>' % (_pts(body[:2] + [(12 + lean * 0.5, base - tall), (12, base - 4)]), STONE),
             '<polygon points="%s" fill="%s"/>' % (_pts([(12, base - 4), (12 + lean * 0.5, base - tall)] + body[2:]), STONE_DARK),
             '<polygon points="%s" stroke="%s" stroke-width="1.2"/>' % (_pts(body), INK),
             '<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="%s" stroke="%s" stroke-width="1"/>'
             % (12 - tw + lean, base - tall, 12 + lean, base - tall - 6, 12 + tw + lean, base - tall, FILL_LIGHT, INK)]
    # Carved signs down the face, or a glow for one that is still awake.
    glow = rng.random() < 0.35
    for k in range(4):
        y = base - tall + 8 + k * 6
        col = "#7fd0e0" if glow else INK_SOFT
        parts.append('<path d="M%.1f,%.1f h2.4 m-1.2,0 v2.4" stroke="%s" stroke-width="0.8" opacity="0.9"/>' % (10.8 + lean * 0.4, y, col))
    return _svg(w, h, "".join(parts))


def lair(rng):
    w, h = 44, 32
    base = h - 3
    parts = ['<path d="M2,%d Q6,9 22,6 Q38,9 42,%d Z" fill="%s" stroke="%s" stroke-width="1.3"/>' % (base, base, STONE_DARK, INK),
             _hatch([(22, 6), (42, base), (22, base)], 2.6, math.pi / 2.6, INK, 0.6, 0.35),
             '<path d="M13,%d Q13,14 22,13 Q31,14 31,%d Z" fill="%s"/>' % (base, base, SHADOW)]
    # Eyes in the dark, and bones left at the threshold.
    if rng.random() < 0.6:
        parts.append('<circle cx="19.5" cy="19" r="1.2" fill="#e8c040"/><circle cx="24.5" cy="19" r="1.2" fill="#e8c040"/>')
    for k in range(rng.randint(2, 4)):
        x = rng.uniform(6, 38)
        a = rng.uniform(-0.6, 0.6)
        dx, dy = math.cos(a) * 3.5, math.sin(a) * 3.5
        parts.append('<path d="M%.1f,%.1f L%.1f,%.1f" stroke="%s" stroke-width="1.6"/>' % (x - dx, base + 1 - dy, x + dx, base + 1 + dy, BONE))
    sx = rng.uniform(32, 36)
    parts.append('<circle cx="%.1f" cy="%d" r="2.6" fill="%s" stroke="%s" stroke-width="0.6"/>' % (sx, base - 1, BONE, INK))
    parts.append('<circle cx="%.1f" cy="%d" r="0.6" fill="%s"/><circle cx="%.1f" cy="%d" r="0.6" fill="%s"/>'
                 % (sx - 0.9, base - 1, INK, sx + 0.9, base - 1, INK))
    return _svg(w, h, "".join(parts))


def mesa(rng):
    w, h = 60, 34
    base = h - 3
    top = rng.uniform(7, 11)
    l0, r0 = rng.uniform(4, 9), rng.uniform(51, 56)
    l1, r1 = l0 + rng.uniform(6, 10), r0 - rng.uniform(6, 10)
    face = [(l0, base), (l1, top), (r1, top), (r0, base)]
    parts = ['<polygon points="%s" fill="%s"/>' % (_pts([(l0, base), (l1, top), (30, top), (30, base)]), MESA_LIGHT),
             '<polygon points="%s" fill="%s"/>' % (_pts([(30, base), (30, top), (r1, top), (r0, base)]), MESA),
             _hatch([(30, top), (r1, top), (r0, base), (30, base)], 2.6, math.pi / 2.6, MESA_DARK, 0.7, 0.5)]
    # Strata across the face: the thing that says mesa rather than hill.
    for k in range(1, 4):
        y = top + (base - top) * k / 4.0
        parts.append('<path d="M%.1f,%.1f Q30,%.1f %.1f,%.1f" stroke="%s" stroke-width="0.8" opacity="0.7"/>'
                     % (l0 + (l1 - l0) * (1 - k / 4.0), y, y + rng.uniform(-1, 1), r0 - (r0 - r1) * (1 - k / 4.0), y, MESA_DARK))
    parts.append('<polygon points="%s" stroke="%s" stroke-width="1.4"/>' % (_pts(face), INK))
    parts.append('<path d="M1,%d h58" stroke="%s" stroke-width="1.1" opacity="0.7"/>' % (base, INK))
    return _svg(w, h, "".join(parts))


def oasis(rng):
    w, h = 54, 36
    base = h - 4
    parts = ['<ellipse cx="27" cy="%d" rx="24" ry="5" fill="%s" stroke="%s" stroke-width="1"/>' % (base, SAND, SAND_DARK),
             '<ellipse cx="%.1f" cy="%d" rx="11" ry="3" fill="%s" stroke="%s" stroke-width="1"/>' % (rng.uniform(25, 30), base, WATER, INK)]
    for k in range(rng.randint(2, 3)):
        x = [12, 41, 30][k] + rng.uniform(-2, 2)
        lean = rng.uniform(-3, 3)
        ty = rng.uniform(6, 11)
        parts.append('<path d="M%.1f,%d Q%.1f,%.1f %.1f,%.1f" stroke="%s" stroke-width="1.8"/>'
                     % (x, base - 1, x + lean * 0.3, (base + ty) / 2, x + lean, ty, TRUNK))
        for j in range(5):
            a = math.pi * (1.05 + 0.9 * j / 4)
            ex, ey = x + lean + math.cos(a) * 8, ty + math.sin(a) * 4 + 4
            parts.append('<path d="M%.1f,%.1f Q%.1f,%.1f %.1f,%.1f" stroke="%s" stroke-width="1.6"/>'
                         % (x + lean, ty, x + lean + math.cos(a) * 5, ty + math.sin(a) * 5, ex, ey, PALM_LEAF))
    return _svg(w, h, "".join(parts))


def crater(rng):
    w, h = 50, 28
    cy = 16
    rx, ry = rng.uniform(19, 22), rng.uniform(8, 10)
    parts = ['<ellipse cx="25" cy="%d" rx="%.1f" ry="%.1f" fill="%s" stroke="%s" stroke-width="1.3"/>' % (cy, rx + 3, ry + 3, FILL_MID, INK),
             '<ellipse cx="25" cy="%d" rx="%.1f" ry="%.1f" fill="%s" stroke="%s" stroke-width="1"/>' % (cy + 1, rx - 2, ry - 2, FILL_DARK, INK_SOFT),
             _hatch([(25 - rx, cy), (25, cy - ry), (25 + rx, cy), (25, cy - 1)], 2.2, math.pi / 4, INK_SOFT, 0.6, 0.45)]
    inside = rng.random()
    if inside < 0.4:
        parts.append('<ellipse cx="25" cy="%d" rx="%.1f" ry="%.1f" fill="%s" opacity="0.85"/>' % (cy + 2, rx * 0.45, ry * 0.4, WATER))
    elif inside < 0.7:
        parts.append('<path d="M23,%d l2,-4 l3,3 l-2,3 Z" fill="#5a6a7a" stroke="%s" stroke-width="0.8"/>' % (cy + 3, INK))
    for k in range(6):
        a = rng.uniform(0, math.pi * 2)
        x, y = 25 + math.cos(a) * (rx + 6), cy + math.sin(a) * (ry + 5)
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.6"/>' % (x, y, rng.uniform(0.8, 1.6), STONE, INK))
    return _svg(w, h, "".join(parts))


def inn(rng):
    w, h = 46, 38
    base = h - 3
    parts = ['<rect x="8" y="17" width="26" height="%d" fill="%s" stroke="%s" stroke-width="1.2"/>' % (base - 17, FILL_LIGHT, INK),
             '<polygon points="5,18 21,6 37,18" fill="%s" stroke="%s" stroke-width="1.2"/>' % (ROOF, INK),
             '<rect x="18" y="%d" width="6" height="8" fill="%s" stroke="%s" stroke-width="0.9"/>' % (base - 8, INK_SOFT, INK)]
    lit = rng.random() < 0.7
    for x in (11, 27):
        parts.append('<rect x="%d" y="21" width="4" height="4" fill="%s" stroke="%s" stroke-width="0.7"/>' % (x, "#f2d98a" if lit else INK_SOFT, INK))
    parts.append('<rect x="27" y="7" width="3" height="6" fill="%s" stroke="%s" stroke-width="0.8"/>' % (STONE_DARK, INK))
    if lit:
        parts.append('<path d="M28.5,6 q-2,-3 1,-5" stroke="%s" stroke-width="0.9" opacity="0.6"/>' % INK_SOFT)
    # The hanging sign on its bracket, the one mark that says inn and not farm.
    parts.append('<path d="M34,20 h7 M39,20 v2" stroke="%s" stroke-width="1.1"/>' % INK)
    parts.append('<rect x="36" y="22" width="7" height="5" fill="%s" stroke="%s" stroke-width="0.8"/>' % (rng.choice(("#b5813e", "#7a3b2e", "#3f5a7a")), INK))
    parts.append('<path d="M2,%d h42" stroke="%s" stroke-width="1.1" opacity="0.7"/>' % (base, INK))
    return _svg(w, h, "".join(parts))


# ---------------------------------------------------------------- the keep
#
# Inside a castle at battle scale, seventy pixels to five feet and seen from
# above like the furnishings: the great hall's throne and hearth, a suit of
# armour on its stand, the chapel's pews and font, the library's lectern and
# writing desk, and a bathhouse tub. Added 2026-12-09 (art version 12), with
# coats of arms for regions; the throne's cushion and the armour's shield
# take their colours from the same heraldic tinctures.

GILT = "#c9a043"
GILT_LIGHT = "#e8c76a"
VELVET = ["#8c2f2a", "#2f4f86", "#3c6b3a", "#6a3b78"]
TINCTURE = ["#b0372c", "#2d5896", "#3b7838", "#6c3d7c", "#2a2622"]
METAL = ["#dcb043", "#efeadc"]
STONE_LIGHT = "#d3c9b6"
BATH_WATER = "#8fc6c9"
COPPER = "#b8703f"
COPPER_LIGHT = "#d9955e"
PAGE = "#f3ead2"


def throne(rng):
    w, h = 112, 112
    cloth = rng.choice(VELVET)
    body, light, dark = _wood(rng)
    gilt = rng.random() < 0.6
    trim = GILT if gilt else light
    parts = [
        # The dais: two steps of stone, the lower wider, so it reads as raised.
        '<rect x="2" y="16" width="108" height="94" rx="3" fill="%s" stroke="%s" stroke-width="1.3"/>' % (STONE, INK),
        '<rect x="12" y="10" width="88" height="88" rx="2" fill="%s" stroke="%s" stroke-width="1.2"/>' % (STONE_LIGHT, INK),
        _hatch([(2, 98), (110, 98), (110, 110), (2, 110)], 2.4, math.pi / 4, INK_SOFT, 0.6, 0.35),
        # The seat and its arms.
        '<rect x="26" y="26" width="60" height="56" rx="3" fill="%s" stroke="%s" stroke-width="1.3"/>' % (body, INK),
        '<rect x="22" y="30" width="10" height="52" rx="2" fill="%s" stroke="%s" stroke-width="1.1"/>' % (dark, INK),
        '<rect x="80" y="30" width="10" height="52" rx="2" fill="%s" stroke="%s" stroke-width="1.1"/>' % (dark, INK),
        '<rect x="34" y="34" width="44" height="42" rx="6" fill="%s" stroke="%s" stroke-width="1"/>' % (cloth, INK),
        '<path d="M38,40 q18,8 36,0" stroke="#ffffff" stroke-width="1" opacity="0.25"/>',
    ]
    # The high back along the top edge, pointed or arched.
    if rng.random() < 0.5:
        parts.append('<path d="M20,30 L20,14 L56,4 L92,14 L92,30 Z" fill="%s" stroke="%s" stroke-width="1.3"/>' % (dark, INK))
    else:
        parts.append('<path d="M20,30 L20,16 Q56,-2 92,16 L92,30 Z" fill="%s" stroke="%s" stroke-width="1.3"/>' % (dark, INK))
    parts.append('<path d="M24,26 L88,26" stroke="%s" stroke-width="1.6"/>' % trim)
    for x in (22, 90):
        parts.append('<circle cx="%d" cy="28" r="3.4" fill="%s" stroke="%s" stroke-width="0.8"/>' % (x, trim, INK))
        parts.append('<circle cx="%d" cy="82" r="3" fill="%s" stroke="%s" stroke-width="0.8"/>' % (x + (4 if x < 56 else -4), trim, INK))
    parts.append('<circle cx="56" cy="11" r="3" fill="%s" stroke="%s" stroke-width="0.8"/>' % (trim, INK))
    return _svg(w, h, "".join(parts))


def pew(rng):
    w = rng.choice((176, 210, 244))
    h = 46
    body, light, dark = _wood(rng)
    parts = [
        # The back along the top, the seat in front of it, an end board at each side.
        '<rect x="6" y="2" width="%d" height="9" rx="2" fill="%s" stroke="%s" stroke-width="1.2"/>' % (w - 12, dark, INK),
        '<rect x="6" y="11" width="%d" height="26" fill="%s" stroke="%s" stroke-width="1.2"/>' % (w - 12, body, INK),
        _boards(6, 11, w - 12, 26, 3, True, dark, 0.45),
        '<line x1="7" y1="12.5" x2="%d" y2="12.5" stroke="%s" stroke-width="1.4" opacity="0.6"/>' % (w - 7, light),
    ]
    for x in (0, w - 8):
        parts.append('<path d="M%d,0 h8 v40 q-4,5 -8,0 Z" fill="%s" stroke="%s" stroke-width="1.2"/>' % (x, body, INK))
    # A hymnal or a kneeler cushion left on the seat now and then.
    for _ in range(rng.randint(0, 2)):
        x = rng.uniform(22, w - 40)
        if rng.random() < 0.5:
            parts.append('<rect x="%.1f" y="16" width="14" height="10" rx="1" fill="%s" stroke="%s" stroke-width="0.8"/>'
                         % (x, rng.choice(VELVET), INK))
        else:
            parts.append('<rect x="%.1f" y="38" width="26" height="7" rx="3" fill="%s" stroke="%s" stroke-width="0.8"/>'
                         % (x, rng.choice(VELVET), INK))
    return _svg(w, h, "".join(parts))


def _book(x, y, w, h, cover, lines=True):
    """An open book seen from above: two pages either side of the spine."""
    out = ['<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="1.5" fill="%s" stroke="%s" stroke-width="0.9"/>'
           % (x - 1.5, y - 1.5, w + 3, h + 3, cover, INK),
           '<path d="M%.1f,%.1f q%.1f,-2 %.1f,0 v%.1f q-%.1f,-2 -%.1f,0 Z" fill="%s" stroke="%s" stroke-width="0.7"/>'
           % (x, y + 1, w / 4, w / 2, h - 1, w / 4, w / 2, PAGE, INK),
           '<path d="M%.1f,%.1f q%.1f,-2 %.1f,0 v%.1f q-%.1f,-2 -%.1f,0 Z" fill="%s" stroke="%s" stroke-width="0.7"/>'
           % (x + w / 2, y + 1, w / 4, w / 2, h - 1, w / 4, w / 2, PAGE, INK)]
    if lines:
        rows = []
        for k in range(3, int(h) - 2, 3):
            rows.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f"/>' % (x + 2, y + k, x + w / 2 - 2, y + k))
            rows.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f"/>' % (x + w / 2 + 2, y + k, x + w - 2, y + k))
        out.append('<g stroke="%s" stroke-width="0.5" opacity="0.5">%s</g>' % (INK_SOFT, "".join(rows)))
    return "".join(out)


def lectern(rng):
    w = h = 60
    body, light, dark = _wood(rng)
    eagle = rng.random() < 0.34
    parts = ['<circle cx="30" cy="34" r="16" fill="%s" stroke="%s" stroke-width="1.2"/>' % (dark, INK),
             '<circle cx="30" cy="34" r="9" fill="%s" stroke="%s" stroke-width="1"/>' % (body, INK)]
    if eagle:
        # A brass eagle with its wings spread to carry the book.
        parts.append('<path d="M4,22 Q30,8 56,22 L50,36 Q30,28 10,36 Z" fill="%s" stroke="%s" stroke-width="1.2"/>' % (BRASS, INK))
        parts.append('<circle cx="30" cy="16" r="4" fill="%s" stroke="%s" stroke-width="0.9"/>' % (GILT_LIGHT, INK))
    else:
        parts.append('<polygon points="6,14 54,14 50,40 10,40" fill="%s" stroke="%s" stroke-width="1.2"/>' % (body, INK))
        parts.append('<line x1="9" y1="39" x2="51" y2="39" stroke="%s" stroke-width="2" opacity="0.7"/>' % light)
    parts.append(_book(13, 17, 34, 20, rng.choice(VELVET)))
    # A ribbon marker hanging over the lower edge.
    parts.append('<path d="M30,36 l-1.5,9 l1.5,-2 l1.5,2 Z" fill="%s"/>' % rng.choice(VELVET))
    return _svg(w, h, "".join(parts))


def bathtub(rng):
    w, h = 118, 74
    copper = rng.random() < 0.4
    parts = []
    if copper:
        parts += ['<ellipse cx="59" cy="37" rx="57" ry="35" fill="%s" stroke="%s" stroke-width="1.4"/>' % (COPPER, INK),
                  '<ellipse cx="59" cy="37" rx="52" ry="30" stroke="%s" stroke-width="2" opacity="0.8"/>' % COPPER_LIGHT]
    else:
        body, light, dark = _wood(rng)
        cid = "t%d" % rng.randrange(100000)
        staves = "".join('<line x1="%.1f" y1="0" x2="%.1f" y2="74"/>' % (x, x) for x in range(8, 116, 9))
        parts += ['<clipPath id="%s"><ellipse cx="59" cy="37" rx="57" ry="35"/></clipPath>' % cid,
                  '<ellipse cx="59" cy="37" rx="57" ry="35" fill="%s"/>' % body,
                  '<g clip-path="url(#%s)" stroke="%s" stroke-width="0.9" opacity="0.6">%s</g>' % (cid, dark, staves),
                  '<ellipse cx="59" cy="37" rx="57" ry="35" stroke="%s" stroke-width="1.4"/>' % INK,
                  '<ellipse cx="59" cy="37" rx="55" ry="33" stroke="%s" stroke-width="1.8"/>' % IRON]
    parts += ['<ellipse cx="59" cy="38" rx="47" ry="26" fill="%s" stroke="%s" stroke-width="1.1"/>' % (BATH_WATER, INK),
              '<path d="M28,30 q10,-6 22,-2 M64,46 q12,4 22,-2" stroke="#e8f6f4" stroke-width="1.3" opacity="0.8"/>']
    # Steam, or a towel over the rim, or a stool beside it.
    extra = rng.random()
    if extra < 0.4:
        parts.append('<path d="M86,10 q-6,14 4,28 l10,-4 q-8,-12 -2,-26 Z" fill="%s" stroke="%s" stroke-width="0.9"/>'
                     % (rng.choice(("#efe6d2", "#d8c4a0")), INK))
    elif extra < 0.7:
        parts.append('<path d="M40,36 q4,-5 0,-10 M52,40 q4,-5 0,-10 M64,36 q4,-5 0,-10" stroke="#ffffff" stroke-width="1.4" opacity="0.55"/>')
    return _svg(w, h, "".join(parts))


def armour_stand(rng):
    w, h = 72, 72
    steel = STEEL_LIGHT
    parts = [
        # The cross-bar it hangs from, and the round base behind.
        '<circle cx="36" cy="36" r="30" fill="%s" stroke="%s" stroke-width="1.1" opacity="0.9"/>' % (WOOD_DARK, INK),
        '<rect x="6" y="31" width="60" height="6" rx="2" fill="%s" stroke="%s" stroke-width="1"/>' % (WOOD, INK),
        # Pauldrons either side of the breastplate.
        '<ellipse cx="18" cy="36" rx="12" ry="14" fill="%s" stroke="%s" stroke-width="1.2"/>' % (STEEL, INK),
        '<ellipse cx="54" cy="36" rx="12" ry="14" fill="%s" stroke="%s" stroke-width="1.2"/>' % (STEEL, INK),
        '<path d="M10,30 q8,-6 16,0 M46,30 q8,-6 16,0" stroke="%s" stroke-width="1" opacity="0.8"/>' % steel,
        '<rect x="22" y="24" width="28" height="30" rx="8" fill="%s" stroke="%s" stroke-width="1.2"/>' % (steel, INK),
        # The helm on top, its visor slit facing the front.
        '<circle cx="36" cy="34" r="11" fill="%s" stroke="%s" stroke-width="1.3"/>' % (STEEL, INK),
        '<path d="M28,40 L44,40" stroke="%s" stroke-width="2"/>' % SOOT,
        '<path d="M30,28 q6,-4 12,0" stroke="#ffffff" stroke-width="1.2" opacity="0.5"/>',
    ]
    if rng.random() < 0.6:
        # A plume, in a heraldic colour.
        parts.append('<path d="M36,23 q-6,-10 0,-20 q6,10 0,20 Z" fill="%s" stroke="%s" stroke-width="0.9"/>'
                     % (rng.choice(TINCTURE), INK))
    if rng.random() < 0.67:
        # A heater shield leant against the stand, metal on colour.
        sx = rng.choice((4, 46))
        field = rng.choice(TINCTURE[:4])
        parts.append('<path d="M%d,46 h22 v8 q0,10 -11,16 q-11,-6 -11,-16 Z" fill="%s" stroke="%s" stroke-width="1.1"/>'
                     % (sx, field, INK))
        if rng.random() < 0.5:
            parts.append('<path d="M%d,52 h22" stroke="%s" stroke-width="4"/>' % (sx, rng.choice(METAL)))
        else:
            parts.append('<path d="M%d,46 v24" stroke="%s" stroke-width="4"/>' % (sx + 11, rng.choice(METAL)))
        parts.append('<path d="M%d,46 h22 v8 q0,10 -11,16 q-11,-6 -11,-16 Z" stroke="%s" stroke-width="1.1"/>' % (sx, INK))
    return _svg(w, h, "".join(parts))


def font(rng):
    w = h = 84
    c = 42
    turn = math.pi / 8
    def octagon(r):
        return _pts([(c + math.cos(turn + k * math.pi / 4) * r, c + math.sin(turn + k * math.pi / 4) * r)
                     for k in range(8)])
    parts = [
        '<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.3"/>' % (octagon(40), STONE_DARK, INK),
        '<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.3"/>' % (octagon(30), STONE_LIGHT, INK),
        '<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.1"/>' % (octagon(23), BATH_WATER, INK),
        '<path d="M%d,%d q8,-5 16,0" stroke="#eef8f6" stroke-width="1.3" opacity="0.8"/>' % (c - 10, c - 5),
    ]
    # Carving on the rim: a cross or a ring of quatrefoils on alternate faces.
    for k in range(8):
        if k % 2:
            continue
        a = turn + (k + 0.5) * math.pi / 4
        x, y = c + math.cos(a) * 26.5, c + math.sin(a) * 26.5
        parts.append('<circle cx="%.1f" cy="%.1f" r="1.8" stroke="%s" stroke-width="0.7" opacity="0.7"/>' % (x, y, INK_SOFT))
    if rng.random() < 0.5:
        # A wooden cover, half drawn back.
        body, light, dark = _wood(rng)
        parts.append('<path d="M%d,%d A23,23 0 0 1 %d,%d Z" fill="%s" stroke="%s" stroke-width="1.1"/>'
                     % (c - 23, c, c + 23, c, body, INK))
        parts.append('<circle cx="%d" cy="%d" r="3" fill="%s" stroke="%s" stroke-width="0.8"/>' % (c, c - 10, BRASS, INK))
    return _svg(w, h, "".join(parts))


def writing_desk(rng):
    w, h = 112, 70
    body, light, dark = _wood(rng)
    parts = [
        '<rect x="2" y="8" width="108" height="58" rx="2" fill="%s" stroke="%s" stroke-width="1.3"/>' % (body, INK),
        _boards(2, 8, 108, 58, 3, True, dark, 0.45),
        # The sloped top, drawn darker along its raised back edge.
        '<rect x="2" y="2" width="108" height="10" rx="2" fill="%s" stroke="%s" stroke-width="1.2"/>' % (dark, INK),
        '<line x1="4" y1="13" x2="108" y2="13" stroke="%s" stroke-width="1.4" opacity="0.6"/>' % light,
    ]
    # A sheet of parchment, half written.
    px = rng.uniform(26, 44)
    parts.append('<rect x="%.1f" y="20" width="36" height="40" fill="%s" stroke="%s" stroke-width="0.8" transform="rotate(%.1f %.1f 40)"/>'
                 % (px, PAGE, INK, rng.uniform(-8, 8), px + 18))
    rows = "".join('<line x1="%.1f" y1="%d" x2="%.1f" y2="%d"/>' % (px + 4, y, px + 32 - rng.uniform(0, 8), y)
                   for y in range(26, 26 + 3 * rng.randint(4, 9), 3))
    parts.append('<g stroke="%s" stroke-width="0.6" opacity="0.6">%s</g>' % (INK_SOFT, rows))
    # Inkwell and quill, a candle, and books stacked at the far end.
    parts.append('<circle cx="16" cy="24" r="5" fill="%s" stroke="%s" stroke-width="0.9"/>' % (SOOT, INK))
    parts.append('<path d="M17,23 L34,8" stroke="%s" stroke-width="1.4"/>' % PAGE)
    parts.append('<path d="M24,17 q6,-8 10,-9 q-2,6 -8,11" fill="%s" stroke="%s" stroke-width="0.6"/>' % (PAGE, INK))
    parts.append('<circle cx="16" cy="52" r="5" fill="%s" stroke="%s" stroke-width="0.8"/>' % (BRASS, INK))
    parts.append('<circle cx="16" cy="52" r="2.2" fill="%s"/>' % FLAME)
    for k in range(rng.randint(1, 3)):
        parts.append('<rect x="%.1f" y="%.1f" width="24" height="16" rx="1" fill="%s" stroke="%s" stroke-width="0.9" transform="rotate(%.1f 94 40)"/>'
                     % (82 + k * 0.6, 32 - k * 4, rng.choice(VELVET + [WOOD_DARK]), INK, rng.uniform(-12, 12)))
    return _svg(w, h, "".join(parts))


def hearth(rng):
    w, h = 168, 84
    parts = [
        # The chimney breast against the wall, which runs along the top.
        '<rect x="0" y="0" width="168" height="40" fill="%s" stroke="%s" stroke-width="1.3"/>' % (STONE, INK),
        _hatch([(0, 0), (168, 0), (168, 40), (0, 40)], 3, math.pi / 4, INK_SOFT, 0.6, 0.3),
        # The hearthstone in front, and the firebox cut into the breast.
        '<rect x="14" y="34" width="140" height="48" rx="2" fill="%s" stroke="%s" stroke-width="1.2"/>' % (STONE_LIGHT, INK),
        '<path d="M30,40 L30,8 L138,8 L138,40" fill="#2b211b" stroke="%s" stroke-width="1.3"/>' % INK,
    ]
    for x in range(24, 150, 22):
        parts.append('<line x1="%d" y1="34" x2="%d" y2="82" stroke="%s" stroke-width="0.8" opacity="0.4"/>' % (x, x, INK_SOFT))
    # Logs across the dogs, and the fire on them.
    lit = rng.random() < 0.75
    for k in range(rng.randint(2, 4)):
        y = 20 + k * 5 + rng.uniform(-1, 1)
        x0, x1 = 50 + rng.uniform(-6, 6), 118 + rng.uniform(-6, 6)
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="6"/>' % (x0, y, x1, y + rng.uniform(-3, 3), WOOD_DARK))
    if lit:
        for _ in range(rng.randint(9, 14)):
            x, y = rng.uniform(52, 116), rng.uniform(16, 36)
            parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.9"/>'
                         % (x, y, rng.uniform(2.5, 5), rng.choice((EMBER, EMBER, FLAME, "#b2441f"))))
        for k in range(3):
            parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.7"/>'
                         % (72 + k * 12 + rng.uniform(-3, 3), 26 + rng.uniform(-3, 3), rng.uniform(2.5, 3.5), FLAME_HOT))
    for x in (46, 122):
        parts.append('<rect x="%d" y="14" width="4" height="26" rx="1" fill="%s" stroke="%s" stroke-width="0.6"/>' % (x - 2, IRON, INK))
        parts.append('<circle cx="%d" cy="40" r="3" fill="%s" stroke="%s" stroke-width="0.7"/>' % (x, BRASS, INK))
    return _svg(w, h, "".join(parts))


# ---------------------------------------------------------------- the garden
#
# A manor's garden at battle scale, seen from above like the furnishings:
# clipped box and yew, a sundial on its plinth, a bench, a raised bed of
# herbs, a rose arch, a bird bath, a gazebo and a cold frame. Added
# 2026-12-10 (art version 13), with the hedge and fence path kinds, which
# draw the garden's walls and borders.

BOX = ["#3f6a34", "#355c2e", "#4a7339"]
BOX_LIGHT = "#6f9a52"
ROSE = ["#b8333c", "#d86a86", "#e8d4c0", "#c8506a"]
LAVENDER = "#8a74b0"
GLASS = "#cfe3e6"
GLASS_LIGHT = "#f4fbfb"
SEEDLING = "#7fae52"


def _foliage(cx, cy, r, rng, greens, light, n=None):
    """A clipped mass of leaves: a dark body, then small clumps over it lit
    from the north-west, so it reads as a bush and not as a green disc."""
    out = ['<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="1.2"/>'
           % (cx, cy, r, greens[1], INK)]
    for _ in range(n or int(r * 1.6)):
        a = rng.uniform(0, math.pi * 2)
        d = rng.uniform(0, r * 0.75)
        x, y = cx + math.cos(a) * d, cy + math.sin(a) * d
        k = (cx - x + cy - y) / (2 * r)
        out.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.9"/>'
                   % (x, y, rng.uniform(r * 0.14, r * 0.26), light if k > 0.15 else rng.choice(greens)))
    return "".join(out)


def topiary(rng):
    w = h = 70
    greens = BOX
    shape = rng.choice(("ball", "square", "tiered"))
    parts = ['<ellipse cx="39" cy="40" rx="27" ry="26" fill="%s" opacity="0.28"/>' % SHADOW]
    if shape == "square":
        # A clipped block of box, its top lit and its sides in shadow.
        parts.append('<rect x="9" y="9" width="52" height="52" rx="5" fill="%s" stroke="%s" stroke-width="1.3"/>' % (greens[1], INK))
        parts.append('<rect x="14" y="14" width="40" height="40" rx="4" fill="%s"/>' % greens[0])
        for _ in range(26):
            x, y = rng.uniform(16, 52), rng.uniform(16, 52)
            parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.7"/>'
                         % (x, y, rng.uniform(2, 3.5), BOX_LIGHT if x + y < 60 else rng.choice(greens)))
    else:
        parts.append(_foliage(35, 35, 27, rng, greens, BOX_LIGHT))
        if shape == "tiered":
            # A yew cut into tiers: a smaller ball on top of the first.
            parts.append(_foliage(33, 33, 14, rng, greens, BOX_LIGHT, 14))
            parts.append('<circle cx="31" cy="31" r="4" fill="%s" stroke="%s" stroke-width="0.8"/>' % (BOX_LIGHT, INK))
    return _svg(w, h, "".join(parts))


def sundial(rng):
    w = h = 70
    square = rng.random() < 0.4
    parts = ['<circle cx="38" cy="38" r="28" fill="%s" opacity="0.25"/>' % SHADOW]
    if square:
        parts.append('<rect x="7" y="7" width="56" height="56" rx="3" fill="%s" stroke="%s" stroke-width="1.3"/>' % (STONE, INK))
    else:
        parts.append('<circle cx="35" cy="35" r="29" fill="%s" stroke="%s" stroke-width="1.3"/>' % (STONE, INK))
    parts.append('<circle cx="35" cy="35" r="22" fill="%s" stroke="%s" stroke-width="1.1"/>' % (STONE_LIGHT, INK))
    # The dial: a brass plate, hour lines fanned from the gnomon's foot
    # across the southern half, as a horizontal dial has them.
    parts.append('<circle cx="35" cy="35" r="17" fill="%s" stroke="%s" stroke-width="0.9"/>' % (BRASS, INK))
    ticks = []
    for k in range(13):
        a = math.pi * k / 12
        ticks.append('<line x1="35" y1="27" x2="%.1f" y2="%.1f"/>' % (35 + math.cos(a) * 15, 27 + math.sin(a) * 22))
    parts.append('<clipPath id="sd%d"><circle cx="35" cy="35" r="16"/></clipPath>' % rng.randrange(100000))
    cid = parts[-1].split('"')[1]
    parts.append('<g clip-path="url(#%s)" stroke="%s" stroke-width="0.6" opacity="0.7">%s</g>' % (cid, INK, "".join(ticks)))
    parts.append('<circle cx="35" cy="35" r="13" stroke="%s" stroke-width="0.5" opacity="0.5"/>' % INK)
    # The gnomon, standing north to south, and its shadow thrown east.
    parts.append('<path d="M33.5,27 L36.5,27 L35.6,48 L34.4,48 Z" fill="%s" stroke="%s" stroke-width="0.7"/>' % (GILT_LIGHT, INK))
    parts.append('<path d="M36,30 L%d,%d" stroke="%s" stroke-width="2" opacity="0.35"/>'
                 % (40 + rng.randint(0, 8), 44 + rng.randint(-4, 4), INK))
    return _svg(w, h, "".join(parts))


def garden_bench(rng):
    w, h = 150, 46
    stone = rng.random() < 0.45
    parts = ['<rect x="7" y="9" width="140" height="36" rx="3" fill="%s" opacity="0.25"/>' % SHADOW]
    if stone:
        # A stone slab on two carved ends.
        parts.append('<rect x="4" y="6" width="138" height="30" rx="3" fill="%s" stroke="%s" stroke-width="1.3"/>' % (STONE_LIGHT, INK))
        parts.append(_hatch([(4, 28), (142, 28), (142, 36), (4, 36)], 2.4, math.pi / 4, INK_SOFT, 0.6, 0.35))
        for x in (0, 130):
            parts.append('<path d="M%d,2 h16 v38 h-16 Z" fill="%s" stroke="%s" stroke-width="1.2"/>' % (x, STONE, INK))
            parts.append('<circle cx="%d" cy="21" r="4" fill="%s" stroke="%s" stroke-width="0.8"/>' % (x + 8, STONE_DARK, INK))
    else:
        body, light, dark = _wood(rng)
        # A slatted seat with a back along the top edge and arms at each end.
        parts.append('<rect x="6" y="2" width="134" height="8" rx="2" fill="%s" stroke="%s" stroke-width="1.2"/>' % (dark, INK))
        parts.append('<rect x="6" y="12" width="134" height="26" fill="%s" stroke="%s" stroke-width="1.2"/>' % (body, INK))
        parts.append(_boards(6, 12, 134, 26, 4, True, dark, 0.7))
        parts.append('<line x1="7" y1="13.5" x2="139" y2="13.5" stroke="%s" stroke-width="1.2" opacity="0.7"/>' % light)
        for x in (2, 136):
            parts.append('<rect x="%d" y="4" width="8" height="36" rx="2" fill="%s" stroke="%s" stroke-width="1.1"/>' % (x, dark, INK))
    if rng.random() < 0.4:
        # Something left on it: a basket of cuttings, or a book.
        x = rng.uniform(30, 100)
        if rng.random() < 0.5:
            parts.append('<ellipse cx="%.1f" cy="24" rx="11" ry="8" fill="%s" stroke="%s" stroke-width="0.9"/>' % (x, WICKER, INK))
            parts.append(_foliage(x, 24, 6, rng, BOX, BOX_LIGHT, 6))
        else:
            parts.append(_book(x - 8, 17, 16, 12, rng.choice(VELVET)))
    return _svg(w, h, "".join(parts))


def herb_bed(rng):
    w, h = 140, 70
    body, light, dark = _wood(rng)
    brick = rng.random() < 0.35
    rim = KILN_BRICK if brick else body
    parts = [
        '<rect x="3" y="3" width="137" height="67" rx="2" fill="%s" opacity="0.25"/>' % SHADOW,
        '<rect x="0" y="0" width="136" height="64" rx="2" fill="%s" stroke="%s" stroke-width="1.3"/>' % (rim, INK),
        '<rect x="6" y="6" width="124" height="52" fill="%s" stroke="%s" stroke-width="0.9"/>' % (SOIL, INK),
    ]
    if not brick:
        parts.append('<line x1="1" y1="1.6" x2="135" y2="1.6" stroke="%s" stroke-width="1.2" opacity="0.7"/>' % light)
    else:
        bricks = []
        for x in range(10, 136, 12):
            bricks.append('<line x1="%d" y1="0" x2="%d" y2="6"/><line x1="%d" y1="58" x2="%d" y2="64"/>' % (x, x, x, x))
        parts.append('<g stroke="%s" stroke-width="0.7" opacity="0.6">%s</g>' % (INK, "".join(bricks)))
    # Rows of herbs across the bed, each its own plant: sage, thyme,
    # lavender, chives. Lavender is what makes it read as herbs and not cabbages.
    kinds = [("#6f8a68", "#9cb08e"), ("#4d6b3f", "#6d8a4e"), (LAVENDER, "#b6a6d4"), ("#5f8a3a", "#8fb85a")]
    rng.shuffle(kinds)
    for row in range(3):
        dark_c, lit = kinds[row]
        y = 16 + row * 16
        for k in range(7):
            x = 16 + k * 17 + rng.uniform(-2, 2)
            r = rng.uniform(5, 7)
            parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.6"/>' % (x, y, r, dark_c, INK_SOFT))
            parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.8"/>' % (x - r * 0.3, y - r * 0.3, r * 0.45, lit))
    return _svg(w, h, "".join(parts))


def rose_arch(rng):
    w, h = 92, 44
    body, light, dark = _wood(rng)
    iron = rng.random() < 0.4
    frame = IRON if iron else dark
    parts = ['<rect x="6" y="8" width="84" height="34" fill="%s" opacity="0.2"/>' % SHADOW]
    # Two pairs of uprights and the hoops between them, seen from above as
    # bars across the path; the climber covers most of it.
    for x in (6, 78):
        for y in (6, 32):
            parts.append('<rect x="%d" y="%d" width="7" height="7" fill="%s" stroke="%s" stroke-width="0.9"/>' % (x, y, frame, INK))
    for y in (9, 35):
        parts.append('<line x1="9" y1="%d" x2="82" y2="%d" stroke="%s" stroke-width="2.6"/>' % (y, y, frame))
    for x in range(16, 80, 10):
        parts.append('<line x1="%d" y1="9" x2="%d" y2="36" stroke="%s" stroke-width="1.8" opacity="0.9"/>' % (x, x, frame))
    rose = rng.choice(ROSE)
    for _ in range(rng.randint(22, 30)):
        x = rng.choice((rng.uniform(2, 22), rng.uniform(68, 88), rng.uniform(2, 88)))
        y = rng.uniform(4, 40)
        r = rng.uniform(3, 5.5)
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.5" opacity="0.95"/>'
                     % (x, y, r, rng.choice(BOX), INK_SOFT))
        if rng.random() < 0.45:
            parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.4"/>'
                         % (x + rng.uniform(-2, 2), y + rng.uniform(-2, 2), rng.uniform(1.4, 2.2), rose, INK))
    return _svg(w, h, "".join(parts))


def bird_bath(rng):
    w = h = 50
    parts = [
        '<circle cx="27" cy="27" r="21" fill="%s" opacity="0.25"/>' % SHADOW,
        '<circle cx="25" cy="25" r="21" fill="%s" stroke="%s" stroke-width="1.3"/>' % (STONE, INK),
        '<circle cx="25" cy="25" r="16" fill="%s" stroke="%s" stroke-width="1"/>' % (rng.choice((BATH_WATER, "#9cbcb6")), INK),
        '<path d="M15,20 q6,-6 14,-5" stroke="%s" stroke-width="1.4" opacity="0.7"/>' % GLASS_LIGHT,
        '<path d="M6,21 a19,19 0 0 1 12,-14" stroke="%s" stroke-width="1.6" opacity="0.6"/>' % STONE_LIGHT,
    ]
    if rng.random() < 0.6:
        # A small bird on the rim, drinking: body, head, a beak and a tail.
        a = rng.uniform(0, math.pi * 2)
        x, y = 25 + math.cos(a) * 18, 25 + math.sin(a) * 18
        c = rng.choice(("#7a5a3c", "#5a6a7a", "#9a5a3a"))
        parts.append('<ellipse cx="%.1f" cy="%.1f" rx="4.2" ry="2.8" transform="rotate(%.0f %.1f %.1f)" fill="%s" stroke="%s" stroke-width="0.6"/>'
                     % (x, y, math.degrees(a) + 90, x, y, c, INK))
        hx, hy = x - math.cos(a) * 3.2, y - math.sin(a) * 3.2
        parts.append('<circle cx="%.1f" cy="%.1f" r="2" fill="%s" stroke="%s" stroke-width="0.5"/>' % (hx, hy, c, INK))
        parts.append('<circle cx="%.1f" cy="%.1f" r="0.7" fill="%s"/>' % (hx - math.cos(a) * 2.2, hy - math.sin(a) * 2.2, GILT))
    return _svg(w, h, "".join(parts))


def gazebo(rng):
    w = h = 210
    c, r = 105, 98
    sides = rng.choice((6, 8))
    roof = rng.choice((ROOF, "#5f6a72", "#7a5a3c"))
    turn = math.pi / sides
    corners = [(c + math.cos(turn + 2 * math.pi * k / sides) * r, c + math.sin(turn + 2 * math.pi * k / sides) * r)
               for k in range(sides)]
    parts = ['<polygon points="%s" fill="%s" opacity="0.25" transform="translate(6 7)"/>' % (_pts(corners), SHADOW)]
    # Each face of the roof a triangle to the finial, lit or shaded by which
    # way it faces, with courses of shingles across it.
    for k in range(sides):
        a, b = corners[k], corners[(k + 1) % sides]
        mid = ((a[0] + b[0]) / 2 - c, (a[1] + b[1]) / 2 - c)
        lit = (-mid[0] - mid[1]) / (r * 1.4)
        fill = _shade_hex(roof, 0.25 * lit)
        tri = [a, b, (c, c)]
        parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.2"/>' % (_pts(tri), fill, INK))
        rows = []
        for t in (0.2, 0.36, 0.52, 0.68, 0.84):
            p0 = (c + (a[0] - c) * t, c + (a[1] - c) * t)
            p1 = (c + (b[0] - c) * t, c + (b[1] - c) * t)
            rows.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f"/>' % (p0 + p1))
        parts.append('<g stroke="%s" stroke-width="0.7" opacity="0.45">%s</g>' % (INK, "".join(rows)))
    parts.append('<polygon points="%s" stroke="%s" stroke-width="1.6"/>' % (_pts(corners), INK))
    parts.append('<circle cx="%d" cy="%d" r="7" fill="%s" stroke="%s" stroke-width="1"/>' % (c, c, GILT if rng.random() < 0.5 else STONE_DARK, INK))
    parts.append('<circle cx="%d" cy="%d" r="2.5" fill="%s"/>' % (c - 2, c - 2, GILT_LIGHT))
    return _svg(w, h, "".join(parts))


def cold_frame(rng):
    w, h = 140, 70
    body, light, dark = _wood(rng)
    lights = rng.choice((2, 3))
    open_one = rng.randrange(lights) if rng.random() < 0.5 else None
    parts = [
        '<rect x="4" y="4" width="138" height="68" fill="%s" opacity="0.25"/>' % SHADOW,
        '<rect x="0" y="0" width="136" height="66" rx="2" fill="%s" stroke="%s" stroke-width="1.3"/>' % (body, INK),
        '<rect x="5" y="5" width="126" height="56" fill="%s"/>' % SOIL,
    ]
    # Seedlings in rows under the glass.
    for row in range(3):
        for k in range(10):
            x, y = 12 + k * 12.4 + rng.uniform(-1, 1), 16 + row * 17 + rng.uniform(-1, 1)
            parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s"/>' % (x, y, rng.uniform(2, 3.4), SEEDLING))
    span = 126 / lights
    for k in range(lights):
        x = 5 + k * span
        if k == open_one:
            # One light propped open: the frame shows, the glass does not.
            parts.append('<rect x="%.1f" y="5" width="%.1f" height="56" fill="none" stroke="%s" stroke-width="2.4"/>' % (x + 1, span - 2, dark))
            continue
        parts.append('<rect x="%.1f" y="5" width="%.1f" height="56" fill="%s" opacity="0.55" stroke="%s" stroke-width="2.4"/>'
                     % (x + 1, span - 2, GLASS, dark))
        for y in (24, 42):
            parts.append('<line x1="%.1f" y1="%d" x2="%.1f" y2="%d" stroke="%s" stroke-width="1"/>' % (x + 1, y, x + span - 1, y, dark))
        parts.append('<path d="M%.1f,10 l%.1f,%.1f" stroke="%s" stroke-width="2.2" opacity="0.8"/>'
                     % (x + 6, span * 0.45, span * 0.45, GLASS_LIGHT))
    parts.append('<line x1="1" y1="1.6" x2="135" y2="1.6" stroke="%s" stroke-width="1.2" opacity="0.7"/>' % light)
    return _svg(w, h, "".join(parts))


# --------------------------------------------------------------- the harbour
#
# The working side of a quay at battle scale, seen from above like the
# furnishings: cargo stacked to be shipped, the crane that lifts it, the
# bollards and capstan a ship is made fast and warped in by, lobster pots and
# nets drying, a fishmonger's slab and a coil of hawser. Added 2026-12-11 (art
# version 14), with the wharf boards and fan setts it stands on.

HEMP = "#c2a46a"
HEMP_DARK = "#8e7444"
TAR = "#2f2925"
FISH = ["#9fb0b8", "#b8c4c8", "#c9a07a", "#8a9aa4", "#d6b48a"]
ICE = "#e6f0f2"
NET = "#5f6e5a"


def _rope_ring(cx, cy, r, rng, turns=4, width=2.6):
    """A coil seen from above: rings inside rings, each lit on its
    north-west shoulder, the free end trailing off the outside."""
    out = []
    for k in range(turns):
        rr = r - k * width * 1.05
        if rr <= width:
            break
        out.append('<circle cx="%.1f" cy="%.1f" r="%.1f" stroke="%s" stroke-width="%.1f"/>'
                   % (cx, cy, rr, HEMP_DARK, width + 0.8))
        out.append('<circle cx="%.1f" cy="%.1f" r="%.1f" stroke="%s" stroke-width="%.1f"/>'
                   % (cx, cy, rr, HEMP, width))
        out.append('<path d="M%.1f,%.1f A%.1f,%.1f 0 0 1 %.1f,%.1f" stroke="#e0c890" stroke-width="%.1f" opacity="0.7"/>'
                   % (cx - rr, cy, rr, rr, cx, cy - rr, width * 0.35))
    # The lay of the rope: short diagonal ticks all the way round the outside.
    for k in range(int(r * 1.4)):
        a = k / int(r * 1.4) * 2 * math.pi
        x, y = cx + math.cos(a) * r, cy + math.sin(a) * r
        out.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.6" opacity="0.6"/>'
                   % (x - 1, y - 1, x + 1, y + 1, INK_SOFT))
    return "".join(out)


def crate_stack(rng):
    w, h = 112, 100
    # Three or four crates, the top ones smaller and offset, each with a
    # lid of boards, a frame and a stencilled mark.
    boxes = [(0, 40, 56, 56), (54, 44, 54, 52), (6, 2, 50, 48)]
    if rng.random() < 0.6:
        boxes.append((56, 0, 48, 46))
    # A shadow under each crate rather than one under the lot, so a stack of
    # three does not cast the fourth's.
    parts = ['<rect x="%d" y="%d" width="%d" height="%d" rx="3" fill="%s" opacity="0.25"/>'
             % (x + 5, y + 5, bw, bh, SHADOW) for x, y, bw, bh in boxes[:2]]
    for k, (x, y, bw, bh) in enumerate(boxes):
        body, light, dark = _wood(rng)
        parts.append('<rect x="%d" y="%d" width="%d" height="%d" fill="%s" stroke="%s" stroke-width="1.3"/>'
                     % (x, y, bw, bh, body, INK))
        parts.append(_boards(x + 4, y + 4, bw - 8, bh - 8, rng.choice((3, 4)), rng.random() < 0.5, dark))
        parts.append('<rect x="%.1f" y="%.1f" width="%d" height="%d" stroke="%s" stroke-width="4" opacity="0.9"/>'
                     % (x + 2, y + 2, bw - 4, bh - 4, light))
        if k >= 2:
            # A crate stacked on top throws a shadow on the one below it.
            parts.append('<path d="M%d,%d h%d v%d" stroke="%s" stroke-width="3" opacity="0.3"/>'
                         % (x + 3, y + bh + 1.5, bw - 1, -(bh - 4), SHADOW))
        mark = rng.choice(("cross", "ring", "bar", None))
        mx, my = x + bw / 2, y + bh / 2
        if mark == "cross":
            parts.append('<path d="M%.1f,%.1f l10,10 m0,-10 l-10,10" stroke="%s" stroke-width="2" opacity="0.55"/>'
                         % (mx - 5, my - 5, TAR))
        elif mark == "ring":
            parts.append('<circle cx="%.1f" cy="%.1f" r="6" stroke="%s" stroke-width="2" opacity="0.55"/>' % (mx, my, TAR))
        elif mark == "bar":
            parts.append('<path d="M%.1f,%.1f h14" stroke="%s" stroke-width="3" opacity="0.5"/>' % (mx - 7, my, TAR))
    return _svg(w, h, "".join(parts))


def harbour_crane(rng):
    w, h = 170, 120
    body, light, dark = _wood(rng)
    jib = rng.uniform(-0.5, 0.5)
    parts = ['<circle cx="44" cy="64" r="40" fill="%s" opacity="0.22"/>' % SHADOW]
    # The treadwheel house: a round wheel housing on a square timber base,
    # the jib swinging out over the water from its post.
    parts.append('<rect x="6" y="26" width="72" height="72" rx="2" fill="%s" stroke="%s" stroke-width="1.3"/>' % (dark, INK))
    parts.append(_boards(6, 26, 72, 72, 6, rng.random() < 0.5, INK_SOFT))
    parts.append('<circle cx="42" cy="62" r="30" fill="%s" stroke="%s" stroke-width="1.4"/>' % (ROOF, INK))
    for k in range(12):
        a = k * math.pi / 6
        parts.append('<line x1="42" y1="62" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.8" opacity="0.5"/>'
                     % (42 + math.cos(a) * 30, 62 + math.sin(a) * 30, INK))
    parts.append('<circle cx="42" cy="62" r="8" fill="%s" stroke="%s" stroke-width="1.1"/>' % (light, INK))
    # The jib: two beams braced, ending in a pulley and a hook on its rope.
    ex, ey = 42 + math.cos(jib) * 118, 62 + math.sin(jib) * 118
    nx, ny = -math.sin(jib), math.cos(jib)
    for s in (-4, 4):
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="5.5"/>'
                     % (42 + nx * s, 62 + ny * s, ex + nx * s * 0.4, ey + ny * s * 0.4, INK))
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="3.6"/>'
                     % (42 + nx * s, 62 + ny * s, ex + nx * s * 0.4, ey + ny * s * 0.4, light))
    for k in range(1, 6):
        t = k / 6
        ax, ay = 42 + (ex - 42) * t, 62 + (ey - 62) * t
        sa = 4 - 2.4 * t
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.2"/>'
                     % (ax + nx * sa, ay + ny * sa, ax - nx * sa + (ex - 42) / 12, ay - ny * sa + (ey - 62) / 12, INK_SOFT))
    parts.append('<circle cx="%.1f" cy="%.1f" r="5" fill="%s" stroke="%s" stroke-width="1"/>' % (ex, ey, IRON, INK))
    parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.2"/>'
                 % (ex, ey, ex + 2, ey + 12, HEMP_DARK))
    parts.append('<path d="M%.1f,%.1f q-3,4 0,6 q4,1 4,-3" stroke="%s" stroke-width="1.6"/>' % (ex + 2, ey + 12, IRON))
    return _svg(w, h, "".join(parts))


def lobster_pots(rng):
    w, h = 104, 84
    parts = ['<ellipse cx="56" cy="46" rx="48" ry="36" fill="%s" opacity="0.2"/>' % SHADOW]
    spots = [(26, 26), (66, 22), (44, 58), (82, 56), (16, 62)]
    rng.shuffle(spots)
    for x, y in spots[:rng.randint(3, 5)]:
        # A creel from above: a wicker or slatted dome, its hoops showing as
        # rings, the netted eye in the middle where the lobster goes in.
        r = rng.uniform(14, 17)
        cid = "lp%d" % rng.randrange(100000)
        frame = rng.choice((WICKER, WOOD, WICKER_DARK))
        parts.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="5" fill="%s" stroke="%s" stroke-width="1.2"/>'
                     % (x - r, y - r * 0.8, r * 2, r * 1.6, frame, INK))
        parts.append('<clipPath id="%s"><rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="5"/></clipPath>'
                     % (cid, x - r, y - r * 0.8, r * 2, r * 1.6))
        mesh = []
        for k in range(-6, 7):
            mesh.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f"/>' % (x + k * 4 - 20, y - 20, x + k * 4 + 20, y + 20))
            mesh.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f"/>' % (x + k * 4 + 20, y - 20, x + k * 4 - 20, y + 20))
        parts.append('<g clip-path="url(#%s)" stroke="%s" stroke-width="0.6" opacity="0.6">%s</g>' % (cid, NET, "".join(mesh)))
        for k in (-0.55, 0, 0.55):
            parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.2"/>'
                         % (x + r * k, y - r * 0.8, x + r * k, y + r * 0.8, _shade_hex(frame, -0.25)))
        parts.append('<ellipse cx="%.1f" cy="%.1f" rx="4" ry="3" fill="%s" stroke="%s" stroke-width="0.8"/>' % (x, y, TAR, INK))
        if rng.random() < 0.6:
            # A cork float on its line.
            parts.append('<path d="M%.1f,%.1f q6,-3 10,2" stroke="%s" stroke-width="0.9"/>' % (x + r, y, ROPE))
            parts.append('<circle cx="%.1f" cy="%.1f" r="3" fill="%s" stroke="%s" stroke-width="0.7"/>' % (x + r + 10, y + 2, CORK, INK))
    return _svg(w, h, "".join(parts))


def bollard(rng):
    w = h = 44
    iron = rng.random() < 0.6
    parts = ['<circle cx="25" cy="25" r="18" fill="%s" opacity="0.3"/>' % SHADOW]
    if iron:
        # A cast-iron bollard: a cap wider than the post, black and polished
        # by the ropes on its north-west shoulder.
        parts.append('<circle cx="22" cy="22" r="17" fill="%s" stroke="%s" stroke-width="1.3"/>' % (TAR, INK))
        parts.append('<circle cx="22" cy="22" r="12" fill="#3e3733" stroke="%s" stroke-width="0.8"/>' % INK)
        parts.append('<path d="M10,18 A13,13 0 0 1 18,9" stroke="#8a827a" stroke-width="2.5" opacity="0.8"/>')
    else:
        # A timber post, its end grain and the iron band round it.
        body, light, dark = _wood(rng)
        parts.append('<circle cx="22" cy="22" r="16" fill="%s" stroke="%s" stroke-width="1.3"/>' % (dark, INK))
        parts.append('<circle cx="22" cy="22" r="13" fill="%s"/>' % body)
        for r in (4, 7.5, 10.5):
            parts.append('<circle cx="22.5" cy="21.5" r="%.1f" stroke="%s" stroke-width="0.6" opacity="0.6"/>' % (r, dark))
        parts.append('<path d="M22,22 l%.1f,%.1f" stroke="%s" stroke-width="0.8" opacity="0.7"/>'
                     % (rng.uniform(-10, 10), rng.uniform(-10, 10), INK))
    if rng.random() < 0.55:
        # A mooring line made fast round it, running off the edge.
        a = rng.uniform(0, 2 * math.pi)
        parts.append('<circle cx="22" cy="22" r="17.5" stroke="%s" stroke-width="2.6"/>' % HEMP)
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.6"/>'
                     % (22 + math.cos(a) * 17, 22 + math.sin(a) * 17, 22 + math.cos(a) * 24, 22 + math.sin(a) * 24, HEMP))
    return _svg(w, h, "".join(parts))


def capstan(rng):
    w = h = 96
    body, light, dark = _wood(rng)
    bars = rng.choice((4, 6))
    turn = rng.uniform(0, math.pi / bars)
    parts = ['<circle cx="51" cy="51" r="42" fill="%s" opacity="0.18"/>' % SHADOW]
    # The bars the crew walk round, pushed through the head.
    for k in range(bars):
        a = turn + k * 2 * math.pi / bars
        x, y = 48 + math.cos(a) * 46, 48 + math.sin(a) * 46
        parts.append('<line x1="48" y1="48" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="7"/>' % (x, y, INK))
        parts.append('<line x1="48" y1="48" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="5"/>' % (x, y, light))
    # The drum and the head, with the iron pawls round its foot.
    parts.append('<circle cx="48" cy="48" r="22" fill="%s" stroke="%s" stroke-width="1.4"/>' % (body, INK))
    for k in range(10):
        a = k * math.pi / 5
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.9" opacity="0.6"/>'
                     % (48 + math.cos(a) * 14, 48 + math.sin(a) * 14, 48 + math.cos(a) * 22, 48 + math.sin(a) * 22, dark))
    parts.append('<circle cx="48" cy="48" r="14" fill="%s" stroke="%s" stroke-width="1.1"/>' % (light, INK))
    parts.append('<circle cx="48" cy="48" r="5" fill="%s" stroke="%s" stroke-width="0.8"/>' % (IRON, INK))
    for k in range(4):
        a = k * math.pi / 2 + 0.4
        parts.append('<rect x="%.1f" y="%.1f" width="5" height="3" fill="%s" stroke="%s" stroke-width="0.6" transform="rotate(%.1f %.1f %.1f)"/>'
                     % (48 + math.cos(a) * 25 - 2.5, 48 + math.sin(a) * 25 - 1.5, IRON, INK, math.degrees(a), 48 + math.cos(a) * 25, 48 + math.sin(a) * 25))
    return _svg(w, h, "".join(parts))


def net_rack(rng):
    w, h = 150, 64
    body, light, dark = _wood(rng)
    parts = ['<rect x="6" y="12" width="146" height="52" fill="%s" opacity="0.2"/>' % SHADOW]
    # Poles at either end and a rail between them, with the net hung over the
    # rail to dry: a sag of mesh, floats along its head, weights along its foot.
    sag = rng.uniform(6, 14)
    parts.append('<path d="M8,10 Q75,%.1f 142,10 L142,56 Q75,%.1f 8,56 Z" fill="%s" opacity="0.35"/>'
                 % (10 + sag, 56 + sag * 0.4, NET))
    cid = "nr%d" % rng.randrange(100000)
    parts.append('<clipPath id="%s"><path d="M8,10 Q75,%.1f 142,10 L142,56 Q75,%.1f 8,56 Z"/></clipPath>'
                 % (cid, 10 + sag, 56 + sag * 0.4))
    mesh = []
    for k in range(-12, 40):
        mesh.append('<line x1="%d" y1="0" x2="%d" y2="70"/>' % (k * 5, k * 5 + 40))
        mesh.append('<line x1="%d" y1="0" x2="%d" y2="70"/>' % (k * 5 + 40, k * 5))
    parts.append('<g clip-path="url(#%s)" stroke="%s" stroke-width="0.6" opacity="0.8">%s</g>' % (cid, NET, "".join(mesh)))
    parts.append('<line x1="4" y1="10" x2="146" y2="10" stroke="%s" stroke-width="5"/>' % INK)
    parts.append('<line x1="4" y1="10" x2="146" y2="10" stroke="%s" stroke-width="3.2"/>' % light)
    for x in (4, 146):
        parts.append('<circle cx="%d" cy="10" r="5.5" fill="%s" stroke="%s" stroke-width="1.1"/>' % (x, dark, INK))
    for k in range(1, 9):
        x = 8 + k * 134 / 9
        y = 10 + sag * (1 - ((x - 75) / 67) ** 2) * 0.5 + 6
        parts.append('<ellipse cx="%.1f" cy="%.1f" rx="3.6" ry="2.4" fill="%s" stroke="%s" stroke-width="0.6"/>' % (x, y, CORK, INK))
        parts.append('<circle cx="%.1f" cy="%.1f" r="1.6" fill="%s"/>' % (x + rng.uniform(-3, 3), 56 + sag * 0.4 * (1 - ((x - 75) / 67) ** 2), IRON))
    return _svg(w, h, "".join(parts))


def fish_stall(rng):
    w, h = 140, 78
    body, light, dark = _wood(rng)
    parts = ['<rect x="7" y="9" width="135" height="70" rx="3" fill="%s" opacity="0.22"/>' % SHADOW]
    # A fishmonger's slab: a trestle board heaped with ice, the catch laid on
    # it head to tail, and a pair of baskets at the end for what is left.
    parts.append('<rect x="0" y="4" width="104" height="66" rx="2" fill="%s" stroke="%s" stroke-width="1.3"/>' % (body, INK))
    parts.append('<rect x="5" y="9" width="94" height="56" rx="3" fill="%s" stroke="%s" stroke-width="0.8"/>' % (ICE, INK_SOFT))
    for _ in range(18):
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#ffffff" opacity="0.6"/>'
                     % (rng.uniform(8, 96), rng.uniform(12, 62), rng.uniform(1.5, 3)))
    rows = 3
    for r in range(rows):
        y = 18 + r * 17
        x = 10 + rng.uniform(0, 4)
        flip = r % 2
        while x < 88:
            ln = rng.uniform(16, 24)
            c = rng.choice(FISH)
            d = 1 if not flip else -1
            hx, tx = (x, x + ln) if d > 0 else (x + ln, x)
            # Body, tail and an eye: enough to read as a fish at a glance.
            parts.append('<path d="M%.1f,%.1f Q%.1f,%.1f %.1f,%.1f Q%.1f,%.1f %.1f,%.1f Z" fill="%s" stroke="%s" stroke-width="0.7"/>'
                         % (hx, y, (hx + tx) / 2, y - 5, tx, y, (hx + tx) / 2, y + 5, hx, y, c, INK))
            parts.append('<path d="M%.1f,%.1f l%.1f,-4 l0,8 Z" fill="%s" stroke="%s" stroke-width="0.6"/>'
                         % (tx, y, 5 * (1 if d > 0 else -1), _shade_hex(c, -0.2), INK))
            parts.append('<circle cx="%.1f" cy="%.1f" r="0.9" fill="%s"/>' % (hx + 3 * d, y - 1, INK))
            x += ln + 6
    for y in (14, 44):
        parts.append('<circle cx="122" cy="%d" r="13" fill="%s" stroke="%s" stroke-width="1.2"/>' % (y + 6, WICKER, INK))
        parts.append('<circle cx="122" cy="%d" r="9" fill="%s"/>' % (y + 6, WICKER_DARK))
        for k in range(3):
            parts.append('<ellipse cx="%.1f" cy="%.1f" rx="5" ry="2.4" fill="%s" opacity="0.9" transform="rotate(%d %.1f %.1f)"/>'
                         % (122 + rng.uniform(-3, 3), y + 6 + rng.uniform(-3, 3), rng.choice(FISH), rng.randint(0, 180), 122, y + 6))
    return _svg(w, h, "".join(parts))


def rope_coil(rng):
    w = h = 60
    parts = ['<circle cx="32" cy="32" r="26" fill="%s" opacity="0.25"/>' % SHADOW]
    parts.append(_rope_ring(29, 29, rng.uniform(22, 25), rng, turns=rng.randint(4, 6), width=rng.uniform(2.6, 3.4)))
    # The free end, led away across the boards.
    a = rng.uniform(0, 2 * math.pi)
    parts.append('<path d="M%.1f,%.1f q%.1f,%.1f %.1f,%.1f" stroke="%s" stroke-width="3.4"/>'
                 % (29 + math.cos(a) * 23, 29 + math.sin(a) * 23, math.cos(a + 1) * 8, math.sin(a + 1) * 8,
                    math.cos(a) * 9, math.sin(a) * 9, HEMP))
    return _svg(w, h, "".join(parts))


# ------------------------------------------------------------------ the siege
#
# What an army brings to a city wall, at battle scale and seen from above
# like the furnishings: the engines that throw and shoot, the ram under its
# roof, the tower that is wheeled up to the parapet, the wheeled shields the
# archers shelter behind, wicker gabions of earth, a spiked barrier to stop a
# charge, and a pile of shot for the trebuchet. Added 2026-12-12 (art version
# 15), with the city wall path kind and the churned mud it stands on.

SIEGE_HIDE = "#a08060"
SIEGE_HIDE_DARK = "#74583e"
SHOT = "#9c968a"
EARTH = "#6e5a40"


def _beam(x0, y0, x1, y1, width, colour, ink=INK):
    """A squared timber from above: an inked edge, the face, a lit arris."""
    return ('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%.1f" stroke-linecap="butt"/>'
            '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%.1f" stroke-linecap="butt"/>'
            % (x0, y0, x1, y1, ink, width + 2, x0, y0, x1, y1, colour, width))


def _wheel(cx, cy, length, width, colour):
    """A cartwheel seen from above: a narrow rim on edge, its hub sticking out."""
    return ('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="2" fill="%s" stroke="%s" stroke-width="1.1"/>'
            '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" opacity="0.5"/>'
            % (cx - length / 2, cy - width / 2, length, width, colour, INK,
               cx - length / 2 + 2, cy - width / 2 + 1, length - 4, width * 0.35, _shade_hex(colour, 0.25)))


def trebuchet(rng):
    w, h = 150, 210
    body, light, dark = _wood(rng)
    swing = rng.uniform(-0.35, 0.35)
    parts = ['<rect x="22" y="44" width="112" height="132" fill="%s" opacity="0.22"/>' % SHADOW]
    # The base: two long sills and the cross-pieces that tie them, the
    # A-frames standing up from the middle of each sill to the axle.
    for x in (28, 122):
        parts.append(_beam(x, 40, x, 172, 9, dark))
    for y in (46, 106, 166):
        parts.append(_beam(24, y, 126, y, 7, body))
    for x in (28, 122):
        parts.append(_beam(x, 70, x, 142, 6, light))
    parts.append(_beam(20, 106, 130, 106, 6, dark))
    # The arm, pivoted on the axle: the short end carries the counterweight
    # box, the long end the sling and its stone.
    cx, cy = 75, 106
    ax, ay = math.sin(swing), -math.cos(swing)
    long_x, long_y = cx + ax * 96, cy + ay * 96
    short_x, short_y = cx - ax * 34, cy - ay * 34
    parts.append(_beam(short_x, short_y, long_x, long_y, 7, light))
    parts.append('<g transform="rotate(%.1f %.1f %.1f)">' % (math.degrees(swing), short_x, short_y))
    parts.append('<rect x="%.1f" y="%.1f" width="40" height="30" fill="%s" stroke="%s" stroke-width="1.3"/>'
                 % (short_x - 20, short_y - 6, dark, INK))
    parts.append(_boards(short_x - 20, short_y - 6, 40, 30, 4, False, INK_SOFT))
    for k in range(6):
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.6"/>'
                     % (short_x - 14 + (k % 3) * 14 + rng.uniform(-2, 2), short_y + 2 + (k // 3) * 11,
                        rng.uniform(3.5, 5), SHOT, INK))
    parts.append('</g>')
    parts.append('<circle cx="%.1f" cy="%.1f" r="4" fill="%s" stroke="%s" stroke-width="0.8"/>' % (cx, cy, IRON, INK))
    # The sling hangs back from the tip along the trough, a stone in its pouch.
    sx, sy = long_x + rng.uniform(-6, 6), long_y + 18
    parts.append('<path d="M%.1f,%.1f Q%.1f,%.1f %.1f,%.1f" stroke="%s" stroke-width="1.3"/>'
                 % (long_x, long_y, long_x - 8, (long_y + sy) / 2, sx, sy, ROPE))
    parts.append('<circle cx="%.1f" cy="%.1f" r="6" fill="%s" stroke="%s" stroke-width="1"/>' % (sx, sy, SHOT, INK))
    parts.append('<circle cx="%.1f" cy="%.1f" r="2.5" fill="#c8c2b6"/>' % (sx - 1.5, sy - 1.5))
    return _svg(w, h, "".join(parts))


def ballista(rng):
    w, h = 112, 112
    body, light, dark = _wood(rng)
    parts = ['<circle cx="60" cy="62" r="40" fill="%s" opacity="0.2"/>' % SHADOW]
    # A three-legged stand, then the stock lying along it, the bow across the
    # front with its string drawn back, and a bolt in the groove.
    for a in (math.pi / 2, math.pi / 2 + 2.1, math.pi / 2 - 2.1):
        parts.append(_beam(56, 60, 56 + math.cos(a) * 40, 60 + math.sin(a) * 40, 5, dark))
    parts.append(_beam(56, 12, 56, 100, 9, body))
    bow = 'M14,%.1f Q56,%.1f 98,%.1f' % (26, 4, 26)
    parts.append('<path d="%s" stroke="%s" stroke-width="7"/>' % (bow, INK))
    parts.append('<path d="%s" stroke="%s" stroke-width="4.5"/>' % (bow, light))
    draw = rng.uniform(56, 70)
    parts.append('<path d="M14,26 L56,%.1f L98,26" stroke="%s" stroke-width="1"/>' % (draw, HEMP_DARK))
    parts.append('<line x1="56" y1="%.1f" x2="56" y2="2" stroke="%s" stroke-width="2.4"/>' % (draw, IRON))
    parts.append('<path d="M52,6 L56,-2 L60,6 Z" fill="%s" stroke="%s" stroke-width="0.6"/>' % (IRON, INK))
    # The winch at the back that draws it.
    parts.append('<rect x="40" y="88" width="32" height="8" rx="2" fill="%s" stroke="%s" stroke-width="1"/>' % (light, INK))
    for x in (38, 74):
        parts.append('<line x1="%d" y1="86" x2="%d" y2="98" stroke="%s" stroke-width="2.5"/>' % (x, x, IRON))
    if rng.random() < 0.6:
        # Spare bolts laid beside it.
        for k in range(rng.randint(2, 4)):
            y = 70 + k * 5
            parts.append('<line x1="82" y1="%d" x2="108" y2="%d" stroke="%s" stroke-width="1.6"/>' % (y, y - 4, body))
            parts.append('<path d="M108,%d l3,-1 l-2,3 z" fill="%s"/>' % (y - 4, IRON))
    return _svg(w, h, "".join(parts))


def battering_ram(rng):
    w, h = 176, 92
    body, light, dark = _wood(rng)
    parts = ['<rect x="18" y="12" width="150" height="78" rx="4" fill="%s" opacity="0.22"/>' % SHADOW]
    # Wheels under the eaves, then the iron-shod head of the ram poking out
    # of the front, then the pitched roof of wet hides that keeps fire and
    # stones off the crew.
    for x in (36, 90, 132):
        for y in (8, 84):
            parts.append(_wheel(x, y, 22, 7, dark))
    parts.append(_beam(4, 46, 40, 46, 12, dark))
    parts.append('<path d="M-2,38 L10,38 L10,54 L-2,54 Q-6,46 -2,38 Z" fill="%s" stroke="%s" stroke-width="1.2"/>' % (IRON, INK))
    hide = rng.choice((SIEGE_HIDE, SIEGE_HIDE_DARK, light))
    parts.append('<rect x="20" y="12" width="144" height="68" rx="3" fill="%s" stroke="%s" stroke-width="1.4"/>' % (hide, INK))
    parts.append('<rect x="20" y="12" width="144" height="34" rx="3" fill="%s" opacity="0.35"/>' % _shade_hex(hide, 0.3))
    parts.append('<line x1="20" y1="46" x2="164" y2="46" stroke="%s" stroke-width="2"/>' % INK)
    # The hides lapped over the ridge, pegged at their corners.
    x = 20
    while x < 160:
        hw = rng.uniform(20, 30)
        hw = min(hw, 164 - x)
        parts.append('<line x1="%.1f" y1="13" x2="%.1f" y2="79" stroke="%s" stroke-width="0.9" opacity="0.6"/>' % (x + hw, x + hw, INK_SOFT))
        for y in (16, 76):
            parts.append('<circle cx="%.1f" cy="%d" r="1.3" fill="%s"/>' % (x + hw - 3, y, IRON))
        x += hw
    return _svg(w, h, "".join(parts))


def siege_tower(rng):
    w, h = 140, 168
    body, light, dark = _wood(rng)
    parts = ['<rect x="14" y="14" width="124" height="150" fill="%s" opacity="0.25"/>' % SHADOW]
    # From the top: the fighting platform, boarded, behind a parapet of hides
    # on three sides; the drawbridge folded up against the front; the wheels
    # just showing beyond the base.
    for x in (6, 128):
        for y in (40, 128):
            parts.append(_wheel(x, y, 7, 24, dark))
    parts.append('<rect x="10" y="22" width="120" height="132" fill="%s" stroke="%s" stroke-width="1.4"/>' % (body, INK))
    parts.append(_boards(10, 22, 120, 132, 8, True, dark))
    hide = rng.choice((SIEGE_HIDE, SIEGE_HIDE_DARK))
    parts.append('<path d="M10,22 L10,154 L130,154 L130,22" stroke="%s" stroke-width="9" stroke-linecap="butt"/>' % INK)
    parts.append('<path d="M10,22 L10,154 L130,154 L130,22" stroke="%s" stroke-width="7" stroke-linecap="butt"/>' % hide)
    for y in range(30, 150, 12):
        for x in (10, 130):
            parts.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="0.8" opacity="0.6"/>' % (x - 3, y, x + 3, y, INK_SOFT))
    # The drawbridge, raised: a heavy boarded flap across the front with
    # its chains running back to the posts.
    parts.append('<rect x="14" y="6" width="112" height="20" fill="%s" stroke="%s" stroke-width="1.4"/>' % (light, INK))
    parts.append(_boards(14, 6, 112, 20, 7, False, dark))
    for x in (20, 120):
        parts.append('<line x1="%d" y1="16" x2="%d" y2="40" stroke="%s" stroke-width="1.4" stroke-dasharray="2 1.5"/>' % (x, x, IRON))
    # A ladder hatch down to the stage below.
    hx, hy = rng.choice((30, 92)), rng.choice((110, 124))
    parts.append('<rect x="%d" y="%d" width="20" height="20" fill="%s" stroke="%s" stroke-width="1.1"/>' % (hx, hy, TAR, INK))
    for k in range(1, 4):
        parts.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="1.6"/>' % (hx + 3, hy + k * 5, hx + 17, hy + k * 5, light))
    return _svg(w, h, "".join(parts))


def mantlet(rng):
    w, h = 112, 56
    body, light, dark = _wood(rng)
    curve = rng.uniform(4, 12)
    parts = ['<path d="M8,%.1f Q56,%.1f 104,%.1f L104,%.1f Q56,%.1f 8,%.1f Z" fill="%s" opacity="0.25"/>'
             % (16, 4 - curve + 6, 16, 26, 14 - curve + 6, 26, SHADOW)]
    # A wheeled screen of planks, bowed towards the wall, with a prop behind
    # and a slit to shoot through.
    for x in (20, 92):
        parts.append(_wheel(x, 30, 18, 6, dark))
        parts.append(_beam(x, 18, x + rng.uniform(-4, 4), 50, 4, dark))
    front = 'M4,%.1f Q56,%.1f 108,%.1f' % (14, 14 - curve * 2, 14)
    parts.append('<path d="%s" stroke="%s" stroke-width="12" stroke-linecap="butt"/>' % (front, INK))
    parts.append('<path d="%s" stroke="%s" stroke-width="10" stroke-linecap="butt"/>' % (front, body))
    parts.append('<path d="%s" stroke="%s" stroke-width="3" stroke-linecap="butt" transform="translate(0,-3)" opacity="0.7"/>' % (front, light))
    for k in range(1, 9):
        x = 4 + k * 104 / 9
        t = x / 112
        y = 14 * (1 - t) ** 2 + 2 * (1 - t) * t * (14 - curve * 2) + t * t * 14
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.9"/>' % (x, y - 5, x, y + 5, dark))
    slit = rng.uniform(40, 66)
    parts.append('<rect x="%.1f" y="%.1f" width="7" height="11" fill="%s"/>' % (slit, 14 - curve * 1.5 - 5.5, TAR))
    return _svg(w, h, "".join(parts))


def gabion(rng):
    w = h = 52
    r = rng.uniform(19, 22)
    parts = ['<circle cx="28" cy="28" r="%.1f" fill="%s" opacity="0.3"/>' % (r, SHADOW)]
    # A wicker basket filled with earth, the weave round its rim and the
    # stakes it is woven on standing proud.
    parts.append('<circle cx="25" cy="25" r="%.1f" fill="%s" stroke="%s" stroke-width="1.3"/>' % (r, WICKER, INK))
    for k in range(int(r * 2)):
        a = k / int(r * 2) * 2 * math.pi
        x, y = 25 + math.cos(a) * (r - 2.5), 25 + math.sin(a) * (r - 2.5)
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.6" opacity="0.8"/>'
                     % (x - math.sin(a) * 2, y + math.cos(a) * 2, x + math.sin(a) * 2, y - math.cos(a) * 2,
                        WICKER_DARK if k % 2 else _shade_hex(WICKER, 0.2)))
    parts.append('<circle cx="25" cy="25" r="%.1f" fill="%s" stroke="%s" stroke-width="0.8"/>' % (r - 5, EARTH, INK_SOFT))
    for k in range(rng.randint(5, 9)):
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s"/>'
                     % (25 + rng.uniform(-r + 8, r - 8), 25 + rng.uniform(-r + 8, r - 8), rng.uniform(1, 2.4),
                        rng.choice((_shade_hex(EARTH, 0.3), _shade_hex(EARTH, -0.3), STONE))))
    for k in range(8):
        a = k * math.pi / 4 + 0.2
        parts.append('<circle cx="%.1f" cy="%.1f" r="1.8" fill="%s" stroke="%s" stroke-width="0.5"/>'
                     % (25 + math.cos(a) * (r - 2.5), 25 + math.sin(a) * (r - 2.5), WOOD_LIGHT, INK))
    return _svg(w, h, "".join(parts))


def cheval_de_frise(rng):
    w, h = 172, 72
    body, light, dark = _wood(rng)
    parts = ['<rect x="10" y="30" width="160" height="16" rx="6" fill="%s" opacity="0.25"/>' % SHADOW]
    # A log with sharpened stakes driven through it both ways, so whichever
    # way it is rolled the points face the charge. From above the stakes
    # cross it in pairs, each pair splayed.
    n = rng.randint(6, 8)
    for k in range(n):
        x = 16 + k * (140 / (n - 1))
        sp = rng.uniform(12, 18)
        for s in (-1, 1):
            x0, x1 = x - sp * 0.5 * s, x + sp * 0.5 * s
            parts.append('<line x1="%.1f" y1="4" x2="%.1f" y2="68" stroke="%s" stroke-width="5"/>' % (x0, x1, INK))
            parts.append('<line x1="%.1f" y1="4" x2="%.1f" y2="68" stroke="%s" stroke-width="3.2"/>' % (x0, x1, light))
            for (px_, py_), (qx, qy) in (((x0, 4), (x1, 68)), ((x1, 68), (x0, 4))):
                dx, dy = px_ - qx, py_ - qy
                ln = math.hypot(dx, dy)
                parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.2"/>'
                             % (px_, py_, px_ - dx / ln * 7, py_ - dy / ln * 7, "#e6d2a8"))
    parts.append(_beam(4, 36, 164, 36, 12, dark))
    parts.append('<line x1="4" y1="32" x2="164" y2="32" stroke="%s" stroke-width="2" opacity="0.6"/>' % light)
    for x in (4, 164):
        parts.append('<ellipse cx="%d" cy="36" rx="3" ry="6.5" fill="%s" stroke="%s" stroke-width="1"/>' % (x, light, INK))
    return _svg(w, h, "".join(parts))


def shot_pile(rng):
    w, h = 112, 92
    parts = ['<ellipse cx="60" cy="50" rx="52" ry="40" fill="%s" opacity="0.22"/>' % SHADOW]
    # Dressed stone shot heaped in a pyramid: the bottom course widest, each
    # ball lit on its north-west shoulder, the top one sitting in the hollow
    # between the four below it.
    r = rng.uniform(8.5, 10)
    rows = [(5, 4), (4, 3), (3, 2), (2, 1)]
    if rng.random() < 0.5:
        rows = rows[:3]
    for layer, (cols, nrows) in enumerate(rows):
        off = layer * r
        for j in range(nrows):
            for i in range(cols):
                x = 8 + r + off + i * r * 2
                y = 8 + r + off + j * r * 2
                # Each course a little lighter than the one it sits on: nearer
                # the sky, and it is what makes a heap read as a heap.
                c = _shade_hex(SHOT, rng.uniform(-0.12, 0.04) + layer * 0.1 - 0.1)
                parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="1"/>' % (x, y, r, c, INK))
                parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#d4cec2" opacity="0.6"/>' % (x - r * 0.35, y - r * 0.35, r * 0.35))
                if layer < len(rows) - 1:
                    parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.18"/>' % (x + 2, y + 2, r, SHADOW))
    return _svg(w, h, "".join(parts))


# ------------------------------------------------------------------- the road
#
# What stands on the road to a town gate, at battle scale and seen from
# above: the toll bar across it and the box the guard keeps dry in, a
# milestone, a rail to tie a horse to, the coach that has come along it, a
# dovecote and a maypole on the green outside the walls, and the beacon on
# the hill that warns them all. Added 2026-12-13 (art version 16), with
# gatehouses in the city wall.

ROAD_PAINT = ["#b8443a", "#e8e0cc"]
DOVE = "#d8d4cc"
DOVE_DARK = "#9a948a"
RIBBON = ["#b8333c", "#3c6aa8", "#e0b83c", "#4c8a48", "#f0ece0", "#8a4ea0"]


def toll_gate(rng):
    w, h = 210, 70
    body, light, dark = _wood(rng)
    parts = ['<rect x="18" y="36" width="186" height="12" rx="5" fill="%s" opacity="0.25"/>' % SHADOW]
    # A pole across the road, pivoted on a post at one end with a box of
    # stones on its short end to balance it, and a forked rest at the other
    # that it drops into. Painted in bands so a rider sees it in the dark.
    parts.append('<rect x="186" y="22" width="16" height="22" fill="%s" stroke="%s" stroke-width="1.2"/>' % (dark, INK))
    parts.append('<path d="M186,22 L180,16 M202,22 L208,16" stroke="%s" stroke-width="3"/>' % dark)
    parts.append(_beam(24, 33, 200, 33, 8, ROAD_PAINT[1]))
    x = 34
    k = 0
    while x < 196:
        parts.append('<line x1="%.1f" y1="33" x2="%.1f" y2="33" stroke="%s" stroke-width="8" stroke-linecap="butt"/>'
                     % (x, min(196, x + 16), ROAD_PAINT[0]))
        x += 32
        k += 1
    parts.append('<line x1="24" y1="30.5" x2="200" y2="30.5" stroke="#ffffff" stroke-width="1.2" opacity="0.35"/>')
    parts.append('<rect x="4" y="18" width="26" height="30" fill="%s" stroke="%s" stroke-width="1.3"/>' % (body, INK))
    parts.append('<circle cx="22" cy="33" r="4.5" fill="%s" stroke="%s" stroke-width="1"/>' % (IRON, INK))
    for k in range(4):
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.6"/>'
                     % (10 + (k % 2) * 8 + rng.uniform(-1, 1), 24 + (k // 2) * 14 + rng.uniform(-1, 1),
                        rng.uniform(2.6, 3.6), STONE, INK))
    if rng.random() < 0.6:
        # The keeper's lantern hung on the post.
        parts.append('<circle cx="194" cy="52" r="5" fill="%s" stroke="%s" stroke-width="1"/>' % (FLAME, INK))
        parts.append('<circle cx="194" cy="52" r="2" fill="%s"/>' % FLAME_HOT)
    return _svg(w, h, "".join(parts))


def sentry_box(rng):
    w, h = 76, 76
    body, light, dark = _wood(rng)
    roof = rng.choice((ROOF, "#5e5a56", dark))
    parts = ['<rect x="12" y="12" width="62" height="62" fill="%s" opacity="0.28"/>' % SHADOW]
    # A box just big enough to stand in, with a pitched roof seen from above,
    # the ridge running front to back, and its open front facing the road.
    parts.append('<rect x="6" y="6" width="58" height="58" fill="%s" stroke="%s" stroke-width="1.4"/>' % (roof, INK))
    parts.append('<rect x="6" y="6" width="29" height="58" fill="%s" opacity="0.3"/>' % _shade_hex(roof, 0.5))
    parts.append('<line x1="35" y1="6" x2="35" y2="64" stroke="%s" stroke-width="1.8"/>' % INK)
    for y in range(12, 64, 7):
        parts.append('<line x1="7" y1="%d" x2="63" y2="%d" stroke="%s" stroke-width="0.7" opacity="0.5"/>' % (y, y, INK_SOFT))
    # The doorway's sill and the guard's halberd leant against the front.
    parts.append('<rect x="16" y="62" width="38" height="6" fill="%s" stroke="%s" stroke-width="1"/>' % (light, INK))
    a = rng.uniform(-0.5, 0.5)
    parts.append('<line x1="%.1f" y1="70" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2"/>'
                 % (58, 58 + math.sin(a) * 30, 70 - math.cos(a) * 30, WOOD_DARK))
    parts.append('<path d="M%.1f,%.1f l4,-3 l-1,6 z" fill="%s" stroke="%s" stroke-width="0.5"/>'
                 % (58 + math.sin(a) * 30, 70 - math.cos(a) * 30, STEEL, INK))
    return _svg(w, h, "".join(parts))


def milestone(rng):
    w, h = 46, 46
    tone = rng.choice((STONE, STONE_LIGHT, "#c2b49a"))
    parts = ['<ellipse cx="25" cy="26" rx="18" ry="16" fill="%s" opacity="0.28"/>' % SHADOW]
    # A dressed stone with a rounded head, seen from above: the face that
    # reads to the road cut flat, the rest rounded, moss on its shady side,
    # and the miles cut into the top.
    parts.append('<path d="M6,10 L40,10 L40,26 Q40,40 23,40 Q6,40 6,26 Z" fill="%s" stroke="%s" stroke-width="1.4"/>' % (tone, INK))
    parts.append('<path d="M23,40 Q40,40 40,26 L40,12" stroke="%s" stroke-width="3" opacity="0.4"/>' % STONE_DARK)
    parts.append('<line x1="6" y1="12" x2="40" y2="12" stroke="#ffffff" stroke-width="1.2" opacity="0.45"/>')
    for k in range(rng.randint(2, 5)):
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.75"/>'
                     % (rng.uniform(24, 38), rng.uniform(26, 38), rng.uniform(1.2, 2.6), LEAF))
    miles = rng.randint(1, 4)
    for k in range(miles):
        x = 23 - (miles - 1) * 2.6 + k * 5.2
        parts.append('<line x1="%.1f" y1="19" x2="%.1f" y2="29" stroke="%s" stroke-width="1.6"/>' % (x, x, INK_SOFT))
    return _svg(w, h, "".join(parts))


def hitching_rail(rng):
    w, h = 150, 52
    body, light, dark = _wood(rng)
    parts = ['<rect x="10" y="22" width="138" height="12" rx="4" fill="%s" opacity="0.25"/>' % SHADOW]
    # Two posts and the rail between them, worn bright where the reins rub,
    # a tied rein or two still hanging, and a trough of water at its foot.
    if rng.random() < 0.6:
        parts.append('<rect x="34" y="34" width="72" height="14" rx="2" fill="%s" stroke="%s" stroke-width="1.1"/>' % (dark, INK))
        parts.append('<rect x="37" y="37" width="66" height="8" fill="%s"/>' % WATER)
        parts.append('<line x1="40" y1="39" x2="70" y2="39" stroke="#ffffff" stroke-width="1" opacity="0.4"/>')
    parts.append(_beam(8, 22, 140, 22, 6, light))
    for x in (12, 136):
        parts.append('<rect x="%d" y="14" width="14" height="16" fill="%s" stroke="%s" stroke-width="1.2"/>' % (x - 7, body, INK))
        parts.append('<rect x="%d" y="16" width="6" height="5" fill="%s" opacity="0.5"/>' % (x - 5, light))
    for k in range(rng.randint(1, 3)):
        x = rng.uniform(34, 116)
        parts.append('<path d="M%.1f,22 q%.1f,10 %.1f,22" stroke="%s" stroke-width="1.6"/>'
                     % (x, rng.uniform(-6, 6), rng.uniform(-4, 4), LEATHER))
    return _svg(w, h, "".join(parts))


def maypole(rng):
    w = h = 150
    parts = ['<circle cx="77" cy="77" r="64" fill="%s" opacity="0.12"/>' % SHADOW]
    # From above a maypole is its ribbons: each one led from the crown out
    # to where a dancer holds it, a little slack, in turn round the circle,
    # then the garland round the top and the pole's own head.
    n = rng.choice((8, 10, 12))
    turn = rng.uniform(0, 2 * math.pi)
    sag = rng.uniform(0.15, 0.35)
    cols = RIBBON[:]
    rng.shuffle(cols)
    for k in range(n):
        a = turn + k * 2 * math.pi / n
        ex, ey = 75 + math.cos(a) * 66, 75 + math.sin(a) * 66
        mx, my = 75 + math.cos(a + sag) * 36, 75 + math.sin(a + sag) * 36
        c = cols[k % len(cols)]
        parts.append('<path d="M75,75 Q%.1f,%.1f %.1f,%.1f" stroke="%s" stroke-width="3.6"/>' % (mx, my, ex, ey, INK))
        parts.append('<path d="M75,75 Q%.1f,%.1f %.1f,%.1f" stroke="%s" stroke-width="2.4"/>' % (mx, my, ex, ey, c))
        parts.append('<circle cx="%.1f" cy="%.1f" r="2.2" fill="%s" stroke="%s" stroke-width="0.6"/>' % (ex, ey, c, INK))
    parts.append('<circle cx="75" cy="75" r="14" fill="%s" stroke="%s" stroke-width="1.2"/>' % (LEAF, INK))
    for k in range(14):
        a = k * 2 * math.pi / 14
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s"/>'
                     % (75 + math.cos(a) * 11, 75 + math.sin(a) * 11, rng.uniform(2, 3),
                        rng.choice(BLOSSOM + [LEAF_LIGHT])))
    parts.append('<circle cx="75" cy="75" r="6" fill="%s" stroke="%s" stroke-width="1.2"/>' % (WOOD_LIGHT, INK))
    parts.append('<circle cx="73.5" cy="73.5" r="2" fill="%s"/>' % GILT_LIGHT)
    return _svg(w, h, "".join(parts))


def dovecote(rng):
    w = h = 96
    roof = rng.choice((ROOF, "#6a6460", "#8a6a3a"))
    parts = ['<circle cx="52" cy="53" r="42" fill="%s" opacity="0.25"/>' % SHADOW]
    # A round dovecote from above: a conical roof of tiles in rings, the
    # glover -- the little louvred turret the birds go in by -- on its
    # crown, and a few birds on the roof and on the ground about it.
    parts.append('<circle cx="48" cy="48" r="40" fill="%s" stroke="%s" stroke-width="1.5"/>' % (roof, INK))
    for r in (32, 24, 16):
        parts.append('<circle cx="48" cy="48" r="%d" stroke="%s" stroke-width="0.8" opacity="0.55"/>' % (r, INK_SOFT))
    for k in range(16):
        a = k * math.pi / 8
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.6" opacity="0.45"/>'
                     % (48 + math.cos(a) * 12, 48 + math.sin(a) * 12, 48 + math.cos(a) * 40, 48 + math.sin(a) * 40, INK_SOFT))
    # Lit to the north-west, as everything is.
    parts.append('<path d="M48,48 L%.1f,%.1f A40,40 0 0 1 %.1f,%.1f Z" fill="#ffffff" opacity="0.18"/>'
                 % (48 + math.cos(math.radians(135)) * 40, 48 + math.sin(math.radians(135)) * 40,
                    48 + math.cos(math.radians(315)) * 40, 48 + math.sin(math.radians(315)) * 40))
    parts.append('<rect x="40" y="40" width="16" height="16" fill="%s" stroke="%s" stroke-width="1.2"/>' % (WOOD_LIGHT, INK))
    for k in range(3):
        parts.append('<line x1="42" y1="%d" x2="54" y2="%d" stroke="%s" stroke-width="1.2"/>' % (44 + k * 4, 44 + k * 4, WOOD_DARK))

    def bird(x, y, a):
        c = rng.choice((DOVE, DOVE, "#ece8e0", DOVE_DARK))
        return ('<g transform="rotate(%.1f %.1f %.1f)">'
                '<ellipse cx="%.1f" cy="%.1f" rx="4.6" ry="2.4" fill="%s" stroke="%s" stroke-width="0.6"/>'
                '<circle cx="%.1f" cy="%.1f" r="1.5" fill="%s" stroke="%s" stroke-width="0.5"/>'
                '<path d="M%.1f,%.1f l-3,-1.6 l0,3.2 z" fill="%s"/></g>'
                % (math.degrees(a), x, y, x, y, c, INK, x + 4, y, c, INK, x - 4, y, DOVE_DARK))
    for k in range(rng.randint(2, 5)):
        a = rng.uniform(0, 2 * math.pi)
        r = rng.uniform(18, 34) if k % 2 else rng.uniform(42, 46)
        parts.append(bird(48 + math.cos(a) * r, 48 + math.sin(a) * r, rng.uniform(0, 2 * math.pi)))
    return _svg(w, h, "".join(parts))


def coach(rng):
    w, h = 124, 250
    body, light, dark = _wood(rng)
    paint = rng.choice(("#2f4f6a", "#5a2a28", "#2e4a34", "#3a3430"))
    parts = ['<rect x="20" y="18" width="100" height="226" rx="8" fill="%s" opacity="0.22"/>' % SHADOW]
    # A travelling coach from above, the front at the top: the pole and
    # swingletree the horses are put to, the four wheels just showing past
    # the body, the driver's box with its footboard, and the roof with the
    # luggage roped down on it under a tarpaulin.
    parts.append(_beam(60, 0, 60, 46, 5, dark))
    parts.append(_beam(36, 10, 84, 10, 4, dark))
    for x in (18, 102):
        for y in (60, 196):
            parts.append(_wheel(x, y, 9, 34, dark))
    parts.append(_beam(22, 60, 98, 60, 5, IRON))
    parts.append(_beam(22, 196, 98, 196, 5, IRON))
    parts.append('<rect x="30" y="34" width="60" height="30" rx="3" fill="%s" stroke="%s" stroke-width="1.3"/>' % (body, INK))
    parts.append('<rect x="34" y="42" width="52" height="16" rx="2" fill="%s" stroke="%s" stroke-width="0.8"/>' % (light, INK))
    parts.append('<rect x="24" y="64" width="72" height="162" rx="10" fill="%s" stroke="%s" stroke-width="1.5"/>' % (paint, INK))
    parts.append('<rect x="24" y="64" width="36" height="162" rx="10" fill="#ffffff" opacity="0.12"/>')
    parts.append('<rect x="30" y="70" width="60" height="150" rx="7" stroke="%s" stroke-width="1" opacity="0.8"/>' % GILT)
    cloth = rng.choice(CANVAS)
    lx, ly = 34, rng.uniform(80, 96)
    parts.append('<rect x="%d" y="%.1f" width="52" height="%.1f" rx="4" fill="%s" stroke="%s" stroke-width="1.1"/>'
                 % (lx, ly, rng.uniform(70, 100), cloth, INK))
    for k in range(3):
        y = ly + 14 + k * 24
        parts.append('<line x1="30" y1="%.1f" x2="90" y2="%.1f" stroke="%s" stroke-width="1.4"/>' % (y, y + rng.uniform(-3, 3), ROPE))
    if rng.random() < 0.6:
        parts.append('<rect x="40" y="198" width="40" height="18" rx="2" fill="%s" stroke="%s" stroke-width="1"/>' % (LEATHER, INK))
    parts.append('<rect x="34" y="228" width="52" height="12" rx="2" fill="%s" stroke="%s" stroke-width="1.1"/>' % (dark, INK))
    return _svg(w, h, "".join(parts))


def beacon(rng):
    w = h = 104
    parts = ['<circle cx="55" cy="56" r="44" fill="%s" opacity="0.22"/>' % SHADOW]
    # A beacon on its hill: a ring of stones for a hearth, an iron basket
    # on a tall post standing in it full of pitch and kindling, lit or
    # waiting, and the stack of wood ready beside it.
    ring = []
    for k in range(14):
        a = k * 2 * math.pi / 14
        r = rng.uniform(4, 6)
        ring.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.9"/>'
                    % (52 + math.cos(a) * 40, 52 + math.sin(a) * 40, r, rng.choice((STONE, STONE_DARK, STONE_LIGHT)), INK))
    parts.extend(ring)
    parts.append('<circle cx="52" cy="52" r="34" fill="%s" opacity="0.35"/>' % SOOT)
    for k in range(rng.randint(3, 5)):
        x, y = rng.uniform(18, 34), rng.uniform(62, 80)
        parts.append(_beam(x, y, x + rng.uniform(14, 22), y + rng.uniform(-3, 3), 3.4, WOOD))
    lit = rng.random() < 0.6
    parts.append('<circle cx="52" cy="52" r="17" fill="%s" stroke="%s" stroke-width="1.4"/>' % (IRON, INK))
    for k in range(10):
        a = k * math.pi / 5
        parts.append('<line x1="52" y1="52" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.2"/>'
                     % (52 + math.cos(a) * 17, 52 + math.sin(a) * 17, INK))
    if lit:
        parts.append('<circle cx="52" cy="52" r="14" fill="%s" opacity="0.95"/>' % EMBER)
        parts.append('<path d="M%s Z" fill="%s"/>' % (" L".join(
            "%.1f,%.1f" % (52 + math.cos(k * math.pi / 6) * (11 if k % 2 else 6) + rng.uniform(-1, 1),
                           52 + math.sin(k * math.pi / 6) * (11 if k % 2 else 6) + rng.uniform(-1, 1))
            for k in range(12)), FLAME))
        parts.append('<circle cx="52" cy="52" r="4" fill="%s"/>' % FLAME_HOT)
    else:
        for k in range(rng.randint(5, 8)):
            parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s"/>'
                         % (52 + rng.uniform(-9, 9), 52 + rng.uniform(-9, 9), rng.uniform(2, 4),
                            rng.choice((TAR, WOOD_DARK, COAL))))
    return _svg(w, h, "".join(parts))



# --------------------------------------------------------------- the graveyard
#
# A churchyard at battle scale, seen from above: graves with their stones, a
# preaching cross on its steps, a table tomb, a family's mausoleum, the
# roofed lych-gate where the coffin waits for the priest, a yew older than
# the church, a grave dug and waiting, and the coffin on its bier. Added
# 2026-12-14 (art version 17), with names along paths.

YEW = ["#24361f", "#2c4024", "#1c2c19"]
YEW_LIGHT = "#3f5a32"
YEW_BARK = "#7a3e2a"
TURF = ["#5f7a44", "#6a8450", "#54703c"]
GRAVE_EARTH = "#6a5038"
GRAVE_EARTH_DARK = "#463222"
LICHEN = ["#b8b46a", "#c9c08a", "#9aa86a"]
WREATH = ["#b8333c", "#e8dca8", "#8a4ea0", "#f0ece0"]


def _lichen(rng, x0, y0, x1, y1, n):
    """Spots of lichen on old stone, kept to the given box."""
    return "".join('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.7"/>'
                   % (rng.uniform(x0, x1), rng.uniform(y0, y1), rng.uniform(0.8, 2.0), rng.choice(LICHEN))
                   for _ in range(n))


def _flowers(rng, cx, cy, spread, n):
    """A posy laid on a grave: a few stalks and bright heads."""
    out = []
    for _ in range(n):
        x, y = cx + rng.uniform(-spread, spread), cy + rng.uniform(-spread, spread) * 0.6
        out.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1"/>'
                   % (cx, cy + 4, x, y, LEAF_DARK))
        out.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.5"/>'
                   % (x, y, rng.uniform(1.4, 2.4), rng.choice(WREATH), INK))
    return "".join(out)


def headstone(rng):
    w, h = 50, 92
    tone = rng.choice((STONE, STONE_LIGHT, "#a8a49a", "#c2b49a"))
    parts = ['<rect x="9" y="12" width="38" height="78" rx="6" fill="%s" opacity="0.22"/>' % SHADOW]
    # The grave from above, the head at the top: the stone standing on edge
    # at the head, seen as its thick top and the shadow it throws, and the
    # plot below it, a fresh mound of earth or one long grassed over.
    fresh = rng.random() < 0.35
    plot = GRAVE_EARTH if fresh else rng.choice(TURF)
    parts.append('<rect x="8" y="22" width="34" height="64" rx="%d" fill="%s" stroke="%s" stroke-width="1.2"/>'
                 % (14 if fresh else 5, plot, INK))
    if fresh:
        for _ in range(9):
            parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.6"/>'
                         % (rng.uniform(13, 37), rng.uniform(28, 80), rng.uniform(1.2, 2.6), GRAVE_EARTH_DARK))
        parts.append('<path d="M14,30 Q25,24 36,30" stroke="#ffffff" stroke-width="1.2" opacity="0.25"/>')
    else:
        for _ in range(16):
            x, y = rng.uniform(11, 39), rng.uniform(25, 83)
            parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1" opacity="0.7"/>'
                         % (x, y, x + rng.uniform(-1.5, 1.5), y - rng.uniform(2, 4), _shade_hex(plot, 0.3)))
        # A kerb round the older graves, as the Victorians liked.
        if rng.random() < 0.5:
            parts.append('<rect x="8" y="22" width="34" height="64" rx="3" stroke="%s" stroke-width="3.2"/>' % tone)
            parts.append('<rect x="8" y="22" width="34" height="64" rx="3" stroke="%s" stroke-width="0.8"/>' % INK)
    shape = rng.choice(("round", "round", "cross", "flat"))
    parts.append('<rect x="10" y="17" width="34" height="6" fill="%s" opacity="0.35"/>' % SHADOW)
    if shape == "cross":
        parts.append('<rect x="21" y="6" width="8" height="14" fill="%s" stroke="%s" stroke-width="1.2"/>' % (tone, INK))
        parts.append('<rect x="8" y="10" width="34" height="7" fill="%s" stroke="%s" stroke-width="1.2"/>' % (tone, INK))
        parts.append('<line x1="9" y1="11.5" x2="41" y2="11.5" stroke="#ffffff" stroke-width="1" opacity="0.45"/>')
    else:
        rx = 4 if shape == "round" else 1
        parts.append('<rect x="7" y="8" width="36" height="10" rx="%d" fill="%s" stroke="%s" stroke-width="1.3"/>' % (rx, tone, INK))
        parts.append('<line x1="9" y1="10" x2="41" y2="10" stroke="#ffffff" stroke-width="1.1" opacity="0.45"/>')
    parts.append(_lichen(rng, 9, 9, 41, 17, rng.randint(2, 5)))
    if rng.random() < 0.4:
        parts.append(_flowers(rng, 25, 40, 7, rng.randint(3, 6)))
    return _svg(w, h, "".join(parts))


def stone_cross(rng):
    w = h = 96
    tone = rng.choice((STONE, STONE_LIGHT, "#b0a894"))
    parts = ['<rect x="16" y="16" width="76" height="76" fill="%s" opacity="0.22"/>' % SHADOW]
    # A preaching cross from above: three square steps worn hollow in the
    # middle of each tread, the socket stone, and the shaft and head standing
    # out of it, their long shadow thrown to the south-east.
    for k, d in enumerate((0, 10, 20)):
        sz = 88 - d * 2
        c = _shade_hex(tone, -0.06 * (2 - k))
        parts.append('<rect x="%d" y="%d" width="%d" height="%d" fill="%s" stroke="%s" stroke-width="1.3"/>'
                     % (4 + d, 4 + d, sz, sz, c, INK))
        parts.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="#ffffff" stroke-width="1.2" opacity="0.35"/>'
                     % (5 + d, 5.5 + d, 3 + d + sz, 5.5 + d))
    parts.append(_lichen(rng, 6, 6, 90, 90, rng.randint(8, 14)))
    parts.append('<path d="M48,48 L90,90 L84,94 L44,54 Z" fill="%s" opacity="0.3"/>' % SHADOW)
    parts.append('<rect x="38" y="38" width="20" height="20" fill="%s" stroke="%s" stroke-width="1.3"/>' % (_shade_hex(tone, -0.1), INK))
    head = rng.choice(("plain", "wheel"))
    if head == "wheel":
        parts.append('<circle cx="48" cy="48" r="11" stroke="%s" stroke-width="4"/>' % tone)
        parts.append('<circle cx="48" cy="48" r="13" stroke="%s" stroke-width="0.9"/>' % INK)
        parts.append('<circle cx="48" cy="48" r="9" stroke="%s" stroke-width="0.9"/>' % INK)
    parts.append('<path d="M44,30 L52,30 L52,44 L66,44 L66,52 L52,52 L52,66 L44,66 L44,52 L30,52 L30,44 L44,44 Z" '
                 'fill="%s" stroke="%s" stroke-width="1.3"/>' % (tone, INK))
    parts.append('<path d="M45,31 L51,31 M31,45 L43,45 M53,45 L65,45" stroke="#ffffff" stroke-width="1" opacity="0.5"/>')
    return _svg(w, h, "".join(parts))


def tomb_chest(rng):
    w, h = 76, 130
    tone = rng.choice((STONE, STONE_LIGHT, "#c4bcaa", "#9e9a90"))
    parts = ['<rect x="12" y="12" width="62" height="116" rx="3" fill="%s" opacity="0.25"/>' % SHADOW]
    # A table tomb: the chest, and the lid slab overhanging it all round with
    # a moulded edge. On some, the dead lie carved on the lid, hands joined;
    # on the rest a cross runs its length and the lettering has gone.
    parts.append('<rect x="8" y="8" width="58" height="112" fill="%s" stroke="%s" stroke-width="1.2"/>' % (_shade_hex(tone, -0.18), INK))
    parts.append('<rect x="4" y="4" width="66" height="120" rx="2" fill="%s" stroke="%s" stroke-width="1.4"/>' % (tone, INK))
    parts.append('<rect x="8" y="8" width="58" height="112" stroke="%s" stroke-width="0.8" opacity="0.6"/>' % INK_SOFT)
    parts.append('<line x1="5" y1="6" x2="69" y2="6" stroke="#ffffff" stroke-width="1.4" opacity="0.45"/>')
    parts.append('<line x1="6" y1="5" x2="6" y2="122" stroke="#ffffff" stroke-width="1.2" opacity="0.3"/>')
    if rng.random() < 0.5:
        # The effigy: a head on a cushion, the body under its robe, the feet
        # on a little dog, all in the stone of the lid.
        light = _shade_hex(tone, 0.12)
        parts.append('<rect x="25" y="13" width="24" height="12" rx="2" fill="%s" stroke="%s" stroke-width="0.9"/>' % (_shade_hex(tone, -0.06), INK))
        parts.append('<circle cx="37" cy="21" r="6" fill="%s" stroke="%s" stroke-width="1"/>' % (light, INK))
        parts.append('<path d="M27,30 Q37,25 47,30 L50,100 Q37,106 24,100 Z" fill="%s" stroke="%s" stroke-width="1"/>' % (light, INK))
        for x in (31, 37, 43):
            parts.append('<line x1="%d" y1="44" x2="%d" y2="98" stroke="%s" stroke-width="0.8" opacity="0.5"/>' % (x, x + rng.uniform(-1, 1), INK_SOFT))
        parts.append('<path d="M34,40 L37,34 L40,40 Z" fill="%s" stroke="%s" stroke-width="0.8"/>' % (light, INK))
        parts.append('<ellipse cx="37" cy="110" rx="9" ry="5" fill="%s" stroke="%s" stroke-width="0.9"/>' % (_shade_hex(tone, -0.08), INK))
    else:
        parts.append('<path d="M37,18 L37,110 M25,38 L49,38" stroke="%s" stroke-width="2.2"/>' % INK_SOFT)
        for y in range(60, 104, 7):
            parts.append('<line x1="%.1f" y1="%d" x2="%.1f" y2="%d" stroke="%s" stroke-width="1" opacity="0.35"/>'
                         % (20 + rng.uniform(0, 4), y, 54 - rng.uniform(0, 4), y, INK_SOFT))
    parts.append(_lichen(rng, 6, 6, 68, 122, rng.randint(6, 14)))
    if rng.random() < 0.3:
        parts.append(_flowers(rng, 37, 116, 8, rng.randint(3, 5)))
    return _svg(w, h, "".join(parts))


def mausoleum(rng):
    w, h = 150, 196
    tone = rng.choice((STONE, STONE_LIGHT, "#c8c0ae"))
    roof = rng.choice((STONE_DARK, "#6e6a64", "#5f6f6a"))
    parts = ['<rect x="20" y="16" width="128" height="176" fill="%s" opacity="0.25"/>' % SHADOW]
    # A family's house of the dead from above, the door at the bottom: the
    # stone roof pitched front to back or a lead dome, the walls showing as
    # a band of cornice round it, a pediment over the door, the steps up to
    # it and an urn on each corner.
    parts.append('<rect x="10" y="8" width="130" height="150" fill="%s" stroke="%s" stroke-width="1.5"/>' % (tone, INK))
    kind = rng.choice(("pitched", "pitched", "dome"))
    if kind == "dome":
        parts.append('<rect x="18" y="16" width="114" height="134" fill="%s" stroke="%s" stroke-width="1"/>' % (_shade_hex(tone, -0.08), INK))
        parts.append('<circle cx="75" cy="83" r="50" fill="%s" stroke="%s" stroke-width="1.4"/>' % (roof, INK))
        for k in range(12):
            a = k * math.pi / 6
            parts.append('<line x1="75" y1="83" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1" opacity="0.6"/>'
                         % (75 + math.cos(a) * 50, 83 + math.sin(a) * 50, INK))
        parts.append('<path d="M75,33 A50,50 0 0 0 25,83 L75,83 Z" fill="#ffffff" opacity="0.14"/>')
        parts.append('<circle cx="75" cy="83" r="8" fill="%s" stroke="%s" stroke-width="1.2"/>' % (tone, INK))
    else:
        # The ridge runs front to back; the west slope catches the light.
        parts.append('<path d="M18,16 L75,16 L75,150 L18,150 Z" fill="%s" stroke="%s" stroke-width="1.1"/>' % (_shade_hex(roof, 0.18), INK))
        parts.append('<path d="M75,16 L132,16 L132,150 L75,150 Z" fill="%s" stroke="%s" stroke-width="1.1"/>' % (roof, INK))
        for y in range(28, 150, 12):
            parts.append('<line x1="18" y1="%d" x2="132" y2="%d" stroke="%s" stroke-width="0.8" opacity="0.45"/>' % (y, y, INK))
        parts.append('<line x1="75" y1="16" x2="75" y2="150" stroke="%s" stroke-width="2.4"/>' % INK)
        parts.append('<path d="M18,150 L75,128 L132,150" fill="%s" stroke="%s" stroke-width="1.2"/>' % (tone, INK))
    for x, y in ((10, 8), (140, 8), (10, 158), (140, 158)):
        parts.append('<circle cx="%d" cy="%d" r="6" fill="%s" stroke="%s" stroke-width="1.1"/>' % (x, y, _shade_hex(tone, 0.1), INK))
        parts.append('<circle cx="%d" cy="%d" r="2.4" fill="%s"/>' % (x, y, _shade_hex(tone, -0.25)))
    for k, (x0, x1) in enumerate(((44, 106), (38, 112), (32, 118))):
        y = 158 + k * 8
        parts.append('<rect x="%d" y="%d" width="%d" height="8" fill="%s" stroke="%s" stroke-width="1"/>' % (x0, y, x1 - x0, _shade_hex(tone, -0.04 * k), INK))
        parts.append('<line x1="%d" y1="%.1f" x2="%d" y2="%.1f" stroke="#ffffff" stroke-width="0.9" opacity="0.4"/>' % (x0 + 1, y + 1.2, x1 - 1, y + 1.2))
    parts.append(_lichen(rng, 12, 10, 138, 156, rng.randint(10, 18)))
    if rng.random() < 0.5:
        parts.append(_flowers(rng, 75, 178, 14, rng.randint(4, 7)))
    return _svg(w, h, "".join(parts))


def lych_gate(rng):
    w, h = 170, 96
    body, light, dark = _wood(rng)
    roof = rng.choice((ROOF, "#6e6a64", "#8a7a5a"))
    parts = ['<rect x="16" y="14" width="152" height="80" fill="%s" opacity="0.25"/>' % SHADOW]
    # The roofed gate into the churchyard, the path running through it top
    # to bottom: the churchyard wall coming in from either side, the four
    # posts, and the roof over them, shingled or tiled, its ridge across the
    # way. Where the coffin rested out of the rain, a long stone in the middle.
    for x0, x1 in ((0, 40), (130, 166)):
        parts.append('<rect x="%d" y="38" width="%d" height="18" fill="%s" stroke="%s" stroke-width="1.2"/>' % (x0, x1 - x0, STONE, INK))
        parts.append('<line x1="%d" y1="40" x2="%d" y2="40" stroke="#ffffff" stroke-width="1" opacity="0.4"/>' % (x0 + 1, x1 - 1))
        for x in range(x0 + 8, x1, 9):
            parts.append('<line x1="%d" y1="38" x2="%d" y2="56" stroke="%s" stroke-width="0.7" opacity="0.5"/>' % (x, x, INK))
    parts.append('<rect x="40" y="6" width="90" height="82" rx="2" fill="%s" stroke="%s" stroke-width="1.5"/>' % (roof, INK))
    parts.append('<rect x="40" y="6" width="90" height="41" fill="%s" opacity="0.55"/>' % _shade_hex(roof, 0.2))
    for y in list(range(12, 47, 6)) + list(range(53, 88, 6)):
        parts.append('<line x1="40" y1="%d" x2="130" y2="%d" stroke="%s" stroke-width="0.8" opacity="0.5"/>' % (y, y, INK))
        off = 0 if (y // 6) % 2 else 5
        for x in range(45 + off, 130, 10):
            parts.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="0.6" opacity="0.35"/>' % (x, y - 6, x, y, INK))
    parts.append(_beam(36, 47, 134, 47, 4, dark))
    for x, y in ((44, 10), (126, 10), (44, 84), (126, 84)):
        parts.append('<rect x="%d" y="%d" width="7" height="7" fill="%s" stroke="%s" stroke-width="1"/>' % (x - 3.5, y - 3.5, dark, INK))
    if rng.random() < 0.5:
        parts.append(_flowers(rng, 85, 92, 10, rng.randint(3, 5)))
    return _svg(w, h, "".join(parts))


def yew(rng):
    w = h = 150
    parts = ['<circle cx="82" cy="84" r="62" fill="%s" opacity="0.3"/>' % SHADOW]
    # A churchyard yew, older than the church: a dark, dense dome of
    # needles, a little ragged at its edge, the red bark of the trunk
    # showing in a gap, and the red berries the birds have left.
    r = rng.uniform(56, 64)
    edge = []
    for k in range(28):
        a = k * 2 * math.pi / 28
        rr = r * rng.uniform(0.9, 1.04)
        edge.append((75 + math.cos(a) * rr, 75 + math.sin(a) * rr))
    parts.append('<path d="M%s Z" fill="%s" stroke="%s" stroke-width="1.3"/>' % (" L".join("%.1f,%.1f" % q for q in edge), YEW[1], INK))
    parts.append(_foliage(75, 75, r * 0.92, rng, YEW, YEW_LIGHT, n=70))
    if rng.random() < 0.5:
        a = rng.uniform(0, 2 * math.pi)
        x, y = 75 + math.cos(a) * r * 0.45, 75 + math.sin(a) * r * 0.45
        parts.append('<ellipse cx="%.1f" cy="%.1f" rx="9" ry="6" fill="%s" stroke="%s" stroke-width="1" transform="rotate(%.0f %.1f %.1f)"/>'
                     % (x, y, YEW_BARK, INK, math.degrees(a), x, y))
    for _ in range(rng.randint(6, 16)):
        a, d = rng.uniform(0, 2 * math.pi), rng.uniform(0, r * 0.85)
        parts.append('<circle cx="%.1f" cy="%.1f" r="1.6" fill="#c0302a"/>' % (75 + math.cos(a) * d, 75 + math.sin(a) * d))
    return _svg(w, h, "".join(parts))


def open_grave(rng):
    w, h = 110, 110
    body, light, dark = _wood(rng)
    parts = ['<rect x="22" y="18" width="40" height="86" fill="%s" opacity="0.2"/>' % SHADOW]
    # A grave dug and waiting: the pit, deeper and darker towards the bottom
    # of its north wall where the light does not reach, two planks across it
    # and the lowering ropes over them, the spoil heaped to one side and the
    # spade left standing in it.
    parts.append('<rect x="16" y="12" width="40" height="88" fill="%s" stroke="%s" stroke-width="1.4"/>' % (GRAVE_EARTH, INK))
    parts.append('<rect x="21" y="20" width="30" height="76" fill="%s"/>' % GRAVE_EARTH_DARK)
    parts.append('<rect x="21" y="20" width="30" height="20" fill="#1c140e" opacity="0.6"/>')
    for y in (36, 74):
        parts.append(_beam(10, y, 62, y, 6, light))
    if rng.random() < 0.6:
        for y in (44, 66):
            parts.append('<path d="M8,%d Q36,%d 64,%d" stroke="%s" stroke-width="2.2"/>' % (y, y + 4, y, ROPE))
    heap = []
    for k in range(18):
        a = k * 2 * math.pi / 18
        heap.append((84 + math.cos(a) * rng.uniform(15, 20), 56 + math.sin(a) * rng.uniform(34, 42)))
    parts.append('<path d="M%s Z" fill="%s" stroke="%s" stroke-width="1.2"/>' % (" L".join("%.1f,%.1f" % q for q in heap), GRAVE_EARTH, INK))
    parts.append('<path d="M74,30 Q84,22 94,30" stroke="#ffffff" stroke-width="1.4" opacity="0.25"/>')
    for _ in range(14):
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.7"/>'
                     % (rng.uniform(72, 96), rng.uniform(26, 88), rng.uniform(1.2, 3), rng.choice((GRAVE_EARTH_DARK, STONE_DARK))))
    sx, sy = rng.uniform(78, 90), rng.uniform(40, 70)
    parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="3"/>' % (sx, sy, sx + 14, sy - 22, dark))
    parts.append('<rect x="%.1f" y="%.1f" width="9" height="12" rx="2" fill="%s" stroke="%s" stroke-width="1"/>' % (sx - 4.5, sy - 2, STEEL, INK))
    return _svg(w, h, "".join(parts))


def coffin(rng):
    w, h = 64, 130
    body, light, dark = _wood(rng)
    parts = ['<path d="M28,10 L52,24 L48,124 L26,124 L14,24 Z" fill="%s" opacity="0.25"/>' % SHADOW]
    # A coffin on its bier, the head at the top: the six-sided box, its lid
    # with a raised moulding and a plate, the handles of the bier sticking
    # out at both ends; now and then the lid set aside, and a pall or a
    # wreath over the rest.
    for y in (14, 116):
        parts.append(_beam(4, y, 58, y, 4, dark))
    lid = '<path d="M22,6 L44,6 L52,30 L44,120 L22,120 L14,30 Z" fill="%s" stroke="%s" stroke-width="1.4"/>'
    open_ = rng.random() < 0.25
    if open_:
        parts.append(lid % (_shade_hex(body, -0.35), INK))
        parts.append('<path d="M25,12 L41,12 L47,31 L40,114 L26,114 L19,31 Z" fill="#2a1e16"/>')
        parts.append('<path d="M56,40 L62,40 L62,128 L56,128 Z" fill="%s" stroke="%s" stroke-width="1" transform="rotate(4 59 84)"/>' % (body, INK))
    else:
        parts.append(lid % (body, INK))
        parts.append('<path d="M25,12 L41,12 L47,31 L40,114 L26,114 L19,31 Z" stroke="%s" stroke-width="1" opacity="0.7"/>' % INK)
        parts.append('<path d="M23,8 L43,8 L50,30" stroke="#ffffff" stroke-width="1.2" opacity="0.35"/>')
        parts.append('<rect x="27" y="40" width="12" height="8" fill="%s" stroke="%s" stroke-width="0.8"/>' % (BRASS, INK))
        cover = rng.random()
        if cover < 0.35:
            parts.append('<path d="M14,58 L52,58 L47,100 L19,100 Z" fill="%s" stroke="%s" stroke-width="1"/>' % ("#2a2428", INK))
            parts.append('<path d="M33,62 L33,96 M22,74 L44,74" stroke="#e8dca8" stroke-width="2"/>')
        elif cover < 0.7:
            parts.append('<circle cx="33" cy="76" r="11" stroke="%s" stroke-width="5"/>' % LEAF_DARK)
            parts.append(_flowers(rng, 33, 76, 10, rng.randint(5, 8)))
    return _svg(w, h, "".join(parts))


# ------------------------------------------------------------------- the mine
#
# A mine's workings at battle scale, seen from above: the rails and the cart
# that runs on them, the shaft with its windlass, the timber that holds the
# roof up, what has been won and what it is washed in, the powder that wins
# it, and what was growing in the dark before anyone came. Added 2026-12-15
# (art version 18), with the scale bar.

ORES = [("#c9973a", "#f0cf72"), ("#b0693c", "#dc9a68"), ("#8f9aa0", "#d3dde0"), ("#34302f", "#6a6668")]
GEMS = [("#7a5aa8", "#b79ae0", "#e6dcf8"), ("#3f8f9c", "#83cdd4", "#dcf6f6"), ("#4f9a62", "#92d29c", "#e0f6e0")]
RAIL = "#6b6460"
RAIL_LIGHT = "#b4aca4"


def _ore_lump(rng, x, y, r, ore=None):
    """A broken lump of rock, with a fleck of metal in it if it has any."""
    out = [_rock(rng, x, y, r, rng.randint(5, 7), rng.choice((CAVE, CAVE_LIGHT, STONE_DARK)), INK, 0.9)]
    if ore:
        for _ in range(rng.randint(1, 3)):
            out.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s"/>'
                       % (x + rng.uniform(-r, r) * 0.45, y + rng.uniform(-r, r) * 0.45, r * rng.uniform(0.16, 0.32), ore[0]))
        out.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s"/>' % (x - r * 0.3, y - r * 0.3, max(0.7, r * 0.15), ore[1]))
    return "".join(out)


def mine_rails(rng):
    w, h = 70, 140
    parts = []
    # A length of track running top to bottom, two squares long and flush to
    # both ends so lengths laid end to end join up: sleepers bedded in the
    # ballast, some split or shifted, and the two rails spiked down to them.
    for _ in range(46):
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.6"/>'
                     % (rng.uniform(8, 62), rng.uniform(3, 137), rng.uniform(0.9, 2.4), rng.choice((CAVE, CAVE_LIGHT, STONE_DARK))))
    body, light, dark = _wood(rng)
    gone = rng.randrange(1, 6) if rng.random() < 0.35 else -1
    for k in range(7):
        y = 10 + k * 20
        if k == gone:
            continue
        t = rng.uniform(-2.2, 2.2)
        x0, x1 = 9 + rng.uniform(-2, 2), 61 + rng.uniform(-2, 2)
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="10" opacity="0.2" stroke-linecap="butt"/>'
                     % (x0 + 2, y - t + 2.5, x1 + 2, y + t + 2.5, SHADOW))
        parts.append(_beam(x0, y - t, x1, y + t, 8, rng.choice((body, dark, _shade_hex(body, -0.1)))))
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.8" opacity="0.6"/>'
                     % (x0 + 3, y - t + rng.uniform(-2, 2), x1 - rng.uniform(4, 22), y + t * 0.6, dark))
    for x in (21, 49):
        parts.append('<line x1="%d" y1="0" x2="%d" y2="140" stroke="%s" stroke-width="6.4" stroke-linecap="butt"/>' % (x, x, INK))
        parts.append('<line x1="%d" y1="0" x2="%d" y2="140" stroke="%s" stroke-width="4.2" stroke-linecap="butt"/>' % (x, x, RAIL))
        parts.append('<line x1="%.1f" y1="0" x2="%.1f" y2="140" stroke="%s" stroke-width="1.5" stroke-linecap="butt"/>' % (x - 0.7, x - 0.7, RAIL_LIGHT))
        for k in range(7):
            if k != gone:
                for s in (-5, 5):
                    parts.append('<circle cx="%d" cy="%d" r="1.3" fill="%s"/>' % (x + s, 10 + k * 20, INK))
    # No margin: the pad every other symbol has would leave a gap at the join.
    return _svg(w, h, "".join(parts), pad=0)


def mine_cart(rng):
    w, h = 62, 92
    body, light, dark = _wood(rng)
    iron = rng.random() < 0.4
    side = RAIL if iron else body
    parts = ['<rect x="12" y="12" width="48" height="76" rx="3" fill="%s" opacity="0.28"/>' % SHADOW]
    # An ore cart, its wheels a rail's width apart under it: a deep tub
    # tapering in towards the floor, strapped with iron, a coupling at each
    # end, heaped with ore or coal or standing empty.
    for y in (24, 68):
        for x in (10, 52):
            parts.append('<rect x="%.1f" y="%d" width="6" height="16" rx="2" fill="%s" stroke="%s" stroke-width="1"/>' % (x - 3, y - 8, IRON, INK))
    for y in (3, 85):
        parts.append('<rect x="27" y="%d" width="8" height="6" rx="2" fill="%s" stroke="%s" stroke-width="1"/>' % (y, IRON, INK))
    parts.append('<rect x="10" y="8" width="42" height="76" rx="2" fill="%s" stroke="%s" stroke-width="1.5"/>' % (side, INK))
    parts.append('<path d="M10,8 L52,8 L46,16 L16,16 L16,76 L10,84 Z" fill="#ffffff" opacity="0.2"/>')
    parts.append('<rect x="16" y="15" width="30" height="62" fill="%s" stroke="%s" stroke-width="1.1"/>' % (_shade_hex(side, -0.45), INK))
    load = rng.choice(("ore", "ore", "coal", "empty"))
    if load == "empty":
        for x in (23.5, 31, 38.5):
            parts.append('<line x1="%.1f" y1="16" x2="%.1f" y2="76" stroke="%s" stroke-width="0.9" opacity="0.7"/>' % (x, x, INK))
        parts.append('<rect x="16" y="15" width="30" height="9" fill="#000000" opacity="0.3"/>')
        for _ in range(4):
            parts.append(_ore_lump(rng, rng.uniform(20, 42), rng.uniform(40, 72), rng.uniform(1.8, 3)))
    else:
        ore = ORES[3] if load == "coal" else rng.choice(ORES[:3])
        # A bed of broken rock under the lumps, so no floor shows between them.
        parts.append('<rect x="17" y="17" width="28" height="59" rx="4" fill="%s"/>' % (COAL if load == "coal" else CAVE_DARK))
        for _ in range(64):
            parts.append(_ore_lump(rng, rng.uniform(19, 43), rng.uniform(18, 74), rng.uniform(3.2, 5.2), ore if rng.random() < 0.7 else None))
        for _ in range(7):
            parts.append(_ore_lump(rng, rng.uniform(25, 37), rng.uniform(28, 64), rng.uniform(4.5, 6.5), ore))
    for y in (26, 66):
        parts.append('<path d="M10,%d L16,%d M46,%d L52,%d" stroke="%s" stroke-width="3.4" stroke-linecap="butt"/>' % (y, y, y, y, IRON))
    for x in (13, 49):
        for y in (12, 46, 80):
            parts.append('<circle cx="%d" cy="%d" r="1.1" fill="%s"/>' % (x, y, INK))
    return _svg(w, h, "".join(parts))


def windlass(rng):
    w, h = 130, 118
    body, light, dark = _wood(rng)
    parts = ['<rect x="22" y="20" width="92" height="92" rx="4" fill="%s" opacity="0.25"/>' % SHADOW]
    # The head of a shaft: a collar of squared timber round a black drop, the
    # ladder going down one side of it, and the windlass across the middle
    # with the rope running down to a bucket.
    for k, c in enumerate((body, light, body, dark)):
        a = [(16, 22, 106, 22), (100, 16, 100, 106), (106, 100, 16, 100), (22, 106, 22, 16)][k]
        parts.append(_beam(*(a + (11, c))))
    parts.append('<rect x="28" y="28" width="66" height="66" fill="#15100d" stroke="%s" stroke-width="1.4"/>' % INK)
    parts.append('<path d="M28,28 L94,28 L84,38 L38,38 L38,84 L28,94 Z" fill="%s" opacity="0.55"/>' % CAVE_DARK)
    parts.append('<path d="M94,28 L94,94 L28,94 L38,84 L84,84 L84,38 Z" fill="%s" opacity="0.7"/>' % CAVE)
    # The ladder narrows as it goes down, which is all that says it is deep.
    lx = rng.choice((35, 75))
    parts.append('<path d="M%d,94 L%d,72 M%d,94 L%d,72" stroke="%s" stroke-width="2.6"/>' % (lx, lx + 3, lx + 13, lx + 10, light))
    for k in range(4):
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2"/>'
                     % (lx + k * 0.9, 91 - k * 5.6, lx + 13 - k * 0.9, 91 - k * 5.6, light))
    for x in (13, 109):
        parts.append('<rect x="%.1f" y="50" width="10" height="22" fill="%s" stroke="%s" stroke-width="1.2"/>' % (x - 1, dark, INK))
    parts.append(_beam(8, 61, 120, 61, 9, body))
    parts.append('<line x1="9" y1="58.4" x2="119" y2="58.4" stroke="%s" stroke-width="1.6" opacity="0.8"/>' % light)
    turns = rng.randint(6, 10)
    for k in range(turns):
        x = 61 - turns * 1.9 + k * 3.8
        parts.append('<line x1="%.1f" y1="55.5" x2="%.1f" y2="66.5" stroke="%s" stroke-width="3"/>' % (x, x + 1.4, ROPE))
        parts.append('<line x1="%.1f" y1="55.5" x2="%.1f" y2="66.5" stroke="%s" stroke-width="0.7"/>' % (x + 1.9, x + 3.3, INK_SOFT))
    s = rng.choice((-1, 1))
    parts.append('<path d="M120,61 L124,61 L124,%d L128,%d" stroke="%s" stroke-width="3.6"/>' % (61 + s * 16, 61 + s * 16, INK))
    parts.append('<path d="M120,61 L124,61 L124,%d L128,%d" stroke="%s" stroke-width="2"/>' % (61 + s * 16, 61 + s * 16, RAIL_LIGHT))
    if rng.random() < 0.6:
        parts.append('<circle cx="61" cy="78" r="8.5" fill="%s" stroke="%s" stroke-width="1.3"/>' % (body, INK))
        parts.append('<circle cx="61" cy="78" r="5.8" fill="%s"/>' % _shade_hex(dark, -0.4))
        parts.append('<path d="M61,66 L61,72 M53,78 Q61,68 69,78" stroke="%s" stroke-width="1.6"/>' % ROPE)
    return _svg(w, h, "".join(parts))


def ore_heap(rng):
    w, h = 104, 96
    ore = rng.choice(ORES)
    parts = ['<ellipse cx="56" cy="54" rx="46" ry="39" fill="%s" opacity="0.3"/>' % SHADOW]
    # Ore tipped in a heap, the big lumps rolled to the foot of it and the
    # small stuff on top; the flecks say what it is being dug for.
    parts.append('<ellipse cx="50" cy="47" rx="39" ry="33" fill="%s"/>' % CAVE_DARK)
    lumps = []
    for _ in range(170):
        a, d = rng.uniform(0, 2 * math.pi), rng.random() ** 0.6
        lumps.append((d, 50 + math.cos(a) * d * 40, 47 + math.sin(a) * d * 34))
    for d, x, y in sorted(lumps, reverse=True):
        parts.append(_ore_lump(rng, x, y, 3.4 + d * rng.uniform(1.5, 5.0), ore if rng.random() < 0.6 else None))
    # The side away from the light.
    parts.append('<path d="M88,34 Q94,74 44,80 Q74,66 88,34 Z" fill="%s" opacity="0.25"/>' % SHADOW)
    if rng.random() < 0.5:
        parts.append('<line x1="30" y1="76" x2="72" y2="34" stroke="%s" stroke-width="5"/>' % INK)
        parts.append('<line x1="30" y1="76" x2="72" y2="34" stroke="%s" stroke-width="3"/>' % WOOD_LIGHT)
        parts.append('<path d="M58,24 Q73,27 82,46 Q73,36 66,34 Z" fill="%s" stroke="%s" stroke-width="1.2"/>' % (STEEL_LIGHT, INK))
    return _svg(w, h, "".join(parts))


def timber_set(rng):
    w, h = 146, 52
    body, light, dark = _wood(rng)
    parts = ['<rect x="8" y="20" width="136" height="26" fill="%s" opacity="0.28"/>' % SHADOW]
    # One set of a level's timbering, two squares across: a cap beam over the
    # way through on a prop at each side, wedged tight with offcuts, boards
    # laid behind it against the roof.
    for k in range(rng.randint(4, 6)):
        x = 22 + k * 19 + rng.uniform(-3, 3)
        ln = rng.uniform(10, 18)
        parts.append(_beam(x, 26 - ln, x + rng.uniform(-1.5, 1.5), 26 + ln * 0.9, 10, rng.choice((dark, _shade_hex(body, -0.15)))))
    parts.append(_beam(2, 26, 144, 26, 16, body))
    parts.append('<line x1="3" y1="19.5" x2="143" y2="19.5" stroke="%s" stroke-width="2" opacity="0.8"/>' % light)
    for _ in range(5):
        x, y = rng.uniform(22, 80), rng.uniform(22, 32)
        parts.append('<path d="M%.1f,%.1f q%.1f,%.1f %.1f,0" stroke="%s" stroke-width="0.9" opacity="0.7"/>'
                     % (x, y, rng.uniform(10, 20), rng.uniform(-2, 2), rng.uniform(24, 46), dark))
    if rng.random() < 0.35:
        x = rng.uniform(58, 84)
        parts.append('<path d="M%.1f,18 l4,6 l-5,5 l4,6" stroke="%s" stroke-width="1.7"/>' % (x, INK))
    for x in (13, 133):
        parts.append('<circle cx="%d" cy="26" r="11.5" fill="%s" stroke="%s" stroke-width="1.4"/>' % (x, light, INK))
        for r in (8, 5, 2.2):
            parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" stroke="%s" stroke-width="0.8" opacity="0.75"/>'
                         % (x + rng.uniform(-0.6, 0.6), 26 + rng.uniform(-0.6, 0.6), r, dark))
        parts.append('<path d="M%d,12 l8,0 l-2,5 l-4,0 Z" fill="%s" stroke="%s" stroke-width="0.9"/>' % (x - 4, body, INK))
    return _svg(w, h, "".join(parts))


def sluice(rng):
    w, h = 58, 164
    body, light, dark = _wood(rng)
    parts = ['<rect x="12" y="10" width="42" height="150" fill="%s" opacity="0.25"/>' % SHADOW]
    # A sluice box, the head at the top: a long trough on trestles, water
    # running down it over the riffles, the gold caught behind each one, and
    # the hopper where the dirt goes in.
    for y in (58, 136):
        parts.append(_beam(2, y, 56, y, 6, dark))
    parts.append('<rect x="11" y="32" width="36" height="128" fill="%s" stroke="%s" stroke-width="1.4"/>' % (body, INK))
    parts.append('<rect x="17" y="34" width="24" height="126" fill="%s" stroke="%s" stroke-width="1"/>' % (RIVER, INK))
    for k in range(9):
        y = 48 + k * 12.4
        parts.append('<path d="M18,%.1f Q29,%.1f 40,%.1f" stroke="%s" stroke-width="2.2" opacity="0.7"/>' % (y + 4.5, y + 7.5, y + 4.5, SEA_FOAM))
        for _ in range(rng.randint(0, 4)):
            parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.4"/>'
                         % (rng.uniform(20, 38), y - rng.uniform(3, 4.4), rng.uniform(0.9, 1.7), ORES[0][1], INK_SOFT))
        parts.append(_beam(17, y, 41, y, 2.6, light))
    parts.append('<line x1="13.2" y1="33" x2="13.2" y2="159" stroke="%s" stroke-width="1.6" opacity="0.8"/>' % light)
    parts.append('<path d="M4,4 L54,4 L47,40 L11,40 Z" fill="%s" stroke="%s" stroke-width="1.4"/>' % (body, INK))
    parts.append('<path d="M10,9 L48,9 L43,35 L15,35 Z" fill="%s" stroke="%s" stroke-width="1"/>' % (SOIL_DARK, INK))
    for _ in range(20):
        t = rng.random()
        parts.append(_ore_lump(rng, 29 + rng.uniform(-16, 16) * (1 - t * 0.25), 12 + t * 20, rng.uniform(1.6, 3.4)))
    parts.append('<path d="M22,36 Q29,30 36,36 L36,46 L22,46 Z" fill="%s" opacity="0.85"/>' % RIVER)
    return _svg(w, h, "".join(parts))


def powder_kegs(rng):
    w, h = 92, 88
    parts = []
    # Blasting powder kept away from the lamps: small kegs on end, one on its
    # side with the bung out and its powder run across the floor, and a coil
    # of slow match on top of the pile.
    spots = [(26, 28), (54, 22), (40, 52)]
    for x, y in spots:
        parts.append('<circle cx="%d" cy="%d" r="17" fill="%s" opacity="0.28"/>' % (x + 4, y + 5, SHADOW))
    if rng.random() < 0.6:
        pts = ["%.1f,%.1f" % (34 + t * 4 + rng.uniform(-1, 1), 74 - t * 0.3 + rng.uniform(-2.5, 2.5)) for t in range(0, 14, 2)]
        parts.append('<polyline points="%s" stroke="%s" stroke-width="3.6" opacity="0.9"/>' % (" ".join(pts), COAL))
        for _ in range(26):
            parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s"/>' % (rng.gauss(74, 6), rng.gauss(72, 5), rng.uniform(0.5, 1.3), COAL))
    for x, y in spots:
        body, light, dark = _wood(rng)
        parts.append('<circle cx="%d" cy="%d" r="16" fill="%s" stroke="%s" stroke-width="1.4"/>' % (x, y, body, INK))
        parts.append('<circle cx="%d" cy="%d" r="13" stroke="%s" stroke-width="2.4"/>' % (x, y, COPPER))
        for d in (-7, -2.5, 2, 6.5):
            e = math.sqrt(max(0, 11 ** 2 - d * d))
            parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.9" opacity="0.7"/>' % (x + d, y - e, x + d, y + e, dark))
        parts.append('<path d="M%.1f,%.1f A13,13 0 0 1 %.1f,%.1f" stroke="%s" stroke-width="1.5"/>' % (x - 12.4, y - 4, x - 1, y - 13, COPPER_LIGHT))
        # A red cross daubed on the head: the one warning everyone can read.
        parts.append('<path d="M%.1f,%.1f l9,9 M%.1f,%.1f l-9,9" stroke="#b0372c" stroke-width="2.6" opacity="0.85"/>' % (x - 4.5, y - 4.5, x + 4.5, y - 4.5))
    body, light, dark = _wood(rng)
    parts.append('<g transform="rotate(%.0f 22 70)">' % rng.uniform(-18, 18))
    parts.append('<path d="M6,60 Q22,55 38,60 L38,80 Q22,85 6,80 Z" fill="%s" stroke="%s" stroke-width="1.4"/>' % (body, INK))
    for y in (64, 69, 74):
        parts.append('<line x1="7" y1="%d" x2="37" y2="%d" stroke="%s" stroke-width="0.9" opacity="0.7"/>' % (y, y, dark))
    for x in (11, 33):
        parts.append('<line x1="%d" y1="59" x2="%d" y2="81" stroke="%s" stroke-width="2.6"/>' % (x, x, COPPER))
    parts.append('<circle cx="22" cy="69" r="2.4" fill="%s" stroke="%s" stroke-width="0.8"/></g>' % (COAL, INK))
    if rng.random() < 0.6:
        x, y = spots[rng.randrange(2)]
        parts.append(_rope_ring(x, y, 8, rng, 3, 2.2))
    return _svg(w, h, "".join(parts))


def crystals(rng):
    w, h = 100, 100
    deep, mid, pale = rng.choice(GEMS)
    parts = ['<ellipse cx="54" cy="56" rx="40" ry="36" fill="%s" opacity="0.28"/>' % SHADOW]
    # A cluster growing out of the floor, seen from above: prisms leaning out
    # from the middle every way, each two faces and a point, the face towards
    # the light pale and the other deep; the ones in the middle stand nearly
    # upright and are short.
    for _ in range(12):
        a = rng.uniform(0, 2 * math.pi)
        parts.append(_rock(rng, 50 + math.cos(a) * rng.uniform(18, 34), 50 + math.sin(a) * rng.uniform(16, 30),
                           rng.uniform(5, 9), None, rng.choice((CAVE, CAVE_LIGHT, CAVE_DARK)), INK, 1.0))
    shards = []
    for k in range(13):
        shards.append((k * 2 * math.pi / 13 + rng.uniform(-0.2, 0.2), rng.uniform(26, 45), rng.uniform(5, 8)))
    for k in range(7):
        shards.append((k * 2 * math.pi / 7 + rng.uniform(-0.3, 0.3), rng.uniform(13, 22), rng.uniform(5, 7.5)))
    for a, ln, wd in shards:
        ca, sa = math.cos(a), math.sin(a)
        nx, ny = -sa, ca
        bx, by = 50 + ca * 3, 50 + sa * 3
        sx, sy = 50 + ca * ln * 0.74, 50 + sa * ln * 0.74
        tip = (50 + ca * ln, 50 + sa * ln)
        left = [(bx + nx * wd * 0.6, by + ny * wd * 0.6), (sx + nx * wd, sy + ny * wd), tip, (sx, sy), (bx, by)]
        right = [(bx - nx * wd * 0.6, by - ny * wd * 0.6), (sx - nx * wd, sy - ny * wd), tip, (sx, sy), (bx, by)]
        lit = nx * -0.6 + ny * -0.8 > 0
        parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="1"/>' % (_pts(left), pale if lit else deep, INK))
        parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="1"/>' % (_pts(right), deep if lit else pale, INK))
        parts.append('<polygon points="%s" fill="%s" opacity="0.55"/>' % (_pts(left), mid))
    for _ in range(3):
        x, y = rng.uniform(34, 66), rng.uniform(30, 60)
        parts.append('<path d="M%.1f,%.1f l0,8 M%.1f,%.1f l8,0" stroke="#ffffff" stroke-width="1.2" opacity="0.9"/>' % (x, y - 4, x - 4, y))
    return _svg(w, h, "".join(parts))


# ---------------------------------------------------------------- shipyard
#
# Seen from above, at five feet to seventy pixels: what is being built in the
# yard and how, and what stands on the deck of the one already afloat. Added
# 2026-12-16 (art version 19), with the legend.

BRASS_LIGHT = "#ecd08a"
GUN_IRON = "#46464a"
GUN_LIGHT = "#8c8c90"
PITCH = "#241e1a"
PITCH_SHINE = "#6e6258"
SAWDUST = "#dcbd88"


def ship_ribs(rng):
    w, h = 132, 290
    parts = []
    body, light, dark = _wood(rng)
    # A hull on the slip before her planks go on, bow at the top: keel and
    # keelson down the middle, the ribs springing from it in pairs, and the
    # blocks and shores that hold her up. Bare ground shows between the ribs.
    n = 13
    planked = rng.choice((0, 3, 5))

    def half(t):
        # Fine at the bow, full amidships, drawn in a little at the stern.
        return 58 * (math.sin(math.pi * min(1.0, 0.04 + t * 0.62)) ** 0.75) * (1 - 0.28 * max(0.0, t - 0.65) / 0.35)

    def outline(inset, y0=10, y1=276):
        left, right = [], []
        for k in range(25):
            t = k / 24
            y = y0 + (y1 - y0) * t
            d = max(0.0, half(t) - inset)
            left.append((66 - d, y))
            right.append((66 + d, y))
        return left, right

    left, right = outline(0)
    parts.append('<polygon points="%s" fill="%s" opacity="0.22" transform="translate(5 6)"/>' % (_pts(left + right[::-1]), SHADOW))
    for k in range(4):
        y = 52 + k * 60 + rng.uniform(-6, 6)
        d = half((y - 10) / 266)
        for s in (-1, 1):
            x0 = 66 + s * (d - 2)
            parts.append(_beam(x0, y, min(130, max(2, x0 + s * 22)), y + rng.uniform(-5, 5), 4.5, dark))
    for k in range(n):
        t = (k + 0.7) / n
        y = 10 + 266 * t
        d = half(t)
        c = rng.choice((body, light, _shade_hex(body, -0.1)))
        for s in (-1, 1):
            # A rib seen from over it: it runs out from the keel and up, so
            # its head is nearer and is drawn the heavier end.
            path = "M66,%.1f Q%.1f,%.1f %.1f,%.1f" % (y, 66 + s * d * 0.6, y - 1.5, 66 + s * d, y - 6)
            parts.append('<path d="%s" stroke="%s" stroke-width="8.6" stroke-linecap="butt"/>' % (path, INK))
            parts.append('<path d="%s" stroke="%s" stroke-width="6.4" stroke-linecap="butt"/>' % (path, c))
            parts.append('<path d="%s" stroke="%s" stroke-width="1.4" opacity="0.75" transform="translate(0 -1.8)"/>' % (path, _shade_hex(light, 0.12)))
            parts.append('<rect x="%.1f" y="%.1f" width="5" height="9" rx="1" fill="%s" stroke="%s" stroke-width="1"/>'
                         % (66 + s * d - 2.5, y - 10.5, light, INK))
    # The wales: a light batten round the rib heads that keeps them in line,
    # and the first strakes of planking where the shipwrights have begun.
    for j in range(planked):
        a, b = outline(j * 5.2 + 2)
        for side in (a, b):
            run = side[int(3 + j * 1.6):int(22 - j * 0.8)]
            parts.append('<polyline points="%s" stroke="%s" stroke-width="5.4" stroke-linecap="butt"/>' % (_pts(run), INK))
            parts.append('<polyline points="%s" stroke="%s" stroke-width="3.9" stroke-linecap="butt"/>' % (_pts(run), light if j % 2 else body))
    if not planked:
        for side in outline(1):
            parts.append('<polyline points="%s" stroke="%s" stroke-width="3.6"/>' % (_pts(side), INK))
            parts.append('<polyline points="%s" stroke="%s" stroke-width="2"/>' % (_pts(side), light))
    parts.append(_beam(66, 8, 66, 284, 10, dark))
    parts.append(_beam(66, 18, 66, 278, 4.5, light))
    for k in range(n):
        parts.append('<circle cx="66" cy="%.1f" r="1.3" fill="%s"/>' % (10 + 266 * (k + 0.7) / n, INK))
    # The stem at the bow, the transom across the stern.
    parts.append('<path d="M59,24 Q62,8 66,3 Q70,8 73,24 Z" fill="%s" stroke="%s" stroke-width="1.5"/>' % (body, INK))
    d = half(1.0)
    parts.append(_beam(66 - d, 275, 66 + d, 275, 7, body))
    return _svg(w, h, "".join(parts))


def ship_mast(rng):
    w, h = 270, 96
    body, light, dark = _wood(rng)
    canvas = rng.choice(CANVAS[:3])
    parts = ['<path d="M14,56 Q135,74 256,56 L250,68 Q135,84 20,68 Z" fill="%s" opacity="0.25"/>' % SHADOW]
    # A mast from overhead: the round of it coming up through its collar on
    # the deck, the yard slung across in front with the sail furled along it
    # under its gaskets, and the stays running out to the rails.
    for x in (6, 264):
        for dy in (-40, -28):
            parts.append('<line x1="135" y1="46" x2="%d" y2="%d" stroke="%s" stroke-width="2.2"/>' % (x, 48 + dy, INK_SOFT))
            parts.append('<line x1="135" y1="46" x2="%d" y2="%d" stroke="%s" stroke-width="1.1"/>' % (x, 48 + dy, HEMP))
    parts.append('<circle cx="135" cy="42" r="25" fill="%s" stroke="%s" stroke-width="1.5"/>' % (dark, INK))
    for k in range(8):
        a = k * math.pi / 4 + 0.2
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="4.4"/>'
                     % (135 + math.cos(a) * 19, 42 + math.sin(a) * 19, 135 + math.cos(a) * 24, 42 + math.sin(a) * 24, light))
    # The yard, thick in the slings and tapering to its arms.
    parts.append('<path d="M6,57 Q135,47 264,57 L264,62 Q135,71 6,62 Z" fill="%s" stroke="%s" stroke-width="1.4"/>' % (body, INK))
    # The furled sail: a long lumpy roll, bagged out between the gaskets.
    ties = 11
    edge_a, edge_b = [], []
    for k in range(ties):
        x0, x1 = 22 + k * 226 / ties, 22 + (k + 1) * 226 / ties
        fat = 6 + 5 * math.sin(math.pi * (k + 0.5) / ties) + rng.uniform(-0.8, 1.8)
        edge_a.append("Q%.1f,%.1f %.1f,62" % ((x0 + x1) / 2, 66 - fat * 1.7, x1))
        edge_b.insert(0, "Q%.1f,%.1f %.1f,70" % ((x0 + x1) / 2, 69 + fat * 1.5, x0))
    parts.append('<path d="M22,62 %s L248,70 %s Z" fill="%s" stroke="%s" stroke-width="1.4"/>'
                 % (" ".join(edge_a), " ".join(edge_b), canvas, INK))
    for k in range(34):
        x, ln = rng.uniform(26, 222), rng.uniform(9, 22)
        y = rng.uniform(62, 74)
        parts.append('<path d="M%.1f,%.1f q%.1f,%.1f %.1f,0" stroke="%s" stroke-width="0.9" opacity="0.6"/>'
                     % (x, y, ln / 2, rng.uniform(-2, 2), ln, _shade_hex(canvas, -0.32)))
    for k in range(1, ties):
        x = 22 + k * 226 / ties
        parts.append('<path d="M%.1f,54 Q%.1f,64 %.1f,76" stroke="%s" stroke-width="3.6"/>' % (x, x + 2.5, x, INK))
        parts.append('<path d="M%.1f,54 Q%.1f,64 %.1f,76" stroke="%s" stroke-width="2.1"/>' % (x, x + 2.5, x, HEMP))
    # The mast itself, hooped with iron, its grain in rings.
    parts.append('<circle cx="135" cy="42" r="16" fill="%s" stroke="%s" stroke-width="1.6"/>' % (body, INK))
    parts.append('<circle cx="135" cy="42" r="13.6" stroke="%s" stroke-width="2"/>' % IRON)
    for r in (9.6, 6.2, 3):
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" stroke="%s" stroke-width="1" opacity="0.8"/>'
                     % (135 + rng.uniform(-0.8, 0.8), 42 + rng.uniform(-0.8, 0.8), r, dark))
    parts.append('<path d="M124,32 A15,15 0 0 1 138,27" stroke="%s" stroke-width="2" opacity="0.9"/>' % light)
    return _svg(w, h, "".join(parts))


def ships_wheel(rng):
    w, h = 88, 98
    body, light, dark = _wood(rng)
    metal = rng.random() < 0.6
    hub, shine = (BRASS, BRASS_LIGHT) if metal else (IRON, STEEL_LIGHT)
    parts = ['<circle cx="48" cy="48" r="34" fill="%s" opacity="0.22"/>' % SHADOW]
    # The helm, tipped back towards the eye so it can be read for what it is:
    # from dead overhead a ship's wheel is a plank on edge. The pedestal and
    # the grating the helmsman stands on are square below it.
    parts.append('<rect x="18" y="72" width="52" height="22" rx="2" fill="%s" stroke="%s" stroke-width="1.4"/>' % (dark, INK))
    for k in range(1, 6):
        parts.append('<line x1="%.1f" y1="74" x2="%.1f" y2="92" stroke="%s" stroke-width="2.6"/>' % (18 + k * 8.7, 18 + k * 8.7, _shade_hex(dark, -0.45)))
    parts.append('<line x1="20" y1="83" x2="68" y2="83" stroke="%s" stroke-width="2.4"/>' % dark)
    parts.append('<rect x="34" y="40" width="20" height="38" rx="2" fill="%s" stroke="%s" stroke-width="1.4"/>' % (_shade_hex(body, -0.2), INK))
    spokes = rng.choice((8, 8, 10))
    turn = rng.uniform(0, 2 * math.pi / spokes)
    for k in range(spokes):
        a = turn + k * 2 * math.pi / spokes
        ca, sa = math.cos(a), math.sin(a)
        for colour, width in ((INK, 6.2), (body, 4)):
            parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%.1f"/>'
                         % (44 + ca * 8, 42 + sa * 8, 44 + ca * 36, 42 + sa * 36, colour, width))
        # The handle swells past the rim.
        parts.append('<ellipse cx="%.1f" cy="%.1f" rx="5" ry="2.7" transform="rotate(%.1f %.1f %.1f)" fill="%s" stroke="%s" stroke-width="1"/>'
                     % (44 + ca * 35.5, 42 + sa * 35.5, math.degrees(a), 44 + ca * 35.5, 42 + sa * 35.5, light, INK))
    parts.append('<circle cx="44" cy="42" r="25" stroke="%s" stroke-width="9.4"/>' % INK)
    parts.append('<circle cx="44" cy="42" r="25" stroke="%s" stroke-width="7"/>' % body)
    parts.append('<circle cx="44" cy="42" r="25" stroke="%s" stroke-width="1.5"/>' % hub)
    parts.append('<path d="M20.5,33 A25,25 0 0 1 35,18.6" stroke="%s" stroke-width="2.2" opacity="0.9"/>' % light)
    for k in range(spokes):
        a = turn + (k + 0.5) * 2 * math.pi / spokes
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.9" opacity="0.8"/>'
                     % (44 + math.cos(a) * 21.6, 42 + math.sin(a) * 21.6, 44 + math.cos(a) * 28.4, 42 + math.sin(a) * 28.4, INK))
    parts.append('<circle cx="44" cy="42" r="9" fill="%s" stroke="%s" stroke-width="1.5"/>' % (body, INK))
    parts.append('<circle cx="44" cy="42" r="5.4" fill="%s" stroke="%s" stroke-width="1"/>' % (hub, INK))
    parts.append('<circle cx="42.4" cy="40.4" r="1.7" fill="%s"/>' % shine)
    return _svg(w, h, "".join(parts))


def deck_gun(rng):
    w, h = 74, 136
    body, light, dark = _wood(rng)
    bronze = rng.random() > 0.6
    metal, shine = ("#9a7436", "#d8b468") if bronze else (GUN_IRON, GUN_LIGHT)
    parts = ['<path d="M16,44 h48 v86 h-48 Z" fill="%s" opacity="0.28"/>' % SHADOW]
    # A gun on its truck carriage, run out, the muzzle at the top: two cheeks
    # on four small wheels, the barrel between them, the breeching rope round
    # the knob, and shot and a rammer to hand.
    for y in (56, 106):
        parts.append('<rect x="8" y="%d" width="50" height="6" fill="%s" stroke="%s" stroke-width="1"/>' % (y + 5, IRON, INK))
        for x in (5, 52):
            parts.append(_wheel(x + 4.5, y + 8, 9, 17, dark))
    parts.append('<path d="M16,48 L27,44 L27,122 L16,124 Z" fill="%s" stroke="%s" stroke-width="1.4"/>' % (body, INK))
    parts.append('<path d="M50,48 L39,44 L39,122 L50,124 Z" fill="%s" stroke="%s" stroke-width="1.4"/>' % (body, INK))
    for y in (82, 98, 112):
        for x in (17, 40):
            parts.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="1.4" opacity="0.8"/>' % (x, y, x + 9, y, dark))
    parts.append('<rect x="27" y="108" width="12" height="10" fill="%s" stroke="%s" stroke-width="1"/>' % (light, INK))
    # The barrel: muzzle swell, reinforce rings, breech and its knob.
    parts.append('<path d="M25,8 Q33,4 41,8 L40,18 L42,58 L45,96 Q45,108 33,110 Q21,108 21,96 L24,58 L26,18 Z" '
                 'fill="%s" stroke="%s" stroke-width="1.6"/>' % (metal, INK))
    parts.append('<path d="M29.5,14 L28,58 L26,98" stroke="%s" stroke-width="2.6" opacity="0.85"/>' % shine)
    parts.append('<path d="M39.6,20 L42.4,96 Q42,104 37,107" stroke="#000000" stroke-width="3" opacity="0.28"/>')
    for y, half in ((17, 7.6), (40, 8.8), (60, 9.8), (88, 12)):
        parts.append('<line x1="%.1f" y1="%d" x2="%.1f" y2="%d" stroke="%s" stroke-width="3.6" stroke-linecap="butt"/>' % (33 - half, y, 33 + half, y, INK))
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.4" stroke-linecap="butt"/>'
                     % (33 - half + 1, y - 0.3, 33 + half - 1, y - 0.3, shine))
    parts.append('<rect x="14" y="66" width="38" height="5.4" rx="2" fill="%s" stroke="%s" stroke-width="1.1"/>' % (metal, INK))
    parts.append('<ellipse cx="33" cy="7.6" rx="6" ry="2.6" fill="#0e0c0b" stroke="%s" stroke-width="1"/>' % INK)
    parts.append('<circle cx="33" cy="96" r="1.6" fill="#0e0c0b"/>')
    rope = "M8,78 Q4,124 33,118 Q62,124 58,78"
    parts.append('<path d="%s" stroke="%s" stroke-width="4.2"/>' % (rope, INK))
    parts.append('<path d="%s" stroke="%s" stroke-width="2.7"/>' % (rope, HEMP))
    parts.append('<circle cx="33" cy="115" r="4.6" fill="%s" stroke="%s" stroke-width="1.3"/>' % (metal, INK))
    extra = rng.randrange(3)
    if extra == 0:
        for x, y in ((64, 30), (70, 38), (62, 40)):
            parts.append('<circle cx="%d" cy="%d" r="4.4" fill="%s" stroke="%s" stroke-width="1.1"/>' % (x - 1, y, GUN_IRON, INK))
            parts.append('<circle cx="%.1f" cy="%.1f" r="1.2" fill="%s"/>' % (x - 2.4, y - 1.4, GUN_LIGHT))
    elif extra == 1:
        parts.append(_beam(66, 22, 69, 126, 2.8, light))
        parts.append('<rect x="61.5" y="14" width="8.5" height="15" rx="3" fill="%s" stroke="%s" stroke-width="1.1"/>' % (CANVAS[0], INK))
    return _svg(w, h, "".join(parts))


def cargo_hatch(rng):
    w, h = 142, 142
    body, light, dark = _wood(rng)
    parts = ['<rect x="10" y="12" width="130" height="128" rx="2" fill="%s" opacity="0.28"/>' % SHADOW]
    # A hatch in the deck, two squares each way: the coaming round it, and
    # over the hold either a grating, or the grating with a corner lifted
    # off and a ladder going down.
    parts.append('<rect x="3" y="3" width="136" height="136" rx="2" fill="%s" stroke="%s" stroke-width="1.6"/>' % (body, INK))
    parts.append('<path d="M3,3 H139 L127,15 H15 V127 L3,139 Z" fill="#ffffff" opacity="0.2"/>')
    parts.append('<path d="M139,3 V139 H3 L15,127 H127 V15 Z" fill="#000000" opacity="0.16"/>')
    for a, b, c, d in ((3, 3, 15, 15), (139, 3, 127, 15), (3, 139, 15, 127), (139, 139, 127, 127)):
        parts.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="1.1"/>' % (a, b, c, d, INK))
    for x in (9, 133):
        for y in (9, 71, 133):
            parts.append('<circle cx="%d" cy="%d" r="2" fill="%s" stroke="%s" stroke-width="0.6"/>' % (x, y, IRON, INK))
    parts.append('<rect x="15" y="15" width="112" height="112" fill="#17120e" stroke="%s" stroke-width="1.5"/>' % INK)
    open_at = rng.choice((None, (0, 0), (1, 0), None))
    for qx in (0, 1):
        for qy in (0, 1):
            x0, y0 = 16 + qx * 55.5, 16 + qy * 55.5
            if open_at == (qx, qy):
                # The ladder narrows as it drops into the dark.
                parts.append('<path d="M%.1f,%.1f l5,38 M%.1f,%.1f l-5,38" stroke="%s" stroke-width="3.2"/>' % (x0 + 14, y0 + 6, x0 + 40, y0 + 6, light))
                for k in range(5):
                    parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.6" opacity="%.2f"/>'
                                 % (x0 + 15 + k, y0 + 10 + k * 7.5, x0 + 39 - k, y0 + 10 + k * 7.5, light, 1 - k * 0.17))
                parts.append('<rect x="%.1f" y="%.1f" width="54.5" height="10" fill="#000000" opacity="0.35"/>' % (x0, y0))
                continue
            for k in range(6):
                v = 4.6 + k * 9.06
                parts.append(_beam(x0, y0 + v, x0 + 54.5, y0 + v, 3.6, body))
            for k in range(6):
                v = 4.6 + k * 9.06
                parts.append(_beam(x0 + v, y0, x0 + v, y0 + 54.5, 3.6, light))
    parts.append(_beam(71, 15, 71, 127, 4.4, dark))
    parts.append(_beam(15, 71, 127, 71, 4.4, dark))
    for x, y in ((43, 43), (99, 43), (43, 99), (99, 99)):
        if open_at == (int(x > 71), int(y > 71)):
            continue
        parts.append('<circle cx="%d" cy="%d" r="4.6" stroke="%s" stroke-width="3"/>' % (x, y, INK))
        parts.append('<circle cx="%d" cy="%d" r="4.6" stroke="%s" stroke-width="1.5"/>' % (x, y, STEEL_LIGHT))
    return _svg(w, h, "".join(parts))


def saw_pit(rng):
    w, h = 92, 214
    body, light, dark = _wood(rng)
    parts = []
    # A pit with a log across it for two men and one long saw: the top sawyer
    # stands on the log, the other in the hole in the dust. The kerf runs
    # from the near end as far as they have got.
    for _ in range(90):
        a, d = rng.uniform(0, 2 * math.pi), rng.uniform(0.86, 1.06)
        x = 46 + max(-30, min(30, math.cos(a) * 44)) * d + rng.gauss(0, 3)
        y = 107 + max(-90, min(90, math.sin(a) * 140)) * d + rng.gauss(0, 3)
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.7"/>'
                     % (max(3, min(89, x)), max(3, min(211, y)), rng.uniform(0.9, 2.6), SAWDUST))
    parts.append('<rect x="16" y="18" width="60" height="178" rx="3" fill="%s" stroke="%s" stroke-width="1.6"/>' % (SOIL_DARK, INK))
    parts.append('<rect x="21" y="23" width="50" height="168" rx="2" fill="#2a2018"/>')
    parts.append('<path d="M21,23 H71 L64,34 H28 V180 L21,191 Z" fill="#000000" opacity="0.4"/>')
    for _ in range(70):
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.75"/>'
                     % (rng.uniform(26, 66), rng.gauss(124, 26), rng.uniform(0.9, 2.2), SAWDUST))
    for y in (40, 107, 174):
        parts.append(_beam(5, y, 87, y + rng.uniform(-2, 2), 9, dark))
    # The log, squared or still in the round.
    squared = rng.random() < 0.5
    top, foot = 6, 208
    parts.append('<rect x="36" y="%d" width="26" height="%d" fill="%s" opacity="0.35"/>' % (top + 4, foot - top, SHADOW))
    if squared:
        parts.append('<rect x="33" y="%d" width="26" height="%d" fill="%s" stroke="%s" stroke-width="1.5"/>' % (top, foot - top, light, INK))
        parts.append('<rect x="34" y="%d" width="4" height="%d" fill="#ffffff" opacity="0.25"/>' % (top + 1, foot - top - 2))
        grain = body
    else:
        bark = _shade_hex(dark, -0.15)
        pts_l = [(32 + rng.uniform(-1.6, 1.2), top + k * (foot - top) / 10) for k in range(11)]
        pts_r = [(60 + rng.uniform(-1.2, 1.6), top + k * (foot - top) / 10) for k in range(11)]
        parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.5"/>' % (_pts(pts_l + pts_r[::-1]), bark, INK))
        parts.append('<rect x="36" y="%d" width="5" height="%d" rx="2" fill="%s" opacity="0.5"/>' % (top + 3, foot - top - 6, light))
        grain = _shade_hex(bark, -0.35)
    for _ in range(16):
        x, y, ln = rng.uniform(35, 57), rng.uniform(12, 170), rng.uniform(12, 34)
        parts.append('<path d="M%.1f,%.1f q%.1f,%.1f 0,%.1f" stroke="%s" stroke-width="0.9" opacity="0.65"/>'
                     % (x, y, rng.uniform(-2, 2), ln / 2, ln, grain))
    cut = rng.uniform(96, 146)
    parts.append('<line x1="46" y1="%d" x2="46" y2="%.1f" stroke="#17120e" stroke-width="2.6" stroke-linecap="butt"/>' % (foot, cut))
    # The saw, edge on in the cut, its tiller standing across the top.
    parts.append('<line x1="46" y1="%.1f" x2="46" y2="%.1f" stroke="%s" stroke-width="3.6"/>' % (cut + 1, cut + 16, INK))
    parts.append('<line x1="46" y1="%.1f" x2="46" y2="%.1f" stroke="%s" stroke-width="2"/>' % (cut + 1, cut + 16, STEEL_LIGHT))
    parts.append(_beam(30, cut + 8, 62, cut + 8, 4.4, body))
    # Dogs holding the log to its bearers.
    for y in (40, 174):
        for s in (-1, 1):
            parts.append('<path d="M%.1f,%d l%d,0 l0,5" stroke="%s" stroke-width="2"/>' % (46 + s * 9, y - 3, s * 12, INK))
    return _svg(w, h, "".join(parts))


def pitch_pot(rng):
    w, h = 96, 92
    body, light, dark = _wood(rng)
    parts = ['<ellipse cx="46" cy="48" rx="38" ry="36" fill="#3b3029" opacity="0.55"/>']
    # Pitch for the seams, kept just short of boiling over a ring of coals: an
    # iron pot on three stones, the stuff itself black and shining, and the
    # mop that puts it on laid across.
    for k in range(17):
        a = k * 2 * math.pi / 17 + rng.uniform(-0.1, 0.1)
        d = rng.uniform(29, 34)
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.9"/>'
                     % (44 + math.cos(a) * d, 46 + math.sin(a) * d, rng.uniform(3.4, 5.6), rng.choice((EMBER, EMBER, COAL_GLOW, COAL))))
        if rng.random() < 0.5:
            parts.append('<circle cx="%.1f" cy="%.1f" r="1.7" fill="%s"/>' % (44 + math.cos(a) * d, 46 + math.sin(a) * d, FLAME))
    base = rng.uniform(0, 2)
    for k in range(3):
        a = base + k * 2 * math.pi / 3
        parts.append(_rock(rng, 44 + math.cos(a) * 31, 46 + math.sin(a) * 31, 10, None, rng.choice((STONE, STONE_DARK)), INK, 1.2))
    parts.append('<circle cx="44" cy="46" r="28" fill="%s" stroke="%s" stroke-width="1.6"/>' % (IRON, INK))
    parts.append('<path d="M19,42 A26,26 0 0 1 42,20.5" stroke="%s" stroke-width="2.2" opacity="0.8"/>' % STEEL_LIGHT)
    parts.append('<circle cx="44" cy="46" r="22" fill="%s" stroke="#0e0b09" stroke-width="1.4"/>' % PITCH)
    parts.append('<path d="M28,42 Q34,29 48,30 Q38,34 34,44 Q31,50 28,42 Z" fill="%s" opacity="0.75"/>' % PITCH_SHINE)
    for _ in range(rng.randint(5, 8)):
        a, d, r = rng.uniform(0, 2 * math.pi), rng.uniform(3, 16), rng.uniform(1.4, 3.6)
        x, y = 44 + math.cos(a) * d, 46 + math.sin(a) * d
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" stroke="%s" stroke-width="0.9"/>' % (x, y, r, PITCH_SHINE))
        parts.append('<circle cx="%.1f" cy="%.1f" r="0.7" fill="#b8aca0"/>' % (x - r * 0.4, y - r * 0.4))
    # A dribble over the lip.
    a = rng.uniform(1.0, 2.2)
    parts.append('<path d="M%.1f,%.1f L%.1f,%.1f" stroke="%s" stroke-width="5"/>'
                 % (44 + math.cos(a) * 21, 46 + math.sin(a) * 21, 44 + math.cos(a) * 30, 46 + math.sin(a) * 30, PITCH))
    tip = (40 + rng.uniform(-4, 4), 50 + rng.uniform(-4, 4))
    end = (91, rng.uniform(8, 26))
    parts.append(_beam(tip[0], tip[1], end[0], end[1], 3.6, light))
    for _ in range(12):
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s"/>'
                     % (tip[0] + rng.gauss(0, 2.6), tip[1] + rng.gauss(0, 2.6), rng.uniform(2, 3.4), rng.choice((PITCH, "#3a302a", "#4c4038"))))
    return _svg(w, h, "".join(parts))


def timber_stack(rng):
    w, h = 206, 104
    parts = ['<rect x="12" y="16" width="188" height="82" fill="%s" opacity="0.26"/>' % SHADOW]
    # Ship timber seasoning: baulks stacked on bearers with air between them,
    # and the grown crooks -- knees and ribs cut from where a branch leaves
    # the tree -- thrown on top, which is what says it is for a ship.
    for x in (34, 103, 172):
        parts.append(_beam(x, 6, x, 100, 8, WOOD_DARK))
    y = 10
    while y < 88:
        body, light, dark = _wood(rng)
        wide = rng.uniform(11, 16)
        x0, x1 = rng.uniform(5, 14), rng.uniform(188, 200)
        mid = y + wide / 2
        parts.append(_beam(x0, mid, x1, mid, wide, body))
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2" opacity="0.8"/>'
                     % (x0 + 1, mid - wide / 2 + 1.6, x1 - 1, mid - wide / 2 + 1.6, light))
        for _ in range(4):
            gx, ln = rng.uniform(20, 130), rng.uniform(24, 60)
            parts.append('<path d="M%.1f,%.1f q%.1f,%.1f %.1f,0" stroke="%s" stroke-width="0.9" opacity="0.65"/>'
                         % (gx, mid + rng.uniform(-wide * 0.2, wide * 0.36), ln / 2, rng.uniform(-2, 2), ln, dark))
        # The sawn end, daubed with paint to keep it from splitting.
        parts.append('<rect x="%.1f" y="%.1f" width="5" height="%.1f" fill="%s" stroke="%s" stroke-width="1"/>'
                     % (x1 - 4, mid - wide / 2, wide, rng.choice(("#a8443a", "#a8443a", "#d8d0bc")), INK))
        y += wide + rng.uniform(1.5, 3)
    for _ in range(rng.randint(2, 3)):
        body, light, dark = _wood(rng)
        cx, cy, turn = rng.uniform(48, 158), rng.uniform(40, 64), rng.uniform(-50, 50)
        s = rng.choice((-1, 1))
        path = "M-30,%d Q-2,%d 4,%d Q8,%d 8,%d" % (12 * s, 14 * s, 2 * s, -8 * s, -26 * s)
        parts.append('<g transform="translate(%.1f %.1f) rotate(%.0f)">' % (cx, cy, turn))
        parts.append('<path d="%s" stroke="%s" stroke-width="13" opacity="0.3" transform="translate(3 4)"/>' % (path, SHADOW))
        parts.append('<path d="%s" stroke="%s" stroke-width="12.4" stroke-linecap="butt"/>' % (path, INK))
        parts.append('<path d="%s" stroke="%s" stroke-width="9.8" stroke-linecap="butt"/>' % (path, light))
        parts.append('<path d="%s" stroke="%s" stroke-width="1.2" opacity="0.8" transform="translate(-1.5 2.4)"/>' % (path, dark))
        parts.append('<path d="%s" stroke="%s" stroke-width="1" opacity="0.7" transform="translate(1.4 -2)"/></g>' % (path, dark))
    return _svg(w, h, "".join(parts))


# ------------------------------------------------------- further into the wilds
#
# Side-on again, at the size of one hex: what a hex crawl's key has in it that
# the first eight did not cover. Added 2026-12-17 (art version 20), with
# terrain in the legend.

STEAM = "#eef3f4"
AMBER = "#d98a3c"


def ziggurat(rng):
    w, h = 60, 42
    base = h - 3
    tiers = rng.choice((3, 4, 4))
    grown = rng.random() < 0.5
    tall = (base - 11) / tiers
    parts = []
    for k in range(tiers):
        half = 27 - k * (19.0 / tiers)
        y1 = base - k * tall
        y0 = y1 - tall
        batter = 1.6
        left = [(30 - half, y1), (30 - half + batter, y0), (30, y0), (30, y1)]
        right = [(30, y1), (30, y0), (30 + half - batter, y0), (30 + half, y1)]
        parts.append('<polygon points="%s" fill="%s"/>' % (_pts(left), SAND))
        parts.append('<polygon points="%s" fill="%s"/>' % (_pts(right), SAND_DARK))
        parts.append(_hatch(right, 2.6, math.pi / 2.6, INK_SOFT, 0.6, 0.35))
        # A course of brick, broken where it has fallen.
        parts.append('<path d="M%.1f,%.1f H%.1f" stroke="%s" stroke-width="0.6" stroke-dasharray="3.2 1.4" opacity="0.6"/>'
                     % (30 - half + 2, (y0 + y1) / 2, 30 + half - 2, INK_SOFT))
        parts.append('<polygon points="%s" stroke="%s" stroke-width="1.2"/>' % (_pts(left[:2] + right[2:]), INK))
    top = base - tiers * tall
    parts.append('<rect x="24.5" y="%.1f" width="11" height="7" fill="%s" stroke="%s" stroke-width="1.1"/>' % (top - 7, FILL_LIGHT, INK))
    parts.append('<rect x="28.2" y="%.1f" width="3.6" height="5" fill="%s"/>' % (top - 5, SHADOW))
    parts.append('<path d="M23,%.1f h14" stroke="%s" stroke-width="1.8"/>' % (top - 7.4, INK))
    # The stair, straight up the front and narrowing as it goes.
    stair = [(26, base), (28.4, top), (31.6, top), (34, base)]
    parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="1"/>' % (_pts(stair), FILL_LIGHT, INK))
    n = 9
    for k in range(1, n):
        t = k / n
        d = 4 - 2.4 * t
        parts.append('<path d="M%.1f,%.1f h%.1f" stroke="%s" stroke-width="0.6" opacity="0.75"/>' % (30 - d, base + (top - base) * t, 2 * d, INK_SOFT))
    if grown:
        for k in range(rng.randint(4, 6)):
            tier = rng.randrange(tiers)
            s = rng.choice((-1, 1))
            x = 30 + s * rng.uniform(8, max(9, 25 - tier * 19.0 / tiers))
            y = base - (tier + (0 if abs(x - 30) > 25 - tier * 19.0 / tiers - 2 else 1)) * tall
            parts.append('<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="1.8" fill="%s" stroke="%s" stroke-width="0.7"/>'
                         % (x, y, rng.uniform(2.2, 3.6), rng.choice((LEAF, LEAF_DARK)), INK))
    parts.append('<path d="M1,%d h58" stroke="%s" stroke-width="1.1" opacity="0.7"/>' % (base, INK))
    return _svg(w, h, "".join(parts))


def great_tree(rng):
    w, h = 60, 62
    base = h - 4
    leaf, light, dark = rng.choice(((LEAF, LEAF_LIGHT, LEAF_DARK), (LEAF, LEAF_LIGHT, LEAF_DARK),
                                    (AMBER, "#e8b45c", "#a8602c")))
    parts = []
    # One tree as big as the hex it stands in: a trunk the width of a house,
    # buttressed out into roots, with a little stand of ordinary trees at its
    # foot to say how big that is.
    trunk = ("M30,%d Q22,%d 12,%d Q22,%d 24,%d Q26,36 23,26 H37 Q34,36 36,%d Q38,%d 48,%d Q38,%d 30,%d Z"
             % (base - 1, base - 1, base + 1, base - 4, base - 14, base - 14, base - 4, base + 1, base - 1, base - 1))
    lobes = []
    for k in range(9):
        a = math.pi * (0.02 + 0.96 * k / 8)
        lobes.append((30 - math.cos(a) * 19, 25 - math.sin(a) * 11 + rng.uniform(-1.5, 1.5), rng.uniform(7.5, 9.5)))
    lobes += [(20, 27, 8), (40, 27, 8), (30, 22, 11)]
    for x, y, r in lobes:
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="2.4"/>' % (x, y, r, dark, INK))
    parts.append('<path d="%s" fill="%s" stroke="%s" stroke-width="1.3"/>' % (trunk, TRUNK, INK))
    parts.append('<path d="M27,%d Q28.5,42 27,33 M32,%d Q32,44 33,34 M24,%d Q26,%d 27,%d" stroke="%s" stroke-width="0.9" opacity="0.7"/>'
                 % (base - 5, base - 3, base - 4, base - 8, base - 14, INK))
    parts.append('<path d="M30,38 L20,28 M30,36 L41,27 M30,36 L30,24" stroke="%s" stroke-width="2.6"/>' % TRUNK)
    for x, y, r in lobes:
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s"/>' % (x, y, r - 0.6, leaf))
    for x, y, r in lobes[1:8]:
        parts.append('<path d="M%.1f,%.1f a%.1f,%.1f 0 0 1 %.1f,%.1f" stroke="%s" stroke-width="1" opacity="0.6"/>'
                     % (x - r * 0.7, y + r * 0.45, r * 0.9, r * 0.9, r * 1.4, 0, dark))
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.55"/>' % (x - 1.8, y - 2.2, r * 0.45, light))
    for s in (-1, 1):
        for k in range(rng.randint(1, 2)):
            x = 30 + s * (21 + k * 5 + rng.uniform(-1, 1))
            parts.append('<path d="M%.1f,%d v-2" stroke="%s" stroke-width="1"/>' % (x, base + 1, TRUNK))
            parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="0.8"/>'
                         % (_pts([(x - 2.2, base - 0.5), (x, base - 7), (x + 2.2, base - 0.5)]), LEAF_DARK, INK))
    if rng.random() < 0.4:
        # Somebody lives in it.
        parts.append('<path d="M28.2,%d v-4 a1.8,1.8 0 0 1 3.6,0 v4 Z" fill="#f2d98a" stroke="%s" stroke-width="0.8"/>' % (base - 2, INK))
    return _svg(w, h, "".join(parts))


def sinkhole(rng):
    w, h = 54, 34
    cx, cy = 27, 15
    rx, ry = rng.uniform(19, 21), rng.uniform(8, 9.5)
    n = 18
    rim = []
    for k in range(n):
        a = k * 2 * math.pi / n
        d = rng.uniform(0.9, 1.07)
        rim.append((cx + math.cos(a) * rx * d, cy + math.sin(a) * ry * d))
    parts = ['<ellipse cx="%d" cy="%.1f" rx="%.1f" ry="%.1f" fill="%s"/>' % (cx, cy + 0.6, rx + 4, ry + 3.4, rng.choice((LEAF_LIGHT, FILL_MID)))]
    # The far wall is what can be seen of the inside, going down into the dark;
    # the near edge hides the rest. No raised lip: that is the crater's.
    clip = "s%d" % rng.randrange(100000)
    parts.append('<clipPath id="%s"><polygon points="%s"/></clipPath>' % (clip, _pts(rim)))
    parts.append('<polygon points="%s" fill="%s"/>' % (_pts(rim), SHADOW))
    parts.append('<g clip-path="url(#%s)">' % clip)
    for drop, c in ((7, STONE_DARK), (4.4, STONE), (2, FILL_MID)):
        # Each band is the rim's own far edge, let down into the hole.
        lip = [(x, y) for x, y in rim if y <= cy + 0.1]
        lip.sort()
        parts.append('<polygon points="%s" fill="%s"/>'
                     % (_pts([(x, y - 3) for x, y in lip] + [(x, y + drop + rng.uniform(-0.6, 0.6)) for x, y in reversed(lip)]), c))
    for _ in range(11):
        x = cx + rng.uniform(-0.8, 0.8) * rx
        y = cy - ry * math.sqrt(max(0, 1 - ((x - cx) / rx) ** 2))
        parts.append('<path d="M%.1f,%.1f v%.1f" stroke="%s" stroke-width="0.7" opacity="0.7"/>' % (x, y + 0.5, rng.uniform(3, 7), INK))
    wet = rng.random() < 0.5
    if wet:
        x = cx + rng.uniform(-8, 8)
        y = cy - ry * math.sqrt(max(0, 1 - ((x - cx) / rx) ** 2))
        parts.append('<path d="M%.1f,%.1f q1,7 0,16" stroke="#a9ccd8" stroke-width="2.4"/>' % (x, y - 1))
        parts.append('<path d="M%.1f,%.1f q1,7 0,16" stroke="#ffffff" stroke-width="0.8" opacity="0.8"/>' % (x - 0.5, y - 1))
    parts.append('</g>')
    parts.append('<polygon points="%s" stroke="%s" stroke-width="1.4"/>' % (_pts(rim), INK))
    for _ in range(5):
        a = rng.uniform(0.15, math.pi - 0.15)
        x0, y0 = cx + math.cos(a) * rx * 1.04, cy + math.sin(a) * ry * 1.08
        parts.append('<path d="M%.1f,%.1f l%.1f,%.1f l%.1f,%.1f" stroke="%s" stroke-width="0.8" opacity="0.8"/>'
                     % (x0, y0, math.cos(a) * 2.6, 1.8, rng.uniform(-1.6, 1.6), 1.8, INK_SOFT))
    for _ in range(rng.randint(2, 3)):
        x = rng.choice((rng.uniform(4, 12), rng.uniform(42, 50)))
        parts.append('<path d="M%.1f,30 v-3" stroke="%s" stroke-width="1"/>' % (x, TRUNK))
        parts.append('<circle cx="%.1f" cy="25" r="2.8" fill="%s" stroke="%s" stroke-width="0.8"/>' % (x, LEAF, INK))
    return _svg(w, h, "".join(parts))


def battlefield(rng):
    w, h = 58, 36
    base = h - 4
    tinct = rng.sample(TINCTURE[:4], 2)
    parts = ['<path d="M2,%d Q14,%d 28,%d Q44,%d 56,%d Q44,%d 28,%d Q12,%d 2,%d Z" fill="%s" opacity="0.75"/>'
             % (base, base - 6, base - 5, base - 7, base, base + 3, base + 2, base + 3, base, EARTH)]
    # What is left of it: one standard still up and one down, spears and
    # arrows where they fell, a shield, and the crows.
    x = rng.uniform(19, 25)
    lean = rng.uniform(2, 5)
    parts.append('<path d="M%.1f,%d L%.1f,4" stroke="%s" stroke-width="1.6"/>' % (x, base - 1, x + lean, INK))
    tx = x + lean
    parts.append('<path d="M%.1f,5 q6,-2 9,1 q3,1 6,-1 l-2.5,4.5 l3,4 q-4,1.6 -7,0 q-4,-2 -9.6,0.4 Z" fill="%s" stroke="%s" stroke-width="1"/>' % (tx, tinct[0], INK))
    parts.append('<path d="M%.1f,9.5 q7,-2 12,0" stroke="%s" stroke-width="1.4"/>' % (tx + 0.5, METAL[rng.randrange(2)]))
    for _ in range(rng.randint(4, 6)):
        sx = rng.uniform(7, 51)
        a = rng.uniform(-0.6, 0.6)
        ln = rng.uniform(8, 14)
        ex, ey = sx + math.sin(a) * ln, base - 1 - math.cos(a) * ln
        parts.append('<path d="M%.1f,%d L%.1f,%.1f" stroke="%s" stroke-width="1.1"/>' % (sx, base - 1, ex, ey, TRUNK))
        # Fletched at the top: it went in by the point.
        fx, fy = ex + (sx - ex) * 0.3, ey + (base - 1 - ey) * 0.3
        parts.append('<path d="M%.1f,%.1f L%.1f,%.1f" stroke="%s" stroke-width="3.6" stroke-linecap="butt"/>' % (ex, ey, fx, fy, INK))
        parts.append('<path d="M%.1f,%.1f L%.1f,%.1f" stroke="%s" stroke-width="2" stroke-linecap="butt"/>'
                     % (ex + (fx - ex) * 0.12, ey + (fy - ey) * 0.12, ex + (fx - ex) * 0.88, ey + (fy - ey) * 0.88, FILL_LIGHT))
    sx = rng.uniform(34, 44)
    parts.append('<g transform="translate(%.1f %d) rotate(%.0f)">' % (sx, base - 3, rng.uniform(-30, 30)))
    parts.append('<path d="M-4.4,-5 H4.4 V0 Q4,4.4 0,6 Q-4,4.4 -4.4,0 Z" fill="%s" stroke="%s" stroke-width="1.1"/>' % (tinct[1], INK))
    parts.append('<path d="M0,-5 V6 M-4.4,-0.6 H4.4" stroke="%s" stroke-width="1.2"/></g>' % METAL[1])
    bx = rng.uniform(9, 14)
    parts.append('<circle cx="%.1f" cy="%d" r="2.4" fill="%s" stroke="%s" stroke-width="0.8"/>' % (bx, base - 1, BONE, INK))
    parts.append('<circle cx="%.1f" cy="%.1f" r="0.6" fill="%s"/><circle cx="%.1f" cy="%.1f" r="0.6" fill="%s"/>'
                 % (bx - 0.8, base - 1.2, INK, bx + 0.9, base - 1.2, INK))
    parts.append('<path d="M%.1f,%d l7,1.4 M%.1f,%d l6,-1.6" stroke="%s" stroke-width="1.5"/>' % (bx + 4, base, bx + 4, base + 2, BONE))
    # Clear of the standard, or they read as a tear in it.
    for cx, cy in rng.sample([(51, 5), (49, 16), (8, 7), (13, 14)], rng.randint(2, 3)):
        cx, cy = cx + rng.uniform(-2, 2), cy + rng.uniform(-1.5, 1.5)
        parts.append('<path d="M%.1f,%.1f q1.6,-2.2 3,0 q1.4,-2.2 3,0" stroke="%s" stroke-width="1.1"/>' % (cx - 3, cy, INK))
    return _svg(w, h, "".join(parts))


def hamlet(rng):
    w, h = 50, 34
    base = h - 5
    parts = ['<path d="M2,%d Q25,%d 48,%d" stroke="%s" stroke-width="1.1" opacity="0.7"/>' % (base + 1, base + 3, base, INK)]
    # Two or three thatched cots and a tree: smaller than the village, and
    # thatch where the village has tiles, so the two are told apart at a glance.
    spots = [(6, 11, 8), (31, 12, 8)]
    if rng.random() < 0.4:
        spots.insert(0, (19, 10, 7))
    for k, (x, bw, bh) in enumerate(spots):
        y = base - bh - (4 if len(spots) == 3 and k == 0 else 0)
        parts.append('<rect x="%d" y="%d" width="%d" height="%d" fill="%s" stroke="%s" stroke-width="1.1"/>' % (x, y, bw, bh, FILL_LIGHT, INK))
        rh = rng.uniform(7, 9)
        parts.append('<path d="M%.1f,%.1f Q%.1f,%.1f %.1f,%.1f Q%.1f,%.1f %.1f,%.1f Q%.1f,%.1f %.1f,%.1f Z" fill="%s" stroke="%s" stroke-width="1.1"/>'
                     % (x - 2.5, y + 2, x + bw * 0.15, y - rh * 0.7, x + bw / 2, y - rh, x + bw * 0.85, y - rh * 0.7,
                        x + bw + 2.5, y + 2, x + bw / 2, y + 0.4, x - 2.5, y + 2, SKEP, INK))
        for j in range(4):
            sx = x + bw * (0.1 + 0.26 * j)
            parts.append('<path d="M%.1f,%.1f l%.1f,-4" stroke="%s" stroke-width="0.7" opacity="0.8"/>' % (sx, y + 0.4, (x + bw / 2 - sx) * 0.3, SKEP_DARK))
        parts.append('<rect x="%.1f" y="%.1f" width="3" height="%.1f" fill="%s"/>' % (x + bw * rng.uniform(0.2, 0.55), y + bh - 5, 5, INK_SOFT))
    sx, sw, sh = rng.choice(spots)
    top = base - sh - 8 - (4 if len(spots) == 3 and sx == 19 else 0)
    parts.append('<path d="M%.1f,%.1f q-2.6,-3 0.6,-5 q2.4,-2 0,-5" stroke="%s" stroke-width="1.1" opacity="0.65"/>' % (sx + sw / 2, top - 0.5, INK_SOFT))
    tx = rng.choice((25, 46)) if len(spots) == 2 else 47
    parts.append('<path d="M%d,%d v-5" stroke="%s" stroke-width="1.6"/>' % (tx, base, TRUNK))
    parts.append('<circle cx="%d" cy="%d" r="4" fill="%s" stroke="%s" stroke-width="1"/>' % (min(tx, 45), base - 8, LEAF, INK))
    # A bit of fence along the front.
    fx = rng.uniform(16, 20)
    parts.append('<path d="M%.1f,%d h13 M%.1f,%d v-4 M%.1f,%d v-4 M%.1f,%d v-4" stroke="%s" stroke-width="1"/>'
                 % (fx, base + 0, fx + 1, base + 2, fx + 6.5, base + 2, fx + 12, base + 2, TRUNK))
    return _svg(w, h, "".join(parts))


def geyser(rng):
    w, h = 44, 56
    base = h - 5
    tall = rng.uniform(34, 42)
    top = base - 5 - tall
    parts = ['<ellipse cx="22" cy="%d" rx="20" ry="4.6" fill="%s" stroke="%s" stroke-width="0.8"/>' % (base, "#a9ccd8", WATER)]
    # The column and its plume, steam behind and water in front.
    for _ in range(9):
        t = rng.uniform(0, 1)
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="#b9c6ca" stroke-width="0.9"/>'
                     % (22 + rng.uniform(-9, 9) * (1 - t * 0.5), top + 7 + t * 12, rng.uniform(4, 6.4), STEAM))
    parts.append('<path d="M19.4,%d Q20.6,%.1f 17,%.1f Q22,%.1f 27,%.1f Q23.4,%.1f 24.6,%d Z" fill="#cfe4ea" stroke="%s" stroke-width="1"/>'
                 % (base - 5, base - tall * 0.5, top + 8, top, top + 8, base - tall * 0.5, base - 5, WATER))
    for dx in (-1, 1.2):
        parts.append('<path d="M%.1f,%d L%.1f,%.1f" stroke="#ffffff" stroke-width="1" opacity="0.9"/>' % (22 + dx * 0.8, base - 7, 22 + dx, top + 8))
    for s in (-1, 1):
        for k in range(2):
            x1 = 22 + s * (9 + k * 5 + rng.uniform(-1, 1))
            parts.append('<path d="M%.1f,%.1f Q%.1f,%.1f %.1f,%.1f" stroke="%s" stroke-width="1" opacity="0.9"/>'
                         % (22 + s * 2, top + 9 + k * 3, x1, top + 4 + k * 4, x1 + s * 1.5, top + 22 + k * 8, WATER))
    # The cone it has built itself, terraced in sinter.
    parts.append('<path d="M9,%d Q16,%d 18.6,%d H25.4 Q28,%d 35,%d Z" fill="%s" stroke="%s" stroke-width="1.2"/>'
                 % (base + 1, base - 1, base - 6, base - 1, base + 1, FILL_LIGHT, INK))
    parts.append('<path d="M13,%.1f Q22,%.1f 31,%.1f M16,%.1f Q22,%.1f 28,%.1f" stroke="%s" stroke-width="0.8" opacity="0.8"/>'
                 % (base - 0.6, base + 1.2, base - 0.6, base - 3, base - 1.6, base - 3, AMBER))
    for _ in range(rng.randint(3, 5)):
        a = rng.uniform(0, math.pi * 2)
        parts.append(_rock(rng, 22 + math.cos(a) * 17, base + math.sin(a) * 3.2, rng.uniform(1.4, 2.4), None, STONE, INK, 0.7))
    return _svg(w, h, "".join(parts))


def giant_bones(rng):
    w, h = 62, 32
    base = h - 4
    parts = ['<path d="M2,%d Q30,%d 60,%d Q30,%d 2,%d Z" fill="%s" opacity="0.7"/>' % (base + 1, base - 5, base + 1, base + 4, base + 1, SAND)]
    # Something enormous that died here: the ribs standing out of the ground
    # like the timbers of a boat, the spine going under, the skull at one end.
    n = rng.randint(5, 7)
    flip = rng.random() < 0.5
    inner = []
    for k in range(n):
        t = k / (n - 1)
        x = 25 + t * 31
        tall = 19 * math.sin(math.pi * (0.28 + t * 0.62)) + rng.uniform(-1, 1)
        if rng.random() < 0.2:
            tall *= 0.55
        for dx, width, colour in ((4.4, 1.9, FILL_DARK), (0, 2.5, BONE)):
            path = "M%.1f,%d q%.1f,%.1f %.1f,%.1f" % (x + dx, base, 4.5, -tall * 0.7, -1.4, -tall)
            inner.append((dx, '<path d="%s" stroke="%s" stroke-width="%.1f"/><path d="%s" stroke="%s" stroke-width="%.1f"/>'
                          % (path, INK, width + 1.7, path, colour, width)))
    parts += [p for dx, p in inner if dx] + [p for dx, p in inner if not dx]
    for k in range(5):
        x = 20 + k * 3.2
        parts.append('<ellipse cx="%.1f" cy="%.1f" rx="2.2" ry="1.7" fill="%s" stroke="%s" stroke-width="0.8"/>' % (x, base - 3 + k * 0.5, BONE, INK))
    horned = rng.random() < 0.5
    if horned:
        parts.append('<path d="M15,%d q5,-3 4,-10" stroke="%s" stroke-width="3.6"/>' % (base - 11, INK))
        parts.append('<path d="M15,%d q5,-3 4,-10" stroke="%s" stroke-width="2.1"/>' % (base - 11, FILL_MID))
    parts.append('<path d="M3,%d Q2,%d 7,%d Q10,%d 15,%d Q20,%d 19,%d Q18,%d 14,%d L13,%d H5 Q2.6,%d 3,%d Z" fill="%s" stroke="%s" stroke-width="1.3"/>'
                 % (base - 4, base - 8, base - 9, base - 14, base - 13, base - 10, base - 6, base - 2, base - 2, base, base, base - 4, BONE, INK))
    parts.append('<ellipse cx="12.6" cy="%.1f" rx="2.3" ry="2" fill="%s"/>' % (base - 8, SHADOW))
    parts.append('<circle cx="5.4" cy="%.1f" r="0.8" fill="%s"/>' % (base - 6, SHADOW))
    parts.append('<path d="M4,%.1f H13 M6,%.1f v2.2 M8.4,%.1f v2.2 M10.8,%.1f v2.2" stroke="%s" stroke-width="0.8"/>' % (base - 2.6, base - 2.6, base - 2.6, base - 2.6, INK))
    parts.append('<path d="M1,%d Q30,%d 61,%d" stroke="%s" stroke-width="1" opacity="0.6"/>' % (base + 1, base - 0, base + 1, INK))
    body = "".join(parts)
    if flip:
        body = '<g transform="translate(%d 0) scale(-1 1)">%s</g>' % (w, body)
    return _svg(w, h, body)


def wizard_tower(rng):
    w, h = 36, 60
    base = h - 5
    roof = rng.choice(("#5a4a86", "#3f5a7a", "#3f6a5c"))
    glow = rng.choice(("#f2d98a", "#9fe0d0", "#d7a8ea"))
    bend = rng.uniform(1.5, 3) * rng.choice((-1, 1))
    # On its crag, built by somebody who did not hold with plumb lines: it
    # leans one way and then the other, and the top storey is wider than it
    # has any business to be.
    parts = ['<path d="M3,%d L8,%d L12,%d L24,%d L28,%d L33,%d Z" fill="%s" stroke="%s" stroke-width="1.2"/>'
             % (base + 2, base - 5, base - 8, base - 9, base - 4, base + 2, STONE_DARK, INK)]
    parts.append('<path d="M12,%d l2,5 M20,%d l-1,6 M25,%d l1,4" stroke="%s" stroke-width="0.8" opacity="0.7"/>' % (base - 6, base - 7, base - 5, INK))
    body = "M13,%d Q%.1f,38 %.1f,27 H%.1f Q%.1f,38 23,%d Z" % (base - 8, 13 + bend, 13.4, 22.6, 22 + bend, base - 8)
    parts.append('<path d="%s" fill="%s" stroke="%s" stroke-width="1.2"/>' % (body, STONE, INK))
    parts.append('<path d="M19.5,%d Q%.1f,38 19.6,27 H22.4 Q%.1f,38 22.6,%d Z" fill="%s" opacity="0.6"/>' % (base - 8.4, 19 + bend, 21.6 + bend, base - 8.4, STONE_DARK))
    for y in (base - 13, base - 19, base - 24):
        x = 15 + rng.uniform(0, 4)
        parts.append('<path d="M%.1f,%d h2.6" stroke="%s" stroke-width="0.8" opacity="0.7"/>' % (x + bend * 0.5, y, INK_SOFT))
    parts.append('<path d="M16,%d v-3.6 a2,2 0 0 1 4,0 v3.6 Z" fill="%s" stroke="%s" stroke-width="0.8"/>' % (base - 8, INK_SOFT, INK))
    parts.append('<path d="M11,28 L9,25 V18 H27 V25 L25,28 Z" fill="%s" stroke="%s" stroke-width="1.2"/>' % (FILL_MID, INK))
    for x in (12, 16.5, 21):
        parts.append('<path d="M%.1f,25 v-3 a1.4,1.4 0 0 1 2.8,0 v3 Z" fill="%s" stroke="%s" stroke-width="0.8"/>' % (x, glow, INK))
    tip = 18 + bend
    parts.append('<path d="M6.5,18.5 Q15,14 %.1f,2.5 Q21,14 29.5,18.5 Q18,21 6.5,18.5 Z" fill="%s" stroke="%s" stroke-width="1.2"/>' % (tip, roof, INK))
    parts.append('<path d="M20,17.6 Q21.4,12 %.1f,5 Q21.6,14 27,18 Z" fill="%s" opacity="0.5"/>' % (tip + 0.3, SHADOW))
    parts.append('<circle cx="%.1f" cy="2.6" r="1.7" fill="%s" stroke="%s" stroke-width="0.8"/>' % (tip, glow, INK))
    if rng.random() < 0.7:
        s = rng.choice((-1, 1))
        for k in range(3):
            x, y = tip + s * (6 + k * 2.6), 5 + k * 4 + rng.uniform(-1, 1)
            parts.append('<path d="M%.1f,%.1f v3 M%.1f,%.1f h3" stroke="%s" stroke-width="1"/>' % (x, y - 1.5, x - 1.5, y, _shade_hex(glow, -0.2)))
    return _svg(w, h, "".join(parts))


# --------------------------------------------------------------- the long road
#
# Side-on again, at the size of one hex: the stops and the obstacles on a long
# journey, for a map whose routes are now counted in days. Added 2026-12-18
# (art version 21).

CAMEL = "#c49a62"
CAMEL_DARK = "#94703e"
FELT = "#e6dcc6"
FELT_DARK = "#b8ab90"


def _camel(x, base, s, load, flip=1):
    """One pack camel, walking: a hump, a long neck carried forward, and a
    bundle slung either side of the hump."""
    def X(v):
        return x + v * s * flip
    def Y(v):
        return base - v * s
    legs = "".join('<path d="M%.1f,%.1f L%.1f,%.1f" stroke="%s" stroke-width="%.1f"/>'
                   % (X(a), Y(7), X(a + d), Y(0), INK, 1.1 * s) for a, d in ((-4, -1), (-2.6, 0.8), (3, -0.6), (4.4, 1)))
    body = ("M%.1f,%.1f Q%.1f,%.1f %.1f,%.1f Q%.1f,%.1f %.1f,%.1f Q%.1f,%.1f %.1f,%.1f L%.1f,%.1f Q%.1f,%.1f %.1f,%.1f Q%.1f,%.1f %.1f,%.1f Z"
            % (X(-5.5), Y(7), X(-6), Y(11), X(-2), Y(13.5), X(1), Y(15.5), X(4), Y(12),
               X(6.4), Y(10.5), X(7.4), Y(13), X(9), Y(16.5), X(11.2), Y(16.6), X(11.4), Y(15), X(9.2), Y(12), X(6.4), Y(7)))
    parts = [legs, '<path d="%s" fill="%s" stroke="%s" stroke-width="%.1f"/>' % (body, CAMEL, INK, 0.9 * s)]
    parts.append('<path d="M%.1f,%.1f q%.1f,%.1f %.1f,%.1f" stroke="%s" stroke-width="%.1f" opacity="0.7"/>'
                 % (X(-4.6), Y(8.2), 4 * s * flip, 1.2 * s, 9 * s * flip, 0, CAMEL_DARK, 0.9 * s))
    if load:
        parts.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="%.1f" fill="%s" stroke="%s" stroke-width="%.1f"/>'
                     % (min(X(-3.6), X(1.8)), Y(12.5), 5.4 * s, 4.6 * s, 1 * s, load, INK, 0.8 * s))
    return "".join(parts)


def caravan(rng):
    w, h = 62, 30
    base = h - 4
    flip = rng.choice((1, -1))
    n = rng.choice((3, 3, 4))
    loads = [rng.choice((HEMP, "#8c4a3a", "#3f5a7a", FELT_DARK, "#6b7a3a")) for _ in range(n)]
    parts = ['<path d="M2,%d Q31,%d 60,%d" stroke="%s" stroke-width="1" opacity="0.6"/>' % (base + 1, base - 1, base + 1, INK)]
    # Strung nose to tail, each a little smaller as the line goes off, which is
    # all the perspective a side-on symbol needs.
    step = 52.0 / n
    for k in range(n):
        s = 1.0 - k * 0.06
        x = (8 + k * step) if flip == 1 else (54 - k * step)
        parts.append(_camel(x, base, s, loads[k], flip))
    # The lead rope.
    for k in range(n - 1):
        a = (8 + k * step + 9.5) if flip == 1 else (54 - k * step - 9.5)
        b = (8 + (k + 1) * step - 5) if flip == 1 else (54 - (k + 1) * step + 5)
        parts.append('<path d="M%.1f,%.1f Q%.1f,%.1f %.1f,%.1f" stroke="%s" stroke-width="0.6"/>'
                     % (a, base - 15, (a + b) / 2, base - 9, b, base - 10, INK_SOFT))
    return _svg(w, h, "".join(parts))


def mountain_pass(rng):
    w, h = 64, 46
    base = h - 3
    lh, rh = rng.uniform(32, 40), rng.uniform(30, 38)
    notch = rng.uniform(20, 24)
    parts = []
    # Two shoulders of one range with the saddle between them, and the road
    # going over it in zigzags: the notch is the symbol.
    left = [(1, base), (9, base - lh * 0.55), (17, base - lh), (24, base - notch - 3), (32, base - notch)]
    right = [(32, base - notch), (40, base - notch - 4), (47, base - rh), (55, base - rh * 0.5), (63, base)]
    poly = left + right[1:]
    parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.3"/>' % (_pts(poly), FILL_MID, INK))
    for peak, side in (((17, base - lh), (24, base - notch - 3)), ((47, base - rh), (55, base - rh * 0.5))):
        shade = [peak, side, (side[0] + 3, base), (peak[0] + 1, base)]
        parts.append('<polygon points="%s" fill="%s" opacity="0.8"/>' % (_pts(shade), FILL_DARK))
        parts.append(_hatch(shade, 2.6, math.pi / 2.6, INK_SOFT, 0.6, 0.4))
    for px_, py_ in ((17, base - lh), (47, base - rh)):
        cap = [(px_ - 4.5, py_ + 6), (px_, py_), (px_ + 4.2, py_ + 5.5), (px_ + 1.5, py_ + 4), (px_ - 1.5, py_ + 5)]
        parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="0.8"/>' % (_pts(cap), SNOW, INK))
    road = [(22, base), (36, base - 5), (26, base - 9), (37, base - 13), (29, base - 17), (32, base - notch)]
    parts.append('<polyline points="%s" stroke="%s" stroke-width="2.4"/>' % (_pts(road), INK))
    parts.append('<polyline points="%s" stroke="%s" stroke-width="1.2"/>' % (_pts(road), SAND))
    if rng.random() < 0.6:
        # A shelter or a cairn at the top, where the road crests.
        parts.append('<path d="M29.4,%.1f v-3 l2.6,-2.4 l2.6,2.4 v3 Z" fill="%s" stroke="%s" stroke-width="0.8"/>'
                     % (base - notch, STONE, INK))
    parts.append('<polyline points="%s" stroke="%s" stroke-width="1.3"/>' % (_pts(poly), INK))
    return _svg(w, h, "".join(parts))


def ford(rng):
    w, h = 56, 32
    cy = 15
    parts = []
    # A river seen from the side of the map, wide and shallow where the road
    # goes into it on one bank and comes out on the other, with stones showing
    # through and the water broken white over them.
    bank = '<path d="M1,%.1f Q14,%.1f 28,%.1f T55,%.1f" stroke="%s" stroke-width="1.1"/>'
    parts.append('<path d="M1,%.1f Q14,%.1f 28,%.1f T55,%.1f L55,%.1f Q42,%.1f 28,%.1f T1,%.1f Z" fill="%s"/>'
                 % (cy - 6, cy - 8, cy - 6, cy - 5, cy + 6, cy + 8, cy + 6, cy + 6, RIVER))
    parts.append('<path d="M1,%.1f Q14,%.1f 28,%.1f T55,%.1f" stroke="%s" stroke-width="2.2" opacity="0.5"/>' % (cy - 1, cy - 3, cy - 1, cy, RIVER_DEEP))
    parts.append(bank % (cy - 6, cy - 8, cy - 6, cy - 5, INK))
    parts.append('<path d="M1,%.1f Q14,%.1f 28,%.1f T55,%.1f" stroke="%s" stroke-width="1.1"/>' % (cy + 6, cy + 4, cy + 6, cy + 7, INK))
    road = '<path d="M%.1f,0 L%.1f,%.1f M%.1f,%.1f L%.1f,%d" stroke="%s" stroke-width="%.1f"/>'
    x0, x1 = 24 + rng.uniform(-3, 3), 30 + rng.uniform(-3, 3)
    for width, colour in ((5.2, INK), (3.4, SAND)):
        parts.append(road % (x0 - 3, x0, cy - 6.6, x1, cy + 6.6, x1 + 3, h, colour, width))
    for k in range(rng.randint(5, 7)):
        t = (k + 0.5) / 6.5
        x = x0 + (x1 - x0) * t + rng.uniform(-3, 3)
        y = cy - 5 + 10 * t
        parts.append('<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="1" fill="%s" stroke="%s" stroke-width="0.6"/>'
                     % (x, y, rng.uniform(1.2, 2), STONE, INK))
        parts.append('<path d="M%.1f,%.1f q1.5,-1 3,0" stroke="%s" stroke-width="0.7"/>' % (x + 1.5, y + 0.4, SEA_FOAM))
    for k in range(4):
        x = rng.choice((rng.uniform(5, 18), rng.uniform(38, 51)))
        parts.append(_ripple(x, cy + rng.uniform(-3, 3), 3, 0.8, 0.6))
    if rng.random() < 0.5:
        # A post on the far bank with its board pointing across: the board's
        # point is what keeps it from reading as a grave.
        x = x1 + 9
        parts.append('<path d="M%.1f,%.1f v-9" stroke="%s" stroke-width="1.1"/>' % (x, cy + 9, INK))
        parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="0.7"/>'
                     % (_pts([(x - 0.5, cy - 1.6), (x + 5, cy - 1.6), (x + 7, cy), (x + 5, cy + 1.6), (x - 0.5, cy + 1.6)]), WOOD_LIGHT, INK))
    return _svg(w, h, "".join(parts))


def cairn(rng):
    w, h = 26, 34
    base = h - 3
    parts = ['<path d="M1,%d h24" stroke="%s" stroke-width="1" opacity="0.6"/>' % (base, INK)]
    # Stones piled to show the way, each set down on the ones below so the
    # heap narrows to a point; a big one at the foot, a flat one near the top.
    y, half = base, 10.0
    rows = rng.randint(5, 7)
    for r in range(rows):
        n = max(1, int(round(half / 4.2)))
        th = rng.uniform(3.6, 5.0) * (1 - r * 0.05)
        for k in range(n):
            cx = 13 - half + (k + 0.5) * (2 * half / n) + rng.uniform(-0.8, 0.8)
            rx = half / n + rng.uniform(0.2, 0.9)
            fill = rng.choice((STONE, STONE, STONE_LIGHT, STONE_DARK))
            parts.append('<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="%.1f" fill="%s" stroke="%s" stroke-width="0.9"/>'
                         % (cx, y - th / 2, rx, th / 2 + 0.2, fill, INK))
        y -= th * 0.85
        half *= rng.uniform(0.7, 0.8)
    parts.append('<ellipse cx="13" cy="%.1f" rx="2.2" ry="1.8" fill="%s" stroke="%s" stroke-width="0.9"/>' % (y - 1, STONE_LIGHT, INK))
    if rng.random() < 0.4:
        parts.append('<path d="M13,%.1f v-6 l5,1.6 l-5,1.6" fill="%s" stroke="%s" stroke-width="0.8"/>' % (y - 2.5, "#b0372c", INK))
    return _svg(w, h, "".join(parts))


def rope_bridge(rng):
    w, h = 64, 40
    top = 12
    parts = []
    # A gorge in section: two cliff edges and the drop between them, with the
    # bridge slung across in a long sag. The sag is what says rope.
    lw, rw = rng.uniform(14, 17), rng.uniform(14, 17)
    lc = [(0, top), (lw, top), (lw - 2, top + 8), (lw + 1, top + 16), (lw - 1, h), (0, h)]
    rc = [(64, top + 2), (64 - rw, top + 2), (66 - rw, top + 10), (63 - rw, top + 19), (65 - rw, h), (64, h)]
    # The far wall of the gorge, going down into the dark: lit at the top,
    # shadowed below, so the drop has depth and is not a hole in the paper.
    parts.append('<rect x="%.1f" y="%d" width="%.1f" height="%d" fill="%s"/>' % (lw - 2, top + 2, 68 - rw - lw, h - top, CAVE_LIGHT))
    parts.append('<rect x="%.1f" y="%d" width="%.1f" height="%d" fill="%s"/>' % (lw - 2, top + 9, 68 - rw - lw, h - top - 7, CAVE))
    parts.append('<rect x="%.1f" y="%d" width="%.1f" height="%d" fill="%s"/>' % (lw - 2, top + 17, 68 - rw - lw, h - top - 15, CAVE_DARK))
    for k in range(4):
        x = lw + 2 + k * (60 - rw - lw) / 4.0 + rng.uniform(0, 4)
        parts.append('<path d="M%.1f,%d l%.1f,%.1f" stroke="%s" stroke-width="0.7" opacity="0.6"/>' % (x, top + 3, rng.uniform(-2, 2), rng.uniform(8, 16), INK))
    parts.append('<path d="M%.1f,%d Q32,%d %.1f,%d" stroke="%s" stroke-width="2.2" opacity="0.7"/>' % (lw + 2, h - 2, h - 5, 62 - rw, h - 2, RIVER))
    for cliff in (lc, rc):
        parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.2"/>' % (_pts(cliff), FILL_MID, INK))
        parts.append(_hatch(cliff, 2.8, math.pi / 2.2, INK_SOFT, 0.6, 0.35))
    a, b = (lw - 1, top - 1), (65 - rw, top + 1)
    sag = rng.uniform(6, 9)
    mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + sag * 2)
    for dy, colour, width in ((0, INK, 2.2), (0, WOOD_LIGHT, 1.1)):
        parts.append('<path d="M%.1f,%.1f Q%.1f,%.1f %.1f,%.1f" stroke="%s" stroke-width="%.1f"/>'
                     % (a[0], a[1] + dy, mid[0], mid[1], b[0], b[1] + dy, colour, width))
    hand = (a[1] - 6, b[1] - 6)
    parts.append('<path d="M%.1f,%.1f Q%.1f,%.1f %.1f,%.1f" stroke="%s" stroke-width="0.8"/>'
                 % (a[0], hand[0], mid[0], mid[1] - 6, b[0], hand[1], ROPE))
    for k in range(1, 10):
        t = k / 10.0
        x = (1 - t) ** 2 * a[0] + 2 * (1 - t) * t * mid[0] + t * t * b[0]
        y = (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * mid[1] + t * t * b[1]
        yh = (1 - t) ** 2 * hand[0] + 2 * (1 - t) * t * (mid[1] - 6) + t * t * hand[1]
        parts.append('<path d="M%.1f,%.1f V%.1f" stroke="%s" stroke-width="0.6"/>' % (x, y, yh, ROPE))
    for x, y in (a, b):
        parts.append('<path d="M%.1f,%.1f v-8" stroke="%s" stroke-width="2.4"/>' % (x, y, INK))
        parts.append('<path d="M%.1f,%.1f v-8" stroke="%s" stroke-width="1.2"/>' % (x, y, WOOD))
    if rng.random() < 0.35:
        # A plank gone.
        t = rng.uniform(0.3, 0.7)
        x = (1 - t) ** 2 * a[0] + 2 * (1 - t) * t * mid[0] + t * t * b[0]
        y = (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * mid[1] + t * t * b[1]
        parts.append('<path d="M%.1f,%.1f h3" stroke="%s" stroke-width="2.4"/>' % (x - 1.5, y, SHADOW))
    return _svg(w, h, "".join(parts))


def caravanserai(rng):
    w, h = 60, 40
    base = h - 3
    parts = []
    # A square of blank walls with towers at the corners and one great arched
    # gate: shut up for the night, with the camels inside.
    wall_top = base - 14
    parts.append('<rect x="6" y="%d" width="48" height="14" fill="%s" stroke="%s" stroke-width="1.2"/>' % (wall_top, SAND, INK))
    parts.append('<polygon points="6,%d 14,%d 46,%d 54,%d" fill="%s" stroke="%s" stroke-width="1"/>'
                 % (wall_top, wall_top - 6, wall_top - 6, wall_top, SAND_DARK, INK))
    for x in (2, 50):
        parts.append('<rect x="%d" y="%d" width="8" height="%d" fill="%s" stroke="%s" stroke-width="1.2"/>' % (x, wall_top - 5, base - wall_top + 5, SAND, INK))
        parts.append('<path d="M%d,%d h8" stroke="%s" stroke-width="1.8"/>' % (x, wall_top - 5, INK))
        parts.append('<rect x="%d" y="%d" width="2" height="3" fill="%s"/>' % (x + 3, wall_top - 1, SHADOW))
    gate_h = rng.uniform(10, 12)
    parts.append('<rect x="22" y="%d" width="16" height="%d" fill="%s" stroke="%s" stroke-width="1.2"/>' % (base - 18, 18, SAND_DARK, INK))
    parts.append('<path d="M25,%d v-%.1f a5,5 0 0 1 10,0 v%.1f Z" fill="%s" stroke="%s" stroke-width="0.9"/>'
                 % (base, gate_h - 5, gate_h - 5, INK_SOFT if rng.random() < 0.5 else SHADOW, INK))
    parts.append('<path d="M22,%d h16" stroke="%s" stroke-width="1.6"/>' % (base - 18, INK))
    for x in (11, 16, 43, 48):
        parts.append('<path d="M%d,%d v-2.4 a1.2,1.2 0 0 1 2.4,0 v2.4 Z" fill="%s"/>' % (x, wall_top + 6, SHADOW))
    if rng.random() < 0.6:
        # A dome showing over the wall.
        parts.append('<path d="M38,%d a6,5 0 0 1 12,0 Z" fill="%s" stroke="%s" stroke-width="1"/>' % (wall_top - 6, rng.choice((FILL_LIGHT, "#6f9fa8")), INK))
    for x in (rng.uniform(16, 20), rng.uniform(40, 44)):
        parts.append('<path d="M%.1f,%d v-6" stroke="%s" stroke-width="0.9"/>' % (x, wall_top - 6, TRUNK))
        parts.append('<path d="M%.1f,%d q-4,-1 -6,2 M%.1f,%d q4,-1 6,2 M%.1f,%d q-2,-3 -5,-3 M%.1f,%d q2,-3 5,-3"'
                     ' stroke="%s" stroke-width="1.3"/>' % (x, wall_top - 12, x, wall_top - 12, x, wall_top - 12, x, wall_top - 12, PALM_LEAF))
    parts.append('<path d="M1,%d h58" stroke="%s" stroke-width="1.1" opacity="0.7"/>' % (base, INK))
    return _svg(w, h, "".join(parts))


def hill_fort(rng):
    w, h = 62, 38
    base = h - 3
    parts = []
    # An old fort on a hilltop, long since grassed over: the hill, two rings
    # of bank and ditch round its crown, and a palisade on the inner ring.
    top = base - rng.uniform(22, 26)
    hill = "M1,%d Q12,%d 22,%.1f Q31,%.1f 40,%.1f Q50,%d 61,%d Z" % (base, base - 4, top + 6, top - 1, top + 6, base - 4, base)
    parts.append('<path d="%s" fill="%s" stroke="%s" stroke-width="1.3"/>' % (hill, LEAF_LIGHT, INK))
    for k, (dy, half) in enumerate(((13, 24), (6, 15))):
        y = top + dy
        parts.append('<path d="M%.1f,%.1f Q31,%.1f %.1f,%.1f" stroke="%s" stroke-width="2.6" opacity="0.6"/>'
                     % (31 - half, y + 2, y - 3, 31 + half, y + 2, LEAF_DARK))
        parts.append('<path d="M%.1f,%.1f Q31,%.1f %.1f,%.1f" stroke="%s" stroke-width="1"/>'
                     % (31 - half, y + 0.6, y - 4.4, 31 + half, y + 0.6, INK))
    n = rng.randint(9, 12)
    for k in range(n):
        x = 20 + k * 22.0 / (n - 1)
        y = top + 4.6 - 3.5 * (1 - ((x - 31) / 12) ** 2)
        parts.append('<path d="M%.1f,%.1f v-3.6 l0.7,-0.8 l0.7,0.8 v3.6" fill="%s" stroke="%s" stroke-width="0.6"/>' % (x - 0.7, y, WOOD, INK))
    if rng.random() < 0.6:
        parts.append('<rect x="28" y="%.1f" width="6" height="4.5" fill="%s" stroke="%s" stroke-width="0.8"/>' % (top - 2, WOOD_LIGHT, INK))
        parts.append('<polygon points="27,%.1f 31,%.1f 35,%.1f" fill="%s" stroke="%s" stroke-width="0.8"/>' % (top - 2, top - 5, top - 2, HAY_DARK, INK))
    parts.append('<path d="M10,%d q8,-6 17,-8" stroke="%s" stroke-width="1.6" opacity="0.8"/>' % (base - 1, SAND))
    return _svg(w, h, "".join(parts))


def nomad_camp(rng):
    w, h = 60, 30
    base = h - 3
    parts = ['<path d="M1,%d h58" stroke="%s" stroke-width="1" opacity="0.6"/>' % (base, INK)]
    # Round felt tents, a few to a family, with smoke from the middle one and
    # the horses picketed by them -- a camp that will be somewhere else in a
    # week, which is why it goes on a hex map at all.
    n = rng.choice((3, 3, 4))
    # Spaced along the ground with room at each end for a tent's whole width.
    gap = 44.0 / n
    xs = [9 + gap * (k + 0.5) + rng.uniform(-2, 2) for k in range(n)]
    for x in xs:
        r = min(gap * 0.5, rng.uniform(6, 8))
        wall = r * 0.7
        parts.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" stroke="%s" stroke-width="1"/>'
                     % (x - r, base - wall, 2 * r, wall, FELT, INK))
        parts.append('<path d="M%.1f,%.1f Q%.1f,%.1f %.1f,%.1f Q%.1f,%.1f %.1f,%.1f Z" fill="%s" stroke="%s" stroke-width="1"/>'
                     % (x - r - 0.6, base - wall, x - r * 0.5, base - wall - r * 0.8, x, base - wall - r * 0.85,
                        x + r * 0.5, base - wall - r * 0.8, x + r + 0.6, base - wall, FELT_DARK, INK))
        parts.append('<path d="M%.1f,%.1f h%.1f" stroke="%s" stroke-width="0.9" opacity="0.8"/>' % (x - r, base - wall * 0.5, 2 * r, rng.choice(("#b0372c", "#2d5896", "#3b7838"))))
        parts.append('<rect x="%.1f" y="%.1f" width="3" height="%.1f" fill="%s" stroke="%s" stroke-width="0.7"/>' % (x - 1.5, base - wall * 0.85, wall * 0.85, "#b5813e", INK))
    mid = xs[len(xs) // 2]
    parts.append('<path d="M%.1f,%.1f q-2,-4 1,-8 q3,-3 0,-7" stroke="%s" stroke-width="1" opacity="0.6"/>' % (mid, base - 12, INK_SOFT))
    if rng.random() < 0.7:
        # A horse-tail standard planted at the edge of the camp.
        x = rng.choice((4, 56))
        parts.append('<path d="M%d,%d v-18" stroke="%s" stroke-width="1.1"/>' % (x, base, TRUNK))
        parts.append('<path d="M%d,%d l1.4,-2.4 l1.4,2.4 Z" fill="%s" stroke="%s" stroke-width="0.6"/>' % (x - 1.4, base - 18, BRASS, INK))
        parts.append('<path d="M%d,%d q-2,4 -1,8 M%d,%d q0,4 0,9 M%d,%d q2,4 1,8" stroke="%s" stroke-width="1.2"/>'
                     % (x, base - 17, x, base - 17, x, base - 17, rng.choice((INK_SOFT, CAMEL_DARK, SNOW))))
    return _svg(w, h, "".join(parts))


# ---------------------------------------------------------------- the kitchen
#
# The kitchen of a keep or a great house at battle scale, seen from above like
# the furnishings: an iron range, a butcher's block, a bread oven, a roast on
# its spit, a rack of copper pans, a butter churn, a stone sink and the larder
# shelf. Added 2026-12-19 (art version 22), with routes costed by the country
# they cross.

CRUST = "#c08a4a"
CRUST_DARK = "#8c5a2a"
MEAT = "#b4544a"
MEAT_LIGHT = "#d88a72"
FAT = "#efdcc2"
CHEESE = "#e8c35a"
CHEESE_RIND = "#b8892e"
CROCK = ["#c9b48a", "#8a6a4a", "#b7744a", "#d8cfb8", "#6f7f6a"]
BRICK_OVEN = "#a65f45"
BRICK_OVEN_DARK = "#7c4232"


def kitchen_range(rng):
    w, h = 132, 72
    parts = [
        # The range against the wall along the top; the oven door faces the room.
        '<rect x="2" y="4" width="128" height="64" rx="4" fill="%s" stroke="%s" stroke-width="1.4"/>' % (SOOT, INK),
        '<rect x="8" y="10" width="116" height="50" rx="2" fill="%s" stroke="%s" stroke-width="0.8"/>' % (IRON, INK),
        # The brass rail along the front, polished where hands take it.
        '<line x1="6" y1="66" x2="126" y2="66" stroke="%s" stroke-width="2.6"/>' % BRASS,
        '<line x1="30" y1="66" x2="60" y2="66" stroke="%s" stroke-width="1" opacity="0.8"/>' % GILT_LIGHT,
    ]
    # The firebox grate in the middle, glowing through its bars.
    parts.append('<rect x="54" y="14" width="24" height="18" fill="%s" stroke="%s" stroke-width="0.8"/>' % (COAL, INK))
    for x in range(57, 76, 4):
        parts.append('<line x1="%d" y1="15" x2="%d" y2="31" stroke="%s" stroke-width="1.4" opacity="%.2f"/>'
                     % (x, x, COAL_GLOW, rng.uniform(0.5, 0.95)))
    # Hotplates either side, each a ring of lids.
    pot = rng.random() < 0.7
    for k, cx in enumerate((30, 102)):
        for r, c in ((15, STEEL), (10, IRON), (5, STEEL)):
            parts.append('<circle cx="%d" cy="34" r="%d" fill="%s" stroke="%s" stroke-width="0.8"/>' % (cx, r, c, INK))
        if pot and k == rng.randint(0, 1):
            parts.append('<circle cx="%d" cy="34" r="13" fill="%s" stroke="%s" stroke-width="1.1"/>' % (cx, COPPER, INK))
            parts.append('<circle cx="%d" cy="34" r="10" fill="%s" stroke="%s" stroke-width="0.6"/>'
                         % (cx, rng.choice(("#8a5a34", "#c9a25a", "#7f9c5a")), INK_SOFT))
            parts.append('<line x1="%d" y1="34" x2="%d" y2="%d" stroke="%s" stroke-width="2.4"/>'
                         % (cx + 13, cx + 24, 34 + rng.choice((-6, 6)), COPPER_LIGHT))
    # The oven door in front, its handle a bar.
    parts.append('<rect x="44" y="44" width="44" height="14" rx="1" fill="%s" stroke="%s" stroke-width="0.8"/>' % (SOOT, INK))
    parts.append('<line x1="52" y1="51" x2="80" y2="51" stroke="%s" stroke-width="1.8"/>' % BRASS)
    # A flue to the wall.
    parts.append('<rect x="58" y="0" width="16" height="8" fill="%s" stroke="%s" stroke-width="0.9"/>' % (SOOT, INK))
    return _svg(w, h, "".join(parts))


def butchers_block(rng):
    w, h = 76, 76
    # Decided first, so what is on the block does not hang on how many draws
    # the grain happened to take.
    joint = rng.random() < 0.3
    parts = [
        '<rect x="6" y="8" width="66" height="66" rx="5" fill="%s" opacity="0.35"/>' % SHADOW,
        '<rect x="2" y="2" width="66" height="66" rx="5" fill="%s" stroke="%s" stroke-width="1.4"/>' % (WOOD_LIGHT, INK),
    ]
    # End grain: a block glued up from squares, each with its rings.
    for gx in range(3):
        for gy in range(3):
            x0, y0 = 4 + gx * 21, 4 + gy * 21
            cx, cy = x0 + rng.uniform(2, 19), y0 + rng.uniform(2, 19)
            parts.append('<rect x="%d" y="%d" width="21" height="21" stroke="%s" stroke-width="0.5" opacity="0.5"/>' % (x0, y0, INK_SOFT))
            for r in range(3, 26, 4):
                parts.append('<clipPath id="bb%d%d%d"><rect x="%d" y="%d" width="21" height="21"/></clipPath>'
                             '<circle cx="%.1f" cy="%.1f" r="%d" stroke="%s" stroke-width="0.5" opacity="0.4" clip-path="url(#bb%d%d%d)"/>'
                             % (gx, gy, r, x0, y0, cx, cy, r, WOOD_DARK, gx, gy, r))
    # Worn hollow in the middle, where the work is done.
    parts.append('<ellipse cx="35" cy="35" rx="20" ry="16" fill="%s" opacity="0.35"/>' % FILL_LIGHT)
    # A joint on it, or a cleaver bitten into the wood, or both.
    if joint:
        jx, jy = 30 + rng.uniform(-4, 4), 32 + rng.uniform(-4, 4)
        parts.append('<ellipse cx="%.1f" cy="%.1f" rx="15" ry="10" fill="%s" stroke="%s" stroke-width="1.1" transform="rotate(%d %.1f %.1f)"/>'
                     % (jx, jy, MEAT, INK, rng.randint(-30, 30), jx, jy))
        parts.append('<ellipse cx="%.1f" cy="%.1f" rx="9" ry="5" fill="%s" opacity="0.8"/>' % (jx - 2, jy - 2, MEAT_LIGHT))
        parts.append('<path d="M%.1f,%.1f q6,-3 12,0" stroke="%s" stroke-width="2"/>' % (jx - 8, jy + 5, FAT))
        parts.append('<circle cx="%.1f" cy="%.1f" r="2.4" fill="%s" stroke="%s" stroke-width="0.6"/>' % (jx + 13, jy, BONE, INK_SOFT))
    a = rng.uniform(-0.5, 0.5)
    bx, by = 52, 50
    parts.append('<g transform="rotate(%.1f %d %d)">' % (math.degrees(a), bx, by)
                 + '<rect x="%d" y="%d" width="18" height="12" fill="%s" stroke="%s" stroke-width="1"/>' % (bx - 9, by - 6, STEEL_LIGHT, INK)
                 + '<rect x="%d" y="%d" width="5" height="20" rx="1.5" fill="%s" stroke="%s" stroke-width="0.9"/>' % (bx - 2, by + 6, WOOD_DARK, INK)
                 + '</g>')
    return _svg(w, h, "".join(parts))


def bread_oven(rng):
    w, h = 112, 104
    cx, cy, r = 56, 46, 42
    parts = ['<circle cx="%d" cy="%d" r="%d" fill="%s" opacity="0.3"/>' % (cx + 4, cy + 5, r, SHADOW),
             '<circle cx="%d" cy="%d" r="%d" fill="%s" stroke="%s" stroke-width="1.5"/>' % (cx, cy, r, BRICK_OVEN, INK)]
    # The dome laid in rings of brick that close towards the crown.
    for k, rr in enumerate((34, 26, 18, 10)):
        parts.append('<circle cx="%d" cy="%d" r="%d" stroke="%s" stroke-width="0.8" opacity="0.6"/>' % (cx, cy, rr, BRICK_OVEN_DARK))
        n = 6 + k * 0 + int(rr / 3)
        off = rng.random()
        outer = rr + 8
        for j in range(n):
            t = (j + off) * 2 * math.pi / n
            parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.7" opacity="0.55"/>'
                         % (cx + math.cos(t) * rr, cy + math.sin(t) * rr, cx + math.cos(t) * outer, cy + math.sin(t) * outer, BRICK_OVEN_DARK))
    # Light on the crown from the top left.
    parts.append('<circle cx="%d" cy="%d" r="16" fill="%s" opacity="0.18"/>' % (cx - 12, cy - 12, FILL_LIGHT))
    # The mouth faces the room, with its iron door or open to the embers.
    parts.append('<rect x="%d" y="%d" width="32" height="20" rx="3" fill="%s" stroke="%s" stroke-width="1.3"/>' % (cx - 16, cy + r - 6, STONE, INK))
    if rng.random() < 0.5:
        parts.append('<path d="M%d,%d a10,10 0 0 1 20,0 z" fill="%s" stroke="%s" stroke-width="1"/>' % (cx - 10, cy + r + 8, IRON, INK))
    else:
        parts.append('<path d="M%d,%d a10,10 0 0 1 20,0 z" fill="%s" stroke="%s" stroke-width="1"/>' % (cx - 10, cy + r + 8, COAL, INK))
        for _ in range(5):
            parts.append('<circle cx="%.1f" cy="%.1f" r="1.4" fill="%s"/>' % (cx + rng.uniform(-6, 6), cy + r + rng.uniform(2, 6), COAL_GLOW))
    # The peel leaning beside it, and a loaf or two cooling.
    px0 = rng.choice((10, 96))
    parts.append('<line x1="%d" y1="96" x2="%d" y2="70" stroke="%s" stroke-width="3"/>' % (px0, px0 + (6 if px0 < 50 else -6), WOOD_DARK))
    parts.append('<ellipse cx="%d" cy="98" rx="9" ry="5" fill="%s" stroke="%s" stroke-width="0.9"/>' % (px0, WOOD_LIGHT, INK))
    for k in range(rng.randint(1, 3)):
        lx = (82 if px0 < 50 else 20) + k * 9
        parts.append('<ellipse cx="%d" cy="%d" rx="6" ry="4.5" fill="%s" stroke="%s" stroke-width="0.9"/>' % (lx, 94 - k * 3, CRUST, INK))
        parts.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="0.8"/>' % (lx - 3, 94 - k * 3, lx + 3, 94 - k * 3, CRUST_DARK))
    return _svg(w, h, "".join(parts))


def spit_roast(rng):
    w, h = 150, 76
    beast = rng.random() < 0.37
    parts = []
    # A ring of fire stones with the fire low in it.
    for k in range(14):
        t = k * 2 * math.pi / 14
        x, y = 75 + math.cos(t) * 34, 46 + math.sin(t) * 20
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.9"/>'
                     % (x, y, rng.uniform(4.5, 6.5), rng.choice((STONE, STONE_DARK, STONE_LIGHT)), INK))
    parts.append('<ellipse cx="75" cy="46" rx="28" ry="15" fill="%s"/>' % COAL)
    for _ in range(rng.randint(10, 16)):
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.9"/>'
                     % (75 + rng.uniform(-22, 22), 46 + rng.uniform(-10, 10), rng.uniform(1.8, 3.6), rng.choice((EMBER, COAL_GLOW, FLAME))))
    # The forked irons at each end, and the spit across them.
    for x in (12, 138):
        parts.append('<path d="M%d,30 L%d,62 M%d,30 l-5,-6 M%d,30 l5,-6" stroke="%s" stroke-width="2.6"/>' % (x, x, x, x, IRON))
    parts.append('<line x1="4" y1="30" x2="146" y2="30" stroke="%s" stroke-width="2.2"/>' % STEEL)
    parts.append('<path d="M146,30 l0,10 l-6,0" stroke="%s" stroke-width="2"/>' % STEEL)
    # What is turning on it: a whole beast or a row of fowl.
    if beast:
        parts.append('<ellipse cx="75" cy="30" rx="34" ry="13" fill="%s" stroke="%s" stroke-width="1.3"/>' % (CRUST, INK))
        parts.append('<ellipse cx="70" cy="26" rx="22" ry="6" fill="%s" opacity="0.55"/>' % FILL_LIGHT)
        parts.append('<path d="M41,30 q-6,-6 -2,-12 M41,30 q-6,6 -2,12" stroke="%s" stroke-width="1.1" fill="%s"/>' % (INK, CRUST_DARK))
        for x in (58, 88):
            parts.append('<path d="M%d,%d l-4,10 M%d,%d l4,10" stroke="%s" stroke-width="2.4"/>' % (x, 40, x + 6, 40, CRUST_DARK))
    else:
        for x in (48, 75, 102):
            parts.append('<ellipse cx="%d" cy="30" rx="11" ry="9" fill="%s" stroke="%s" stroke-width="1.1"/>' % (x, CRUST, INK))
            parts.append('<ellipse cx="%d" cy="27" rx="6" ry="3.5" fill="%s" opacity="0.5"/>' % (x - 2, FILL_LIGHT))
    # The drip tray below, catching the fat.
    parts.append('<rect x="52" y="64" width="46" height="8" rx="2" fill="%s" stroke="%s" stroke-width="0.9"/>' % (STEEL_LIGHT, INK))
    parts.append('<line x1="56" y1="68" x2="94" y2="68" stroke="%s" stroke-width="2" opacity="0.7"/>' % HAY_LIGHT)
    return _svg(w, h, "".join(parts))


def pot_rack(rng):
    w, h = 136, 64
    parts = [
        # A frame hung from the beams; from above it is a ladder of rails.
        '<rect x="4" y="6" width="128" height="52" rx="3" stroke="%s" stroke-width="3.2"/>' % WOOD_DARK,
        '<line x1="4" y1="32" x2="132" y2="32" stroke="%s" stroke-width="2.4"/>' % WOOD,
        '<rect x="4" y="6" width="128" height="52" rx="3" stroke="%s" stroke-width="0.8"/>' % INK,
    ]
    # Pans and pots on hooks along both rails, some swung out on their
    # handles.
    x = 12 + rng.uniform(0, 6)
    while x < 124:
        y = rng.choice((18, 46))
        r = rng.uniform(7, 11)
        if x + r > 128:
            break
        c = rng.choice((COPPER, COPPER, COPPER_LIGHT, IRON))
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="1"/>' % (x, y, r, c, INK))
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" stroke="%s" stroke-width="0.6" opacity="0.6"/>' % (x, y, r * 0.7, INK_SOFT))
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.4"/>' % (x - r * 0.35, y - r * 0.35, r * 0.3, FILL_LIGHT))
        hy = 32 if y < 32 else 32
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%d" stroke="%s" stroke-width="2"/>' % (x, y + (r if y < 32 else -r), x, hy, c))
        x += r * 2 + rng.uniform(4, 9)
    # A string of onions or garlic at one end.
    ox = rng.choice((10, 124))
    for k in range(4):
        parts.append('<circle cx="%d" cy="%d" r="3.2" fill="%s" stroke="%s" stroke-width="0.6"/>'
                     % (ox, 10 + k * 6, rng.choice(("#c48a4a", "#e6d6b0", "#9a5a7a")), INK_SOFT))
    return _svg(w, h, "".join(parts))


def butter_churn(rng):
    w, h = 64, 64
    parts = ['<circle cx="34" cy="35" r="24" fill="%s" opacity="0.3"/>' % SHADOW,
             '<circle cx="31" cy="31" r="24" fill="%s" stroke="%s" stroke-width="1.4"/>' % (WOOD, INK)]
    # Staves round the side, showing past the lid at the top since the churn
    # tapers, and two iron hoops.
    for k in range(16):
        t = k * 2 * math.pi / 16
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.7" opacity="0.6"/>'
                     % (31 + math.cos(t) * 17, 31 + math.sin(t) * 17, 31 + math.cos(t) * 24, 31 + math.sin(t) * 24, WOOD_DARK))
    for r in (23, 19):
        parts.append('<circle cx="31" cy="31" r="%d" stroke="%s" stroke-width="1.4"/>' % (r, IRON))
    parts.append('<circle cx="31" cy="31" r="16" fill="%s" stroke="%s" stroke-width="1"/>' % (WOOD_LIGHT, INK))
    # The dasher's handle up through the lid.
    parts.append('<circle cx="31" cy="31" r="4" fill="%s" stroke="%s" stroke-width="1"/>' % (WOOD_DARK, INK))
    parts.append('<circle cx="31" cy="31" r="1.6" fill="%s"/>' % FILL_LIGHT)
    # Cream splashed on the lid, and maybe the butter pat beside it.
    for _ in range(rng.randint(2, 5)):
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.85"/>'
                     % (31 + rng.uniform(-11, 11), 31 + rng.uniform(-11, 11), rng.uniform(0.8, 1.8), FAT))
    if rng.random() < 0.6:
        parts.append('<rect x="46" y="50" width="14" height="10" rx="2" fill="%s" stroke="%s" stroke-width="0.9"/>' % (CHEESE, INK))
        parts.append('<line x1="49" y1="55" x2="57" y2="55" stroke="%s" stroke-width="0.7"/>' % CHEESE_RIND)
    return _svg(w, h, "".join(parts))


def stone_sink(rng):
    w, h = 132, 70
    parts = [
        '<rect x="6" y="8" width="124" height="60" rx="3" fill="%s" opacity="0.3"/>' % SHADOW,
        # A shallow stone trough against the wall, its draining board beside.
        '<rect x="2" y="4" width="124" height="60" rx="3" fill="%s" stroke="%s" stroke-width="1.4"/>' % (STONE, INK),
        '<rect x="10" y="12" width="60" height="44" rx="4" fill="%s" stroke="%s" stroke-width="1"/>' % (STONE_DARK, INK),
    ]
    full = rng.random() < 0.6
    if full:
        parts.append('<rect x="13" y="15" width="54" height="38" rx="3" fill="%s" opacity="0.85"/>' % BATH_WATER)
        parts.append('<path d="M18,22 q8,-3 16,0" stroke="%s" stroke-width="1" opacity="0.8"/>' % GLASS_LIGHT)
    parts.append('<circle cx="40" cy="48" r="2.4" fill="%s" stroke="%s" stroke-width="0.6"/>' % (IRON, INK))
    # The draining board, scored to run the water back into the trough.
    for y in range(16, 56, 6):
        parts.append('<line x1="78" y1="%d" x2="120" y2="%d" stroke="%s" stroke-width="0.8" opacity="0.6"/>' % (y, y, STONE_DARK))
    # Plates stacked there, a cup, a scrubbing brush.
    for k in range(rng.randint(1, 3)):
        px0, py0 = 94 + k * 3, 30 - k * 2
        parts.append('<circle cx="%d" cy="%d" r="10" fill="%s" stroke="%s" stroke-width="0.9"/>' % (px0, py0, rng.choice(("#f2ead8", "#d8e2e6")), INK))
        parts.append('<circle cx="%d" cy="%d" r="6" stroke="%s" stroke-width="0.6" opacity="0.6"/>' % (px0, py0, "#5f7f9a"))
    parts.append('<circle cx="112" cy="52" r="5" fill="%s" stroke="%s" stroke-width="0.9"/>' % (rng.choice(CROCK), INK))
    if not full:
        parts.append('<rect x="20" y="24" width="18" height="8" rx="2" fill="%s" stroke="%s" stroke-width="0.8"/>' % (WOOD_LIGHT, INK))
        for x in range(22, 37, 3):
            parts.append('<line x1="%d" y1="32" x2="%d" y2="35" stroke="%s" stroke-width="0.8"/>' % (x, x, HAY_DARK))
    # The pump at the back, its spout over the trough.
    parts.append('<rect x="34" y="0" width="12" height="10" rx="2" fill="%s" stroke="%s" stroke-width="1"/>' % (IRON, INK))
    parts.append('<line x1="40" y1="8" x2="40" y2="18" stroke="%s" stroke-width="3"/>' % IRON)
    parts.append('<line x1="46" y1="4" x2="%d" y2="%d" stroke="%s" stroke-width="2.4"/>' % (62, rng.choice((0, 8)), IRON))
    return _svg(w, h, "".join(parts))


def larder_shelf(rng):
    w, h = 140, 48
    parts = [
        '<rect x="4" y="6" width="134" height="40" fill="%s" opacity="0.3"/>' % SHADOW,
        '<rect x="2" y="2" width="134" height="40" fill="%s" stroke="%s" stroke-width="1.3"/>' % (WOOD, INK),
        '<line x1="2" y1="22" x2="136" y2="22" stroke="%s" stroke-width="0.7" opacity="0.6"/>' % WOOD_DARK,
    ]
    # Crocks, jars and cheeses along it, as a larder gathers them.
    x = 10
    while x < 128:
        kind = rng.random()
        if kind < 0.25 and x + 14 < 132:
            parts.append('<circle cx="%.1f" cy="22" r="13" fill="%s" stroke="%s" stroke-width="1"/>' % (x + 6, CHEESE_RIND, INK))
            parts.append('<circle cx="%.1f" cy="22" r="10" fill="%s"/>' % (x + 6, CHEESE))
            parts.append('<path d="M%.1f,22 L%.1f,12 A10,10 0 0 1 %.1f,22 z" fill="%s" stroke="%s" stroke-width="0.6"/>'
                         % (x + 6, x + 6, x + 16, FAT, INK_SOFT))
            x += 30
        elif kind < 0.65:
            r = rng.uniform(5, 8)
            c = rng.choice(CROCK)
            parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="1"/>' % (x + r, rng.uniform(14, 30), r, c, INK))
            parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.7"/>' % (x + r, 22, r * 0.5, rng.choice((PAPER[0], CLOTHS[0], CLOTHS[2]))))
            x += r * 2 + 4
        else:
            # A row of jars of something put up for the winter.
            for k in range(rng.randint(2, 3)):
                jy = 12 + k * 11
                parts.append('<circle cx="%.1f" cy="%d" r="4.6" fill="%s" stroke="%s" stroke-width="0.8"/>'
                             % (x + 5, jy, rng.choice(("#b8333c", "#d0823a", "#7f9c5a", "#e8c35a")), INK))
                parts.append('<circle cx="%.1f" cy="%d" r="2.4" fill="%s" opacity="0.6"/>' % (x + 4, jy - 1, GLASS_LIGHT))
            x += 14
    # A ham or a string of sausages hung at the end.
    if rng.random() < 0.6:
        parts.append('<ellipse cx="128" cy="22" rx="7" ry="14" fill="%s" stroke="%s" stroke-width="1"/>' % (MEAT, INK))
        parts.append('<ellipse cx="126" cy="18" rx="3" ry="8" fill="%s" opacity="0.6"/>' % MEAT_LIGHT)
    return _svg(w, h, "".join(parts))

# ---------------------------------------------------------------- market day
#
# What a market square fills with on market day, seen from above at battle
# scale like the kitchen: baskets of apples, a stack of cheeses, bolts of
# cloth, open sacks of spice, buckets of cut flowers, a merchant's scales, a
# potter's wares on a mat and a rug-seller's pile. Added 2026-12-20 (art
# version 23), with roads that speed the going.

APPLE = "#b8433a"
APPLE_GREEN = "#8fa846"
SPICE = ["#c9772e", "#d8b13a", "#9c3a2a", "#6f5a3a", "#b05a6a"]
CLOTH = ["#3f5f8c", "#8c3a3a", "#5f7f4a", "#c9a24a", "#6a4a7c", "#d8cfb8"]
PETAL = ["#e8a0b4", "#f2e6a0", "#d65a5a", "#f4f0e8", "#b48ad8"]
RUG = ["#8c2f2f", "#2f4f6f", "#6f4f2a", "#3f5f3f"]


def _mix_hex(a, b, t):
    """A colour part of the way from one hex colour to another."""
    ca = [int(a[i:i + 2], 16) for i in (1, 3, 5)]
    cb = [int(b[i:i + 2], 16) for i in (1, 3, 5)]
    return "#%02x%02x%02x" % tuple(int(x + (y - x) * t) for x, y in zip(ca, cb))


def _basket(cx, cy, r):
    """A round wicker basket from above: rim, weave and the shade inside."""
    return ('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.3"/>' % (cx + 2.5, cy + 3, r, SHADOW)
            + '<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="1.2"/>' % (cx, cy, r, WICKER, INK)
            + '<circle cx="%.1f" cy="%.1f" r="%.1f" stroke="%s" stroke-width="0.6" stroke-dasharray="1.6 1.4"/>'
            % (cx, cy, r - 1.8, WICKER_DARK)
            + '<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.45"/>' % (cx, cy, r - 3, WICKER_DARK))


def apple_baskets(rng):
    w, h = 96, 72
    parts = []
    # Two or three baskets, each of apples, red or green, or a cabbage or two.
    spots = [(26, 24, 18), (68, 28, 16), (46, 54, 15)][:rng.choice((2, 3, 3))]
    for cx, cy, r in spots:
        parts.append(_basket(cx, cy, r))
        what = rng.choice(("red", "red", "green", "cabbage"))
        if what == "cabbage":
            for _ in range(rng.randint(2, 3)):
                x, y = cx + rng.uniform(-r * 0.35, r * 0.35), cy + rng.uniform(-r * 0.35, r * 0.35)
                parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.9"/>' % (x, y, r * 0.4, rng.choice(CABBAGE), INK))
                parts.append('<path d="M%.1f,%.1f q%.1f,%.1f %.1f,%.1f" stroke="%s" stroke-width="0.6"/>'
                             % (x - r * 0.3, y, r * 0.3, -r * 0.3, r * 0.6, 0, LEAF_DARK))
            continue
        fill = APPLE if what == "red" else APPLE_GREEN
        n = int(r * 0.9)
        for _ in range(n):
            a, d = rng.random() * 2 * math.pi, rng.uniform(0, r - 6)
            x, y = cx + math.cos(a) * d, cy + math.sin(a) * d
            parts.append('<circle cx="%.1f" cy="%.1f" r="3.4" fill="%s" stroke="%s" stroke-width="0.7"/>' % (x, y, fill, INK))
            parts.append('<circle cx="%.1f" cy="%.1f" r="1" fill="%s" opacity="0.6"/>' % (x - 1.2, y - 1.2, FILL_LIGHT))
    # A windfall on the ground.
    if rng.random() < 0.6:
        x, y = rng.uniform(70, 88), rng.uniform(54, 66)
        parts.append('<circle cx="%.1f" cy="%.1f" r="3.4" fill="%s" stroke="%s" stroke-width="0.7"/>' % (x, y, APPLE, INK))
    return _svg(w, h, "".join(parts))


def cheese_stack(rng):
    w, h = 84, 84
    # Seen from above a stack is the top wheel; the ones under it show as
    # rinds stepping out to the south-east, so the count reads.
    tiers = rng.choice((2, 3, 4))
    cut = rng.random() < 0.5
    parts = ['<circle cx="%d" cy="%d" r="30" fill="%s" opacity="0.3"/>' % (46, 47, SHADOW)]
    for k in range(tiers):
        o = (tiers - 1 - k) * 2.5
        parts.append('<circle cx="%.1f" cy="%.1f" r="30" fill="%s" stroke="%s" stroke-width="1.2"/>' % (40 + o, 40 + o, CHEESE_RIND, INK))
    parts.append('<circle cx="40" cy="40" r="26" fill="%s" opacity="0.9"/>' % CHEESE)
    parts.append('<circle cx="40" cy="40" r="26" stroke="%s" stroke-width="0.6" opacity="0.6"/>' % CHEESE_RIND)
    parts.append('<circle cx="32" cy="32" r="10" fill="%s" opacity="0.25"/>' % FILL_LIGHT)
    if cut:
        # A wedge taken out, showing the paste, and the wedge beside it.
        a0 = rng.uniform(0, 2 * math.pi)
        a1 = a0 + 0.8
        p0 = (40 + math.cos(a0) * 30, 40 + math.sin(a0) * 30)
        p1 = (40 + math.cos(a1) * 30, 40 + math.sin(a1) * 30)
        parts.append('<path d="M40,40 L%.1f,%.1f A30,30 0 0 1 %.1f,%.1f z" fill="%s" stroke="%s" stroke-width="1"/>'
                     % (p0[0], p0[1], p1[0], p1[1], WOOD_LIGHT, INK))
        for _ in range(4):
            parts.append('<circle cx="%.1f" cy="%.1f" r="1.6" fill="%s" opacity="0.6"/>'
                         % (40 + rng.uniform(-14, 14), 40 + rng.uniform(-14, 14), CHEESE_RIND))
        parts.append('<path d="M70,72 l12,-4 l-3,12 z" fill="%s" stroke="%s" stroke-width="0.9"/>' % (CHEESE, INK))
    else:
        # The maker's mark pressed into the rind.
        parts.append('<circle cx="40" cy="40" r="7" stroke="%s" stroke-width="1" opacity="0.7"/>' % CHEESE_RIND)
    return _svg(w, h, "".join(parts))


def cloth_bolts(rng):
    w, h = 108, 72
    # A trestle with the bolts laid on it side by side, each a roll seen
    # lengthways with its end showing the turns of cloth.
    parts = ['<rect x="6" y="8" width="100" height="62" rx="2" fill="%s" opacity="0.3"/>' % SHADOW,
             '<rect x="2" y="4" width="100" height="62" rx="2" fill="%s" stroke="%s" stroke-width="1.2"/>' % (WOOD, INK)]
    cols = rng.sample(CLOTH, 5)
    n = rng.choice((4, 5))
    for k in range(n):
        y = 8 + k * 11.5
        c = cols[k]
        length = rng.uniform(70, 92)
        parts.append('<rect x="6" y="%.1f" width="%.1f" height="10" rx="4" fill="%s" stroke="%s" stroke-width="0.9"/>' % (y, length, c, INK))
        parts.append('<line x1="9" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1" opacity="0.4"/>'
                     % (y + 3, 4 + length, y + 3, FILL_LIGHT))
        parts.append('<ellipse cx="%.1f" cy="%.1f" rx="2.5" ry="5" fill="%s" stroke="%s" stroke-width="0.7"/>'
                     % (6 + length, y + 5, _mix_hex(c, "#ffffff", 0.25), INK))
    # One bolt unrolled over the edge, for the buyer to feel.
    if rng.random() < 0.65:
        c = cols[rng.randrange(n)]
        parts.append('<path d="M40,62 q6,8 0,10 l26,0 q-6,-2 0,-10 z" fill="%s" stroke="%s" stroke-width="0.9"/>' % (c, INK))
    return _svg(w, h, "".join(parts))


def spice_sacks(rng):
    w, h = 104, 72
    parts = []
    cols = rng.sample(SPICE, 4)
    n = rng.choice((3, 4, 4))
    spots = [(22, 22), (60, 20), (36, 52), (80, 48)][:n]
    for k, (cx, cy) in enumerate(spots):
        r = rng.uniform(15, 18)
        # A sack with its neck rolled down, so the spice shows as a heap.
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.3"/>' % (cx + 3, cy + 3, r, SHADOW))
        parts.append('<path d="M%.1f,%.1f %s z" fill="%s" stroke="%s" stroke-width="1.2"/>'
                     % (cx + r, cy, " ".join("L%.1f,%.1f" % (cx + math.cos(t) * r * rng.uniform(0.93, 1.05),
                                                           cy + math.sin(t) * r * rng.uniform(0.93, 1.05))
                                            for t in [j * 2 * math.pi / 12 for j in range(1, 12)]), HEMP, INK))
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" stroke="%s" stroke-width="2.4" opacity="0.7"/>' % (cx, cy, r - 2.5, HEMP_DARK))
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.7"/>' % (cx, cy, r - 4.5, cols[k], INK_SOFT))
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.25"/>' % (cx - 3, cy - 3, r * 0.35, FILL_LIGHT))
    # The scoop left in one of them.
    k = rng.randrange(n)
    cx, cy = spots[k]
    parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2"/>' % (cx, cy, cx + 12, cy - 10, BRASS))
    parts.append('<ellipse cx="%.1f" cy="%.1f" rx="4" ry="3" fill="%s" stroke="%s" stroke-width="0.8"/>' % (cx, cy, BRASS_LIGHT, INK))
    return _svg(w, h, "".join(parts))


def flower_buckets(rng):
    w, h = 100, 64
    parts = []
    n = rng.choice((3, 4, 5))
    cols = [rng.choice(PETAL) for _ in range(n)]
    for k in range(n):
        cx = 14 + k * (72 / max(1, n - 1)) if n > 1 else 50
        cy = 32 + (6 if k % 2 else -6)
        # A wooden bucket, hooped, packed with stems and heads.
        parts.append('<circle cx="%.1f" cy="%.1f" r="12" fill="%s" opacity="0.3"/>' % (cx + 2.5, cy + 3, SHADOW))
        parts.append('<circle cx="%.1f" cy="%.1f" r="12" fill="%s" stroke="%s" stroke-width="1.1"/>' % (cx, cy, WOOD, INK))
        parts.append('<circle cx="%.1f" cy="%.1f" r="10.5" stroke="%s" stroke-width="1.2"/>' % (cx, cy, IRON))
        parts.append('<circle cx="%.1f" cy="%.1f" r="9" fill="%s"/>' % (cx, cy, LEAF_DARK))
        for _ in range(9):
            a, d = rng.random() * 2 * math.pi, rng.uniform(0, 8)
            x, y = cx + math.cos(a) * d, cy + math.sin(a) * d
            parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.5"/>'
                         % (x, y, rng.uniform(2, 3.2), cols[k], INK_SOFT))
            parts.append('<circle cx="%.1f" cy="%.1f" r="0.8" fill="%s"/>' % (x, y, CHEESE))
        for _ in range(3):
            a = rng.random() * 2 * math.pi
            parts.append('<path d="M%.1f,%.1f l%.1f,%.1f" stroke="%s" stroke-width="1.6"/>'
                         % (cx + math.cos(a) * 8, cy + math.sin(a) * 8, math.cos(a) * 6, math.sin(a) * 6, LEAF))
    return _svg(w, h, "".join(parts))


def weighing_scales(rng):
    w, h = 96, 60
    # A merchant's balance on its stand: the beam across, a pan hanging from
    # each end. Seen from above the pans are what shows, and the weights.
    tip = rng.choice((-1, 0, 1))
    parts = ['<rect x="10" y="12" width="80" height="44" rx="3" fill="%s" opacity="0.3"/>' % SHADOW,
             '<rect x="6" y="8" width="80" height="44" rx="3" fill="%s" stroke="%s" stroke-width="1.2"/>' % (WOOD_LIGHT, INK),
             '<line x1="14" y1="%.1f" x2="78" y2="%.1f" stroke="%s" stroke-width="2.6"/>' % (30 - tip * 2, 30 + tip * 2, BRASS),
             '<circle cx="46" cy="30" r="3.4" fill="%s" stroke="%s" stroke-width="0.9"/>' % (BRASS_LIGHT, INK)]
    for k, cx in enumerate((20, 72)):
        cy = 30 + (tip * 2 if k else -tip * 2)
        parts.append('<circle cx="%d" cy="%.1f" r="12" fill="%s" stroke="%s" stroke-width="1.1"/>' % (cx, cy, BRASS, INK))
        parts.append('<circle cx="%d" cy="%.1f" r="9" fill="%s" opacity="0.4"/>' % (cx - 2, cy - 2, BRASS_LIGHT))
    # The goods in the left pan, the weights in the right and by the stand.
    goods = rng.choice((SPICE[0], APPLE, HAY, FILL_MID))
    for _ in range(5):
        parts.append('<circle cx="%.1f" cy="%.1f" r="2.4" fill="%s" stroke="%s" stroke-width="0.5"/>'
                     % (20 + rng.uniform(-6, 6), 30 - tip * 2 + rng.uniform(-6, 6), goods, INK_SOFT))
    for r in (5, 3.6, 2.6):
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.8"/>'
                     % (72 + rng.uniform(-3, 3), 30 + tip * 2 + rng.uniform(-3, 3), r, IRON, INK))
    for k in range(rng.randint(2, 4)):
        parts.append('<rect x="%d" y="44" width="%d" height="5" fill="%s" stroke="%s" stroke-width="0.7"/>' % (38 + k * 7, 5 - k % 2, IRON, INK))
    return _svg(w, h, "".join(parts))


def pottery_mat(rng):
    w, h = 104, 80
    # A potter's wares set out on a reed mat: jugs, bowls and crocks from
    # above, some stacked, each a ring for its rim and the dark of its mouth.
    parts = ['<rect x="6" y="8" width="96" height="70" rx="2" fill="%s" opacity="0.25"/>' % SHADOW,
             '<rect x="2" y="4" width="96" height="70" rx="2" fill="%s" stroke="%s" stroke-width="1.1"/>' % (HAY, INK)]
    for y in range(8, 72, 4):
        parts.append('<line x1="4" y1="%d" x2="96" y2="%d" stroke="%s" stroke-width="0.5" opacity="0.5"/>' % (y, y, HAY_DARK))
    spots = []
    for _ in range(60):
        if len(spots) >= rng.randint(6, 8):
            break
        r = rng.choice((6, 7, 9, 11))
        x, y = rng.uniform(4 + r, 96 - r), rng.uniform(6 + r, 72 - r)
        if all(math.hypot(x - a, y - b) > r + c + 1 for a, b, c in spots):
            spots.append((x, y, r))
    for x, y, r in spots:
        c = rng.choice(CROCK)
        bowl = r >= 9 and rng.random() < 0.5
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.3"/>' % (x + 2, y + 2, r, SHADOW))
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="1"/>' % (x, y, r, c, INK))
        if bowl:
            parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.35"/>' % (x + 1, y + 1, r - 2.5, INK_SOFT))
            parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" stroke="%s" stroke-width="0.6"/>' % (x, y, r - 4.5, c))
        else:
            parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.6"/>' % (x, y, r * 0.42, SOOT, INK))
        parts.append('<path d="M%.1f,%.1f a%.1f,%.1f 0 0 1 %.1f,%.1f" stroke="%s" stroke-width="0.9" opacity="0.55"/>'
                     % (x - r * 0.7, y - r * 0.2, r * 0.8, r * 0.8, r * 0.6, -r * 0.55, FILL_LIGHT))
    return _svg(w, h, "".join(parts))


def rug_pile(rng):
    w, h = 112, 84
    # Rugs folded and piled, the top one turned back at a corner to show its
    # knots, the ones beneath showing a stepped edge of border.
    n = rng.choice((3, 4, 5))
    parts = ['<rect x="12" y="14" width="96" height="66" fill="%s" opacity="0.3"/>' % SHADOW]
    cols = [rng.choice(RUG) for _ in range(n)]
    for k in range(n):
        o = (n - 1 - k) * 2.6
        a = rng.uniform(-3, 3)
        c = cols[k]
        parts.append('<g transform="rotate(%.1f 56 42)">' % a
                     + '<rect x="%.1f" y="%.1f" width="92" height="62" fill="%s" stroke="%s" stroke-width="1.1"/>' % (8 + o, 8 + o, c, INK)
                     + '<rect x="%.1f" y="%.1f" width="80" height="50" stroke="%s" stroke-width="2" opacity="0.8"/>'
                     % (14 + o, 14 + o, rng.choice((CHEESE, FILL_LIGHT, "#d8cfb8")))
                     + '</g>')
    # The pattern on the top one: a medallion and its corners.
    top = cols[-1]
    parts.append('<ellipse cx="54" cy="39" rx="18" ry="12" fill="%s" stroke="%s" stroke-width="1"/>' % (_mix_hex(top, "#f0e2c4", 0.45), INK_SOFT))
    parts.append('<ellipse cx="54" cy="39" rx="8" ry="5" fill="%s"/>' % top)
    for x, y in ((20, 20), (88, 20), (20, 58), (88, 58)):
        parts.append('<circle cx="%d" cy="%d" r="3" fill="%s" opacity="0.8"/>' % (x, y, _mix_hex(top, "#f0e2c4", 0.45)))
    # Fringes at the short ends.
    for x in (8, 100):
        for y in range(10, 70, 3):
            parts.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="0.7"/>' % (x, y, x + (-4 if x < 50 else 4), y, FILL_LIGHT))
    if rng.random() < 0.6:
        parts.append('<path d="M100,70 L80,70 L100,50 z" fill="%s" stroke="%s" stroke-width="1"/>' % (HEMP, INK))
        for k in range(4):
            parts.append('<line x1="%d" y1="%d" x2="98" y2="%d" stroke="%s" stroke-width="0.5" opacity="0.6"/>' % (86 + k * 3, 68 - k * 0, 68 - (k + 1) * 4, HEMP_DARK))
    return _svg(w, h, "".join(parts))


# ------------------------------------------------------------------ fair day
#
# What comes to the green when the fair does, seen from above at battle scale
# like the market: a carousel under its canopy, a puppet booth with benches
# before it, a ring-toss stall, the strongman's high striker, a fortune
# teller's tent, archery butts, a tilt barrier for the jousting and a skittle
# alley. Added 2026-12-21 (art version 24), with square-grid diagonals.

STRIPE = [("#b8333c", "#f0e6d0"), ("#2f5a8c", "#f0e6d0"), ("#c9a24a", "#7a2f3a"),
          ("#3c6e48", "#f2e2b0"), ("#6a3f80", "#e8c76a")]
STAR = "#f2d77a"


def _wedges(cx, cy, r, n, a0, cols, opacity=1.0):
    """A round canopy in alternating panels, as fairground canvas is sewn."""
    out = []
    for k in range(n):
        a1, a2 = a0 + k * 2 * math.pi / n, a0 + (k + 1) * 2 * math.pi / n
        out.append('<path d="M%.1f,%.1f L%.1f,%.1f A%.1f,%.1f 0 0 1 %.1f,%.1f z" fill="%s" opacity="%.2f"/>'
                   % (cx, cy, cx + math.cos(a1) * r, cy + math.sin(a1) * r, r, r,
                      cx + math.cos(a2) * r, cy + math.sin(a2) * r, cols[k % len(cols)], opacity))
    return "".join(out)


def carousel(rng):
    w = h = 150
    c, r = 75, 62
    a, b = rng.choice(STRIPE)
    n = rng.choice((12, 16, 16, 20))
    a0 = rng.uniform(0, 2 * math.pi)
    parts = ['<circle cx="%d" cy="%d" r="%d" fill="%s" opacity="0.28"/>' % (c + 4, c + 5, r + 6, SHADOW)]
    # The valance hangs past the canopy in scallops, one to a panel, so the
    # outline reads as a fairground ride and not a tent.
    for k in range(n):
        t = a0 + (k + 0.5) * 2 * math.pi / n
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="1"/>'
                     % (c + math.cos(t) * r, c + math.sin(t) * r, math.pi * r / n * 0.95,
                        a if k % 2 else b, INK))
    parts.append('<circle cx="%d" cy="%d" r="%d" fill="%s" stroke="%s" stroke-width="1.4"/>' % (c, c, r, b, INK))
    parts.append(_wedges(c, c, r, n, a0, [a, b]))
    parts.append('<circle cx="%d" cy="%d" r="%d" stroke="%s" stroke-width="1.4"/>' % (c, c, r, INK))
    for k in range(n):
        t = a0 + k * 2 * math.pi / n
        parts.append('<line x1="%d" y1="%d" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.6" opacity="0.6"/>'
                     % (c, c, c + math.cos(t) * r, c + math.sin(t) * r, INK_SOFT))
    # Light from the north-west: the far half of the cone in shade.
    parts.append('<path d="M%.1f,%.1f A%d,%d 0 0 1 %.1f,%.1f L%d,%d Z" fill="%s" opacity="0.22"/>'
                 % (c + r * 0.707, c - r * 0.707, r, r, c - r * 0.707, c + r * 0.707, c, c, INK))
    # The crown: a gilt finial and a pennant.
    parts.append('<circle cx="%d" cy="%d" r="9" fill="%s" stroke="%s" stroke-width="1.2"/>' % (c, c, GILT, INK))
    parts.append('<circle cx="%d" cy="%d" r="3.5" fill="%s"/>' % (c - 2, c - 2, GILT_LIGHT))
    pa = rng.uniform(0, 2 * math.pi)
    parts.append('<path d="M%d,%d L%.1f,%.1f L%.1f,%.1f z" fill="%s" stroke="%s" stroke-width="0.8"/>'
                 % (c, c, c + math.cos(pa) * 22, c + math.sin(pa) * 22,
                    c + math.cos(pa + 0.25) * 14, c + math.sin(pa + 0.25) * 14, a, INK))
    return _svg(w, h, "".join(parts))


def puppet_stage(rng):
    w, h = 110, 104
    a, b = rng.choice(STRIPE)
    parts = ['<rect x="34" y="10" width="46" height="34" fill="%s" opacity="0.3"/>' % SHADOW]
    # The booth from above: a tall striped box with its roof, the playboard
    # sticking out at the front where the puppets work, and the benches set
    # out before it for the children.
    parts.append('<rect x="30" y="6" width="46" height="34" fill="%s" stroke="%s" stroke-width="1.3"/>' % (b, INK))
    for k in range(6):
        if k % 2:
            parts.append('<rect x="%.1f" y="6" width="7.67" height="34" fill="%s"/>' % (30 + k * 7.67, a))
    parts.append('<rect x="30" y="6" width="46" height="34" stroke="%s" stroke-width="1.3"/>' % INK)
    parts.append('<line x1="30" y1="23" x2="76" y2="23" stroke="%s" stroke-width="0.7" opacity="0.6"/>' % INK_SOFT)
    parts.append('<rect x="27" y="40" width="52" height="6" fill="%s" stroke="%s" stroke-width="1.1"/>' % (WOOD_LIGHT, INK))
    # A puppet on the playboard, and its slapstick.
    px = rng.uniform(40, 66)
    parts.append('<circle cx="%.1f" cy="43" r="3.4" fill="%s" stroke="%s" stroke-width="0.8"/>' % (px, "#e8b48c", INK))
    parts.append('<path d="M%.1f,40 l2,-4 l2,4" fill="%s" stroke="%s" stroke-width="0.7"/>' % (px - 2, a, INK))
    parts.append('<line x1="%.1f" y1="44" x2="%.1f" y2="38" stroke="%s" stroke-width="1.4"/>' % (px + 4, px + 11, WOOD_DARK))
    rows = rng.choice((2, 3, 3))
    for k in range(rows):
        y = 58 + k * 15
        wid = 52 + k * 10
        x = 53 - wid / 2
        parts.append('<rect x="%.1f" y="%.1f" width="%.1f" height="6" rx="1" fill="%s" stroke="%s" stroke-width="1"/>' % (x, y, wid, WOOD, INK))
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.6" opacity="0.6"/>'
                     % (x + 2, y + 2, x + wid - 2, y + 2, WOOD_LIGHT))
    # A dropped hat or a sweet on the grass in front.
    if rng.random() < 0.5:
        parts.append('<circle cx="%.1f" cy="%.1f" r="4" fill="%s" stroke="%s" stroke-width="0.8"/>'
                     % (rng.uniform(10, 96), rng.uniform(96, 100), rng.choice(RIBBON), INK))
    return _svg(w, h, "".join(parts))


def ring_toss(rng):
    w, h = 104, 78
    a, b = rng.choice(STRIPE)
    parts = ['<rect x="6" y="6" width="98" height="70" fill="%s" opacity="0.25"/>' % SHADOW]
    # The stall's awning at the back, then its counter, and the pegs inside
    # set out in a grid with prizes on some of them. Rings missed lie in front.
    parts.append('<rect x="2" y="2" width="98" height="16" fill="%s" stroke="%s" stroke-width="1.2"/>' % (b, INK))
    for k in range(7):
        if k % 2 == 0:
            parts.append('<rect x="%.1f" y="2" width="14" height="16" fill="%s"/>' % (2 + k * 14, a))
    parts.append('<rect x="2" y="2" width="98" height="16" stroke="%s" stroke-width="1.2"/>' % INK)
    parts.append('<rect x="4" y="18" width="94" height="38" fill="%s" stroke="%s" stroke-width="1"/>' % (FILL_MID, INK))
    for row in range(3):
        for col in range(6):
            x, y = 14 + col * 15, 26 + row * 11
            prize = rng.random()
            if prize < 0.3:
                parts.append('<circle cx="%d" cy="%d" r="3.6" fill="%s" stroke="%s" stroke-width="0.7"/>'
                             % (x, y, rng.choice(RIBBON), INK))
            else:
                parts.append('<circle cx="%d" cy="%d" r="1.8" fill="%s" stroke="%s" stroke-width="0.6"/>' % (x, y, WOOD_DARK, INK))
            if rng.random() < 0.15:
                parts.append('<circle cx="%d" cy="%d" r="4.4" stroke="%s" stroke-width="1.4"/>' % (x, y, ROPE))
    parts.append('<rect x="2" y="56" width="98" height="8" fill="%s" stroke="%s" stroke-width="1.2"/>' % (WOOD, INK))
    for _ in range(rng.randint(2, 5)):
        parts.append('<circle cx="%.1f" cy="%.1f" r="4.4" stroke="%s" stroke-width="1.6"/>'
                     % (rng.uniform(12, 92), rng.uniform(68, 74), ROPE))
    return _svg(w, h, "".join(parts))


def high_striker(rng):
    w, h = 96, 96
    parts = ['<line x1="48" y1="48" x2="%d" y2="%d" stroke="%s" stroke-width="0.8" opacity="0.7"/>' % (x, y, INK_SOFT)
             for x, y in ((10, 10), (86, 10), (10, 86), (86, 86))]
    for x, y in ((10, 10), (86, 10), (10, 86), (86, 86)):
        parts.append('<circle cx="%d" cy="%d" r="1.8" fill="%s"/>' % (x, y, WOOD_DARK))
    # From above the tower is foreshortened to its top: the bell, with the
    # guy ropes out to stakes, the scale board down one side and the base
    # with its striking pad in front.
    parts.append('<rect x="24" y="60" width="48" height="30" rx="1.5" fill="%s" stroke="%s" stroke-width="1.2"/>' % (WOOD_DARK, INK))
    for k in range(1, 4):
        parts.append('<line x1="24" y1="%.1f" x2="72" y2="%.1f" stroke="%s" stroke-width="0.6" opacity="0.6"/>' % (60 + k * 7.5, 60 + k * 7.5, WOOD))
    parts.append('<rect x="38" y="44" width="20" height="40" rx="2" fill="%s" stroke="%s" stroke-width="1.2"/>' % (WOOD, INK))
    parts.append('<rect x="44" y="50" width="8" height="30" fill="%s" stroke="%s" stroke-width="0.8"/>' % (rng.choice(RIBBON[:4]), INK))
    for k in range(5):
        parts.append('<line x1="44" y1="%d" x2="52" y2="%d" stroke="%s" stroke-width="0.6"/>' % (52 + k * 6, 52 + k * 6, FILL_LIGHT))
    parts.append('<circle cx="48" cy="78" r="6" fill="%s" stroke="%s" stroke-width="1.2"/>' % ("#7a2f2a", INK))
    parts.append('<circle cx="48" cy="44" r="10" fill="%s" stroke="%s" stroke-width="1.3"/>' % (BRASS, INK))
    parts.append('<circle cx="45.5" cy="41.5" r="4" fill="%s"/>' % BRASS_LIGHT)
    parts.append('<circle cx="48" cy="44" r="2" fill="%s"/>' % IRON)
    # The mallet left on the grass.
    side = rng.choice((-1, 1))
    a = math.pi / 2 + rng.uniform(-0.35, 0.35)
    mx, my = 48 + side * 34, 48
    ex, ey = mx + math.cos(a) * 18, my + math.sin(a) * 18
    parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.2"/>' % (mx, my, ex, ey, WOOD_LIGHT))
    parts.append('<rect x="%.1f" y="%.1f" width="12" height="8" rx="1.5" fill="%s" stroke="%s" stroke-width="1" transform="rotate(%.1f %.1f %.1f)"/>'
                 % (ex - 6, ey - 4, WOOD_DARK, INK, math.degrees(a) + 90, ex, ey))
    return _svg(w, h, "".join(parts))


def fortune_tent(rng):
    w = h = 108
    c, r = 54, 40
    cloth = rng.choice(("#4a2f66", "#2f3a66", "#66283a"))
    n = rng.choice((6, 8))
    a0 = rng.uniform(0, 2 * math.pi)
    pts = [(c + math.cos(a0 + k * 2 * math.pi / n) * r, c + math.sin(a0 + k * 2 * math.pi / n) * r) for k in range(n)]
    parts = ['<polygon points="%s" fill="%s" opacity="0.3" transform="translate(4 5)"/>' % (_pts(pts), SHADOW)]
    # A small many-sided tent in dark cloth sewn with stars, its door flap
    # pinned back on the south to show the table and the crystal ball.
    parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.4"/>' % (_pts(pts), cloth, INK))
    for x, y in pts:
        parts.append('<line x1="%d" y1="%d" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.7" opacity="0.7"/>' % (c, c, x, y, GILT))
    for _ in range(rng.randint(7, 12)):
        t, d = rng.random() * 2 * math.pi, r * 0.85 * math.sqrt(rng.random())
        x, y = c + math.cos(t) * d, c + math.sin(t) * d
        s_ = rng.uniform(1.6, 2.6)
        parts.append('<path d="M%.1f,%.1f l%.1f,%.1f l%.1f,%.1f l%.1f,%.1f z" fill="%s"/>'
                     % (x, y - s_, s_ * 0.4, s_ * 0.6, s_ * 0.6, s_ * 0.4, -s_, 0, STAR)
                     + '<path d="M%.1f,%.1f l%.1f,%.1f l%.1f,%.1f l%.1f,%.1f z" fill="%s"/>'
                     % (x, y + s_, -s_ * 0.4, -s_ * 0.6, -s_ * 0.6, -s_ * 0.4, s_, 0, STAR))
    parts.append('<path d="M%.1f,%.1f A%d,%d 0 0 1 %.1f,%.1f L%d,%d Z" fill="%s" opacity="0.25"/>'
                 % (c + r * 0.707, c - r * 0.707, r, r, c - r * 0.707, c + r * 0.707, c, c, INK))
    # The door, the table inside it and the ball on the table.
    parts.append('<path d="M%d,%d L%d,%d L%d,%d Z" fill="%s" stroke="%s" stroke-width="1"/>'
                 % (c - 12, c + r - 4, c, c + 14, c + 12, c + r - 4, "#2a1a20", INK))
    parts.append('<circle cx="%d" cy="%d" r="6" fill="%s" stroke="%s" stroke-width="0.8"/>' % (c, c + 26, WOOD, INK))
    parts.append('<circle cx="%d" cy="%d" r="3" fill="%s" stroke="%s" stroke-width="0.6"/>' % (c, c + 26, GLASS, INK))
    parts.append('<circle cx="%d" cy="%d" r="1" fill="%s"/>' % (c - 1, c + 25, GLASS_LIGHT))
    parts.append('<path d="M%d,%d L%d,%d L%d,%d" fill="%s" stroke="%s" stroke-width="1"/>'
                 % (c - 12, c + r - 4, c - 18, c + r + 6, c - 4, c + r + 4, cloth, INK))
    parts.append('<circle cx="%d" cy="%d" r="4" fill="%s" stroke="%s" stroke-width="1"/>' % (c, c, GILT, INK))
    return _svg(w, h, "".join(parts))


def _target(cx, cy, r):
    out = []
    # Seen from above the face is foreshortened to a band, so the rings are
    # ellipses, wide and shallow.
    for k, col in enumerate(("#f0ece0", "#2a2a2a", "#3c6aa8", "#b8333c", "#e0b83c")):
        f = 1 - k * 0.19
        out.append('<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="%.1f" fill="%s" stroke="%s" stroke-width="%.1f"/>'
                   % (cx, cy, r * f, r * 0.26 * f, col, INK, 0.9 if k == 0 else 0.4))
    return "".join(out)


def archery_butts(rng):
    w, h = 124, 72
    parts = []
    n = rng.choice((2, 3, 3))
    gap = 112 / n
    # Straw bales with the targets pinned to their faces, all turned to the
    # shooting line at the south, arrows in them and a few that missed.
    for k in range(n):
        x = 6 + k * gap + gap / 2 - 16
        parts.append('<rect x="%.1f" y="%d" width="32" height="20" fill="%s" opacity="0.3"/>' % (x + 3, 9, SHADOW))
        parts.append('<rect x="%.1f" y="6" width="32" height="20" rx="2" fill="%s" stroke="%s" stroke-width="1.2"/>' % (x, HAY, INK))
        for j in range(4):
            parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.6"/>'
                         % (x + 2, 9 + j * 5, x + 30, 9 + j * 5, HAY_DARK))
        parts.append('<rect x="%.1f" y="24" width="32" height="5" fill="%s" stroke="%s" stroke-width="0.8"/>' % (x, "#e8e0c8", INK))
        parts.append(_target(x + 16, 26.5, 11))
        for _ in range(rng.randint(1, 4)):
            ax, ay = x + 16 + rng.uniform(-10, 10), 26 + rng.uniform(-0.5, 2)
            parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.9"/>'
                         % (ax, ay, ax + rng.uniform(-2, 2), ay + 9, WOOD_DARK))
            parts.append('<path d="M%.1f,%.1f l-1.6,2 l3.2,0 z" fill="%s"/>' % (ax, ay + 9, rng.choice(("#f0ece0", "#b8333c"))))
    # The shooting line, pegged.
    parts.append('<line x1="6" y1="66" x2="118" y2="66" stroke="%s" stroke-width="1" stroke-dasharray="4 3"/>' % FILL_LIGHT)
    parts.append('<circle cx="6" cy="66" r="2" fill="%s"/><circle cx="118" cy="66" r="2" fill="%s"/>' % (WOOD_DARK, WOOD_DARK))
    if rng.random() < 0.7:
        ax, ay = rng.uniform(20, 104), rng.uniform(38, 54)
        a = rng.uniform(-0.4, 0.4) - math.pi / 2
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.9"/>'
                     % (ax, ay, ax + math.cos(a) * 12, ay + math.sin(a) * 12, WOOD_DARK))
    return _svg(w, h, "".join(parts))


def tilt_barrier(rng):
    w, h = 210, 44
    a, b = rng.choice(STRIPE)
    parts = ['<rect x="12" y="22" width="190" height="8" fill="%s" opacity="0.25"/>' % SHADOW]
    # The tilt: a long wooden barrier the knights ride either side of, a
    # post every few yards, the rails painted in the house colours, and a
    # striped pole at each end with its pennant.
    parts.append('<rect x="8" y="17" width="190" height="8" fill="%s" stroke="%s" stroke-width="1.2"/>' % (b, INK))
    for k in range(0, 19, 2):
        parts.append('<rect x="%.1f" y="17" width="10" height="8" fill="%s"/>' % (8 + k * 10, a))
    parts.append('<rect x="8" y="17" width="190" height="8" stroke="%s" stroke-width="1.2"/>' % INK)
    for k in range(6):
        x = 8 + k * 38
        parts.append('<rect x="%.1f" y="15" width="5" height="12" fill="%s" stroke="%s" stroke-width="0.9"/>' % (x - 2.5, WOOD_DARK, INK))
    for x in (8, 198):
        parts.append('<circle cx="%d" cy="21" r="5" fill="%s" stroke="%s" stroke-width="1.1"/>' % (x, a, INK))
        parts.append('<circle cx="%d" cy="21" r="2" fill="%s"/>' % (x, GILT))
    parts.append('<path d="M8,17 L1,9 L9,11 z" fill="%s" stroke="%s" stroke-width="0.7"/>' % (b, INK))
    parts.append('<path d="M198,25 L205,33 L197,31 z" fill="%s" stroke="%s" stroke-width="0.7"/>' % (b, INK))
    # A broken lance in the sand beside it, now and then.
    if rng.random() < 0.6:
        x = rng.uniform(40, 160)
        y = rng.choice((6, 36))
        parts.append('<line x1="%.1f" y1="%d" x2="%.1f" y2="%d" stroke="%s" stroke-width="2.4"/>' % (x, y, x + 22, y + 2, WOOD_LIGHT))
        parts.append('<line x1="%.1f" y1="%d" x2="%.1f" y2="%d" stroke="%s" stroke-width="2.4"/>' % (x + 26, y + 3, x + 36, y + 5, WOOD_LIGHT))
    return _svg(w, h, "".join(parts))


def skittle_alley(rng):
    w, h = 54, 160
    parts = ['<rect x="10" y="6" width="38" height="150" fill="%s" opacity="0.25"/>' % SHADOW]
    # A boarded lane with a gutter either side, the nine pins set in a
    # diamond at the far end -- some already down -- and the ball at the
    # near end waiting for the next throw.
    parts.append('<rect x="6" y="2" width="38" height="150" fill="%s" stroke="%s" stroke-width="1.2"/>' % (WOOD_DARK, INK))
    parts.append('<rect x="11" y="2" width="28" height="150" fill="%s" stroke="%s" stroke-width="0.8"/>' % (WOOD_LIGHT, INK))
    for x in (18, 25, 32):
        parts.append('<line x1="%d" y1="4" x2="%d" y2="150" stroke="%s" stroke-width="0.6" opacity="0.6"/>' % (x, x, WOOD))
    down = rng.randint(0, 5)
    spots = [(25, 14), (19, 20), (31, 20), (13, 26), (25, 26), (37, 26), (19, 32), (31, 32), (25, 38)]
    fallen = set(rng.sample(range(9), down))
    for k, (x, y) in enumerate(spots):
        if k in fallen:
            a = rng.uniform(0, 2 * math.pi)
            parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="3.2"/>'
                         % (x, y, x + math.cos(a) * 7, y + math.sin(a) * 7, INK))
            parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2"/>'
                         % (x, y, x + math.cos(a) * 7, y + math.sin(a) * 7, FILL_LIGHT))
        else:
            parts.append('<circle cx="%d" cy="%d" r="2.6" fill="%s" stroke="%s" stroke-width="0.8"/>' % (x, y, FILL_LIGHT, INK))
    by = rng.uniform(110, 140)
    parts.append('<circle cx="25" cy="%.1f" r="5" fill="%s" stroke="%s" stroke-width="1"/>' % (by, "#5a3a22", INK))
    parts.append('<circle cx="23.5" cy="%.1f" r="1.6" fill="%s" opacity="0.6"/>' % (by - 1.5, FILL_LIGHT))
    parts.append('<line x1="11" y1="146" x2="39" y2="146" stroke="%s" stroke-width="1.2"/>' % FILL_LIGHT)
    return _svg(w, h, "".join(parts))

# ------------------------------------------------------------------ menagerie
#
# The beasts that travel with a fair, or are kept by a lord who likes to be
# seen keeping them, from above at battle scale: a cage wagon, a bear pit, an
# aviary, a hurdle pen, a tethering post, a snake charmer's basket, a
# falconer's bow perch and a beast crate. Added 2026-12-22 (art version 25),
# with difficult terrain on square maps.

PELT = ["#b98a4a", "#8a6038", "#5e4630", "#c9a46a"]
BARS = "#3e3a36"


def _beast(cx, cy, r, colour, a, mane=None):
    """A big cat or a bear asleep, from above: a curled body, the head tucked
    against it, a tail laid round. Turned to `a` so no two cages match."""
    ca, sa = math.cos(a), math.sin(a)
    rot = lambda x, y: (cx + x * ca - y * sa, cy + x * sa + y * ca)
    out = []
    bx, by = rot(0, 0)
    out.append('<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="%.1f" transform="rotate(%.1f %.1f %.1f)" fill="%s" stroke="%s" stroke-width="1.1"/>'
               % (bx, by, r, r * 0.62, math.degrees(a), bx, by, colour, INK))
    hx, hy = rot(r * 0.85, -r * 0.35)
    if mane:
        out.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="1"/>' % (hx, hy, r * 0.5, mane, INK))
    out.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="1"/>' % (hx, hy, r * 0.34, colour, INK))
    for side in (-1, 1):
        ex, ey = rot(r * 0.95, -r * 0.35 + side * r * 0.24)
        out.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.7"/>' % (ex, ey, r * 0.1, colour, INK))
    t0, t1, t2 = rot(-r * 0.9, 0), rot(-r * 0.7, r * 0.75), rot(r * 0.1, r * 0.8)
    out.append('<path d="M%.1f,%.1f Q%.1f,%.1f %.1f,%.1f" stroke="%s" stroke-width="%.1f"/>'
               % (t0[0], t0[1], t1[0], t1[1], t2[0], t2[1], _shade_hex(colour, -0.2), max(1.6, r * 0.12)))
    lx, ly = rot(-r * 0.2, -r * 0.2)
    out.append('<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="%.1f" fill="%s" opacity="0.35"/>' % (lx, ly, r * 0.5, r * 0.25, FILL_LIGHT))
    return "".join(out)


def cage_wagon(rng):
    w, h = 100, 168
    body, light, dark = _wood(rng)
    parts = ['<rect x="18" y="52" width="76" height="112" fill="%s" opacity="0.26"/>' % SHADOW]
    # Shafts to the north for the horse, then the wheels either side, the
    # floor of the cage under its straw, the beast, and the bars over it all.
    parts.append('<line x1="36" y1="2" x2="40" y2="50" stroke="%s" stroke-width="3"/>' % dark)
    parts.append('<line x1="64" y1="2" x2="60" y2="50" stroke="%s" stroke-width="3"/>' % dark)
    parts.append('<line x1="36" y1="10" x2="64" y2="10" stroke="%s" stroke-width="2"/>' % dark)
    for x in (2, 89):
        parts.append(_wheel(x + 4.5, 102, 9, 46, WOOD_DARK))
    parts.append('<rect x="12" y="46" width="76" height="114" fill="%s" stroke="%s" stroke-width="1.4"/>' % (body, INK))
    parts.append('<rect x="17" y="51" width="66" height="104" fill="%s"/>' % HAY_DARK)
    for _ in range(26):
        x, y = rng.uniform(19, 81), rng.uniform(53, 153)
        a = rng.uniform(0, math.pi)
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.9" opacity="0.8"/>'
                     % (x, y, x + math.cos(a) * 6, y + math.sin(a) * 6, rng.choice((HAY, HAY_LIGHT))))
    kind = rng.choice(("lion", "bear", "wolf"))
    colour = {"lion": PELT[0], "bear": PELT[2], "wolf": "#8c8a84"}[kind]
    parts.append(_beast(50, 104, 24, colour, rng.uniform(0, 2 * math.pi), mane=PELT[1] if kind == "lion" else None))
    # The bars, iron, with a cross-strap every few to keep them straight.
    for k in range(9):
        x = 17 + k * 66 / 8
        parts.append('<line x1="%.1f" y1="51" x2="%.1f" y2="155" stroke="%s" stroke-width="2.2"/>' % (x, x, BARS))
    for y in (51, 85, 120, 155):
        parts.append('<line x1="17" y1="%d" x2="83" y2="%d" stroke="%s" stroke-width="2.6"/>' % (y, y, BARS))
    parts.append('<rect x="12" y="46" width="76" height="114" stroke="%s" stroke-width="1.4"/>' % INK)
    parts.append('<line x1="13" y1="47" x2="87" y2="47" stroke="%s" stroke-width="1.2" opacity="0.8"/>' % light)
    # The keeper's step and its padlock at the back.
    parts.append('<rect x="38" y="160" width="24" height="6" fill="%s" stroke="%s" stroke-width="1"/>' % (dark, INK))
    parts.append('<rect x="47" y="153" width="6" height="7" rx="1.5" fill="%s" stroke="%s" stroke-width="0.8"/>' % (BRASS, INK))
    return _svg(w, h, "".join(parts))


def bear_pit(rng):
    w = h = 180
    c, r = 90, 84
    parts = ['<circle cx="%d" cy="%d" r="%d" fill="%s" opacity="0.25"/>' % (c + 4, c + 5, r, SHADOW)]
    # A round wall of stones, the sanded floor a good way below it -- shaded
    # under the north-west lip, where the light does not reach -- with the
    # pole the bear climbs, its trough, and what it left of its dinner.
    parts.append('<circle cx="%d" cy="%d" r="%d" fill="%s" stroke="%s" stroke-width="1.4"/>' % (c, c, r, STONE, INK))
    n = rng.randint(22, 28)
    a0 = rng.uniform(0, 1)
    for k in range(n):
        a1 = a0 + k * 2 * math.pi / n
        x1, y1 = c + math.cos(a1) * (r - 14), c + math.sin(a1) * (r - 14)
        x2, y2 = c + math.cos(a1) * r, c + math.sin(a1) * r
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.8" opacity="0.7"/>' % (x1, y1, x2, y2, STONE_DARK))
    parts.append('<circle cx="%d" cy="%d" r="%d" stroke="%s" stroke-width="0.8" opacity="0.7"/>' % (c, c, r - 7, STONE_DARK))
    parts.append('<circle cx="%d" cy="%d" r="%d" fill="%s" stroke="%s" stroke-width="1.3"/>' % (c, c, r - 14, SAND, INK))
    parts.append('<path d="M%.1f,%.1f A%d,%d 0 0 1 %.1f,%.1f A%d,%d 0 0 0 %.1f,%.1f z" fill="%s" opacity="0.35"/>'
                 % (c - (r - 14) * 0.707, c + (r - 14) * 0.707, r - 14, r - 14, c + (r - 14) * 0.707, c - (r - 14) * 0.707,
                    r - 2, r - 2, c - (r - 14) * 0.707, c + (r - 14) * 0.707, SHADOW))
    # The climbing pole: a stripped trunk with stubs of branch.
    px, py = c + rng.uniform(-14, 14), c + rng.uniform(-14, 14)
    for k in range(4):
        a = rng.uniform(0, 2 * math.pi)
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="3"/>'
                     % (px, py, px + math.cos(a) * 16, py + math.sin(a) * 16, TRUNK))
    parts.append('<circle cx="%.1f" cy="%.1f" r="8" fill="%s" stroke="%s" stroke-width="1.1"/>' % (px, py, WOOD_LIGHT, INK))
    parts.append('<circle cx="%.1f" cy="%.1f" r="4" stroke="%s" stroke-width="0.7"/>' % (px, py, WOOD_DARK))
    # The trough against the wall, and bones.
    ta = rng.uniform(0, 2 * math.pi)
    tx, ty = c + math.cos(ta) * (r - 30), c + math.sin(ta) * (r - 30)
    parts.append('<rect x="%.1f" y="%.1f" width="28" height="12" rx="2" transform="rotate(%.1f %.1f %.1f)" fill="%s" stroke="%s" stroke-width="1"/>'
                 % (tx - 14, ty - 6, math.degrees(ta) + 90, tx, ty, WOOD_DARK, INK))
    parts.append('<rect x="%.1f" y="%.1f" width="22" height="7" rx="1.5" transform="rotate(%.1f %.1f %.1f)" fill="%s" opacity="0.9"/>'
                 % (tx - 11, ty - 3.5, math.degrees(ta) + 90, tx, ty, WATER))
    for _ in range(rng.randint(2, 4)):
        a, d = rng.uniform(0, 2 * math.pi), rng.uniform(20, r - 30)
        x, y = c + math.cos(a) * d, c + math.sin(a) * d
        b = rng.uniform(0, math.pi)
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.4"/>'
                     % (x, y, x + math.cos(b) * 9, y + math.sin(b) * 9, "#ece4d0"))
    a = ta + math.pi + rng.uniform(-0.6, 0.6)
    parts.append(_beast(c + math.cos(a) * 36, c + math.sin(a) * 36, 22, PELT[2], rng.uniform(0, 2 * math.pi)))
    return _svg(w, h, "".join(parts))


def aviary(rng):
    w = h = 130
    c, r = 65, 58
    parts = ['<circle cx="%d" cy="%d" r="%d" fill="%s" opacity="0.24"/>' % (c + 4, c + 5, r, SHADOW)]
    # A domed cage of wire on a round plinth: the floor and its perches seen
    # through the mesh, a few birds, then the ribs of the dome and the rings
    # between them, and the finial on top.
    parts.append('<circle cx="%d" cy="%d" r="%d" fill="%s" stroke="%s" stroke-width="1.4"/>' % (c, c, r, STONE, INK))
    parts.append('<circle cx="%d" cy="%d" r="%d" fill="%s"/>' % (c, c, r - 5, "#b8ad8c"))
    for _ in range(rng.randint(2, 3)):
        a = rng.uniform(0, math.pi)
        d = rng.uniform(-18, 18)
        x0, y0 = c + math.cos(a) * 40 - math.sin(a) * d, c + math.sin(a) * 40 + math.cos(a) * d
        x1, y1 = c - math.cos(a) * 40 - math.sin(a) * d, c - math.sin(a) * 40 + math.cos(a) * d
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.4"/>' % (x0, y0, x1, y1, TRUNK))
    birds = ["#d8432f", "#2f7ab8", "#f0c43a", "#3c9a5c", "#f2ead8"]
    for _ in range(rng.randint(4, 7)):
        a, d = rng.uniform(0, 2 * math.pi), rng.uniform(6, 40)
        x, y, t = c + math.cos(a) * d, c + math.sin(a) * d, rng.uniform(0, 2 * math.pi)
        parts.append('<ellipse cx="%.1f" cy="%.1f" rx="4.6" ry="2.6" transform="rotate(%.1f %.1f %.1f)" fill="%s" stroke="%s" stroke-width="0.6"/>'
                     % (x, y, math.degrees(t), x, y, rng.choice(birds), INK))
    ribs = rng.choice((12, 16))
    for k in range(ribs):
        a = k * 2 * math.pi / ribs
        parts.append('<line x1="%d" y1="%d" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.1"/>'
                     % (c, c, c + math.cos(a) * (r - 4), c + math.sin(a) * (r - 4), BARS))
    for rr in (14, 28, 42, r - 4):
        parts.append('<circle cx="%d" cy="%d" r="%d" stroke="%s" stroke-width="%.1f"/>' % (c, c, rr, BARS, 1.6 if rr == r - 4 else 0.8))
    # The dome is lit from the north-west, so its far side darker.
    parts.append('<path d="M%.1f,%.1f A%d,%d 0 0 1 %.1f,%.1f z" fill="%s" opacity="0.18"/>'
                 % (c + (r - 4) * 0.707, c - (r - 4) * 0.707, r - 4, r - 4, c - (r - 4) * 0.707, c + (r - 4) * 0.707, INK))
    parts.append('<circle cx="%d" cy="%d" r="6" fill="%s" stroke="%s" stroke-width="1"/>' % (c, c, GILT, INK))
    parts.append('<circle cx="%d" cy="%d" r="2.4" fill="%s"/>' % (c - 1.5, c - 1.5, GILT_LIGHT))
    # The keeper's door on the south side.
    parts.append('<rect x="%d" y="%d" width="16" height="6" fill="%s" stroke="%s" stroke-width="0.9"/>' % (c - 8, c + r - 6, WOOD, INK))
    return _svg(w, h, "".join(parts))


def animal_pen(rng):
    w, h = 150, 140
    parts = ['<rect x="8" y="8" width="140" height="130" fill="%s" opacity="0.2"/>' % SHADOW]
    # Wattle hurdles round a square of straw: each side a run of hurdles, the
    # stakes showing at their joints and the withies woven between them. A
    # gap with a gate on the south side, a hay rack, and its beast.
    parts.append('<rect x="6" y="6" width="136" height="126" fill="%s"/>' % HAY_DARK)
    for _ in range(80):
        x, y, a = rng.uniform(9, 139), rng.uniform(9, 129), rng.uniform(0, math.pi)
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.9" opacity="0.75"/>'
                     % (x, y, x + math.cos(a) * 7, y + math.sin(a) * 7, rng.choice((HAY, HAY_LIGHT, SOIL))))
    for _ in range(rng.randint(2, 4)):
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.6"/>'
                     % (rng.uniform(20, 128), rng.uniform(20, 118), rng.uniform(5, 10), SOIL_DARK))
    gate = rng.uniform(40, 90)

    def hurdle(x0, y0, x1, y1):
        out = ['<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="5"/>' % (x0, y0, x1, y1, INK),
               '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="3.4"/>' % (x0, y0, x1, y1, WICKER)]
        ln = math.hypot(x1 - x0, y1 - y0)
        n = max(1, int(ln / 5))
        for k in range(n):
            t = (k + 0.5) / n
            x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
            nx, ny = -(y1 - y0) / ln, (x1 - x0) / ln
            sd = 1.2 if k % 2 else -1.2
            out.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.9"/>'
                       % (x - (x1 - x0) / ln * 2 + nx * sd, y - (y1 - y0) / ln * 2 + ny * sd,
                          x + (x1 - x0) / ln * 2 - nx * sd, y + (y1 - y0) / ln * 2 - ny * sd, WICKER_DARK))
        for t in (0, 1):
            out.append('<circle cx="%.1f" cy="%.1f" r="2.6" fill="%s" stroke="%s" stroke-width="0.7"/>'
                       % (x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, WOOD_DARK, INK))
        return "".join(out)

    for k in range(3):
        parts.append(hurdle(6 + k * 45.3, 6, 6 + (k + 1) * 45.3, 6))
        parts.append(hurdle(6, 6 + k * 42, 6, 6 + (k + 1) * 42))
        parts.append(hurdle(142, 6 + k * 42, 142, 6 + (k + 1) * 42))
    parts.append(hurdle(6, 132, gate, 132))
    parts.append(hurdle(gate + 30, 132, 142, 132))
    # The gate, swung half open.
    parts.append('<line x1="%.1f" y1="132" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="3.2"/>' % (gate, gate + 22, 132 + 18, WOOD))
    parts.append('<line x1="%.1f" y1="132" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.8"/>' % (gate, gate + 22, 132 + 18, INK))
    # The hay rack on the north hurdles.
    parts.append('<rect x="56" y="10" width="40" height="12" fill="%s" stroke="%s" stroke-width="1"/>' % (HAY, INK))
    for k in range(7):
        parts.append('<line x1="%.1f" y1="10" x2="%.1f" y2="22" stroke="%s" stroke-width="1"/>' % (58 + k * 6, 58 + k * 6, WOOD_DARK))
    beast = rng.choice(("goat", "sheep", "none", "goat"))
    if beast != "none":
        x, y, a = rng.uniform(40, 108), rng.uniform(50, 100), rng.uniform(0, 2 * math.pi)
        col = "#f0e8d8" if beast == "sheep" else rng.choice(("#d8cbb0", "#6e5a44", "#f2ece0"))
        ca, sa = math.cos(a), math.sin(a)
        parts.append('<ellipse cx="%.1f" cy="%.1f" rx="15" ry="9" transform="rotate(%.1f %.1f %.1f)" fill="%s" stroke="%s" stroke-width="1"/>'
                     % (x, y, math.degrees(a), x, y, col, INK))
        hx, hy = x + ca * 17, y + sa * 17
        parts.append('<ellipse cx="%.1f" cy="%.1f" rx="6" ry="4.4" transform="rotate(%.1f %.1f %.1f)" fill="%s" stroke="%s" stroke-width="0.9"/>'
                     % (hx, hy, math.degrees(a), hx, hy, "#3a302a" if beast == "sheep" else col, INK))
        if beast == "goat":
            for sd in (-1, 1):
                parts.append('<path d="M%.1f,%.1f q%.1f,%.1f %.1f,%.1f" stroke="%s" stroke-width="1.3"/>'
                             % (hx - ca * 2 - sa * sd * 2, hy - sa * 2 + ca * sd * 2, -ca * 5, -sa * 5,
                                -ca * 7 - sa * sd * 3, -sa * 7 + ca * sd * 3, INK_SOFT))
    return _svg(w, h, "".join(parts))


def tethering_post(rng):
    w = h = 110
    c = 55
    parts = []
    # The ground worn bare in a ring as far as the chain reaches, the post in
    # the middle with its iron ring, the chain lying out, a bucket of water.
    reach = rng.uniform(38, 46)
    parts.append('<circle cx="%d" cy="%d" r="%.1f" fill="%s" opacity="0.55"/>' % (c, c, reach + 4, SOIL))
    parts.append('<circle cx="%d" cy="%d" r="%.1f" stroke="%s" stroke-width="3" opacity="0.5"/>' % (c, c, reach - 2, SOIL_DARK))
    for _ in range(14):
        a, d = rng.uniform(0, 2 * math.pi), rng.uniform(8, reach)
        x, y = c + math.cos(a) * d, c + math.sin(a) * d
        parts.append('<path d="M%.1f,%.1f l1.6,-2.4 l1.6,2.4" stroke="%s" stroke-width="0.9" opacity="0.6"/>' % (x, y, SOIL_DARK))
    a = rng.uniform(0, 2 * math.pi)
    d = rng.uniform(22, reach - 4)
    ex, ey = c + math.cos(a) * d, c + math.sin(a) * d
    links = int(d / 4)
    for k in range(1, links):
        t = k / links
        x = c + (ex - c) * t + math.sin(t * math.pi) * 4 * math.cos(a + 1.57)
        y = c + (ey - c) * t + math.sin(t * math.pi) * 4 * math.sin(a + 1.57)
        parts.append('<ellipse cx="%.1f" cy="%.1f" rx="2.2" ry="1.3" transform="rotate(%.1f %.1f %.1f)" stroke="%s" stroke-width="0.9"/>'
                     % (x, y, math.degrees(a) + (90 if k % 2 else 0), x, y, IRON))
    parts.append('<circle cx="%.1f" cy="%.1f" r="4" stroke="%s" stroke-width="1.8"/>' % (ex, ey, IRON))
    parts.append('<circle cx="%d" cy="%d" r="10" fill="%s" opacity="0.3"/>' % (c + 3, c + 4, SHADOW))
    parts.append('<circle cx="%d" cy="%d" r="9" fill="%s" stroke="%s" stroke-width="1.3"/>' % (c, c, WOOD, INK))
    parts.append('<circle cx="%d" cy="%d" r="5" stroke="%s" stroke-width="0.7"/>' % (c, c, WOOD_DARK))
    parts.append('<circle cx="%d" cy="%d" r="11.5" stroke="%s" stroke-width="2"/>' % (c, c, IRON))
    ba = a + math.pi + rng.uniform(-0.8, 0.8)
    bx, by = c + math.cos(ba) * (reach + 2), c + math.sin(ba) * (reach + 2)
    bx, by = min(max(bx, 12), w - 12), min(max(by, 12), h - 12)
    parts.append('<circle cx="%.1f" cy="%.1f" r="9" fill="%s" stroke="%s" stroke-width="1.2"/>' % (bx, by, WOOD_DARK, INK))
    parts.append('<circle cx="%.1f" cy="%.1f" r="6.6" fill="%s"/>' % (bx, by, WATER))
    parts.append('<circle cx="%.1f" cy="%.1f" r="8.2" stroke="%s" stroke-width="1"/>' % (bx, by, IRON))
    return _svg(w, h, "".join(parts))


def snake_basket(rng):
    w, h = 100, 80
    parts = ['<circle cx="40" cy="42" r="26" fill="%s" opacity="0.26"/>' % SHADOW]
    # A rush mat, the charmer's round basket with the snake reared out of it,
    # its lid set down beside, and the gourd pipe left on the mat.
    parts.append('<rect x="4" y="8" width="92" height="66" rx="3" fill="%s" stroke="%s" stroke-width="1"/>' % ("#c8a46a", INK))
    for k in range(1, 9):
        parts.append('<line x1="4" y1="%.1f" x2="96" y2="%.1f" stroke="%s" stroke-width="0.6" opacity="0.5"/>' % (8 + k * 7.3, 8 + k * 7.3, WICKER_DARK))
    parts.append('<circle cx="36" cy="38" r="24" fill="%s" stroke="%s" stroke-width="1.3"/>' % (WICKER, INK))
    for rr in (20, 15.5):
        parts.append('<circle cx="36" cy="38" r="%.1f" stroke="%s" stroke-width="1" opacity="0.8"/>' % (rr, WICKER_DARK))
    parts.append('<circle cx="36" cy="38" r="12" fill="%s"/>' % SHADOW)
    col = rng.choice(("#6a8a3a", "#a8843e", "#4a4a3a", "#8a3a2a"))
    band = _shade_hex(col, 0.45)
    # The coil in the mouth of the basket, then the neck rising to the hood.
    parts.append('<circle cx="36" cy="38" r="8" stroke="%s" stroke-width="5"/>' % col)
    parts.append('<circle cx="36" cy="38" r="8" stroke="%s" stroke-width="1.2" stroke-dasharray="2 4"/>' % band)
    a = rng.uniform(-0.6, 0.6)
    hx, hy = 36 + math.cos(a) * 4, 38 + math.sin(a) * 4 - 4
    parts.append('<ellipse cx="%.1f" cy="%.1f" rx="7" ry="5" fill="%s" stroke="%s" stroke-width="1"/>' % (hx, hy, col, INK))
    parts.append('<ellipse cx="%.1f" cy="%.1f" rx="3" ry="2.2" fill="%s"/>' % (hx, hy, band))
    parts.append('<path d="M%.1f,%.1f l3,-2 M%.1f,%.1f l3,2" stroke="#c0392b" stroke-width="0.8"/>' % (hx + 6.5, hy, hx + 6.5, hy))
    # The lid.
    parts.append('<circle cx="76" cy="28" r="14" fill="%s" stroke="%s" stroke-width="1.2"/>' % (WICKER, INK))
    parts.append('<circle cx="76" cy="28" r="9" stroke="%s" stroke-width="0.9" opacity="0.8"/>' % WICKER_DARK)
    parts.append('<circle cx="76" cy="28" r="3" fill="%s" stroke="%s" stroke-width="0.8"/>' % (WICKER_DARK, INK))
    # The pipe: a gourd with two reeds.
    gx, gy = rng.uniform(64, 74), rng.uniform(54, 60)
    parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2"/>' % (gx, gy, gx + 18, gy + 2, WOOD_DARK))
    parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2"/>' % (gx, gy + 3, gx + 18, gy + 6, WOOD_DARK))
    parts.append('<ellipse cx="%.1f" cy="%.1f" rx="8" ry="6" fill="%s" stroke="%s" stroke-width="1"/>' % (gx - 4, gy + 2, "#c89a4a", INK))
    return _svg(w, h, "".join(parts))


def falconry_perch(rng):
    w, h = 96, 80
    parts = []
    # A falconer's bow perch: a hoop of ash with both ends in the ground, a
    # hawk sat on its crown with her jesses tied to the ring, and a block
    # perch beside it for a second bird.
    parts.append('<ellipse cx="44" cy="46" rx="28" ry="10" fill="%s" opacity="0.25"/>' % SHADOW)
    parts.append('<path d="M14,40 Q40,22 66,40" stroke="%s" stroke-width="6"/>' % INK)
    parts.append('<path d="M14,40 Q40,22 66,40" stroke="%s" stroke-width="4"/>' % WOOD_LIGHT)
    parts.append('<path d="M16,38 Q40,22 64,38" stroke="%s" stroke-width="1.2" opacity="0.7"/>' % FILL_LIGHT)
    for x in (14, 66):
        parts.append('<circle cx="%d" cy="40" r="3" fill="%s" stroke="%s" stroke-width="0.8"/>' % (x, WOOD_DARK, INK))
    parts.append('<circle cx="40" cy="31" r="3.4" stroke="%s" stroke-width="1.6"/>' % IRON)
    col = rng.choice(("#7a5634", "#8a6a48", "#5e4a3a", "#d8d0c0"))
    a = rng.uniform(-0.5, 0.5)
    bx, by = 40 + math.sin(a) * 2, 30
    # Wings folded over the back, the tail fanned past the bow, the head.
    parts.append('<path d="M%.1f,%.1f l-5,14 l10,0 z" fill="%s" stroke="%s" stroke-width="0.9"/>' % (bx, by + 4, _shade_hex(col, -0.15), INK))
    parts.append('<ellipse cx="%.1f" cy="%.1f" rx="7.5" ry="10" fill="%s" stroke="%s" stroke-width="1.1"/>' % (bx, by, col, INK))
    for k in range(3):
        parts.append('<path d="M%.1f,%.1f q4,2 8,0" stroke="%s" stroke-width="0.8" opacity="0.7"/>' % (bx - 4, by - 2 + k * 4, _shade_hex(col, -0.35)))
    parts.append('<circle cx="%.1f" cy="%.1f" r="4.6" fill="%s" stroke="%s" stroke-width="1"/>' % (bx, by - 10, _shade_hex(col, -0.2), INK))
    parts.append('<path d="M%.1f,%.1f l1.6,-3 l1.6,3" fill="%s" stroke="%s" stroke-width="0.6"/>' % (bx - 1.6, by - 13.5, "#e0b83c", INK))
    if rng.random() < 0.5:
        parts.append('<path d="M%.1f,%.1f a4.6,4.6 0 0 1 9.2,0 z" fill="%s" stroke="%s" stroke-width="0.7"/>' % (bx - 4.6, by - 10, LEATHER, INK))
    # The block perch.
    parts.append('<circle cx="80" cy="64" r="9" fill="%s" opacity="0.28"/>' % SHADOW)
    parts.append('<circle cx="78" cy="62" r="8" fill="%s" stroke="%s" stroke-width="1.2"/>' % (STONE, INK))
    parts.append('<circle cx="78" cy="62" r="5" fill="%s" stroke="%s" stroke-width="0.7"/>' % ("#c8a46a", INK_SOFT))
    # A glove left on the grass.
    gx, gy = rng.uniform(14, 40), rng.uniform(60, 70)
    parts.append('<path d="M%.1f,%.1f l10,-2 l4,4 l-2,6 l-10,1 z" fill="%s" stroke="%s" stroke-width="0.9"/>' % (gx, gy, LEATHER, INK))
    return _svg(w, h, "".join(parts))


def beast_crate(rng):
    w, h = 104, 84
    body, light, dark = _wood(rng)
    parts = ['<rect x="8" y="10" width="94" height="72" fill="%s" opacity="0.26"/>' % SHADOW]
    # A travelling crate for a beast: a slatted lid with gaps for air, iron at
    # the corners, rope handles at the ends, a paw stencilled on the lid as a
    # warning, and the scratches something inside has made at one corner.
    parts.append('<rect x="4" y="6" width="92" height="70" fill="%s" stroke="%s" stroke-width="1.4"/>' % (SHADOW, INK))
    for k in range(6):
        y = 8 + k * 11.3
        parts.append('<rect x="6" y="%.1f" width="88" height="8.6" fill="%s"/>' % (y, body))
        parts.append('<line x1="6" y1="%.1f" x2="94" y2="%.1f" stroke="%s" stroke-width="0.9" opacity="0.8"/>' % (y + 0.8, y + 0.8, light))
    for x in (10, 90):
        parts.append('<rect x="%d" y="8" width="5" height="66" fill="%s" stroke="%s" stroke-width="0.7"/>' % (x - 2.5, dark, INK))
    for x, y, sx, sy in ((4, 6, 1, 1), (96, 6, -1, 1), (4, 76, 1, -1), (96, 76, -1, -1)):
        parts.append('<path d="M%d,%d h%d M%d,%d v%d" stroke="%s" stroke-width="2.4"/>' % (x, y, 10 * sx, x, y, 10 * sy, IRON))
    for x in (0, 96):
        parts.append('<path d="M%d,32 q%d,9 0,18" stroke="%s" stroke-width="2.4"/>' % (x + (4 if x == 0 else 0), -6 if x == 0 else 6, ROPE))
    px, py = rng.uniform(36, 64), rng.uniform(32, 46)
    stencil = rng.choice(("#2a2522", "#8a2a22"))
    parts.append('<ellipse cx="%.1f" cy="%.1f" rx="7" ry="6" fill="%s" opacity="0.7"/>' % (px, py + 4, stencil))
    for dx, dy in ((-7, -5), (-2.5, -9), (2.5, -9), (7, -5)):
        parts.append('<circle cx="%.1f" cy="%.1f" r="2.4" fill="%s" opacity="0.7"/>' % (px + dx, py + dy, stencil))
    cx, cy = rng.choice(((14, 14), (84, 14), (14, 62), (84, 62)))
    for k in range(3):
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1" opacity="0.8"/>'
                     % (cx - 4 + k * 3, cy - 5, cx - 1 + k * 3, cy + 6, FILL_LIGHT))
    return _svg(w, h, "".join(parts))


# --------------------------------------------------------------------- arcane
#
# The wizard's study and the alchemist's cellar from above at battle scale:
# a bench of glassware, the athanor that keeps it warm, a circle chalked on
# the floor, an orrery, a rack of scrolls, a scrying pool, a telescope at its
# window and a shelf of specimens in jars. Added 2026-12-23 (art version 26).

CHALK = "#ece6d6"
WARD_GLOW = "#8fd8e0"
POTION = ["#c0392b", "#2e86c1", "#27ae60", "#8e44ad", "#d4ac0d", "#16a085"]
PICKLE = "#b8b46a"


def _flask(cx, cy, r, liquid, neck=0.0):
    """A round flask from above: the bowl, the liquid in it, a glint, and the
    mouth of the neck in the middle -- or pushed off centre by `neck` where
    the flask is tipped on its stand."""
    out = ['<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.9"/>' % (cx, cy, r, GLASS, INK),
           '<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.85"/>' % (cx + r * 0.1, cy + r * 0.12, r * 0.72, liquid),
           '<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.9"/>' % (cx - r * 0.4, cy - r * 0.4, max(0.8, r * 0.18), GLASS_LIGHT),
           '<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.7"/>' % (cx + neck, cy, max(1.4, r * 0.28), GLASS_LIGHT, INK)]
    return "".join(out)


def _candle(cx, cy, r=3.2, lit=True):
    """A candle from above: its wax, a puddle of drips, and the flame."""
    out = ['<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.8"/>' % (cx + 1, cy + 1.2, r * 1.5, "#efe6cc"),
           '<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.7"/>' % (cx, cy, r, "#f6eedb", INK)]
    if lit:
        out.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.35"/>' % (cx, cy, r * 2.4, LAMPLIGHT))
        out.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s"/>' % (cx, cy, r * 0.55, FLAME))
        out.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s"/>' % (cx, cy, r * 0.25, FLAME_HOT))
    return "".join(out)


def _glyph(rng, cx, cy, g, colour, width=0.9):
    """A made-up sigil a few strokes long, `g` high: a stave and twigs."""
    strokes = [(0.5, 0.0, 0.5, 1.0)]
    for _ in range(rng.randint(1, 3)):
        y0 = rng.choice((0.0, 0.3, 0.6))
        strokes.append((0.5, y0, 0.5 + rng.choice((-1, 1)) * 0.4, y0 + rng.choice((-0.25, 0.25, 0.4))))
    if rng.random() < 0.3:
        strokes.append((0.2, 1.0, 0.8, 1.0))
    return "".join('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%.1f"/>'
                   % (cx + (a - 0.5) * g * 0.7, cy + (b - 0.5) * g, cx + (c - 0.5) * g * 0.7, cy + (d - 0.5) * g, colour, width)
                   for a, b, c, d in strokes)


def alchemy_bench(rng):
    w, h = 156, 72
    body, light, dark = _wood(rng)
    parts = ['<rect x="6" y="7" width="150" height="65" fill="%s" opacity="0.24"/>' % SHADOW,
             '<rect x="2" y="2" width="150" height="64" rx="2" fill="%s" stroke="%s" stroke-width="1.4"/>' % (body, INK),
             _boards(2, 2, 150, 64, 4, True, dark, 0.45),
             '<line x1="4" y1="4" x2="150" y2="4" stroke="%s" stroke-width="1.2" opacity="0.7"/>' % light]
    # Stains where things have been spilt on it before.
    for _ in range(rng.randint(2, 4)):
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.25"/>'
                     % (rng.uniform(14, 140), rng.uniform(12, 56), rng.uniform(3, 7), rng.choice(POTION)))
    # The alembic: a spirit lamp under the cucurbit, the head on top of it,
    # and the beak running down to the receiver.
    ax, ay = rng.uniform(30, 40), rng.uniform(30, 38)
    rx, ry = ax + rng.uniform(40, 48), ay + rng.uniform(-8, 10)
    liquid = rng.choice(POTION)
    parts.append('<circle cx="%.1f" cy="%.1f" r="17" fill="%s" opacity="0.28"/>' % (ax, ay, LAMPLIGHT))
    parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.4"/>' % (ax + 9, ay - 6, rx - 6, ry, GLASS))
    parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.7"/>' % (ax + 9, ay - 7.2, rx - 6, ry - 1.2, INK))
    parts.append(_flask(ax, ay, 14, liquid))
    parts.append('<circle cx="%.1f" cy="%.1f" r="7" fill="%s" stroke="%s" stroke-width="0.8"/>' % (ax + 2, ay - 2, GLASS_LIGHT, INK))
    parts.append(_flask(rx, ry, 9, _shade_hex(liquid, -0.1)))
    # A rack of vials, each a different colour, stoppered.
    vx, vy = rng.uniform(96, 104), rng.uniform(8, 12)
    n = rng.randint(4, 6)
    parts.append('<rect x="%.1f" y="%.1f" width="%.1f" height="12" rx="1.5" fill="%s" stroke="%s" stroke-width="0.9"/>' % (vx, vy, n * 8 + 4, dark, INK))
    for k in range(n):
        x = vx + 6 + k * 8
        parts.append('<circle cx="%.1f" cy="%.1f" r="3" fill="%s" stroke="%s" stroke-width="0.6"/>' % (x, vy + 6, rng.choice(POTION), INK))
        parts.append('<circle cx="%.1f" cy="%.1f" r="1.3" fill="%s"/>' % (x, vy + 6, CORK))
    # Mortar and pestle, and the open book of receipts.
    mx, my = rng.uniform(120, 136), rng.uniform(42, 50)
    parts.append('<circle cx="%.1f" cy="%.1f" r="9" fill="%s" stroke="%s" stroke-width="1"/>' % (mx, my, STONE, INK))
    parts.append('<circle cx="%.1f" cy="%.1f" r="5.5" fill="%s" stroke="%s" stroke-width="0.7"/>' % (mx, my, STONE_DARK, INK))
    pa = rng.uniform(0, 2 * math.pi)
    parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="3.2"/>'
                 % (mx, my, mx + math.cos(pa) * 14, my + math.sin(pa) * 14, STONE_LIGHT))
    parts.append(_book(rng.uniform(70, 82), rng.uniform(42, 46), 30, 18, rng.choice(VELVET)))
    return _svg(w, h, "".join(parts))


def athanor(rng):
    w = h = 104
    c, r = 50, 40
    parts = ['<circle cx="%d" cy="%d" r="%d" fill="%s" opacity="0.26"/>' % (c + 4, c + 5, r, SHADOW)]
    # The stoke hole on the south side first, so the tower sits over its lip.
    parts.append('<rect x="%d" y="%d" width="22" height="16" rx="3" fill="%s" stroke="%s" stroke-width="1.1"/>' % (c - 11, c + r - 8, KILN_BRICK, INK))
    parts.append('<rect x="%d" y="%d" width="14" height="9" rx="2" fill="%s"/>' % (c - 7, c + r - 1, COAL))
    parts.append('<rect x="%d" y="%d" width="10" height="5" rx="1.5" fill="%s" opacity="0.9"/>' % (c - 5, c + r + 1, COAL_GLOW))
    # The tower: a round of brick in courses, the sand bath set into its top
    # with a crucible in it, and the heat showing round the rim.
    parts.append('<circle cx="%d" cy="%d" r="%d" fill="%s" stroke="%s" stroke-width="1.4"/>' % (c, c, r, KILN_BRICK, INK))
    for rr in (r - 6, r - 12):
        parts.append('<circle cx="%d" cy="%d" r="%d" stroke="%s" stroke-width="0.8" opacity="0.6"/>' % (c, c, rr, _shade_hex(KILN_BRICK, -0.35)))
    n = rng.randint(18, 24)
    a0 = rng.uniform(0, 1)
    for k in range(n):
        a = a0 + k * 2 * math.pi / n
        for (r0, r1, off) in ((r - 6, r, 0), (r - 12, r - 6, math.pi / n)):
            parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.7" opacity="0.55"/>'
                         % (c + math.cos(a + off) * r0, c + math.sin(a + off) * r0, c + math.cos(a + off) * r1, c + math.sin(a + off) * r1,
                            _shade_hex(KILN_BRICK, -0.35)))
    parts.append('<circle cx="%d" cy="%d" r="%d" fill="%s" opacity="0.5"/>' % (c, c, r - 13, COAL_GLOW))
    parts.append('<circle cx="%d" cy="%d" r="%d" fill="%s" stroke="%s" stroke-width="1.1"/>' % (c, c, r - 16, SAND, INK))
    for _ in range(14):
        a, d = rng.uniform(0, 2 * math.pi), rng.uniform(13, r - 18)
        parts.append('<circle cx="%.1f" cy="%.1f" r="0.8" fill="%s"/>' % (c + math.cos(a) * d, c + math.sin(a) * d, SAND_DARK))
    cr = rng.uniform(9, 12)
    parts.append('<circle cx="%d" cy="%d" r="%.1f" fill="%s" stroke="%s" stroke-width="1.1"/>' % (c, c, cr, CLAY_DARK, INK))
    parts.append('<circle cx="%d" cy="%d" r="%.1f" fill="%s"/>' % (c, c, cr - 3, rng.choice((COAL_GLOW, GILT, "#9ec9c2"))))
    parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.8"/>' % (c - 2, c - 2, (cr - 3) * 0.4, FLAME_HOT))
    # A pair of bellows laid by the stoke hole, sometimes.
    if rng.random() < 0.6:
        bx = c + rng.choice((-1, 1)) * 30
        parts.append('<path d="M%.1f,%d l-9,10 l9,6 l9,-6 Z" fill="%s" stroke="%s" stroke-width="0.9"/>' % (bx, c + r - 16, LEATHER, INK))
        parts.append('<line x1="%.1f" y1="%d" x2="%.1f" y2="%d" stroke="%s" stroke-width="2"/>' % (bx, c + r, bx, c + r + 8, WOOD_DARK))
    return _svg(w, h, "".join(parts))


def summoning_circle(rng):
    w = h = 176
    c, r = 88, 80
    colour = CHALK if rng.random() < 0.65 else "#9c2a24"
    parts = []
    # Two rings with sigils written between them, a star drawn point to
    # point inside, and a candle stood at every point.
    parts.append('<circle cx="%d" cy="%d" r="%d" fill="%s" opacity="0.06"/>' % (c, c, r, colour))
    for rr, sw in ((r, 1.8), (r - 14, 1.3), (r - 17, 0.8)):
        parts.append('<circle cx="%d" cy="%d" r="%d" stroke="%s" stroke-width="%.1f" opacity="0.9"/>' % (c, c, rr, colour, sw))
    n_sig = rng.randint(12, 16)
    for k in range(n_sig):
        a = k * 2 * math.pi / n_sig
        x, y = c + math.cos(a) * (r - 7), c + math.sin(a) * (r - 7)
        parts.append('<g transform="rotate(%.1f %.1f %.1f)">%s</g>' % (math.degrees(a) + 90, x, y, _glyph(rng, x, y, 9, colour, 0.9)))
    points = rng.choice((5, 6, 7))
    step = 2 if points != 6 else 1
    a0 = -math.pi / 2 + rng.uniform(-0.2, 0.2)
    vs = [(c + math.cos(a0 + k * 2 * math.pi / points) * (r - 17), c + math.sin(a0 + k * 2 * math.pi / points) * (r - 17))
          for k in range(points)]
    if points == 6:
        # Two triangles, which is how a six-pointed star is drawn.
        for start in (0, 1):
            tri = [vs[(start + 2 * k) % 6] for k in range(3)]
            parts.append('<polygon points="%s" stroke="%s" stroke-width="1.3" opacity="0.9"/>' % (_pts(tri), colour))
    else:
        order = [vs[(k * step) % points] for k in range(points)]
        parts.append('<polygon points="%s" stroke="%s" stroke-width="1.3" opacity="0.9"/>' % (_pts(order), colour))
    parts.append(_glyph(rng, c, c, 18, colour, 1.4))
    # Scuffs where someone stood too close.
    for _ in range(rng.randint(1, 3)):
        a = rng.uniform(0, 2 * math.pi)
        x, y = c + math.cos(a) * r, c + math.sin(a) * r
        parts.append('<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="%.1f" transform="rotate(%.1f %.1f %.1f)" fill="%s" opacity="0.18"/>'
                     % (x, y, rng.uniform(5, 9), rng.uniform(2, 3), math.degrees(a) + 90, x, y, SHADOW))
    for x, y in vs:
        parts.append(_candle(x, y, 3.2, rng.random() < 0.85))
    return _svg(w, h, "".join(parts))


def orrery(rng):
    w = h = 124
    c = 62
    body, light, dark = _wood(rng)
    parts = ['<circle cx="%d" cy="%d" r="58" fill="%s" opacity="0.2"/>' % (c + 3, c + 4, SHADOW)]
    # A round table for a base, the tracks the planets run in, then each
    # planet on its arm, and the sun on top of the column in the middle.
    parts.append('<circle cx="%d" cy="%d" r="58" fill="%s" stroke="%s" stroke-width="1.3"/>' % (c, c, body, INK))
    parts.append('<circle cx="%d" cy="%d" r="54" stroke="%s" stroke-width="1" opacity="0.7"/>' % (c, c, light))
    for k in range(12):
        a = k * math.pi / 6
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1"/>'
                     % (c + math.cos(a) * 54, c + math.sin(a) * 54, c + math.cos(a) * 58, c + math.sin(a) * 58, GILT))
    radii = [16, 25, 34, 43, 51][:rng.randint(4, 5)]
    for rr in radii:
        parts.append('<circle cx="%d" cy="%d" r="%d" stroke="%s" stroke-width="0.8" opacity="0.55" stroke-dasharray="2 2"/>' % (c, c, rr, BRASS))
    planets = ["#b5651d", "#d9c28a", "#4f7fb3", "#c0503a", "#a89a7a", "#d2b48c"]
    for k, rr in enumerate(radii):
        a = rng.uniform(0, 2 * math.pi)
        x, y = c + math.cos(a) * rr, c + math.sin(a) * rr
        parts.append('<line x1="%d" y1="%d" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.6"/>' % (c, c, x, y, BRASS))
        pr = rng.uniform(2.6, 4.2) + (1.5 if k >= 3 else 0)
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.8"/>' % (x, y, pr, rng.choice(planets), INK))
        if k == 2 or (k == 4 and rng.random() < 0.5):
            mb = rng.uniform(0, 2 * math.pi)
            mx, my = x + math.cos(mb) * (pr + 4), y + math.sin(mb) * (pr + 4)
            parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.8"/>' % (x, y, mx, my, BRASS_LIGHT))
            parts.append('<circle cx="%.1f" cy="%.1f" r="1.5" fill="%s" stroke="%s" stroke-width="0.5"/>' % (mx, my, STONE_LIGHT, INK))
        if k == 3 and rng.random() < 0.6:
            parts.append('<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="%.1f" transform="rotate(%.1f %.1f %.1f)" stroke="%s" stroke-width="1"/>'
                         % (x, y, pr + 3.5, pr * 0.5, rng.uniform(0, 180), x, y, BRASS_LIGHT))
    parts.append('<circle cx="%d" cy="%d" r="8" fill="%s" stroke="%s" stroke-width="1.1"/>' % (c, c, GILT, INK))
    for k in range(8):
        a = k * math.pi / 4
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.2"/>'
                     % (c + math.cos(a) * 8, c + math.sin(a) * 8, c + math.cos(a) * 11, c + math.sin(a) * 11, GILT))
    parts.append('<circle cx="%.1f" cy="%.1f" r="3" fill="%s"/>' % (c - 2, c - 2, GILT_LIGHT))
    return _svg(w, h, "".join(parts))


def scroll_rack(rng):
    w, h = 132, 36
    body, light, dark = _wood(rng)
    cols = rng.choice((6, 7, 8))
    cw = (w - 6) / cols
    parts = ['<rect x="0" y="0" width="%d" height="%d" fill="%s" stroke="%s" stroke-width="1.4"/>' % (w, h, body, INK),
             '<rect x="3" y="3" width="%d" height="%d" fill="%s"/>' % (w - 6, h - 9, dark)]
    # The top tier of pigeonholes, each holding a few scrolls laid front to
    # back, so their rolled ends and the knobs of their rollers face the room.
    for k in range(cols):
        x0 = 3 + k * cw
        n = rng.choice((0, 1, 2, 2, 3, 3))
        for j in range(n):
            sw = (cw - 3) / max(n, 1)
            x = x0 + 1.5 + j * sw
            depth = rng.uniform(h - 16, h - 11)
            paper = rng.choice(PAPER)
            parts.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="%.1f" fill="%s" stroke="%s" stroke-width="0.5"/>'
                         % (x, h - 6 - depth, sw - 0.6, depth, (sw - 0.6) / 2, paper, INK))
            parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.5" opacity="0.6"/>'
                         % (x + sw * 0.3, h - 5 - depth, x + sw * 0.3, h - 7, _shade_hex(paper, -0.25)))
            if rng.random() < 0.4:
                parts.append('<rect x="%.1f" y="%.1f" width="%.1f" height="2" fill="%s"/>' % (x, h - 6 - depth * 0.5, sw - 0.6, rng.choice(VELVET)))
            parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.5"/>'
                         % (x + (sw - 0.6) / 2, h - 7.5, min(2.2, sw * 0.3), rng.choice((WOOD_DARK, GILT, BONE)), INK))
    for k in range(1, cols):
        x = 3 + k * cw
        parts.append('<line x1="%.1f" y1="3" x2="%.1f" y2="%d" stroke="%s" stroke-width="1.6"/>' % (x, x, h - 6, body))
    parts.append('<rect x="0" y="%d" width="%d" height="6" fill="%s" stroke="%s" stroke-width="1.1"/>' % (h - 6, w, light, INK))
    return _svg(w, h, "".join(parts))


def scrying_pool(rng):
    w = h = 112
    c = 56
    sides = 8
    a0 = math.pi / sides
    rim = [(c + math.cos(a0 + k * 2 * math.pi / sides) * 52, c + math.sin(a0 + k * 2 * math.pi / sides) * 52) for k in range(sides)]
    inner = [(c + math.cos(a0 + k * 2 * math.pi / sides) * 40, c + math.sin(a0 + k * 2 * math.pi / sides) * 40) for k in range(sides)]
    stone = rng.choice((STONE, "#8e9198", STONE_LIGHT))
    parts = ['<polygon points="%s" fill="%s" opacity="0.24" transform="translate(4 5)"/>' % (_pts(rim), SHADOW),
             '<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.4"/>' % (_pts(rim), stone, INK)]
    for (x0, y0), (x1, y1) in zip(rim, inner):
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.8" opacity="0.7"/>' % (x0, y0, x1, y1, STONE_DARK))
    # A sigil cut on each face of the rim, the groove holding the glow.
    for k in range(sides):
        a = a0 + (k + 0.5) * 2 * math.pi / sides
        x, y = c + math.cos(a) * 46, c + math.sin(a) * 46
        g = _glyph(rng, x, y, 7, WARD_GLOW, 1.0)
        parts.append('<g transform="rotate(%.1f %.1f %.1f)">%s</g>' % (math.degrees(a) + 90, x, y, g))
    # The water: black and still, with the stars that are not overhead in it.
    parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.2"/>' % (_pts(inner), "#141c2c", INK))
    parts.append('<circle cx="%d" cy="%d" r="34" fill="%s" opacity="0.18"/>' % (c, c, WARD_GLOW))
    for _ in range(rng.randint(14, 22)):
        a, d = rng.uniform(0, 2 * math.pi), rng.uniform(0, 34)
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="%.2f"/>'
                     % (c + math.cos(a) * d, c + math.sin(a) * d, rng.uniform(0.5, 1.3), GLASS_LIGHT, rng.uniform(0.5, 1.0)))
    for rr in (10, 19):
        parts.append('<circle cx="%d" cy="%d" r="%d" stroke="%s" stroke-width="0.7" opacity="0.4"/>' % (c, c, rr, WARD_GLOW))
    if rng.random() < 0.5:
        # A silver ewer left on the rim, for filling it.
        k = rng.randrange(sides)
        a = a0 + (k + 0.5) * 2 * math.pi / sides
        x, y = c + math.cos(a) * 47, c + math.sin(a) * 47
        parts.append('<circle cx="%.1f" cy="%.1f" r="5" fill="%s" stroke="%s" stroke-width="0.9"/>' % (x, y, STEEL_LIGHT, INK))
        parts.append('<circle cx="%.1f" cy="%.1f" r="2" fill="%s"/>' % (x, y, "#141c2c"))
    return _svg(w, h, "".join(parts))


def telescope(rng):
    w = h = 116
    c = 58
    a = rng.uniform(0, 2 * math.pi)
    ca, sa = math.cos(a), math.sin(a)
    body, light, dark = _wood(rng)
    parts = []
    # The tripod's feet, splayed under the mount.
    for k in range(3):
        b = a + math.pi / 3 + k * 2 * math.pi / 3
        parts.append('<line x1="%d" y1="%d" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="3"/>' % (c, c, c + math.cos(b) * 34, c + math.sin(b) * 34, INK))
        parts.append('<line x1="%d" y1="%d" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.8"/>' % (c, c, c + math.cos(b) * 34, c + math.sin(b) * 34, dark))
    # Its shadow, then the tube itself: a long taper of brass bound in
    # leather, the objective glass at the wide end and the eyepiece at the
    # other, pivoting on the mount.
    fx, fy = c + ca * 48, c + sa * 48
    bx, by = c - ca * 30, c - sa * 30
    nx, ny = -sa, ca
    tube = [(fx + nx * 7, fy + ny * 7), (fx - nx * 7, fy - ny * 7), (bx - nx * 3.5, by - ny * 3.5), (bx + nx * 3.5, by + ny * 3.5)]
    parts.append('<polygon points="%s" fill="%s" opacity="0.22" transform="translate(4 6)"/>' % (_pts(tube), SHADOW))
    parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.2"/>' % (_pts(tube), BRASS, INK))
    parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.2" opacity="0.8"/>'
                 % (fx + nx * 4, fy + ny * 4, bx + nx * 2, by + ny * 2, BRASS_LIGHT))
    for t in (0.25, 0.55):
        x, y = fx + (bx - fx) * t, fy + (by - fy) * t
        wd = 7 + (3.5 - 7) * t
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="3"/>' % (x + nx * wd, y + ny * wd, x - nx * wd, y - ny * wd, LEATHER))
    parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.6"/>' % (fx + nx * 7.5, fy + ny * 7.5, fx - nx * 7.5, fy - ny * 7.5, GLASS_LIGHT))
    ex, ey = bx - ca * 6, by - sa * 6
    parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="3.2"/>' % (bx, by, ex, ey, BRASS_LIGHT))
    parts.append('<circle cx="%d" cy="%d" r="4.5" fill="%s" stroke="%s" stroke-width="0.9"/>' % (c, c, IRON, INK))
    # The astronomer's stool at the eyepiece, and a chart weighed down on it.
    sx, sy = c - ca * 46 + nx * 8, c - sa * 46 + ny * 8
    parts.append('<circle cx="%.1f" cy="%.1f" r="8" fill="%s" stroke="%s" stroke-width="1"/>' % (sx, sy, body, INK))
    if rng.random() < 0.7:
        px_, py_ = c + nx * 34 - ca * 6, c + ny * 34 - sa * 6
        parts.append('<rect x="%.1f" y="%.1f" width="22" height="16" transform="rotate(%.1f %.1f %.1f)" fill="%s" stroke="%s" stroke-width="0.8"/>'
                     % (px_ - 11, py_ - 8, rng.uniform(-30, 30), px_, py_, "#1e2a44", INK))
        for _ in range(6):
            parts.append('<circle cx="%.1f" cy="%.1f" r="0.8" fill="%s"/>' % (px_ + rng.uniform(-8, 8), py_ + rng.uniform(-5, 5), GILT_LIGHT))
    return _svg(w, h, "".join(parts))


def specimen_jars(rng):
    w, h = 96, 80
    parts = []
    # Jars of every size crowded together, each with a stopper and something
    # pale floating in it: an eye, a coil of tentacle, a small curled thing.
    jars = []
    for _ in range(80):
        if len(jars) >= rng.randint(6, 9):
            break
        r = rng.uniform(8, 15)
        x, y = rng.uniform(r + 2, w - r - 2), rng.uniform(r + 2, h - r - 2)
        if all(math.hypot(x - jx, y - jy) > r + jr + 1 for jx, jy, jr in jars):
            jars.append((x, y, r))
    jars.sort(key=lambda j: j[1])
    for x, y, r in jars:
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.22"/>' % (x + 2.5, y + 3, r, SHADOW))
    for x, y, r in jars:
        fluid = rng.choice((PICKLE, "#9fb8a0", "#c8b58a", "#a8b8c8"))
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="1"/>' % (x, y, r, GLASS, INK))
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.8"/>' % (x, y, r - 1.6, fluid))
        thing = rng.choice(("eye", "coil", "curl"))
        if thing == "eye":
            parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.6"/>' % (x + 1, y + 1, r * 0.38, BONE, INK))
            parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s"/>' % (x + 1 + r * 0.1, y + 1, r * 0.17, rng.choice(("#3b6e8f", "#7a5a2a", "#4a7a3a"))))
        elif thing == "coil":
            parts.append('<path d="M%.1f,%.1f q%.1f,%.1f %.1f,0 q%.1f,%.1f %.1f,0" stroke="%s" stroke-width="%.1f"/>'
                         % (x - r * 0.5, y, r * 0.25, -r * 0.6, r * 0.5, r * 0.25, r * 0.6, r * 0.5, "#c9a0a0", max(1.4, r * 0.18)))
        else:
            parts.append('<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="%.1f" fill="%s" stroke="%s" stroke-width="0.6" opacity="0.9"/>'
                         % (x, y + 1, r * 0.45, r * 0.32, "#d8c0b0", INK))
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.7"/>' % (x, y, r * 0.42, rng.choice((CORK, "#5a4a3a", IRON)), INK))
        parts.append('<path d="M%.1f,%.1f a%.1f,%.1f 0 0 1 %.1f,%.1f" stroke="%s" stroke-width="1.2" opacity="0.85"/>'
                     % (x - r * 0.75, y - r * 0.2, r * 0.8, r * 0.8, r * 0.5, -r * 0.55, GLASS_LIGHT))
        if rng.random() < 0.4:
            parts.append('<rect x="%.1f" y="%.1f" width="%.1f" height="3" fill="%s" stroke="%s" stroke-width="0.4" opacity="0.9"/>'
                         % (x - r * 0.4, y + r * 0.55, r * 0.8, rng.choice(PAPER), INK))
    return _svg(w, h, "".join(parts))


# ---------------------------------------------------------------------- cabin
#
# Below decks from above at battle scale: a hammock slung between beams, the
# master's chart table, a sea chest, a box bunk, the locker under the stern
# windows, the binnacle, a mess table with its fiddles up, and the chain pump
# that keeps the bilge down. Added 2026-12-25 (art version 27).

CANVAS_SLUNG = "#d8ccae"
SEA_PAINT = ["#2f4e6a", "#6a2f2a", "#3f5a3a", "#5a4a6a", "#2a2a2a"]
CHART = "#e8dcb8"
CHART_SEA = "#c6d6cc"


def _becket(cx, cy, rx, ry, rotate=0.0):
    """A rope handle: a loop of hemp seen from above, lit on one shoulder."""
    t = ' transform="rotate(%.1f %.1f %.1f)"' % (rotate, cx, cy) if rotate else ""
    return ('<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="%.1f" stroke="%s" stroke-width="3.4"%s/>'
            '<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="%.1f" stroke="%s" stroke-width="2.2"%s/>'
            % (cx, cy, rx, ry, HEMP_DARK, t, cx, cy, rx, ry, HEMP, t))


def hammock(rng):
    w, h = 56, 156
    cloth = rng.choice((CANVAS_SLUNG, "#cbbf9c", "#ddd3ba"))
    parts = ['<path d="M28,24 Q52,78 30,134 Q6,78 28,24 Z" fill="%s" opacity="0.22" transform="translate(4 5)"/>' % SHADOW]
    # The clews: a fan of lines from each end of the canvas to its ring.
    for y0, y1, ring in ((22, 8, 5), (134, 148, 151)):
        for k in range(7):
            x = 14 + k * 28 / 6
            parts.append('<line x1="%.1f" y1="%d" x2="28" y2="%d" stroke="%s" stroke-width="0.8"/>' % (x, y0, y1, HEMP_DARK))
        parts.append('<circle cx="28" cy="%d" r="3.6" stroke="%s" stroke-width="1.8"/>' % (ring, IRON))
    # The canvas, slung: narrow at the ends, belly in the middle, the side
    # nearer the light paler, and the seam of the bolt down its length.
    parts.append('<path d="M14,22 Q4,78 14,134 L42,134 Q52,78 42,22 Z" fill="%s" stroke="%s" stroke-width="1.3"/>' % (cloth, INK))
    parts.append('<path d="M18,26 Q12,78 18,130" stroke="%s" stroke-width="2.4" opacity="0.6"/>' % _shade_hex(cloth, 0.12))
    parts.append('<path d="M38,26 Q46,78 38,130" stroke="%s" stroke-width="3" opacity="0.5"/>' % _shade_hex(cloth, -0.25))
    parts.append('<line x1="28" y1="24" x2="28" y2="132" stroke="%s" stroke-width="0.6" opacity="0.5" stroke-dasharray="2 2"/>' % INK_SOFT)
    # A blanket, and sometimes the sailor's ditty bag left in it.
    if rng.random() < 0.7:
        by = rng.uniform(70, 92)
        parts.append('<path d="M11,%.1f Q28,%.1f 45,%.1f L44,%.1f Q28,%.1f 12,%.1f Z" fill="%s" stroke="%s" stroke-width="1"/>'
                     % (by, by - 4, by, by + 34, by + 38, by + 34, rng.choice(CLOTHS), INK))
    if rng.random() < 0.5:
        parts.append('<ellipse cx="%.1f" cy="%.1f" rx="6" ry="8" fill="%s" stroke="%s" stroke-width="0.9"/>' % (rng.uniform(22, 34), rng.uniform(36, 52), CANVAS, INK))
        parts.append('<path d="M%s" stroke="%s" stroke-width="0.8"/>' % ("26,40 q2,-3 4,0", HEMP_DARK))
    return _svg(w, h, "".join(parts))


def chart_table(rng):
    w, h = 132, 88
    body, light, dark = _wood(rng)
    parts = ['<rect x="6" y="7" width="128" height="83" fill="%s" opacity="0.24"/>' % SHADOW,
             '<rect x="2" y="2" width="126" height="82" rx="2" fill="%s" stroke="%s" stroke-width="1.4"/>' % (body, INK),
             _boards(2, 2, 126, 82, 5, True, dark, 0.4),
             # The fiddle round the edge, so nothing slides off in a sea.
             '<rect x="4.5" y="4.5" width="121" height="77" rx="1.5" stroke="%s" stroke-width="2.2"/>' % dark]
    # The chart: a sea, a coast, soundings and the rhumb lines from a rose.
    cx, cy = rng.uniform(14, 20), rng.uniform(12, 16)
    cw, ch = 92, 58
    parts.append('<rect x="%.1f" y="%.1f" width="%d" height="%d" fill="%s" stroke="%s" stroke-width="0.9"/>' % (cx, cy, cw, ch, CHART_SEA, INK))
    coast = [(cx, cy + rng.uniform(8, 20))]
    x = cx
    while x < cx + cw - 8:
        x += rng.uniform(6, 12)
        coast.append((min(x, cx + cw), cy + rng.uniform(6, 26)))
    coast.append((cx + cw, cy))
    coast.append((cx, cy))
    parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="0.9"/>' % (_pts(coast), CHART, INK))
    rx, ry = cx + rng.uniform(40, 60), cy + rng.uniform(36, 46)
    # Clipped to the chart: a rhumb line is ink on the paper, not the table.
    cid = "c%d" % rng.randrange(100000)
    rays = []
    for k in range(8):
        a = k * math.pi / 8
        rays.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f"/>'
                    % (rx - math.cos(a) * 60, ry - math.sin(a) * 60, rx + math.cos(a) * 60, ry + math.sin(a) * 60))
    parts.append('<clipPath id="%s"><rect x="%.1f" y="%.1f" width="%d" height="%d"/></clipPath>' % (cid, cx, cy, cw, ch))
    parts.append('<g clip-path="url(#%s)" stroke="%s" stroke-width="0.4" opacity="0.6">%s</g>' % (cid, INK_SOFT, "".join(rays)))
    parts.append('<circle cx="%.1f" cy="%.1f" r="6" fill="%s" stroke="%s" stroke-width="0.7"/>' % (rx, ry, CHART, INK))
    parts.append('<path d="M%.1f,%.1f l2,6 l-2,-1.5 l-2,1.5 Z" fill="%s"/>' % (rx, ry - 6, "#9c2a24"))
    for _ in range(rng.randint(6, 10)):
        parts.append('<circle cx="%.1f" cy="%.1f" r="0.6" fill="%s"/>' % (rng.uniform(cx + 4, cx + cw - 4), rng.uniform(cy + 30, cy + ch - 4), INK))
    # The track pricked off so far, a pencil line and a cross at the noon fix.
    tx, ty = cx + 8, cy + ch - 8
    for _ in range(3):
        nx, ny = tx + rng.uniform(14, 22), ty - rng.uniform(4, 10)
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.6"/>' % (tx, ty, nx, ny, INK))
        tx, ty = nx, ny
    parts.append('<path d="M%.1f,%.1f l3,3 M%.1f,%.1f l-3,3" stroke="%s" stroke-width="0.7"/>' % (tx - 1.5, ty - 1.5, tx + 1.5, ty - 1.5, INK))
    # Lead weights on the corners, the parallel rule and the dividers.
    for wx, wy in ((cx, cy), (cx + cw, cy), (cx, cy + ch), (cx + cw, cy + ch)):
        parts.append('<circle cx="%.1f" cy="%.1f" r="3.2" fill="%s" stroke="%s" stroke-width="0.8"/>' % (wx, wy, STONE_DARK, INK))
    ra = rng.uniform(-0.5, 0.5)
    parts.append('<g transform="rotate(%.1f %.1f %.1f)">' % (math.degrees(ra), cx + 50, cy + 30)
                 + '<rect x="%.1f" y="%.1f" width="46" height="5" fill="%s" stroke="%s" stroke-width="0.7"/>' % (cx + 27, cy + 26, light, INK)
                 + '<rect x="%.1f" y="%.1f" width="46" height="5" fill="%s" stroke="%s" stroke-width="0.7"/>' % (cx + 27, cy + 33, light, INK)
                 + '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1"/>' % (cx + 37, cy + 30, cx + 39, cy + 34, BRASS)
                 + '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1"/>' % (cx + 63, cy + 30, cx + 61, cy + 34, BRASS)
                 + '</g>')
    px, py = cx + rng.uniform(66, 80), cy + rng.uniform(8, 18)
    da = rng.uniform(0.3, 1.2)
    for s in (-1, 1):
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.3"/>'
                     % (px, py, px + math.cos(da + s * 0.22) * 18, py + math.sin(da + s * 0.22) * 18, BRASS))
    parts.append('<circle cx="%.1f" cy="%.1f" r="1.8" fill="%s" stroke="%s" stroke-width="0.6"/>' % (px, py, BRASS_LIGHT, INK))
    # The lamp in its gimbal on the far side.
    lx, ly = 118, rng.uniform(18, 70)
    parts.append('<circle cx="%.1f" cy="%.1f" r="12" fill="%s" opacity="0.3"/>' % (lx, ly, LAMPLIGHT))
    parts.append('<circle cx="%.1f" cy="%.1f" r="5.5" stroke="%s" stroke-width="1.2"/>' % (lx, ly, BRASS))
    parts.append('<circle cx="%.1f" cy="%.1f" r="3.4" fill="%s" stroke="%s" stroke-width="0.7"/>' % (lx, ly, GLASS_LIGHT, INK))
    parts.append('<circle cx="%.1f" cy="%.1f" r="1.4" fill="%s"/>' % (lx, ly, FLAME))
    return _svg(w, h, "".join(parts))


def sea_chest(rng):
    w, h = 76, 46
    paint = rng.choice(SEA_PAINT)
    parts = ['<rect x="8" y="5" width="66" height="42" fill="%s" opacity="0.24"/>' % SHADOW]
    # The beckets first, so the chest sits over where they are seized on.
    parts.append(_becket(7, 22, 6, 8))
    parts.append(_becket(w - 7, 22, 6, 8))
    # Narrower at the lid than at the foot, as a sea chest is built, so it
    # will not tip in a seaway: from above the sides show as a sliver.
    parts.append('<rect x="8" y="2" width="60" height="40" rx="1.5" fill="%s" stroke="%s" stroke-width="1.4"/>' % (_shade_hex(paint, -0.25), INK))
    parts.append('<rect x="11" y="4" width="54" height="35" rx="1.5" fill="%s" stroke="%s" stroke-width="1.1"/>' % (paint, INK))
    parts.append('<rect x="14" y="7" width="48" height="29" stroke="%s" stroke-width="0.9" opacity="0.55"/>' % _shade_hex(paint, 0.25))
    # A painted device on the lid: a star, an anchor or a ship's name.
    kind = rng.randrange(3)
    mx, my = 38, 21.5
    if kind == 0:
        pts = []
        for k in range(10):
            a = -math.pi / 2 + k * math.pi / 5
            r = 7 if k % 2 == 0 else 3
            pts.append((mx + math.cos(a) * r, my + math.sin(a) * r))
        parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="0.6"/>' % (_pts(pts), GILT, INK))
    elif kind == 1:
        parts.append('<path d="M%.1f,%.1f v12 M%.1f,%.1f h8 M%.1f,%.1f q6,4 12,0" stroke="%s" stroke-width="1.6"/>'
                     % (mx, my - 7, mx - 4, my - 4, mx - 6, my + 3, GILT))
        parts.append('<circle cx="%.1f" cy="%.1f" r="1.8" stroke="%s" stroke-width="1"/>' % (mx, my - 8.6, GILT))
    else:
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2" stroke-dasharray="3 1.4"/>' % (mx - 14, my, mx + 14, my, GILT))
    for bx in (11, w - 14):
        parts.append('<rect x="%d" y="4" width="3" height="35" fill="%s" opacity="0.8"/>' % (bx, IRON))
    parts.append('<rect x="%.1f" y="35" width="8" height="6" rx="1" fill="%s" stroke="%s" stroke-width="0.8"/>' % (mx - 4, BRASS, INK))
    return _svg(w, h, "".join(parts))


def box_bunk(rng):
    w, h = 80, 146
    body, light, dark = _wood(rng)
    cloth = rng.choice(CLOTHS)
    parts = ['<rect x="6" y="6" width="76" height="142" fill="%s" opacity="0.24"/>' % SHADOW,
             # The box built against the ship's side, thick-framed.
             '<rect x="2" y="2" width="74" height="140" rx="2" fill="%s" stroke="%s" stroke-width="1.4"/>' % (body, INK),
             '<rect x="8" y="8" width="62" height="128" fill="%s" stroke="%s" stroke-width="1"/>' % (FILL_LIGHT, INK),
             '<rect x="14" y="12" width="50" height="18" rx="7" fill="#f6efe0" stroke="%s" stroke-width="1"/>' % INK]
    fold = rng.uniform(48, 62)
    parts.append('<rect x="9" y="%.1f" width="60" height="%.1f" fill="%s" stroke="%s" stroke-width="1"/>' % (fold, 135 - fold, cloth, INK))
    parts.append('<rect x="9" y="%.1f" width="60" height="5" fill="%s" stroke="%s" stroke-width="0.8"/>' % (fold - 5, FILL_LIGHT, INK))
    # The lee-board along the open side, to keep the sleeper in when she rolls.
    parts.append('<rect x="66" y="14" width="10" height="116" rx="1.5" fill="%s" stroke="%s" stroke-width="1.2"/>' % (light, INK))
    parts.append('<line x1="68" y1="18" x2="68" y2="126" stroke="%s" stroke-width="0.8" opacity="0.6"/>' % dark)
    # A curtain drawn back to the foot, in folds.
    if rng.random() < 0.65:
        cc = rng.choice(CLOTHS)
        for k in range(4):
            parts.append('<rect x="%d" y="%d" width="6" height="9" rx="2" fill="%s" stroke="%s" stroke-width="0.7"/>' % (8 + k * 15, 132, _shade_hex(cc, -0.1 * (k % 2)), INK))
    return _svg(w, h, "".join(parts))


def stern_locker(rng):
    w, h = 210, 62
    body, light, dark = _wood(rng)
    cushion = rng.choice(CLOTHS)
    panes = rng.choice((5, 6, 7))
    parts = ['<rect x="6" y="6" width="206" height="58" fill="%s" opacity="0.22"/>' % SHADOW]
    # The stern windows along the top: the transom curves, so the sill does.
    parts.append('<path d="M2,2 Q105,-4 208,2 L208,20 Q105,14 2,20 Z" fill="%s" stroke="%s" stroke-width="1.4"/>' % (dark, INK))
    for k in range(panes):
        x0 = 8 + k * (194 / panes)
        pw = 194 / panes - 5
        sag = 3 * (1 - ((x0 + pw / 2 - 105) / 105) ** 2)
        parts.append('<rect x="%.1f" y="%.1f" width="%.1f" height="9" fill="%s" stroke="%s" stroke-width="0.8"/>' % (x0, 6 - sag, pw, GLASS, INK))
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.7"/>' % (x0 + pw / 2, 6 - sag, x0 + pw / 2, 15 - sag, INK))
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.4" opacity="0.8"/>' % (x0 + 2, 8 - sag, x0 + pw / 2 - 2, 8 - sag, GLASS_LIGHT))
    # The locker beneath: a long seat with hinged lids, cushions along it.
    parts.append('<path d="M2,18 Q105,12 208,18 L206,58 L4,58 Z" fill="%s" stroke="%s" stroke-width="1.4"/>' % (body, INK))
    lids = rng.choice((3, 4))
    for k in range(1, lids):
        x = 4 + k * 202 / lids
        parts.append('<line x1="%.1f" y1="17" x2="%.1f" y2="58" stroke="%s" stroke-width="1"/>' % (x, x, dark))
    for k in range(lids):
        x = 4 + (k + 0.5) * 202 / lids
        parts.append('<rect x="%.1f" y="22" width="%.1f" height="28" rx="6" fill="%s" stroke="%s" stroke-width="1"/>' % (x - 202 / lids / 2 + 4, 202 / lids - 8, cushion, INK))
        parts.append('<circle cx="%.1f" cy="36" r="1.2" fill="%s"/>' % (x, _shade_hex(cushion, -0.4)))
        parts.append('<rect x="%.1f" y="53" width="8" height="3" fill="%s"/>' % (x - 4, BRASS))
    if rng.random() < 0.5:
        parts.append(_book(rng.uniform(30, 150), 26, 22, 14, rng.choice(VELVET)))
    return _svg(w, h, "".join(parts))


def binnacle(rng):
    w = h = 58
    c = 29
    body, light, dark = _wood(rng)
    parts = ['<circle cx="%d" cy="%d" r="22" fill="%s" opacity="0.25"/>' % (c + 3, c + 4, SHADOW)]
    # The post: an eight-sided pillar of wood, then the brass hood over the
    # bowl with a window cut in it, and the compass card showing through.
    octo = [(c + math.cos(k * math.pi / 4 + math.pi / 8) * 21, c + math.sin(k * math.pi / 4 + math.pi / 8) * 21) for k in range(8)]
    parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.4"/>' % (_pts(octo), body, INK))
    # The quadrantal spheres either side, iron or painted red and green.
    paint = rng.random() < 0.35
    for s in (-1, 1):
        col = (("#9c2a24" if s < 0 else "#2f6a3a") if paint else IRON)
        parts.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="2"/>' % (c + s * 14, c, c + s * 22, c, dark))
        parts.append('<circle cx="%d" cy="%d" r="5.5" fill="%s" stroke="%s" stroke-width="1"/>' % (c + s * 23, c, col, INK))
        parts.append('<circle cx="%.1f" cy="%.1f" r="1.6" fill="%s" opacity="0.7"/>' % (c + s * 23 - 1.8, c - 1.8, STEEL_LIGHT))
    parts.append('<circle cx="%d" cy="%d" r="15" fill="%s" stroke="%s" stroke-width="1.3"/>' % (c, c, BRASS, INK))
    parts.append('<path d="M%d,%d A15,15 0 0 1 %d,%d" stroke="%s" stroke-width="2" opacity="0.8"/>' % (c - 13, c - 7, c - 3, c - 14.5, BRASS_LIGHT))
    parts.append('<circle cx="%d" cy="%d" r="10" fill="%s" stroke="%s" stroke-width="1"/>' % (c, c, PAPER, INK))
    turn = rng.uniform(0, 2 * math.pi)
    for k in range(8):
        a = turn + k * math.pi / 4
        r = 9 if k % 2 == 0 else 6
        parts.append('<line x1="%d" y1="%d" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%.1f"/>' % (c, c, c + math.cos(a) * r, c + math.sin(a) * r, INK, 0.9 if k % 2 == 0 else 0.5))
    parts.append('<path d="M%.1f,%.1f l-2,3 l4,0 Z" fill="%s"/>' % (c + math.cos(turn) * 9, c + math.sin(turn) * 9 - 1.5, "#9c2a24"))
    parts.append('<circle cx="%d" cy="%d" r="1.6" fill="%s"/>' % (c, c, BRASS))
    parts.append('<circle cx="%d" cy="%d" r="10" fill="%s" opacity="0.25"/>' % (c, c, GLASS_LIGHT))
    return _svg(w, h, "".join(parts))


def mess_table(rng):
    w, h = 160, 112
    body, light, dark = _wood(rng)
    parts = ['<rect x="6" y="8" width="156" height="106" fill="%s" opacity="0.2"/>' % SHADOW]
    # The benches either side, then the table hung between them.
    for by in (2, 92):
        parts.append('<rect x="6" y="%d" width="148" height="16" rx="2" fill="%s" stroke="%s" stroke-width="1.2"/>' % (by, dark, INK))
        parts.append('<line x1="8" y1="%d" x2="152" y2="%d" stroke="%s" stroke-width="1" opacity="0.6"/>' % (by + 3, by + 3, light))
    parts.append('<rect x="2" y="22" width="156" height="66" rx="2" fill="%s" stroke="%s" stroke-width="1.4"/>' % (body, INK))
    parts.append(_boards(2, 22, 156, 66, 4, True, dark, 0.4))
    # The fiddles: battens across the top making a berth for every man's
    # kid and mug, so they stay put when she heels.
    places = rng.choice((4, 5))
    step = 152 / places
    parts.append('<line x1="4" y1="55" x2="156" y2="55" stroke="%s" stroke-width="2.4"/>' % light)
    for k in range(1, places):
        x = 4 + k * step
        parts.append('<line x1="%.1f" y1="24" x2="%.1f" y2="86" stroke="%s" stroke-width="2.4"/>' % (x, x, light))
    for row, y in ((0, 38), (1, 71)):
        for k in range(places):
            if rng.random() < 0.18:
                continue
            x = 4 + (k + 0.5) * step
            parts.append('<circle cx="%.1f" cy="%.1f" r="9" fill="%s" stroke="%s" stroke-width="0.9"/>' % (x - 4, y, rng.choice((STEEL, PAPER, CLAY_LIGHT)), INK))
            if rng.random() < 0.7:
                parts.append('<circle cx="%.1f" cy="%.1f" r="5" fill="%s" opacity="0.8"/>' % (x - 4, y, rng.choice((CRUST, MEAT, SOIL))))
            parts.append('<circle cx="%.1f" cy="%.1f" r="4.2" fill="%s" stroke="%s" stroke-width="0.8"/>' % (x + 10, y + (6 if row == 0 else -6), rng.choice((STEEL_LIGHT, CLAY, WOOD_LIGHT)), INK))
            parts.append('<circle cx="%.1f" cy="%.1f" r="2.6" fill="%s"/>' % (x + 10, y + (6 if row == 0 else -6), rng.choice(("#6a4a2a", "#c9a24a", "#3a2a1a"))))
    return _svg(w, h, "".join(parts))


def chain_pump(rng):
    w, h = 96, 78
    body, light, dark = _wood(rng)
    parts = ['<rect x="12" y="14" width="80" height="60" fill="%s" opacity="0.22"/>' % SHADOW]
    # The dale: the trough that carries what is pumped up across the deck to
    # the scupper, with the dark of bilge water in it.
    parts.append('<rect x="2" y="50" width="92" height="12" rx="1.5" fill="%s" stroke="%s" stroke-width="1.2"/>' % (dark, INK))
    parts.append('<rect x="5" y="53" width="86" height="6" fill="%s"/>' % ("#3b3c26"))
    parts.append('<line x1="8" y1="55" x2="%d" y2="55" stroke="%s" stroke-width="0.8" opacity="0.6"/>' % (rng.randint(40, 80), "#7a7a54"))
    # The case: two square trunks with the chain running up one and down the
    # other over the sprocket wheel between them.
    for x in (22, 56):
        parts.append('<rect x="%d" y="18" width="18" height="34" rx="1.5" fill="%s" stroke="%s" stroke-width="1.3"/>' % (x, body, INK))
        parts.append('<rect x="%d" y="22" width="10" height="10" fill="%s" stroke="%s" stroke-width="0.8"/>' % (x + 4, "#2a2a1e", INK))
    parts.append('<rect x="40" y="16" width="16" height="30" fill="%s" stroke="%s" stroke-width="1.1"/>' % (light, INK))
    teeth = 10
    for k in range(teeth):
        a = k * 2 * math.pi / teeth
        parts.append('<line x1="48" y1="31" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.6"/>' % (48 + math.cos(a) * 7, 31 + math.sin(a) * 7, IRON))
    parts.append('<circle cx="48" cy="31" r="5" fill="%s" stroke="%s" stroke-width="0.9"/>' % (IRON, INK))
    # The axle across, and a crank at each end for the hands at the pump.
    parts.append('<line x1="8" y1="31" x2="88" y2="31" stroke="%s" stroke-width="3.2"/>' % IRON)
    for x, s in ((8, -1), (88, 1)):
        a = rng.uniform(-1.2, 1.2)
        ex, ey = x + s * 2, 31 + math.sin(a) * 14
        parts.append('<line x1="%d" y1="31" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.6"/>' % (x, ex, ey, IRON))
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="4.4"/>' % (ex, ey, ex + s * 8, ey, WOOD_LIGHT))
    return _svg(w, h, "".join(parts))


# ----------------------------------------------------------------------- hold
#
# The galley and the hold beneath it, from above at battle scale: the iron
# firehearth on its brick bed, the ship's coppers, a tier of casks in their
# chocks, the water butts lashed against a stanchion, the bins of the bread
# room, the hen coops kept for the officers' table, a hold stanchion standing
# on the keelson with its knees, and pigs of iron ballast. Added 2026-12-26
# (art version 28).

BISCUIT = "#d6b67e"
BISCUIT_DARK = "#a8844e"
PIG_IRON = "#57504a"
RUST = "#8a4e2e"


def _cask_lying(cx, cy, wd, ln, body, light, dark):
    """A cask on its side seen from above: the bilge swelling out between
    the chimes, and the hoops across it. Returns a list of parts; the bung
    is left to the caller, so this draws nothing from the random stream."""
    x0, x1 = cx - wd / 2, cx + wd / 2
    y0, y1 = cy - ln / 2, cy + ln / 2
    swell = wd * 0.12
    out = ['<path d="M%.1f,%.1f Q%.1f,%.1f %.1f,%.1f L%.1f,%.1f Q%.1f,%.1f %.1f,%.1f Z" fill="%s" opacity="0.26" transform="translate(3 4)"/>'
           % (x0 + swell, y0, x0 - swell, cy, x0 + swell, y1, x1 - swell, y1, x1 + swell, cy, x1 - swell, y0, SHADOW),
           '<path d="M%.1f,%.1f Q%.1f,%.1f %.1f,%.1f L%.1f,%.1f Q%.1f,%.1f %.1f,%.1f Z" fill="%s" stroke="%s" stroke-width="1.3"/>'
           % (x0 + swell, y0, x0 - swell, cy, x0 + swell, y1, x1 - swell, y1, x1 + swell, cy, x1 - swell, y0, body, INK)]
    # The staves run the length of it, and the light catches the one on top.
    for k in (-0.3, 0.3):
        out.append('<path d="M%.1f,%.1f Q%.1f,%.1f %.1f,%.1f" stroke="%s" stroke-width="0.8" opacity="0.6"/>'
                   % (cx + k * wd, y0 + 1, cx + k * wd * 1.25, cy, cx + k * wd, y1 - 1, dark))
    out.append('<path d="M%.1f,%.1f Q%.1f,%.1f %.1f,%.1f" stroke="%s" stroke-width="%.1f" opacity="0.55"/>'
               % (cx - wd * 0.12, y0 + 2, cx - wd * 0.14, cy, cx - wd * 0.12, y1 - 2, light, wd * 0.16))
    for t in (0.07, 0.25, 0.75, 0.93):
        y = y0 + ln * t
        bulge = swell * math.sin(math.pi * t) * 2
        out.append('<path d="M%.1f,%.1f Q%.1f,%.1f %.1f,%.1f" stroke="%s" stroke-width="2.2"/>'
                   % (x0 + swell - bulge + 0.5, y, cx, y + 2.5, x1 - swell + bulge - 0.5, y, IRON))
    return out


def galley_stove(rng):
    w, h = 112, 100
    parts = ['<rect x="7" y="7" width="106" height="94" fill="%s" opacity="0.24"/>' % SHADOW]
    # The brick bed the hearth stands on, so a fire can be lit in a wooden
    # ship at all: laid in courses and edged with an iron curb.
    parts.append('<rect x="2" y="2" width="104" height="92" rx="1.5" fill="%s" stroke="%s" stroke-width="1.4"/>' % (BRICK_OVEN, INK))
    for k, y in enumerate(range(9, 92, 7)):
        parts.append('<line x1="3" y1="%d" x2="105" y2="%d" stroke="%s" stroke-width="0.7" opacity="0.6"/>' % (y, y, BRICK_OVEN_DARK))
        off = 7 if k % 2 else 0
        for x in range(4 + off, 104, 14):
            parts.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="0.7" opacity="0.6"/>' % (x, y - 7, x, y, BRICK_OVEN_DARK))
    parts.append('<rect x="4" y="4" width="100" height="88" stroke="%s" stroke-width="2.2" opacity="0.9"/>' % IRON)
    # The firehearth itself: an iron box with the coppers let into its top
    # at the back and the fire at the front, under a hood to the flue.
    parts.append('<rect x="16" y="10" width="76" height="62" rx="2" fill="%s" stroke="%s" stroke-width="1.4"/>' % (SOOT, INK))
    parts.append('<rect x="20" y="14" width="68" height="54" rx="1" fill="%s" stroke="%s" stroke-width="0.8"/>' % (IRON, INK))
    # A hearth's coppers are one oblong boiler under a pair of iron lids,
    # not the round pans of the coppers that stand on their own.
    parts.append('<rect x="24" y="22" width="60" height="24" rx="3" fill="%s" stroke="%s" stroke-width="1.1"/>' % (COPPER, INK))
    parts.append('<line x1="26" y1="24.5" x2="82" y2="24.5" stroke="%s" stroke-width="1.4" opacity="0.8"/>' % COPPER_LIGHT)
    for x in (27, 55):
        parts.append('<rect x="%d" y="26" width="26" height="17" rx="1" fill="%s" stroke="%s" stroke-width="0.9"/>' % (x, STEEL, INK))
        parts.append('<line x1="%d" y1="34.5" x2="%d" y2="34.5" stroke="%s" stroke-width="2.2"/>' % (x + 7, x + 19, IRON))
    # The flue: a round funnel going up through the deck above.
    parts.append('<circle cx="54" cy="13" r="7" fill="%s" stroke="%s" stroke-width="1.2"/>' % (SOOT, INK))
    parts.append('<circle cx="54" cy="13" r="3.8" fill="%s"/>' % COAL)
    # The fire, glowing through the bars of the grate.
    parts.append('<rect x="30" y="50" width="48" height="16" fill="%s" stroke="%s" stroke-width="0.9"/>' % (COAL, INK))
    heat = rng.uniform(0.45, 1.0)
    for x in range(33, 77, 4):
        parts.append('<line x1="%d" y1="51" x2="%d" y2="65" stroke="%s" stroke-width="1.6" opacity="%.2f"/>'
                     % (x, x, rng.choice((COAL_GLOW, EMBER, FLAME)), heat * rng.uniform(0.6, 1.0)))
    parts.append('<rect x="30" y="50" width="48" height="16" fill="%s" opacity="%.2f"/>' % (FLAME, 0.12 * heat))
    # The fender rail along the front, and the spit-racks either side.
    parts.append('<line x1="18" y1="78" x2="90" y2="78" stroke="%s" stroke-width="2.6"/>' % IRON)
    for x in (18, 90):
        parts.append('<line x1="%d" y1="68" x2="%d" y2="80" stroke="%s" stroke-width="2.2"/>' % (x, x, IRON))
    # What is on the go: a kettle on the hob, or a pan, or nothing.
    kind = rng.randrange(3)
    if kind == 0:
        parts.append('<circle cx="86" cy="58" r="7" fill="%s" stroke="%s" stroke-width="1"/>' % (STEEL, INK))
        parts.append('<line x1="80" y1="58" x2="92" y2="58" stroke="%s" stroke-width="1.6"/>' % IRON)
        parts.append('<line x1="86" y1="51" x2="94" y2="46" stroke="%s" stroke-width="2"/>' % STEEL)
    elif kind == 1:
        parts.append('<circle cx="24" cy="58" r="7.5" fill="%s" stroke="%s" stroke-width="1"/>' % (IRON, INK))
        parts.append('<circle cx="24" cy="58" r="5" fill="%s"/>' % rng.choice((MEAT, CRUST, "#c9a25a")))
        parts.append('<line x1="17" y1="58" x2="6" y2="%.1f" stroke="%s" stroke-width="2.4"/>' % (rng.uniform(52, 64), IRON))
    # A bucket of sand by the fire, the galley's only fire engine.
    if rng.random() < 0.6:
        bx = rng.choice((12, 96))
        parts.append('<circle cx="%d" cy="86" r="6.5" fill="%s" stroke="%s" stroke-width="1"/>' % (bx, LEATHER, INK))
        parts.append('<circle cx="%d" cy="86" r="4.6" fill="%s"/>' % (bx, SAND))
    return _svg(w, h, "".join(parts))


def ships_coppers(rng):
    w, h = 120, 76
    parts = ['<rect x="6" y="7" width="116" height="71" rx="3" fill="%s" opacity="0.24"/>' % SHADOW,
             # The iron frame the coppers hang in, over the fire below.
             '<rect x="2" y="2" width="114" height="70" rx="3" fill="%s" stroke="%s" stroke-width="1.4"/>' % (SOOT, INK),
             '<rect x="5" y="5" width="108" height="64" rx="2" stroke="%s" stroke-width="1.4"/>' % IRON]
    fills = ("#b8a25a", "#8a7a52", "#c9b48a", MEAT)
    for k, cx in enumerate((32, 86)):
        r = 25 if k == 0 else 22
        parts.append('<circle cx="%d" cy="37" r="%d" fill="%s" stroke="%s" stroke-width="1.4"/>' % (cx, r, COPPER, INK))
        parts.append('<circle cx="%d" cy="37" r="%d" stroke="%s" stroke-width="1.2" opacity="0.7"/>' % (cx, r - 3, CLAY_DARK))
        parts.append('<path d="M%.1f,%.1f A%d,%d 0 0 1 %.1f,%.1f" stroke="%s" stroke-width="2" opacity="0.8"/>'
                     % (cx - r + 1.5, 33, r - 1, r - 1, cx - 4, 37 - r + 1.5, COPPER_LIGHT))
        # Each one shut under its lid, or open with the burgoo or the pease
        # or the salt beef in it and the steam coming off.
        if rng.random() < 0.45:
            parts.append('<circle cx="%d" cy="37" r="%d" fill="%s" stroke="%s" stroke-width="1"/>' % (cx, r - 4, COPPER_LIGHT, INK))
            parts.append('<circle cx="%d" cy="37" r="%d" stroke="%s" stroke-width="0.8" opacity="0.6"/>' % (cx, r - 9, CLAY_DARK))
            parts.append('<rect x="%d" y="35" width="14" height="4" rx="1.5" fill="%s" stroke="%s" stroke-width="0.8"/>' % (cx - 7, IRON, INK))
        else:
            parts.append('<circle cx="%d" cy="37" r="%d" fill="%s" stroke="%s" stroke-width="0.8"/>' % (cx, r - 4, rng.choice(fills), INK_SOFT))
            for _ in range(rng.randint(3, 6)):
                a, d = rng.uniform(0, 2 * math.pi), rng.uniform(0, r - 9)
                parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.7"/>'
                             % (cx + math.cos(a) * d, 37 + math.sin(a) * d, rng.uniform(1.5, 3.2), rng.choice((FAT, MEAT_LIGHT, "#e8d8a0"))))
            for _ in range(2):
                sx = cx + rng.uniform(-8, 8)
                parts.append('<path d="M%.1f,%.1f q4,-5 0,-10 q-4,-5 0,-10" stroke="%s" stroke-width="2.4" opacity="0.45"/>' % (sx, 42, STEAM))
    # The cocks at the front to draw off, and a ladle left across the frame.
    for cx in (32, 86):
        parts.append('<rect x="%d" y="64" width="6" height="8" rx="1" fill="%s" stroke="%s" stroke-width="0.8"/>' % (cx - 3, BRASS, INK))
    if rng.random() < 0.7:
        a = rng.uniform(-0.4, 0.4)
        x0, y0 = 59, 8
        x1, y1 = x0 + math.sin(a) * 50, y0 + math.cos(a) * 50
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.4"/>' % (x0, y0, x1, y1, STEEL_LIGHT))
        parts.append('<circle cx="%.1f" cy="%.1f" r="5" fill="%s" stroke="%s" stroke-width="0.9"/>' % (x1, y1, STEEL, INK))
    return _svg(w, h, "".join(parts))


def cask_tier(rng):
    w, h = 150, 104
    parts = []
    # The chocks: two timbers across the floor with a hollow cut for each
    # cask, so the tier cannot roll when she does.
    body, light, dark = _wood(rng)
    for y in (22, 78):
        parts.append(_beam(2, y, 146, y, 9, dark))
        parts.append('<line x1="3" y1="%d" x2="145" y2="%d" stroke="%s" stroke-width="1.2" opacity="0.6"/>' % (y - 3, y - 3, light))
    n = rng.choice((3, 4, 4))
    step = 144 / n
    for k in range(n):
        cx = 4 + step * (k + 0.5)
        b, l, d = _wood(rng)
        parts.extend(_cask_lying(cx, 50, step - 6, 92, b, l, d))
        # The bung, uppermost; sometimes drawn, with the spile beside it.
        if rng.random() < 0.25:
            parts.append('<circle cx="%.1f" cy="50" r="3" fill="%s" stroke="%s" stroke-width="0.8"/>' % (cx, COAL, INK))
            parts.append('<rect x="%.1f" y="56" width="3" height="5" fill="%s"/>' % (cx + 3, CORK))
        else:
            parts.append('<circle cx="%.1f" cy="50" r="3" fill="%s" stroke="%s" stroke-width="0.8"/>' % (cx, CORK, INK))
        # The cooper's mark, or the King's broad arrow, chalked on the head.
        if rng.random() < 0.4:
            parts.append('<path d="M%.1f,%.1f l-3,4 M%.1f,%.1f l3,4 M%.1f,%.1f v7" stroke="%s" stroke-width="1.2" opacity="0.8"/>'
                         % (cx, 66, cx, 66, cx, 66, CHALK))
    return _svg(w, h, "".join(parts))


def water_butts(rng):
    w, h = 132, 74
    parts = []
    body, light, dark = _wood(rng)
    # The rail along the ship's side that the butts are lashed to.
    parts.append(_beam(2, 8, 130, 8, 8, dark))
    n = rng.choice((2, 3, 3))
    xs = [24, 66, 108][:n] if n == 3 else [40, 92]
    for x in xs:
        parts.append('<circle cx="%d" cy="%d" r="20" fill="%s" opacity="0.28"/>' % (x + 4, 44, SHADOW))
    for x in xs:
        b, l, d = _wood(rng)
        parts.append('<circle cx="%d" cy="40" r="20" fill="%s" stroke="%s" stroke-width="1.4"/>' % (x, b, INK))
        parts.append('<circle cx="%d" cy="40" r="18" stroke="%s" stroke-width="2.6"/>' % (x, IRON))
        for dd in (-9, -3, 3, 9):
            e = math.sqrt(max(0, 15 ** 2 - dd * dd))
            parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.8" opacity="0.6"/>' % (x + dd, 40 - e, x + dd, 40 + e, d))
        parts.append('<path d="M%.1f,%.1f A16,16 0 0 1 %.1f,%.1f" stroke="%s" stroke-width="2" opacity="0.5"/>' % (x - 15, 35, x - 3, 24.5, l))
    # The scuttlebutt: one with its head stove in and a square hole cut, so
    # the hands can dip a drink, and the dipper hung on it.
    open_one = xs[rng.randrange(len(xs))]
    parts.append('<rect x="%d" y="32" width="14" height="14" fill="%s" stroke="%s" stroke-width="0.9"/>' % (open_one - 7, WATER, INK))
    parts.append('<line x1="%d" y1="35" x2="%d" y2="35" stroke="%s" stroke-width="1" opacity="0.6"/>' % (open_one - 5, open_one + 2, SEA_FOAM))
    if rng.random() < 0.7:
        parts.append('<circle cx="%d" cy="54" r="4" fill="%s" stroke="%s" stroke-width="0.8"/>' % (open_one + 10, STEEL, INK))
        parts.append('<line x1="%d" y1="51" x2="%d" y2="44" stroke="%s" stroke-width="1.8"/>' % (open_one + 9, open_one + 4, STEEL_LIGHT))
    # The lashing: a turn of rope round the front of each butt, its two
    # ends taken straight back to the rail and made fast there.
    for x in xs:
        d = 'M%d,12 L%d,40 A21,21 0 0 0 %d,40 L%d,12' % (x - 21, x - 21, x + 21, x + 21)
        parts.append('<path d="%s" stroke="%s" stroke-width="3.4"/>' % (d, HEMP_DARK))
        parts.append('<path d="%s" stroke="%s" stroke-width="2.2"/>' % (d, HEMP))
        for ex in (x - 21, x + 21):
            parts.append('<rect x="%d" y="8" width="6" height="6" rx="1" fill="%s" stroke="%s" stroke-width="0.8"/>' % (ex - 3, HEMP_DARK, INK))
    return _svg(w, h, "".join(parts))


def bread_bins(rng):
    w, h = 136, 76
    body, light, dark = _wood(rng)
    parts = ['<rect x="6" y="7" width="132" height="71" fill="%s" opacity="0.22"/>' % SHADOW]
    # The bread room: a row of bins along the bulkhead, lined with tin to
    # keep the rats and the damp out of the biscuit, under hinged lids.
    n = rng.choice((3, 3, 4))
    bw = 132 / n
    for k in range(n):
        x = 2 + k * bw
        parts.append('<rect x="%.1f" y="2" width="%.1f" height="72" rx="1.5" fill="%s" stroke="%s" stroke-width="1.4"/>' % (x, bw, body, INK))
        state = rng.random()
        if state < 0.3:
            # Shut: the lid, its battens and a hasp.
            parts.append('<rect x="%.1f" y="5" width="%.1f" height="66" fill="%s" stroke="%s" stroke-width="0.9"/>' % (x + 3, bw - 6, light, INK))
            parts.append(_boards(x + 3, 5, bw - 6, 66, 3, False, dark, 0.5))
            parts.append('<rect x="%.1f" y="64" width="8" height="5" fill="%s" stroke="%s" stroke-width="0.6"/>' % (x + bw / 2 - 4, IRON, INK))
            continue
        parts.append('<rect x="%.1f" y="5" width="%.1f" height="66" fill="%s" stroke="%s" stroke-width="0.9"/>' % (x + 3, bw - 6, STEEL_LIGHT, INK))
        parts.append('<rect x="%.1f" y="8" width="%.1f" height="60" fill="%s" opacity="0.35"/>' % (x + 6, bw - 12, STEEL))
        # The biscuit, heaped and jumbled, each with its docking holes; the
        # emptier the bin, the more of the tin shows.
        fill = rng.uniform(0.55, 1.0)
        top = 8 + 58 * (1 - fill)
        for _ in range(int(16 * fill) + 4):
            bx, by = rng.uniform(x + 9, x + bw - 9), rng.uniform(top + 4, 66)
            a = rng.uniform(-30, 30)
            parts.append('<g transform="rotate(%.0f %.1f %.1f)">' % (a, bx, by)
                         + '<rect x="%.1f" y="%.1f" width="11" height="11" rx="2.5" fill="%s" stroke="%s" stroke-width="0.7"/>'
                         % (bx - 5.5, by - 5.5, rng.choice((BISCUIT, BISCUIT, CRUST)), BISCUIT_DARK)
                         + "".join('<circle cx="%.1f" cy="%.1f" r="0.6" fill="%s"/>' % (bx + i * 3, by + j * 3, BISCUIT_DARK)
                                   for i in (-1, 0, 1) for j in (-1, 0, 1))
                         + '</g>')
    # A canvas bread bag half-full at the end of the row, sometimes.
    if rng.random() < 0.4:
        parts.append('<ellipse cx="%d" cy="%d" rx="12" ry="9" fill="%s" stroke="%s" stroke-width="1"/>' % (rng.choice((14, 122)), 66, rng.choice(CANVAS), INK))
    return _svg(w, h, "".join(parts))


def hen_coops(rng):
    w, h = 150, 64
    body, light, dark = _wood(rng)
    n = rng.choice((3, 4))
    cw = 146 / n
    parts = ['<rect x="6" y="7" width="146" height="57" fill="%s" opacity="0.24"/>' % SHADOW,
             '<rect x="2" y="2" width="146" height="56" rx="1.5" fill="%s" stroke="%s" stroke-width="1.4"/>' % (dark, INK),
             '<rect x="5" y="5" width="140" height="50" fill="%s"/>' % SOIL_DARK]
    # Straw on the floor of each coop, the hens in it, and then the slatted
    # top over the lot: the slats are what say coop and not crate.
    for _ in range(30):
        x, y = rng.uniform(6, 144), rng.uniform(6, 54)
        a = rng.uniform(0, math.pi)
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1" opacity="0.7"/>'
                     % (x, y, x + math.cos(a) * 6, y + math.sin(a) * 6, HAY))
    for k in range(n):
        x0 = 2 + k * cw
        for _ in range(rng.choice((0, 1, 2, 2))):
            hx, hy = rng.uniform(x0 + 12, x0 + cw - 12), rng.uniform(18, 42)
            a = rng.uniform(0, 2 * math.pi)
            col = rng.choice(FEATHER)
            parts.append('<ellipse cx="%.1f" cy="%.1f" rx="9" ry="6.5" fill="%s" stroke="%s" stroke-width="0.9" transform="rotate(%.0f %.1f %.1f)"/>'
                         % (hx, hy, col, INK, math.degrees(a), hx, hy))
            parts.append('<circle cx="%.1f" cy="%.1f" r="3.4" fill="%s" stroke="%s" stroke-width="0.7"/>'
                         % (hx + math.cos(a) * 9, hy + math.sin(a) * 9, col, INK))
            parts.append('<circle cx="%.1f" cy="%.1f" r="1.4" fill="%s"/>' % (hx + math.cos(a) * 10.5, hy + math.sin(a) * 10.5, COMB))
    for x in range(9, 146, 9):
        parts.append('<line x1="%d" y1="5" x2="%d" y2="55" stroke="%s" stroke-width="2.2"/>' % (x, x, light))
    for k in range(1, n):
        x = 2 + k * cw
        parts.append('<line x1="%.1f" y1="3" x2="%.1f" y2="57" stroke="%s" stroke-width="3.6"/>' % (x, x, body))
        parts.append('<line x1="%.1f" y1="3" x2="%.1f" y2="57" stroke="%s" stroke-width="0.8" opacity="0.7"/>' % (x - 1.8, x - 1.8, INK))
    parts.append('<rect x="5" y="5" width="140" height="50" stroke="%s" stroke-width="3"/>' % body)
    # The feed trough along the front.
    parts.append('<rect x="8" y="57" width="134" height="6" rx="1.5" fill="%s" stroke="%s" stroke-width="1"/>' % (light, INK))
    parts.append('<line x1="11" y1="60" x2="%d" y2="60" stroke="%s" stroke-width="2.4" opacity="0.9"/>' % (rng.randint(50, 139), HAY_DARK))
    return _svg(w, h, "".join(parts))


def hold_stanchion(rng):
    w, h = 104, 112
    body, light, dark = _wood(rng)
    c = 52
    parts = ['<rect x="38" y="6" width="38" height="108" fill="%s" opacity="0.22"/>' % SHADOW]
    # The keelson the post is stepped on, running fore and aft the length
    # of the stamp, with the floors crossing under it.
    for y in (14, 98):
        parts.append(_beam(2, y, 102, y, 10, dark))
    parts.append('<rect x="36" y="0" width="32" height="112" fill="%s" stroke="%s" stroke-width="1.4"/>' % (body, INK))
    parts.append('<line x1="39" y1="0" x2="39" y2="112" stroke="%s" stroke-width="1.6" opacity="0.6"/>' % light)
    parts.append('<line x1="52" y1="0" x2="52" y2="112" stroke="%s" stroke-width="0.7" opacity="0.4"/>' % dark)
    # The knees: grown crooks of oak bolted to the post and spread out along
    # the keelson and athwart it, so a blow on the post goes into the ship.
    arms = [(0, -1, 26), (0, 1, 26), (-1, 0, rng.uniform(24, 34)), (1, 0, rng.uniform(24, 34))]
    for dx, dy, ln in arms:
        wd = 10
        if dx == 0:
            pts = [(c - wd / 2, c + dy * 12), (c + wd / 2, c + dy * 12), (c + 2, c + dy * (12 + ln)), (c - 2, c + dy * (12 + ln))]
        else:
            pts = [(c + dx * 12, c - wd / 2), (c + dx * 12, c + wd / 2), (c + dx * (12 + ln), c + 2), (c + dx * (12 + ln), c - 2)]
        parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.2"/>' % (_pts(pts), light, INK))
        bx, by = c + dx * (12 + ln * 0.55), c + dy * (12 + ln * 0.55)
        parts.append('<circle cx="%.1f" cy="%.1f" r="1.6" fill="%s"/>' % (bx, by, IRON))
    # The post: square, its corners taken off, an iron band at the head.
    parts.append('<rect x="%d" y="%d" width="24" height="24" rx="3" fill="%s" stroke="%s" stroke-width="1.5"/>' % (c - 12, c - 12, body, INK))
    parts.append('<rect x="%d" y="%d" width="18" height="18" rx="2" stroke="%s" stroke-width="2.2"/>' % (c - 9, c - 9, IRON))
    parts.append('<path d="M%d,%d L%d,%d L%d,%d" stroke="%s" stroke-width="1.6" opacity="0.7"/>' % (c - 10, c + 8, c - 10, c - 10, c + 8, c - 10, light))
    parts.append('<circle cx="%d" cy="%d" r="3.5" fill="%s" opacity="0.5"/>' % (c, c, dark))
    # Hung from the post: a lantern, or a coil of spare line, or both.
    if rng.random() < 0.5:
        lx = c + rng.choice((-1, 1)) * 18
        parts.append('<circle cx="%d" cy="%d" r="14" fill="%s" opacity="0.3"/>' % (lx, c - 20, LAMPLIGHT))
        parts.append('<rect x="%d" y="%d" width="10" height="10" rx="2" fill="%s" stroke="%s" stroke-width="1"/>' % (lx - 5, c - 25, BRASS, INK))
        parts.append('<circle cx="%d" cy="%d" r="2.6" fill="%s"/>' % (lx, c - 20, FLAME))
    if rng.random() < 0.5:
        parts.append(_rope_ring(c + rng.choice((-1, 1)) * 22, c + 26, 10, rng, 3, 2.4))
    return _svg(w, h, "".join(parts))


def ballast_pigs(rng):
    w, h = 124, 92
    parts = ['<rect x="6" y="7" width="120" height="87" rx="4" fill="%s" opacity="0.2"/>' % SHADOW,
             # Stowed on shingle over the limber boards, close against the
             # keelson, which is where the weight does most good.
             '<rect x="2" y="2" width="118" height="86" rx="5" fill="%s" stroke="%s" stroke-width="1.2"/>' % (STONE_DARK, INK)]
    for _ in range(40):
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.8"/>'
                     % (rng.uniform(5, 117), rng.uniform(5, 85), rng.uniform(1, 2.4), rng.choice((STONE, STONE_LIGHT, CAVE_DARK))))
    # The pigs in tiers: a course laid one way, the next across it, as they
    # are stacked so that none can shift; the top course is what shows.
    rows = rng.choice((4, 5))
    rh = 80 / rows
    for r in range(rows):
        y = 6 + r * rh + rh / 2
        x = 6 + rng.uniform(0, 4)
        while x < 104:
            ln = rng.uniform(26, 34)
            if x + ln > 117:
                break
            col = _mix_hex(PIG_IRON, RUST, rng.uniform(0.0, 0.7))
            a = rng.uniform(-3, 3)
            parts.append('<g transform="rotate(%.1f %.1f %.1f)">' % (a, x + ln / 2, y))
            # A pig: a long bar, flat on top, the ends sloped where it came
            # out of the sand mould.
            hw = rh * 0.38
            pts = [(x, y + hw), (x + 3, y - hw), (x + ln - 3, y - hw), (x + ln, y + hw)]
            parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.1"/>' % (_pts(pts), col, INK))
            parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.4" opacity="0.6"/>'
                         % (x + 4, y - hw + 1.6, x + ln - 4, y - hw + 1.6, GUN_LIGHT))
            # The broad arrow cast into a King's pig, now and then.
            if rng.random() < 0.25:
                mx = x + ln / 2
                parts.append('<path d="M%.1f,%.1f l-2.5,3 M%.1f,%.1f l2.5,3 M%.1f,%.1f v5" stroke="%s" stroke-width="0.8" opacity="0.8"/>'
                             % (mx, y - 2.5, mx, y - 2.5, mx, y - 2.5, INK))
            parts.append('</g>')
            x += ln + rng.uniform(1.5, 4)
    return _svg(w, h, "".join(parts))


# ---------------------------------------------------------------------- lamps
#
# Lights for the rooms the Light tool lights, from above at battle scale: a
# cartwheel chandelier on its chains, a lantern hung from a hook, a branched
# candelabrum, a cresset burning on its pole, a pricket stand of votive
# candles, a light crystal on a plinth, a standing oil lamp and a rushlight
# in its iron clip. Each sits on its own pool of light, so the art says where
# the Light tool's lights belong. Added 2026-12-28 (art version 29), the day
# lights could be hung high.

CRYSTAL = "#a8e4f0"
CRYSTAL_DARK = "#4f9fb4"


def _pool(cx, cy, r, colour=LAMPLIGHT, rings=4, strength=1.0):
    """The ground lit round a light: rings of glow fading outward, drawn
    first so everything else stands in them."""
    return "".join('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="%.2f"/>'
                   % (cx, cy, r * (1 - k / (rings + 1.0)), colour, (0.06 + k * 0.035) * strength)
                   for k in range(rings))


def chandelier(rng):
    w = h = 100
    c = 50
    n = rng.choice((6, 8, 8, 10))
    lit = rng.random() < 0.85
    parts = [_pool(c, c, 48)] if lit else []
    # The wheel: an iron hoop with spokes to a hub, hung on three chains that
    # run up from the rim to the hook above the middle.
    parts.append('<circle cx="%d" cy="%d" r="34" fill="none" stroke="%s" stroke-width="5" opacity="0.25" transform="translate(4 5)"/>' % (c, c, SHADOW))
    rim = rng.choice((IRON, IRON, BRASS))
    turn = rng.uniform(0, 360)
    for k in range(n):
        a = math.radians(turn + k * 360.0 / n)
        parts.append('<line x1="%d" y1="%d" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2"/>'
                     % (c, c, c + math.cos(a) * 34, c + math.sin(a) * 34, rim))
    parts.append('<circle cx="%d" cy="%d" r="34" stroke="%s" stroke-width="5.2"/>' % (c, c, INK))
    parts.append('<circle cx="%d" cy="%d" r="34" stroke="%s" stroke-width="3.6"/>' % (c, c, rim))
    for k in range(3):
        a = math.radians(turn + 60 + k * 120)
        x, y = c + math.cos(a) * 34, c + math.sin(a) * 34
        parts.append('<line x1="%.1f" y1="%.1f" x2="%d" y2="%d" stroke="%s" stroke-width="1.2" stroke-dasharray="2.4 1.6"/>' % (x, y, c, c, STEEL))
    parts.append('<circle cx="%d" cy="%d" r="6" fill="%s" stroke="%s" stroke-width="1.1"/>' % (c, c, rim, INK))
    parts.append('<circle cx="%d" cy="%d" r="2.2" fill="%s"/>' % (c, c, STEEL_LIGHT))
    # A candle on a pricket over every spoke, some burned lower than others.
    for k in range(n):
        a = math.radians(turn + (k + 0.5) * 360.0 / n)
        parts.append(_candle(c + math.cos(a) * 34, c + math.sin(a) * 34, rng.uniform(3.2, 4.4), lit and rng.random() < 0.9))
    return _svg(w, h, "".join(parts))


def hanging_lantern(rng):
    w = h = 64
    c = 32
    lit = rng.random() < 0.85
    parts = [_pool(c, c, 31)] if lit else []
    # The chain runs off to the bracket in the beam above; from overhead it
    # is a line of links out to one side.
    a = rng.choice((0, 90, 180, 270)) + rng.uniform(-12, 12)
    ex, ey = c + math.cos(math.radians(a)) * 28, c + math.sin(math.radians(a)) * 28
    parts.append('<line x1="%d" y1="%d" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.6" stroke-dasharray="2.6 1.4"/>' % (c, c, ex, ey, IRON))
    parts.append('<circle cx="%.1f" cy="%.1f" r="2.2" fill="%s" stroke="%s" stroke-width="0.7"/>' % (ex, ey, IRON, INK))
    six = rng.random() < 0.5
    sides = 6 if six else 4
    r = 13
    pts = [(c + math.cos(math.radians(45 + k * 360.0 / sides if not six else k * 60)) * r,
            c + math.sin(math.radians(45 + k * 360.0 / sides if not six else k * 60)) * r) for k in range(sides)]
    parts.append('<polygon points="%s" fill="%s" opacity="0.25" transform="translate(3 4)"/>' % (_pts(pts), SHADOW))
    parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="1.2"/>' % (_pts(pts), LAMPLIGHT if lit else GLASS, INK))
    # The panes between the frame's uprights, and the pierced cap on top.
    for x, y in pts:
        parts.append('<line x1="%d" y1="%d" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.4"/>' % (c, c, x, y, SOOT))
    parts.append('<circle cx="%d" cy="%d" r="5.5" fill="%s" stroke="%s" stroke-width="1"/>' % (c, c, rng.choice((IRON, BRASS)), INK))
    for k in range(6):
        aa = math.radians(k * 60)
        parts.append('<circle cx="%.1f" cy="%.1f" r="0.8" fill="%s"/>' % (c + math.cos(aa) * 3.4, c + math.sin(aa) * 3.4, FLAME_HOT if lit else SOOT))
    parts.append('<circle cx="%d" cy="%d" r="1.8" fill="%s" stroke="%s" stroke-width="0.6"/>' % (c, c, STEEL, INK))
    return _svg(w, h, "".join(parts))


def candelabrum(rng):
    w = h = 72
    c = 36
    arms = rng.choice((3, 5, 7))
    lit = rng.random() < 0.8
    parts = [_pool(c, c, 34, strength=0.9)] if lit else []
    # A standing candelabrum: the foot spread on the floor, the branches
    # along one line, as a seven-branched one is, or round if it is a tree.
    parts.append('<circle cx="%d" cy="%d" r="13" fill="%s" opacity="0.25" transform="translate(3 4)"/>' % (c, c, SHADOW))
    metal, light = rng.choice(((BRASS, BRASS_LIGHT), (GILT, GILT_LIGHT), (STEEL, STEEL_LIGHT)))
    for k in range(3):
        a = math.radians(30 + k * 120)
        parts.append('<path d="M%d,%d L%.1f,%.1f" stroke="%s" stroke-width="3.4"/>' % (c, c, c + math.cos(a) * 14, c + math.sin(a) * 14, metal))
        parts.append('<circle cx="%.1f" cy="%.1f" r="2.4" fill="%s" stroke="%s" stroke-width="0.7"/>' % (c + math.cos(a) * 14, c + math.sin(a) * 14, metal, INK))
    straight = rng.random() < 0.6
    spots = []
    if straight:
        span = 26
        ang = math.radians(rng.choice((0, 90)))
        for k in range(arms):
            t = (k / (arms - 1.0) - 0.5) * 2 * span
            spots.append((c + math.cos(ang) * t, c + math.sin(ang) * t))
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="3.6"/>' % (spots[0] + spots[-1] + (INK,)))
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.4"/>' % (spots[0] + spots[-1] + (metal,)))
    else:
        spots.append((c, c))
        for k in range(arms - 1):
            a = math.radians(k * 360.0 / (arms - 1))
            spots.append((c + math.cos(a) * 20, c + math.sin(a) * 20))
            parts.append('<path d="M%d,%d Q%.1f,%.1f %.1f,%.1f" stroke="%s" stroke-width="2.4"/>'
                         % (c, c, c + math.cos(a + 0.5) * 14, c + math.sin(a + 0.5) * 14, spots[-1][0], spots[-1][1], metal))
    parts.append('<circle cx="%d" cy="%d" r="5" fill="%s" stroke="%s" stroke-width="1"/>' % (c, c, metal, INK))
    parts.append('<circle cx="%d" cy="%d" r="2" fill="%s"/>' % (c - 1, c - 1, light))
    for x, y in spots:
        parts.append('<circle cx="%.1f" cy="%.1f" r="4.8" fill="%s" stroke="%s" stroke-width="0.8"/>' % (x, y, metal, INK))
        parts.append(_candle(x, y, 3.2, lit and rng.random() < 0.92))
    return _svg(w, h, "".join(parts))


def cresset(rng):
    w = h = 64
    c = 32
    parts = [_pool(c, c, 31, colour=FLAME, strength=1.1)]
    # An iron basket of pitch-soaked rope and pine knots on a pole: from
    # above, the cage of straps round the fire, and the sparks thrown out.
    parts.append('<circle cx="%d" cy="%d" r="15" fill="%s" opacity="0.25" transform="translate(3 4)"/>' % (c, c, SHADOW))
    parts.append('<circle cx="%d" cy="%d" r="15" fill="#2a1d16" stroke="%s" stroke-width="1.3"/>' % (c, c, INK))
    turn = rng.uniform(0, 45)
    straps = rng.choice((6, 8))
    for k in range(straps):
        a = math.radians(turn + k * 360.0 / straps)
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.4"/>'
                     % (c + math.cos(a) * 9, c + math.sin(a) * 9, c + math.cos(a) * 19, c + math.sin(a) * 19, IRON))
        parts.append('<path d="M%.1f,%.1f q%.1f,%.1f %.1f,%.1f" stroke="%s" stroke-width="1.8"/>'
                     % (c + math.cos(a) * 19, c + math.sin(a) * 19, math.cos(a + 1.6) * 3, math.sin(a + 1.6) * 3,
                        math.cos(a) * 3, math.sin(a) * 3, IRON))
    parts.append('<circle cx="%d" cy="%d" r="15" stroke="%s" stroke-width="2.2"/>' % (c, c, IRON))
    for _ in range(rng.randint(8, 13)):
        x, y = c + rng.uniform(-9, 9), c + rng.uniform(-9, 9)
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="0.92"/>' % (x, y, rng.uniform(2, 4.2), rng.choice((EMBER, FLAME, FLAME, "#d0542a"))))
    parts.append('<circle cx="%d" cy="%d" r="4.5" fill="%s"/>' % (c, c, FLAME_HOT))
    for _ in range(rng.randint(4, 8)):
        a, d = rng.uniform(0, 2 * math.pi), rng.uniform(20, 28)
        parts.append('<circle cx="%.1f" cy="%.1f" r="0.9" fill="%s"/>' % (c + math.cos(a) * d, c + math.sin(a) * d, FLAME_HOT))
    return _svg(w, h, "".join(parts))


def votive_rack(rng):
    w, h = 96, 56
    parts = [_pool(48, 28, 46, strength=0.8)]
    # A pricket stand: an iron tray of sand on legs, rows of spikes for the
    # candles, and a box for the alms at one end.
    parts.append('<rect x="7" y="13" width="86" height="40" rx="3" fill="%s" opacity="0.25"/>' % SHADOW)
    parts.append('<rect x="4" y="9" width="84" height="38" rx="3" fill="%s" stroke="%s" stroke-width="1.4"/>' % (IRON, INK))
    parts.append('<rect x="7" y="12" width="78" height="32" rx="2" fill="%s" stroke="%s" stroke-width="0.8"/>' % (SAND_DARK, INK_SOFT))
    for x in range(10, 84, 3):
        parts.append('<line x1="%d" y1="13" x2="%d" y2="43" stroke="%s" stroke-width="0.5" opacity="0.4"/>' % (x, x, SAND))
    full = rng.uniform(0.45, 0.95)
    for row, y in enumerate((19, 28, 37)):
        for k in range(8):
            x = 13 + k * 9.4 + (4.7 if row % 2 else 0)
            if x > 82:
                continue
            if rng.random() < full:
                parts.append(_candle(x, y, rng.uniform(1.7, 2.5), rng.random() < 0.8))
            else:
                parts.append('<circle cx="%.1f" cy="%d" r="0.9" fill="%s"/>' % (x, y, IRON))
    if rng.random() < 0.7:
        parts.append('<rect x="70" y="0" width="18" height="11" rx="1" fill="%s" stroke="%s" stroke-width="1"/>' % (WOOD_DARK, INK))
        parts.append('<line x1="75" y1="5.5" x2="83" y2="5.5" stroke="%s" stroke-width="1.4"/>' % SOOT)
    return _svg(w, h, "".join(parts))


def light_crystal(rng):
    w = h = 64
    c = 32
    glow, deep = rng.choice(((CRYSTAL, CRYSTAL_DARK), (WARD_GLOW, "#3f8a92"), ("#d8c0f4", "#7a58a8"), ("#fff0b0", "#b89a40")))
    parts = [_pool(c, c, 31, colour=glow, strength=1.1)]
    # A cut stone that shines of itself, set in a claw on a plinth: from
    # above, the facets of its crown radiating from the table.
    parts.append('<rect x="15" y="15" width="34" height="34" rx="3" fill="%s" opacity="0.25" transform="translate(3 4)"/>' % SHADOW)
    plinth = rng.choice((STONE, STONE_DARK, "#7c7a86"))
    parts.append('<rect x="14" y="14" width="36" height="36" rx="3" fill="%s" stroke="%s" stroke-width="1.3"/>' % (plinth, INK))
    parts.append('<rect x="18" y="18" width="28" height="28" rx="2" stroke="%s" stroke-width="0.8" opacity="0.6"/>' % STONE_LIGHT)
    sides = rng.choice((6, 8))
    turn = rng.uniform(0, 30)
    outer = [(c + math.cos(math.radians(turn + k * 360.0 / sides)) * 11, c + math.sin(math.radians(turn + k * 360.0 / sides)) * 11) for k in range(sides)]
    inner = [(c + math.cos(math.radians(turn + k * 360.0 / sides)) * 5, c + math.sin(math.radians(turn + k * 360.0 / sides)) * 5) for k in range(sides)]
    for k in range(sides):
        a, b = outer[k], outer[(k + 1) % sides]
        ia, ib = inner[k], inner[(k + 1) % sides]
        # Facets toward the north-west catch the light; the rest are deeper.
        mx, my = (a[0] + b[0]) / 2 - c, (a[1] + b[1]) / 2 - c
        fill = glow if mx + my < 0 else deep
        parts.append('<polygon points="%s" fill="%s" stroke="%s" stroke-width="0.6"/>' % (_pts([a, b, ib, ia]), fill, INK_SOFT))
    parts.append('<polygon points="%s" fill="#ffffff" stroke="%s" stroke-width="0.6" opacity="0.9"/>' % (_pts(inner), INK_SOFT))
    parts.append('<polygon points="%s" stroke="%s" stroke-width="1.2"/>' % (_pts(outer), INK))
    for k in range(4):
        a = math.radians(45 + k * 90)
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2"/>'
                     % (c + math.cos(a) * 9, c + math.sin(a) * 9, c + math.cos(a) * 14, c + math.sin(a) * 14, rng.choice((BRASS, STEEL))))
    return _svg(w, h, "".join(parts))


def lamp_stand(rng):
    w = h = 56
    c = 28
    lit = rng.random() < 0.85
    parts = [_pool(c, c, 27, strength=0.9)] if lit else []
    # A tall oil lamp on a turned stand: the round foot, the dish at the top
    # with its spout, and the flame at the spout's end.
    parts.append('<circle cx="%d" cy="%d" r="13" fill="%s" opacity="0.25" transform="translate(3 4)"/>' % (c, c, SHADOW))
    foot = rng.choice((BRASS, CLAY, WOOD_DARK))
    parts.append('<circle cx="%d" cy="%d" r="13" fill="%s" stroke="%s" stroke-width="1.2"/>' % (c, c, foot, INK))
    parts.append('<circle cx="%d" cy="%d" r="10" stroke="%s" stroke-width="0.8" opacity="0.6"/>' % (c, c, INK_SOFT))
    a = math.radians(rng.uniform(0, 360))
    sx, sy = c + math.cos(a) * 12, c + math.sin(a) * 12
    body = rng.choice((CLAY_LIGHT, BRASS, "#9a7a5a"))
    parts.append('<path d="M%.1f,%.1f L%.1f,%.1f" stroke="%s" stroke-width="6"/>' % (c, c, sx, sy, INK))
    parts.append('<path d="M%.1f,%.1f L%.1f,%.1f" stroke="%s" stroke-width="4"/>' % (c, c, sx, sy, body))
    parts.append('<circle cx="%d" cy="%d" r="7.5" fill="%s" stroke="%s" stroke-width="1.1"/>' % (c, c, body, INK))
    parts.append('<circle cx="%d" cy="%d" r="3.2" fill="%s" stroke="%s" stroke-width="0.7"/>' % (c, c, PITCH, INK_SOFT))
    if lit:
        parts.append('<circle cx="%.1f" cy="%.1f" r="4.4" fill="%s" opacity="0.4"/>' % (sx, sy, FLAME))
        parts.append('<circle cx="%.1f" cy="%.1f" r="2.4" fill="%s"/>' % (sx, sy, FLAME))
        parts.append('<circle cx="%.1f" cy="%.1f" r="1.1" fill="%s"/>' % (sx, sy, FLAME_HOT))
    return _svg(w, h, "".join(parts))


def rushlight(rng):
    w = h = 48
    c = 24
    lit = rng.random() < 0.8
    parts = [_pool(c, c, 22, strength=0.7)] if lit else []
    # The poor man's candle: a peeled rush dipped in fat, held slantwise in
    # the jaws of an iron clip on a wooden block, burning at the top end.
    body, light, dark = _wood(rng)
    parts.append('<rect x="13" y="13" width="22" height="22" rx="2" fill="%s" opacity="0.25" transform="translate(2 3)"/>' % SHADOW)
    parts.append('<rect x="13" y="13" width="22" height="22" rx="2" fill="%s" stroke="%s" stroke-width="1.1"/>' % (body, INK))
    parts.append('<line x1="15" y1="15" x2="33" y2="15" stroke="%s" stroke-width="1.2" opacity="0.6"/>' % light)
    a = math.radians(rng.uniform(0, 360))
    ex, ey = c + math.cos(a) * 18, c + math.sin(a) * 18
    bx, by = c - math.cos(a) * 6, c - math.sin(a) * 6
    parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.2"/>' % (bx, by, ex, ey, "#c9b98a"))
    parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.6" opacity="0.6"/>' % (bx, by, ex, ey, FAT))
    # The clip, and the candle socket on its other arm that it doubles as.
    parts.append('<circle cx="%d" cy="%d" r="3.6" fill="%s" stroke="%s" stroke-width="0.8"/>' % (c, c, IRON, INK))
    px, py = c + math.cos(a + 2.2) * 8, c + math.sin(a + 2.2) * 8
    parts.append('<line x1="%d" y1="%d" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2"/>' % (c, c, px, py, IRON))
    parts.append('<circle cx="%.1f" cy="%.1f" r="2.6" fill="%s" stroke="%s" stroke-width="0.7"/>' % (px, py, IRON, INK))
    if lit:
        parts.append('<circle cx="%.1f" cy="%.1f" r="3.6" fill="%s" opacity="0.4"/>' % (ex, ey, FLAME))
        parts.append('<circle cx="%.1f" cy="%.1f" r="1.8" fill="%s"/>' % (ex, ey, FLAME))
        parts.append('<circle cx="%.1f" cy="%.1f" r="0.8" fill="%s"/>' % (ex, ey, FLAME_HOT))
    else:
        parts.append('<circle cx="%.1f" cy="%.1f" r="1.2" fill="%s"/>' % (ex, ey, SOOT))
    return _svg(w, h, "".join(parts))


# ------------------------------------------------------------------ bathhouse
#
# A bathhouse from above at battle scale: a plunge pool with steps down into
# it, a sauna stove heaped with stones, a slatted bench, a stone laver with
# its spout, a towel rail, a wooden soaking tub, a marble rubbing slab and a
# pair of buckets with a ladle. Added 2026-12-29 (art version 30), with the
# duckboards, wet tiles and hot spring they stand on.

TOWEL = ["#efe8da", "#d8cfb8", "#b8c8cc", "#c9a8a0"]
MARBLE_SLAB = "#e4ddd0"
MARBLE_VEIN = "#a89e90"
SAUNA_STONE = ["#6a6460", "#7c756e", "#55504c", "#8a8278"]


def _steam_curls(cx, cy, n, rng, spread=10):
    """A few rising wisps, which from above read as soft hooks of white."""
    out = []
    for _ in range(n):
        x, y = cx + rng.uniform(-spread, spread), cy + rng.uniform(-spread, spread)
        out.append('<path d="M%.1f,%.1f q4,-5 0,-10 q-4,-5 0,-10" stroke="%s" stroke-width="1.6" opacity="0.55"/>'
                   % (x, y + 10, STEAM))
    return "".join(out)


def plunge_pool(rng):
    w, h = 150, 104
    parts = []
    # A sunken pool: a broad stone kerb, the water inside, and steps going
    # down into one corner, each one a little bluer for the water over it.
    parts.append('<rect x="5" y="6" width="144" height="98" rx="4" fill="%s" opacity="0.25"/>' % SHADOW)
    kerb = rng.choice((STONE, STONE_LIGHT, MARBLE_SLAB))
    parts.append('<rect x="2" y="2" width="144" height="98" rx="4" fill="%s" stroke="%s" stroke-width="1.5"/>' % (kerb, INK))
    parts.append('<rect x="14" y="14" width="120" height="74" rx="2" fill="%s" stroke="%s" stroke-width="1.3"/>' % (BATH_WATER, INK))
    # The tiled floor seen through it.
    for x in range(24, 134, 10):
        parts.append('<line x1="%d" y1="15" x2="%d" y2="87" stroke="#6fa8ac" stroke-width="0.6" opacity="0.6"/>' % (x, x))
    for y in range(24, 88, 10):
        parts.append('<line x1="15" y1="%d" x2="133" y2="%d" stroke="#6fa8ac" stroke-width="0.6" opacity="0.6"/>' % (y, y))
    left = rng.random() < 0.5
    sx = 14 if left else 104
    for k in range(3):
        col = _mix_hex(kerb, BATH_WATER, 0.25 + k * 0.22)
        x = sx if left else sx + k * 10
        parts.append('<rect x="%d" y="14" width="%d" height="%d" fill="%s" stroke="%s" stroke-width="0.9"/>'
                     % (x, 30 - k * 10, 30 - k * 10, col, INK_SOFT))
    # Ripples, and a spout pouring cold water in from the far kerb.
    for _ in range(rng.randint(2, 4)):
        cx, cy = rng.uniform(50, 110), rng.uniform(40, 76)
        parts.append(_ripple(cx, cy, rng.uniform(8, 14), rng.uniform(4, 7), 0.6))
    if rng.random() < 0.7:
        x = rng.uniform(50, 100)
        parts.append('<rect x="%.1f" y="0" width="10" height="9" rx="2" fill="%s" stroke="%s" stroke-width="1"/>' % (x - 5, BRASS, INK))
        parts.append('<path d="M%.1f,9 v8" stroke="#e8f6f4" stroke-width="2.4" opacity="0.85"/>' % x)
        parts.append(_ripple(x, 20, 6, 3, 0.9))
    return _svg(w, h, "".join(parts))


def sauna_stove(rng):
    w = h = 68
    parts = []
    # An iron firebox with the stones heaped on top: from above it is the
    # stones that show, round and grey, with the glow of the fire at the
    # stoking door and the steam off a ladle of water just thrown.
    parts.append('<rect x="11" y="12" width="50" height="50" rx="5" fill="%s" opacity="0.28"/>' % SHADOW)
    parts.append('<rect x="8" y="8" width="50" height="50" rx="5" fill="%s" stroke="%s" stroke-width="1.5"/>' % (IRON, INK))
    parts.append('<rect x="12" y="12" width="42" height="42" rx="3" fill="%s"/>' % SOOT)
    for _ in range(rng.randint(16, 22)):
        x, y = rng.uniform(16, 50), rng.uniform(16, 50)
        r = rng.uniform(3.2, 5.6)
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.8"/>'
                     % (x, y, r, rng.choice(SAUNA_STONE), INK))
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#a8a098" opacity="0.5"/>' % (x - r * 0.3, y - r * 0.3, r * 0.35))
    # The stoking door on the side the bather does not sit, glowing.
    side = rng.choice(("s", "e"))
    if side == "s":
        parts.append('<rect x="24" y="56" width="18" height="6" rx="1" fill="%s" stroke="%s" stroke-width="1"/>' % (COAL_GLOW, INK))
    else:
        parts.append('<rect x="56" y="24" width="6" height="18" rx="1" fill="%s" stroke="%s" stroke-width="1"/>' % (COAL_GLOW, INK))
    if rng.random() < 0.75:
        parts.append(_steam_curls(33, 30, rng.randint(2, 4), rng))
    return _svg(w, h, "".join(parts))


def bath_bench(rng):
    w, h = 116, 42
    parts = []
    body, light, dark = _wood(rng)
    # Slats run the length of the bench with a finger's gap between, so the
    # water runs off; the two cross-pieces underneath show at the ends.
    parts.append('<rect x="5" y="6" width="110" height="36" rx="2" fill="%s" opacity="0.25"/>' % SHADOW)
    for x in (12, 98):
        parts.append('<rect x="%d" y="2" width="8" height="36" fill="%s" stroke="%s" stroke-width="0.9"/>' % (x, dark, INK))
    slats = rng.choice((4, 5))
    sh = 36.0 / slats
    for k in range(slats):
        y = 2 + k * sh + 0.8
        parts.append('<rect x="2" y="%.1f" width="110" height="%.1f" rx="1.5" fill="%s" stroke="%s" stroke-width="1"/>' % (y, sh - 1.6, body, INK))
        parts.append('<line x1="6" y1="%.1f" x2="108" y2="%.1f" stroke="%s" stroke-width="0.8" opacity="0.6"/>' % (y + 1.4, y + 1.4, light))
    # A towel folded on one end, or a bather's sandals beside it.
    if rng.random() < 0.7:
        x = rng.choice((10, 70))
        col = rng.choice(TOWEL)
        parts.append('<rect x="%d" y="6" width="30" height="28" rx="2" fill="%s" stroke="%s" stroke-width="1"/>' % (x, col, INK))
        parts.append('<line x1="%d" y1="13" x2="%d" y2="13" stroke="%s" stroke-width="1.2" opacity="0.5"/>' % (x + 2, x + 28, INK_SOFT))
        parts.append('<line x1="%d" y1="28" x2="%d" y2="28" stroke="%s" stroke-width="2" opacity="0.6"/>' % (x + 2, x + 28, rng.choice(CLOTHS)))
    return _svg(w, h, "".join(parts))


def laver(rng):
    w = h = 72
    c = 36
    parts = []
    # A round basin of stone on a pedestal, a lip all round, water in it and
    # the spout above it -- a beast's head, as the Romans had them -- off to
    # one side where the wall would be.
    stone = rng.choice((STONE, STONE_LIGHT, MARBLE_SLAB))
    parts.append('<circle cx="%d" cy="%d" r="27" fill="%s" opacity="0.25" transform="translate(3 4)"/>' % (c, c, SHADOW))
    parts.append('<circle cx="%d" cy="%d" r="27" fill="%s" stroke="%s" stroke-width="1.5"/>' % (c, c, stone, INK))
    parts.append('<circle cx="%d" cy="%d" r="23" stroke="%s" stroke-width="1" opacity="0.6"/>' % (c, c, STONE_DARK))
    parts.append('<circle cx="%d" cy="%d" r="19" fill="%s" stroke="%s" stroke-width="1.2"/>' % (c, c, BATH_WATER, INK))
    parts.append(_ripple(c, c + 2, 10, 6, 0.7))
    if rng.random() < 0.8:
        a = math.radians(rng.choice((270, 270, 0, 180)))
        hx, hy = c + math.cos(a) * 30, c + math.sin(a) * 30
        metal = rng.choice((BRASS, COPPER, STONE_DARK))
        parts.append('<circle cx="%.1f" cy="%.1f" r="6" fill="%s" stroke="%s" stroke-width="1.1"/>' % (hx, hy, metal, INK))
        parts.append('<circle cx="%.1f" cy="%.1f" r="1.5" fill="%s"/>' % (hx - 2, hy - 1, INK))
        parts.append('<circle cx="%.1f" cy="%.1f" r="1.5" fill="%s"/>' % (hx + 2, hy - 1, INK))
        sx, sy = c + math.cos(a) * 21, c + math.sin(a) * 21
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="#e8f6f4" stroke-width="2.2" opacity="0.85"/>'
                     % (hx - math.cos(a) * 5, hy - math.sin(a) * 5, sx, sy))
        parts.append(_ripple(sx - math.cos(a) * 3, sy - math.sin(a) * 3, 4, 2.5, 0.9))
    return _svg(w, h, "".join(parts))


def towel_rack(rng):
    w, h = 96, 36
    parts = []
    body, light, dark = _wood(rng)
    # A rail on two feet with the towels thrown over it: from above, the
    # rail is a line and each towel a bulge hanging off both sides of it.
    parts.append('<rect x="5" y="8" width="90" height="26" rx="3" fill="%s" opacity="0.22"/>' % SHADOW)
    for x in (4, 86):
        parts.append('<rect x="%d" y="4" width="6" height="28" rx="1.5" fill="%s" stroke="%s" stroke-width="1"/>' % (x, dark, INK))
    parts.append('<rect x="4" y="16" width="88" height="4" rx="2" fill="%s" stroke="%s" stroke-width="1"/>' % (body, INK))
    x = 14
    while x < 80:
        tw = rng.uniform(14, 22)
        if x + tw > 84:
            break
        if rng.random() < 0.85:
            col = rng.choice(TOWEL)
            parts.append('<rect x="%.1f" y="6" width="%.1f" height="24" rx="3" fill="%s" stroke="%s" stroke-width="1"/>' % (x, tw, col, INK))
            parts.append('<line x1="%.1f" y1="18" x2="%.1f" y2="18" stroke="%s" stroke-width="1" opacity="0.45"/>' % (x + 1, x + tw - 1, INK_SOFT))
            if rng.random() < 0.5:
                stripe = rng.choice(CLOTHS)
                for yy in (9, 27):
                    parts.append('<line x1="%.1f" y1="%d" x2="%.1f" y2="%d" stroke="%s" stroke-width="1.6"/>' % (x + 1.5, yy, x + tw - 1.5, yy, stripe))
        x += tw + rng.uniform(2, 5)
    return _svg(w, h, "".join(parts))


def soaking_tub(rng):
    w = h = 88
    c = 42
    parts = []
    body, light, dark = _wood(rng)
    # A deep round tub of staves bound with hoops, a step up to it, and the
    # water nearly to the brim, steaming.
    parts.append('<circle cx="%d" cy="%d" r="36" fill="%s" opacity="0.25" transform="translate(3 4)"/>' % (c, c, SHADOW))
    cid = "s%d" % rng.randrange(100000)
    staves = "".join('<line x1="%d" y1="%d" x2="%.1f" y2="%.1f"/>'
                     % (c, c, c + math.cos(math.radians(k * 12)) * 40, c + math.sin(math.radians(k * 12)) * 40) for k in range(30))
    parts.append('<clipPath id="%s"><circle cx="%d" cy="%d" r="36"/></clipPath>' % (cid, c, c))
    parts.append('<circle cx="%d" cy="%d" r="36" fill="%s"/>' % (c, c, body))
    parts.append('<g clip-path="url(#%s)" stroke="%s" stroke-width="0.9" opacity="0.6">%s</g>' % (cid, dark, staves))
    parts.append('<circle cx="%d" cy="%d" r="36" stroke="%s" stroke-width="1.5"/>' % (c, c, INK))
    parts.append('<circle cx="%d" cy="%d" r="34" stroke="%s" stroke-width="2"/>' % (c, c, IRON))
    parts.append('<circle cx="%d" cy="%d" r="29" fill="%s" stroke="%s" stroke-width="1.2"/>' % (c, c, BATH_WATER, INK))
    parts.append(_ripple(c - 6, c + 4, 12, 7, 0.6))
    # A bench round the inside, for sitting in it up to the neck.
    if rng.random() < 0.6:
        parts.append('<path d="M%d,%d a27,27 0 0 1 %d,0" stroke="%s" stroke-width="5" opacity="0.75"/>' % (c - 27, c, 54, light))
    side = rng.choice(((c - 14, 78, 28, 9), (78, c - 14, 9, 28)))
    parts.append('<rect x="%d" y="%d" width="%d" height="%d" rx="1.5" fill="%s" stroke="%s" stroke-width="1"/>' % (side + (light, INK)))
    if rng.random() < 0.7:
        parts.append(_steam_curls(c, c - 4, rng.randint(2, 3), rng, spread=12))
    return _svg(w, h, "".join(parts))


def rubbing_slab(rng):
    w, h = 112, 62
    parts = []
    # A long marble table for the oil and the strigil: veined stone, a
    # folded cloth at the head, a flask of oil and the curved scraper.
    parts.append('<rect x="7" y="9" width="104" height="50" rx="4" fill="%s" opacity="0.25"/>' % SHADOW)
    slab = rng.choice((MARBLE_SLAB, STONE_LIGHT, "#d8d4cc"))
    parts.append('<rect x="4" y="5" width="104" height="50" rx="4" fill="%s" stroke="%s" stroke-width="1.5"/>' % (slab, INK))
    for _ in range(rng.randint(3, 5)):
        x, y = rng.uniform(10, 90), rng.uniform(10, 48)
        parts.append('<path d="M%.1f,%.1f q%.1f,%.1f %.1f,%.1f t%.1f,%.1f" stroke="%s" stroke-width="0.8" opacity="0.6"/>'
                     % (x, y, rng.uniform(4, 10), rng.uniform(-6, 6), rng.uniform(10, 18), rng.uniform(-4, 4),
                        rng.uniform(8, 14), rng.uniform(-4, 4), MARBLE_VEIN))
    parts.append('<rect x="8" y="9" width="96" height="42" rx="2" stroke="%s" stroke-width="0.8" opacity="0.5"/>' % STONE_DARK)
    head = rng.random() < 0.5
    hx = 10 if head else 80
    parts.append('<rect x="%d" y="14" width="22" height="32" rx="6" fill="%s" stroke="%s" stroke-width="1"/>' % (hx, rng.choice(TOWEL), INK))
    # The oil flask, round-bellied, and the strigil beside it.
    fx = 70 if head else 30
    parts.append('<circle cx="%d" cy="12" r="5" fill="%s" stroke="%s" stroke-width="1"/>' % (fx, rng.choice((CLAY, GLASS, CLAY_LIGHT)), INK))
    parts.append('<circle cx="%d" cy="12" r="1.6" fill="%s"/>' % (fx, AMBER))
    parts.append('<path d="M%d,48 q8,-10 16,-4" stroke="%s" stroke-width="2.6"/>' % (fx - 12, INK))
    parts.append('<path d="M%d,48 q8,-10 16,-4" stroke="%s" stroke-width="1.6"/>' % (fx - 12, rng.choice((BRASS, STEEL))))
    return _svg(w, h, "".join(parts))


def bath_buckets(rng):
    w, h = 72, 50
    parts = []
    body, light, dark = _wood(rng)
    # Two stave buckets, one full and one nearly empty, and the long-handled
    # ladle the bath attendant throws water on the stones with.
    for cx, cy, r, full in ((20, 26, 17, 0.9), (52, 28, 14, rng.uniform(0.2, 0.9))):
        parts.append('<circle cx="%d" cy="%d" r="%d" fill="%s" opacity="0.25" transform="translate(2 3)"/>' % (cx, cy, r, SHADOW))
        parts.append('<circle cx="%d" cy="%d" r="%d" fill="%s" stroke="%s" stroke-width="1.3"/>' % (cx, cy, r, body, INK))
        parts.append('<circle cx="%d" cy="%d" r="%.1f" stroke="%s" stroke-width="1.6"/>' % (cx, cy, r - 1.4, rng.choice((IRON, BRASS, COPPER))))
        inner = (r - 3.5) * full
        parts.append('<circle cx="%d" cy="%d" r="%.1f" fill="%s"/>' % (cx, cy, r - 3.5, dark))
        parts.append('<circle cx="%d" cy="%d" r="%.1f" fill="%s" stroke="%s" stroke-width="0.6"/>' % (cx, cy, inner, BATH_WATER, INK_SOFT))
    a = rng.uniform(-0.5, 0.5)
    lx, ly = 20, 26
    ex, ey = lx + math.cos(a) * 44, ly + math.sin(a) * 18 + 16
    parts.append('<line x1="%d" y1="%d" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="3.2"/>' % (lx, ly, ex, ey, INK))
    parts.append('<line x1="%d" y1="%d" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2"/>' % (lx, ly, ex, ey, light))
    parts.append('<circle cx="%d" cy="%d" r="5" fill="%s" stroke="%s" stroke-width="1"/>' % (lx, ly, light, INK))
    return _svg(w, h, "".join(parts))


# --------------------------------------------------------------- bedchamber
#
# The room a wizard, a lord or an innkeeper's best guest sleeps in: a bed
# with posts and curtains, a press for the clothes, a washstand with its
# basin and ewer, a dressing table and its stool, a cradle, a folding screen,
# a table by the bed and a prie-dieu to kneel at. Top-down, the wall along
# the top for anything that stands against one, at the same scale as the
# Bed, which a four-poster is meant to stand beside.

LINEN = "#f6efe0"
PORCELAIN = "#eef0ee"
PORCELAIN_BLUE = "#4a6a9e"


def _quilt(x, y, w, h, colour, step, rng):
    """A coverlet's quilting: diamonds stitched across it, on its colour."""
    out = ['<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="3" fill="%s" stroke="%s" stroke-width="1.1"/>'
           % (x, y, w, h, colour, INK)]
    cid = "q%d" % rng.randrange(100000)
    lines = []
    k = -h
    while k < w:
        lines.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f"/>' % (x + k, y, x + k + h, y + h))
        lines.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f"/>' % (x + k + h, y, x + k, y + h))
        k += step
    out.append('<clipPath id="%s"><rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="3"/></clipPath>'
               '<g clip-path="url(#%s)" stroke="%s" stroke-width="0.7" stroke-dasharray="1.6 1.4" opacity="0.5">%s</g>'
               % (cid, x, y, w, h, cid, FILL_LIGHT, "".join(lines)))
    return "".join(out)


def _drape(x, y, w, h, colour, folds):
    """A curtain gathered against a post: a tall rounded bundle with its folds
    as lines down it, lit on one side."""
    out = ['<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="%.1f" fill="%s" stroke="%s" stroke-width="1"/>'
           % (x, y, w, h, min(w, h) / 2.2, colour, INK)]
    for k in range(1, folds):
        if w < h:
            fx = x + w * k / folds
            out.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.7" opacity="0.5"/>'
                       % (fx, y + 2, fx, y + h - 2, INK))
        else:
            fy = y + h * k / folds
            out.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.7" opacity="0.5"/>'
                       % (x + 2, fy, x + w - 2, fy, INK))
    # The lit side: a third of the bundle, along its length.
    if w < h:
        out.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="%.1f" fill="#ffffff" opacity="0.18"/>'
                   % (x + 1, y + 2, w / 3, h - 4, w / 6))
    else:
        out.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="%.1f" fill="#ffffff" opacity="0.18"/>'
                   % (x + 2, y + 1, w - 4, h / 3, h / 6))
    return "".join(out)


def four_poster(rng):
    w, h = 118, 154
    body, light, dark = _wood(rng)
    hang = rng.choice(VELVET)
    cover = rng.choice(CLOTHS + VELVET)
    parts = ['<rect x="5" y="6" width="%d" height="%d" rx="3" fill="%s" opacity="0.25"/>' % (w - 4, h - 4, SHADOW)]
    # The frame and the headboard against the wall.
    parts.append('<rect x="4" y="4" width="%d" height="%d" rx="2" fill="%s" stroke="%s" stroke-width="1.4"/>' % (w - 8, h - 8, dark, INK))
    parts.append('<rect x="4" y="4" width="%d" height="12" fill="%s" stroke="%s" stroke-width="1.3"/>' % (w - 8, body, INK))
    parts.append('<line x1="8" y1="8" x2="%d" y2="8" stroke="%s" stroke-width="1" opacity="0.6"/>' % (w - 8, light))
    # The mattress, two pillows, the sheet turned back over the coverlet.
    parts.append('<rect x="10" y="18" width="%d" height="%d" rx="4" fill="%s" stroke="%s" stroke-width="1"/>' % (w - 20, h - 28, LINEN, INK))
    for px in (16, w / 2 + 2):
        parts.append('<rect x="%.1f" y="22" width="%.1f" height="20" rx="8" fill="#fbf6ea" stroke="%s" stroke-width="1"/>' % (px, w / 2 - 18, INK))
        parts.append('<path d="M%.1f,32 q%.1f,-3 %.1f,0" stroke="%s" stroke-width="0.7" opacity="0.4"/>' % (px + 6, (w / 2 - 30) / 2, w / 2 - 30, INK_SOFT))
    fold = rng.uniform(50, 60)
    parts.append(_quilt(9, fold, w - 18, h - fold - 9, cover, rng.choice((10, 12, 14)), rng))
    parts.append('<rect x="9" y="%.1f" width="%d" height="7" rx="2" fill="%s" stroke="%s" stroke-width="0.9"/>' % (fold - 6, w - 18, LINEN, INK))
    # Sometimes the coverlet thrown back at one corner, the sheet showing.
    if rng.random() < 0.45:
        cx = rng.choice((w - 30, 30))
        s = 1 if cx > w / 2 else -1
        parts.append('<path d="M%.1f,%.1f L%.1f,%.1f L%.1f,%.1f Z" fill="%s" stroke="%s" stroke-width="0.9"/>'
                     % (cx, fold + 1, cx + s * 21, fold + 1, cx + s * 21, fold + 26, LINEN, INK))
        parts.append('<path d="M%.1f,%.1f L%.1f,%.1f L%.1f,%.1f Z" fill="%s" stroke="%s" stroke-width="0.9"/>'
                     % (cx, fold + 1, cx + s * 21, fold + 26, cx + s * 4, fold + 22, cover, INK))
    # The tester's rails run post to post overhead; drawn thin so the bed
    # still reads under them.
    rail = '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" stroke="%s" stroke-width="0.8" opacity="0.85"/>'
    parts.append(rail % (8, 6, w - 16, 3.2, light, INK))
    parts.append(rail % (8, h - 10, w - 16, 3.2, light, INK))
    parts.append(rail % (6, 8, 3.2, h - 16, light, INK))
    parts.append(rail % (w - 9, 8, 3.2, h - 16, light, INK))
    # The curtains, gathered at the posts -- or drawn along one side.
    drawn = rng.random() < 0.35
    folds = rng.choice((3, 4))
    for (x, y) in ((2, 10), (w - 14, 10), (2, h - 44), (w - 14, h - 44)):
        parts.append(_drape(x, y, 12, 34, hang, folds))
    if drawn:
        side = rng.choice((0, 1))
        x = 2 if side == 0 else w - 13
        parts.append(_drape(x, 40, 11, h - 82, hang, folds + 4))
    # The four turned posts, standing above everything.
    for (x, y) in ((8, 8), (w - 8, 8), (8, h - 8), (w - 8, h - 8)):
        parts.append('<circle cx="%.1f" cy="%.1f" r="5.6" fill="%s" stroke="%s" stroke-width="1.2"/>' % (x, y, body, INK))
        parts.append('<circle cx="%.1f" cy="%.1f" r="2.4" fill="%s" stroke="%s" stroke-width="0.7"/>' % (x - 0.6, y - 0.6, light, INK_SOFT))
    return _svg(w, h, "".join(parts))


def clothes_press(rng):
    w, h = 96, 50
    body, light, dark = _wood(rng)
    parts = ['<rect x="4" y="5" width="%d" height="%d" rx="2" fill="%s" opacity="0.25"/>' % (w - 2, h - 4, SHADOW)]
    # The top, seen from above: a moulded cornice round a plain board.
    parts.append('<rect x="0" y="0" width="%d" height="%d" rx="2" fill="%s" stroke="%s" stroke-width="1.4"/>' % (w - 2, h - 10, dark, INK))
    parts.append('<rect x="4" y="3" width="%d" height="%d" rx="1" fill="%s" stroke="%s" stroke-width="0.9"/>' % (w - 10, h - 17, body, INK))
    parts.append(_boards(4, 3, w - 10, h - 17, 3, True, dark, 0.45))
    parts.append('<line x1="5" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="1.2" opacity="0.6"/>' % (h - 15, w - 7, h - 15, light))
    # The doors' front edge, and one standing open into the room, or both shut.
    open_ = rng.random() < 0.5
    if open_:
        # One door swung out into the room on its hinge at the outer corner,
        # the press's dark inside and the clothes hanging in it showing
        # where the door was.
        hinge = rng.choice((1, 0))
        x0 = w / 2 if hinge else 1
        parts.append('<rect x="%.1f" y="%d" width="%.1f" height="7" fill="#2b211b" stroke="%s" stroke-width="0.8"/>' % (x0, h - 12, w / 2 - 3, INK))
        for k in range(5):
            cx = x0 + 5 + k * (w / 2 - 12) / 4.0
            parts.append('<rect x="%.1f" y="%d" width="3" height="5" rx="1" fill="%s"/>' % (cx, h - 11, rng.choice([LINEN] + CLOTHS)))
        hx = w - 4 if hinge else 2
        s = -1 if hinge else 1
        ln = w / 2 - 4
        ang = math.radians(rng.uniform(48, 70))
        tx, ty = hx + s * ln * math.cos(ang), h - 6 + ln * math.sin(ang)
        parts.append('<line x1="%.1f" y1="%d" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="6" stroke-linecap="butt"/>' % (hx, h - 6, tx, ty, INK))
        parts.append('<line x1="%.1f" y1="%d" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="4" stroke-linecap="butt"/>' % (hx, h - 6, tx, ty, body))
        parts.append('<circle cx="%.1f" cy="%.1f" r="1.5" fill="%s" stroke="%s" stroke-width="0.5"/>'
                     % (hx + s * (ln - 4) * math.cos(ang), h - 6 + (ln - 4) * math.sin(ang), BRASS, INK))
    else:
        parts.append('<line x1="%.1f" y1="%d" x2="%.1f" y2="%d" stroke="%s" stroke-width="1"/>' % (w / 2 - 1, h - 10, w / 2 - 1, h - 7, INK))
        for x in (w / 2 - 5, w / 2 + 3):
            parts.append('<circle cx="%.1f" cy="%d" r="1.6" fill="%s" stroke="%s" stroke-width="0.6"/>' % (x, h - 8, BRASS, INK))
    # Something kept on top: a hat box, folded linen, or nothing.
    pick = rng.random()
    if pick < 0.4:
        cx = rng.uniform(22, w - 24)
        parts.append('<circle cx="%.1f" cy="18" r="11" fill="%s" stroke="%s" stroke-width="1"/>' % (cx, rng.choice(PAPER), INK))
        parts.append('<circle cx="%.1f" cy="18" r="8.4" stroke="%s" stroke-width="0.7" opacity="0.5"/>' % (cx, INK_SOFT))
        parts.append('<path d="M%.1f,7 L%.1f,29" stroke="%s" stroke-width="1.2" opacity="0.8"/>' % (cx, cx, rng.choice(CLOTHS)))
    elif pick < 0.75:
        x = rng.uniform(10, w - 46)
        for k in range(rng.randint(2, 3)):
            parts.append('<rect x="%.1f" y="%.1f" width="32" height="20" rx="2" fill="%s" stroke="%s" stroke-width="0.8"/>'
                         % (x + k * 1.2, 8 - k * 1.4, rng.choice([LINEN] + CLOTHS), INK))
    # An open door reaches into the room, and the stamp with it.
    return _svg(w, h + (int(w / 2) if open_ else 0), "".join(parts))


def washstand(rng):
    w, h = 76, 52
    body, light, dark = _wood(rng)
    parts = ['<rect x="4" y="5" width="%d" height="%d" rx="2" fill="%s" opacity="0.25"/>' % (w - 6, h - 8, SHADOW)]
    parts.append('<rect x="2" y="2" width="%d" height="%d" rx="2" fill="%s" stroke="%s" stroke-width="1.3"/>' % (w - 8, h - 12, body, INK))
    # The splashback against the wall, and a towel over the side rail.
    parts.append('<rect x="2" y="0" width="%d" height="6" fill="%s" stroke="%s" stroke-width="1.1"/>' % (w - 8, dark, INK))
    parts.append('<line x1="%d" y1="6" x2="%d" y2="%d" stroke="%s" stroke-width="2.2"/>' % (w - 4, w - 4, h - 12, dark))
    towel = rng.choice([LINEN, "#e9e2cf", "#d8e0e4"])
    parts.append('<rect x="%d" y="12" width="9" height="24" rx="2" fill="%s" stroke="%s" stroke-width="0.9"/>' % (w - 8, towel, INK))
    parts.append('<line x1="%d" y1="31" x2="%d" y2="31" stroke="%s" stroke-width="1.4" opacity="0.7"/>' % (w - 7, w, rng.choice(CLOTHS)))
    # The basin sunk in the top, water in it, a blue band round its rim.
    bx, by, r = 26, 23, 15
    parts.append('<circle cx="%d" cy="%d" r="%d" fill="%s" stroke="%s" stroke-width="1.2"/>' % (bx, by, r, PORCELAIN, INK))
    parts.append('<circle cx="%d" cy="%d" r="%.1f" stroke="%s" stroke-width="1.3"/>' % (bx, by, r - 2.4, PORCELAIN_BLUE))
    if rng.random() < 0.7:
        parts.append('<circle cx="%d" cy="%d" r="%.1f" fill="%s" opacity="0.6"/>' % (bx, by + 1, r - 5, WATER))
        parts.append('<path d="M%.1f,%.1f q3,-2 6,0" stroke="#ffffff" stroke-width="0.9" opacity="0.7"/>' % (bx - 5, by - 2))
    else:
        parts.append('<circle cx="%d" cy="%d" r="%.1f" fill="#dfe3e2"/>' % (bx, by + 1, r - 5))
    # The ewer beside it: a round body, the spout one way, the handle the other.
    ex, ey = 53, 21
    ang = rng.uniform(-40, 40)
    parts.append('<g transform="rotate(%.1f %d %d)">' % (ang, ex, ey))
    parts.append('<path d="M%d,%d q-6,-2 -10,0" stroke="%s" stroke-width="2.4"/>' % (ex - 7, ey, INK))
    parts.append('<path d="M%d,%d q-6,-2 -10,0" stroke="%s" stroke-width="1.2"/>' % (ex - 7, ey, PORCELAIN))
    parts.append('<path d="M%d,%d q6,-5 0,-10" transform="translate(7 5)" stroke="%s" stroke-width="1.6"/>' % (ex, ey, INK))
    parts.append('<circle cx="%d" cy="%d" r="8.5" fill="%s" stroke="%s" stroke-width="1.1"/>' % (ex, ey, PORCELAIN, INK))
    parts.append('<circle cx="%d" cy="%d" r="4.2" fill="%s" stroke="%s" stroke-width="0.8"/>' % (ex, ey, "#c9d1d2", INK_SOFT))
    parts.append('<circle cx="%d" cy="%d" r="6.6" stroke="%s" stroke-width="0.9" opacity="0.8"/>' % (ex, ey, PORCELAIN_BLUE))
    parts.append('</g>')
    # Soap on its dish.
    parts.append('<ellipse cx="50" cy="34" rx="5" ry="3" fill="%s" stroke="%s" stroke-width="0.7"/>' % (PORCELAIN, INK))
    parts.append('<ellipse cx="50" cy="34" rx="2.8" ry="1.7" fill="%s"/>' % rng.choice(["#e8dcb0", "#d9c7e0", "#dfe8c4"]))
    return _svg(w, h - 8, "".join(parts))


def dressing_table(rng):
    w, h = 104, 78
    body, light, dark = _wood(rng)
    parts = ['<rect x="4" y="5" width="%d" height="38" rx="2" fill="%s" opacity="0.25"/>' % (w - 6, SHADOW)]
    parts.append('<rect x="2" y="2" width="%d" height="38" rx="3" fill="%s" stroke="%s" stroke-width="1.3"/>' % (w - 8, body, INK))
    parts.append('<line x1="5" y1="37" x2="%d" y2="37" stroke="%s" stroke-width="1.1" opacity="0.6"/>' % (w - 9, light))
    # The looking glass on its swing stand against the wall, tilted a little.
    mx = w / 2 - 2
    parts.append('<rect x="%.1f" y="2" width="4" height="10" fill="%s" stroke="%s" stroke-width="0.8"/>' % (mx - 20, dark, INK))
    parts.append('<rect x="%.1f" y="2" width="4" height="10" fill="%s" stroke="%s" stroke-width="0.8"/>' % (mx + 16, dark, INK))
    parts.append('<ellipse cx="%.1f" cy="8" rx="17" ry="5.5" fill="%s" stroke="%s" stroke-width="1.2"/>' % (mx, GILT if rng.random() < 0.5 else dark, INK))
    parts.append('<ellipse cx="%.1f" cy="8" rx="14" ry="3.6" fill="%s"/>' % (mx, GLASS))
    parts.append('<path d="M%.1f,7 l8,-1.6" stroke="%s" stroke-width="1" opacity="0.9"/>' % (mx - 8, GLASS_LIGHT))
    # Pots and bottles, a comb, a brush; a candle at one end.
    for k in range(rng.randint(2, 4)):
        x = rng.uniform(12, 30) if k % 2 == 0 else rng.uniform(w - 32, w - 16)
        y = rng.uniform(18, 30)
        r = rng.uniform(2.4, 4.2)
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.8"/>'
                     % (x, y, r, rng.choice([PORCELAIN, GLASS, "#b6d0c0", "#d9b6c4", CLAY_LIGHT]), INK))
        parts.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#ffffff" opacity="0.6"/>' % (x - r * 0.35, y - r * 0.35, r * 0.3))
    bx = rng.uniform(40, 56)
    parts.append('<g transform="rotate(%.1f %.1f 26)">' % (rng.uniform(-25, 25), bx))
    parts.append('<rect x="%.1f" y="23" width="16" height="7" rx="3.5" fill="%s" stroke="%s" stroke-width="0.8"/>' % (bx, dark, INK))
    parts.append('<rect x="%.1f" y="24" width="7" height="5" rx="2" fill="%s"/>' % (bx + 1, "#e7dcc4"))
    parts.append('<line x1="%.1f" y1="26.5" x2="%.1f" y2="26.5" stroke="%s" stroke-width="2"/>' % (bx + 16, bx + 26, dark))
    parts.append('</g>')
    cx = rng.uniform(62, 70)
    parts.append('<rect x="%.1f" y="29" width="12" height="4" fill="%s" stroke="%s" stroke-width="0.6"/>' % (cx, "#e6dcc8", INK))
    parts.append(''.join('<line x1="%.1f" y1="33" x2="%.1f" y2="35" stroke="%s" stroke-width="0.6"/>' % (cx + 1 + i * 1.4, cx + 1 + i * 1.4, INK_SOFT)
                         for i in range(8)))
    if rng.random() < 0.6:
        parts.append(_candle(w - 14, 12, 3.0, rng.random() < 0.6))
    # The stool tucked in front, a round cushion on it.
    sx = w / 2 - 2 + rng.uniform(-10, 10)
    cushion = rng.choice(VELVET)
    parts.append('<circle cx="%.1f" cy="%d" r="15" fill="%s" opacity="0.25"/>' % (sx + 2, h - 14, SHADOW))
    parts.append('<circle cx="%.1f" cy="%d" r="14" fill="%s" stroke="%s" stroke-width="1.2"/>' % (sx, h - 16, body, INK))
    parts.append('<circle cx="%.1f" cy="%d" r="11" fill="%s" stroke="%s" stroke-width="1"/>' % (sx, h - 16, cushion, INK))
    parts.append('<circle cx="%.1f" cy="%d" r="1.4" fill="%s"/>' % (sx, h - 16, GILT))
    for a in range(0, 360, 45):
        rad = math.radians(a)
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="0.6" opacity="0.45"/>'
                     % (sx + 2 * math.cos(rad), h - 16 + 2 * math.sin(rad), sx + 10 * math.cos(rad), h - 16 + 10 * math.sin(rad), INK))
    return _svg(w, h, "".join(parts))


def cradle(rng):
    w, h = 86, 50
    body, light, dark = _wood(rng)
    parts = ['<rect x="12" y="6" width="%d" height="%d" rx="6" fill="%s" opacity="0.25"/>' % (w - 20, h - 8, SHADOW)]
    # The rockers run across under each end and show beyond the sides.
    for x in (16, w - 18):
        parts.append('<path d="M%d,1 Q%d,%d %d,%d" stroke="%s" stroke-width="4.2"/>' % (x - 2, x + 3, h / 2, x - 2, h - 1, dark))
        parts.append('<path d="M%d,1 Q%d,%d %d,%d" stroke="%s" stroke-width="1" opacity="0.7"/>' % (x - 2, x + 3, h / 2, x - 2, h - 1, INK))
    # The box, the bedding in it, a little pillow at the head.
    parts.append('<rect x="8" y="5" width="%d" height="%d" rx="6" fill="%s" stroke="%s" stroke-width="1.4"/>' % (w - 16, h - 10, body, INK))
    parts.append('<rect x="13" y="10" width="%d" height="%d" rx="4" fill="%s" stroke="%s" stroke-width="0.9"/>' % (w - 26, h - 20, LINEN, INK))
    parts.append('<rect x="16" y="14" width="16" height="%d" rx="5" fill="#fbf6ea" stroke="%s" stroke-width="0.8"/>' % (h - 28, INK))
    blanket = rng.choice(CLOTHS + ["#c9b48c", "#b9c8d8"])
    bx = rng.uniform(34, 40)
    parts.append(_quilt(bx, 11, w - 13 - bx, h - 22, blanket, 7, rng))
    # Sometimes a hood over the head end, which hides the pillow beneath it.
    if rng.random() < 0.55:
        parts.append('<path d="M8,9 Q8,5 13,5 L30,5 Q36,%.1f 30,%d L13,%d Q8,%d 8,%d Z" fill="%s" stroke="%s" stroke-width="1.2"/>'
                     % (h / 2, h - 5, h - 5, h - 5, h - 9, dark, INK))
        for k in range(1, 4):
            parts.append('<path d="M%d,6 Q%d,%.1f %d,%d" stroke="%s" stroke-width="0.7" opacity="0.6"/>'
                         % (12 + k * 4, 18 + k * 4, h / 2, 12 + k * 4, h - 6, light))
    # A rag doll or a rattle left in it, now and then.
    if rng.random() < 0.4:
        dx, dy = rng.uniform(46, w - 26), rng.uniform(16, h - 18)
        parts.append('<circle cx="%.1f" cy="%.1f" r="3" fill="%s" stroke="%s" stroke-width="0.6"/>' % (dx, dy, "#e8cfae", INK))
        parts.append('<rect x="%.1f" y="%.1f" width="6" height="8" rx="2" fill="%s" stroke="%s" stroke-width="0.6"/>' % (dx - 3, dy + 2.4, rng.choice(CLOTHS), INK))
    return _svg(w, h, "".join(parts))


def folding_screen(rng):
    n = rng.choice((3, 4))
    pw = 30
    ang = math.radians(rng.uniform(24, 34))
    w = int(n * pw * math.cos(ang) + 16)
    h = int(pw * math.sin(ang) + 30)
    body, light, dark = _wood(rng)
    cloth = rng.choice(VELVET + CLOTHS + ["#d8c79c"])
    parts = []
    pts = []
    x, y = 6.0, 8.0
    pts.append((x, y))
    for k in range(n):
        x += pw * math.cos(ang)
        y += pw * math.sin(ang) * (1 if k % 2 == 0 else -1)
        pts.append((x, y))
    shadow = ' '.join('%.1f,%.1f' % (px + 3, py + 4) for px, py in pts)
    parts.append('<polyline points="%s" stroke="%s" stroke-width="9" opacity="0.25"/>' % (shadow, SHADOW))
    # Each leaf is a frame with the painted or hung cloth between its rails,
    # seen edge-on from above as a thick line; the hinges where they meet.
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="8" stroke-linecap="butt"/>' % (ax, ay, bx, by, INK))
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="6" stroke-linecap="butt"/>' % (ax, ay, bx, by, body))
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="3.4" stroke-linecap="butt"/>'
                     % (ax + (bx - ax) * 0.1, ay + (by - ay) * 0.1, ax + (bx - ax) * 0.9, ay + (by - ay) * 0.9, cloth))
    for px, py in pts:
        parts.append('<circle cx="%.1f" cy="%.1f" r="2.8" fill="%s" stroke="%s" stroke-width="0.8"/>' % (px, py, dark, INK))
    # A gown or a shift thrown over the top of one leaf.
    if rng.random() < 0.6:
        k = rng.randrange(n)
        (ax, ay), (bx, by) = pts[k], pts[k + 1]
        mx, my = (ax + bx) / 2, (ay + by) / 2
        g = rng.choice([LINEN] + CLOTHS)
        # Hung over the top rail, so it falls either side of the leaf: one
        # long piece across it, wider than the leaf is thick, and a sleeve.
        rot = math.degrees(math.atan2(by - ay, bx - ax))
        parts.append('<rect x="%.1f" y="%.1f" width="16" height="15" rx="3" fill="%s" stroke="%s" stroke-width="0.9" transform="rotate(%.1f %.1f %.1f)"/>'
                     % (mx - 8, my - 7.5, g, INK, rot, mx, my))
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1" opacity="0.5" transform="rotate(%.1f %.1f %.1f)"/>'
                     % (mx - 8, my, mx + 8, my, INK, rot, mx, my))
        parts.append('<path d="M%.1f,%.1f q5,3 4,10" stroke="%s" stroke-width="4"/>' % (mx + 6, my + 4, INK))
        parts.append('<path d="M%.1f,%.1f q5,3 4,10" stroke="%s" stroke-width="2.6"/>' % (mx + 6, my + 4, g))
    return _svg(w, h, "".join(parts))


def night_table(rng):
    w, h = 44, 44
    body, light, dark = _wood(rng)
    parts = ['<rect x="4" y="5" width="38" height="38" rx="3" fill="%s" opacity="0.25"/>' % SHADOW]
    if rng.random() < 0.5:
        parts.append('<circle cx="21" cy="21" r="19" fill="%s" stroke="%s" stroke-width="1.3"/>' % (body, INK))
        parts.append('<circle cx="21" cy="21" r="16" stroke="%s" stroke-width="0.8" opacity="0.5"/>' % light)
    else:
        parts.append('<rect x="2" y="2" width="38" height="38" rx="2" fill="%s" stroke="%s" stroke-width="1.3"/>' % (body, INK))
        parts.append(_boards(2, 2, 38, 38, 2, True, dark, 0.4))
    # A candle in its chamberstick, its ring handle out to one side.
    parts.append('<circle cx="14" cy="14" r="7" fill="%s" stroke="%s" stroke-width="0.9"/>' % (BRASS, INK))
    parts.append('<circle cx="7" cy="18" r="2.2" stroke="%s" stroke-width="1"/>' % INK)
    parts.append(_candle(14, 14, 2.6, rng.random() < 0.65))
    # A book, shut or face down open; a cup or a glass.
    if rng.random() < 0.6:
        parts.append('<rect x="20" y="20" width="15" height="11" rx="1" fill="%s" stroke="%s" stroke-width="0.8" transform="rotate(%.1f 27 25)"/>'
                     % (rng.choice(VELVET + [WOOD_DARK]), INK, rng.uniform(-30, 30)))
    else:
        parts.append('<path d="M18,22 L27,20 L36,22 L36,32 L27,30 L18,32 Z" fill="%s" stroke="%s" stroke-width="0.8"/>' % (rng.choice(VELVET), INK))
        parts.append('<line x1="27" y1="20" x2="27" y2="30" stroke="%s" stroke-width="0.8"/>' % INK)
    cx, cy = rng.choice(((30, 10), (12, 31)))
    parts.append('<circle cx="%d" cy="%d" r="3.6" fill="%s" stroke="%s" stroke-width="0.8"/>' % (cx, cy, rng.choice([PORCELAIN, CLAY, GLASS]), INK))
    parts.append('<circle cx="%d" cy="%d" r="2.2" fill="%s" opacity="0.8"/>' % (cx, cy, rng.choice(["#7a3a2c", "#cfd9d8", "#8b6a3a"])))
    return _svg(w, h, "".join(parts))


def prie_dieu(rng):
    w, h = 54, 62
    body, light, dark = _wood(rng)
    parts = ['<rect x="5" y="6" width="%d" height="%d" rx="2" fill="%s" opacity="0.25"/>' % (w - 6, h - 6, SHADOW)]
    # The desk at the top, its sloped board for the book, against the wall.
    parts.append('<rect x="3" y="2" width="%d" height="24" rx="2" fill="%s" stroke="%s" stroke-width="1.3"/>' % (w - 8, body, INK))
    parts.append('<rect x="3" y="2" width="%d" height="5" fill="%s" stroke="%s" stroke-width="1"/>' % (w - 8, dark, INK))
    parts.append('<line x1="5" y1="24" x2="%d" y2="24" stroke="%s" stroke-width="1.2" opacity="0.6"/>' % (w - 7, light))
    # The book open on it, a ribbon hanging from it.
    page = rng.choice(PAPER)
    parts.append('<path d="M10,9 L%.1f,11 L%.1f,22 L10,20 Z" fill="%s" stroke="%s" stroke-width="0.8"/>' % (w / 2 - 2, w / 2 - 2, page, INK))
    parts.append('<path d="M%.1f,9 L%.1f,11 L%.1f,22 L%.1f,20 Z" fill="%s" stroke="%s" stroke-width="0.8"/>' % (w - 14, w / 2 - 2, w / 2 - 2, w - 14, page, INK))
    rows = "".join('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f"/>' % (12, y, w / 2 - 5, y + 0.4) for y in (13, 15.5, 18))
    rows += "".join('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f"/>' % (w / 2 + 1, y + 0.4, w - 16, y) for y in (13, 15.5, 18))
    parts.append('<g stroke="%s" stroke-width="0.6" opacity="0.6">%s</g>' % (INK_SOFT, rows))
    if rng.random() < 0.5:
        parts.append('<path d="M%.1f,21 l1,10" stroke="%s" stroke-width="1.4"/>' % (w / 2 - 2, rng.choice(VELVET)))
    # The kneeler below it, a cushion on the step.
    parts.append('<rect x="6" y="%d" width="%d" height="22" rx="2" fill="%s" stroke="%s" stroke-width="1.2"/>' % (h - 26, w - 14, dark, INK))
    cushion = rng.choice(VELVET)
    parts.append('<rect x="9" y="%d" width="%d" height="16" rx="6" fill="%s" stroke="%s" stroke-width="1"/>' % (h - 23, w - 20, cushion, INK))
    parts.append('<path d="M13,%d q%.1f,-3 %d,0" stroke="#ffffff" stroke-width="0.9" opacity="0.35"/>' % (h - 18, (w - 28) / 2, w - 28))
    for x in (11, w - 13):
        parts.append('<circle cx="%d" cy="%d" r="1.6" fill="%s"/>' % (x, h - 21, GILT))
        parts.append('<circle cx="%d" cy="%d" r="1.6" fill="%s"/>' % (x, h - 9, GILT))
    # A rosary or a candle on the ledge, sometimes.
    if rng.random() < 0.5:
        beads = "".join('<circle cx="%.1f" cy="%.1f" r="0.9"/>' % (w - 12 + 4 * math.cos(a / 3.0), 15 + 5 * math.sin(a / 3.0)) for a in range(0, 18))
        parts.append('<g fill="%s">%s</g>' % (rng.choice([WOOD_DARK, "#e8e2d4", "#7a2a2a"]), beads))
    return _svg(w, h, "".join(parts))



# ------------------------------------------------------------------ library
#
# The room the bookshelves and the lectern were waiting for: a ladder to the
# top shelves, a globe, books in piles on the floor, a wing chair to read in,
# a desk the books are chained to, a plan chest for the maps, a binder's
# press and a long table to work at. Top-down, the wall along the top, at the
# Bookshelf's scale, which most of them are meant to stand beside.

GLOBE_SEA = "#7fa6a8"
GLOBE_LAND = "#d8c38e"


def _closed_book(cx, cy, w, h, cover, ang, rng):
    """A closed book lying flat, seen from above: its board, the page edges
    showing pale along three sides, and the spine darker along the fourth."""
    spine = rng.choice((0, 1))
    return ('<g transform="translate(%.1f,%.1f) rotate(%.1f)">'
            '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="1.2" fill="%s" stroke="%s" stroke-width="0.9"/>'
            '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" opacity="0.9"/>'
            '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="#000000" opacity="0.22"/>'
            '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="0.8" stroke="%s" stroke-width="0.5" opacity="0.5"/>'
            '</g>') % (cx, cy, ang, -w / 2, -h / 2, w, h, cover, INK,
                       (w / 2 - 2.2) if spine == 0 else (-w / 2 + 0.6), -h / 2 + 1.2, 1.6, h - 2.4, PAGE,
                       (-w / 2) if spine == 0 else (w / 2 - 3), -h / 2, 3, h,
                       -w / 2 + 4, -h / 2 + 3, w - 8, h - 6, GILT_LIGHT)


def library_ladder(rng):
    body, light, dark = _wood(rng)
    if rng.random() < 0.4:
        # Library steps: a short stair on castors, three treads and a rail.
        w, h = 46, 56
        parts = ['<rect x="4" y="6" width="%d" height="%d" rx="2" fill="%s" opacity="0.25"/>' % (w - 4, h - 6, SHADOW)]
        parts.append('<rect x="3" y="3" width="%d" height="%d" rx="2" fill="%s" stroke="%s" stroke-width="1.3"/>' % (w - 8, h - 8, dark, INK))
        for k in range(3):
            y = 4 + k * (h - 10) / 3.0
            parts.append('<rect x="4" y="%.1f" width="%d" height="%.1f" fill="%s" stroke="%s" stroke-width="0.9"/>'
                         % (y, w - 10, (h - 10) / 3.0 - 1, body if k % 2 == 0 else light, INK))
            parts.append('<line x1="6" y1="%.1f" x2="%d" y2="%.1f" stroke="%s" stroke-width="0.8" opacity="0.6"/>' % (y + 2, w - 8, y + 2, light))
        rail = rng.choice((3, w - 7))
        parts.append('<rect x="%d" y="2" width="4" height="%d" rx="2" fill="%s" stroke="%s" stroke-width="0.9"/>' % (rail, h - 20, light, INK))
        for x, y in ((6, h - 5), (w - 9, h - 5)):
            parts.append('<circle cx="%d" cy="%d" r="2.4" fill="%s" stroke="%s" stroke-width="0.7"/>' % (x, y, BRASS, INK))
        return _svg(w, h, "".join(parts))
    # A ladder hooked to the brass rail along the shelves, its foot out in the
    # room on two wheels: seen from above it is foreshortened, its rungs
    # closer together towards the top.
    w, h = 40, 78
    parts = ['<path d="M8,%d L32,%d L36,8 L4,8 Z" fill="%s" opacity="0.22"/>' % (h - 2, h - 2, SHADOW)]
    parts.append('<rect x="0" y="0" width="%d" height="5" rx="2" fill="%s" stroke="%s" stroke-width="1"/>' % (w, BRASS, INK))
    for x0, x1 in ((7, 4), (w - 7, w - 4)):
        parts.append('<path d="M%d,%d L%d,6" stroke="%s" stroke-width="5"/>' % (x0, h - 6, x1, INK))
        parts.append('<path d="M%d,%d L%d,6" stroke="%s" stroke-width="3.4"/>' % (x0, h - 6, x1, body))
    y, gap = h - 12, 11.0
    while y > 8:
        f = (y - 6) / (h - 12.0)
        xa, xb = 4 + 3 * f, w - 4 - 3 * f
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="3"/>' % (xa, y, xb, y, INK))
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.8"/>' % (xa, y, xb, y, light))
        y -= gap
        gap *= 0.86
    for x in (4, w - 4):
        parts.append('<path d="M%d,6 q0,-5 %d,-5" stroke="%s" stroke-width="1.6"/>' % (x, 3 if x < w / 2 else -3, BRASS))
    for x in (7, w - 7):
        parts.append('<circle cx="%d" cy="%d" r="3.4" fill="%s" stroke="%s" stroke-width="0.9"/>' % (x, h - 4, IRON, INK))
    if rng.random() < 0.35:
        parts.append(_closed_book(w / 2, h - 20, 15, 11, rng.choice(CLOTHS), rng.uniform(-14, 14), rng))
    return _svg(w, h, "".join(parts))


def globe(rng):
    w = h = 70
    body, light, dark = _wood(rng)
    cx = cy = 35
    parts = ['<circle cx="38" cy="38" r="31" fill="%s" opacity="0.25"/>' % SHADOW]
    # The stand: three legs splayed out from under the horizon ring.
    for k in range(3):
        a = math.radians(90 + k * 120 + rng.uniform(-8, 8))
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="4.4"/>'
                     % (cx, cy, cx + 33 * math.cos(a), cy + 33 * math.sin(a), INK))
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.8"/>'
                     % (cx, cy, cx + 32 * math.cos(a), cy + 32 * math.sin(a), body))
    # The horizon ring, wooden and wide, with its degrees marked.
    parts.append('<circle cx="%d" cy="%d" r="28" fill="%s" stroke="%s" stroke-width="1.3"/>' % (cx, cy, light, INK))
    ticks = "".join('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f"/>'
                    % (cx + 25 * math.cos(math.radians(a)), cy + 25 * math.sin(math.radians(a)),
                       cx + 28 * math.cos(math.radians(a)), cy + 28 * math.sin(math.radians(a))) for a in range(0, 360, 15))
    parts.append('<g stroke="%s" stroke-width="0.6" opacity="0.6">%s</g>' % (INK_SOFT, ticks))
    # The globe itself: sea, and a few made-up lands clipped to it.
    sea = rng.choice((GLOBE_SEA, "#e6d8b4", "#8fa3b8"))
    land = GLOBE_LAND if sea != "#e6d8b4" else "#b88a5a"
    cid = "g%d" % rng.randrange(100000)
    parts.append('<clipPath id="%s"><circle cx="%d" cy="%d" r="22"/></clipPath>' % (cid, cx, cy))
    parts.append('<circle cx="%d" cy="%d" r="22" fill="%s" stroke="%s" stroke-width="1.1"/>' % (cx, cy, sea, INK))
    blobs = []
    for _ in range(rng.randint(3, 5)):
        bx, by, br = rng.uniform(15, 55), rng.uniform(15, 55), rng.uniform(5, 11)
        pts = [(bx + br * rng.uniform(0.6, 1.3) * math.cos(t * math.pi / 4), by + br * rng.uniform(0.6, 1.3) * math.sin(t * math.pi / 4)) for t in range(8)]
        blobs.append('<polygon points="%s"/>' % _pts(pts))
    parts.append('<g clip-path="url(#%s)" fill="%s" stroke="%s" stroke-width="0.7">%s</g>' % (cid, land, INK_SOFT, "".join(blobs)))
    # Lines of latitude and the brass meridian over the pole.
    parts.append('<g clip-path="url(#%s)" stroke="%s" stroke-width="0.5" opacity="0.45">'
                 '<ellipse cx="%d" cy="%d" rx="22" ry="8"/><ellipse cx="%d" cy="%d" rx="8" ry="22"/><ellipse cx="%d" cy="%d" rx="16" ry="22"/></g>'
                 % (cid, INK, cx, cy, cx, cy, cx, cy))
    tilt = rng.uniform(-30, 30)
    parts.append('<ellipse cx="%d" cy="%d" rx="24" ry="5" transform="rotate(%.1f %d %d)" stroke="%s" stroke-width="2.4"/>' % (cx, cy, tilt + 90, cx, cy, INK))
    parts.append('<ellipse cx="%d" cy="%d" rx="24" ry="5" transform="rotate(%.1f %d %d)" stroke="%s" stroke-width="1.4"/>' % (cx, cy, tilt + 90, cx, cy, BRASS))
    parts.append('<circle cx="29" cy="28" r="9" fill="#ffffff" opacity="0.16"/>')
    return _svg(w, h, "".join(parts))


def book_stack(rng):
    w, h = 74, 58
    parts = []
    piles = rng.randint(2, 4)
    spots = [(rng.uniform(16, w - 16), rng.uniform(14, h - 14)) for _ in range(piles)]
    for x, y in spots:
        parts.append('<rect x="%.1f" y="%.1f" width="26" height="22" rx="3" fill="%s" opacity="0.22"/>' % (x - 10, y - 8, SHADOW))
    for x, y in spots:
        n = rng.randint(2, 5)
        bw, bh = rng.uniform(20, 26), rng.uniform(15, 19)
        ang = rng.uniform(-30, 30)
        for k in range(n):
            # Each book on the pile a little smaller and turned a little,
            # the way a pile is never squared up.
            parts.append(_closed_book(x + rng.uniform(-1.5, 1.5), y - k * 1.2 + rng.uniform(-1.5, 1.5),
                                      bw - k * 1.4, bh - k * 1.0, rng.choice(CLOTHS + [LEATHER, "#5a3a26"]),
                                      ang + rng.uniform(-12, 12), rng))
    if rng.random() < 0.4:
        # One left open on the floor, face down or face up.
        parts.append(_book(rng.uniform(6, w - 34), rng.uniform(4, h - 22), 28, 17, rng.choice(VELVET)))
    return _svg(w, h, "".join(parts))


def reading_chair(rng):
    w, h = 62, 84
    cloth = rng.choice(VELVET + [LEATHER])
    body, light, dark = _wood(rng)
    parts = ['<rect x="5" y="6" width="%d" height="56" rx="10" fill="%s" opacity="0.25"/>' % (w - 6, SHADOW)]
    # A wing chair: the high back against the wall, its wings coming
    # forward either side, the arms rolled, a deep cushion.
    parts.append('<path d="M4,16 Q4,2 18,2 L44,2 Q58,2 58,16 L58,52 Q58,58 52,58 L10,58 Q4,58 4,52 Z" fill="%s" stroke="%s" stroke-width="1.4"/>' % (cloth, INK))
    parts.append('<path d="M8,8 L8,30 M54,8 L54,30" stroke="#000000" stroke-width="5" opacity="0.18"/>')
    parts.append('<rect x="14" y="14" width="34" height="38" rx="7" fill="%s" stroke="%s" stroke-width="1.1"/>' % (cloth, INK))
    parts.append('<rect x="16" y="16" width="30" height="13" rx="5" fill="#ffffff" opacity="0.12"/>')
    for x in (5, 45):
        parts.append('<rect x="%d" y="26" width="12" height="32" rx="6" fill="%s" stroke="%s" stroke-width="1.1"/>' % (x, cloth, INK))
        parts.append('<circle cx="%d" cy="54" r="4.5" fill="%s" stroke="%s" stroke-width="0.8"/>' % (x + 6, cloth, INK_SOFT))
    # Buttoning on the back.
    for x in (20, 31, 42):
        parts.append('<circle cx="%d" cy="8" r="1" fill="%s"/>' % (x, INK))
    # A footstool in front, and sometimes a book left on an arm or the seat.
    parts.append('<rect x="17" y="64" width="28" height="18" rx="5" fill="%s" stroke="%s" stroke-width="1.1"/>' % (cloth, INK))
    for x, y in ((19, 66), (43, 66), (19, 80), (43, 80)):
        parts.append('<circle cx="%d" cy="%d" r="1.6" fill="%s"/>' % (x, y, dark))
    pick = rng.random()
    if pick < 0.4:
        parts.append(_closed_book(rng.choice((11, 51)), 40, 12, 16, rng.choice(CLOTHS), rng.uniform(-10, 10), rng))
    elif pick < 0.7:
        parts.append(_book(20, 30, 22, 14, rng.choice(CLOTHS)))
    return _svg(w, h, "".join(parts))


def chained_desk(rng):
    w, h = 132, 64
    body, light, dark = _wood(rng)
    parts = ['<rect x="4" y="6" width="%d" height="%d" rx="2" fill="%s" opacity="0.25"/>' % (w - 4, h - 6, SHADOW)]
    # A long desk sloping both ways from a ridge down its middle, where the
    # iron rod runs that every book is chained to. Free-standing, so read
    # from both sides, with a bench along each.
    parts.append('<rect x="2" y="2" width="%d" height="%d" rx="2" fill="%s" stroke="%s" stroke-width="1.3"/>' % (w - 6, h - 6, body, INK))
    parts.append('<rect x="2" y="2" width="%d" height="%d" fill="%s" opacity="0.35"/>' % (w - 6, (h - 6) / 2, light))
    mid = (h - 4) / 2.0
    parts.append('<rect x="2" y="%.1f" width="%d" height="5" fill="%s" stroke="%s" stroke-width="1"/>' % (mid - 2.5, w - 6, dark, INK))
    parts.append('<line x1="4" y1="%.1f" x2="%d" y2="%.1f" stroke="%s" stroke-width="1.6"/>' % (mid, w - 6, mid, IRON))
    # Five places a side at most, so two books left open never overlap.
    slots = rng.randint(4, 5)
    for side in (0, 1):
        for k in range(slots):
            if rng.random() < 0.25:
                continue
            bx = 10 + (w - 26) * (k + 0.5) / slots + rng.uniform(-3, 3)
            by = mid - 15 if side == 0 else mid + 15
            open_ = rng.random() < 0.3
            if open_:
                parts.append(_book(bx - 10, by - 7, 20, 14, rng.choice(VELVET + [LEATHER])))
                ey = by - 7 if side == 1 else by + 7
            else:
                parts.append(_closed_book(bx, by, 16, 20, rng.choice(CLOTHS + [LEATHER]), rng.uniform(-6, 6), rng))
                ey = by - 10 if side == 1 else by + 10
            # The chain, link by link, from the book's board to the rod.
            y0, y1 = (ey, mid) if side == 0 else (mid, ey)
            links = "".join('<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="1.7"/>' % (bx, y0 + j * 2.6, 1.3 if j % 2 else 0.5)
                            for j in range(int(abs(y1 - y0) / 2.6) + 1))
            parts.append('<g stroke="%s" stroke-width="0.9">%s</g>' % (INK, links))
    return _svg(w, h, "".join(parts))


def plan_chest(rng):
    w, h = 116, 54
    body, light, dark = _wood(rng)
    parts = ['<rect x="4" y="5" width="%d" height="%d" rx="2" fill="%s" opacity="0.25"/>' % (w - 2, h - 4, SHADOW)]
    parts.append('<rect x="0" y="0" width="%d" height="%d" rx="2" fill="%s" stroke="%s" stroke-width="1.4"/>' % (w - 2, h - 8, dark, INK))
    parts.append('<rect x="3" y="3" width="%d" height="%d" rx="1" fill="%s" stroke="%s" stroke-width="0.9"/>' % (w - 8, h - 15, body, INK))
    parts.append(_boards(3, 3, w - 8, h - 15, 3, True, dark, 0.35))
    # The front: wide shallow drawers seen only as their front edge.
    parts.append('<rect x="0" y="%d" width="%d" height="8" fill="%s" stroke="%s" stroke-width="1"/>' % (h - 8, w - 2, light, INK))
    for x in (w / 4.0, w * 3 / 4.0):
        parts.append('<rect x="%.1f" y="%d" width="10" height="2.4" rx="1" fill="%s" stroke="%s" stroke-width="0.5"/>' % (x - 5, h - 5, BRASS, INK))
    extra = 0
    if rng.random() < 0.55:
        # One drawer pulled out into the room, maps lying flat in it.
        extra = 30
        parts.append('<rect x="4" y="%d" width="%d" height="30" fill="%s" stroke="%s" stroke-width="1.1"/>' % (h - 2, w - 10, body, INK))
        parts.append('<rect x="7" y="%d" width="%d" height="24" fill="%s" stroke="%s" stroke-width="0.8"/>' % (h + 1, w - 16, rng.choice(PAPER), INK))
        for k in range(rng.randint(2, 4)):
            x, y = rng.uniform(12, w - 40), rng.uniform(h + 4, h + 16)
            pts = [(x + rng.uniform(0, 26), y + rng.uniform(0, 8)) for _ in range(5)]
            parts.append('<polyline points="%s" stroke="%s" stroke-width="0.8" opacity="0.6"/>' % (_pts(sorted(pts)), INK_SOFT))
        parts.append('<circle cx="%.1f" cy="%d" r="3" stroke="%s" stroke-width="0.6" opacity="0.6"/>' % (w - 24, h + 12, ROOF))
        parts.append('<rect x="4" y="%d" width="%d" height="4" fill="%s" stroke="%s" stroke-width="0.9"/>' % (h + 26, w - 10, light, INK))
    # On top: a map rolled up, a map spread with weights on it, or nothing.
    pick = rng.random()
    if pick < 0.4:
        x = rng.uniform(10, w - 60)
        parts.append('<rect x="%.1f" y="12" width="48" height="10" rx="5" fill="%s" stroke="%s" stroke-width="0.9"/>' % (x, rng.choice(PAPER), INK))
        parts.append('<ellipse cx="%.1f" cy="17" rx="2.5" ry="5" fill="%s" stroke="%s" stroke-width="0.7"/>' % (x + 46, PAGE, INK))
        parts.append('<path d="M%.1f,12 v10" stroke="%s" stroke-width="1.2"/>' % (x + 22, rng.choice(CLOTHS)))
    elif pick < 0.75:
        x = rng.uniform(8, w - 58)
        parts.append('<rect x="%.1f" y="7" width="50" height="30" fill="%s" stroke="%s" stroke-width="0.9"/>' % (x, rng.choice(PAPER), INK))
        parts.append('<path d="M%.1f,26 q8,-10 18,-4 t18,-6" stroke="%s" stroke-width="0.8" opacity="0.6"/>' % (x + 6, INK_SOFT))
        for cx, cy in ((x + 3, 10), (x + 47, 34)):
            parts.append('<circle cx="%.1f" cy="%d" r="3" fill="%s" stroke="%s" stroke-width="0.7"/>' % (cx, cy, IRON, INK))
    return _svg(w, h + extra, "".join(parts))


def book_press(rng):
    w, h = 72, 60
    body, light, dark = _wood(rng)
    parts = ['<rect x="4" y="6" width="%d" height="%d" rx="2" fill="%s" opacity="0.25"/>' % (w - 4, h - 6, SHADOW)]
    # A binder's standing press: a heavy bed, two cheeks, the books squeezed
    # between boards in the middle, and the great screw over them turned by
    # an iron bar through its head.
    parts.append('<rect x="2" y="2" width="%d" height="%d" rx="2" fill="%s" stroke="%s" stroke-width="1.4"/>' % (w - 6, h - 6, dark, INK))
    for x in (4, w - 18):
        parts.append('<rect x="%d" y="4" width="12" height="%d" fill="%s" stroke="%s" stroke-width="1"/>' % (x, h - 10, body, INK))
        parts.append('<line x1="%d" y1="6" x2="%d" y2="%d" stroke="%s" stroke-width="1" opacity="0.6"/>' % (x + 2, x + 2, h - 8, light))
    parts.append('<rect x="17" y="10" width="%d" height="%d" fill="%s" stroke="%s" stroke-width="1"/>' % (w - 38, h - 22, light, INK))
    # The books in the press, their spines out to one side.
    y = 13.0
    while y < h - 16:
        bh = rng.uniform(3, 5.5)
        parts.append('<rect x="19" y="%.1f" width="%d" height="%.1f" fill="%s" stroke="%s" stroke-width="0.5"/>' % (y, w - 42, bh, rng.choice(CLOTHS + [LEATHER, PAGE]), INK))
        y += bh + 0.4
    cx, cy = w / 2.0 - 1, h / 2.0 - 2
    parts.append('<circle cx="%.1f" cy="%.1f" r="9" fill="%s" stroke="%s" stroke-width="1.2"/>' % (cx, cy, IRON, INK))
    parts.append('<circle cx="%.1f" cy="%.1f" r="5" stroke="%s" stroke-width="0.8" opacity="0.6"/>' % (cx, cy, STEEL_LIGHT))
    a = math.radians(rng.uniform(0, 180))
    for s in (1, -1):
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="4"/>' % (cx, cy, cx + s * 30 * math.cos(a), cy + s * 30 * math.sin(a), INK))
        parts.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2.4"/>' % (cx, cy, cx + s * 29 * math.cos(a), cy + s * 29 * math.sin(a), STEEL))
    return _svg(w, h, "".join(parts))


def library_table(rng):
    w, h = 150, 70
    body, light, dark = _wood(rng)
    parts = ['<rect x="5" y="7" width="%d" height="%d" rx="3" fill="%s" opacity="0.25"/>' % (w - 6, h - 8, SHADOW)]
    parts.append('<rect x="2" y="2" width="%d" height="%d" rx="3" fill="%s" stroke="%s" stroke-width="1.4"/>' % (w - 6, h - 8, body, INK))
    parts.append(_boards(2, 2, w - 6, h - 8, 4, True, dark, 0.4))
    parts.append('<rect x="5" y="5" width="%d" height="%d" rx="2" stroke="%s" stroke-width="1" opacity="0.5"/>' % (w - 12, h - 14, light))
    # A green baize panel down the middle, where the open books lie.
    if rng.random() < 0.6:
        parts.append('<rect x="14" y="12" width="%d" height="%d" rx="2" fill="#3f5f3a" stroke="%s" stroke-width="0.9"/>' % (w - 34, h - 30, INK))
    places = sorted(rng.sample(range(4), rng.randint(2, 3)))
    for k in places:
        x = 14 + k * (w - 34) / 4.0
        if rng.random() < 0.6:
            parts.append(_book(x + 2, 18 + rng.uniform(-3, 6), 28, 18, rng.choice(VELVET + [LEATHER])))
        else:
            parts.append(_closed_book(x + 16, 30, 18, 22, rng.choice(CLOTHS), rng.uniform(-20, 20), rng))
        if rng.random() < 0.5:
            px, py = x + rng.uniform(4, 22), rng.uniform(40, 48)
            parts.append('<rect x="%.1f" y="%.1f" width="14" height="10" fill="%s" stroke="%s" stroke-width="0.6" transform="rotate(%.1f %.1f %.1f)"/>'
                         % (px, py, rng.choice(PAPER), INK, rng.uniform(-15, 15), px + 7, py + 5))
    # An inkwell with its quill, and a lamp or a candlestick to read by.
    ix = rng.uniform(w - 32, w - 22)
    parts.append('<circle cx="%.1f" cy="16" r="4" fill="%s" stroke="%s" stroke-width="0.9"/>' % (ix, SOOT, INK))
    parts.append('<path d="M%.1f,16 l12,-10" stroke="%s" stroke-width="1.4"/>' % (ix, rng.choice(FEATHER)))
    lx = rng.uniform(w * 0.4, w * 0.6)
    parts.append('<circle cx="%.1f" cy="%d" r="12" fill="%s" opacity="0.28"/>' % (lx, h - 16, LAMPLIGHT))
    parts.append('<circle cx="%.1f" cy="%d" r="5" fill="%s" stroke="%s" stroke-width="0.9"/>' % (lx, h - 16, BRASS, INK))
    parts.append('<circle cx="%.1f" cy="%d" r="1.8" fill="%s"/>' % (lx, h - 16, FLAME))
    return _svg(w, h, "".join(parts))


CATALOGUE = [
    ("mountain-peak", "Mountain", "terrain", lambda r: mountain(r, False, 1)),
    ("mountain-range", "Mountain Range", "terrain", lambda r: mountain(r, False, 3)),
    ("mountain-snow", "Snowcapped Peak", "terrain", lambda r: mountain(r, True, 2)),
    ("volcano", "Volcano", "terrain", volcano),
    ("hill", "Hills", "terrain", lambda r: hill(r, False)),
    ("hill-wooded", "Wooded Hills", "terrain", lambda r: hill(r, True)),
    ("cave", "Cave Mouth", "terrain", cave),
    ("standing-stones", "Standing Stones", "terrain", standing_stones),
    ("pine", "Pine", "flora", pine),
    ("broadleaf", "Broadleaf Tree", "flora", broadleaf),
    ("palm", "Palm", "flora", palm),
    ("dead-tree", "Dead Tree", "flora", dead_tree),
    ("pine-cluster", "Pine Stand", "flora", lambda r: tree_cluster(r, "pine")),
    ("broadleaf-cluster", "Woodland", "flora", lambda r: tree_cluster(r, "broadleaf")),
    ("swamp-tuft", "Reeds", "flora", swamp_tuft),
    ("cactus", "Cactus", "flora", cactus),
    ("village", "Village", "settlement", village),
    ("town", "Town", "settlement", town),
    ("city", "City", "settlement", city),
    ("castle", "Castle", "settlement", castle),
    ("tower", "Watchtower", "settlement", tower),
    ("ruin", "Ruins", "settlement", ruin),
    ("windmill", "Windmill", "settlement", windmill),
    ("lighthouse", "Lighthouse", "settlement", lighthouse),
    ("mine", "Mine", "settlement", mine),
    ("bridge", "Bridge", "settlement", bridge),
    ("ship", "Ship", "sea", ship),
    ("sea-serpent", "Sea Serpent", "sea", sea_serpent),
    ("compass-rose", "Compass Rose", "decor", compass_rose),
    ("barrel", "Barrel", "furnishing", barrel),
    ("crate", "Crate", "furnishing", crate),
    ("table", "Table", "furnishing", table),
    ("bed", "Bed", "furnishing", bed),
    ("chest", "Chest", "furnishing", chest),
    ("bookshelf", "Bookshelf", "furnishing", bookshelf),
    ("rug", "Rug", "furnishing", rug),
    ("well", "Well", "furnishing", well),
    ("pillar", "Pillar", "underground", pillar),
    ("stalagmites", "Stalagmites", "underground", stalagmites),
    ("rubble", "Rubble", "underground", rubble),
    ("campfire", "Campfire", "underground", campfire),
    ("altar", "Altar", "underground", altar),
    ("stairs", "Stairs Down", "underground", stairs),
    ("brazier", "Brazier", "underground", brazier),
    ("mushrooms", "Cave Mushrooms", "underground", mushrooms),
    ("door", "Door", "fittings", door),
    ("portcullis", "Portcullis", "fittings", portcullis),
    ("trapdoor", "Trapdoor", "fittings", trapdoor),
    ("sconce", "Wall Torch", "fittings", sconce),
    ("statue", "Statue", "fittings", statue),
    ("anvil", "Anvil", "fittings", anvil),
    ("cauldron", "Cauldron", "fittings", cauldron),
    ("chair", "Chair", "fittings", chair),
    ("tent", "Tent", "camp", tent),
    ("market-stall", "Market Stall", "camp", market_stall),
    ("signpost", "Signpost", "camp", signpost),
    ("weapon-rack", "Weapon Rack", "camp", weapon_rack),
    ("bedroll", "Bedroll", "camp", bedroll),
    ("haystack", "Haystack", "camp", haystack),
    ("cart", "Cart", "camp", cart),
    ("woodpile", "Woodpile", "camp", woodpile),
    ("rowboat", "Rowing Boat", "coast", rowboat),
    ("jetty", "Jetty", "coast", jetty),
    ("anchor", "Anchor", "coast", anchor),
    ("fishing-net", "Fishing Net", "coast", fishing_net),
    ("buoy", "Buoy", "coast", buoy),
    ("reef", "Reef", "coast", reef),
    ("sea-cliff", "Sea Cliff", "coast", sea_cliff),
    ("shipwreck", "Shipwreck", "coast", shipwreck),
    ("fence", "Fence", "farm", fence),
    ("scarecrow", "Scarecrow", "farm", scarecrow),
    ("beehive", "Beehives", "farm", beehive),
    ("trough", "Trough", "farm", trough),
    ("wheelbarrow", "Wheelbarrow", "farm", wheelbarrow),
    ("crop-rows", "Vegetable Patch", "farm", crop_rows),
    ("grain-sacks", "Grain Sacks", "farm", grain_sacks),
    ("millstone", "Millstone", "farm", millstone),
    ("waterfall", "Waterfall", "river", waterfall),
    ("watermill", "Watermill", "river", watermill),
    ("stepping-stones", "Stepping Stones", "river", stepping_stones),
    ("lily-pads", "Lily Pads", "river", lily_pads),
    ("rapids", "Rapids", "river", rapids),
    ("ferry", "Rope Ferry", "river", ferry),
    ("weir", "Weir", "river", weir),
    ("fish-trap", "Fish Trap", "river", fish_trap),
    ("fountain", "Fountain", "town", fountain),
    ("shrine", "Wayside Shrine", "town", shrine),
    ("gallows", "Gallows", "town", gallows),
    ("banner", "Banner", "town", banner),
    ("chicken-coop", "Chicken Coop", "town", chicken_coop),
    ("stocks", "Stocks", "town", stocks),
    ("notice-board", "Notice Board", "town", notice_board),
    ("street-lamp", "Street Lamp", "town", street_lamp),
    ("forge", "Forge", "workshop", forge),
    ("workbench", "Workbench", "workshop", workbench),
    ("loom", "Loom", "workshop", loom),
    ("spinning-wheel", "Spinning Wheel", "workshop", spinning_wheel),
    ("potters-wheel", "Potter's Wheel", "workshop", potters_wheel),
    ("grindstone", "Grindstone", "workshop", grindstone),
    ("kiln", "Kiln", "workshop", kiln),
    ("tanning-rack", "Tanning Frame", "workshop", tanning_rack),
    ("barrow", "Barrow", "wilds", barrow),
    ("temple", "Temple", "wilds", temple),
    ("obelisk", "Obelisk", "wilds", obelisk),
    ("lair", "Monster Lair", "wilds", lair),
    ("mesa", "Mesa", "wilds", mesa),
    ("oasis", "Oasis", "wilds", oasis),
    ("crater", "Crater", "wilds", crater),
    ("inn", "Wayside Inn", "wilds", inn),
    ("ziggurat", "Ziggurat", "wilds", ziggurat),
    ("great-tree", "Great Tree", "wilds", great_tree),
    ("sinkhole", "Sinkhole", "wilds", sinkhole),
    ("battlefield", "Old Battlefield", "wilds", battlefield),
    ("hamlet", "Hamlet", "wilds", hamlet),
    ("geyser", "Geyser", "wilds", geyser),
    ("giant-bones", "Giant's Bones", "wilds", giant_bones),
    ("wizard-tower", "Wizard's Tower", "wilds", wizard_tower),
    ("throne", "Throne", "keep", throne),
    ("pew", "Pew", "keep", pew),
    ("lectern", "Lectern", "keep", lectern),
    ("bathtub", "Bathtub", "keep", bathtub),
    ("armour-stand", "Armour Stand", "keep", armour_stand),
    ("font", "Font", "keep", font),
    ("writing-desk", "Writing Desk", "keep", writing_desk),
    ("hearth", "Hearth", "keep", hearth),
    ("topiary", "Topiary", "garden", topiary),
    ("sundial", "Sundial", "garden", sundial),
    ("garden-bench", "Garden Bench", "garden", garden_bench),
    ("herb-bed", "Herb Bed", "garden", herb_bed),
    ("rose-arch", "Rose Arch", "garden", rose_arch),
    ("bird-bath", "Bird Bath", "garden", bird_bath),
    ("gazebo", "Gazebo", "garden", gazebo),
    ("cold-frame", "Cold Frame", "garden", cold_frame),
    ("crate-stack", "Stacked Crates", "harbour", crate_stack),
    ("harbour-crane", "Harbour Crane", "harbour", harbour_crane),
    ("lobster-pots", "Lobster Pots", "harbour", lobster_pots),
    ("bollard", "Bollard", "harbour", bollard),
    ("capstan", "Capstan", "harbour", capstan),
    ("net-rack", "Net Drying Rack", "harbour", net_rack),
    ("fish-stall", "Fish Stall", "harbour", fish_stall),
    ("rope-coil", "Coil of Rope", "harbour", rope_coil),
    ("trebuchet", "Trebuchet", "siege", trebuchet),
    ("ballista", "Ballista", "siege", ballista),
    ("battering-ram", "Battering Ram", "siege", battering_ram),
    ("siege-tower", "Siege Tower", "siege", siege_tower),
    ("mantlet", "Mantlet", "siege", mantlet),
    ("gabion", "Gabion", "siege", gabion),
    ("cheval-de-frise", "Cheval de Frise", "siege", cheval_de_frise),
    ("shot-pile", "Pile of Shot", "siege", shot_pile),
    ("toll-gate", "Toll Gate", "road", toll_gate),
    ("sentry-box", "Sentry Box", "road", sentry_box),
    ("milestone", "Milestone", "road", milestone),
    ("hitching-rail", "Hitching Rail", "road", hitching_rail),
    ("maypole", "Maypole", "road", maypole),
    ("dovecote", "Dovecote", "road", dovecote),
    ("coach", "Coach", "road", coach),
    ("beacon", "Beacon", "road", beacon),
    ("headstone", "Grave", "graveyard", headstone),
    ("stone-cross", "Churchyard Cross", "graveyard", stone_cross),
    ("tomb-chest", "Table Tomb", "graveyard", tomb_chest),
    ("mausoleum", "Mausoleum", "graveyard", mausoleum),
    ("lych-gate", "Lych-gate", "graveyard", lych_gate),
    ("yew", "Yew", "graveyard", yew),
    ("open-grave", "Open Grave", "graveyard", open_grave),
    ("coffin", "Coffin on a Bier", "graveyard", coffin),
    ("mine-rails", "Mine Rails", "mine", mine_rails),
    ("mine-cart", "Ore Cart", "mine", mine_cart),
    ("windlass", "Shaft and Windlass", "mine", windlass),
    ("ore-heap", "Ore Heap", "mine", ore_heap),
    ("timber-set", "Timber Set", "mine", timber_set),
    ("sluice-box", "Sluice Box", "mine", sluice),
    ("powder-kegs", "Powder Kegs", "mine", powder_kegs),
    ("crystal-cluster", "Crystal Cluster", "mine", crystals),
    ("ship-ribs", "Hull in Frame", "shipyard", ship_ribs),
    ("ship-mast", "Mast and Yard", "shipyard", ship_mast),
    ("ships-wheel", "Ship's Wheel", "shipyard", ships_wheel),
    ("deck-cannon", "Deck Gun", "shipyard", deck_gun),
    ("cargo-hatch", "Cargo Hatch", "shipyard", cargo_hatch),
    ("saw-pit", "Saw Pit", "shipyard", saw_pit),
    ("pitch-pot", "Pitch Pot", "shipyard", pitch_pot),
    ("timber-stack", "Timber Stack", "shipyard", timber_stack),
    ("caravan", "Caravan", "wilds", caravan),
    ("mountain-pass", "Mountain Pass", "wilds", mountain_pass),
    ("ford", "Ford", "wilds", ford),
    ("cairn", "Waymark Cairn", "wilds", cairn),
    ("rope-bridge", "Rope Bridge", "wilds", rope_bridge),
    ("caravanserai", "Caravanserai", "wilds", caravanserai),
    ("hill-fort", "Hill Fort", "wilds", hill_fort),
    ("nomad-camp", "Nomad Camp", "wilds", nomad_camp),
    ("kitchen-range", "Kitchen Range", "kitchen", kitchen_range),
    ("butchers-block", "Butcher's Block", "kitchen", butchers_block),
    ("bread-oven", "Bread Oven", "kitchen", bread_oven),
    ("spit-roast", "Spit Roast", "kitchen", spit_roast),
    ("pot-rack", "Rack of Pans", "kitchen", pot_rack),
    ("butter-churn", "Butter Churn", "kitchen", butter_churn),
    ("stone-sink", "Stone Sink", "kitchen", stone_sink),
    ("larder-shelf", "Larder Shelf", "kitchen", larder_shelf),
    ("apple-baskets", "Baskets of Apples", "market", apple_baskets),
    ("cheese-stack", "Cheese Wheels", "market", cheese_stack),
    ("cloth-bolts", "Bolts of Cloth", "market", cloth_bolts),
    ("spice-sacks", "Spice Sacks", "market", spice_sacks),
    ("flower-buckets", "Flower Buckets", "market", flower_buckets),
    ("weighing-scales", "Weighing Scales", "market", weighing_scales),
    ("pottery-mat", "Pots for Sale", "market", pottery_mat),
    ("rug-pile", "Pile of Rugs", "market", rug_pile),
    ("carousel", "Carousel", "fair", carousel),
    ("puppet-stage", "Puppet Booth", "fair", puppet_stage),
    ("ring-toss", "Ring-Toss Stall", "fair", ring_toss),
    ("high-striker", "High Striker", "fair", high_striker),
    ("fortune-tent", "Fortune Teller's Tent", "fair", fortune_tent),
    ("archery-butts", "Archery Butts", "fair", archery_butts),
    ("tilt-barrier", "Tilt Barrier", "fair", tilt_barrier),
    ("skittle-alley", "Skittle Alley", "fair", skittle_alley),
    ("cage-wagon", "Cage Wagon", "menagerie", cage_wagon),
    ("bear-pit", "Bear Pit", "menagerie", bear_pit),
    ("aviary", "Aviary", "menagerie", aviary),
    ("animal-pen", "Hurdle Pen", "menagerie", animal_pen),
    ("tethering-post", "Tethering Post", "menagerie", tethering_post),
    ("snake-basket", "Snake Charmer's Basket", "menagerie", snake_basket),
    ("falconry-perch", "Bow Perch", "menagerie", falconry_perch),
    ("beast-crate", "Beast Crate", "menagerie", beast_crate),
    ("alchemy-bench", "Alchemist's Bench", "arcane", alchemy_bench),
    ("athanor", "Athanor", "arcane", athanor),
    ("summoning-circle", "Summoning Circle", "arcane", summoning_circle),
    ("orrery", "Orrery", "arcane", orrery),
    ("scroll-rack", "Scroll Rack", "arcane", scroll_rack),
    ("scrying-pool", "Scrying Pool", "arcane", scrying_pool),
    ("telescope", "Telescope", "arcane", telescope),
    ("specimen-jars", "Specimen Jars", "arcane", specimen_jars),
    ("hammock", "Hammock", "cabin", hammock),
    ("chart-table", "Chart Table", "cabin", chart_table),
    ("sea-chest", "Sea Chest", "cabin", sea_chest),
    ("box-bunk", "Box Bunk", "cabin", box_bunk),
    ("stern-locker", "Stern Windows and Locker", "cabin", stern_locker),
    ("binnacle", "Binnacle", "cabin", binnacle),
    ("mess-table", "Mess Table", "cabin", mess_table),
    ("chain-pump", "Chain Pump", "cabin", chain_pump),
    ("galley-stove", "Galley Stove", "hold", galley_stove),
    ("ships-coppers", "Ship's Coppers", "hold", ships_coppers),
    ("cask-tier", "Cask Tier", "hold", cask_tier),
    ("water-butts", "Water Butts", "hold", water_butts),
    ("bread-bins", "Bread Room Bins", "hold", bread_bins),
    ("hen-coops", "Hen Coops", "hold", hen_coops),
    ("hold-stanchion", "Hold Stanchion", "hold", hold_stanchion),
    ("ballast-pigs", "Pig Iron Ballast", "hold", ballast_pigs),
    ("chandelier", "Cartwheel Chandelier", "lamps", chandelier),
    ("hanging-lantern", "Hanging Lantern", "lamps", hanging_lantern),
    ("candelabrum", "Candelabrum", "lamps", candelabrum),
    ("cresset", "Cresset", "lamps", cresset),
    ("votive-rack", "Votive Candle Stand", "lamps", votive_rack),
    ("light-crystal", "Light Crystal", "lamps", light_crystal),
    ("lamp-stand", "Standing Oil Lamp", "lamps", lamp_stand),
    ("rushlight", "Rushlight Holder", "lamps", rushlight),
    ("plunge-pool", "Plunge Pool", "bathhouse", plunge_pool),
    ("sauna-stove", "Sauna Stove", "bathhouse", sauna_stove),
    ("bath-bench", "Slatted Bath Bench", "bathhouse", bath_bench),
    ("laver", "Stone Laver", "bathhouse", laver),
    ("towel-rack", "Towel Rail", "bathhouse", towel_rack),
    ("soaking-tub", "Wooden Soaking Tub", "bathhouse", soaking_tub),
    ("rubbing-slab", "Rubbing Slab", "bathhouse", rubbing_slab),
    ("bath-buckets", "Buckets and Ladle", "bathhouse", bath_buckets),
    ("four-poster", "Four-Poster Bed", "bedchamber", four_poster),
    ("clothes-press", "Clothes Press", "bedchamber", clothes_press),
    ("washstand", "Washstand", "bedchamber", washstand),
    ("dressing-table", "Dressing Table", "bedchamber", dressing_table),
    ("cradle", "Cradle", "bedchamber", cradle),
    ("folding-screen", "Folding Screen", "bedchamber", folding_screen),
    ("night-table", "Bedside Table", "bedchamber", night_table),
    ("prie-dieu", "Prie-Dieu", "bedchamber", prie_dieu),
    ("library-ladder", "Library Ladder", "library", library_ladder),
    ("globe", "Globe", "library", globe),
    ("book-stack", "Book Stacks", "library", book_stack),
    ("reading-chair", "Wing Chair", "library", reading_chair),
    ("chained-desk", "Chained Book Desk", "library", chained_desk),
    ("plan-chest", "Plan Chest", "library", plan_chest),
    ("book-press", "Book Press", "library", book_press),
    ("library-table", "Library Table", "library", library_table),
]

# Symbols drawn in three random variants, which the Stamp tool mixes so a
# scatter of them does not look stencilled.
VARIED = ("terrain", "flora", "furnishing", "underground", "fittings", "camp", "coast", "farm", "river",
          "town", "workshop", "wilds", "keep", "garden", "harbour", "siege",
          "road", "graveyard", "mine", "shipyard", "kitchen", "market", "fair", "menagerie", "arcane",
          "cabin", "hold", "lamps", "bathhouse", "bedchamber", "library")


def build(seed):
    """Return [(id, label, group, variant_index, svg_text), ...]."""
    out = []
    for sid, label, group, fn in CATALOGUE:
        variants = 3 if group in VARIED else 1
        for v in range(variants):
            rng = random.Random("%s:%s:%d" % (sid, seed, v))
            name = sid if v == 0 else "%s-%d" % (sid, v + 1)
            out.append((name, label, group, v, fn(rng)))
    return out

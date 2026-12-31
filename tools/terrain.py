"""Seamless terrain tiles for the starter pack.

Each material is a small recipe: a couple of colour stops, a noise field to
interpolate between them, and some optional grain on top. Everything wraps, so
a tile can be repeated across a map with no visible seam.
"""

import math
import random

from tools.noise import fbm, ridged, warp, clamp, mix, mix_rgb


def _blob(px, size, cx, cy, r, rgb, alpha, feather=0.55):
    """Composite a soft round patch, wrapping at the tile edges."""
    r = max(1.0, r)
    inner = r * (1.0 - feather)
    x0, x1 = int(cx - r) - 1, int(cx + r) + 1
    y0, y1 = int(cy - r) - 1, int(cy + r) + 1
    for y in range(y0, y1 + 1):
        wy = y % size
        for x in range(x0, x1 + 1):
            d = math.hypot(x - cx, y - cy)
            if d > r:
                continue
            a = alpha if d <= inner else alpha * (1.0 - (d - inner) / (r - inner + 1e-6))
            if a <= 0.002:
                continue
            i = (wy * size + (x % size)) * 4
            px[i] = int(px[i] + (rgb[0] - px[i]) * a)
            px[i + 1] = int(px[i + 1] + (rgb[1] - px[i + 1]) * a)
            px[i + 2] = int(px[i + 2] + (rgb[2] - px[i + 2]) * a)


def _speckle(px, size, rng, count, rgb, alpha, rmin, rmax):
    for _ in range(count):
        _blob(px, size, rng.random() * size, rng.random() * size,
              rng.uniform(rmin, rmax), rgb, alpha, 0.85)


# Each entry: colour stops low->high, the field that drives them, and a grain pass.
TERRAINS = {
    "parchment": dict(
        group="base", label="Parchment",
        stops=[(226, 208, 172), (243, 230, 201), (214, 192, 152)],
        cells=3, octaves=5, kind="fbm", contrast=0.55,
        grain=[(90, (166, 140, 100), 0.10, 0.4, 1.4), (40, (255, 250, 235), 0.10, 1.0, 3.0)]),
    "parchment-dark": dict(
        group="base", label="Aged Parchment",
        stops=[(186, 162, 120), (211, 189, 148), (160, 133, 94)],
        cells=3, octaves=5, kind="fbm", contrast=0.7,
        grain=[(140, (120, 96, 62), 0.12, 0.4, 1.6)]),
    "ocean": dict(
        group="water", label="Deep Ocean",
        stops=[(24, 58, 92), (38, 84, 126), (52, 108, 150)],
        cells=2, octaves=4, kind="fbm", contrast=0.5,
        grain=[(50, (120, 170, 200), 0.08, 1.0, 3.5)]),
    "shallows": dict(
        group="water", label="Shallow Water",
        stops=[(58, 118, 156), (92, 158, 188), (128, 190, 208)],
        cells=3, octaves=4, kind="fbm", contrast=0.45,
        grain=[(70, (180, 220, 232), 0.10, 0.8, 2.6)]),
    "grass": dict(
        group="land", label="Grassland",
        stops=[(96, 126, 66), (124, 154, 82), (146, 172, 96)],
        cells=4, octaves=5, kind="fbm", contrast=0.5,
        grain=[(260, (84, 112, 58), 0.16, 0.5, 1.6), (120, (168, 190, 116), 0.12, 0.5, 1.4)]),
    "meadow": dict(
        group="land", label="Meadow",
        stops=[(140, 164, 92), (172, 190, 114), (196, 208, 138)],
        cells=4, octaves=5, kind="fbm", contrast=0.42,
        grain=[(200, (126, 150, 82), 0.14, 0.5, 1.5), (90, (226, 226, 170), 0.14, 0.5, 1.4)]),
    "forest": dict(
        group="land", label="Broadleaf Forest",
        stops=[(44, 72, 40), (62, 94, 50), (78, 112, 58)],
        cells=4, octaves=4, kind="fbm", contrast=0.55,
        canopy=(70, (34, 58, 34), (96, 128, 68), 5.0, 11.0)),
    "pine-forest": dict(
        group="land", label="Pine Forest",
        stops=[(32, 58, 48), (44, 76, 58), (58, 92, 66)],
        cells=4, octaves=4, kind="fbm", contrast=0.55,
        canopy=(84, (24, 44, 38), (74, 108, 76), 4.0, 8.5)),
    "sand": dict(
        group="land", label="Desert Sand",
        stops=[(196, 168, 116), (222, 196, 144), (238, 216, 170)],
        cells=3, octaves=5, kind="fbm", contrast=0.45,
        grain=[(180, (176, 146, 96), 0.10, 0.4, 1.3)]),
    "dunes": dict(
        group="land", label="Dunes",
        stops=[(184, 154, 104), (216, 188, 134), (240, 220, 176)],
        cells=3, octaves=4, kind="fbm", contrast=0.6, warp=0.02,
        bands=(4, 2, 0.55),
        grain=[(120, (164, 134, 88), 0.08, 0.4, 1.2)]),
    "rock": dict(
        group="land", label="Bare Rock",
        stops=[(96, 92, 88), (128, 124, 118), (158, 154, 146)],
        cells=5, octaves=6, kind="ridged", contrast=0.42, warp=0.015,
        grain=[(180, (72, 70, 68), 0.16, 0.5, 2.0)]),
    "highland": dict(
        group="land", label="Highland",
        stops=[(112, 106, 84), (140, 132, 104), (168, 158, 126)],
        cells=5, octaves=6, kind="ridged", contrast=0.5, warp=0.015,
        grain=[(160, (88, 84, 66), 0.14, 0.5, 1.8)]),
    "snow": dict(
        group="land", label="Snowfield",
        stops=[(206, 214, 224), (230, 236, 244), (246, 250, 255)],
        cells=3, octaves=5, kind="fbm", contrast=0.4,
        grain=[(80, (176, 190, 208), 0.14, 0.8, 2.6)]),
    "tundra": dict(
        group="land", label="Tundra",
        stops=[(140, 146, 130), (168, 172, 152), (192, 194, 172)],
        cells=4, octaves=5, kind="fbm", contrast=0.5,
        grain=[(200, (118, 124, 108), 0.14, 0.5, 1.6)]),
    "swamp": dict(
        group="land", label="Marsh",
        stops=[(66, 78, 54), (88, 98, 62), (110, 116, 74)],
        cells=4, octaves=4, kind="fbm", contrast=0.6,
        grain=[(90, (54, 70, 62), 0.22, 1.2, 3.4), (60, (126, 140, 96), 0.12, 0.6, 1.8)]),
    "farmland": dict(
        group="land", label="Farmland",
        stops=[(154, 140, 84), (176, 162, 100), (196, 182, 120)],
        cells=7, octaves=3, kind="fbm", contrast=0.85, warp=0.01,
        furrows=True,
        grain=[(120, (134, 122, 72), 0.12, 0.4, 1.4)]),
    "ash": dict(
        group="land", label="Ashland",
        stops=[(58, 54, 56), (82, 76, 76), (108, 100, 98)],
        cells=3, octaves=5, kind="fbm", contrast=0.6,
        grain=[(150, (40, 36, 38), 0.2, 0.5, 2.2), (40, (168, 96, 60), 0.18, 0.6, 1.8)]),
    # Floors for battle maps. Everything above is ground seen from a mile up;
    # a dungeon at five feet to the square wants what was laid by hand. These
    # are built rather than noised: the joints are what make them read.
    "flagstone": dict(
        group="floor", label="Flagstone Floor", pattern="flagstone",
        stops=[(104, 100, 94), (132, 127, 118), (156, 150, 138)],
        grout=(58, 54, 50), rows=4, slabs=(3, 4),
        grain=[(160, (88, 84, 78), 0.14, 0.4, 1.4), (50, (176, 170, 158), 0.10, 0.6, 1.8)]),
    "planks": dict(
        group="floor", label="Wooden Floorboards", pattern="planks",
        stops=[(106, 72, 44), (134, 94, 58), (160, 118, 76)],
        grout=(52, 34, 22), boards=16,
        grain=[(70, (92, 62, 38), 0.12, 0.4, 1.2)]),
    "cobblestone": dict(
        group="floor", label="Cobblestones", pattern="cobble",
        stops=[(98, 96, 92), (128, 124, 116), (160, 154, 142)],
        grout=(64, 60, 54), cells=12,
        grain=[(120, (84, 80, 74), 0.12, 0.4, 1.2)]),
    # Underground, for the cavern generator: a floor nobody laid, and the two
    # things a cave floor gives way to. Added 2026-10-07 (art version 3).
    "cave-floor": dict(
        group="floor", label="Cave Floor",
        stops=[(74, 67, 60), (98, 90, 80), (124, 115, 102)],
        cells=4, octaves=6, kind="fbm", contrast=0.5, warp=0.03,
        grain=[(240, (62, 56, 50), 0.30, 0.6, 1.6), (130, (146, 136, 120), 0.26, 0.6, 1.5),
               (36, (54, 48, 42), 0.24, 1.6, 3.2)]),
    "cave-water": dict(
        group="water", label="Underground Pool",
        stops=[(12, 28, 36), (20, 46, 56), (32, 68, 78)],
        cells=3, octaves=5, kind="fbm", contrast=0.5,
        grain=[(60, (84, 134, 146), 0.10, 1.0, 3.0), (30, (8, 18, 24), 0.18, 1.5, 3.5)]),
    "lava": dict(
        group="floor", label="Lava Flow", pattern="lava",
        stops=[(30, 24, 22), (48, 36, 32), (70, 52, 44)],
        glow=[(255, 236, 150), (250, 150, 40), (180, 50, 20)], cells=7,
        grain=[(90, (24, 18, 16), 0.25, 0.5, 1.6)]),
    # Floors for a house, a keep or a temple, where the cavern set left off:
    # laid brick, a woven carpet and a chequer of polished stone. Added
    # 2026-10-08 (art version 4).
    "brick": dict(
        group="floor", label="Brick Floor", pattern="brick",
        stops=[(118, 58, 40), (146, 76, 52), (172, 100, 70)],
        grout=(150, 138, 118), rows=8, bricks=4,
        grain=[(140, (96, 46, 32), 0.14, 0.4, 1.2), (60, (190, 160, 130), 0.10, 0.5, 1.4)]),
    "carpet": dict(
        group="floor", label="Woven Carpet", pattern="carpet",
        stops=[(92, 26, 28), (118, 36, 36), (138, 48, 44)],
        thread=(196, 154, 78), inlay=(40, 52, 82), motifs=3,
        grain=[(80, (70, 20, 22), 0.12, 0.6, 1.8)]),
    "marble": dict(
        group="floor", label="Marble Tiles", pattern="marble",
        stops=[(214, 210, 200), (232, 229, 221), (246, 244, 238)],
        dark=[(44, 50, 48), (62, 70, 66), (82, 92, 86)],
        grout=(150, 144, 132), tiles=4,
        grain=[]),
    # Three more, for the rest of a settlement and the cold places past it:
    # dressed sandstone for a desert temple, straw for a stable or a barn, and
    # a frozen lake. Added 2026-10-09 (art version 5).
    "sandstone": dict(
        group="floor", label="Sandstone Blocks", pattern="ashlar",
        stops=[(176, 132, 82), (202, 160, 106), (226, 190, 136)],
        grout=(120, 88, 56), courses=(4, 6), blocks=(2, 3), strata=7,
        grain=[(140, (156, 112, 70), 0.12, 0.4, 1.3), (60, (236, 208, 160), 0.10, 0.5, 1.4)]),
    "straw": dict(
        group="floor", label="Straw", pattern="straw",
        stops=[(150, 118, 58), (186, 152, 80), (214, 184, 110)],
        strands=1400, light=(236, 210, 136), dark=(112, 84, 40),
        grain=[]),
    "ice": dict(
        group="land", label="Frozen Lake", pattern="ice",
        stops=[(150, 186, 206), (190, 218, 232), (226, 240, 248)],
        deep=(92, 140, 170), crack=(248, 252, 255), cracks=14,
        grain=[(60, (255, 255, 255), 0.18, 0.8, 2.4)]),
    # The coast, close up: a Roman-style floor for the villa above the harbour,
    # a beach of pebbles, and a reef under clear water. Added 2026-10-10 (art
    # version 6).
    "mosaic": dict(
        group="floor", label="Mosaic Floor", pattern="mosaic",
        stops=[(206, 192, 164), (224, 212, 188), (238, 230, 210)],
        grout=(150, 138, 116),
        inks=[(150, 62, 44), (52, 62, 78), (176, 128, 58)],
        grain=[(80, (190, 176, 148), 0.10, 0.4, 1.2)]),
    "shingle": dict(
        group="land", label="Shingle Beach", pattern="shingle",
        stops=[(150, 142, 128), (176, 168, 152), (204, 196, 180)],
        stones=[(132, 128, 124), (164, 156, 146), (188, 180, 164), (120, 110, 98), (196, 190, 182),
                (142, 120, 100)],
        pebbles=360,
        grain=[(90, (110, 104, 94), 0.12, 0.4, 1.2)]),
    "coral-reef": dict(
        group="water", label="Coral Reef", pattern="reef",
        stops=[(36, 128, 150), (64, 162, 176), (110, 196, 196)],
        sand=(206, 200, 160),
        coral=[(214, 112, 92), (226, 164, 96), (150, 92, 132), (196, 136, 140), (120, 150, 96)],
        grain=[(70, (220, 244, 240), 0.12, 0.8, 2.2)]),
    # The farm: vines in rows on a slope, standing wheat, and the trodden
    # earth floor of a barn or a cottage. Added 2026-10-11 (art version 7).
    "vineyard": dict(
        group="land", label="Vineyard", pattern="vineyard",
        stops=[(150, 118, 78), (170, 138, 94), (188, 158, 112)],
        leaves=[(70, 102, 52), (92, 124, 62), (112, 140, 70), (82, 96, 48)],
        grapes=[(92, 52, 86), (120, 70, 104)],
        post=(96, 72, 44), rows=8,
        grain=[(60, (130, 100, 64), 0.10, 0.4, 1.2)]),
    "wheat-field": dict(
        group="land", label="Wheat Field", pattern="wheat",
        stops=[(186, 150, 74), (210, 176, 96), (232, 204, 128)],
        stalk=(132, 96, 38), ear=(246, 226, 160), poppy=(186, 58, 42),
        stalks=4200, waves=(2, 1),
        grain=[]),
    "packed-earth": dict(
        group="floor", label="Packed Earth", pattern="earth",
        stops=[(112, 86, 60), (134, 106, 76), (156, 128, 94)],
        worn=(98, 74, 52), straw=(206, 178, 108), stone=(150, 140, 124),
        grain=[(140, (88, 66, 46), 0.18, 0.4, 1.3), (60, (170, 144, 108), 0.16, 0.4, 1.1)]),
    # The river: a clear stream over its stones, the mud a river leaves when
    # it falls, and the reed beds along its slow reaches. Added 2026-10-12
    # (art version 8).
    "riverbed": dict(
        group="water", label="Stony Riverbed", pattern="riverbed",
        stops=[(70, 112, 120), (96, 140, 146), (126, 166, 166)],
        stones=[(128, 118, 100), (150, 140, 120), (112, 104, 92), (168, 156, 132), (98, 92, 84)],
        tint=(64, 118, 136), glint=(214, 236, 236), pebbles=520, waves=(0, 2),
        grain=[(50, (150, 196, 200), 0.10, 0.6, 1.6)]),
    "mudflat": dict(
        group="land", label="Mudflat", pattern="mudflat",
        stops=[(92, 82, 70), (114, 102, 86), (136, 124, 104)],
        pool=(110, 134, 140), sky=(160, 184, 190), channel=(78, 68, 58), channels=3,
        grain=[(160, (82, 72, 62), 0.16, 0.4, 1.2), (50, (150, 140, 120), 0.14, 0.4, 1.0)]),
    "reed-bed": dict(
        group="land", label="Reed Bed", pattern="reeds",
        stops=[(70, 82, 58), (92, 106, 70), (118, 128, 82)],
        water=(58, 86, 92), blade=[(112, 132, 70), (138, 150, 84), (160, 150, 92), (92, 112, 58)],
        head=(110, 76, 46), clumps=520,
        grain=[]),
    # Roofs, for a battle map of a village seen from above: thatch on the
    # cottages, slate on the better houses, and the clay pantiles of a warmer
    # coast. Courses run across the tile, so the eaves are at the bottom, as
    # a roof is drawn when its ridge is to the north. Added 2026-10-13 (art
    # version 9).
    "thatch": dict(
        group="roof", label="Thatched Roof", pattern="thatch",
        stops=[(132, 104, 58), (166, 134, 76), (196, 166, 102)],
        light=(222, 196, 132), dark=(92, 70, 38), moss=(104, 118, 62), courses=8,
        grain=[]),
    "slate-roof": dict(
        group="roof", label="Slate Roof", pattern="slates",
        stops=[(62, 68, 76), (78, 86, 96), (96, 104, 114)],
        joint=(36, 40, 46), lichen=(176, 170, 118), courses=8, slates=6,
        grain=[(70, (110, 118, 128), 0.10, 0.4, 1.2)]),
    "pantiles": dict(
        group="roof", label="Clay Pantiles", pattern="pantiles",
        stops=[(150, 70, 44), (176, 92, 58), (198, 118, 76)],
        shadow=(84, 36, 24), lichen=(186, 180, 128), courses=7, tiles=8,
        grain=[(60, (130, 58, 36), 0.12, 0.4, 1.2)]),
    # Floors for the trades, to go under the workshop symbols in a room the
    # Room tool draws: a good parquet for a merchant's hall, hexagonal clay
    # tiles for a kitchen or a potter's shop, and the black floor of a smithy.
    # Added 2026-10-14 (art version 10).
    "herringbone": dict(
        group="floor", label="Herringbone Parquet", pattern="herringbone",
        stops=[(118, 78, 44), (148, 102, 62), (178, 132, 84)],
        grout=(60, 40, 24), repeats=4,
        grain=[(40, (96, 64, 36), 0.10, 0.4, 1.1)]),
    "hex-tiles": dict(
        group="floor", label="Hexagonal Tiles", pattern="hextiles",
        stops=[(160, 82, 52), (184, 104, 68), (204, 128, 88)],
        grout=(150, 136, 116), cols=8, rows=7, odd=0.12, odd_rgb=(120, 104, 86),
        grain=[(90, (140, 72, 46), 0.12, 0.4, 1.2), (30, (220, 196, 160), 0.10, 0.5, 1.3)]),
    "cinders": dict(
        group="floor", label="Smithy Cinders", pattern="cinders",
        stops=[(34, 30, 27), (54, 49, 44), (80, 73, 65)],
        ash=(132, 126, 118), clinker=130, clinker_rgb=(44, 40, 38), embers=7,
        grain=[(220, (90, 84, 78), 0.18, 0.4, 1.0)]),
    # Ground for a hex crawl, where each hex is one kind of country and the
    # kinds have to be told apart at a glance: eroded red badlands, a purple
    # heather moor, and a jungle darker and denser than the broadleaf forest.
    # Added 2026-12-09 (art version 11), with the Hex paint tool.
    "badlands": dict(
        group="land", label="Badlands", pattern="badlands",
        stops=[(128, 66, 42), (170, 100, 62), (210, 150, 104)],
        strata=[(150, 80, 50), (196, 128, 80), (176, 98, 60), (214, 162, 112), (160, 88, 56)],
        levels=7, cliff=(70, 34, 24),
        grain=[(170, (108, 58, 38), 0.16, 0.5, 1.8), (60, (226, 188, 140), 0.12, 0.5, 1.4)]),
    "heath": dict(
        group="land", label="Heather Moor",
        stops=[(92, 84, 62), (116, 104, 76), (140, 128, 94)],
        cells=4, octaves=5, kind="fbm", contrast=0.55,
        canopy=(620, (74, 44, 78), (152, 92, 146), 3.0, 7.0),
        grain=[(140, (70, 82, 52), 0.16, 0.5, 1.6), (40, (190, 176, 128), 0.12, 0.6, 1.6)]),
    "jungle": dict(
        group="land", label="Jungle", pattern="jungle",
        stops=[(18, 46, 26), (30, 70, 36), (46, 94, 44)],
        crowns=[(34, 86, 40), (52, 108, 42), (70, 120, 46), (40, 96, 62)],
        fronds=(96, 136, 58), crowns_n=460, palms=16,
        grain=[(120, (14, 34, 22), 0.20, 0.5, 1.6)]),
    # The keep: a chequered hall floor, the inlaid clay tiles of a chapel,
    # and the water of a bathhouse with its tiled bottom showing through.
    # Added 2026-12-09 (art version 12), with coats of arms for regions.
    "chequer": dict(
        group="floor", label="Chequered Stone", pattern="chequer",
        stops=[(206, 198, 180), (226, 220, 204), (240, 236, 224)],
        dark=[(58, 56, 58), (72, 70, 72), (88, 86, 88)],
        grout=(120, 112, 100), squares=8,
        grain=[(140, (150, 142, 128), 0.10, 0.4, 1.2), (40, (30, 28, 30), 0.10, 0.4, 1.0)]),
    "encaustic": dict(
        group="floor", label="Encaustic Tiles", pattern="encaustic",
        stops=[(126, 52, 34), (150, 68, 44), (170, 86, 56)],
        inlay=(222, 182, 102), grout=(70, 46, 34), tiles=4,
        grain=[(160, (104, 42, 28), 0.12, 0.4, 1.2), (50, (196, 150, 110), 0.10, 0.5, 1.4)]),
    "bath-water": dict(
        group="water", label="Bath Water", pattern="bathwater",
        stops=[(118, 182, 188), (146, 204, 206), (176, 222, 220)],
        tile=(208, 226, 222), grout=(96, 150, 156), tiles=8,
        grain=[(30, (236, 250, 248), 0.10, 0.6, 1.6)]),
    # The garden and the kitchen: a gravel walk, a lawn mown in stripes, and
    # the unglazed red tiles of a scullery floor. Added 2026-12-10 (art
    # version 13), with the fence, hedge and cliff path kinds.
    "gravel": dict(
        group="floor", label="Garden Gravel", pattern="gravel",
        stops=[(150, 140, 122), (170, 160, 142), (188, 178, 160)],
        pebbles=[(196, 188, 170), (176, 164, 140), (208, 198, 176), (150, 142, 130), (186, 168, 132)],
        density=0.085,
        grain=[(160, (110, 102, 90), 0.16, 0.4, 1.0)]),
    "lawn": dict(
        group="land", label="Striped Lawn", pattern="lawn",
        stops=[(70, 112, 48), (88, 132, 56), (108, 150, 66)],
        stripes=4, blades=[(60, 100, 40), (96, 142, 60), (120, 160, 74), (78, 120, 48)],
        grain=[(16, (236, 232, 206), 0.55, 0.6, 1.1), (10, (232, 206, 84), 0.5, 0.5, 0.9)]),
    "quarry-tiles": dict(
        group="floor", label="Quarry Tiles", pattern="quarry",
        tones=[(150, 70, 46), (164, 82, 52), (138, 62, 42), (176, 96, 62), (128, 58, 40), (158, 88, 58)],
        mortar=(176, 162, 140), tiles=6,
        grain=[(140, (110, 50, 34), 0.12, 0.4, 1.2), (40, (214, 186, 160), 0.10, 0.5, 1.3)]),
    # The harbour: the deck of a timber quay, granite setts laid in fans on
    # the stone one, and the tide line below it. Added 2026-12-11 (art
    # version 14), with paths that block the light.
    "wharf-boards": dict(
        group="floor", label="Wharf Boards", pattern="wharf",
        stops=[(118, 116, 108), (146, 142, 132), (174, 170, 158)],
        gap=[(18, 34, 40), (34, 58, 64)], boards=8, joists=4,
        nail=(58, 50, 46), rust=(140, 84, 46), tar=(40, 34, 30),
        grain=[(120, (100, 98, 92), 0.14, 0.4, 1.1), (30, (120, 140, 96), 0.18, 0.6, 1.6)]),
    "fan-setts": dict(
        group="floor", label="Fan Setts", pattern="fansetts",
        stops=[(120, 118, 114), (146, 142, 136), (172, 168, 160)],
        tones=[(128, 126, 122), (146, 142, 134), (118, 120, 124), (160, 152, 140), (136, 130, 124),
               (150, 148, 150), (124, 116, 108)],
        joint_colour=(74, 70, 64), joint=0.9, fans=4, rows=5,
        grain=[(120, (96, 92, 86), 0.12, 0.4, 1.0), (40, (200, 196, 188), 0.10, 0.5, 1.2)]),
    "kelp-wrack": dict(
        group="land", label="Kelp Wrack", pattern="wrack",
        stops=[(160, 142, 108), (184, 166, 128), (204, 188, 150)],
        weed=[(64, 70, 34), (88, 82, 36), (52, 58, 30), (104, 92, 44)],
        shell=[(232, 226, 212), (220, 200, 180), (206, 206, 214), (236, 220, 196)],
        ripples=5, tangles=16, shells=30,
        grain=[(140, (140, 124, 92), 0.14, 0.4, 1.0)]),
    # Before the walls: the ground a besieging army churns to mud, the same
    # ground under a winter siege, and the floor of a gatehouse after the
    # fire. Added 2026-12-12 (art version 15), with the city wall path kind.
    "churned-mud": dict(
        group="land", label="Churned Mud", pattern="churned",
        stops=[(70, 54, 38), (96, 76, 52), (122, 100, 70)],
        water=[(110, 106, 94), (176, 178, 170)], ruts=2, prints=60,
        grain=[(200, (58, 44, 30), 0.16, 1.0, 2.6), (80, (150, 132, 96), 0.14, 0.8, 2.0)]),
    "trampled-snow": dict(
        group="land", label="Trampled Snow", pattern="slush",
        stops=[(206, 214, 222), (228, 234, 240), (246, 248, 252)],
        mud=[(98, 84, 66), (128, 112, 92)], tracks=9, prints=30,
        grain=[(60, (196, 206, 220), 0.25, 1.5, 4.0), (40, (255, 255, 255), 0.3, 0.6, 1.4)]),
    "charred-boards": dict(
        group="floor", label="Charred Boards", pattern="charred",
        stops=[(70, 50, 36), (104, 74, 50), (136, 100, 68)],
        char=(30, 26, 24), ash=(150, 146, 140), ember=(150, 64, 30), grout=(18, 14, 12),
        boards=6,
        grain=[(90, (170, 166, 160), 0.18, 0.5, 1.6), (40, (20, 16, 14), 0.2, 0.4, 1.1)]),
    # The road to the gate: the matting on a gatehouse guardroom's floor,
    # leaves blown into the ditch below the wall, and the salt pans a
    # caravan crosses to reach it. Added 2026-12-13 (art version 16), with
    # gatehouses in the city wall.
    "rush-matting": dict(
        group="floor", label="Rush Matting", pattern="rushmat",
        tones=[(176, 160, 102), (164, 150, 92), (188, 172, 114), (156, 146, 96), (170, 150, 88)],
        stitch=(120, 104, 66), band=32, strand=8,
        grain=[(120, (120, 104, 64), 0.12, 0.4, 1.0), (30, (214, 200, 150), 0.12, 0.5, 1.2)]),
    "leaf-litter": dict(
        group="land", label="Fallen Leaves", pattern="leaves",
        stops=[(70, 52, 34), (92, 70, 44), (112, 88, 56)],
        leaves=[(178, 104, 40), (150, 70, 34), (196, 150, 56), (122, 84, 46), (166, 128, 60),
                (128, 54, 32), (188, 168, 86)],
        count=1300, twigs=14, twig=(64, 46, 30),
        grain=[(160, (52, 38, 26), 0.18, 0.5, 1.4)]),
    "salt-flat": dict(
        group="land", label="Salt Flat", pattern="saltflat",
        stops=[(206, 204, 196), (224, 222, 214), (240, 238, 232)],
        ridge=(250, 249, 245), crack=(160, 152, 138), brine=(176, 196, 200),
        cells=48, pools=3,
        grain=[(90, (184, 176, 160), 0.14, 0.4, 1.2), (60, (255, 255, 252), 0.2, 0.5, 1.4)]),
    # The churchyard and what lies under it: the grave slabs let into a
    # chapel's floor, the moss over the north side of the yard where the sun
    # never reaches, and the floor of an ossuary or a dragon's lair. Added
    # 2026-12-14 (art version 17), with names along paths.
    "ledger-stones": dict(
        group="floor", label="Ledger Stones", pattern="ledger",
        stops=[(118, 112, 102), (146, 140, 128), (172, 166, 152)],
        grout=(64, 58, 52), incise=(82, 76, 68), brass=(128, 108, 62), rows=5,
        grain=[(140, (96, 90, 80), 0.14, 0.4, 1.3), (40, (200, 196, 184), 0.12, 0.5, 1.2)]),
    "moss": dict(
        group="land", label="Moss", pattern="moss",
        stops=[(44, 60, 30), (62, 82, 40), (84, 106, 52)],
        greens=[(78, 104, 46), (96, 124, 54), (68, 94, 44), (112, 132, 60), (88, 110, 40)],
        stone=(126, 124, 112), cushions=900, stones=5,
        grain=[(900, (140, 164, 80), 0.18, 0.3, 0.8), (500, (34, 46, 24), 0.22, 0.3, 0.9)]),
    "bone-field": dict(
        group="land", label="Scattered Bones", pattern="bones",
        stops=[(104, 92, 74), (124, 110, 88), (142, 128, 104)],
        bone=[(226, 216, 192), (210, 198, 170), (236, 228, 208), (196, 182, 150)],
        long=44, ribs=16, skulls=4, chips=140,
        grain=[(160, (90, 78, 62), 0.16, 0.5, 1.4), (60, (170, 158, 132), 0.14, 0.5, 1.2)]),
    # A mine's workings: the rock of a driven level with the pick marks still
    # in it, the vein the level was driven to follow, and a coal seam. Added
    # 2026-12-15 (art version 18), with the scale bar.
    "hewn-rock": dict(
        group="floor", label="Hewn Rock", pattern="hewn",
        stops=[(84, 76, 68), (112, 102, 92), (138, 128, 116)],
        cut=(62, 54, 48), lip=(170, 160, 146), faces=9, marks=330,
        grain=[(260, (72, 64, 58), 0.16, 0.4, 1.3), (90, (166, 156, 142), 0.12, 0.4, 1.1)]),
    "ore-vein": dict(
        group="floor", label="Ore Vein", pattern="vein",
        stops=[(58, 54, 54), (80, 75, 73), (102, 96, 92)],
        quartz=(196, 188, 176), ore=[(206, 160, 62), (184, 132, 48), (232, 196, 104)],
        veins=3, strings=7,
        grain=[(220, (46, 42, 42), 0.2, 0.4, 1.3), (80, (130, 124, 118), 0.12, 0.4, 1.1)]),
    "coal-seam": dict(
        group="floor", label="Coal Seam", pattern="coal",
        stops=[(26, 25, 28), (40, 39, 43), (58, 57, 62)],
        joint=(14, 13, 15), gloss=(150, 156, 170), cells=11,
        grain=[(160, (12, 12, 14), 0.3, 0.4, 1.4), (70, (110, 112, 122), 0.2, 0.3, 0.8)]),

    # A shipyard: a ship's deck, the floor of the yard that builds her, and the
    # canvas laid out on the loft floor. Added 2026-12-16 (art version 19),
    # with the legend.
    "deck-planks": dict(
        group="floor", label="Ship's Deck", pattern="deck",
        stops=[(168, 140, 102), (190, 164, 124), (208, 186, 148)],
        pitch=(38, 32, 28), peg=(122, 94, 62), strakes=16, butts=4,
        grain=[(150, (110, 84, 56), 0.16, 0.4, 1.2), (70, (232, 216, 184), 0.14, 0.4, 1.2)]),
    "wood-shavings": dict(
        group="floor", label="Wood Shavings", pattern="shavings",
        stops=[(92, 74, 54), (116, 94, 68), (138, 114, 84)],
        chips=[(214, 180, 128), (198, 156, 102), (228, 202, 156), (180, 136, 88)],
        under=(58, 44, 32), dust=(206, 174, 126), curls=210, flakes=520,
        grain=[(260, (222, 194, 148), 0.25, 0.4, 1.2)]),
    "sailcloth": dict(
        group="floor", label="Sailcloth", pattern="sailcloth",
        stops=[(196, 182, 150), (216, 204, 174), (232, 222, 196)],
        seam=(134, 116, 84), stitch=(112, 92, 62), cloths=3,
        grain=[(26, (164, 142, 102), 0.12, 2.0, 6.0)]),
    # Three more countries for a hex crawl, from as high up as the first ones.
    # Added 2026-12-17 (art version 20), with terrain in the legend.
    "savanna": dict(
        group="land", label="Savanna", pattern="savanna",
        stops=[(170, 144, 76), (196, 170, 96), (216, 194, 122)],
        green=(150, 148, 78), earth=(178, 124, 78),
        crowns=[(98, 112, 52), (112, 122, 58), (86, 102, 52)],
        tussocks=420, trees=26,
        blades=[(226, 206, 138), (148, 122, 62), (204, 180, 104)]),
    "mangrove": dict(
        group="land", label="Mangrove Swamp", pattern="mangrove",
        stops=[(38, 72, 70), (58, 94, 86), (88, 118, 98)],
        mud=(104, 92, 66), root=(86, 70, 50),
        crowns=[(46, 88, 52), (62, 104, 58), (38, 78, 56), (78, 114, 62)],
        crowns_n=250),
    "autumn-forest": dict(
        group="land", label="Autumn Forest", pattern="autumn",
        stops=[(82, 56, 32), (106, 72, 38), (126, 88, 46)],
        crowns=[(184, 104, 40), (204, 142, 52), (162, 70, 40), (214, 172, 74),
                (128, 116, 56), (190, 122, 44)],
        crowns_n=680, bare=22, twig=(116, 92, 66)),
    # Three more countries from the hand-off's list, for the long road across
    # a hex crawl. Added 2026-12-18 (art version 21), with routes measured in
    # days.
    "steppe": dict(
        group="land", label="Steppe", pattern="steppe",
        stops=[(150, 146, 98), (174, 168, 116), (196, 188, 136)],
        dry=(198, 178, 120), blades=[(210, 200, 150), (128, 128, 82), (182, 176, 122)],
        strands=4200, shrubs=60, shrub=(96, 100, 64), stones=26, stone=(160, 152, 136)),
    "glacier": dict(
        group="land", label="Glacier", pattern="glacier",
        stops=[(176, 200, 216), (206, 224, 236), (234, 242, 248)],
        crack=(64, 108, 148), lip=(250, 252, 255), moraine=(122, 116, 108),
        crevasses=80),
    "canyon": dict(
        group="land", label="Canyon Country", pattern="canyon",
        stops=[(176, 108, 66), (200, 136, 88), (222, 170, 120)],
        floor=(96, 70, 52), lit=(236, 192, 142), shadow=(90, 48, 34),
        water=(84, 128, 126), scrub=(112, 112, 64)),
    # Three for the day the kitchen came (art version 22): a forest in the
    # cloud from the hand-off's list, the floor a grand kitchen or a guild
    # hall is laid with, and the shore at low tide.
    "cloud-forest": dict(
        group="land", label="Cloud Forest", pattern="cloudforest",
        stops=[(34, 62, 46), (48, 82, 58), (66, 100, 70)],
        crowns=[(52, 96, 62), (62, 110, 70), (44, 86, 64), (74, 116, 78)],
        crowns_n=560, ferns=34, fern=(108, 150, 92), mist=(222, 230, 232)),
    "terrazzo": dict(
        group="floor", label="Terrazzo", pattern="terrazzo",
        stops=[(208, 200, 186), (222, 216, 204), (232, 228, 218)],
        chips=[(246, 244, 238), (150, 146, 140), (176, 96, 70), (96, 120, 100),
               (52, 50, 50), (200, 170, 120), (232, 214, 200)],
        chips_n=2600, strip=(176, 142, 76), strip_lit=(226, 198, 128)),
    "rock-pools": dict(
        group="land", label="Rock Pools", pattern="rockpools",
        stops=[(58, 56, 54), (84, 80, 74), (112, 106, 96)],
        water=(64, 108, 112), deep=(30, 62, 76), sheen=(176, 196, 196),
        weed=[(78, 108, 46), (104, 92, 40), (60, 90, 52)], barnacle=(190, 184, 170)),
    # Three for market day (art version 23): the orchard in blossom from the
    # hand-off's list, the cart track a road becomes off the paved stretch,
    # and the village pond gone green in summer.
    "orchard-blossom": dict(
        group="land", label="Orchard in Blossom", pattern="orchard",
        stops=[(92, 124, 60), (112, 146, 72), (132, 164, 86)],
        rows=4, blossom=[(244, 214, 222), (236, 190, 204), (250, 238, 240), (226, 170, 190)],
        leaf=(96, 128, 66), trunk=(82, 62, 44)),
    "wheel-ruts": dict(
        group="land", label="Rutted Track", pattern="ruts",
        stops=[(118, 94, 66), (140, 114, 82), (160, 134, 98)],
        grass=[(102, 124, 62), (88, 112, 56), (120, 138, 70)], puddle=(84, 92, 92), sky=(170, 184, 188)),
    "duckweed": dict(
        group="water", label="Duckweed Pond", pattern="duckweed",
        stops=[(28, 46, 40), (38, 60, 50), (50, 74, 60)],
        weed=[(118, 160, 60), (136, 174, 70), (100, 142, 52)], sheen=(150, 176, 160)),
    # Three for fair day (art version 24): the green a crowd has walked bare,
    # the sawdust laid in a show ring or a booth, and a lavender field from
    # the country round about.
    "trodden-grass": dict(
        group="land", label="Trodden Grass", pattern="trodden",
        stops=[(78, 108, 52), (96, 126, 60), (116, 142, 72)],
        bare=[(134, 112, 80), (118, 98, 70), (150, 128, 94)], mud=(92, 76, 56),
        litter=[(226, 214, 186), (196, 82, 64), (222, 190, 86)]),
    "sawdust": dict(
        group="floor", label="Sawdust", pattern="sawdust",
        stops=[(196, 164, 116), (214, 184, 136), (230, 204, 158)],
        fleck=[(242, 222, 182), (176, 140, 94), (222, 192, 140)], board=(138, 104, 70)),
    "lavender-field": dict(
        group="land", label="Lavender Field", pattern="lavender",
        stops=[(118, 102, 76), (138, 120, 90), (156, 138, 104)],
        rows=6, bloom=[(124, 92, 178), (146, 112, 204), (104, 78, 158), (172, 144, 220)],
        stem=(104, 120, 98)),
    # Three for the menagerie and the buildings round it (art version 25):
    # a roof of split wooden shingles for a covered bridge or a keeper's hut,
    # the glass roof of a greenhouse or an orangery, and the tanbark laid in
    # a ring or a beast's pen.
    "wood-shingles": dict(
        group="roof", label="Wooden Shingles", pattern="shakes",
        stops=[(92, 80, 66), (118, 104, 86), (142, 128, 108)],
        gap=(40, 32, 26), courses=10, moss=(104, 116, 64)),
    "glasshouse-roof": dict(
        group="roof", label="Glasshouse Roof", pattern="glasshouse",
        stops=[(118, 146, 144), (146, 172, 168), (184, 204, 198)],
        bar=(226, 228, 220), bar_shade=(150, 156, 152), algae=(102, 130, 84), panes=4, rows=6),
    "tanbark": dict(
        group="floor", label="Tanbark", pattern="tanbark",
        stops=[(66, 40, 28), (88, 56, 38), (112, 74, 50)],
        chip=[(126, 84, 56), (98, 62, 40), (144, 102, 70), (74, 46, 32)], fibre=(170, 130, 92)),
    # Three for the wizard's tower and the alchemist's cellar (art version
    # 26): a floor of polished lapis slabs with gilt fillets between them,
    # flagstones with a warding rune cut into some of them, and blighted
    # ground for the country round a tower that has gone wrong.
    "lapis-tiles": dict(
        group="floor", label="Lapis Tiles", pattern="lapis",
        stops=[(22, 36, 98), (36, 58, 140), (64, 92, 176)],
        calcite=(214, 222, 232), pyrite=(232, 196, 92), fillet=(196, 160, 72),
        grout=(18, 20, 34), tiles=4),
    "rune-flags": dict(
        group="floor", label="Rune-cut Flagstones", pattern="runeflags",
        stops=[(78, 82, 88), (98, 102, 108), (122, 126, 130)],
        joint=(38, 40, 44), glow=(126, 214, 222), rows=5, carved=0.35),
    "blight": dict(
        group="land", label="Blighted Ground", pattern="blight",
        stops=[(70, 62, 70), (96, 88, 92), (124, 116, 112)],
        ooze=(150, 176, 66), ooze_dark=(84, 104, 42), stalk=(150, 140, 120)),
    # Three for below decks and the roofs above the quay (art version 27):
    # the foul water that collects in a ship's bilge, a copper roof gone
    # green with weather, and the painted canvas floorcloth laid in a
    # captain's cabin or a merchant's parlour.
    "bilge-water": dict(
        group="water", label="Bilge Water", pattern="bilge",
        stops=[(28, 30, 20), (46, 48, 30), (68, 66, 42)],
        oil=[(120, 84, 150), (70, 140, 150), (170, 150, 70)], scum=(104, 98, 64),
        chip=(118, 86, 52)),
    "copper-roof": dict(
        group="roof", label="Copper Roof", pattern="copperroof",
        stops=[(150, 84, 52), (186, 112, 70), (214, 146, 96)],
        verdigris=(92, 170, 146), verdigris_dark=(62, 128, 110), seams=6, rows=3),
    "floorcloth": dict(
        group="floor", label="Painted Floorcloth", pattern="floorcloth",
        stops=[(34, 46, 58), (52, 66, 80), (70, 84, 98)],
        light=(206, 192, 158), line=(150, 58, 44), canvas=(188, 172, 136), lozenges=4),
    # Three for the bottom of a ship's hold (art version 28): the shingle
    # shovelled in as ballast, the loose dunnage boards laid over the frames
    # to keep the stores out of the wet, and the cable tier where the anchor
    # cable lies flaked down in coils.
    "stone-ballast": dict(
        group="floor", label="Stone Ballast", pattern="ballast",
        stones=[(118, 112, 104), (140, 132, 120), (98, 92, 86), (150, 138, 116),
                (112, 100, 86), (166, 160, 150), (84, 82, 80)],
        gap=(30, 26, 22), wet=(52, 50, 40), cells=11),
    "dunnage": dict(
        group="floor", label="Dunnage Boards", pattern="dunnage",
        stops=[(104, 80, 56), (128, 100, 70), (150, 122, 88)],
        void=(22, 18, 14), frame=(112, 84, 56), tar=(52, 42, 32), frames=4),
    "cable-tier": dict(
        group="floor", label="Cable Tier", pattern="cabletier",
        stops=[(74, 52, 30), (108, 80, 48), (146, 114, 72)],
        floor=(52, 40, 30), seam=(30, 24, 18), coils=2),
    # Three for the rooms the lamps light (art version 29): a basketweave
    # parquet for a library or a hall, flags blackened round a hearth or
    # under a smoking cresset, and dark stone inlaid with brass.
    "basketweave-parquet": dict(
        group="floor", label="Basketweave Parquet", pattern="basketweave",
        stops=[(112, 74, 42), (146, 102, 60), (182, 136, 84)],
        joint=(54, 36, 22), blocks=4, strips=4, sheen=6),
    "soot-flags": dict(
        group="floor", label="Sooty Flagstones", pattern="sootflags",
        stops=[(104, 100, 94), (132, 127, 118), (156, 150, 138)],
        grout=(58, 54, 50), rows=4, slabs=(3, 4),
        soot=(30, 27, 25), joint_below=70, scorches=2, drips=14, wax=(232, 222, 196),
        grain=[(120, (88, 84, 78), 0.12, 0.4, 1.4)]),
    "brass-inlay": dict(
        group="floor", label="Brass-Inlaid Stone", pattern="brassinlay",
        stops=[(26, 28, 32), (44, 46, 52), (92, 94, 100)],
        brass=(184, 142, 62), shine=(246, 220, 150), brass_dark=(110, 80, 34),
        cells=2, line=3.2),
    # Three for a bathhouse (art version 30): slatted duckboards over a wet
    # floor, glazed tiles with the water standing on them, and a hot spring
    # stepping down its own mineral terraces.
    "duckboards": dict(
        group="floor", label="Duckboards", pattern="duckboards",
        stops=[(122, 90, 58), (152, 116, 78), (184, 148, 104)],
        gap=(30, 34, 34), batten=(82, 60, 40), slats=8, fill=0.74, battens=2,
        grain=[(40, (210, 228, 226), 0.18, 0.5, 1.2)]),
    "wet-tiles": dict(
        group="floor", label="Wet Glazed Tiles", pattern="wettiles",
        glazes=[(224, 228, 220), (206, 222, 214), (178, 208, 202), (232, 226, 210)],
        grout=(120, 128, 124), puddle=(150, 186, 190), tiles=8),
    "hot-spring": dict(
        group="water", label="Hot Spring", pattern="hotspring",
        stops=[(46, 136, 150), (98, 184, 186), (168, 214, 204)],
        rim=(236, 226, 200), crust=(214, 178, 120), mat=(196, 128, 60), levels=11,
        grain=[(60, (246, 252, 250), 0.22, 0.5, 1.4)]),
    # Three for a bedchamber (art version 31): a flat-woven kilim laid wall
    # to wall, blue-and-white painted tiles, and an inlaid floor of walnut
    # squares with a compass star in each.
    "kilim": dict(
        group="floor", label="Woven Kilim", pattern="kilim", knots=64,
        palette=[(150, 48, 38), (176, 120, 58), (58, 72, 112), (228, 214, 184), (60, 42, 34), (104, 120, 72)],
        worn=(206, 186, 158)),
    "delft-tiles": dict(
        group="floor", label="Delft Tiles", pattern="delft", tiles=4,
        glaze=(240, 238, 228), glaze_warm=(232, 226, 206), blue=(34, 58, 124), wash=(110, 140, 192),
        grout=(176, 172, 160)),
    "marquetry": dict(
        group="floor", label="Marquetry Floor", pattern="marquetry", squares=2,
        stops=[(78, 50, 32), (104, 70, 44), (132, 94, 60)],
        light=(214, 186, 136), dark=(58, 36, 24), line=(30, 22, 18)),
    # Three for a library and the hills round it (art version 32): a floor of
    # end-grain wood blocks, which is quiet underfoot; a Cosmati pavement of
    # inlaid marble roundels; and a slope of loose scree.
    "end-grain": dict(
        group="floor", label="End-Grain Blocks", pattern="endgrain", rows=6, cols=4,
        stops=[(150, 108, 66), (178, 136, 88), (204, 164, 112)],
        ring=(118, 80, 46), joint=(54, 38, 26)),
    "cosmati": dict(
        group="floor", label="Cosmati Pavement", pattern="cosmati", squares=2,
        marble=(236, 230, 216), porphyry=(132, 40, 44), serpentine=(48, 92, 62),
        gold=(202, 160, 70), joint=(98, 92, 84)),
    "scree": dict(
        group="land", label="Scree", pattern="scree", cells=9,
        stones=[(156, 150, 140), (132, 126, 118), (176, 168, 154), (118, 112, 106), (160, 146, 124)],
        grit=(104, 96, 86), lichen=(170, 176, 118),
        grain=[(240, (70, 64, 58), 0.5, 0.4, 1.0)]),
}


def _wrap_gap(a, b, size):
    """Distance between two positions on a circle of the given size."""
    d = abs(a - b) % size
    return min(d, size - d)


def _shade(rgb, k):
    """Lighten (k > 0) or darken (k < 0) a colour by a fraction."""
    if k >= 0:
        return tuple(int(c + (255 - c) * k) for c in rgb)
    return tuple(int(c * (1.0 + k)) for c in rgb)


def _put(px, i, rgb):
    j = i * 4
    px[j], px[j + 1], px[j + 2], px[j + 3] = rgb[0], rgb[1], rgb[2], 255


def _flagstone(spec, size, rng):
    """Courses of squared slabs, each its own stone, the joints staggered."""
    lo, mid, hi = spec["stops"]
    rows = spec["rows"]
    rh = size / rows
    courses = []
    for _ in range(rows):
        n = rng.randint(*spec["slabs"])
        cuts = sorted(rng.uniform(0, size) for _ in range(n))
        # Slabs narrower than a third of a course read as rubble, not paving.
        while any(_wrap_gap(a, b, size) < rh * 0.55 for a, b in zip(cuts, cuts[1:] + cuts[:1])):
            cuts = sorted(rng.uniform(0, size) for _ in range(n))
        courses.append((cuts, [rng.random() for _ in cuts]))
    tone = fbm(size, 4, 4, rng)
    # A wobble on the joints: a stone edge is dressed by hand, not ruled. The
    # fields wrap, so the wobble does too.
    wx, wy = fbm(size, 6, 2, rng), fbm(size, 6, 2, rng)
    px = bytearray(size * size * 4)
    for y in range(size):
        for x in range(size):
            i = y * size + x
            sx = (x + (wx[i] - 0.5) * 5.0) % size
            sy = (y + (wy[i] - 0.5) * 5.0) % size
            r = int(sy / rh) % rows
            cuts, tones = courses[r]
            k = 0
            while k < len(cuts) and cuts[k] <= sx:
                k += 1
            slab = (k - 1) % len(cuts)
            left = min(_wrap_gap(sx, c, size) for c in cuts)
            top = sy - r * rh
            bottom = rh - top
            edge = min(left, top, bottom)
            if edge < 1.3:
                _put(px, i, spec["grout"])
                continue
            v = clamp(0.5 + (tones[slab] - 0.5) * 0.7 + (tone[i] - 0.5) * 0.9)
            rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            # A worn arris: light along the top of each slab, shadow along the
            # bottom, as if lit from the north like every symbol in the pack.
            if edge < 4.0:
                if top == edge:
                    rgb = _shade(rgb, 0.12 * (1.0 - edge / 4.0))
                elif bottom == edge:
                    rgb = _shade(rgb, -0.22 * (1.0 - edge / 4.0))
                else:
                    rgb = _shade(rgb, -0.10 * (1.0 - edge / 4.0))
            _put(px, i, rgb)
    return px


def _planks(spec, size, rng):
    """Boards laid along x, each sawn to its own length, with grain and nails."""
    lo, mid, hi = spec["stops"]
    n = spec["boards"]
    bh = size / n
    boards = []
    for _ in range(n):
        joints = sorted(rng.uniform(0, size) for _ in range(rng.choice((1, 2, 2))))
        boards.append((joints, rng.random(), rng.uniform(0, 1)))
    tone = fbm(size, 4, 3, rng)
    wave = fbm(size, 8, 3, rng)
    px = bytearray(size * size * 4)
    for y in range(size):
        b = int(y / bh) % n
        joints, t, phase = boards[b]
        yy = y - b * bh
        for x in range(size):
            i = y * size + x
            if yy < 1.0:
                _put(px, i, spec["grout"])
                continue
            near = min(_wrap_gap(x, j, size) for j in joints)
            if near < 0.8:
                _put(px, i, spec["grout"])
                continue
            # Grain runs the length of the board. A sine across it, bent by a
            # wrapping field, keeps the tile seamless in x without any seam
            # work: nothing here depends on x except through the field.
            g = 0.5 + 0.5 * math.sin(2 * math.pi * (yy / bh * 2.2 + phase + (wave[i] - 0.5) * 2.4))
            v = clamp(0.5 + (t - 0.5) * 0.6 + (tone[i] - 0.5) * 0.6 - (g ** 6) * 0.35)
            rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            if yy < 2.2:
                rgb = _shade(rgb, 0.10)
            elif yy > bh - 1.6:
                rgb = _shade(rgb, -0.16)
            _put(px, i, rgb)
    # A nail either side of every joint, where a carpenter would put them.
    for b, (joints, _t, _p) in enumerate(boards):
        cy = b * bh + bh / 2
        for j in joints:
            for dx in (-3.5, 3.5):
                _blob(px, size, j + dx, cy, 1.3, (48, 40, 34), 0.85, 0.3)
    for _ in range(rng.randint(2, 4)):
        b = rng.randrange(n)
        kx, ky = rng.uniform(0, size), b * bh + bh / 2
        _blob(px, size, kx, ky, rng.uniform(2.0, 3.2), (82, 54, 32), 0.7, 0.5)
    return px


def _cobble(spec, size, rng):
    """Rounded setts packed in mortar: a wrapping Worley field, F2 - F1."""
    lo, mid, hi = spec["stops"]
    n = spec["cells"]
    cell = size / n
    pts = [[((cx + rng.uniform(0.2, 0.8)) * cell, (cy + rng.uniform(0.2, 0.8)) * cell, rng.random())
            for cx in range(n)] for cy in range(n)]
    tone = fbm(size, 6, 3, rng)
    px = bytearray(size * size * 4)
    for y in range(size):
        gy = int(y / cell)
        for x in range(size):
            gx = int(x / cell)
            f1 = f2 = 1e9
            near = None
            for oy in (-1, 0, 1):
                for ox in (-1, 0, 1):
                    cx, cy = gx + ox, gy + oy
                    px0, py0, t = pts[cy % n][cx % n]
                    # Shift the point by a whole tile when its cell wrapped,
                    # so distances are measured on the torus.
                    px0 += (cx - cx % n) * cell
                    py0 += (cy - cy % n) * cell
                    d = math.hypot(x - px0, y - py0)
                    if d < f1:
                        f1, f2, near = d, f1, (px0, py0, t)
                    elif d < f2:
                        f2 = d
            i = y * size + x
            edge = (f2 - f1) / 2.0
            if edge < 1.4:
                _put(px, i, spec["grout"])
                continue
            nx, ny, t = near
            v = clamp(0.5 + (t - 0.5) * 0.8 + (tone[i] - 0.5) * 0.5)
            rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            # A dome, lit from the north-west: the side of each stone facing
            # the light is brighter, the far side falls into the joint.
            if f1 > 0.5:
                lit = ((x - nx) * -0.6 + (y - ny) * -0.8) / f1
                rim = clamp(1.0 - edge / 6.0)
                rgb = _shade(rgb, (0.16 if lit > 0 else 0.26) * lit * rim)
            _put(px, i, rgb)
    return px


def _lava(spec, size, rng):
    """Plates of cooled crust floating on a melt that shows through the cracks.

    The same wrapping Worley field as the cobbles, read the other way round:
    the joints are the bright part, and the heat bleeds a little way into the
    crust either side of them."""
    lo, mid, hi = spec["stops"]
    white, orange, red = spec["glow"]
    n = spec["cells"]
    cell = size / n
    pts = [[((cx + rng.uniform(0.15, 0.85)) * cell, (cy + rng.uniform(0.15, 0.85)) * cell, rng.random())
            for cx in range(n)] for cy in range(n)]
    tone = fbm(size, 8, 4, rng)
    heat = fbm(size, 3, 3, rng)
    px = bytearray(size * size * 4)
    for y in range(size):
        gy = int(y / cell)
        for x in range(size):
            gx = int(x / cell)
            f1 = f2 = 1e9
            t = 0.0
            for oy in (-1, 0, 1):
                for ox in (-1, 0, 1):
                    cx, cy = gx + ox, gy + oy
                    px0, py0, tt = pts[cy % n][cx % n]
                    px0 += (cx - cx % n) * cell
                    py0 += (cy - cy % n) * cell
                    d = math.hypot(x - px0, y - py0)
                    if d < f1:
                        f1, f2, t = d, f1, tt
                    elif d < f2:
                        f2 = d
            i = y * size + x
            # The width of a crack varies along it, so the melt does not read
            # as a ruled grid.
            edge = (f2 - f1) / 2.0 - (heat[i] - 0.5) * 4.0
            if edge < 0.9:
                rgb = mix_rgb(white, orange, clamp(edge / 0.9))
            elif edge < 2.2:
                rgb = mix_rgb(orange, red, (edge - 0.9) / 1.3)
            else:
                v = clamp(0.5 + (t - 0.5) * 0.6 + (tone[i] - 0.5) * 0.8)
                rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
                if edge < 5.0:
                    rgb = mix_rgb(rgb, red, 0.45 * (1.0 - (edge - 2.2) / 2.8))
            _put(px, i, rgb)
    return px


def _brick(spec, size, rng):
    """Running bond: courses of bricks, each course set half a brick over."""
    lo, mid, hi = spec["stops"]
    rows, per = spec["rows"], spec["bricks"]
    rh, bw = size / rows, size / per
    # Rows must be even for the half-brick offset to meet itself at the seam.
    tones = [[rng.random() for _ in range(per)] for _ in range(rows)]
    tone = fbm(size, 8, 3, rng)
    px = bytearray(size * size * 4)
    for y in range(size):
        r = int(y / rh) % rows
        top = y - r * rh
        bottom = rh - top
        shift = bw / 2 if r % 2 else 0.0
        for x in range(size):
            i = y * size + x
            sx = (x + shift) % size
            k = int(sx / bw) % per
            left = sx - k * bw
            right = bw - left
            edge = min(top, bottom, left, right)
            if edge < 1.4:
                _put(px, i, spec["grout"])
                continue
            v = clamp(0.5 + (tones[r][k] - 0.5) * 0.9 + (tone[i] - 0.5) * 0.6)
            rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            if edge < 3.0:
                k2 = 1.0 - edge / 3.0
                rgb = _shade(rgb, 0.10 * k2 if edge == top or edge == left else -0.20 * k2)
            _put(px, i, rgb)
    return px


def _carpet(spec, size, rng):
    """A lattice of lozenges in gold thread, a medallion in each, on a dyed
    ground with the weave showing through and the pile worn in places.

    The lattice runs on x + y and x - y at a whole number of repeats to the
    tile, which is what lets a diagonal pattern meet itself at every edge."""
    lo, mid, hi = spec["stops"]
    thread, inlay = spec["thread"], spec["inlay"]
    n = spec["motifs"]
    wear = fbm(size, 4, 4, rng)
    px = bytearray(size * size * 4)
    for y in range(size):
        for x in range(size):
            i = y * size + x
            u = (x + y) * n / size
            v = (x - y) * n / size
            fu, fv = u - math.floor(u), v - math.floor(v)
            # Distance to the lattice lines and to the middle of the lozenge,
            # both in lattice units.
            line = min(fu, 1 - fu, fv, 1 - fv)
            centre = max(abs(fu - 0.5), abs(fv - 0.5))
            weave = 0.06 if (x + y) % 2 else -0.04
            t = clamp(0.5 + weave + (wear[i] - 0.5) * 0.9)
            rgb = mix_rgb(lo, mid, t * 2.0) if t < 0.5 else mix_rgb(mid, hi, (t - 0.5) * 2.0)
            if line < 0.035:
                rgb = thread
            elif line < 0.075:
                rgb = inlay
            elif centre < 0.13:
                rgb = thread if centre > 0.085 or centre < 0.04 else inlay
            elif 0.2 < centre < 0.235:
                rgb = mix_rgb(rgb, thread, 0.55)
            # Where the pile has worn, the colours fade towards the backing.
            if wear[i] > 0.62:
                rgb = mix_rgb(rgb, (150, 118, 92), min(0.45, (wear[i] - 0.62) * 2.2))
            _put(px, i, rgb)
    return px


def _marble(spec, size, rng):
    """A chequer of polished squares, pale and dark, veined right across.

    The veins are one ridged field for the whole tile rather than one per
    square, which is how a floor cut from the same two blocks looks."""
    pale, dark = spec["stops"], spec["dark"]
    n = spec["tiles"]
    cell = size / n
    vein = ridged(size, 3, 5, rng)
    vein = warp(vein, size, fbm(size, 4, 3, rng), fbm(size, 4, 3, rng), size * 0.12)
    cloud = fbm(size, 5, 4, rng)
    px = bytearray(size * size * 4)
    for y in range(size):
        cy = int(y / cell)
        top = y - cy * cell
        for x in range(size):
            cx = int(x / cell)
            left = x - cx * cell
            i = y * size + x
            edge = min(top, cell - top, left, cell - left)
            if edge < 1.0:
                _put(px, i, spec["grout"])
                continue
            lo, mid, hi = pale if (cx + cy) % 2 == 0 else dark
            t = clamp(0.5 + (cloud[i] - 0.5) * 0.8)
            rgb = mix_rgb(lo, mid, t * 2.0) if t < 0.5 else mix_rgb(mid, hi, (t - 0.5) * 2.0)
            k = vein[i] ** 10
            if (cx + cy) % 2 == 0:
                rgb = mix_rgb(rgb, (128, 126, 118), k * 0.75)
            else:
                rgb = mix_rgb(rgb, (196, 204, 196), k * 0.6)
            if edge < 2.5:
                rgb = _shade(rgb, 0.10 if edge in (top, left) else -0.14)
            _put(px, i, rgb)
    return px


def _ashlar(spec, size, rng):
    """Dressed sandstone: courses of differing heights, long blocks with tight
    joints, and the bedding of the stone running through each one.

    A course's height is a share of the tile and the shares add up to it, so
    the courses meet themselves at the seam; the bedding is a sine at a whole
    number of periods for the same reason."""
    lo, mid, hi = spec["stops"]
    rows = rng.randint(*spec["courses"])
    shares = [rng.uniform(0.7, 1.3) for _ in range(rows)]
    total = sum(shares)
    tops, at = [], 0.0
    for sh in shares:
        tops.append(at)
        at += size * sh / total
    tops.append(float(size))
    courses = []
    for r in range(rows):
        rh = tops[r + 1] - tops[r]
        n = rng.randint(*spec["blocks"])
        # Blocks longer than they are high, as far as the tile allows: at a
        # small tile size the longer rule cannot be met at all, and a
        # rejection loop with no way out is a launch that never finishes.
        need = min(rh * 1.2, size / n * 0.6)
        cuts = sorted(rng.uniform(0, size) for _ in range(n))
        tries = 0
        while any(_wrap_gap(a, b, size) < need for a, b in zip(cuts, cuts[1:] + cuts[:1])):
            tries += 1
            if tries > 200:
                start = rng.uniform(0, size)
                cuts = sorted((start + k * size / n) % size for k in range(n))
                break
            cuts = sorted(rng.uniform(0, size) for _ in range(n))
        courses.append((cuts, [rng.random() for _ in cuts], [rng.random() for _ in cuts]))
    tone = fbm(size, 4, 4, rng)
    bend = fbm(size, 4, 3, rng)
    strata = spec["strata"]
    px = bytearray(size * size * 4)
    r = 0
    for y in range(size):
        while y >= tops[r + 1]:
            r += 1
        top = y - tops[r]
        bottom = tops[r + 1] - y
        cuts, tones, phases = courses[r]
        for x in range(size):
            i = y * size + x
            k = 0
            while k < len(cuts) and cuts[k] <= x:
                k += 1
            blk = (k - 1) % len(cuts)
            left = min(_wrap_gap(x, c, size) for c in cuts)
            edge = min(left, top, bottom)
            if edge < 1.1:
                _put(px, i, spec["grout"])
                continue
            # Each block was cut from its own part of the bed, so its layers
            # are its own phase of the same banding.
            band = math.sin(2 * math.pi * (strata * y / size + phases[blk] + (bend[i] - 0.5) * 0.8))
            v = clamp(0.5 + (tones[blk] - 0.5) * 0.6 + (tone[i] - 0.5) * 0.5 + band * 0.2)
            rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            if edge < 3.5:
                k2 = 1.0 - edge / 3.5
                rgb = _shade(rgb, 0.14 * k2 if edge == top else -0.18 * k2)
            _put(px, i, rgb)
    return px


def _line(px, size, x0, y0, x1, y1, rgb, alpha):
    """A one-pixel line composited over the tile, wrapping at its edges."""
    n = int(max(abs(x1 - x0), abs(y1 - y0)) * 1.5) + 1
    for s in range(n + 1):
        t = s / n
        x = int(round(x0 + (x1 - x0) * t)) % size
        y = int(round(y0 + (y1 - y0) * t)) % size
        j = (y * size + x) * 4
        px[j] = int(px[j] + (rgb[0] - px[j]) * alpha)
        px[j + 1] = int(px[j + 1] + (rgb[1] - px[j + 1]) * alpha)
        px[j + 2] = int(px[j + 2] + (rgb[2] - px[j + 2]) * alpha)


def _straw(spec, size, rng):
    """Loose straw on a floor: a bed of it in shadow, then strands laid over
    in no order, each a stalk with a lit side and a shadowed one."""
    lo, mid, hi = spec["stops"]
    field = fbm(size, 6, 4, rng)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 1.4)
        _put(px, i, mix_rgb(lo, mid, v))
    # A loose drift: most strands lie roughly one way, as straw does when it
    # has been forked across a floor, and the rest any way at all.
    drift = rng.uniform(0, math.pi)
    for _ in range(spec["strands"]):
        a = drift + rng.gauss(0, 0.5) if rng.random() < 0.7 else rng.uniform(0, math.pi)
        ln = rng.uniform(7, 22)
        x, y = rng.random() * size, rng.random() * size
        dx, dy = math.cos(a) * ln / 2, math.sin(a) * ln / 2
        nx, ny = -math.sin(a), math.cos(a)
        _line(px, size, x - dx + nx, y - dy + ny, x + dx + nx, y + dy + ny, spec["dark"], 0.35)
        _line(px, size, x - dx, y - dy, x + dx, y + dy,
              hi if rng.random() < 0.5 else spec["light"], rng.uniform(0.55, 0.9))
    return px


def _ice(spec, size, rng):
    """A frozen lake: clear ice over dark water in patches, snow-dust where it
    is white, and cracks that run and fork, each with a pale lip and a dark
    underside where the light catches the break."""
    lo, mid, hi = spec["stops"]
    field = warp(fbm(size, 3, 5, rng), size, fbm(size, 6, 3, rng), fbm(size, 6, 3, rng), size * 0.05)
    clear = fbm(size, 2, 3, rng)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 1.8)
        rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
        if clear[i] < 0.42:
            rgb = mix_rgb(rgb, spec["deep"], min(0.6, (0.42 - clear[i]) * 4.0))
        _put(px, i, rgb)
    for _ in range(spec["cracks"]):
        x, y = rng.random() * size, rng.random() * size
        a = rng.uniform(0, math.pi * 2)
        stack = [(x, y, a, rng.randint(6, 14))]
        while stack:
            x, y, a, steps = stack.pop()
            for _ in range(steps):
                a += rng.gauss(0, 0.35)
                ln = rng.uniform(4, 9)
                x1, y1 = x + math.cos(a) * ln, y + math.sin(a) * ln
                _line(px, size, x, y, x1, y1, spec["deep"], 0.7)
                _line(px, size, x - 1, y - 1, x1 - 1, y1 - 1, spec["crack"], 0.8)
                if rng.random() < 0.12 and len(stack) < 6:
                    stack.append((x1, y1, a + rng.choice((-1, 1)) * rng.uniform(0.6, 1.2), rng.randint(2, 6)))
                x, y = x1, y1
    return px


def _mosaic(spec, size, rng):
    """Tesserae: small squares each set by hand, laid in a pattern of nested
    lozenges with a cross through each. The tile is a whole number of motifs
    in both directions, so the pattern runs on across a seam."""
    lo, mid, hi = spec["stops"]
    n = 32 if size >= 256 else 16 if size >= 128 else 8
    ts = size / n
    period = n // 2
    inks = spec["inks"]
    cells = {}
    for j in range(n):
        for i in range(n):
            u, v = i % period, j % period
            c = period / 2.0 - 0.5
            ring = int(abs(u - c) + abs(v - c))
            outer = period // 2 - 1
            if ring == 0 or ring == outer:
                rgb = inks[1]
            elif ring in (1, 3) and period >= 8:
                rgb = inks[0]
            elif (u == 0 or v == 0) and period >= 8:
                rgb = inks[2]
            else:
                rgb = mix_rgb(lo, hi, rng.random() * 0.8 + 0.1)
            # No two stones are quite the same colour.
            cells[(i, j)] = _shade(rgb, rng.uniform(-0.08, 0.08))
    px = bytearray(size * size * 4)
    gap = max(0.6, ts * 0.12)
    for y in range(size):
        j = int(y / ts) % n
        fy = y - j * ts
        for x in range(size):
            i = int(x / ts) % n
            fx = x - i * ts
            k = y * size + x
            edge = min(fx, fy, ts - 1 - fx, ts - 1 - fy)
            if edge < gap - 0.5:
                _put(px, k, spec["grout"])
                continue
            rgb = cells[(i, j)]
            # Each tessera is a little domed: lit along its top, shadowed below.
            if fy < 1.5:
                rgb = _shade(rgb, 0.08)
            elif ts - 1 - fy < 1.5:
                rgb = _shade(rgb, -0.12)
            _put(px, k, rgb)
    return px


def _shingle(spec, size, rng):
    """A pebble beach: a bed of grit, then rounded stones laid over it largest
    first, each lit from the north-west with a shadow on the far side."""
    lo, mid, hi = spec["stops"]
    field = fbm(size, 5, 4, rng)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        _put(px, i, mix_rgb(lo, mid, clamp(0.5 + (field[i] - 0.5) * 1.4)))
    scale = size / 256.0
    stones = []
    for _ in range(int(spec["pebbles"] * scale * scale) + 8):
        r = rng.uniform(3.0, 9.5) * max(0.5, scale)
        stones.append((r, rng.random() * size, rng.random() * size,
                       rng.uniform(0.55, 1.0), rng.uniform(0, math.pi), rng.choice(spec["stones"])))
    stones.sort(key=lambda s: -s[0])
    for r, cx, cy, flat, ang, rgb in stones:
        ca, sa = math.cos(ang), math.sin(ang)
        ext = int(r) + 3
        # The shadow goes down whole before the stone, or a stone shades
        # stripes into itself.
        for shadow in (True, False):
            ox = oy = 1.6 if shadow else 0.0
            for dy in range(-ext, ext + 1):
                for dx in range(-ext, ext + 1):
                    sx, sy = dx - ox, dy - oy
                    u = (sx * ca + sy * sa) / r
                    v = (-sx * sa + sy * ca) / (r * flat)
                    d = u * u + v * v
                    if d > 1.0:
                        continue
                    j = ((int(cy + dy) % size) * size + (int(cx + dx) % size)) * 4
                    if shadow:
                        px[j] = int(px[j] * 0.8); px[j + 1] = int(px[j + 1] * 0.8); px[j + 2] = int(px[j + 2] * 0.8)
                        continue
                    light = clamp(0.55 - (sx + sy) / (r * 2.6) + (1.0 - d) * 0.25)
                    c = _shade(rgb, (light - 0.55) * 0.6)
                    if d > 0.8:
                        c = _shade(c, -0.16)
                    px[j], px[j + 1], px[j + 2] = c
    return px


def _reef(spec, size, rng):
    """A reef seen through clear water: sand in the gaps, heads of coral in
    clumps, each clump in one colour broken into knobs, and the deep blue
    where the reef drops away."""
    lo, mid, hi = spec["stops"]
    depth = warp(fbm(size, 3, 5, rng), size, fbm(size, 6, 3, rng), fbm(size, 6, 3, rng), size * 0.04)
    knobs = ridged(size, 20, 3, rng)
    coral = spec["coral"]
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (depth[i] - 0.5) * 1.6)
        rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
        if 0.56 < v < 0.8:
            rgb = mix_rgb(rgb, spec["sand"], min(0.55, (v - 0.56) * 3.0))
        _put(px, i, rgb)
    # Heads of coral in clusters, each head one colour broken into knobs,
    # with a darker rim where it stands off the sand. Seen through the water,
    # so none quite reaches its own colour.
    scale = size / 256.0
    for _ in range(max(3, int(16 * scale * scale))):
        gx, gy = rng.random() * size, rng.random() * size
        spread = rng.uniform(7, 16) * scale
        for _ in range(rng.randint(8, 18)):
            cx, cy = gx + rng.gauss(0, spread), gy + rng.gauss(0, spread)
            r = rng.uniform(3.5, 10.0) * max(0.5, scale)
            base = rng.choice(coral)
            # A head is lumpy, not a disc: its edge rises and falls round it.
            lobes, phase = rng.randint(3, 7), rng.uniform(0, math.pi * 2)
            ext = int(r * 1.3) + 1
            for dy in range(-ext, ext + 1):
                for dx in range(-ext, ext + 1):
                    a = math.atan2(dy, dx)
                    edge = r * (0.82 + 0.2 * math.sin(lobes * a + phase) + 0.08 * math.sin(2.7 * lobes * a))
                    d = math.hypot(dx, dy) / edge
                    if d > 1.0:
                        continue
                    k = (int(cy + dy) % size) * size + (int(cx + dx) % size)
                    col = _shade(base, (knobs[k] - 0.5) * 1.3 - (dx + dy) / (r * 5.0))
                    if d > 0.8:
                        col = _shade(col, -0.3)
                    j = k * 4
                    t = 0.7
                    px[j] = int(px[j] + (col[0] - px[j]) * t)
                    px[j + 1] = int(px[j + 1] + (col[1] - px[j + 1]) * t)
                    px[j + 2] = int(px[j + 2] + (col[2] - px[j + 2]) * t)
    return px


def _vineyard(spec, size, rng):
    """Rows of vines across bare earth, seen from above: a trodden strip
    between each row, a post every so often, and the leaves as overlapping
    clumps with a bunch of grapes showing here and there. A whole number of
    rows to the tile, so the rows run on across the seam."""
    lo, mid, hi = spec["stops"]
    field = fbm(size, 6, 4, rng)
    px = bytearray(size * size * 4)
    rows = spec["rows"]
    pitch = size / rows
    for y in range(size):
        # The wheel ruts between the rows are paler and smoother.
        f = (y % pitch) / pitch
        rut = 0.5 + 0.5 * math.cos((f - 0.5) * 2 * math.pi)
        for x in range(size):
            i = y * size + x
            v = clamp(0.35 + (field[i] - 0.5) * 0.9 + rut * 0.3)
            _put(px, i, mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0))
    scale = size / 256.0
    r0 = pitch * 0.30
    for row in range(rows):
        cy = row * pitch
        # A post at a fixed spacing that divides the tile, so they stay put.
        step = size / max(2, int(4 * scale) or 2)
        for k in range(int(size / step)):
            _blob(px, size, k * step + step * 0.5, cy, max(1.2, 1.8 * scale), spec["post"], 0.9, 0.2)
        x = 0.0
        while x < size:
            r = r0 * rng.uniform(0.75, 1.15)
            yy = cy + rng.uniform(-0.12, 0.12) * pitch
            leaf = rng.choice(spec["leaves"])
            # Shadow first, south-east, then the clump, then a lit edge.
            _blob(px, size, x + r * 0.25, yy + r * 0.3, r, _shade(leaf, -0.45), 0.5, 0.6)
            _blob(px, size, x, yy, r, leaf, 0.9, 0.45)
            _blob(px, size, x - r * 0.3, yy - r * 0.3, r * 0.45, _shade(leaf, 0.22), 0.6, 0.7)
            if rng.random() < 0.18:
                g = rng.choice(spec["grapes"])
                gx, gy = x + rng.uniform(-r, r) * 0.5, yy + r * 0.45
                for _ in range(5):
                    _blob(px, size, gx + rng.uniform(-1.4, 1.4) * scale, gy + rng.uniform(-1, 2) * scale,
                          max(0.9, 1.3 * scale), g, 0.95, 0.3)
            x += r * rng.uniform(0.7, 1.0)
    return px


def _wheat(spec, size, rng):
    """Standing wheat from above: a gold ground that the wind has combed into
    bands, a dense stubble of short stalks all leaning the same way, pale ears
    on their tips, and a poppy or two. The bands run at whole-number wave
    counts, as the dunes do, so they meet across the seam."""
    lo, mid, hi = spec["stops"]
    field = warp(fbm(size, 5, 4, rng), size, fbm(size, 6, 3, rng), fbm(size, 6, 3, rng), size * 0.05)
    kx, ky = spec["waves"]
    px = bytearray(size * size * 4)
    for y in range(size):
        for x in range(size):
            i = y * size + x
            u = (kx * x + ky * y) / size
            band = 0.5 + 0.5 * math.sin(2 * math.pi * (u + (field[i] - 0.5) * 0.7))
            v = clamp(field[i] * 0.4 + band * 0.6)
            _put(px, i, mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0))
    scale = size / 256.0
    lean = rng.uniform(-0.5, -0.3)
    for _ in range(int(spec["stalks"] * scale * scale)):
        x, y = rng.random() * size, rng.random() * size
        ln = rng.uniform(3.0, 6.0) * max(0.6, scale)
        a = lean + rng.uniform(-0.25, 0.25)
        x1, y1 = x + math.sin(a) * ln, y - math.cos(a) * ln
        _line(px, size, x, y, x1, y1, spec["stalk"], 0.45)
        _line(px, size, x1, y1, x1 + math.sin(a), y1 - math.cos(a), spec["ear"], 0.6)
    for _ in range(max(1, int(6 * scale * scale))):
        cx, cy = rng.random() * size, rng.random() * size
        _blob(px, size, cx, cy, 1.8 * max(0.7, scale), spec["poppy"], 0.9, 0.3)
    return px


def _earth(spec, size, rng):
    """A beaten earth floor: brown clay, darker where feet have worn it, a
    few small stones trodden in and wisps of straw blown across it."""
    lo, mid, hi = spec["stops"]
    field = warp(fbm(size, 4, 5, rng), size, fbm(size, 8, 3, rng), fbm(size, 8, 3, rng), size * 0.05)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 1.5)
        _put(px, i, mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0))
    scale = size / 256.0
    for _ in range(max(2, int(7 * scale * scale))):
        _blob(px, size, rng.random() * size, rng.random() * size,
              rng.uniform(18, 40) * scale, spec["worn"], 0.28, 0.9)
    for _ in range(int(90 * scale * scale)):
        cx, cy = rng.random() * size, rng.random() * size
        r = rng.uniform(0.8, 2.2) * max(0.6, scale)
        _blob(px, size, cx + 0.6, cy + 0.6, r, _shade(spec["worn"], -0.3), 0.5, 0.4)
        _blob(px, size, cx, cy, r, _shade(spec["stone"], rng.uniform(-0.15, 0.1)), 0.85, 0.35)
    for _ in range(int(40 * scale * scale)):
        x, y = rng.random() * size, rng.random() * size
        a = rng.uniform(0, math.pi)
        ln = rng.uniform(4, 10) * max(0.6, scale)
        _line(px, size, x, y, x + math.cos(a) * ln, y + math.sin(a) * ln, spec["straw"], 0.55)
    return px


def _riverbed(spec, size, rng):
    """A stream over a stony bed, seen through clear water: the stones laid
    largest first and then washed over by the water's own colour, so they
    sit under it rather than on it, and pale lines of moving light running
    across the current at whole-number wave counts, as the dunes do."""
    lo, mid, hi = spec["stops"]
    field = fbm(size, 5, 4, rng)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        _put(px, i, mix_rgb(lo, mid, clamp(0.5 + (field[i] - 0.5) * 1.4)))
    scale = size / 256.0
    stones = []
    for _ in range(int(spec["pebbles"] * scale * scale) + 6):
        r = rng.uniform(2.5, 8.5) * max(0.5, scale)
        stones.append((r, rng.random() * size, rng.random() * size, rng.uniform(0.6, 1.0),
                       rng.uniform(0, math.pi), rng.choice(spec["stones"])))
    stones.sort(key=lambda st: -st[0])
    for r, cx, cy, flat, ang, rgb in stones:
        ca, sa = math.cos(ang), math.sin(ang)
        ext = int(r) + 2
        for dy in range(-ext, ext + 1):
            for dx in range(-ext, ext + 1):
                u = (dx * ca + dy * sa) / r
                v = (-dx * sa + dy * ca) / (r * flat)
                d = u * u + v * v
                if d > 1.0:
                    continue
                j = ((int(cy + dy) % size) * size + (int(cx + dx) % size)) * 4
                c = _shade(rgb, clamp(0.5 - (dx + dy) / (r * 3.0)) * 0.4 - 0.2)
                if d > 0.78:
                    c = _shade(c, -0.18)
                px[j], px[j + 1], px[j + 2] = c
    # The water over all of it, deeper where the field is low.
    tint = spec["tint"]
    for i in range(size * size):
        j = i * 4
        a = 0.3 + (0.5 - field[i]) * 0.6
        px[j] = int(px[j] + (tint[0] - px[j]) * a)
        px[j + 1] = int(px[j + 1] + (tint[1] - px[j + 1]) * a)
        px[j + 2] = int(px[j + 2] + (tint[2] - px[j + 2]) * a)
    kx, ky = spec["waves"]
    warpf = fbm(size, 4, 3, rng)
    glint = spec["glint"]
    for y in range(size):
        for x in range(size):
            i = y * size + x
            u = (kx * x + ky * y) / size + (warpf[i] - 0.5) * 0.5
            ph = (u * 3) % 1.0
            if ph < 0.18:
                a = math.sin(ph / 0.18 * math.pi) * 0.22 * clamp((field[i] - 0.25) * 2)
                j = i * 4
                px[j] = int(px[j] + (glint[0] - px[j]) * a)
                px[j + 1] = int(px[j + 1] + (glint[1] - px[j + 1]) * a)
                px[j + 2] = int(px[j + 2] + (glint[2] - px[j + 2]) * a)
    return px


def _mudflat(spec, size, rng):
    """Wet mud at low water: grey-brown and smooth, shallow pools left in the
    hollows holding a little sky, and creeks that wander across it. The creeks
    are random walks on the torus, so they cross the seam and carry on."""
    lo, mid, hi = spec["stops"]
    field = warp(fbm(size, 6, 5, rng), size, fbm(size, 6, 3, rng), fbm(size, 6, 3, rng), size * 0.06)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 1.6)
        _put(px, i, mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0))
    # Pools where the mud is lowest: a soft edge, the sky caught in the middle.
    pool, sky = spec["pool"], spec["sky"]
    for i in range(size * size):
        f = field[i]
        if f < 0.38:
            a = clamp((0.38 - f) / 0.06) * 0.7
            c = mix_rgb(pool, sky, clamp((0.34 - f) / 0.1))
            j = i * 4
            px[j] = int(px[j] + (c[0] - px[j]) * a)
            px[j + 1] = int(px[j + 1] + (c[1] - px[j + 1]) * a)
            px[j + 2] = int(px[j + 2] + (c[2] - px[j + 2]) * a)
    scale = size / 256.0
    for _ in range(spec["channels"]):
        x, y = rng.random() * size, rng.random() * size
        a = rng.uniform(0, math.pi * 2)
        width = rng.uniform(1.2, 2.6) * max(0.6, scale)
        for _ in range(int(size * 1.2)):
            a += rng.gauss(0, 0.07)
            nx, ny = x + math.cos(a) * 1.5, y + math.sin(a) * 1.5
            _blob(px, size, nx - 0.7, ny - 0.7, width + 1.0, spec["sky"], 0.10, 0.8)
            _blob(px, size, nx, ny, width, spec["channel"], 0.32, 0.6)
            x, y = nx, ny
            if rng.random() < 0.01:
                width = max(0.8, width * 0.8)
    for _ in range(int(30 * scale * scale)):
        cx, cy = rng.random() * size, rng.random() * size
        _blob(px, size, cx, cy, 0.9 * max(0.6, scale), spec["sky"], 0.7, 0.2)
    return px


def _reeds(spec, size, rng):
    """A reed bed from above: dark water showing between the stands, and the
    stands themselves as clumps of blades fanning out from a root, each
    blade a short stroke with a lit side, and here and there a brown seed
    head on its tip. Most of them lean with the wind."""
    lo, mid, hi = spec["stops"]
    field = fbm(size, 5, 4, rng)
    px = bytearray(size * size * 4)
    water = spec["water"]
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 1.5)
        c = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
        if field[i] < 0.38:
            c = mix_rgb(c, water, clamp((0.38 - field[i]) / 0.06) * 0.8)
        _put(px, i, c)
    scale = size / 256.0
    lean = rng.uniform(0, math.pi * 2)
    for _ in range(int(spec["clumps"] * scale * scale) + 4):
        cx, cy = rng.random() * size, rng.random() * size
        i = (int(cy) % size) * size + int(cx) % size
        if field[i] < 0.36:
            continue
        _blob(px, size, cx + 1.5, cy + 1.5, 6 * max(0.6, scale), _shade(lo, -0.35), 0.35, 0.8)
        for _ in range(rng.randint(12, 20)):
            a = lean + rng.gauss(0, 0.6)
            ln = rng.uniform(8, 18) * max(0.6, scale)
            x1, y1 = cx + math.cos(a) * ln, cy + math.sin(a) * ln
            blade = rng.choice(spec["blade"])
            _line(px, size, cx + 0.7, cy + 0.7, x1 + 0.7, y1 + 0.7, _shade(blade, -0.4), 0.4)
            _line(px, size, cx, cy, x1, y1, blade, 0.85)
            if rng.random() < 0.12:
                _blob(px, size, x1, y1, 1.3 * max(0.7, scale), spec["head"], 0.9, 0.3)
    return px


def _thatch(spec, size, rng):
    """Reed thatch laid in courses: each course a band of strands running down
    the slope, lit along the top where the course above lets it show and in
    shadow at the bottom where it overhangs the next. Strands wrap, so a
    course carries on across the seam; moss gathers in the shaded hollows."""
    lo, mid, hi = spec["stops"]
    courses = spec["courses"]
    ch = size / courses
    tone = fbm(size, 6, 4, rng)
    px = bytearray(size * size * 4)
    # Courses start half a course down, so the seam falls across the middle
    # of one rather than on a lip, where the tile is least alike row to row.
    off = ch / 2
    for y in range(size):
        # 0 at the top of a course, 1 at its overhanging lip.
        t = ((y + off) % ch) / ch
        shade = 0.12 - t * 0.38 if t > 0.55 else 0.12 - t * 0.12
        for x in range(size):
            i = y * size + x
            v = clamp(0.5 + (tone[i] - 0.5) * 1.3)
            c = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            _put(px, i, _shade(c, shade))
    scale = size / 256.0
    for k in range(courses):
        y0 = k * ch - off
        for _ in range(int(900 * scale)):
            x = rng.random() * size
            ys = y0 + rng.uniform(-ch * 0.15, ch * 0.5)
            ln = rng.uniform(ch * 0.45, ch * 0.9)
            lean = rng.gauss(0, 0.12) * ln
            col = spec["light"] if rng.random() < 0.45 else spec["dark"]
            _line(px, size, x, ys, x + lean, ys + ln, col, rng.uniform(0.18, 0.4))
        # The lip of the course: a dark ragged line where the straw ends.
        for x in range(size):
            yy = y0 + ch - 1 + int(round(math.sin(x * 0.9 + k) * 0.8 + rng.uniform(-0.6, 0.6)))
            j = ((int(yy) % size) * size + x) * 4
            px[j], px[j + 1], px[j + 2] = _shade((px[j], px[j + 1], px[j + 2]), -0.35)
    moss = fbm(size, 4, 3, rng)
    for i in range(size * size):
        y = i // size
        t = ((y + off) % ch) / ch
        if moss[i] > 0.64 and t > 0.45:
            a = clamp((moss[i] - 0.64) / 0.12) * 0.35 * (t - 0.45) / 0.55
            j = i * 4
            m = spec["moss"]
            px[j] = int(px[j] + (m[0] - px[j]) * a)
            px[j + 1] = int(px[j + 1] + (m[1] - px[j + 1]) * a)
            px[j + 2] = int(px[j + 2] + (m[2] - px[j + 2]) * a)
    return px


def _slates(spec, size, rng):
    """Slates in staggered courses, each a little different in colour, each
    throwing a thin shadow along its lower edge onto the course beneath. Here
    and there one is a replacement, paler than its neighbours, and lichen has
    taken a few in the shape lichen grows: round, and paler at the rim."""
    lo, mid, hi = spec["stops"]
    courses, per = spec["courses"], spec["slates"]
    ch, sw = size / courses, size / per
    tones = [[rng.random() for _ in range(per)] for _ in range(courses)]
    # Even courses only, or the half-slate offset would not meet at the seam.
    tone = fbm(size, 8, 3, rng)
    joint = spec["joint"]
    px = bytearray(size * size * 4)
    for y in range(size):
        r = int(y / ch) % courses
        top = y - r * ch
        shift = sw / 2 if r % 2 else 0.0
        for x in range(size):
            i = y * size + x
            u = (x + shift) % size
            k = int(u / sw) % per
            left = u - k * sw
            v = tones[r][k]
            c = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            if v > 0.93:
                c = _shade(c, 0.22)
            c = _shade(c, (tone[i] - 0.5) * 0.25)
            # The lower edge overlaps the course below: dark under it, lit on it.
            if top > ch - 2.2:
                c = joint
            elif top < 2.5:
                c = _shade(c, -0.3)
            elif top > ch - 5:
                c = _shade(c, 0.1)
            if left < 1.0 and top < ch - 2:
                c = mix_rgb(c, joint, 0.75)
            _put(px, i, c)
    scale = size / 256.0
    for _ in range(int(9 * scale * scale) + 2):
        cx, cy, r = rng.random() * size, rng.random() * size, rng.uniform(4, 9) * max(0.6, scale)
        _blob(px, size, cx, cy, r, spec["lichen"], 0.45, 0.7)
        _blob(px, size, cx, cy, r * 0.55, _shade(spec["lichen"], -0.2), 0.35, 0.6)
    return px


def _pantiles(spec, size, rng):
    """Clay pantiles: S-curved tiles side by side, so the roof reads as
    ridges and troughs running down it, the courses overlapping at a lip that
    casts a shadow. The light falls from the left across the curve. Tiles
    vary in their firing, and lichen sits in the troughs."""
    lo, mid, hi = spec["stops"]
    courses, per = spec["courses"], spec["tiles"]
    ch, tw = size / courses, size / per
    tones = [[rng.random() for _ in range(per)] for _ in range(courses)]
    tone = fbm(size, 6, 3, rng)
    px = bytearray(size * size * 4)
    for y in range(size):
        r = int(y / ch) % courses
        top = y - r * ch
        for x in range(size):
            i = y * size + x
            # Half a tile over, so the seam falls across the middle of a tile
            # rather than on a joint between two differently fired ones.
            xs = (x + tw / 2) % size
            k = int(xs / tw) % per
            u = (xs - k * tw) / tw
            # One wave per tile: the crest catches the light on its left face.
            curve = math.sin(u * 2 * math.pi)
            v = tones[r][k]
            c = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            c = _shade(c, curve * 0.22 + (tone[i] - 0.5) * 0.2)
            # The lip follows the tile's own curve, so each course ends in a
            # row of scallops rather than a ruled line.
            lip = ch - 3 - max(0.0, curve) * 3.5
            if top > lip:
                c = mix_rgb(c, spec["shadow"], min(0.85, 0.5 + (top - lip) * 0.12))
            elif top < 3:
                c = _shade(c, 0.12)
            _put(px, i, c)
    # Lichen in the troughs, where the rain runs and the sun reaches least.
    scale = size / 256.0
    for _ in range(int(18 * scale * scale) + 2):
        k, r = rng.randrange(per), rng.randrange(courses)
        cx = (k + 0.25) * tw
        cy = r * ch + rng.uniform(0.2, 0.7) * ch
        rad = rng.uniform(2.0, 4.5) * max(0.6, scale)
        _blob(px, size, cx, cy, rad, spec["lichen"], 0.5, 0.6)
        _blob(px, size, cx + rad * 0.3, cy, rad * 0.5, _shade(spec["lichen"], -0.25), 0.35, 0.6)
    return px


def _herringbone(spec, size, rng):
    """Parquet blocks in herringbone, square to the tile: each block twice as
    long as it is wide, alternately along x and along y, stepping
    diagonally. The pattern repeats every four block widths both ways, so
    the tile holds a whole number of repeats and the seam falls on a joint.

    Seen as a lattice: a horizontal block H = [0,2]x[0,1] and a vertical one
    V = [2,3]x[-1,1] (in block widths), repeated by (1,1) and (2,-2)."""
    lo, mid, hi = spec["stops"]
    reps = spec["repeats"]
    u = size / (4.0 * reps)
    per = 2 * reps          # the tile is 2*reps steps of (1,1) along each axis
    tones = {}
    tone = fbm(size, 4, 3, rng)
    wave = fbm(size, 8, 3, rng)
    px = bytearray(size * size * 4)

    def block(x, y):
        s, d = x + y, x - y
        k0 = int(math.floor(s / 2.0))
        m0 = int(math.floor(d / 4.0))
        for k in (k0 - 2, k0 - 1, k0):
            for m in (m0 - 1, m0, m0 + 1):
                rx = x - k - 2 * m
                ry = y - k + 2 * m
                if 0 <= rx < 2 and 0 <= ry < 1:
                    return k, m, 0, rx, ry
                if 2 <= rx < 3 and -1 <= ry < 1:
                    return k, m, 1, rx - 2, ry + 1
        return None

    for y in range(size):
        for x in range(size):
            i = y * size + x
            b = block((x + 0.5) / u, (y + 0.5) / u)
            if b is None:
                _put(px, i, spec["grout"])
                continue
            k, m, vert, rx, ry = b
            # Which block this is once the tile's own repeats are folded away,
            # so a block cut by the seam gets the same tone on both sides.
            q = k // per
            key = (k - per * q, (m - reps * q) % per, vert)
            if key not in tones:
                tones[key] = (rng.random(), rng.random())
            t, phase = tones[key]
            along, across = (ry, rx / 2.0) if vert else (rx / 2.0, ry)
            # Distance to the block's edge, in pixels: the joint and the bevel.
            ex = min(rx, (1.0 if vert else 2.0) - rx) * u
            ey = min(ry, (2.0 if vert else 1.0) - ry) * u
            edge = min(ex, ey)
            if edge < 0.8:
                _put(px, i, spec["grout"])
                continue
            g = 0.5 + 0.5 * math.sin(2 * math.pi * (across * 2.6 + phase + (wave[i] - 0.5) * 1.8))
            v = clamp(0.5 + (t - 0.5) * 0.75 + (tone[i] - 0.5) * 0.45 - (g ** 6) * 0.3)
            rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            if edge < 2.2:
                rgb = _shade(rgb, -0.14 * (1.0 - edge / 2.2))
            _put(px, i, rgb)
    return px


def _hextiles(spec, size, rng):
    """Flat-topped hexagonal tiles in a thin mortar. A regular hexagon will
    not repeat on a square, so the rows are squeezed by about one per cent:
    eight columns and seven rows to the tile, invisible on the floor and
    exactly seamless."""
    lo, mid, hi = spec["stops"]
    cols, rows = spec["cols"], spec["rows"]
    s = size / (1.5 * cols)                 # circumradius, across the columns
    h = size / rows                         # one row, centre to centre
    squash = (math.sqrt(3) * s) / h
    apothem = math.sqrt(3) / 2 * s
    tone = fbm(size, 4, 3, rng)
    tones = {}
    px = bytearray(size * size * 4)
    for y in range(size):
        for x in range(size):
            i = y * size + x
            fx, fy = x + 0.5, (y + 0.5) * squash
            fq = (2.0 / 3.0 * fx) / s
            fr = (-1.0 / 3.0 * fx + math.sqrt(3) / 3.0 * fy) / s
            fs = -fq - fr
            q, r, t = round(fq), round(fr), round(fs)
            dq, dr, ds = abs(q - fq), abs(r - fr), abs(t - fs)
            if dq > dr and dq > ds:
                q = -r - t
            elif dr > ds:
                r = -q - t
            cx = 1.5 * s * q
            cy = math.sqrt(3) * s * (r + q / 2.0)
            dx, dy = fx - cx, fy - cy
            n = max(abs(dy), abs(math.sqrt(3) / 2 * dx + dy / 2), abs(math.sqrt(3) / 2 * dx - dy / 2))
            edge = (apothem - n) / squash
            if edge < 1.1:
                _put(px, i, spec["grout"])
                continue
            # The tile's identity with the tile's own repeats folded away:
            # eight columns across, and a step of eight columns is four rows.
            qq = q % cols
            rr = (r + (q - qq) // 2) % rows
            key = (qq, rr)
            if key not in tones:
                tones[key] = (rng.random(), rng.random() < spec["odd"])
            t0, odd = tones[key]
            v = clamp(0.5 + (t0 - 0.5) * 0.8 + (tone[i] - 0.5) * 0.5)
            rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            if odd:
                rgb = mix_rgb(rgb, spec["odd_rgb"], 0.55)
            # Worn in the middle, where the feet go, and darker at the arris.
            if edge < 3.0:
                rgb = _shade(rgb, -0.18 * (1.0 - edge / 3.0))
            elif n < apothem * 0.45:
                rgb = _shade(rgb, 0.05)
            _put(px, i, rgb)
    return px


def _cinders(spec, size, rng):
    """A smithy's floor: earth trodden black with soot, grey ash drifted into
    the low places, lumps of clinker, and the odd ember still alight."""
    lo, mid, hi = spec["stops"]
    field = warp(fbm(size, 8, 4, rng), size, fbm(size, 8, 3, rng), fbm(size, 8, 3, rng), size * 0.05)
    ash = fbm(size, 4, 3, rng)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = field[i]
        rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
        a = clamp((ash[i] - 0.56) * 2.5)
        if a > 0:
            rgb = mix_rgb(rgb, spec["ash"], a * 0.42)
        j = i * 4
        px[j], px[j + 1], px[j + 2], px[j + 3] = rgb[0], rgb[1], rgb[2], 255
    for _ in range(spec["clinker"]):
        cx, cy, r = rng.random() * size, rng.random() * size, rng.uniform(1.6, 3.8)
        _blob(px, size, cx + 0.8, cy + 1.0, r, (14, 12, 11), 0.55, 0.5)
        _blob(px, size, cx, cy, r * 0.9, spec["clinker_rgb"], 0.9, 0.35)
        _blob(px, size, cx - r * 0.3, cy - r * 0.3, r * 0.4, (104, 98, 92), 0.6, 0.6)
    for _ in range(spec["embers"]):
        cx, cy = rng.random() * size, rng.random() * size
        _blob(px, size, cx, cy, rng.uniform(6.0, 9.0), (170, 70, 24), 0.30, 0.95)
        _blob(px, size, cx, cy, rng.uniform(1.6, 2.4), (246, 160, 62), 0.95, 0.3)
        _blob(px, size, cx - 0.4, cy - 0.4, 0.9, (255, 226, 150), 0.9, 0.2)
    return px


def _badlands(spec, size, rng):
    """Eroded country from above: the ground cut into terraces like a
    contour map made solid, each step a stratum of its own red or ochre, with
    a dark scarp on the shadow side wherever one terrace drops to the next.
    The scarps are what make it read as broken land and not as sand."""
    field = warp(fbm(size, 4, 5, rng), size, fbm(size, 8, 3, rng), fbm(size, 8, 3, rng), size * 0.06)
    shade = fbm(size, 8, 3, rng)
    n = spec["levels"]
    strata = spec["strata"]
    level = [min(n - 1, int(clamp(v) * n)) for v in field]
    px = bytearray(size * size * 4)
    for y in range(size):
        for x in range(size):
            i = y * size + x
            lv = level[i]
            # Within a terrace the colour still drifts a little, so a step
            # is a band of ground and not a flat poster colour.
            c = _shade(strata[lv % len(strata)], (shade[i] - 0.5) * 0.3)
            # Light from the top left: a pixel whose neighbour down and to
            # the right sits lower is the lip of a scarp, and one whose
            # neighbour up and to the left sits higher is in its shadow.
            up = max(level[((y - 1) % size) * size + (x - 1) % size],
                     level[((y - 2) % size) * size + (x - 2) % size])
            down = level[((y + 1) % size) * size + (x + 1) % size]
            if up > lv:
                c = mix_rgb(c, spec["cliff"], 0.7)
            elif down < lv:
                c = _shade(c, 0.22)
            _put(px, i, c)
    return px


def _jungle(spec, size, rng):
    """Rainforest from above: no ground showing at all, only crowns packed
    shoulder to shoulder in several greens, each lit on one side and sunk
    into shadow on the other, and here and there a palm whose fronds break
    the round shapes up -- which is what tells it from the broadleaf wood."""
    lo, mid, hi = spec["stops"]
    field = fbm(size, 6, 4, rng)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 1.6)
        _put(px, i, mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0))
    scale = size / 256.0
    for _ in range(int(spec["crowns_n"] * scale * scale) + 4):
        cx, cy = rng.random() * size, rng.random() * size
        r = rng.uniform(7.0, 16.0) * max(0.6, scale)
        c = rng.choice(spec["crowns"])
        _blob(px, size, cx + r * 0.25, cy + r * 0.35, r, _shade(lo, -0.3), 0.55, 0.45)
        _blob(px, size, cx, cy, r * 0.88, c, 0.85, 0.4)
        _blob(px, size, cx - r * 0.3, cy - r * 0.3, r * 0.42, _shade(c, 0.25), 0.45, 0.7)
    for _ in range(int(spec["palms"] * scale * scale) + 2):
        cx, cy = rng.random() * size, rng.random() * size
        n = rng.randint(6, 9)
        turn = rng.uniform(0, math.pi * 2)
        ln = rng.uniform(8, 12) * max(0.6, scale)
        for k in range(n):
            a = turn + 2 * math.pi * k / n + rng.uniform(-0.15, 0.15)
            x1, y1 = cx + math.cos(a) * ln, cy + math.sin(a) * ln
            _line(px, size, cx + 1, cy + 1, x1 + 1, y1 + 1, _shade(lo, -0.3), 0.5)
            _line(px, size, cx, cy, x1, y1, spec["fronds"], 0.9)
        _blob(px, size, cx, cy, 1.6 * max(0.7, scale), (88, 64, 36), 0.9, 0.3)
    return px


def _chequer(spec, size, rng):
    """A great hall's floor: squares of pale limestone and dark slate set
    alternately, each stone its own shade, bevelled where the light from the
    top left catches it, and the odd one cracked. An even number of squares
    each way keeps the alternation unbroken across the seam."""
    n = spec["squares"]
    step = size / n
    mottle = fbm(size, 8, 4, rng)
    stone = {}
    for gy in range(n):
        for gx in range(n):
            pale = (gx + gy) % 2 == 0
            stops = spec["stops"] if pale else spec["dark"]
            stone[(gx, gy)] = (stops, rng.uniform(-0.06, 0.06))
    px = bytearray(size * size * 4)
    for y in range(size):
        gy = int(y / step) % n
        fy = y - gy * step
        for x in range(size):
            gx = int(x / step) % n
            fx = x - gx * step
            i = y * size + x
            if fx < 1.2 or fy < 1.2:
                _put(px, i, spec["grout"])
                continue
            stops, k = stone[(gx, gy)]
            v = clamp(0.5 + (mottle[i] - 0.5) * 1.8)
            lo, mid, hi = stops
            c = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            c = _shade(c, k)
            if fx < 3.2 or fy < 3.2:
                c = _shade(c, 0.12)
            elif fx > step - 2.4 or fy > step - 2.4:
                c = _shade(c, -0.16)
            _put(px, i, c)
    # Cracks: a short wandering line kept inside one stone.
    for _ in range(max(2, n // 3)):
        gx, gy = rng.randrange(n), rng.randrange(n)
        x, y = (gx + rng.uniform(0.2, 0.8)) * step, (gy + rng.uniform(0.2, 0.8)) * step
        ang = rng.uniform(0, math.pi * 2)
        for _ in range(rng.randint(3, 5)):
            ln = rng.uniform(4, 9) * step / 32
            nx = min(max(x + math.cos(ang) * ln, gx * step + 4), (gx + 1) * step - 4)
            ny = min(max(y + math.sin(ang) * ln, gy * step + 4), (gy + 1) * step - 4)
            _line(px, size, x, y, nx, ny, (40, 36, 34), 0.55)
            x, y = nx, ny
            ang += rng.uniform(-0.8, 0.8)
    return px


def _encaustic(spec, size, rng):
    """The inlaid clay tiles of a medieval chapel: red ground with a pale
    slip pattern set into it, four tiles to a design. Each tile carries a
    quarter of two rings round the corner the four share and a quarter of a
    quatrefoil on the opposite corner, so the eye reads circles and rosettes
    across the joints the way it does on a real floor. Feet have worn the slip thin in patches."""
    n = spec["tiles"]
    step = size / n
    wear = fbm(size, 6, 4, rng)
    mottle = fbm(size, 10, 3, rng)
    lo, mid, hi = spec["stops"]
    inlay = spec["inlay"]
    px = bytearray(size * size * 4)
    for y in range(size):
        ty = int(y / step) % n
        v = (y - ty * step) / step
        for x in range(size):
            tx = int(x / step) % n
            u = (x - tx * step) / step
            i = y * size + x
            if u * step < 1.4 or v * step < 1.4:
                _put(px, i, spec["grout"])
                continue
            m = clamp(0.5 + (mottle[i] - 0.5) * 1.6)
            c = mix_rgb(lo, mid, m * 2.0) if m < 0.5 else mix_rgb(mid, hi, (m - 0.5) * 2.0)
            # The shared corner: whichever of this tile's corners meets the
            # other three tiles of its group of four.
            cx = 1.0 if tx % 2 == 0 else 0.0
            cy = 1.0 if ty % 2 == 0 else 0.0
            d = math.hypot(u - cx, v - cy)
            on = 0.56 < d < 0.68 or 0.2 < d < 0.25
            # A quatrefoil on the far corner, a quarter of it to a tile, so
            # it too is only whole where four tiles meet.
            fx, fy = 1.0 - cx, 1.0 - cy
            if math.hypot(u - fx, v - fy) < 0.07:
                on = True
            for ox, oy in ((0.15, 0), (-0.15, 0), (0, 0.15), (0, -0.15)):
                if math.hypot(u - fx - ox, v - fy - oy) < 0.1:
                    on = True
            if on:
                worn = clamp((wear[i] - 0.4) * 3.5)
                c = mix_rgb(c, inlay, 0.92 * (1.0 - worn * 0.85))
            _put(px, i, c)
    return px


def _bathwater(spec, size, rng):
    """A bathhouse pool: pale tiles on the bottom, seen through a hand's depth
    of green-blue water that bends their joints, with the bright net of light
    a rippled surface throws on the floor of a pool. The net is the ridges of
    a wrapped noise field, which is what keeps it seamless."""
    n = spec["tiles"]
    step = size / n
    dx = fbm(size, 4, 3, rng)
    dy = fbm(size, 4, 3, rng)
    net = warp(fbm(size, 5, 4, rng), size, fbm(size, 6, 3, rng), fbm(size, 6, 3, rng), size * 0.1)
    depth = fbm(size, 3, 3, rng)
    lo, mid, hi = spec["stops"]
    px = bytearray(size * size * 4)
    for y in range(size):
        for x in range(size):
            i = y * size + x
            # Refraction: the tile grid is read from a point pushed about by
            # two slow fields, so the joints waver as they would under water.
            # Half a tile in, so no joint lies along the texture's own edge,
            # where it would hide a seam rather than show one.
            sx = (x + step / 2 + (dx[i] - 0.5) * step * 0.35) % size
            sy = (y + step / 2 + (dy[i] - 0.5) * step * 0.35) % size
            fx, fy = sx % step, sy % step
            joint = fx < 1.3 or fy < 1.3
            v = clamp(0.5 + (depth[i] - 0.5) * 1.4)
            water = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            c = mix_rgb(spec["grout"] if joint else spec["tile"], water, 0.62)
            # Ridges of the net: bright where the field crosses a few set
            # levels, falling off fast on either side.
            r = net[i] * 7.0
            k = 1.0 - abs(2.0 * (r - math.floor(r)) - 1.0)
            glow = k ** 6
            if glow > 0.02:
                c = mix_rgb(c, (238, 252, 248), min(0.75, glow * 0.9))
            _put(px, i, c)
    return px


def _gravel(spec, size, rng):
    """A raked garden walk: small rounded stones packed close, each with its
    own colour, a shadow to the south-east and a glint to the north-west.
    The stones are blobs, which wrap, so the walk runs on across the seam."""
    field = fbm(size, 6, 3, rng)
    lo, mid, hi = spec["stops"]
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 1.2)
        _put(px, i, mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0))
    shadow = _shade(lo, -0.45)
    for _ in range(int(size * size * spec["density"])):
        cx, cy = rng.random() * size, rng.random() * size
        r = rng.uniform(1.6, 3.3)
        c = _shade(rng.choice(spec["pebbles"]), rng.uniform(-0.08, 0.08))
        _blob(px, size, cx + 0.8, cy + 0.9, r, shadow, 0.45, 0.6)
        _blob(px, size, cx, cy, r, c, 0.95, 0.35)
        _blob(px, size, cx - r * 0.35, cy - r * 0.35, r * 0.35, _shade(c, 0.35), 0.6, 0.8)
    return px


def _lawn(spec, size, rng):
    """A lawn mown in stripes: the mower lays the grass one way and then the
    other, so alternate bands catch the light. A whole number of bands across
    the tile keeps the stripes seamless, and blades of grass and the odd daisy
    keep it from reading as paint."""
    lo, mid, hi = spec["stops"]
    field = fbm(size, 5, 4, rng)
    bend = fbm(size, 3, 2, rng)
    k = spec["stripes"]
    px = bytearray(size * size * 4)
    for y in range(size):
        for x in range(size):
            i = y * size + x
            # The bands are bent a little by a slow field, as a hand mower
            # never runs quite straight.
            t = (y + (bend[i] - 0.5) * size * 0.035) / size
            band = math.sin(2 * math.pi * k * t)
            lit = 0.5 + 0.5 * max(-1.0, min(1.0, band * 3.0))
            v = clamp(0.35 + lit * 0.4 + (field[i] - 0.5) * 0.5)
            _put(px, i, mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0))
    for _ in range(int(size * size / 22)):
        x, y = rng.random() * size, rng.random() * size
        ang = rng.uniform(-0.6, 0.6) - math.pi / 2
        ln = rng.uniform(1.5, 3.5)
        _line(px, size, x, y, x + math.cos(ang) * ln, y + math.sin(ang) * ln,
              rng.choice(spec["blades"]), 0.45)
    return px


def _quarry(spec, size, rng):
    """Unglazed quarry tiles, the floor of a kitchen or a dairy: squares of
    fired red clay in a dozen shades, set in wide pale mortar, their edges
    worn round and the odd corner chipped away. Each tile is its own firing,
    which is the whole look of the thing."""
    n = spec["tiles"]
    step = size / n
    mottle = fbm(size, 10, 3, rng)
    tone = {}
    chip = {}
    for gy in range(n):
        for gx in range(n):
            tone[(gx, gy)] = _shade(rng.choice(spec["tones"]), rng.uniform(-0.05, 0.05))
            # A chipped corner now and then: which corner, and how big.
            chip[(gx, gy)] = (rng.randrange(4), rng.uniform(5.0, 9.0)) if rng.random() < 0.2 else None
    mortar = spec["mortar"]
    joint = 2.6
    px = bytearray(size * size * 4)
    for y in range(size):
        gy = int(y / step) % n
        fy = y - gy * step
        for x in range(size):
            gx = int(x / step) % n
            fx = x - gx * step
            i = y * size + x
            if fx < joint or fy < joint:
                _put(px, i, _shade(mortar, (mottle[i] - 0.5) * 0.2))
                continue
            ch = chip[(gx, gy)]
            if ch:
                corner, r = ch
                ux = fx - joint if corner in (0, 3) else step - fx
                uy = fy - joint if corner in (0, 1) else step - fy
                if ux + uy < r:
                    _put(px, i, _shade(mortar, -0.12))
                    continue
            c = _shade(tone[(gx, gy)], (mottle[i] - 0.5) * 0.22)
            # Worn edges: the arris rounded off, lit on the north-west side
            # and in shadow on the south-east.
            if fx < joint + 1.6 or fy < joint + 1.6:
                c = _shade(c, 0.14)
            elif fx > step - 1.6 or fy > step - 1.6:
                c = _shade(c, -0.18)
            _put(px, i, c)
    # Stains: grease by the range and water by the sink, soft and dark.
    for _ in range(rng.randint(2, 4)):
        _blob(px, size, rng.random() * size, rng.random() * size, rng.uniform(8, 18),
              (92, 46, 32), 0.22, 0.9)
    return px


def _wharf(spec, size, rng):
    """The deck of a quay: wide boards gone silver in the salt, laid across
    the joists with a finger's gap between them, and the harbour dark in
    every gap. Nail pairs run down each joist line, and tar, gull lime and the
    rust under the nails stain the grey."""
    lo, mid, hi = spec["stops"]
    n = spec["boards"]
    bh = size / n
    joists = spec["joists"]
    boards = []
    for _ in range(n):
        joints = sorted(rng.uniform(0, size) for _ in range(rng.choice((0, 1, 1, 2))))
        boards.append((joints, rng.random(), rng.uniform(0, 1)))
    tone = fbm(size, 4, 3, rng)
    wave = fbm(size, 8, 3, rng)
    sea = fbm(size, 6, 2, rng)
    deep, shallow = spec["gap"]
    px = bytearray(size * size * 4)
    for y in range(size):
        b = int(y / bh) % n
        joints, t, phase = boards[b]
        yy = y - b * bh
        for x in range(size):
            i = y * size + x
            # The gap between boards, and the end joints: water, not grout.
            if yy < 1.6 or any(_wrap_gap(x, j, size) < 1.1 for j in joints):
                _put(px, i, mix_rgb(deep, shallow, sea[i]))
                continue
            # Salt and sun lift the soft grain and leave the hard: long pale
            # and dark streaks rather than the ink lines of a new board.
            g = 0.5 + 0.5 * math.sin(2 * math.pi * (yy / bh * 1.6 + phase + (wave[i] - 0.5) * 1.2))
            v = clamp(0.5 + (t - 0.5) * 0.5 + (tone[i] - 0.5) * 0.6 + (g - 0.5) * 0.28)
            rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            # Weathered boards cup: the edges stand up and catch the light,
            # the middle sinks a little into shadow.
            if yy < 2.8:
                rgb = _shade(rgb, 0.16)
            elif yy > bh - 1.4:
                rgb = _shade(rgb, -0.22)
            _put(px, i, rgb)
    # Nail pairs on every joist, each with a weep of rust below it. Whole
    # joists across the tile keep the lines seamless.
    for b in range(n):
        for k in range(joists):
            jx = (k + 0.5) * size / joists
            for dy in (0.3, 0.7):
                ny = b * bh + 1.6 + (bh - 1.6) * dy
                _blob(px, size, jx + 1.2, ny + 1.4, 2.4, spec["rust"], 0.35, 0.9)
                _blob(px, size, jx, ny, 1.3, spec["nail"], 0.95, 0.3)
    # Tar where a barrel stood and gull lime where a post did.
    for _ in range(rng.randint(2, 3)):
        _blob(px, size, rng.random() * size, rng.random() * size, rng.uniform(6, 13),
              spec["tar"], 0.35, 0.9)
    for _ in range(rng.randint(5, 9)):
        _blob(px, size, rng.random() * size, rng.random() * size, rng.uniform(1.2, 2.6),
              (236, 234, 224), 0.7, 0.5)
    return px


def _fansetts(spec, size, rng):
    """Small granite setts laid in fans, the way a paviour sets them on a
    quay or a market square: rows of arcs, each overlapping the one behind,
    every stone its own grey. The fans are a whole number across and down
    the tile, so the pattern carries on over the seam."""
    k = spec["fans"]
    w = size / k                    # a fan's width, and its radius
    rows = spec["rows"]             # stones from the rim of a fan to its foot
    lo, mid, hi = spec["stops"]
    joint = spec["joint"]
    mottle = fbm(size, 12, 3, rng)
    stones = {}
    px = bytearray(size * size * 4)
    for y in range(size):
        for x in range(size):
            i = y * size + x
            # Fans sit on a staggered lattice, half a fan over on every other
            # row; each pixel belongs to the lowest fan that covers it, which
            # is what makes them overlap like scales.
            best = None
            fy0 = int(y / (w * 0.5))
            for fy in (fy0 + 2, fy0 + 1, fy0):
                cy = fy * w * 0.5
                off = (w * 0.5) if fy % 2 else 0.0
                fx = math.floor((x - off) / w + 0.5)
                cx = fx * w + off
                d = math.hypot(x - cx, y - cy)
                if d < w * 0.98 and y <= cy:
                    best = (fx % k, fy % (2 * k), cx, cy, d)
                    break
            if best is None:
                _put(px, i, spec["joint_colour"])
                continue
            fx, fy, cx, cy, d = best
            ring = d / (w * 0.98) * rows
            r = int(ring)
            ang = math.atan2(cy - y, x - cx)          # 0 to pi across the fan
            per = max(2, int(3 + r * 2.2))            # more stones on the outer rings
            s = ang / math.pi * per
            si = int(s)
            if ring - r < joint / (w / rows) or s - si < joint * per / (math.pi * max(1.0, d)):
                _put(px, i, spec["joint_colour"])
                continue
            key = (fx, fy, r, si)
            if key not in stones:
                stones[key] = (rng.choice(spec["tones"]), rng.uniform(-0.06, 0.06))
            c, sh = stones[key]
            # Each sett crowned: lit to the north-west of its middle.
            u = ring - r - 0.5
            c = _shade(c, sh + (mottle[i] - 0.5) * 0.2 - u * 0.18)
            # The rim of a fan is the edge of the scale, where it stands proud
            # of the fan behind: a shadow along it is what makes them read.
            if ring > rows - 0.3:
                c = _shade(c, -0.22)
            _put(px, i, c)
    return px


def _wrack(spec, size, rng):
    """The tide line: damp sand strewn with wrack -- ribbons of kelp in tangles,
    bladderwrack, and broken shells left where the water turned. Ribbons are
    drawn as wrapping strokes, so a strand that runs off one edge comes back
    on the other."""
    lo, mid, hi = spec["stops"]
    field = fbm(size, 5, 4, rng)
    ripple = fbm(size, 3, 2, rng)
    px = bytearray(size * size * 4)
    for y in range(size):
        for x in range(size):
            i = y * size + x
            # Faint ripple marks across the sand, a whole number of them.
            band = math.sin(2 * math.pi * (spec["ripples"] * y / size + (ripple[i] - 0.5) * 0.8))
            v = clamp(0.5 + (field[i] - 0.5) * 0.8 + band * 0.07)
            _put(px, i, mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0))
    # The wet line darkens the sand under the wrack.
    for _ in range(spec["tangles"]):
        cx, cy = rng.random() * size, rng.random() * size
        _blob(px, size, cx, cy, rng.uniform(10, 18), _shade(lo, -0.18), 0.35, 0.9)
        # Each tangle is a few ribbons wandering out from one place. Many
        # small tangles rather than a few large ones: a large one is a motif,
        # and a motif is what makes a tile's repeat show across a beach.
        for _r in range(rng.randint(2, 4)):
            x, y = cx, cy
            a = rng.uniform(0, 2 * math.pi)
            colour = rng.choice(spec["weed"])
            width = rng.uniform(1.8, 3.2)
            for _s in range(rng.randint(8, 18)):
                a += rng.uniform(-0.55, 0.55)
                nx, ny = x + math.cos(a) * 2.2, y + math.sin(a) * 2.2
                _blob(px, size, nx + 0.7, ny + 0.8, width, _shade(lo, -0.35), 0.3, 0.6)
                _blob(px, size, nx, ny, width, colour, 0.9, 0.35)
                if rng.random() < 0.12:
                    # A bladder on the bladderwrack.
                    _blob(px, size, nx, ny, width * 1.5, _shade(colour, 0.12), 0.9, 0.3)
                x, y = nx, ny
            _blob(px, size, x - 0.4, y - 0.4, width * 0.6, _shade(colour, 0.3), 0.6, 0.6)
    # Shells: pale, each with a darker inside.
    for _ in range(spec["shells"]):
        x, y = rng.random() * size, rng.random() * size
        r = rng.uniform(2.0, 3.4)
        c = rng.choice(spec["shell"])
        _blob(px, size, x + 0.6, y + 0.6, r, _shade(lo, -0.3), 0.4, 0.6)
        _blob(px, size, x, y, r, c, 0.95, 0.3)
        _blob(px, size, x + r * 0.2, y + r * 0.2, r * 0.45, _shade(c, -0.25), 0.7, 0.5)
    return px


def _footprint(px, size, x, y, a, length, rgb, alpha, hoof=False):
    """One print pressed into soft ground: a boot's sole and heel, or a
    horseshoe's crescent, its far edge darker where the ground was pushed
    up. Drawn with _blob, so a print on the seam wraps."""
    ca, sa = math.cos(a), math.sin(a)
    if hoof:
        r = length * 0.5
        for k in range(9):
            t = math.pi * (0.15 + 0.7 * k / 8)
            bx = x + (math.cos(t + a - math.pi / 2)) * r
            by = y + (math.sin(t + a - math.pi / 2)) * r
            _blob(px, size, bx, by, length * 0.16, rgb, alpha, 0.4)
        return
    for k in range(5):
        t = k / 4 - 0.5
        w = length * (0.36 if t < 0.25 else 0.28)
        _blob(px, size, x + ca * t * length, y + sa * t * length, w, rgb, alpha, 0.45)
    _blob(px, size, x + ca * 0.48 * length, y + sa * 0.48 * length, length * 0.15, rgb, alpha, 0.45)


def _churned(spec, size, rng):
    """Ground an army has stood on: mud worked by boots and hooves, cut by
    the ruts of the siege train's wheels, with rain lying grey in the low
    places. The ruts run along x at a whole number of waves, so they carry
    on over the seam."""
    lo, mid, hi = spec["stops"]
    field = warp(fbm(size, 5, 5, rng), size, fbm(size, 8, 3, rng), fbm(size, 8, 3, rng), size * 0.06)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 1.6)
        _put(px, i, mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0))
    dull, bright = spec["water"]
    # Wheel ruts: pairs of grooves a cart's track apart, each a dark trough
    # with the mud it threw up lit along its south lip. The wobble is a
    # whole number of waves plus a wrapping noise, so the seam does not show
    # and the ruts do not read as contour lines.
    wob = fbm(size, 6, 2, rng)
    for k in range(spec["ruts"]):
        base = (k + 0.3 + rng.random() * 0.4) * size / spec["ruts"]
        amp, phase, track = rng.uniform(3, 7), rng.random(), rng.uniform(18, 24)
        for x in range(0, size * 2):
            xx = x * 0.5
            row = int(base) % size
            w = wob[row * size + int(xx) % size]
            yy = base + amp * math.sin(2 * math.pi * (xx / size + phase)) + (w - 0.5) * 8
            # Fading in and out along the way: a rut unbroken across every
            # tile is a stripe, and a stripe is what shows a tile's repeat.
            depth = clamp(0.3 + (w - 0.45) * 1.6)
            for off in (0.0, track + (w - 0.5) * 3):
                _blob(px, size, xx, yy + off + 5.5, 3.5, _shade(hi, 0.12), 0.1 * depth, 0.9)
                _blob(px, size, xx, yy + off, 5.0, _shade(lo, -0.4), 0.12 * depth, 0.9)
                # Rain lies in the deepest stretches of a rut, grey with the
                # sky, rather than in round pools that read as stones.
                if w > 0.6:
                    _blob(px, size, xx, yy + off, 3.2, dull, 0.3, 0.5)
                    _blob(px, size, xx, yy + off + 1.0, 1.4, bright, 0.12, 0.8)
    for _ in range(spec["prints"]):
        x, y = rng.random() * size, rng.random() * size
        a = rng.uniform(0, 2 * math.pi)
        hoof = rng.random() < 0.35
        ln = rng.uniform(8, 10) if hoof else rng.uniform(11, 14)
        _footprint(px, size, x + 1.0, y + 1.1, a, ln, _shade(hi, 0.15), 0.3, hoof)
        _footprint(px, size, x, y, a, ln, _shade(lo, -0.3), 0.35, hoof)
    return px


def _slush(spec, size, rng):
    """Snow that a camp has walked about in: still white between the paths,
    trodden grey along them, and the mud showing through where the traffic
    was heaviest. A path is a wandering line of paired prints that wraps."""
    lo, mid, hi = spec["stops"]
    field = fbm(size, 4, 5, rng)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 1.2)
        _put(px, i, mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0))
    mud_dark, mud_light = spec["mud"]
    for _t in range(spec["tracks"]):
        x, y = rng.random() * size, rng.random() * size
        a = rng.uniform(0, 2 * math.pi)
        steps = rng.randint(int(size / 14), int(size / 7))
        for s in range(steps):
            a += rng.uniform(-0.18, 0.18)
            x, y = x + math.cos(a) * 5, y + math.sin(a) * 5
            # The trodden band, grey; mud only where it has been walked thin.
            _blob(px, size, x, y, 12, _shade(lo, -0.12), 0.22, 0.95)
            if rng.random() < 0.12:
                _blob(px, size, x + rng.uniform(-3, 3), y + rng.uniform(-3, 3), rng.uniform(5, 9),
                      rng.choice((mud_dark, mud_light)), 0.35, 0.85)
            if s % 2 == 0:
                side = 1 if s % 4 == 0 else -1
                fx, fy = x - math.sin(a) * 3 * side, y + math.cos(a) * 3 * side
                _footprint(px, size, fx + 0.8, fy + 0.8, a, 11, (150, 166, 192), 0.45)
                _footprint(px, size, fx, fy, a, 11, _shade(lo, -0.2), 0.5)
    # Scattered single prints between the paths, blue-shadowed as snow is.
    for _ in range(spec["prints"]):
        x, y = rng.random() * size, rng.random() * size
        _footprint(px, size, x, y, rng.uniform(0, 2 * math.pi), rng.uniform(10, 12),
                   (176, 190, 210), 0.45, rng.random() < 0.2)
    return px


def _charred(spec, size, rng):
    """Floorboards after the fire: each board burnt to its own depth, the
    worst of them crazed into the square blocks of charcoal that burnt wood
    splits into, with ash lying in the cracks and drifted over the floor.
    The blocks along a board are a whole number across, so the tile wraps."""
    lo, mid, hi = spec["stops"]
    n = spec["boards"]
    bh = size / n
    boards = []
    for _ in range(n):
        joints = sorted(rng.uniform(0, size) for _ in range(rng.choice((0, 1, 1, 2))))
        cells = rng.choice((9, 10, 11, 12))
        boards.append((joints, rng.random(), rng.uniform(0, 1), cells,
                       [rng.uniform(-0.25, 0.25) for _ in range(cells)]))
    burn = warp(fbm(size, 3, 4, rng), size, fbm(size, 8, 2, rng), fbm(size, 8, 2, rng), size * 0.05)
    wave = fbm(size, 8, 3, rng)
    px = bytearray(size * size * 4)
    for y in range(size):
        b = int(y / bh) % n
        joints, t, phase, cells, jig = boards[b]
        yy = y - b * bh
        for x in range(size):
            i = y * size + x
            if yy < 1.4 or any(_wrap_gap(x, j, size) < 1.0 for j in joints):
                _put(px, i, spec["grout"])
                continue
            g = 0.5 + 0.5 * math.sin(2 * math.pi * (yy / bh * 2.0 + phase + (wave[i] - 0.5) * 2.0))
            v = clamp(0.5 + (t - 0.5) * 0.5 - (g ** 6) * 0.3)
            wood = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            # How burnt: the fire's spread across the floor, plus the board's
            # own luck. Past one half the wood is charcoal.
            c = clamp((burn[i] - 0.5) * 2.2 + 0.25 + (t - 0.5) * 0.35)
            if c < 0.55:
                # Scorched first, darkening towards the char.
                rgb = mix_rgb(wood, _shade(wood, -0.7), (c / 0.55) ** 1.6)
            else:
                k = int(x * cells / size) % cells
                fx = x * cells / size - int(x * cells / size)
                fy = yy / bh + jig[k]
                crack = fx < 0.07 or abs(fy - 0.5) < 0.035
                if crack:
                    rgb = mix_rgb(spec["grout"], spec["ash"], 0.25)
                else:
                    # Each block lit along its north-west edge: alligatored
                    # charcoal stands up in little pillows.
                    rgb = _shade(spec["char"], (0.1 if fx < 0.3 else 0.0) + (wave[i] - 0.5) * 0.3)
                    if c > 0.9 and wave[i] > 0.66:
                        rgb = mix_rgb(rgb, spec["ember"], 0.3)
            if yy < 2.4:
                rgb = _shade(rgb, 0.08)
            _put(px, i, rgb)
    for _ in range(rng.randint(4, 7)):
        _blob(px, size, rng.random() * size, rng.random() * size, rng.uniform(8, 18), spec["ash"], 0.3, 0.9)
    return px


def _rushmat(spec, size, rng):
    """Plaited rush matting, laid in long strips sewn edge to edge: each
    strip a braid of strands crossing on the slant, the slant turned about
    from one strip to the next so the floor reads as herringbone. A strand
    is rounder in the middle than at its edges, which is what makes it rush
    and not stripes. Band and strand both divide the tile, so it wraps."""
    band, strand = spec["band"], spec["strand"]
    period = strand * 2
    strands_round = size // strand
    tones = {}
    for b in range(size // band):
        for k in range(strands_round):
            tones[(b, k)] = _shade(rng.choice(spec["tones"]), rng.uniform(-0.06, 0.06))
    mottle = fbm(size, 8, 3, rng)
    stitch = spec["stitch"]
    px = bytearray(size * size * 4)
    for y in range(size):
        b = y // band
        v = y % band
        lean = 1 if b % 2 == 0 else -1
        for x in range(size):
            i = y * size + x
            if v == 0:
                _put(px, i, _shade(stitch, (mottle[i] - 0.5) * 0.2))
                continue
            u = (x + lean * v) % size
            k = u // strand
            f = (u % strand) / strand
            # Over-and-under: alternate strands sit a shade deeper, so the
            # weave shows as well as the slant.
            over = (k + v // (band // 4)) % 2 == 0
            c = tones[(b, k % strands_round)]
            c = _shade(c, 0.1 - abs(f - 0.5) * 0.55 + (mottle[i] - 0.5) * 0.18 + (0.0 if over else -0.12))
            if v == 1 or v == band - 1:
                c = _shade(c, -0.2)
            _put(px, i, c)
    return px


def _leaf(px, size, cx, cy, a, ln, wd, rgb, alpha):
    """A single leaf, pointed at both ends, wrapping at the tile edges, with
    a darker midrib along it."""
    ca, sa = math.cos(a), math.sin(a)
    reach = int(ln) + 2
    rib = _shade(rgb, -0.3)
    for y in range(int(cy) - reach, int(cy) + reach + 1):
        for x in range(int(cx) - reach, int(cx) + reach + 1):
            dx, dy = x - cx, y - cy
            u = dx * ca + dy * sa
            v = -dx * sa + dy * ca
            t = u / ln
            if abs(t) >= 1:
                continue
            half = wd * (1 - t * t)
            if abs(v) > half:
                continue
            c = rib if abs(v) < 0.6 and t > -0.9 else _shade(rgb, (v / (half + 1e-6)) * 0.12)
            j = ((y % size) * size + (x % size)) * 4
            px[j] = int(px[j] + (c[0] - px[j]) * alpha)
            px[j + 1] = int(px[j + 1] + (c[1] - px[j + 1]) * alpha)
            px[j + 2] = int(px[j + 2] + (c[2] - px[j + 2]) * alpha)


def _leaves(spec, size, rng):
    """The floor of a wood in autumn: dark earth almost hidden under fallen
    leaves, the older ones browned and the newest still bright, lying every
    which way and on top of one another, with a few twigs among them."""
    lo, mid, hi = spec["stops"]
    field = fbm(size, 5, 4, rng)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 1.4)
        _put(px, i, mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0))
    for x0, y0 in ((rng.random() * size, rng.random() * size) for _ in range(spec["twigs"])):
        a = rng.uniform(0, 2 * math.pi)
        for k in range(rng.randint(12, 26)):
            a += rng.uniform(-0.15, 0.15)
            _blob(px, size, x0 + math.cos(a) * k, y0 + math.sin(a) * k, 1.2, spec["twig"], 0.8, 0.4)
    # Drawn in order, the first ones lying underneath: those are the old
    # leaves, darker and more rotten, and each layer is a little fresher.
    n = spec["count"]
    for k in range(n):
        age = 1 - k / n
        rgb = _shade(rng.choice(spec["leaves"]), -0.32 * age + rng.uniform(-0.05, 0.05))
        x, y = rng.random() * size, rng.random() * size
        a = rng.uniform(0, 2 * math.pi)
        ln = rng.uniform(5.5, 9.5)
        # A shadow under it on the south-east, then the leaf itself.
        _leaf(px, size, x + 0.8, y + 1.0, a, ln, ln * 0.45, (40, 28, 18), 0.3)
        _leaf(px, size, x, y, a, ln, ln * rng.uniform(0.35, 0.5), rgb, 0.92)
    return px


def _saltflat(spec, size, rng):
    """A dry salt pan: a white crust broken into plates by low ridges where
    the salt has pushed up along the cracks, the odd pool of brine lying in
    the lowest plates. The plates are the cells of a pattern of points that
    wraps, so the ridges carry on across the seam."""
    lo, mid, hi = spec["stops"]
    seeds = [(rng.random() * size, rng.random() * size) for _ in range(spec["cells"])]
    # Each seed with its eight wrapped copies, so a cell near an edge finds
    # its neighbours on the other side of the tile.
    near = [(sx + ox * size, sy + oy * size, k) for k, (sx, sy) in enumerate(seeds)
            for ox in (-1, 0, 1) for oy in (-1, 0, 1)]
    tint = fbm(size, 4, 4, rng)
    shade = [rng.uniform(-0.05, 0.05) for _ in seeds]
    pools = set(rng.sample(range(len(seeds)), spec["pools"]))
    px = bytearray(size * size * 4)
    for y in range(size):
        for x in range(size):
            d1 = d2 = 1e9
            n1 = n2 = None
            for n in near:
                d = (n[0] - x) * (n[0] - x) + (n[1] - y) * (n[1] - y)
                if d < d1:
                    d2, n2, d1, n1 = d1, n1, d, n
                elif d < d2:
                    d2, n2 = d, n
            # The true distance to the line between the two nearest plates,
            # not the difference of the distances to their centres: that
            # difference swells into wedges in a long thin plate.
            gap = math.hypot(n2[0] - n1[0], n2[1] - n1[1])
            edge = (d2 - d1) / (2 * gap + 1e-6)
            k1 = n1[2]
            i = y * size + x
            v = clamp(0.5 + (tint[i] - 0.5) * 1.2)
            c = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            c = _shade(c, shade[k1])
            if k1 in pools and edge > 3:
                c = mix_rgb(c, spec["brine"], min(1.0, (edge - 3) / 8) * 0.55)
            # The ridge pushed up along each crack: a thin dark line down
            # its middle, white crust heaped either side, lit on the side
            # that faces north-west and dull on the other.
            lit = (n2[0] - n1[0]) + (n2[1] - n1[1]) > 0
            if edge < 0.9:
                c = spec["crack"]
            elif edge < 3.6:
                k = 1 - (edge - 0.9) / 2.7
                c = mix_rgb(c, spec["ridge"] if lit else _shade(spec["ridge"], -0.1), k * 0.9)
            _put(px, i, c)
    return px


def _ledger(spec, size, rng):
    """Grave slabs let into a floor: long stones laid in courses, each with a
    line cut round it a little in from the edge, a few with a cross cut in
    them and the odd one with the brass of a memorial still set in its face,
    the lettering long since walked away."""
    lo, mid, hi = spec["stops"]
    rows = spec["rows"]
    rh = size / rows
    courses = []
    for _ in range(rows):
        # Two or three slabs to a course: a grave slab is longer than it is
        # wide, which is what tells it from paving.
        n = rng.choice((2, 2, 3))
        cuts = sorted(rng.uniform(0, size) for _ in range(n))
        while any(_wrap_gap(a, b, size) < rh * 1.3 for a, b in zip(cuts, cuts[1:] + cuts[:1])):
            cuts = sorted(rng.uniform(0, size) for _ in range(n))
        marks = [rng.choice(("plain", "plain", "cross", "brass", "double")) for _ in cuts]
        courses.append((cuts, [rng.random() for _ in cuts], marks))
    tone = fbm(size, 4, 4, rng)
    wear = fbm(size, 8, 3, rng)
    px = bytearray(size * size * 4)
    for y in range(size):
        for x in range(size):
            i = y * size + x
            r = int(y / rh) % rows
            cuts, tones, marks = courses[r]
            k = 0
            while k < len(cuts) and cuts[k] <= x:
                k += 1
            slab = (k - 1) % len(cuts)
            start, end = cuts[slab], cuts[(slab + 1) % len(cuts)]
            length = (end - start) % size or size
            u = (x - start) % size
            top = y - r * rh
            v = top
            left, right = u, length - u
            bottom = rh - top
            edge = min(left, right, top, bottom)
            if edge < 1.4:
                _put(px, i, spec["grout"])
                continue
            t = clamp(0.5 + (tones[slab] - 0.5) * 0.6 + (tone[i] - 0.5) * 0.8)
            rgb = mix_rgb(lo, mid, t * 2.0) if t < 0.5 else mix_rgb(mid, hi, (t - 0.5) * 2.0)
            # Worn smooth down the middle where feet go, darker in the
            # corners where they do not.
            rgb = _shade(rgb, (wear[i] - 0.5) * 0.12)
            if edge < 3.5:
                rgb = _shade(rgb, 0.10 * (1 - edge / 3.5) if top == edge else -0.18 * (1 - edge / 3.5))
            mark = marks[slab]
            # The cut border, one line or two, a little worn in places.
            for inset in ((5.0,) if mark != "double" else (5.0, 8.5)):
                if abs(edge - inset) < 0.7 and wear[i] > 0.3:
                    rgb = mix_rgb(rgb, spec["incise"], 0.8)
            cx, cy = u - length / 2, v - rh / 2
            if mark == "cross":
                # A long cross laid along the slab: the stem runs its length.
                if (abs(cy) < 1.1 and abs(cx) < length * 0.3) or (abs(cx + length * 0.15) < 1.1 and abs(cy) < rh * 0.27):
                    rgb = mix_rgb(rgb, spec["incise"], 0.85)
            elif mark == "brass":
                bw, bh = min(length * 0.16, rh * 0.36), rh * 0.2
                if abs(cx) < bw and abs(cy) < bh:
                    b = spec["brass"]
                    if abs(cx) > bw - 1.2 or abs(cy) > bh - 1.2:
                        rgb = _shade(b, -0.35)
                    else:
                        rgb = _shade(mix_rgb(b, rgb, 0.25 + 0.5 * tone[i]), (wear[i] - 0.5) * 0.6)
            _put(px, i, rgb)
    return px


def _moss(spec, size, rng):
    """Moss grown thick over damp ground: low cushions crowding one another,
    each lit on its north-west shoulder and shadowed on the other, a stone
    or two showing grey through it."""
    lo, mid, hi = spec["stops"]
    field = fbm(size, 5, 4, rng)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 1.3)
        _put(px, i, mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0))
    for _ in range(spec["stones"]):
        x, y, r = rng.random() * size, rng.random() * size, rng.uniform(9, 15)
        _blob(px, size, x + 1.5, y + 2, r, (30, 36, 22), 0.5, 0.5)
        _blob(px, size, x, y, r, spec["stone"], 0.95, 0.25)
        _blob(px, size, x - r * 0.3, y - r * 0.3, r * 0.5, _shade(spec["stone"], 0.2), 0.5, 0.8)
    # Cushions laid smallest last, so the little ones sit in the gaps the big
    # ones leave rather than vanishing under them.
    # Each cushion is a tight cluster of small tufts rather than one disc: a
    # disc reads as a bubble, a cluster as something that grew.
    cushions = sorted(((rng.random() * size, rng.random() * size, rng.uniform(2.0, 5.5))
                       for _ in range(spec["cushions"])), key=lambda c: -c[2])
    for x, y, r in cushions:
        g = _shade(rng.choice(spec["greens"]), rng.uniform(-0.08, 0.05))
        _blob(px, size, x + r * 0.3, y + r * 0.35, r * 1.1, (26, 36, 18), 0.35, 0.7)
        for _ in range(3):
            tx, ty = x + rng.uniform(-r, r) * 0.5, y + rng.uniform(-r, r) * 0.5
            tr = r * rng.uniform(0.55, 0.8)
            _blob(px, size, tx, ty, tr, g, 0.85, 0.5)
            _blob(px, size, tx - tr * 0.3, ty - tr * 0.3, tr * 0.45, _shade(g, 0.14), 0.45, 0.9)
    return px


def _bone(px, size, x0, y0, x1, y1, w, rgb, alpha):
    """A long bone: a shaft between two knuckled ends, wrapping at the tile
    edges. Drawn as a run of blobs, the ends doubled."""
    ln = math.hypot(x1 - x0, y1 - y0)
    n = max(2, int(ln / 1.2))
    for k in range(n + 1):
        t = k / n
        _blob(px, size, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, w, rgb, alpha, 0.3)
    nx, ny = -(y1 - y0) / (ln + 1e-6), (x1 - x0) / (ln + 1e-6)
    for ex, ey in ((x0, y0), (x1, y1)):
        for s in (-1, 1):
            _blob(px, size, ex + nx * w * 0.8 * s, ey + ny * w * 0.8 * s, w * 1.15, rgb, alpha, 0.3)


def _bones(spec, size, rng):
    """The floor of a charnel pit or a dragon's lair: dry dust strewn with
    long bones, curved ribs and here and there a skull, each with a short
    shadow to the south-east so it lies on the ground and not in it, and
    chips of bone ground into the dust between them."""
    lo, mid, hi = spec["stops"]
    field = fbm(size, 4, 4, rng)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 1.2)
        _put(px, i, mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0))
    shadow = (54, 44, 32)
    for _ in range(spec["chips"]):
        _blob(px, size, rng.random() * size, rng.random() * size, rng.uniform(0.8, 1.8),
              rng.choice(spec["bone"]), 0.7, 0.4)
    for _ in range(spec["ribs"]):
        cx, cy = rng.random() * size, rng.random() * size
        r, a0 = rng.uniform(11, 19), rng.uniform(0, 2 * math.pi)
        rgb = rng.choice(spec["bone"])
        for layer, (dx, dy, c, al) in enumerate(((1.2, 1.5, shadow, 0.35), (0, 0, rgb, 0.95))):
            for k in range(22):
                a = a0 + k * 0.07
                _blob(px, size, cx + math.cos(a) * r + dx, cy + math.sin(a) * r + dy,
                      1.9 - k * 0.04, c, al, 0.3)
    for _ in range(spec["long"]):
        x, y = rng.random() * size, rng.random() * size
        a, ln = rng.uniform(0, 2 * math.pi), rng.uniform(12, 26)
        w = rng.uniform(1.6, 2.5)
        x1, y1 = x + math.cos(a) * ln, y + math.sin(a) * ln
        _bone(px, size, x + 1.3, y + 1.6, x1 + 1.3, y1 + 1.6, w, shadow, 0.35)
        rgb = rng.choice(spec["bone"])
        _bone(px, size, x, y, x1, y1, w, rgb, 0.95)
        _line(px, size, x - math.sin(a) * w * 0.4, y + math.cos(a) * w * 0.4,
              x1 - math.sin(a) * w * 0.4, y1 + math.cos(a) * w * 0.4, _shade(rgb, -0.25), 0.5)
    for _ in range(spec["skulls"]):
        x, y = rng.random() * size, rng.random() * size
        a = rng.uniform(0, 2 * math.pi)
        rgb = rng.choice(spec["bone"])
        # Seen from above: the dome, the jaw narrowing ahead of it, and two
        # dark sockets between them.
        fx, fy = math.cos(a), math.sin(a)
        _blob(px, size, x + 2, y + 2.4, 8.6, shadow, 0.4, 0.5)
        _blob(px, size, x + fx * 6.5, y + fy * 6.5, 4.4, rgb, 0.95, 0.3)
        _blob(px, size, x, y, 7.5, rgb, 0.97, 0.25)
        _blob(px, size, x - 2.2, y - 2.2, 3.8, _shade(rgb, 0.15), 0.6, 0.8)
        for s in (-1, 1):
            _blob(px, size, x + fx * 5 - fy * 2.9 * s, y + fy * 5 + fx * 2.9 * s, 1.9, (40, 32, 24), 0.95, 0.2)
    return px


def _hewn(spec, size, rng):
    """Rock cut by hand: broad faces standing a little proud of one another,
    each worked from one side, so the pick marks lie in step across a face
    and turn at its edge. Every mark is a shallow scoop, dark where the point
    went in and lit on the lower lip."""
    lo, mid, hi = spec["stops"]
    field = fbm(size, 4, 4, rng)
    faces = [(rng.random() * size, rng.random() * size, rng.uniform(0, math.pi), rng.uniform(-0.1, 0.1))
             for _ in range(spec["faces"])]
    warp = fbm(size, 5, 3, rng)
    scale = size / 256.0

    def nearest(x, y):
        ds = sorted((math.hypot(_wrap_gap(x, f[0], size), _wrap_gap(y, f[1], size)), k) for k, f in enumerate(faces))
        return ds[0][1], ds[1][0] - ds[0][0]

    px = bytearray(size * size * 4)
    for y in range(size):
        for x in range(size):
            i = y * size + x
            # The ridge between two faces wanders with the noise; a straight
            # one would read as a joint between blocks.
            w = (warp[i] - 0.5) * 44 * scale
            k, gap = nearest((x + w) % size, (y - w) % size)
            v = clamp(0.5 + (field[i] - 0.5) * 1.3)
            rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            rgb = _shade(rgb, faces[k][3])
            if gap < 7 * scale:
                rgb = mix_rgb(rgb, spec["cut"], 0.45 * (1 - gap / (7 * scale)))
            _put(px, i, rgb)
    for _ in range(spec["marks"]):
        x, y = rng.random() * size, rng.random() * size
        a = faces[nearest(x, y)[0]][2] + rng.uniform(-0.2, 0.2)
        ln, wide = rng.uniform(5, 11) * scale, rng.uniform(1.5, 2.7) * scale
        n = max(2, int(ln / (1.4 * scale)))
        k = rng.uniform(0.2, 0.42)
        for s in range(n + 1):
            t = s / n
            ex, ey = x + math.cos(a) * ln * t, y + math.sin(a) * ln * t
            fade = k * (1 - 0.7 * t)
            _blob(px, size, ex + 0.9 * scale, ey + 1.7 * scale, wide, spec["lip"], fade * 0.5, 0.6)
            _blob(px, size, ex, ey, wide * (1 - 0.4 * t), spec["cut"], fade, 0.6)
    return px


def _vein(spec, size, rng):
    """Dark rock with the ore in it: veins of quartz that wander and pinch
    across the tile, the metal in clots along the middle of them, and fine
    strings of it running off into the rock either side."""
    lo, mid, hi = spec["stops"]
    field = fbm(size, 5, 4, rng)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 1.4)
        _put(px, i, mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0))
    scale = size / 256.0
    lean = rng.uniform(0.3, 0.9)
    for n in range(spec["veins"] + spec["strings"]):
        main = n < spec["veins"]
        x, y = rng.random() * size, rng.random() * size
        a = lean + rng.uniform(-0.35, 0.35) + (0 if main else rng.choice((-0.8, 0.8)))
        steps = int(size * (1.1 if main else 0.35) / (1.6 * scale))
        phase, wide = rng.uniform(0, 6.28), rng.uniform(4.5, 6.5) * scale
        course = []
        for k in range(steps):
            a += rng.uniform(-0.16, 0.16) + (lean - a) * 0.02
            x += math.cos(a) * 1.6 * scale
            y += math.sin(a) * 1.6 * scale
            # Pinched to nothing at both ends, and swelling and thinning
            # between them as a vein does.
            end = math.sin(math.pi * (k + 0.5) / steps)
            course.append((x, y, end * (0.62 + 0.38 * math.sin(phase + k * 0.09))))
        if main:
            for cx, cy, w in course:
                _blob(px, size, cx + 1.4, cy + 1.8, wide * w + 1.4, (30, 27, 28), 0.16, 0.6)
            for cx, cy, w in course:
                _blob(px, size, cx + rng.uniform(-1, 1), cy + rng.uniform(-1, 1), wide * w, spec["quartz"], 0.4, 0.5)
            for cx, cy, w in course:
                if rng.random() < 0.55:
                    rgb = rng.choice(spec["ore"])
                    ox, oy = cx + rng.uniform(-2, 2) * scale, cy + rng.uniform(-2, 2) * scale
                    _blob(px, size, ox, oy, wide * w * rng.uniform(0.25, 0.6), rgb, 0.85, 0.35)
                    if rng.random() < 0.3:
                        _blob(px, size, ox - 0.8, oy - 0.8, 1.1, (255, 240, 190), 0.8, 0.4)
        else:
            rgb = rng.choice(spec["ore"])
            for (ax, ay, w), (bx, by, _) in zip(course, course[1:]):
                _line(px, size, ax, ay, bx, by, rgb, 0.25 + 0.6 * w)
    return px


def _coal(spec, size, rng):
    """A coal seam underfoot: it breaks into blocks with flat, shining faces,
    so each piece is one tilted plane -- some catch the light, most do not --
    with a bright edge on the side towards it."""
    lo, mid, hi = spec["stops"]
    n = spec["cells"]
    cell = size / n
    pts = [[((cx + rng.uniform(0.1, 0.9)) * cell, (cy + rng.uniform(0.1, 0.9)) * cell,
             rng.uniform(0, 2 * math.pi), rng.random()) for cx in range(n)] for cy in range(n)]
    tone = fbm(size, 6, 3, rng)
    px = bytearray(size * size * 4)
    for y in range(size):
        gy = int(y / cell)
        for x in range(size):
            gx = int(x / cell)
            f1 = f2 = 1e9
            near = None
            for oy in (-2, -1, 0, 1, 2):
                for ox in (-2, -1, 0, 1, 2):
                    cx, cy = gx + ox, gy + oy
                    qx, qy, a, t = pts[cy % n][cx % n]
                    qx += (cx - cx % n) * cell
                    qy += (cy - cy % n) * cell
                    # City-block distance breaks the rock square, along its
                    # cleats, where the ordinary kind rounds it into cobbles.
                    d = abs(x - qx) + abs(y - qy) * 0.9
                    if d < f1:
                        f1, f2, near = d, f1, (qx, qy, a, t)
                    elif d < f2:
                        f2 = d
            i = y * size + x
            edge = (f2 - f1) / 2.0
            if edge < 0.8:
                _put(px, i, spec["joint"])
                continue
            qx, qy, a, t = near
            slope = ((x - qx) * math.cos(a) + (y - qy) * math.sin(a)) / cell
            v = clamp(0.4 + (t - 0.5) * 0.7 + slope * 0.5 + (tone[i] - 0.5) * 0.4)
            rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            if t > 0.72:
                rgb = mix_rgb(rgb, spec["gloss"], clamp(0.12 + slope * 0.9) * 0.6)
            if edge < 2.2 and (x - qx) + (y - qy) < 0:
                rgb = mix_rgb(rgb, spec["gloss"], 0.22)
            _put(px, i, rgb)
    return px


def _deck(spec, size, rng):
    """A ship's deck, holystoned pale: narrow planks run fore and aft, the
    seams between them payed with pitch, the butts shifted from one strake to
    the next so that no two joints lie side by side, and a pair of pegs
    either side of every joint where the plank is fastened to its beam."""
    lo, mid, hi = spec["stops"]
    n, beams = spec["strakes"], spec["butts"] * 2
    bh = size / n
    # A joint comes down on a beam, and three strakes pass before another
    # does on the same one: the shipwright's rule, and what makes it a deck
    # and not a floor.
    butts, tones = [], []
    start = rng.randrange(beams)
    for b in range(n):
        at = (start + b * 3) % beams
        butts.append([((at + k * spec["butts"]) % beams + 0.5) * size / beams for k in range(2)])
        tones.append([rng.random(), rng.random(), rng.random()])
    tone = fbm(size, 4, 3, rng)
    # The grain is noise drawn out along the plank: each strake reads a short
    # stretch of its row there and back, which also closes it on itself.
    fine = fbm(size, 32, 2, rng)
    px = bytearray(size * size * 4)
    for y in range(size):
        b = int(y / bh) % n
        yy = y - b * bh
        a0, a1 = sorted(butts[b])
        for x in range(size):
            i = y * size + x
            if yy < 1.5:
                _put(px, i, _shade(spec["pitch"], 0.10 * tone[i]))
                continue
            if min(_wrap_gap(x, a0, size), _wrap_gap(x, a1, size)) < 1.0:
                _put(px, i, spec["pitch"])
                continue
            t = tones[b][0 if a0 <= x < a1 else 1]
            g = fine[y * size + int(size / 2 * (1 + math.sin(2 * math.pi * x / size)) * 0.2 + tones[b][2] * size) % size]
            v = clamp(0.5 + (t - 0.5) * 0.75 + (tone[i] - 0.5) * 0.5 + (g - 0.5) * 0.5)
            rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            if yy < 2.7:
                rgb = _shade(rgb, 0.14)
            elif yy > bh - 1.2:
                rgb = _shade(rgb, -0.16)
            _put(px, i, rgb)
    for b in range(n):
        for a in butts[b]:
            for dx in (-4.5, 4.5):
                for dy in (0.34, 0.74):
                    _blob(px, size, a + dx, b * bh + 1.4 + (bh - 1.4) * dy, 1.5, spec["peg"], 0.85, 0.4)
    return px


def _shavings(spec, size, rng):
    """The floor of a yard where timber is being worked: trodden earth under
    sawdust, the square chips an adze throws, and over them the long curls
    off a plane, each rolled up on itself and lit along the top of the roll."""
    lo, mid, hi = spec["stops"]
    field, dust = fbm(size, 5, 4, rng), fbm(size, 3, 4, rng)
    scale = size / 256.0
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 1.4)
        rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
        _put(px, i, mix_rgb(rgb, spec["dust"], clamp((dust[i] - 0.36) * 2.4) * 0.6))
    for _ in range(spec["flakes"]):
        x, y, a = rng.random() * size, rng.random() * size, rng.uniform(0, math.pi)
        ln, wide = rng.uniform(1.5, 4.5) * scale, rng.uniform(1.0, 1.9) * scale
        rgb = _shade(rng.choice(spec["chips"]), rng.uniform(-0.22, 0.08))
        for k in range(3):
            t = (k - 1) * ln * 0.5
            _blob(px, size, x + math.cos(a) * t + 0.9, y + math.sin(a) * t + 1.2, wide, spec["under"], 0.3, 0.6)
        for k in range(3):
            t = (k - 1) * ln * 0.5
            _blob(px, size, x + math.cos(a) * t, y + math.sin(a) * t, wide, rgb, 0.85, 0.35)
    for _ in range(spec["curls"]):
        x, y, a = rng.random() * size, rng.random() * size, rng.uniform(0, 2 * math.pi)
        r, turn = rng.uniform(2.6, 6.4) * scale, rng.choice((-1, 1))
        rgb, wide = rng.choice(spec["chips"]), rng.uniform(1.2, 2.1) * scale
        sweep = rng.uniform(3.6, 7.6)
        steps = int(sweep * r / (0.8 * scale)) + 2
        course = []
        for k in range(steps):
            t = k / (steps - 1)
            rr = r * (1.25 - 0.8 * t)
            course.append((x + math.cos(a + turn * sweep * t) * rr, y + math.sin(a + turn * sweep * t) * rr, t))
        for cx, cy, _t in course:
            _blob(px, size, cx + 1.3 * scale, cy + 1.7 * scale, wide, spec["under"], 0.28, 0.7)
        for cx, cy, t in course:
            lit = ((x - cx) + (y - cy)) / (r * 2.5)
            _blob(px, size, cx, cy, wide, _shade(rgb, clamp(lit * 0.4, -0.35, 0.35)), 0.9, 0.35)
    return px


def _sailcloth(spec, size, rng):
    """Canvas spread out to be cut: cloths a couple of feet wide lapped and
    sewn edge to edge with two rows of stitching, the weave just showing, and
    the soft creases of a sail that has been folded and unfolded."""
    lo, mid, hi = spec["stops"]
    n = spec["cloths"]
    cw = size / n
    tone, warped = fbm(size, 3, 4, rng), fbm(size, 4, 2, rng)
    weave = fbm(size, 64, 1, rng)
    tones = [rng.uniform(-0.12, 0.12) for _ in range(n)]
    # Creases: lines at whole wave numbers, so they meet themselves at the
    # edge of the tile, bent a little by the noise.
    folds = [(0, 2, rng.random()), (1, 1, rng.random()), (1, -2, rng.random())]
    lap = 9.0 * size / 256.0
    px = bytearray(size * size * 4)
    for y in range(size):
        for x in range(size):
            i = y * size + x
            c = int(x / cw) % n
            u = x - c * cw
            v = 0.5 + tones[c] + (tone[i] - 0.5) * 0.7 + (weave[i] - 0.5) * 0.22
            v += 0.05 if (x + y) % 2 else -0.05
            for kx, ky, ph in folds:
                f = (kx * x + ky * y) / size + ph + (warped[i] - 0.5) * 0.10
                f = (f - math.floor(f)) - 0.5
                if abs(f) < 0.030:
                    v += (0.30 if f < 0 else -0.34) * (1 - abs(f) / 0.030)
            v = clamp(v)
            rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            if u < lap:
                # Two thicknesses: a shade darker, a hard edge each side.
                rgb = _shade(rgb, -0.07)
                if u < 1.0 or lap - 1.0 <= u:
                    rgb = mix_rgb(rgb, spec["seam"], 0.7)
            elif u < lap + 3:
                rgb = _shade(rgb, -0.10 * (1 - (u - lap) / 3))
            _put(px, i, rgb)
    pitch = size / 42.0
    for c in range(n):
        for side in (0.27, 0.73):
            x = c * cw + lap * side
            for k in range(42):
                y = (k + 0.5 * (side > 0.5)) * pitch
                _line(px, size, x - 1.2, y, x + 1.2, y + pitch * 0.5, spec["stitch"], 0.8)
    return px


def _savanna(spec, size, rng):
    """Open grassland from a long way up: dry gold grass, greener where the
    ground dips and worn to red earth in places, combed into tussocks, and
    dotted about it the flat crowns of thorn trees standing well apart, each
    with its shadow lying clear of it -- which is what says they are trees on
    a plain and not bushes in a wood."""
    lo, mid, hi = spec["stops"]
    field, damp = fbm(size, 4, 5, rng), fbm(size, 3, 4, rng)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 1.5)
        c = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
        c = mix_rgb(c, spec["green"], clamp((damp[i] - 0.52) * 4.0) * 0.6)
        c = mix_rgb(c, spec["earth"], clamp((0.40 - damp[i]) * 5.0) * 0.55)
        _put(px, i, c)
    scale = size / 256.0
    for _ in range(int(spec["tussocks"] * scale * scale) + 10):
        cx, cy = rng.random() * size, rng.random() * size
        for _ in range(rng.randint(2, 4)):
            a = -math.pi / 2 + rng.gauss(0, 0.5)
            ln = rng.uniform(2.5, 5.0) * max(0.6, scale)
            x = cx + rng.uniform(-2, 2) * scale
            _line(px, size, x, cy, x + math.cos(a) * ln, cy + math.sin(a) * ln, rng.choice(spec["blades"]), 0.5)
    # Kept apart from each other, round the seam as well as across the tile.
    trees = []
    for _ in range(400):
        if len(trees) >= int(spec["trees"] * scale * scale) + 3:
            break
        x, y = rng.random() * size, rng.random() * size
        if all(math.hypot(_wrap_gap(x, u, size), _wrap_gap(y, w, size)) > 27 * scale for u, w in trees):
            trees.append((x, y))
    for x, y in trees:
        r = rng.uniform(5.5, 9.5) * max(0.5, scale)
        c = rng.choice(spec["crowns"])
        _blob(px, size, x + r * 0.75, y + r * 0.85, r, (84, 68, 38), 0.5, 0.35)
        for k in range(5):
            a = k * 2 * math.pi / 5 + rng.uniform(-0.4, 0.4)
            bx, by = x + math.cos(a) * r * 0.45, y + math.sin(a) * r * 0.4
            _blob(px, size, bx, by, r * 0.62, _shade(c, rng.uniform(-0.14, 0.06)), 0.95, 0.25)
        _blob(px, size, x - r * 0.3, y - r * 0.3, r * 0.5, _shade(c, 0.3), 0.55, 0.7)
    return px


def _mangrove(spec, size, rng):
    """A mangrove coast: still green water and mud banks with low dark trees
    wading in it, their roots arching out all round them into the water, so
    the channels between wander and never quite close."""
    lo, mid, hi = spec["stops"]
    field, bank = fbm(size, 5, 4, rng), fbm(size, 7, 3, rng)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 1.4)
        c = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
        _put(px, i, mix_rgb(c, spec["mud"], clamp((bank[i] - 0.50) * 7.0) * 0.7))
    scale = size / 256.0
    crowns = []
    for _ in range(int(spec["crowns_n"] * scale * scale) + 8):
        x, y = rng.random() * size, rng.random() * size
        if bank[(int(y) % size) * size + int(x) % size] > 0.45:
            crowns.append((x, y, rng.uniform(5.0, 10.0) * max(0.5, scale), rng.choice(spec["crowns"])))
    # Every tree's roots before any tree's leaves, or a root lies on a crown.
    for x, y, r, _ in crowns:
        for k in range(9):
            a = k * 2 * math.pi / 9 + rng.uniform(-0.25, 0.25)
            ln = r * rng.uniform(1.25, 1.65)
            x1, y1 = x + math.cos(a) * ln, y + math.sin(a) * ln
            _line(px, size, x, y + 1, x1, y1 + 1, _shade(lo, -0.4), 0.5)
            _line(px, size, x, y, x1, y1, spec["root"], 0.9)
    for x, y, r, c in crowns:
        _blob(px, size, x + r * 0.2, y + r * 0.3, r, _shade(lo, -0.4), 0.55, 0.4)
        _blob(px, size, x, y, r * 0.86, c, 0.9, 0.35)
        _blob(px, size, x - r * 0.3, y - r * 0.3, r * 0.4, _shade(c, 0.28), 0.5, 0.7)
    return px


def _autumn(spec, size, rng):
    """The broadleaf wood in its turn: crowns shoulder to shoulder in amber,
    russet and gold with a few still green, and here and there a tree already
    bare, its branches grey over the fallen leaves."""
    lo, mid, hi = spec["stops"]
    field, turn = fbm(size, 6, 4, rng), fbm(size, 3, 3, rng)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 1.6)
        _put(px, i, mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0))
    scale = size / 256.0
    n = len(spec["crowns"])
    for _ in range(int(spec["crowns_n"] * scale * scale) + 4):
        x, y = rng.random() * size, rng.random() * size
        r = rng.uniform(5.0, 11.0) * max(0.5, scale)
        # Neighbours tend to turn together, so the wood is in drifts of colour
        # rather than evenly speckled.
        v = turn[(int(y) % size) * size + int(x) % size]
        c = spec["crowns"][int(clamp(0.5 + (v - 0.5) * 2.4 + rng.gauss(0, 0.16), 0.0, 0.999) * n)]
        c = _shade(c, rng.uniform(-0.1, 0.08))
        _blob(px, size, x + r * 0.25, y + r * 0.4, r, _shade(lo, -0.4), 0.6, 0.4)
        _blob(px, size, x, y, r * 0.88, c, 0.88, 0.35)
        _blob(px, size, x - r * 0.3, y - r * 0.3, r * 0.42, _shade(c, 0.28), 0.5, 0.7)
    for _ in range(int(spec["bare"] * scale * scale) + 1):
        x, y = rng.random() * size, rng.random() * size
        r = rng.uniform(5.0, 8.0) * max(0.5, scale)
        _blob(px, size, x, y, r * 1.1, lo, 0.75, 0.6)
        for k in range(7):
            a = k * 2 * math.pi / 7 + rng.uniform(-0.3, 0.3)
            x1, y1 = x + math.cos(a) * r * 0.6, y + math.sin(a) * r * 0.6
            _line(px, size, x, y, x1, y1, spec["twig"], 0.9)
            for s in (-0.45, 0.45):
                _line(px, size, x1, y1, x1 + math.cos(a + s) * r * 0.5, y1 + math.sin(a + s) * r * 0.5, spec["twig"], 0.75)
    return px


def _steppe(spec, size, rng):
    """Short grass to the horizon from high up: dull green going to straw
    where the ground is drier, every blade combed one way by the same wind,
    low dark shrubs in ones and twos and a scatter of grey stones. The comb
    is what tells it from a meadow, which grows every way at once."""
    lo, mid, hi = spec["stops"]
    field, dry = fbm(size, 4, 5, rng), fbm(size, 3, 4, rng)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 1.3)
        c = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
        _put(px, i, mix_rgb(c, spec["dry"], clamp((dry[i] - 0.45) * 3.5) * 0.7))
    scale = size / 256.0
    wind = rng.uniform(-0.5, 0.5)
    for _ in range(int(spec["strands"] * scale * scale) + 20):
        x, y = rng.random() * size, rng.random() * size
        a = wind + rng.gauss(0, 0.18)
        ln = rng.uniform(3.0, 7.0) * max(0.5, scale)
        _line(px, size, x, y, x + math.cos(a) * ln, y + math.sin(a) * ln, rng.choice(spec["blades"]), 0.55)
    for _ in range(int(spec["shrubs"] * scale * scale) + 2):
        x, y = rng.random() * size, rng.random() * size
        for k in range(rng.choice((1, 1, 2))):
            r = rng.uniform(1.6, 3.0) * max(0.5, scale)
            bx, by = x + k * r * 2.2, y + rng.uniform(-1, 1) * r
            _blob(px, size, bx + r * 0.6, by + r * 0.7, r, _shade(lo, -0.35), 0.45, 0.5)
            _blob(px, size, bx, by, r, spec["shrub"], 0.85, 0.4)
    for _ in range(int(spec["stones"] * scale * scale) + 1):
        x, y = rng.random() * size, rng.random() * size
        r = rng.uniform(1.0, 2.2) * max(0.5, scale)
        _blob(px, size, x + r * 0.5, y + r * 0.6, r, _shade(lo, -0.4), 0.4, 0.5)
        _blob(px, size, x, y, r, spec["stone"], 0.9, 0.3)
    return px


def _glacier(spec, size, rng):
    """A river of ice: blue-white with the faint bands of its flow, a dusty
    stripe of moraine carried down it, and crevasses opening across the flow
    in fields where the ice is stretched -- each a dark blue slot bowed down
    the glacier with a lit lip on its far side. Without the crevasses it is
    a snowfield."""
    lo, mid, hi = spec["stops"]
    field = fbm(size, 4, 5, rng)
    bend = fbm(size, 2, 3, rng)
    grit = fbm(size, 16, 2, rng)
    stretch = fbm(size, 3, 3, rng)
    px = bytearray(size * size * 4)
    # The flow runs down the tile and the bands follow it, bent; they tile
    # because the bend is a tiling field and there are a whole number of them.
    for y in range(size):
        for x in range(size):
            i = y * size + x
            v = clamp(0.5 + (field[i] - 0.5) * 1.1)
            c = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            u = x / size + (bend[i] - 0.5) * 0.45
            flow = abs(((u * 3.0) % 1.0) - 0.5) * 2.0
            c = mix_rgb(c, lo, clamp((flow - 0.7) * 3.0) * 0.3)
            # One moraine to the tile, ragged at its edges with grit.
            m = abs((u % 1.0) - 0.5) * 2.0
            edge = 0.9 + (grit[i] - 0.5) * 0.12
            c = mix_rgb(c, spec["moraine"], clamp((m - edge - 0.03) * 14.0) * (0.25 + grit[i] * 0.35))
            _put(px, i, c)
    scale = size / 256.0
    placed = 0
    for _ in range(int(spec["crevasses"] * scale * scale) * 6 + 30):
        if placed >= int(spec["crevasses"] * scale * scale) + 6:
            break
        x, y = rng.random() * size, rng.random() * size
        st = stretch[(int(y) % size) * size + int(x) % size]
        if st < 0.55:
            continue
        placed += 1
        half = rng.uniform(8.0, 20.0) * max(0.5, scale) * (0.4 + st)
        sag = half * rng.uniform(0.06, 0.16)
        wide = 0.4 + st * 0.9
        # Square to the flow where the ice bends, so a field fans a little.
        a = (bend[(int(y) % size) * size + int(x) % size] - 0.5) * 0.9
        ca, sa = math.cos(a), math.sin(a)
        prev = None
        for k in range(13):
            t = k / 12.0 * 2 - 1
            ox, oy = t * half, (1 - t * t) * sag
            px_, py_ = x + ox * ca - oy * sa, y + ox * sa + oy * ca
            if prev:
                # Widest in the middle, closing to nothing at the ends.
                w = wide * (1 - t * t) * max(0.5, scale)
                _line(px, size, prev[0], prev[1] - w - 0.8, px_, py_ - w - 0.8, spec["lip"], 0.85)
                for o in range(int(w * 2) + 1):
                    _line(px, size, prev[0], prev[1] - w + o, px_, py_ - w + o,
                          _shade(spec["crack"], -0.2 + o / (w * 2 + 1) * 0.45), 0.9)
            prev = (px_, py_)
    return px


def _canyon(spec, size, rng):
    """Mesa country cut by gorges: a warm rock plateau with deep winding
    slots worn into it, the wall facing the light lit pale and the one away
    from it in red shadow, a dark floor and now and then water at the
    bottom. A slot is drawn by depth, so its walls slope the way a canyon's
    do and not as a painted line."""
    lo, mid, hi = spec["stops"]
    field = fbm(size, 5, 4, rng)
    cut = warp(ridged(size, 3, 3, rng), size, fbm(size, 6, 3, rng), fbm(size, 6, 3, rng), size * 0.08)
    scrub = fbm(size, 8, 3, rng)
    depth = [clamp((v - 0.80) * 6.0) for v in cut]
    px = bytearray(size * size * 4)
    for y in range(size):
        for x in range(size):
            i = y * size + x
            v = clamp(0.5 + (field[i] - 0.5) * 1.4)
            c = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            # Strata: the plateau's rock in thin bands, which the walls cut.
            c = _shade(c, math.sin((field[i] * 9.0) * math.pi) * 0.06)
            d = depth[i]
            if d > 0:
                # Light from the top left: deeper towards the light is a wall
                # in shadow, deeper away from it is a wall in sun.
                back = depth[((y - 1) % size) * size + (x - 1) % size]
                fwd = depth[((y + 1) % size) * size + (x + 1) % size]
                slope = fwd - back
                wall = spec["shadow"] if slope > 0 else spec["lit"]
                c = mix_rgb(c, wall, clamp(abs(slope) * 6.0) * 0.8)
                c = mix_rgb(c, spec["floor"], clamp((d - 0.6) * 2.5) * 0.8)
                if cut[i] > 0.985:
                    c = mix_rgb(c, spec["water"], 0.75)
            elif scrub[i] > 0.66:
                c = mix_rgb(c, spec["scrub"], clamp((scrub[i] - 0.66) * 5.0) * 0.5)
            _put(px, i, c)
    return px


def _cloudforest(spec, size, rng):
    """A forest in the cloud, high on a wet mountain: dark crowns packed
    close and furred with moss, the stars of tree ferns in the gaps, and the
    cloud itself lying over it in drifts that thin and thicken. Without the
    mist it is a jungle; the mist is the whole point."""
    lo, mid, hi = spec["stops"]
    field, mist = fbm(size, 6, 4, rng), fbm(size, 3, 4, rng)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 1.6)
        _put(px, i, mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0))
    scale = size / 256.0
    for _ in range(int(spec["crowns_n"] * scale * scale) + 4):
        x, y = rng.random() * size, rng.random() * size
        r = rng.uniform(4.0, 9.0) * max(0.5, scale)
        c = _shade(rng.choice(spec["crowns"]), rng.uniform(-0.12, 0.06))
        _blob(px, size, x + r * 0.25, y + r * 0.4, r, _shade(lo, -0.45), 0.6, 0.4)
        _blob(px, size, x, y, r * 0.86, c, 0.9, 0.35)
        _blob(px, size, x - r * 0.3, y - r * 0.32, r * 0.38, _shade(c, 0.22), 0.45, 0.7)
    for _ in range(int(spec["ferns"] * scale * scale) + 1):
        x, y = rng.random() * size, rng.random() * size
        r = rng.uniform(4.0, 6.5) * max(0.5, scale)
        turn = rng.random() * math.pi
        for k in range(7):
            a = turn + k * 2 * math.pi / 7
            _line(px, size, x, y, x + math.cos(a) * r, y + math.sin(a) * r, spec["fern"], 0.85)
        _blob(px, size, x, y, 1.2 * max(0.5, scale), _shade(spec["fern"], -0.4), 0.8, 0.3)
    # The cloud last, over everything, and never quite opaque: the wood is
    # always there under it.
    for i in range(size * size):
        a = clamp((mist[i] - 0.48) * 2.6) * 0.72
        if a > 0:
            j = i * 4
            m = spec["mist"]
            px[j] = int(px[j] + (m[0] - px[j]) * a)
            px[j + 1] = int(px[j + 1] + (m[1] - px[j + 1]) * a)
            px[j + 2] = int(px[j + 2] + (m[2] - px[j + 2]) * a)
    return px


def _terrazzo(spec, size, rng):
    """Chips of marble and stone set in pale mortar and ground flat, laid in
    bays between brass strips. The strips are what let a floor this busy be
    laid at all -- they take the shrinkage -- and they are what tell it from
    gravel at a glance: two bays to a tile each way, so the strips line up."""
    lo, mid, hi = spec["stops"]
    field = fbm(size, 4, 4, rng)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 1.2)
        _put(px, i, mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0))
    scale = size / 256.0
    for _ in range(int(spec["chips_n"] * scale * scale) + 10):
        x, y = rng.random() * size, rng.random() * size
        c = _shade(rng.choice(spec["chips"]), rng.uniform(-0.08, 0.08))
        r = rng.choice((0.7, 0.9, 1.1, 1.4, 1.8, 2.6)) * max(0.5, scale)
        # Two overlapping blobs make a chip angular enough to read as broken
        # stone and not a dot.
        a = rng.random() * math.pi
        _blob(px, size, x, y, r, c, 0.95, 0.15)
        _blob(px, size, x + math.cos(a) * r * 0.7, y + math.sin(a) * r * 0.7, r * 0.75, c, 0.95, 0.15)
    bay = size // 2
    for k in range(2):
        at = k * bay
        for t in range(size):
            for o, col, al in ((-1, _shade(lo, -0.3), 0.35), (0, spec["strip"], 0.95), (1, spec["strip_lit"], 0.7)):
                for x, y in ((at + o, t), (t, at + o)):
                    j = ((y % size) * size + (x % size)) * 4
                    px[j] = int(px[j] + (col[0] - px[j]) * al)
                    px[j + 1] = int(px[j + 1] + (col[1] - px[j + 1]) * al)
                    px[j + 2] = int(px[j + 2] + (col[2] - px[j + 2]) * al)
    return px


def _rockpools(spec, size, rng):
    """The shore at low tide: dark rock left wet, worn into hollows that
    keep the sea, each pool deeper and bluer to its middle with a pale wet
    rim, weed hanging at its edges and the dry rock between crusted with
    barnacles. A pool is a hollow in the rock's own field, so the pools sit
    in the low places and run together where the rock is low."""
    lo, mid, hi = spec["stops"]
    rock = warp(ridged(size, 5, 4, rng), size, fbm(size, 6, 3, rng), fbm(size, 6, 3, rng), size * 0.05)
    low = fbm(size, 4, 4, rng)
    px = bytearray(size * size * 4)
    level = 0.42
    for y in range(size):
        for x in range(size):
            i = y * size + x
            v = clamp(0.5 + (rock[i] - 0.5) * 1.5)
            c = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            h = low[i]
            if h < level:
                d = clamp((level - h) * 6.0)
                c = mix_rgb(spec["water"], spec["deep"], d)
                # Light from the top left: the rim the light falls past is in
                # the water's shade, the far one catches it.
                if d < 0.25:
                    back = low[((y - 2) % size) * size + (x - 2) % size]
                    c = mix_rgb(c, spec["sheen"] if back > h else _shade(lo, -0.3), (0.25 - d) * 2.4)
            elif h < level + 0.03:
                # Wet rock round the pool, darker and with a shine.
                c = mix_rgb(_shade(c, -0.25), spec["sheen"], 0.12)
            _put(px, i, c)
    scale = size / 256.0
    # Weed where the pool meets the rock, barnacles only on rock that is dry.
    placed = 0
    for _ in range(4000):
        if placed >= int(160 * scale * scale) + 4:
            break
        x, y = rng.random() * size, rng.random() * size
        h = low[(int(y) % size) * size + int(x) % size]
        if abs(h - level) > 0.02:
            continue
        placed += 1
        _blob(px, size, x, y, rng.uniform(1.5, 3.2) * max(0.5, scale), rng.choice(spec["weed"]), 0.8, 0.5)
    for _ in range(int(900 * scale * scale) + 4):
        x, y = rng.random() * size, rng.random() * size
        if low[(int(y) % size) * size + int(x) % size] < level + 0.05:
            continue
        _blob(px, size, x, y, rng.uniform(0.6, 1.1) * max(0.5, scale), spec["barnacle"], 0.75, 0.3)
    return px


def _orchard(spec, size, rng):
    """An orchard in spring from above: fruit trees planted on a grid, every
    other row set over by half a tree so the rows read on the diagonal as well,
    each crown a froth of blossom over its leaves with its shadow cast to the
    south-east, and petals already down on the grass under them. A whole
    number of rows each way, so the planting runs on across the seam."""
    lo, mid, hi = spec["stops"]
    field = fbm(size, 5, 4, rng)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 1.3)
        _put(px, i, mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0))
    scale = size / 256.0
    rows = spec["rows"]
    pitch = size / rows
    trees = []
    for row in range(rows):
        for col in range(rows):
            x = (col + (0.5 if row % 2 else 0.0)) * pitch + rng.uniform(-0.06, 0.06) * pitch
            y = (row + 0.5) * pitch + rng.uniform(-0.06, 0.06) * pitch
            trees.append((x, y, pitch * rng.uniform(0.36, 0.42)))
    # Petals fall under and downwind of the trees, never evenly.
    for x, y, r in trees:
        for _ in range(int(40 * scale * scale) + 6):
            a, d = rng.random() * 2 * math.pi, r * (0.6 + rng.random() * 0.9)
            _blob(px, size, x + math.cos(a) * d + r * 0.3, y + math.sin(a) * d + r * 0.3,
                  max(0.6, 0.9 * scale), rng.choice(spec["blossom"]), 0.7, 0.4)
    for x, y, r in trees:
        _blob(px, size, x + r * 0.35, y + r * 0.45, r, _shade(lo, -0.5), 0.55, 0.5)
        _blob(px, size, x, y, r * 0.9, spec["leaf"], 0.95, 0.35)
        _blob(px, size, x, y, max(1.0, r * 0.12), spec["trunk"], 0.7, 0.3)
        for _ in range(int(26 * max(0.5, scale)) + 4):
            a, d = rng.random() * 2 * math.pi, r * 0.75 * math.sqrt(rng.random())
            c = rng.choice(spec["blossom"])
            # Lit from the top left: blossom on that side is the palest.
            lift = 0.15 if math.cos(a) + math.sin(a) < 0 else -0.08
            _blob(px, size, x + math.cos(a) * d, y + math.sin(a) * d, r * rng.uniform(0.18, 0.3),
                  _shade(c, lift), 0.85, 0.5)
    return px


def _ruts(spec, size, rng):
    """A cart track off the paved road: bare packed earth worn into two pairs
    of ruts by wheels on a fixed gauge, a ridge of grass left down the middle
    where no wheel and few feet go, and rain standing in the ruts. It runs
    across the tile, as the vineyard's rows do, so it carries on over the seam
    and a brush laid along a road reads as one."""
    lo, mid, hi = spec["stops"]
    field = fbm(size, 6, 4, rng)
    wob = fbm(size, 3, 2, rng)
    pud = fbm(size, 5, 3, rng)
    px = bytearray(size * size * 4)
    # Two tracks to a tile, each a pair of ruts either side of a grass ridge.
    lanes = 2
    pitch = size / lanes
    gauge = pitch * 0.32
    for y in range(size):
        for x in range(size):
            i = y * size + x
            # The ruts wander a little; the wander is read off a field that
            # wraps, so it meets itself at the seam.
            yy = (y + (wob[(y % size) * size + x] - 0.5) * pitch * 0.12) % pitch
            off = yy - pitch * 0.5
            rut = min(abs(off - gauge * 0.5), abs(off + gauge * 0.5))
            depth = clamp(1.0 - rut / (pitch * 0.06))
            ridge = clamp(1.0 - abs(off) / (pitch * 0.1))
            v = clamp(0.6 + (field[i] - 0.5) * 1.0 - depth * 0.55)
            c = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            # A rut has a lit far lip and a shaded near one, light from the north.
            lip = (off - gauge * 0.5) if abs(off - gauge * 0.5) < abs(off + gauge * 0.5) else (off + gauge * 0.5)
            if depth > 0.2:
                c = _shade(c, 0.12 * depth if lip > 0 else -0.18 * depth)
            grass = mix_rgb(spec["grass"][0], spec["grass"][1], field[i])
            c = mix_rgb(c, grass, ridge * clamp((field[i] - 0.3) * 5.0) * 0.9)
            # The verge between tracks is grassed too, more thinly.
            verge = clamp((abs(off) - pitch * 0.3) / (pitch * 0.12))
            c = mix_rgb(c, mix_rgb(spec["grass"][2], spec["grass"][1], field[i]),
                        verge * clamp((field[i] - 0.36) * 4.0) * 0.85)
            # Water stands only in the bottom of a rut, in its low places.
            if depth > 0.45 and pud[i] < 0.47:
                w = clamp((0.47 - pud[i]) * 8.0)
                c = mix_rgb(c, mix_rgb(spec["puddle"], spec["sky"], clamp((0.5 - rut / pitch) * 0.5)), w * 0.9)
            _put(px, i, c)
    scale = size / 256.0
    for _ in range(int(500 * scale * scale) + 4):
        _blob(px, size, rng.random() * size, rng.random() * size, rng.uniform(0.5, 1.0) * max(0.5, scale),
              _shade(lo, rng.uniform(-0.3, 0.25)), 0.55, 0.3)
    return px


def _duckweed(spec, size, rng):
    """Still dark water gone green with duckweed: thousands of tiny fronds
    drawn together by the wind into mats with clear water left in leads
    between them, the edges of a mat breaking up into loose specks. The mats
    are a threshold on one wrapping field, so they run over the seam."""
    lo, mid, hi = spec["stops"]
    field = fbm(size, 4, 4, rng)
    mats = warp(fbm(size, 3, 4, rng), size, fbm(size, 6, 3, rng), fbm(size, 6, 3, rng), size * 0.06)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 1.4)
        c = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
        # The open water holds a little sky.
        c = mix_rgb(c, spec["sheen"], clamp((field[i] - 0.62) * 1.5) * 0.35)
        _put(px, i, c)
    scale = size / 256.0
    for _ in range(int(9000 * scale * scale) + 20):
        x, y = rng.random() * size, rng.random() * size
        m = mats[(int(y) % size) * size + int(x) % size]
        # Dense in the mats, thinning to a scatter at their edges.
        if m < 0.5 and rng.random() > clamp((m - 0.38) * 8.0):
            continue
        c = _shade(rng.choice(spec["weed"]), rng.uniform(-0.12, 0.12))
        _blob(px, size, x, y, rng.uniform(0.7, 1.3) * max(0.5, scale), c, 0.95, 0.3)
    return px


def _trodden(spec, size, rng):
    """A fairground green on the second day: the grass worn through to earth
    along the ways the crowd has walked, the ways running together where the
    booths drew people, mud in the low places of the bare ground, and the
    leavings of a fair -- a scrap of paper, a ribbon, a dropped straw -- in
    the grass beside them. The ways are a crease in one wrapping field, so
    they cross the seam and meet themselves."""
    lo, mid, hi = spec["stops"]
    field = fbm(size, 6, 4, rng)
    ways = warp(ridged(size, 3, 3, rng), size, fbm(size, 5, 3, rng), fbm(size, 5, 3, rng), size * 0.08)
    wet = fbm(size, 4, 3, rng)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 1.3)
        c = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
        # Worn to earth on the crease, thinning to trampled grass beside it;
        # the field breaks the edge up so a way never has a ruled side.
        wear = clamp((ways[i] - 0.84 + (field[i] - 0.5) * 0.12) * 9.0)
        earth = mix_rgb(spec["bare"][1], spec["bare"][2], field[i])
        c = mix_rgb(_shade(c, -0.08 * clamp(wear * 3.0)), earth, wear)
        if wear > 0.6 and wet[i] < 0.4:
            c = mix_rgb(c, spec["mud"], clamp((0.4 - wet[i]) * 6.0) * 0.8)
        _put(px, i, c)
    scale = size / 256.0
    # Grass blades flattened the way the crowd went, so a few lighter strokes
    # rather than an even scatter.
    for _ in range(int(1600 * scale * scale) + 8):
        x, y = rng.random() * size, rng.random() * size
        k = (int(y) % size) * size + int(x) % size
        if ways[k] > 0.82:
            continue
        a = rng.uniform(-0.5, 0.5) + 0.6
        ln = rng.uniform(1.5, 3.5) * max(0.6, scale)
        _line(px, size, x, y, x + math.cos(a) * ln, y + math.sin(a) * ln, _shade(hi, rng.uniform(0.0, 0.25)), 0.5)
    for _ in range(int(18 * scale * scale) + 2):
        x, y = rng.random() * size, rng.random() * size
        c = rng.choice(spec["litter"])
        a = rng.random() * math.pi
        ln = rng.uniform(1.5, 3.0) * max(0.6, scale)
        _line(px, size, x, y, x + math.cos(a) * ln, y + math.sin(a) * ln, c, 0.85)
        _line(px, size, x, y + 1, x + math.cos(a) * ln, y + 1 + math.sin(a) * ln, c, 0.6)
    return px


def _sawdust(spec, size, rng):
    """Sawdust shovelled down for a booth, a show ring or a taproom floor: a
    fine pale grain laid thick and raked into soft drifts, the rake's tines
    still showing in places, and the boot prints of everyone since pressed
    darker into it."""
    lo, mid, hi = spec["stops"]
    field = fbm(size, 8, 4, rng)
    drift = fbm(size, 3, 3, rng)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 0.8 + (drift[i] - 0.5) * 1.2)
        _put(px, i, mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0))
    scale = size / 256.0
    # Rake marks: a few sweeps of four tines, each a shallow arc.
    for _ in range(int(5 * scale) + 2):
        cx, cy = rng.random() * size, rng.random() * size
        rad = rng.uniform(40, 90) * scale
        a0 = rng.random() * 2 * math.pi
        span = rng.uniform(0.5, 0.9)
        for t in range(4):
            rr = rad + t * 3.0 * max(0.6, scale)
            n = 24
            for k in range(n):
                a1, a2 = a0 + span * k / n, a0 + span * (k + 1) / n
                _line(px, size, cx + math.cos(a1) * rr, cy + math.sin(a1) * rr,
                      cx + math.cos(a2) * rr, cy + math.sin(a2) * rr, _shade(lo, -0.12), 0.35)
    for _ in range(int(7000 * scale * scale) + 20):
        _blob(px, size, rng.random() * size, rng.random() * size, rng.uniform(0.5, 0.9) * max(0.6, scale),
              rng.choice(spec["fleck"]), 0.7, 0.3)
    # Boot prints walk across it in short trails, left and right in turn.
    for _ in range(int(4 * scale) + 2):
        x, y = rng.random() * size, rng.random() * size
        a = rng.random() * 2 * math.pi
        stride = rng.uniform(13, 17) * max(0.6, scale)
        for k in range(rng.randint(4, 7)):
            side = 1 if k % 2 else -1
            px_, py_ = x + math.cos(a) * stride * k - math.sin(a) * side * 3.5 * scale, \
                y + math.sin(a) * stride * k + math.cos(a) * side * 3.5 * scale
            for j in (-1.6, -0.5, 0.6, 1.6):
                _blob(px, size, px_ + math.cos(a) * j * 1.6 * scale, py_ + math.sin(a) * j * 1.6 * scale,
                      2.2 * max(0.6, scale), spec["board"], 0.4, 0.6)
    return px


def _lavender(spec, size, rng):
    """A lavender field in flower from above: round bushes planted close in
    rows, each a dome of grey-green stems with the purple spikes standing up
    out of it, lit from the north-west and shadowed to the south-east, and a
    strip of dry earth between the rows. A whole number of rows, and of
    bushes to a row, so the planting carries on over the seam."""
    lo, mid, hi = spec["stops"]
    field = fbm(size, 6, 4, rng)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 1.2)
        _put(px, i, mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0))
    scale = size / 256.0
    rows = spec["rows"]
    pitch = size / rows
    per = rows + 2
    step = size / per
    r0 = pitch * 0.47
    for row in range(rows):
        cy = (row + 0.5) * pitch
        off = rng.uniform(0, step)
        for k in range(per):
            x = k * step + off + rng.uniform(-0.08, 0.08) * step
            y = cy + rng.uniform(-0.05, 0.05) * pitch
            r = r0 * rng.uniform(0.9, 1.08)
            _blob(px, size, x + r * 0.3, y + r * 0.35, r, _shade(lo, -0.45), 0.55, 0.5)
            _blob(px, size, x, y, r, spec["stem"], 0.95, 0.35)
            for _ in range(int(70 * max(0.5, scale)) + 10):
                a, d = rng.random() * 2 * math.pi, r * 0.85 * math.sqrt(rng.random())
                lift = 0.18 if math.cos(a) + math.sin(a) < 0 else -0.12
                _blob(px, size, x + math.cos(a) * d, y + math.sin(a) * d, max(0.8, r * rng.uniform(0.1, 0.17)),
                      _shade(rng.choice(spec["bloom"]), lift), 0.9, 0.4)
    return px

def _shakes(spec, size, rng):
    """Split wooden shingles in staggered courses: each a different width,
    because a shake is split from the round and not sawn, silvered by the
    weather and streaked along its grain, its butt end throwing a dark line
    of shadow onto the course below, and moss in the joints where the roof
    stays damp. Each course's widths are scaled to fill the tile exactly, and
    there is an even number of courses, so the roof carries on over the seam."""
    lo, mid, hi = spec["stops"]
    courses = spec["courses"]
    ch = size / courses
    rows = []
    for _ in range(courses):
        widths = [rng.uniform(0.6, 1.5) for _ in range(rng.randint(9, 13))]
        total = sum(widths)
        edges, at = [], rng.uniform(0, size)
        for w in widths:
            edges.append((at, w * size / total, rng.random()))
            at += w * size / total
        rows.append(edges)
    grain = fbm(size, 16, 3, rng)
    damp = fbm(size, 4, 3, rng)
    px = bytearray(size * size * 4)
    for y in range(size):
        r = int(y / ch) % courses
        top = y - r * ch
        for x in range(size):
            i = y * size + x
            v, left = 0.5, 99.0
            for x0, w, tone in rows[r]:
                u = (x - x0) % size
                if u < w:
                    v, left = tone, u
                    break
            c = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            # Grain runs down the shake, so one row of the field serves the
            # whole course and the streaks run its full length.
            c = _shade(c, (grain[(r * 7) % size * size + x] - 0.5) * 0.4 + (grain[i] - 0.5) * 0.08)
            if top > ch - 2.0:
                c = spec["gap"]
            elif top > ch - 4.5:
                c = _shade(c, -0.25)
            elif top < 3.0:
                c = _shade(c, 0.08)
            if left < 1.0:
                c = mix_rgb(c, spec["gap"], 0.8)
                if damp[i] > 0.62:
                    c = mix_rgb(c, spec["moss"], 0.7)
            _put(px, i, c)
    scale = size / 256.0
    for _ in range(int(14 * scale * scale) + 3):
        cx, cy = rng.random() * size, rng.random() * size
        if damp[(int(cy) % size) * size + int(cx) % size] < 0.55:
            continue
        _blob(px, size, cx, cy, rng.uniform(2, 5) * max(0.6, scale), spec["moss"], 0.55, 0.7)
    return px


def _glasshouse(spec, size, rng):
    """The glass roof of a greenhouse from above: panes in a whole number of
    columns and rows, held by white-painted glazing bars with their shaded
    side to the south-east, each pane lapped over the one below so the joint
    shows as a thin line, the sky lying across the glass in long diagonal
    sheens, green growth creeping up from the laps, and here and there a
    pane cracked across or gone dull with age."""
    lo, mid, hi = spec["stops"]
    cols, rows = spec["panes"], spec["rows"]
    pw, ph = size / cols, size / rows
    tones = [[rng.random() for _ in range(cols)] for _ in range(rows)]
    cloud = fbm(size, 4, 3, rng)
    px = bytearray(size * size * 4)
    bar = max(2.0, size / 64.0)
    for y in range(size):
        r = int(y / ph) % rows
        top = y - r * ph
        for x in range(size):
            i = y * size + x
            k = int(x / pw) % cols
            left = x - k * pw
            # Two whole periods of sheen across the tile, so it meets itself.
            sheen = 0.5 + 0.5 * math.sin((x + y) * 2 * math.pi * 2 / size + cloud[i] * 2.0)
            v = clamp(0.25 + sheen * 0.55 + (tones[r][k] - 0.5) * 0.3)
            c = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            if tones[r][k] > 0.9:
                c = mix_rgb(c, (150, 150, 130), 0.35)
            # Growth from the lap below, thinning upwards.
            g = clamp((top - ph * 0.72) / (ph * 0.28)) * clamp((cloud[i] - 0.4) * 3.0)
            c = mix_rgb(c, spec["algae"], g * 0.55)
            if top > ph - 1.5:
                c = _shade(c, -0.3)
            if left < bar or top < bar * 0.6:
                c = spec["bar"] if left < bar * 0.6 or top < bar * 0.35 else spec["bar_shade"]
            _put(px, i, c)
    for _ in range(rng.randint(1, 3)):
        k, r = rng.randrange(cols), rng.randrange(rows)
        x0, y0 = k * pw + bar + 2, r * ph + bar + 2
        x1, y1 = x0 + rng.uniform(0.4, 0.9) * (pw - bar - 4), y0 + rng.uniform(0.4, 0.9) * (ph - bar - 4)
        mx, my = (x0 + x1) / 2 + rng.uniform(-4, 4), (y0 + y1) / 2 + rng.uniform(-4, 4)
        _line(px, size, x0, y0, mx, my, (236, 244, 240), 0.8)
        _line(px, size, mx, my, x1, y1, (236, 244, 240), 0.8)
    return px


def _tanbark(spec, size, rng):
    """Tanbark, the shredded oak bark spread in a riding ring or a beast's
    pen: a dark ground of fine crumb, thick with chips lying every which way,
    each lit along one edge and shadowed along the other, and a few pale
    fibrous strands where the bark has pulled apart."""
    lo, mid, hi = spec["stops"]
    field = fbm(size, 8, 4, rng)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 1.1)
        _put(px, i, mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0))
    scale = size / 256.0
    for _ in range(int(1500 * scale * scale) + 20):
        x, y = rng.random() * size, rng.random() * size
        a = rng.random() * math.pi
        ln = rng.uniform(3.0, 7.0) * max(0.6, scale)
        dx, dy = math.cos(a) * ln, math.sin(a) * ln
        nx, ny = -math.sin(a), math.cos(a)
        c = rng.choice(spec["chip"])
        _line(px, size, x + nx, y + ny, x + nx + dx, y + ny + dy, _shade(lo, -0.3), 0.7)
        _line(px, size, x, y, x + dx, y + dy, c, 0.95)
        _line(px, size, x - nx * 0.8, y - ny * 0.8, x - nx * 0.8 + dx, y - ny * 0.8 + dy, _shade(c, 0.22), 0.85)
    for _ in range(int(60 * scale * scale) + 4):
        x, y = rng.random() * size, rng.random() * size
        a = rng.random() * math.pi
        ln = rng.uniform(5.0, 11.0) * max(0.6, scale)
        _line(px, size, x, y, x + math.cos(a) * ln, y + math.sin(a) * ln, spec["fibre"], 0.6)
    return px

def _lapis(spec, size, rng):
    """Slabs of polished lapis lazuli: a deep blue mottled lighter and
    darker, crossed by white streaks of calcite and pricked with gold where
    the pyrite catches the light, each slab framed by a thin gilt fillet
    laid in the joint. The calcite is one ridged field for the whole tile,
    so the streaks run on from slab to slab as they would in a floor cut
    from one block, and the slabs divide the tile exactly."""
    lo, mid, hi = spec["stops"]
    n = spec["tiles"]
    cell = size / n
    vein = ridged(size, 3, 5, rng)
    vein = warp(vein, size, fbm(size, 4, 3, rng), fbm(size, 4, 3, rng), size * 0.1)
    cloud = fbm(size, 6, 4, rng)
    tones = [[rng.random() for _ in range(n)] for _ in range(n)]
    px = bytearray(size * size * 4)
    for y in range(size):
        cy = int(y / cell) % n
        top = y - cy * cell
        for x in range(size):
            cx = int(x / cell) % n
            left = x - cx * cell
            i = y * size + x
            edge = min(top, cell - top, left, cell - left)
            if edge < 0.8:
                _put(px, i, spec["grout"])
                continue
            if edge < 2.2:
                # The fillet: lit on its north-west side, shaded on the other.
                _put(px, i, _shade(spec["fillet"], 0.18 if edge in (top, left) else -0.22))
                continue
            if edge < 3.0:
                _put(px, i, spec["grout"])
                continue
            v = clamp(0.5 + (cloud[i] - 0.5) * 1.3 + (tones[cy][cx] - 0.5) * 0.35)
            rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            rgb = mix_rgb(rgb, spec["calcite"], (vein[i] ** 18) * 0.55)
            # The polish: a faint sheen across the top-left of each slab.
            if left + top < cell * 0.5:
                rgb = _shade(rgb, 0.05)
            _put(px, i, rgb)
    scale = size / 256.0
    for _ in range(int(260 * scale * scale) + 10):
        x, y = rng.random() * size, rng.random() * size
        cx, cy = int(x / cell) % n, int(y / cell) % n
        left, top = x - cx * cell, y - cy * cell
        if min(top, cell - top, left, cell - left) < 4.0:
            continue
        j = (int(y) % size * size + int(x) % size) * 4
        lift = rng.uniform(-0.1, 0.25)
        c = _shade(spec["pyrite"], lift)
        px[j], px[j + 1], px[j + 2] = c
    return px


def _rune_glyph(rng):
    """A rune as a few strokes on a unit square: a stave, and two or three
    twigs off it. Nothing from a real alphabet, which is the point."""
    strokes = [(0.5, 0.0, 0.5, 1.0)] if rng.random() < 0.7 else [(0.2, 0.0, 0.8, 1.0)]
    for _ in range(rng.randint(2, 3)):
        y0 = rng.choice((0.0, 0.25, 0.5, 0.75))
        side = rng.choice((-1, 1))
        y1 = clamp(y0 + rng.choice((-0.3, 0.3, 0.0)))
        strokes.append((0.5, y0, 0.5 + side * 0.4, y1 if y1 != y0 else y0 + 0.001))
    if rng.random() < 0.35:
        strokes.append((0.15, 0.5, 0.85, 0.5))
    return strokes


def _runeflags(spec, size, rng):
    """Grey flagstones in a running bond, some of them cut with a warding
    rune whose groove still holds a faint glow. Each course's slabs are
    scaled to fill the tile exactly and start at a random place, and the
    courses divide the height, so the floor carries on over the seam. The
    runes are kept inside their slabs, so none is cut in half by an edge."""
    lo, mid, hi = spec["stops"]
    rows = spec["rows"]
    rh = size / rows
    courses = []
    for _ in range(rows):
        widths = [rng.uniform(0.7, 1.4) for _ in range(rng.randint(3, 5))]
        total = sum(widths)
        at, slabs = rng.uniform(0, size), []
        for w in widths:
            slabs.append((at, w * size / total, rng.random()))
            at += w * size / total
        courses.append(slabs)
    cloud = fbm(size, 8, 4, rng)
    pit = fbm(size, 32, 2, rng)
    px = bytearray(size * size * 4)
    for y in range(size):
        r = int(y / rh) % rows
        top = y - r * rh
        for x in range(size):
            i = y * size + x
            tone, left, right = 0.5, 99.0, 99.0
            for x0, w, t in courses[r]:
                u = (x - x0) % size
                if u < w:
                    tone, left, right = t, u, w - u
                    break
            edge = min(top, rh - top, left, right)
            if edge < 1.2:
                _put(px, i, spec["joint"])
                continue
            v = clamp(0.5 + (cloud[i] - 0.5) * 0.9 + (tone - 0.5) * 0.4)
            rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            if pit[i] > 0.7:
                rgb = _shade(rgb, -0.12)
            if edge < 3.0:
                rgb = _shade(rgb, 0.08 if edge in (top, left) else -0.16)
            _put(px, i, rgb)
    for r, slabs in enumerate(courses):
        for x0, w, t in slabs:
            if rng.random() > spec["carved"]:
                continue
            g = min(w, rh) * 0.62
            if g < 10:
                continue
            cx, cy = x0 + w / 2, r * rh + rh / 2
            for (a, b, c, d) in _rune_glyph(rng):
                ax, ay = cx + (a - 0.5) * g * 0.7, cy + (b - 0.5) * g
                bx, by = cx + (c - 0.5) * g * 0.7, cy + (d - 0.5) * g
                # A glow either side of the groove, then the groove itself.
                for o in (-1.2, 1.2):
                    _line(px, size, ax + o, ay, bx + o, by, spec["glow"], 0.25)
                _line(px, size, ax, ay, bx, by, _shade(spec["joint"], 0.1), 0.9)
                _line(px, size, ax + 0.6, ay + 0.6, bx + 0.6, by + 0.6, spec["glow"], 0.55)
    return px


def _blight(spec, size, rng):
    """Ground gone bad: ash-grey earth with a bruised cast, split by a net of
    cracks where something green and sickly wells up, pooling in the wider
    ones, and the stalks of whatever grew here before standing dead and
    bleached. The cracks are the creases of one ridged field, so they wrap
    with the tile."""
    lo, mid, hi = spec["stops"]
    field = fbm(size, 6, 4, rng)
    crack = ridged(size, 5, 4, rng)
    crack = warp(crack, size, fbm(size, 6, 3, rng), fbm(size, 6, 3, rng), size * 0.06)
    pool = fbm(size, 4, 3, rng)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (field[i] - 0.5) * 1.2)
        rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
        k = crack[i]
        if k > 0.925:
            # Wider where the pool field is high: there the ooze has risen.
            wet = clamp((pool[i] - 0.5) * 4.0)
            rgb = mix_rgb(spec["ooze_dark"], spec["ooze"], wet) if k > 0.97 and wet > 0.2 else mix_rgb(rgb, spec["ooze_dark"], 0.45 + wet * 0.3)
        elif k > 0.84:
            rgb = _shade(rgb, -0.22 * (k - 0.84) / 0.085)
        _put(px, i, rgb)
    scale = size / 256.0
    for _ in range(int(10 * scale * scale) + 2):
        cx, cy = rng.random() * size, rng.random() * size
        if pool[(int(cy) % size) * size + int(cx) % size] < 0.55:
            continue
        _blob(px, size, cx, cy, rng.uniform(3, 7) * max(0.6, scale), spec["ooze"], 0.45, 0.8)
    for _ in range(int(90 * scale * scale) + 6):
        x, y = rng.random() * size, rng.random() * size
        for _ in range(rng.randint(2, 4)):
            a = rng.uniform(-math.pi, 0)
            ln = rng.uniform(3, 7) * max(0.6, scale)
            _line(px, size, x, y, x + math.cos(a) * ln, y + math.sin(a) * ln, spec["stalk"], 0.7)
    return px

def _bilge(spec, size, rng):
    """The water in a ship's bilge: dark, still and brown-green, with a skin
    of oil on it that breaks the light into dull bands of colour, a scum
    gathered into drifts, and chips of wood and oakum floating in it. The
    bands are the levels of one wrapped noise field, so they run on across
    the seam, and everything laid over them is a blob or a line that wraps."""
    lo, mid, hi = spec["stops"]
    depth = fbm(size, 4, 4, rng)
    film = warp(fbm(size, 3, 3, rng), size, fbm(size, 5, 3, rng), fbm(size, 5, 3, rng), size * 0.12)
    drift = fbm(size, 5, 3, rng)
    oils = spec["oil"]
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp(0.5 + (depth[i] - 0.5) * 1.3)
        rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
        # The oil: where the film field is high it shows, banded by its own
        # level into the three colours an oil skin throws back.
        f = film[i]
        if f > 0.58:
            r = (f - 0.58) * 26.0
            k = int(r) % len(oils)
            band = 1.0 - abs(2.0 * (r - math.floor(r)) - 1.0)
            rgb = mix_rgb(rgb, oils[k], min(0.24, (f - 0.58) * 1.6) * band ** 3)
        if drift[i] > 0.66:
            rgb = mix_rgb(rgb, spec["scum"], min(0.6, (drift[i] - 0.66) * 3.2))
        _put(px, i, rgb)
    scale = size / 256.0
    for _ in range(int(40 * scale * scale) + 4):
        x, y = rng.random() * size, rng.random() * size
        if drift[(int(y) % size) * size + int(x) % size] < 0.5:
            continue
        _blob(px, size, x, y, rng.uniform(1.2, 2.6) * max(0.6, scale), spec["scum"], 0.7, 0.6)
    for _ in range(int(24 * scale * scale) + 3):
        x, y = rng.random() * size, rng.random() * size
        a = rng.uniform(0, math.pi)
        ln = rng.uniform(3, 8) * max(0.6, scale)
        dx, dy = math.cos(a) * ln, math.sin(a) * ln
        _line(px, size, x, y, x + dx, y + dy, spec["chip"], 0.85)
        _line(px, size, x + 0.8, y + 0.8, x + dx + 0.8, y + dy + 0.8, _shade(spec["chip"], -0.4), 0.5)
    return px


def _copperroof(spec, size, rng):
    """A copper roof seen from above: long sheets between standing seams, the
    seams lit on one side and shadowed on the other, cross-joints staggered
    from bay to bay, and the green of the weathering running down each sheet
    in streaks from the seams and joints where the rain goes. The seams sit
    half a bay in from the edge, and the streaks are whole periods of a sine
    bent by a wrapped field, so the roof carries on over the seam."""
    lo, mid, hi = spec["stops"]
    cols, rows = spec["seams"], spec["rows"]
    bw, rh = size / cols, size / rows
    stagger = [rng.uniform(0, rh) for _ in range(cols)]
    tones = [rng.random() for _ in range(cols)]
    cloud = fbm(size, 6, 4, rng)
    bend = fbm(size, 4, 3, rng)
    weather = fbm(size, 3, 3, rng)
    px = bytearray(size * size * 4)
    seam = max(2.0, size / 96.0)
    for y in range(size):
        for x in range(size):
            i = y * size + x
            u = (x + bw / 2) % size
            k = int(u / bw) % cols
            left = u - k * bw
            v = clamp(0.5 + (cloud[i] - 0.5) * 0.9 + (tones[k] - 0.5) * 0.3)
            rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            # Streaks: three whole periods across a bay, so they repeat with it.
            st = 0.5 + 0.5 * math.sin(2 * math.pi * (x * cols * 3 / size + (bend[i] - 0.5) * 1.6))
            near = 1.0 - min(left, bw - left) / (bw / 2)
            g = clamp((weather[i] - 0.32) * 2.2) * (0.35 + 0.65 * max(st ** 3, near ** 2))
            rgb = mix_rgb(rgb, mix_rgb(spec["verdigris_dark"], spec["verdigris"], cloud[i]), min(0.85, g))
            # The cross-joint: a lap where one sheet ends and the next begins.
            r = (y + stagger[k]) % rh
            if r < 1.4:
                rgb = _shade(rgb, -0.3)
            elif r < 3.0:
                rgb = _shade(rgb, 0.12)
            if left < seam:
                rgb = _shade(mix_rgb(rgb, spec["verdigris"], 0.25), 0.22)
            elif bw - left < seam * 1.4:
                rgb = _shade(rgb, -0.32)
            _put(px, i, rgb)
    return px


def _floorcloth(spec, size, rng):
    """A painted floorcloth: canvas laid on the boards and painted in a
    lattice of lozenges, dark and light by turns, each light one with a
    dot at its heart, the lattice lined out in red; the paint fine-crazed
    with age and worn back to the canvas where feet have gone most. The
    lattice is laid along the diagonals in a whole number of lozenges, so it
    meets itself at every edge; the crazing and the wear are wrapped fields."""
    lo, mid, hi = spec["stops"]
    n = spec["lozenges"]
    craze = ridged(size, 9, 3, rng)
    cloud = fbm(size, 6, 4, rng)
    wear = fbm(size, 3, 4, rng)
    px = bytearray(size * size * 4)
    half = size / n / 2.0
    for y in range(size):
        for x in range(size):
            i = y * size + x
            a = (x + y) * n / size
            b = (x - y) * n / size
            fa, fb = a - math.floor(a), b - math.floor(b)
            dark = (int(math.floor(a)) + int(math.floor(b))) % 2 == 0
            v = clamp(0.5 + (cloud[i] - 0.5) * 0.8)
            if dark:
                rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            else:
                rgb = _shade(spec["light"], (v - 0.5) * 0.2)
                # The dot at the heart of each light lozenge.
                if abs(fa - 0.5) + abs(fb - 0.5) < 0.12:
                    rgb = spec["line"]
            # Distance to the nearest lattice line, in pixels.
            d = min(fa, 1.0 - fa, fb, 1.0 - fb) * half * 1.414
            if d < 1.1:
                rgb = spec["line"]
            elif d < 1.9:
                rgb = mix_rgb(rgb, spec["line"], 0.4)
            if craze[i] > 0.965:
                rgb = _shade(rgb, -0.14)
            w = clamp((wear[i] - 0.64) * 3.0)
            if w > 0:
                rgb = mix_rgb(rgb, spec["canvas"], w * 0.5)
            _put(px, i, rgb)
    return px


def _ballast(spec, size, rng):
    """Shingle ballast in the bottom of a hold: rounded stones the size of a
    fist or a loaf, shovelled in close so that little shows between them but
    a black gap, lit from the hatch above and dulled by the damp that comes
    up from the bilge. One stone to a cell of a wrapping grid, pushed about
    inside it, packs them tighter than a scatter would, and every stone is
    drawn modulo the tile so the bed runs on over the seam."""
    n = spec["cells"]
    cell = size / n
    damp = fbm(size, 3, 4, rng)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        _put(px, i, mix_rgb(spec["gap"], spec["wet"], clamp(damp[i] * 0.8)))
    stones = []
    for gy in range(n):
        for gx in range(n):
            r = cell * rng.uniform(0.58, 0.78)
            stones.append((r, (gx + rng.uniform(0.25, 0.75)) * cell, (gy + rng.uniform(0.25, 0.75)) * cell,
                           rng.uniform(0.62, 1.0), rng.uniform(0, math.pi), rng.choice(spec["stones"]),
                           rng.uniform(0, 2 * math.pi), rng.uniform(0, 2 * math.pi)))
    # A second, smaller sort fills the holes the first leaves, as it does
    # when the shingle is tipped in and settles.
    for _ in range(n * n // 2):
        r = cell * rng.uniform(0.28, 0.42)
        stones.append((r, rng.random() * size, rng.random() * size,
                       rng.uniform(0.6, 1.0), rng.uniform(0, math.pi), rng.choice(spec["stones"]),
                       rng.uniform(0, 2 * math.pi), rng.uniform(0, 2 * math.pi)))
    stones.sort(key=lambda s: -s[0])
    for r, cx, cy, flat, ang, rgb, p3, p5 in stones:
        ca, sa = math.cos(ang), math.sin(ang)
        ext = int(r * 1.25) + 3
        for shadow in (True, False):
            ox = oy = r * 0.22 if shadow else 0.0
            for dy in range(-ext, ext + 1):
                for dx in range(-ext, ext + 1):
                    sx, sy = dx - ox, dy - oy
                    u = (sx * ca + sy * sa) / r
                    v = (-sx * sa + sy * ca) / (r * flat)
                    # A lump, not an egg: the outline wanders a little with
                    # the angle round the stone.
                    a = math.atan2(v, u)
                    edge = 1.0 + 0.07 * math.sin(3 * a + p3) + 0.04 * math.sin(5 * a + p5)
                    d = (u * u + v * v) / (edge * edge)
                    if d > 1.0:
                        continue
                    # Floored, not truncated: int() would fold the pixel
                    # either side of zero onto one and leave a seam.
                    wx, wy = int(math.floor(cx + dx)) % size, int(math.floor(cy + dy)) % size
                    j = (wy * size + wx) * 4
                    if shadow:
                        px[j] = int(px[j] * 0.62); px[j + 1] = int(px[j + 1] * 0.62); px[j + 2] = int(px[j + 2] * 0.62)
                        continue
                    # A dome lit from the north-west, falling away smoothly
                    # to the rim rather than in a hard ring.
                    light = clamp(0.55 - (sx + sy) / (r * 1.8) + math.sqrt(1.0 - d) * 0.25)
                    c = _shade(rgb, (light - 0.6) * 0.8)
                    w = damp[wy * size + wx]
                    c = mix_rgb(c, spec["wet"], clamp((w - 0.5) * 1.2) * 0.5)
                    c = _shade(c, -0.3 * clamp((d - 0.55) / 0.45))
                    px[j], px[j + 1], px[j + 2] = c
    return px


def _dunnage(spec, size, rng):
    """Dunnage in a hold: rough boards laid loose across the frames to keep
    the casks and bales off the wet, each sawn to its own width, with the
    gaps between them dark down to the bilge and the frames showing through
    as lighter bars where they cross. The boards run across the tile in
    courses that fill it exactly, the frames stand at a whole division of it,
    and every butt and stain is placed on the wrap, so nothing meets a seam."""
    lo, mid, hi = spec["stops"]
    nf = spec["frames"]
    fw = size / nf
    scale = size / 256.0
    # Courses: boards of a few widths with a gap after each, the widths then
    # stretched so the last gap ends where the first board begins.
    courses = []
    total = 0.0
    while total < size * 0.92:
        bw, gap = rng.uniform(18, 32) * scale, rng.uniform(5, 12) * scale
        courses.append([bw, gap, rng.random(), rng.uniform(0, 1), sorted(rng.uniform(0, size) for _ in range(rng.choice((0, 1, 1, 2))))])
        total += bw + gap
    k = size / total
    rows = []
    y = 0.0
    for c in courses:
        rows.append((y, y + c[0] * k, y + (c[0] + c[1]) * k, c[2], c[3], c[4]))
        y += (c[0] + c[1]) * k
    tone = fbm(size, 4, 3, rng)
    wave = fbm(size, 8, 3, rng)
    stain = fbm(size, 3, 4, rng)
    frame_at = [(f + 0.5) * fw + rng.uniform(-3, 3) * scale for f in range(nf)]
    frame_w = 16 * scale
    px = bytearray(size * size * 4)
    for yy in range(size):
        row = None
        for r in rows:
            if r[0] <= yy < r[2]:
                row = r
                break
        if row is None:
            row = rows[-1]
        top, bot, nxt, t, phase, butts = row
        for x in range(size):
            i = yy * size + x
            near_frame = min(_wrap_gap(x, f, size) for f in frame_at)
            if yy >= bot or min([_wrap_gap(x, b, size) for b in butts] + [9e9]) < 1.6 * scale:
                # A gap: the frame if one runs under it, else the dark below,
                # and the board edge to the north throwing its shadow down.
                if near_frame < frame_w / 2:
                    rgb = _shade(spec["frame"], 0.1 * (tone[i] - 0.5))
                    if near_frame > frame_w / 2 - 1.2:
                        rgb = _shade(rgb, -0.35)
                    if yy >= bot and yy - bot < 2.5 * scale:
                        rgb = _shade(rgb, -0.4)
                else:
                    rgb = spec["void"]
                _put(px, i, rgb)
                continue
            depth = (yy - top) / max(1.0, bot - top)
            g = 0.5 + 0.5 * math.sin(2 * math.pi * (depth * 2.4 + phase + (wave[i] - 0.5) * 2.0))
            v = clamp(0.5 + (t - 0.5) * 0.7 + (tone[i] - 0.5) * 0.6 - (g ** 5) * 0.3)
            rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            # Rough-sawn and never cleaned: tar and bilge muck in patches.
            rgb = mix_rgb(rgb, spec["tar"], clamp((stain[i] - 0.66) * 2.4) * 0.4)
            if yy - top < 1.5:
                rgb = _shade(rgb, 0.12)
            elif bot - yy < 1.5:
                rgb = _shade(rgb, -0.25)
            _put(px, i, rgb)
    # A treenail or a spike where a board has been fixed down over a frame.
    for top, bot, _n, _t, _p, _b in rows:
        for f in frame_at:
            if rng.random() < 0.6:
                _blob(px, size, f + rng.uniform(-2, 2) * scale, (top + bot) / 2, 1.4 * max(0.6, scale), (36, 30, 26), 0.85, 0.3)
    return px


def _cabletier(spec, size, rng):
    """The cable tier: the anchor cable flaked down in flat coils on a floor
    of loose boards, each coil turn inside turn, the strands of the rope
    laid round it in a twist and every turn lit on the shoulder toward the
    hatch. The coils sit on a wrapping hexagonal lattice with an even number
    of rows, and the lay is counted out in whole strands round each turn, so
    neither the coils nor the twist break at the seam or round the coil."""
    lo, mid, hi = spec["stops"]
    n = spec["coils"]
    cell = size / n
    scale = size / 256.0
    centres = []
    for gy in range(n):
        for gx in range(n):
            centres.append(((gx + 0.5 * (gy % 2) + 0.5) * cell + rng.uniform(-2, 2) * scale,
                            (gy + 0.5) * cell + rng.uniform(-2, 2) * scale,
                            rng.uniform(0.88, 0.98) * cell * 0.5, rng.uniform(-0.12, 0.12),
                            rng.choice((1, -1)), rng.uniform(0.12, 0.2)))
    pitch = 9.0 * scale
    tone = fbm(size, 6, 3, rng)
    px = bytearray(size * size * 4)
    for y in range(size):
        for x in range(size):
            i = y * size + x
            best, dsh = None, 9e9
            for c in centres:
                dx = (x - c[0] + size / 2) % size - size / 2
                dy = (y - c[1] + size / 2) % size - size / 2
                d = math.hypot(dx, dy)
                if best is None or d < best[0]:
                    best = (d, dx, dy, c)
                # The shadow each coil throws to the south-east.
                ds = math.hypot(dx - 3 * scale, dy - 4 * scale) - c[2]
                if ds < dsh:
                    dsh = ds
            d, dx, dy, (cx, cy, rad, tint, turn, hole) = best
            if d > rad or d < rad * hole:
                # The boards of the tier, and the dark of the coil's eye.
                b = (y / (cell / 2)) % 1.0
                rgb = _shade(spec["floor"], (tone[i] - 0.5) * 0.4)
                if b < 0.04:
                    rgb = spec["seam"]
                if d < rad * hole:
                    rgb = _shade(rgb, -0.45)
                elif dsh < 0:
                    rgb = _shade(rgb, -0.4)
                _put(px, i, rgb)
                continue
            ring = (rad - d) / pitch
            k = int(ring)
            t = ring - k
            a = math.atan2(dy, dx)
            # Round in section: bright along the middle of each turn, dark
            # where it beds against the next, and brighter on the side of the
            # coil that faces the north-west.
            body = math.sin(math.pi * t) ** 0.6
            lit = -(dx * 0.6 + dy * 0.8) / max(1.0, d)
            v = 0.04 + 0.72 * body + 0.14 * lit * body + tint + (tone[i] - 0.5) * 0.15
            # The lay: a whole number of strands round this turn, slanting
            # across it.
            m = max(6, int(round(2 * math.pi * (rad - (k + 0.5) * pitch) / (pitch * 0.9))))
            s = (a / (2 * math.pi) * m * turn + t * 1.0) % 1.0
            if s < 0.2:
                v -= 0.36 * body * (1 - s / 0.2)
            v = clamp(v)
            rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            _put(px, i, rgb)
    return px


def _basketweave(spec, size, rng):
    """Basketweave parquet: square blocks of short oak strips, the strips of
    each block running across those of its neighbours, so the floor reads as
    a woven chequer. The blocks divide the tile exactly and the grain is read
    from wrapping noise, so the weave runs on over the seam; every strip has
    a tone of its own and a darker joint along each side."""
    lo, mid, hi = spec["stops"]
    n, k = spec["blocks"], spec["strips"]
    bs = size / n
    tone = fbm(size, 4, 3, rng)
    wave = fbm(size, 16, 2, rng)
    strip_t = [[[rng.random() for _ in range(k)] for _ in range(n)] for _ in range(n)]
    phase = [[[rng.random() for _ in range(k)] for _ in range(n)] for _ in range(n)]
    px = bytearray(size * size * 4)
    for y in range(size):
        by = int(y / bs) % n
        for x in range(size):
            bx = int(x / bs) % n
            i = y * size + x
            # Pixel centres, so a block's first and last columns are the
            # same distance from its edges and the joints come out even.
            u, v = (x + 0.5 - bx * bs) / bs, (y + 0.5 - by * bs) / bs
            # Odd blocks turned a quarter: across in one, down in the next.
            across = (bx + by) % 2 == 0
            along, over = (u, v) if across else (v, u)
            s = min(k - 1, int(over * k))
            f = over * k - s
            t = strip_t[by][bx][s]
            g = 0.5 + 0.5 * math.sin(2 * math.pi * (f * 1.7 + phase[by][bx][s] + (wave[i] - 0.5) * 1.4))
            val = clamp(0.5 + (t - 0.5) * 0.6 + (tone[i] - 0.5) * 0.4 - (g ** 6) * 0.25 + along * 0.04)
            rgb = mix_rgb(lo, mid, val * 2.0) if val < 0.5 else mix_rgb(mid, hi, (val - 0.5) * 2.0)
            edge_px = min(f, 1 - f) * bs / k
            block_px = min(u, 1 - u, v, 1 - v) * bs
            if block_px < 1.0:
                rgb = spec["joint"]
            elif edge_px < 0.8:
                rgb = _shade(rgb, -0.35)
            elif f < 0.12 and across:
                rgb = _shade(rgb, 0.05)
            _put(px, i, rgb)
    # Wax worn into the boards where the traffic goes, as a soft sheen.
    for _ in range(spec.get("sheen", 6)):
        _blob(px, size, rng.uniform(0, size), rng.uniform(0, size), rng.uniform(18, 40) * size / 256.0,
              _shade(hi, 0.25), 0.12, 0.9)
    return px


def _sootflags(spec, size, rng):
    """Flagstones round a hearth or under a smoking lamp: the ordinary paving
    of the flagstone floor, with soot laid over it in drifts that collect in
    the joints, a few scorch rings where a brazier or a fallen candle stood,
    and spatters of wax. Built on _flagstone, so the slabs are cut the same
    way as that floor's; the soot is wrapping noise and every mark is placed
    on the wrap."""
    px = _flagstone(spec, size, rng)
    soot = fbm(size, 3, 4, rng)
    fine = fbm(size, 12, 2, rng)
    s_rgb = spec["soot"]
    for i in range(size * size):
        j = i * 4
        c = (px[j], px[j + 1], px[j + 2])
        dark = sum(c) / 3.0 < spec["joint_below"]
        amt = clamp((soot[i] - 0.3) * 1.6) * 0.85 + (fine[i] - 0.5) * 0.18
        if dark:
            amt = amt * 1.3 + 0.1
        c = mix_rgb(c, s_rgb, clamp(amt))
        px[j], px[j + 1], px[j + 2] = c
    scale = size / 256.0
    for _ in range(spec["scorches"]):
        # Darkest in a ring, as a brazier's foot leaves it, not in a spot.
        cx, cy, r = rng.uniform(0, size), rng.uniform(0, size), rng.uniform(24, 38) * scale
        _blob(px, size, cx, cy, r, s_rgb, 0.5, 0.85)
        _blob(px, size, cx, cy, r * 0.55, _shade(s_rgb, 0.25), 0.3, 0.6)
    for _ in range(spec["drips"]):
        cx, cy = rng.uniform(0, size), rng.uniform(0, size)
        _blob(px, size, cx, cy, rng.uniform(1.2, 2.6) * scale, spec["wax"], 0.9, 0.3)
    return px


def _brassinlay(spec, size, rng):
    """Dark polished stone with brass let into it: a grid of lines dividing
    the floor into squares, a lozenge in each and a rosette where the lines
    cross, the kind of floor a hall of lamps is laid with so the light runs
    along the metal. The stone is veined from wrapping noise, the pattern
    repeats a whole number of times across the tile, and the brass is lit
    on the side toward the north-west."""
    lo, mid, hi = spec["stops"]
    n = spec["cells"]
    cs = size / n
    vein = warp(fbm(size, 4, 5, rng), size, fbm(size, 6, 3, rng), fbm(size, 6, 3, rng), size * 0.06)
    tone = fbm(size, 3, 3, rng)
    brass, shine, dark = spec["brass"], spec["shine"], spec["brass_dark"]
    lw = spec["line"] * size / 256.0
    px = bytearray(size * size * 4)
    for y in range(size):
        for x in range(size):
            i = y * size + x
            # The stone: dark, with pale veins where the noise crosses a band.
            vv = abs(vein[i] - 0.5)
            val = clamp(0.35 + (tone[i] - 0.5) * 0.5)
            rgb = mix_rgb(lo, mid, val * 2.0) if val < 0.5 else mix_rgb(mid, hi, (val - 0.5) * 2.0)
            if vv < 0.02:
                rgb = mix_rgb(rgb, hi, 0.55 * (1 - vv / 0.02))
            u, v = (x % cs) / cs, (y % cs) / cs
            # Distances in pixels to the grid lines, the lozenge and the
            # rosette at the crossing.
            dg = min(u, 1 - u, v, 1 - v) * cs
            dl = abs(abs(u - 0.5) + abs(v - 0.5) - 0.3) * cs * 0.7071
            du, dv = min(u, 1 - u) * cs, min(v, 1 - v) * cs
            dr = abs(math.hypot(du, dv) - cs * 0.12)
            d = min(dg, dl, dr)
            if d < lw:
                # A flat strip of metal, brighter on the edge facing the light.
                side = (u - 0.5) + (v - 0.5)
                rgb = mix_rgb(dark, brass, clamp(1.0 - d / lw * 0.6))
                if d < lw * 0.35:
                    rgb = mix_rgb(rgb, shine, 0.5 + 0.3 * clamp(-side))
            elif d < lw + 1.0:
                rgb = _shade(rgb, -0.4)
            _put(px, i, rgb)
    return px


def _duckboards(spec, size, rng):
    """Slatted boards laid over a wet floor so bare feet stay out of the
    run-off: the slats run across the tile, a dark gap of standing water
    between each, and the battens they are nailed to showing in the gaps.
    Every slat has its own tone and one butt joint, and the grain is a sine
    a whole number of times down the tile with noise bending it, so it wraps.
    Damp patches darken the wood where the water has soaked in."""
    lo, mid, hi = spec["stops"]
    n = spec["slats"]
    step = size / float(n)
    wood = step * spec["fill"]
    bend = fbm(size, 4, 3, rng)
    damp = fbm(size, 3, 3, rng)
    shimmer = fbm(size, 8, 2, rng)
    tones = [rng.uniform(0.25, 0.85) for _ in range(n)]
    joints = [rng.uniform(0, size) for _ in range(n)]
    nb = spec["battens"]
    bw = size / 22.0
    px = bytearray(size * size * 4)
    for y in range(size):
        k = int(y // step) % n
        fy = y - k * step - (step - wood) / 2.0
        for x in range(size):
            i = y * size + x
            # The battens, every size/nb across, under the slats.
            bx = (x % (size / float(nb))) - size / (2.0 * nb)
            on_batten = abs(bx) < bw
            if fy < 0 or fy >= wood:
                if on_batten:
                    rgb = _shade(spec["batten"], -0.25 + 0.3 * shimmer[i])
                else:
                    rgb = mix_rgb(spec["gap"], (70, 96, 100), shimmer[i] * 0.6)
                _put(px, i, rgb)
                continue
            g = 0.5 + 0.5 * math.sin(2 * math.pi * (y * 24.0 / size + (bend[i] - 0.5) * 2.5))
            v = clamp(tones[k] + (g - 0.5) * 0.35)
            rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            # Rounded edges: each slat is darker along both its long sides.
            edge = min(fy, wood - fy) / (wood * 0.5)
            if edge < 0.35:
                rgb = _shade(rgb, -0.3 * (1 - edge / 0.35))
            if damp[i] > 0.56:
                rgb = _shade(rgb, -0.35 * min(1.0, (damp[i] - 0.56) * 8))
            # The butt joint, wrapped so one near the edge carries on round.
            if _wrap_gap(x, joints[k], size) < 0.8:
                rgb = _shade(rgb, -0.55)
            # Two nails into each batten.
            if abs(bx) < 1.6 and abs(fy - wood * 0.5) < 1.6:
                rgb = (70, 66, 62)
            _put(px, i, rgb)
    return px


def _wettiles(spec, size, rng):
    """Small glazed tiles in a bathhouse: each its own glaze, a bevel lit from
    the north-west and shadowed to the south-east, and pools of standing
    water across them that darken the glaze and fill the grout. The tile
    grid divides the texture exactly, and every tile's colour is drawn from
    its place in that grid, so the pattern wraps."""
    n = spec["tiles"]
    step = size / float(n)
    glazes = spec["glazes"]
    picks = [[rng.choice(glazes) for _ in range(n)] for _ in range(n)]
    shades = [[rng.uniform(-0.05, 0.05) for _ in range(n)] for _ in range(n)]
    wet = warp(fbm(size, 3, 4, rng), size, fbm(size, 5, 3, rng), fbm(size, 5, 3, rng), size * 0.08)
    sheen = fbm(size, 10, 2, rng)
    px = bytearray(size * size * 4)
    gw = max(1.2, size / 160.0)
    for y in range(size):
        ty = int(y // step) % n
        fy = y - ty * step
        for x in range(size):
            i = y * size + x
            tx = int(x // step) % n
            fx = x - tx * step
            if fx < gw or fy < gw:
                rgb = spec["grout"]
                if wet[i] > 0.55:
                    rgb = mix_rgb(rgb, spec["puddle"], 0.5)
                _put(px, i, rgb)
                continue
            rgb = _shade(picks[ty][tx], shades[ty][tx])
            # The bevel: a lit edge north and west, a dark one south and east.
            u, v = (fx - gw) / (step - gw), (fy - gw) / (step - gw)
            if u < 0.1 or v < 0.1:
                rgb = _shade(rgb, 0.12)
            elif u > 0.9 or v > 0.9:
                rgb = _shade(rgb, -0.16)
            # The glaze's own shine, a soft spot in the upper-left of each.
            d = math.hypot(u - 0.32, v - 0.3)
            if d < 0.18:
                rgb = mix_rgb(rgb, (255, 255, 252), 0.35 * (1 - d / 0.18))
            if wet[i] > 0.55:
                k = min(1.0, (wet[i] - 0.55) * 6)
                rgb = mix_rgb(rgb, spec["puddle"], 0.35 * k)
                # Light caught on the water's surface, broken by its ripples.
                if sheen[i] > 0.7:
                    rgb = mix_rgb(rgb, (248, 254, 255), 0.3 * k * min(1.0, (sheen[i] - 0.7) * 10))
            _put(px, i, rgb)
    return px


def _hotspring(spec, size, rng):
    """A hot spring stepping down its own terraces: the water's mineral has
    built cream rims in rings round the ground, each holding a pool that is
    shallow and pale at its lip and deeper blue toward the next rim down,
    with an orange mat of the things that live in hot water where it runs
    thin. The rims are contours of a warped, wrapping noise field, so the
    terraces are as seamless as the field is."""
    lo, mid, hi = spec["stops"]
    levels = spec["levels"]
    height = warp(fbm(size, 3, 4, rng), size, fbm(size, 5, 3, rng), fbm(size, 5, 3, rng), size * 0.12)
    rough = fbm(size, 12, 2, rng)
    steam = fbm(size, 2, 2, rng)
    px = bytearray(size * size * 4)
    for y in range(size):
        for x in range(size):
            i = y * size + x
            h = height[i] * levels + (rough[i] - 0.5) * 0.18
            f = h - math.floor(h)
            # Deep water just inside a rim (f near 0), shallow at the next one.
            rgb = mix_rgb(lo, mid, f * 2.0) if f < 0.5 else mix_rgb(mid, hi, (f - 0.5) * 2.0)
            if f > 0.8:
                # The shallows over the crust, then the bare rim on top.
                t = (f - 0.8) / 0.2
                rgb = mix_rgb(rgb, spec["mat"], 0.55 * t) if t < 0.55 else mix_rgb(spec["crust"], spec["rim"], (t - 0.55) / 0.45)
            elif f < 0.06:
                # The rim's wet lip, a pale line on the pool below it, and
                # its shadow on the water just beyond.
                rgb = mix_rgb(rgb, spec["rim"], 0.7 * (1 - f / 0.06))
            elif f < 0.14:
                rgb = _shade(rgb, -0.18 * (1 - (f - 0.06) / 0.08))
            # Steam drifting across, a faint wash of white.
            if steam[i] > 0.55:
                rgb = mix_rgb(rgb, (240, 244, 242), min(0.3, (steam[i] - 0.55) * 1.2))
            _put(px, i, rgb)
    return px


def _kilim(spec, size, rng):
    """A flat-woven wool rug laid wall to wall: bands across it of stepped
    lozenges, zigzags and rows of dots between plain stripes, all built on a
    grid of knots so the edges step the way a weave makes them. The bands
    fill the tile's height exactly and every motif repeats a whole number of
    times across it, so the rug wraps. Each weft row has its own faint shift
    of colour (abrash, from dyeing the wool in batches), the warp shows as a
    fine ribbing, and the wool is worn paler where it is walked on most."""
    k = spec["knots"]
    cell = size / float(k)
    pal = spec["palette"]
    ground = rng.sample(pal[:2], 2)
    # Band layout in knots, summing to k: (kind, height).
    bands = [("stripe", 2), ("zig", 6), ("stripe", 2), ("lozenge", 16), ("stripe", 2), ("dots", 4),
             ("stripe", 2), ("zig", 6), ("stripe", 2), ("lozenge", 16), ("stripe", 2), ("dots", 4)]
    assert sum(hh for _, hh in bands) == k
    looks = []
    lz = 0
    for kind, hh in bands:
        a, b, c = rng.sample(pal, 3)
        looks.append((a, b, c, lz))
        if kind == "lozenge":
            lz += 1
    row_of = []
    for bi, (kind, hh) in enumerate(bands):
        for r in range(hh):
            row_of.append((bi, r))
    abrash = [rng.uniform(-0.06, 0.06) for _ in range(k)]
    wear = fbm(size, 3, 3, rng)
    fuzz = fbm(size, 16, 2, rng)
    px = bytearray(size * size * 4)
    for y in range(size):
        # One knot down, so the tile's top and bottom edges both fall inside
        # the first stripe: wrapped, the seam is a stripe and not a hard
        # line between two bands.
        ky = (min(k - 1, int(y / cell)) + 1) % k
        bi, r = row_of[ky]
        kind, hh = bands[bi]
        a, b, c, which = looks[bi]
        for x in range(size):
            i = y * size + x
            kx = int(x / cell) % k
            if kind == "stripe":
                rgb = a
            elif kind == "dots":
                rgb = c if (r in (1, 2) and kx % 4 in (1, 2)) else a
            elif kind == "zig":
                # Teeth eight knots wide: below the line one colour, above it
                # another, a knot-thick line of the third between.
                t = kx % 8
                edge = t if t < 4 else 8 - t
                edge = edge + 1
                rgb = b if r > edge else (c if r == edge else a)
            else:
                # Stepped lozenges sixteen knots across, the second band of
                # them half a lozenge along, in rings of colour, a hooked
                # cross at the heart.
                t = (kx + (8 if which % 2 else 0)) % 16
                d = abs(t - 7.5) + abs(r - 7.5)
                ring = int(d / 2)
                if ring >= 4:
                    rgb = ground[which % 2]
                elif ring == 3:
                    rgb = a
                elif ring == 2:
                    rgb = b
                elif ring == 1:
                    rgb = c
                else:
                    rgb = a
            rgb = _shade(rgb, abrash[ky])
            # The warp's ribbing, one thread a pixel or two wide.
            if x % 3 == 0:
                rgb = _shade(rgb, -0.07)
            if wear[i] > 0.6:
                rgb = mix_rgb(rgb, spec["worn"], min(0.16, (wear[i] - 0.6) * 0.8))
            rgb = _shade(rgb, (fuzz[i] - 0.5) * 0.12)
            _put(px, i, rgb)
    return px


def _delft(spec, size, rng):
    """Tin-glazed tiles painted in cobalt: a flower, a star or a ring in the
    middle of each, and a quarter of a corner ornament in every corner, so
    where four tiles meet the quarters join up into one -- which is how
    these were painted, and why a floor of them reads as more than squares.
    The painting is a brush's, heavier in some strokes than others; the
    glaze is a warm white with a fine craze and a sheen. The tiles divide
    the texture exactly and each picks its motif from its place, so it
    wraps."""
    n = spec["tiles"]
    step = size / float(n)
    motifs = [[rng.randrange(4) for _ in range(n)] for _ in range(n)]
    turns = [[rng.uniform(0, math.pi / 4) for _ in range(n)] for _ in range(n)]
    brush = fbm(size, 10, 3, rng)
    craze = ridged(size, 14, 2, rng)
    tint = fbm(size, 4, 2, rng)
    blue, wash, glaze, grout = spec["blue"], spec["wash"], spec["glaze"], spec["grout"]
    gw = max(1.2, size / 170.0)
    px = bytearray(size * size * 4)
    for y in range(size):
        ty = int(y // step) % n
        fy = y - ty * step
        for x in range(size):
            i = y * size + x
            tx = int(x // step) % n
            fx = x - tx * step
            if fx < gw or fy < gw:
                _put(px, i, grout)
                continue
            u, v = (fx - gw) / (step - gw), (fy - gw) / (step - gw)
            rgb = mix_rgb(glaze, spec["glaze_warm"], tint[i])
            paint = 0.0
            # The corner ornament: a quarter of a four-leaved spray.
            cu, cv = min(u, 1 - u), min(v, 1 - v)
            cr = math.hypot(cu, cv)
            ca = math.atan2(cv, cu)
            leaf = 0.16 * abs(math.sin(2 * ca)) ** 0.7
            if cr < 0.05 or (cr < leaf and cr > 0.02):
                paint = 1.0
            # The middle.
            du, dv = u - 0.5, v - 0.5
            r = math.hypot(du, dv)
            a = math.atan2(dv, du) + turns[ty][tx]
            m = motifs[ty][tx]
            if m == 0:
                # A four-petalled flower with a white heart.
                if r < 0.24 * abs(math.cos(2 * a)) ** 0.5 + 0.03 and r > 0.045:
                    paint = 1.0 if r > 0.09 else 0.55
            elif m == 1:
                # An eight-pointed star in a ring.
                if r < 0.07 + 0.15 * abs(math.cos(4 * a)) ** 3:
                    paint = 0.7 if r > 0.06 else 1.0
                elif 0.25 < r < 0.28:
                    paint = 1.0
            elif m == 2:
                # A ring with dots on the diagonals and one in the middle.
                if 0.19 < r < 0.235 or r < 0.06:
                    paint = 1.0
                for k in range(4):
                    ang = turns[ty][tx] + math.pi / 4 + k * math.pi / 2
                    if math.hypot(du - 0.32 * math.cos(ang), dv - 0.32 * math.sin(ang)) < 0.035:
                        paint = 1.0
            else:
                # A tulip on its stem, two leaves.
                if abs(du) < 0.014 and 0.0 < dv < 0.26:
                    paint = 1.0
                if ((du / 0.1) ** 2 + ((dv + 0.1) / 0.12) ** 2) < 1 and not (dv < -0.17 and abs(du) < 0.03):
                    paint = 0.8
                for s in (-1, 1):
                    lu, lv = du - s * 0.08, dv - 0.14
                    ru = lu * 0.7 - lv * 0.7 * s
                    rv = lu * 0.7 * s + lv * 0.7
                    if (ru / 0.09) ** 2 + (rv / 0.03) ** 2 < 1:
                        paint = 1.0
            if paint:
                # Heavier where the brush was loaded, thinner where it ran dry.
                k = paint * (0.62 + 0.38 * brush[i])
                rgb = mix_rgb(rgb, wash, min(1.0, k * 1.2))
                if k > 0.7:
                    rgb = mix_rgb(rgb, blue, (k - 0.7) / 0.3)
            # The bevel, and the craze lines in the glaze.
            if u < 0.05 or v < 0.05:
                rgb = _shade(rgb, 0.08)
            elif u > 0.95 or v > 0.95:
                rgb = _shade(rgb, -0.12)
            if craze[i] > 0.975:
                rgb = _shade(rgb, -0.05)
            d = math.hypot(u - 0.3, v - 0.28)
            if d < 0.2:
                rgb = mix_rgb(rgb, (255, 255, 252), 0.18 * (1 - d / 0.2))
            _put(px, i, rgb)
    return px


def _marquetry(spec, size, rng):
    """A floor of inlaid squares for a rich man's bedchamber: each a walnut
    ground with a compass star of light and dark veneers in the middle, a
    dark ring round it, a band of pale holly round the square with an ebony
    line inside it, and a lozenge where four corners meet. Every veneer has
    its own grain -- the ground's runs along the square, the band's across
    it, each point of the star along its own length -- and the floor has a
    waxed sheen across it. The squares divide the texture exactly."""
    n = spec["squares"]
    step = size / float(n)
    lo, mid, hi = spec["stops"]
    light, dark, line = spec["light"], spec["dark"], spec["line"]
    wave = fbm(size, 6, 3, rng)
    sheen = fbm(size, 3, 3, rng)
    tones = [[rng.uniform(0.3, 0.7) for _ in range(n)] for _ in range(n)]
    px = bytearray(size * size * 4)
    band = 0.075
    for y in range(size):
        sy = int(y // step) % n
        fy = (y - sy * step) / step
        for x in range(size):
            i = y * size + x
            sx = int(x // step) % n
            fx = (x - sx * step) / step
            g = math.sin(2 * math.pi * ((y * 14.0 / size) + (wave[i] - 0.5) * 1.6))
            gx = math.sin(2 * math.pi * ((x * 14.0 / size) + (wave[i] - 0.5) * 1.6))
            v = clamp(tones[sy][sx] + g * 0.12 + (wave[i] - 0.5) * 0.3)
            rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            edge = min(fx, fy, 1 - fx, 1 - fy)
            du, dv = fx - 0.5, fy - 0.5
            r = math.hypot(du, dv)
            cu, cv = min(fx, 1 - fx), min(fy, 1 - fy)
            if edge < 0.008:
                rgb = _shade(line, 0.1)
            elif cu + cv < 0.17:
                # The corner lozenge, a quarter of it in each square.
                rgb = _shade(dark if cu + cv < 0.09 else light, gx * 0.05)
            elif edge < band:
                rgb = _shade(light, gx * 0.06 + (wave[i] - 0.5) * 0.1)
            elif edge < band + 0.016:
                rgb = line
            elif r < 0.36:
                a = math.atan2(dv, du)
                seg = a / (math.pi / 4)
                f = seg - math.floor(seg)
                star = 0.1 + 0.25 * (1 - abs(f - 0.5) * 2)
                if r < star:
                    # Each point is split down its length, one half lit.
                    half = light if (f < 0.5) == (int(math.floor(seg)) % 2 == 0) else dark
                    along = math.sin(2 * math.pi * (r * 22 + (wave[i] - 0.5)))
                    rgb = _shade(half, along * 0.05)
                elif 0.33 < r < 0.36:
                    rgb = dark
                elif r < 0.07:
                    rgb = line
            # The wax: a broad soft sheen, brighter where the light falls.
            if sheen[i] > 0.58:
                rgb = mix_rgb(rgb, (255, 246, 224), min(0.14, (sheen[i] - 0.58) * 0.6))
            _put(px, i, rgb)
    return px


def _endgrain(spec, size, rng):
    """A floor of wood blocks set on end, the way a library or a workshop is
    floored where the tread must be quiet: each block shows its growth rings
    round a heart that is seldom in the block itself, a check or two split
    out from the heart, and a dark joint of pitch round it. The courses are
    laid in bond, half a block over on every other row; rows and columns
    divide the tile exactly and the rows are even, so the bond wraps."""
    rows, cols = spec["rows"], spec["cols"]
    bh, bw = size / float(rows), size / float(cols)
    lo, mid, hi = spec["stops"]
    ring, joint = spec["ring"], spec["joint"]
    wave = fbm(size, 8, 3, rng)
    blocks = {}
    for r in range(rows):
        for c in range(cols):
            # The heart: anywhere from the middle of the block to well off
            # one side of it, which is how blocks come out of a log.
            hx = rng.uniform(-0.9, 1.9) * bw
            hy = rng.uniform(-0.9, 1.9) * bh
            checks = [rng.uniform(0, 2 * math.pi) for _ in range(rng.choice((0, 1, 1, 2)))]
            blocks[(r, c)] = (hx, hy, rng.uniform(0.3, 0.75), rng.uniform(3.2, 5.0), checks)
    px = bytearray(size * size * 4)
    for y in range(size):
        r = int(y // bh) % rows
        fy = y - r * bh
        shift = (bw / 2.0) if r % 2 else 0.0
        for x in range(size):
            i = y * size + x
            xs = (x + shift) % size
            c = int(xs // bw) % cols
            fx = xs - c * bw
            if fx < 1.2 or fy < 1.2 or fx > bw - 1.0 or fy > bh - 1.0:
                _put(px, i, _shade(joint, (wave[i] - 0.5) * 0.3))
                continue
            hx, hy, tone, step, checks = blocks[(r, c)]
            dx, dy = fx - hx, fy - hy
            d = math.hypot(dx, dy)
            # A year's ring every few pixels, the latewood a thin dark line,
            # bent only a little: a log's rings are near enough circles.
            k = math.sin(2 * math.pi * (d / step + (wave[i] - 0.5) * 0.45))
            v = clamp(tone + (wave[i] - 0.5) * 0.35)
            rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
            if k > 0.6:
                rgb = mix_rgb(rgb, ring, min(0.65, (k - 0.6) * 2.0))
            # Rays: the faint lines running out from the heart across the rings.
            a = math.atan2(dy, dx)
            if math.sin(a * 41) > 0.985:
                rgb = _shade(rgb, -0.07)
            for ca in checks:
                gap = abs(math.atan2(math.sin(a - ca), math.cos(a - ca)))
                if gap * d < 0.9 and d < bw * 1.6:
                    rgb = _shade(joint, 0.15)
            # Worn paler where the feet go, and the sawn face's fine tear-out.
            rgb = _shade(rgb, ((x * 7 + y * 13) % 5 - 2) * 0.012)
            _put(px, i, rgb)
    return px


def _cosmati(spec, size, rng):
    """A Cosmati pavement, as in a great church or a scholar's chapel: in
    each square a big roundel of red porphyry with four small green ones
    round it, joined by bands of white marble, and every space between
    filled with tiny triangles of red, green, white and gilt glass set in a
    pattern. The squares divide the tile and every figure is placed inside
    its own square, so the pavement repeats with no seam."""
    n = spec["squares"]
    step = size / float(n)
    marble, por, ser, gold, joint = spec["marble"], spec["porphyry"], spec["serpentine"], spec["gold"], spec["joint"]
    stain = fbm(size, 4, 4, rng)
    veins = fbm(size, 10, 3, rng)
    tess = step / 16.0
    px = bytearray(size * size * 4)
    big, small, band = 0.29, 0.105, 0.045
    corners = ((0.17, 0.17), (0.83, 0.17), (0.17, 0.83), (0.83, 0.83))

    def stone(base, i, k=0.08):
        # Every stone has veins; marble's are grey, the others' paler.
        v = veins[i]
        out = _shade(base, (stain[i] - 0.5) * 0.18)
        if abs(v - 0.5) < 0.02:
            out = mix_rgb(out, (150, 146, 140) if base == marble else _shade(base, 0.35), k * 5)
        return out

    for y in range(size):
        sy = int(y // step) % n
        fy = (y - sy * step) / step
        for x in range(size):
            i = y * size + x
            sx = int(x // step) % n
            fx = (x - sx * step) / step
            edge = min(fx, fy, 1 - fx, 1 - fy)
            rc = math.hypot(fx - 0.5, fy - 0.5)
            rs = min(math.hypot(fx - cx, fy - cy) for cx, cy in corners)
            # The bands that bind the roundels: a ring round each, and the
            # straight bands from the big one out to the small ones.
            diag = min(abs((fx - 0.5) - (fy - 0.5)), abs((fx - 0.5) + (fy - 0.5))) / math.sqrt(2)
            if edge < 0.012:
                rgb = joint
            elif edge < 0.045:
                rgb = stone(marble, i)
            elif rc < big - band:
                rgb = stone(por, i)
                if abs(rc - (big - band) * 0.62) < 0.008:
                    rgb = stone(marble, i)
            elif rc < big:
                rgb = stone(marble, i)
            elif rs < small - band * 0.8:
                rgb = stone(ser, i)
            elif rs < small:
                rgb = stone(marble, i)
            elif diag < band / 2 and rc < 0.62:
                rgb = stone(marble, i)
            else:
                # The tesserae: a fine grid split into triangles, coloured in
                # a repeating figure, with grey mortar showing between.
                tx, ty = (x - sx * step) / tess, (y - sy * step) / tess
                gx, gy = int(tx), int(ty)
                ux, uy = tx - gx, ty - gy
                if ux < 0.1 or uy < 0.1 or abs(ux - uy) < 0.07:
                    rgb = _shade(joint, 0.2)
                else:
                    upper = ux > uy
                    pick = (gx + gy * 2 + (1 if upper else 0)) % 4
                    rgb = (por, ser, marble, gold)[pick if (gx // 2 + gy // 2) % 2 else (3 - pick)]
                    rgb = stone(rgb, i, 0.04)
            # Centuries of feet: a soft polish, and the wear darker at the joins.
            rgb = mix_rgb(rgb, (60, 54, 46), clamp((stain[i] - 0.62) * 0.8))
            _put(px, i, rgb)
    return px


def _scree(spec, size, rng):
    """A slope of scree: broken stone fallen from the crag above, every
    piece angular and faceted, big ones lying among small, with grit between
    and a few lichen stains on the oldest. Each stone is a jagged polygon
    with its facets lit from the north-west, one to a cell of a wrapping grid
    and a smaller sort scattered over them, all drawn modulo the tile."""
    n = spec["cells"]
    cell = size / float(n)
    grit = fbm(size, 16, 3, rng)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        _put(px, i, _shade(spec["grit"], (grit[i] - 0.5) * 0.5))
    stones = []
    for gy in range(n):
        for gx in range(n):
            stones.append((cell * rng.uniform(0.45, 0.72), (gx + rng.uniform(0.2, 0.8)) * cell,
                           (gy + rng.uniform(0.2, 0.8)) * cell))
    for _ in range(n * n * 3 // 2):
        stones.append((cell * rng.uniform(0.14, 0.3), rng.random() * size, rng.random() * size))
    stones.sort(key=lambda s: -s[0])
    lx, ly = -0.7071, -0.7071
    for r, cx, cy in stones:
        sides = rng.randint(5, 7)
        base = rng.uniform(0, 2 * math.pi)
        angs = sorted(base + 2 * math.pi * (k + rng.uniform(-0.3, 0.3)) / sides for k in range(sides))
        rads = [r * rng.uniform(0.7, 1.15) for _ in range(sides)]
        rgb = rng.choice(spec["stones"])
        lichen = rng.random() < 0.18
        lich = (rng.uniform(-0.4, 0.4) * r, rng.uniform(-0.4, 0.4) * r, r * rng.uniform(0.2, 0.4))
        # The top face: a flat facet inside, its size the stone's own.
        top = rng.uniform(0.35, 0.6)
        ext = int(r * 1.2) + 3
        for shadow in (True, False):
            off = r * 0.25 if shadow else 0.0
            for dy in range(-ext, ext + 1):
                for dx in range(-ext, ext + 1):
                    sx, sy = dx - off, dy - off
                    a = math.atan2(sy, sx)
                    # Which pair of corners this angle lies between, and the
                    # straight edge between them at this angle.
                    k = 0
                    while k < sides and ((a - angs[k]) % (2 * math.pi)) > ((angs[(k + 1) % sides] - angs[k]) % (2 * math.pi)):
                        k += 1
                    k %= sides
                    a0, a1 = angs[k], angs[(k + 1) % sides]
                    p0 = (rads[k] * math.cos(a0), rads[k] * math.sin(a0))
                    p1 = (rads[(k + 1) % sides] * math.cos(a1), rads[(k + 1) % sides] * math.sin(a1))
                    ex, ey = p1[0] - p0[0], p1[1] - p0[1]
                    den = math.cos(a) * ey - math.sin(a) * ex
                    if abs(den) < 1e-9:
                        continue
                    reach = (p0[0] * ey - p0[1] * ex) / den
                    d = math.hypot(sx, sy)
                    if d > reach:
                        continue
                    wx, wy = int(math.floor(cx + dx)) % size, int(math.floor(cy + dy)) % size
                    j = (wy * size + wx) * 4
                    if shadow:
                        px[j] = int(px[j] * 0.6); px[j + 1] = int(px[j + 1] * 0.6); px[j + 2] = int(px[j + 2] * 0.6)
                        continue
                    if d < reach * top:
                        lit = 0.08
                    else:
                        # A side facet faces outward along its edge's normal.
                        nx, ny = ey, -ex
                        ln = math.hypot(nx, ny) or 1.0
                        lit = 0.32 * (nx * lx + ny * ly) / ln - 0.05
                    c = _shade(rgb, lit + (grit[wy * size + wx] - 0.5) * 0.12)
                    if lichen and math.hypot(sx - lich[0], sy - lich[1]) < lich[2]:
                        c = mix_rgb(c, spec["lichen"], 0.55)
                    if reach - d < 1.0:
                        c = _shade(c, -0.35)
                    px[j], px[j + 1], px[j + 2] = c
    return px


PATTERNS = {"flagstone": _flagstone, "planks": _planks, "cobble": _cobble, "lava": _lava,
            "brick": _brick, "carpet": _carpet, "marble": _marble,
            "ashlar": _ashlar, "straw": _straw, "ice": _ice,
            "mosaic": _mosaic, "shingle": _shingle, "reef": _reef,
            "vineyard": _vineyard, "wheat": _wheat, "earth": _earth,
            "riverbed": _riverbed, "mudflat": _mudflat, "reeds": _reeds,
            "thatch": _thatch, "slates": _slates, "pantiles": _pantiles,
            "herringbone": _herringbone, "hextiles": _hextiles, "cinders": _cinders,
            "badlands": _badlands, "jungle": _jungle,
            "chequer": _chequer, "encaustic": _encaustic, "bathwater": _bathwater,
            "gravel": _gravel, "lawn": _lawn, "quarry": _quarry,
            "wharf": _wharf, "fansetts": _fansetts, "wrack": _wrack,
            "churned": _churned, "slush": _slush, "charred": _charred,
            "rushmat": _rushmat, "leaves": _leaves, "saltflat": _saltflat,
            "ledger": _ledger, "moss": _moss, "bones": _bones,
            "hewn": _hewn, "vein": _vein, "coal": _coal,
            "deck": _deck, "shavings": _shavings, "sailcloth": _sailcloth,
            "savanna": _savanna, "mangrove": _mangrove, "autumn": _autumn,
            "steppe": _steppe, "glacier": _glacier, "canyon": _canyon,
            "cloudforest": _cloudforest, "terrazzo": _terrazzo, "rockpools": _rockpools,
            "orchard": _orchard, "ruts": _ruts, "duckweed": _duckweed,
            "trodden": _trodden, "sawdust": _sawdust, "lavender": _lavender,
            "shakes": _shakes, "glasshouse": _glasshouse, "tanbark": _tanbark,
            "lapis": _lapis, "runeflags": _runeflags, "blight": _blight,
            "bilge": _bilge, "copperroof": _copperroof, "floorcloth": _floorcloth,
            "ballast": _ballast, "dunnage": _dunnage, "cabletier": _cabletier,
            "basketweave": _basketweave, "sootflags": _sootflags, "brassinlay": _brassinlay,
            "duckboards": _duckboards, "wettiles": _wettiles, "hotspring": _hotspring,
            "kilim": _kilim, "delft": _delft, "marquetry": _marquetry,
            "endgrain": _endgrain, "cosmati": _cosmati, "scree": _scree}


def render(name, size, seed):
    """Return RGBA bytes for one seamless terrain tile."""
    spec = TERRAINS[name]
    rng = random.Random("%s:%s" % (name, seed))
    if spec.get("pattern"):
        px = PATTERNS[spec["pattern"]](spec, size, rng)
        for count, rgb, alpha, rmin, rmax in spec.get("grain", []):
            _speckle(px, size, rng, count, rgb, alpha, rmin, rmax)
        return bytes(px)
    kind = spec.get("kind", "fbm")
    field = (ridged if kind == "ridged" else fbm)(size, spec["cells"], spec["octaves"], rng)
    # A light domain warp kills the faint square banding that low-octave value
    # noise leaves behind, and costs one extra pair of cheap fields.
    field = warp(field, size,
                 fbm(size, 8, 3, rng), fbm(size, 8, 3, rng),
                 size * spec.get("warp", 0.035))

    if spec.get("bands"):
        # Dunes and strata need a direction. A sine across the tile at a whole
        # number of periods stays seamless; the noise field bends it so it does
        # not read as corduroy.
        # Whole-number wave counts in x and y: any other angle puts a phase
        # jump at the tile edge, and the seam shows the moment it is repeated.
        kx, ky, depth = spec["bands"]
        for y in range(size):
            for x in range(size):
                i = y * size + x
                u = (kx * x + ky * y) / size
                b = 0.5 + 0.5 * math.sin(2 * math.pi * (u + (field[i] - 0.5) * 0.55))
                field[i] = clamp(field[i] * (1.0 - depth) + b * depth)

    lo, mid, hi = spec["stops"]
    contrast = spec.get("contrast", 0.5)
    px = bytearray(size * size * 4)
    for i in range(size * size):
        v = clamp((field[i] - 0.5) / max(0.05, contrast) + 0.5)
        rgb = mix_rgb(lo, mid, v * 2.0) if v < 0.5 else mix_rgb(mid, hi, (v - 0.5) * 2.0)
        j = i * 4
        px[j], px[j + 1], px[j + 2], px[j + 3] = rgb[0], rgb[1], rgb[2], 255

    if spec.get("furrows"):
        # Farmland reads as farmland because of the plough lines, not the colour.
        for _ in range(6):
            ang = rng.choice([0.0, math.pi / 2]) + rng.uniform(-0.12, 0.12)
            step = rng.uniform(5, 9)
            shade = rng.choice([(132, 120, 70), (206, 192, 132)])
            for k in range(int(size / step) + 2):
                off = k * step + rng.uniform(-1, 1)
                for t in range(size * 2):
                    x = (math.cos(ang) * t * 0.5 - math.sin(ang) * off)
                    y = (math.sin(ang) * t * 0.5 + math.cos(ang) * off)
                    j = ((int(y) % size) * size + (int(x) % size)) * 4
                    px[j] = int(px[j] + (shade[0] - px[j]) * 0.10)
                    px[j + 1] = int(px[j + 1] + (shade[1] - px[j + 1]) * 0.10)
                    px[j + 2] = int(px[j + 2] + (shade[2] - px[j + 2]) * 0.10)

    if "canopy" in spec:
        count, dark, light, rmin, rmax = spec["canopy"]
        for _ in range(count):
            cx, cy = rng.random() * size, rng.random() * size
            r = rng.uniform(rmin, rmax)
            _blob(px, size, cx, cy + r * 0.35, r, dark, 0.55, 0.5)
            _blob(px, size, cx, cy, r * 0.86, light, 0.42, 0.6)

    for count, rgb, alpha, rmin, rmax in spec.get("grain", []):
        _speckle(px, size, rng, count, rgb, alpha, rmin, rmax)

    return bytes(px)

"""Bake the starter asset pack.

Run once on first launch, or by hand to re-roll the pack from a different seed:

    python tools/genpack.py --seed harbour --size 256

Terrain comes out as seamless PNG tiles; symbols come out as SVG, so they stay
sharp at print resolution and can be opened in any editor.
"""

import argparse
import json
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from server.png import encode          # noqa: E402
from tools import stamps, terrain      # noqa: E402

PACK_ID = "starter"

# Raised whenever the generators gain art. A pack baked by an older version is
# rebaked on the next launch, from its own seed, so new textures and symbols
# reach a copy that was set up before they existed. The recipes already in the
# pack must never change -- every map on disk is drawn from them -- so this
# only ever adds; tools/terrain.py and tools/stamps.py say the same.
#   1  the first pack: 17 textures, 29 symbols
#   2  2026-10-06: flagstone, floorboards, cobblestones; eight furnishings
#   3  2026-10-07: cave floor, underground pool, lava; eight underground symbols
#   4  2026-10-08: brick, carpet, marble tiles; eight fittings
#   5  2026-10-09: sandstone, straw, frozen lake; eight camp and market symbols
#   6  2026-10-10: mosaic, shingle beach, coral reef; eight coast symbols
#   7  2026-10-11: vineyard, wheat field, packed earth; eight farm symbols
#   8  2026-10-12: stony riverbed, mudflat, reed bed; eight river symbols
#   9  2026-10-13: thatch, slate and pantile roofs; eight town symbols
#  10  2026-10-14: herringbone parquet, hexagonal tiles, smithy cinders; eight
#      workshop symbols
#  11  2026-12-09: badlands, heather moor, jungle; eight wilds symbols for a
#      hex crawl
#  12  2026-12-09 (later): chequered stone, encaustic tiles, bath water; eight
#      symbols for the keep
#  13  2026-12-10: garden gravel, striped lawn, quarry tiles; eight garden
#      symbols
#  14  2026-12-11: wharf boards, fan setts, kelp wrack; eight harbour symbols
#  15  2026-12-12: churned mud, trampled snow, charred boards; eight siege
#      symbols
#  16  2026-12-13: rush matting, fallen leaves, salt flat; eight symbols for
#      the road to the gate
#  17  2026-12-14: ledger stones, moss, scattered bones; eight graveyard
#      symbols
#  18  2026-12-15: hewn rock, an ore vein, a coal seam; eight symbols for a
#      mine's workings
#  19  2026-12-16: a ship's deck, wood shavings, sailcloth; eight shipyard
#      symbols
#  20  2026-12-17: savanna, mangrove swamp, autumn forest; eight more symbols
#      for the wilds
#  21  2026-12-18: steppe, glacier, canyon country; eight symbols for the
#      long road
#  22  2026-12-19: cloud forest, terrazzo, rock pools; eight kitchen symbols
#  23  2026-12-20: orchard in blossom, rutted track, duckweed pond; eight
#      symbols for market day
#  24  2026-12-21: trodden grass, sawdust, lavender field; eight symbols
#      for fair day
#  25  2026-12-22: wooden shingles, glasshouse roof, tanbark; eight symbols
#      for a menagerie
#  26  2026-12-23: lapis tiles, rune-cut flagstones, blighted ground; eight
#      symbols for the wizard's study
#  27  2026-12-25: bilge water, copper roof, painted floorcloth; eight
#      symbols for a ship's cabin
#  28  2026-12-26: stone ballast, dunnage boards, a cable tier; eight
#      symbols for a ship's galley and hold
#  29  2026-12-28: basketweave parquet, sooty flagstones, brass-inlaid
#      stone; eight symbols for lamps and lights
#  30  2026-12-29: duckboards, wet glazed tiles, a hot spring; eight
#      symbols for a bathhouse
#  31  2026-12-30: a woven kilim, Delft tiles, a marquetry floor; eight
#      symbols for a bedchamber
#  32  2026-12-31: end-grain wood blocks, a Cosmati pavement, scree; eight
#      symbols for a library
ART_VERSION = 32


def build(out_dir, seed="v1", size=256, log=print):
    terr_dir = os.path.join(out_dir, "terrain")
    stamp_dir = os.path.join(out_dir, "stamps")
    os.makedirs(terr_dir, exist_ok=True)
    os.makedirs(stamp_dir, exist_ok=True)

    assets = []
    started = time.time()
    names = list(terrain.TERRAINS)
    for i, name in enumerate(names, 1):
        spec = terrain.TERRAINS[name]
        path = os.path.join(terr_dir, name + ".png")
        with open(path, "wb") as fh:
            fh.write(encode(size, size, terrain.render(name, size, seed)))
        assets.append({
            "id": "%s/%s" % (PACK_ID, name), "kind": "terrain", "label": spec["label"],
            "group": spec["group"], "file": "terrain/%s.png" % name,
            "width": size, "height": size, "tileable": True,
        })
        log("  terrain %2d/%d  %s" % (i, len(names), name))

    for sid, label, group, variant, svg in stamps.build(seed):
        path = os.path.join(stamp_dir, sid + ".svg")
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(svg)
        assets.append({
            "id": "%s/%s" % (PACK_ID, sid), "kind": "stamp", "label": label,
            "group": group, "file": "stamps/%s.svg" % sid, "variant": variant,
        })

    manifest = {
        "id": PACK_ID,
        "name": "Starter Pack",
        "author": "generated",
        "license": "CC0-1.0",
        "generated": True,
        "artVersion": ART_VERSION,
        "seed": seed,
        "tileSize": size,
        "assets": assets,
    }
    with open(os.path.join(out_dir, "pack.json"), "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=1)
    log("  %d assets in %.1fs" % (len(assets), time.time() - started))
    return manifest


def main():
    ap = argparse.ArgumentParser(description="Generate the starter asset pack")
    ap.add_argument("--seed", default="v1")
    ap.add_argument("--size", type=int, default=256)
    ap.add_argument("--out", default=os.path.join(ROOT, "assets", "packs", PACK_ID))
    args = ap.parse_args()
    print("Generating starter pack -> %s" % args.out)
    build(args.out, args.seed, args.size)


if __name__ == "__main__":
    main()

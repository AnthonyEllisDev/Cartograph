# Daily log

One entry per working day. The daily maintenance run reads this before it
starts, so it knows what has already been done and does not do it twice.

---

## 2026-12-31 -- cover by the four-corner rule, and the library art

Anthony's working copy matched `origin/main` (`f2deec6`, "update 12/30"):
all 143 tracked files the same size, the twelve files the 12/30 run
delivered plus `render.js`, `server/http.py`, `server/safe.py` and `app.py`
staged and compared byte for byte (line endings aside) with the clone, and
nothing untracked outside what `.gitignore` covers. The 12/30 work was
committed in that commit. So this was a feature day.

**Baseline: green.** 2,211 of 2,211 across the fifty-three suites, plus
`battle` and `demo` with no errors, from a pristine clone on 7871 while the
day's work ran in a separate copy on 7872. No perf flake. The suite list
taken from `test/*.mjs` less `browser.mjs`, as the 12/30 entry advises.

**Review.** `node --check` on every module, extension and test,
`py_compile` on the server and the generators, the non-ASCII scan of the
diff (none added in code). `server/` unchanged since October: the Origin
check and every client path through `safe.py` still in place. No direct
`layer.visible` or `layer.opacity` in render.js. The 12/30 diff re-read
(`eyeHeight`, `eyeTo`, the per-end tags, the redraw on any setting): no
defects. One nit fixed: the comment over the Measure tool's `actions()`
was there twice.

**The feature: cover.** The Measure tool answered whether one creature
could see another, but not the question asked straight after it every
round: how much of the target can be hit. Foundry has several modules for
exactly this (Simbul's Cover Calculator, whose "Four Corner" mode is the
DMG's rule; Simple Cover 5e; Alternative Token Cover), and nothing in
Cartograph did it -- grepped, not just read in the log. Passed over: heights
and difficult terrain in the frame legend; a real shadow length from a hung
light (an invariant change, wants its own day); a kept route's name that
follows its length; `registerExporter`.

- `coverBetween(doc, from, to, { eye, eyeTo, walls })` in doc.js, with
  `COVER_GRADES`. The DMG's grid rule: from a corner of the attacker's
  square, a line to each corner of the target's; one or two blocked is half
  cover (+2), three three-quarters (+5), four total. The attacker gets the
  corner that leaves the least cover, nearer the target on a tie, as the
  Foundry modules do. Every line is a `sightBetween` line, so walls, blocking
  paths and raised ground stop it as they stop the eye, and the eye heights
  (the far end's too) apply. Corners are taken 2% inside each square, so a
  wall along a grid line counts only from the side it faces rather than by
  rounding. Null on a hex grid, with no grid, from a square to itself, or
  with an end at infinity.
- Measure tool: a third mode, *Cover (four-corner rule)*, with the line of
  sight's eye-height boxes and nothing to keep. `sight()` now means "two
  ended" (sight or cover), `cover()` the new mode, `eyes()` the shared
  options, `coverReading()` the answer, `coverOverlay` the picture: the
  chosen corner marked, the four lines green and then red and dashed past
  what stopped them, the target's square tinted by grade, the reading above.
  Not in the map and not an undo step, like the rest of the tool.
- Extension API additive (`API_VERSION` stays 1): `api.map.coverBetween`
  and `api.map.COVER_GRADES`, documented in EXTENSIONS.md.
- A separate reviewer read the diff cold and found nothing serious. Taken
  from it: the DMG actually calls four blocked lines three-quarters when the
  attack can still get through (an arrow slit) and makes total cover a
  matter of being wholly hidden, so the comment, the README and the test now
  say that four is total *here*, as Simple Cover 5e reads it, rather than
  crediting the DMG; the overlay no longer says "attacker and target need
  squares of their own" between the first click and the second; the
  `corners` docstring now says what it counts; the answer box is held on the
  canvas vertically; and the tint check compares against the square below
  instead of passing by one level of red.

**Art version 32 (a library).** Textures: **end-grain blocks** (floor,
`_endgrain`: blocks in bond, rings round a heart usually outside the block,
checks and rays; the first bake's rings were wide wavy stripes and were
tightened), **Cosmati pavement** (floor, `_cosmati`: porphyry roundel, four
serpentine ones, marble bands, triangle tesserae), **scree** (land,
`_scree`: faceted angular stones lit from the north-west, a smaller sort,
grit and lichen; the first draft lit the facets from the wrong side).
Stamps, a new `library` group (in `VARIED`), three variants each: library
ladder (or library steps), globe, book stacks, wing chair with footstool,
chained book desk, plan chest (drawer sometimes out, growing the stamp
downward), book press, library table. Helper `_closed_book`; constants
`GLOBE_SEA`, `GLOBE_LAND`. The first contact sheet's chains were invisible
and two open books could overlap on the desk; both fixed. All 888 assets of
version 31 bake byte-identical at seed `v1`; 915 at version 32. ASSETS.md:
110 textures, 277 symbols.

**Verification.** New suite `cover` (46): `node test/cover.mjs
http://127.0.0.1:7871` (`npm run cover`). It makes "Cover Check" (battle)
and puts the Measure tool back to a route at the end. Its first run failed three checks, all the
test's own design (a scene where every attacker corner saw the same, and a
red-line sample that fell in the dashes' gaps); the scene became a peek
round the end of a wall, which tells the corners apart (4, 0 and between).
Then every suite twice, back to back, on the work server, the list from
`test/*.mjs`: 2,257 of 2,257 across fifty-four suites both times, the same
checks passing in both, plus `battle` and `demo` with no errors. No perf
flake. The reviewer's changes were made before the two rounds, which ran on
the final code. Screenshot looked at: a wall across a target's face, the
attacker's corner marked, four lines green to the wall and red past it, the
target's square red, *Total cover (cannot be targeted) · 4 of 4 lines
blocked · 40 ft*; contact sheets of the three textures tiled two by two and
the twenty-four new symbols.

**Limits, left honestly.** One square each end: a large creature is
measured to the one of its squares the attacker sees best, by hand.
Creatures in the way are not counted (the map has none). An arrow slit reads
as total cover (above). The 2% inset can turn a line that would only graze
the corner of a raised square into one that crosses it, which shows only
when two ledges pinch diagonally between adjacent creatures -- the reviewer
found a half-cover answer there where the exact corners would say none; the
best-corner choice hid it in every longer case tried. Squares only, like the
heights. Art ideas left: shop signs; a field kitchen; curved mine rails,
points and a turntable; a scriptorium to go with the library.

---

## 2026-12-30 -- a far end at its own height, and the bedchamber art

Anthony's working copy matched `origin/main` (`159ba75`, "update 12/29"):
all 142 tracked files staged and compared byte for byte with the clone, none
different, and nothing untracked outside what `.gitignore` covers. The 12/29
work was committed in that commit. So this was a feature day.

**Baseline: green.** 2,164 of 2,164 across the fifty-three suites, plus
`battle` and `demo` with no errors, from a pristine clone on 7871 while the
day's work ran in a separate copy on 7872. No perf flake. A harness note:
`package.json` has no script for `generate`, `dungeon`, `guards`,
`regress`, `labels`, `lighting` or `props`, so a runner that takes its list
from the scripts misses seven suites (this run's first pass did, and ran
them afterwards). Take the list from `test/*.mjs`, less `browser.mjs`.

**Review.** `node --check` on every module, extension and test,
`py_compile` on the server and the generators, the non-ASCII scan of the
diff (none added), and an AST check that no module-level name is defined
twice in either generator. `server/` unchanged since the last review. The
12/29 diff (keeping a route as a path) re-read: no defects. One pre-existing
defect found and fixed, reproduced first on a pristine copy: **changing a
tool's setting did not redraw the overlay**, only `size` did, so with a line
of sight on screen, typing a new eye height changed the tool's answer
(`sightReading()` said clear) while the line stayed red and dashed until the
pointer next moved. `renderToolOptions` now requests a frame after any
setting changes (requests are coalesced, so a slider drag costs nothing
extra). The suite checks the line turns green with no pointer movement.

**The feature: a far end at its own height.** 12/26's limits said one eye
height served both ends of a line of sight, so "a rider and a halfling are
the same height to it"; the hand-off listed per-end eye heights first among
the candidates for three days running. Research: Foundry's *Wall Height*
gives each token a height from its size, *Alt Token Visibility* lets the
viewer's vision height and the target's points be set separately, and
*Terrain Height Tools*' ruler, which Cartograph's follows, measures between
tokens of their own heights. Passed over: heights and difficult terrain in
the frame legend; a real shadow length from a hung light (an invariant
change, wants its own day); a kept route's name that follows its length;
`registerExporter`.

- `sightBetween(doc, from, to, { eye, eyeTo, walls })`: `eyeTo` is the far
  end's height above its own ground, defaulting to `eye`, so every caller
  that does not pass it answers exactly as before (checked: the same
  result object with and without `eyeTo` equal to `eye`). Both read by one
  helper, `eyeHeight`: null, blank and NaN mean the default, negatives 0,
  Infinity the `HEIGHT_LIMIT`. The result gains `eyeTo`.
- Measure tool, line of sight: *The same at the far end* (ticked by
  default). Unticked, the first box becomes *Near end: eyes this high* and
  *Far end: this high* appears, starting at the near end's value. While it
  is ticked a remembered `eyeTo` is not passed at all, so the panel and the
  answer cannot disagree. Each end of the line carries a small tag with its
  height when the two differ.
- A first draft had a *Swap the two ends* button, meant to show "the
  giant's view". The separate reviewer pointed out that a sight line is one
  straight line between the two eyes, so it is symmetric: swapping the
  points with the heights tied to the near and far boxes only moved the
  heights onto each other's squares, a different scene, and the README's
  sentence that the giant sees the halfling the halfling cannot see was
  false. The button is gone, the README says the line is the same from
  either end, and the suite checks the backward measurement gives the same
  answer. The reviewer found nothing else.
- Not in the map and not an undo step, like the rest of the Measure tool.
  Extension API additive (`API_VERSION` stays 1): the `eyeTo` option and
  field, documented in EXTENSIONS.md.

**Art version 31 (a bedchamber).** Textures, all floors: **woven kilim**
(`_kilim`: bands of stepped lozenges, zigzags and dots on a 64-knot grid,
abrash per weft row, warp ribbing, wear; first bake's wear read as fog and
was toned down, and the suite's seam check caught the tile's top and bottom
meeting at a hard band edge, so the weave is shifted one knot to put the
wrap inside a stripe), **Delft tiles** (`_delft`: four motifs, a quarter
corner ornament per corner so four tiles make one; the craze first read as
marble veins and was cut back), **marquetry floor** (`_marquetry`: walnut
squares with a split-point compass star, holly band, ebony line, corner
lozenges, wax). Stamps, a new `bedchamber` group (in `VARIED`), three
variants each: four-poster bed (helpers `_quilt`, `_drape`), clothes press
(sometimes a door open, which grows the stamp downward), washstand,
dressing table with its stool, cradle, folding screen, bedside table
(`night-table`), prie-dieu. Constants `LINEN`, `PORCELAIN`,
`PORCELAIN_BLUE`. The first contact sheet had the open door as a sliver
and the screen too thin with a gown like a balloon; both redrawn. All 861
assets of version 30 bake byte-identical at seed `v1`; 888 at version 31.
ASSETS.md: 107 textures, 269 symbols.

**Verification.** New suite `eyes` (47): `node test/eyes.mjs
http://127.0.0.1:7871` (`npm run eyes`). It makes "Eye Heights Check"
(battle) and puts the Measure tool's settings back at the end, since they
are kept on disk and `sight` reads them. It failed its first run on the kilim's seam (above) and nothing else. Then
every suite twice, back to back, on the work server, the list taken from
`test/*.mjs`: 2,211 of 2,211 across fifty-four suites both times, the same
checks passing in both, plus `battle` and `demo` with no errors. No perf
flake. The swap button's removal was made before the two rounds, which ran
on the final code. Screenshot looked at:
a 20 ft giant behind a 10 ft pillar half way, tagged *5 ft* and *20 ft* at
the ends, the reading *In sight* at 50 ft; contact sheets of the three textures tiled
two by two and the twenty-four new symbols.

**Limits, left honestly.** One point per end, not a body: the line runs
from one height to the other, so whether any part of a creature shows over a
wall (Foundry's modules sample several points on a token for cover) is not
asked. Squares only, like the heights.
Tool settings are global, so a far height set on a map in feet is still
there on a map in metres. Art ideas left: shop signs; a field kitchen;
curved mine rails, points and a turntable; a library to go with the
bedchamber.

---

## 2026-12-29 -- a measured route kept as a path, and the bathhouse art

Anthony's working copy matched `origin/main` (`7685c35`, "update 12/28"):
every tracked file the same size, the twelve files the 12/28 run delivered
staged and compared byte for byte (line endings aside) with the clone, and
nothing untracked outside what `.gitignore` covers. The 12/28 work was
committed in that commit. So this was a feature day.

**Baseline: green.** 2,127 of 2,127 across the fifty-two suites, plus
`battle` and `demo` with no errors, from a pristine clone on 7871 while the
day's work ran in a separate copy on 7872. No perf flake. Harness notes as
before: `npm install playwright` in the clone first (a fresh clone has no
`node_modules`, and every suite fails at the import without it), then
`CG_CHROME=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome`; `pro` and
`theme` print "N passed, 0 failed". A full round takes about fifty minutes
on the two-core container, so run it in the background.

**Review.** `node --check` on every module, extension and test,
`py_compile` on the server and the generators, the non-ASCII scan (nothing
new outside comments and UI strings; the day's only added non-ASCII is a
middle dot in a README example). `server/` unchanged since the last review:
the Origin check and every client path through `safe.py` still in place. No
direct `layer.visible` or `layer.opacity` in render.js. The 12/28 diff
re-read: `lightHeight` clamps `Infinity` to the limit and reads NaN, blank
and negative as the floor; the Light tool writes `height` only above 0; the
Selected panel can leave `height: 0` in the file after a slider is dragged
back down, which `lightHeight` reads as the floor, so it is harmless and
was left. No defects found.

**The feature: keep a measured route as a path.** The README's own limits
said a route "is not saved and is not drawn on an export (draw it as a
path)", which means measuring a journey and then drawing it again by hand.
Research: Owlbear Rodeo's *Path Measure* extension has a *Draw* mode that
leaves the measured path and its distance on the map, and Foundry's ruler
keeps waypoints but only for a token's move; Dungeondraft and Inkarnate
measure nothing. It was on the hand-off's candidate list. Passed over:
per-end eye heights for line of sight (small, and its own day); heights and
difficult terrain in the frame legend; a real shadow length from a hung
light (a bigger invariant change, wants its own day); `registerExporter`.

- Enter, or *Keep the route as a path* in the Measure tool's panel, turns
  the route into one path op on the paths layer (`targetLayer`, so the
  active one if it is a paths layer, a locked one skipped), one *Keep
  route* undo step, and clears the route. Not offered for a line of sight.
- *Keep it as*: trail (default), road or sea route (`KEEP_KINDS`); a
  remembered setting naming any other kind falls back to a trail. Width and
  colour are the Path tool's own remembered ones for that kind.
- Always `sharp: true`, with the stops as its points: a smoothed course
  would be shorter than the distance measured, and the Selected panel's
  *length* line reads `R.pathLength` of the course. The suite checks the two
  agree to 1e-6 of a cell.
- *Name it with the distance* (default on) sets the path's existing `name`
  field to the reading, plus the days when the map has a day's travel
  (`80.1 mi · 3.3 days`); the legs, going and climb are left out.
- No new op fields, no renderer change, no extension API change: a kept
  route is an ordinary path from then on.

**Art version 30 (a bathhouse).** Textures: **duckboards** (floor,
`_duckboards`: slats across the tile over dark water, battens showing in
the gaps, a butt joint per slat measured with `_wrap_gap`, damp patches),
**wet glazed tiles** (floor, `_wettiles`: eight tiles across, each glaze
picked from its place in the grid, a bevel, a glint, and standing water
from a warped field; the first glints read as squiggles and were toned
down), **hot spring** (water, `_hotspring`: contours of a warped field as
travertine rims, pools deep at the foot of each rim and shallow at the
next, an orange mat at the lip; first drawn at five levels, where the
terraces did not read, and redrawn at eleven). Stamps, a new `bathhouse`
group (in `VARIED`), three variants each: plunge pool, sauna stove, slatted
bath bench, stone laver, towel rail, wooden soaking tub, rubbing slab,
buckets and ladle. Helper `_steam_curls`; constants `TOWEL`, `MARBLE_SLAB`,
`MARBLE_VEIN`, `SAUNA_STONE`. All 834 assets of version 29 bake
byte-identical at seed `v1`; 861 at version 30 (plus `pack.json`).
ASSETS.md: 104 textures, 261 symbols. This takes the plunge pool off the
art ideas list.

**Verification.** New suite `keeproute` (37): `node test/keeproute.mjs
http://127.0.0.1:7871` (`npm run keeproute`). It makes "Kept Route Check"
(region). It passed on its first run; one weak check (width and colour
merely present) was tightened to compare against the Path tool's own
settings. Then every suite twice, back to back, on the work server:
2,164 of 2,164 across fifty-three suites both times, identical pass
sets, plus `battle` and `demo` with no errors. No perf flake. Screenshots looked at: a three-leg route before and after Enter,
the trail lettered *80.1 mi · 3.3 days* along its middle leg and *Keep
route* in History; the three textures tiled two by two with the
twenty-four new symbols placed on them.

**Limits, left honestly.** A kept route takes the name from the moment it
was kept: reshape the path and its name still says the old distance (the
Selected panel's length line is the live figure). A hex route's path runs
straight between hex centres, not hex edge to hex edge. Art ideas left:
shop signs; a field kitchen; curved mine rails, points and a turntable; a
wizard's bedchamber or library.

---

## 2026-12-28 -- lights hung high, and the lamp art

Anthony's working copy matched `origin/main` (`6dbe39e`, "update 12/27"):
all 140 tracked files the same size, nothing untracked outside what
`.gitignore` covers. The 12/26 work was committed as part of that commit.
The 12/27 run skipped (the 12/26 delivery was still uncommitted then) and,
as skip days do, wrote no entry, which is why there is none above this one.
So this was a feature day.

**Baseline: green.** 2,082 of 2,082 across the fifty-one suites, plus
`battle` and `demo` with no errors, from a pristine clone on 7871 while the
day's work ran in a separate copy on 7872. No perf flake. Harness notes as
before: the npm Playwright wants a headless shell the container does not
have, so `CG_CHROME=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome`;
`pro` and `theme` print "N passed, 0 failed" rather than "N/M passed".

**Review.** `node --check` on every module, extension and test,
`py_compile` on the server and the generators, the non-ASCII scan of the
diff (none added). `server/` unchanged since the last review: the Origin
check and every client path through `safe.py` (`under`, `slug`) still in
place. No direct `layer.visible` or `layer.opacity` in render.js. The
lighting's relight routes were re-read for the new field: a light's height
is a field of the light op, so every route that changes it (the Light tool's
placement and its undo, `editObject` in the Selected panel and its undo, an
extension calling `api.invalidate` on the lighting layer) already rebuilds
the lighting, and nothing else can move it; the per-render `cast` cache in
`renderLights` is keyed by op and thrown away each render. No defects found
in the code read. One cosmetic nit from 12/26's review fixed: the Measure
tool's line-of-sight reading box sat at the line's midpoint and covered the
height label of the square in the way; it is now lifted clear of the
squares in the way (`sightOverlay`, `above`). Looked at in a screenshot.

**The feature: lights hung high.** 12/25's "limits, left honestly" said a
light stands on its square with no height of its own, so a lantern hung high
does not see over a low wall; 12/26 listed lights with their own height
first among the candidates. Research: Foundry's *Elevated Vision* and *Wall
Height* give lights a height that the terrain's shadows are measured from,
and Dungeondraft and Owlbear Rodeo have nothing of the kind. It completes
the heights-and-light work rather than starting something new. Passed over:
per-end eye heights for line of sight (small, and a separate day's slice);
heights and difficult terrain in the frame legend; keeping a measured route
as a path (a path can already be drawn); and, again, heights in the
Universal VTT export (no field for them).

- `lightHeight(op)` in render.js (exported, so on `api.render`): a light's
  `height` in map units, absent/blank/negative/nonsense = 0, clamped to
  `HEIGHT_LIMIT`. `heightSegments` adds it to the light's base, so every
  test -- a square stops it when it stands the layer's `blockAt` above it,
  the pit's open ground walls it in -- is made from the flame. One line in
  the renderer; the field is per light, so one light's height moves no
  other light's ground.
- *Hung this high* (0 to 60, the map's units) in the Light tool, not one of
  the preset's fields, so it does not flip Source to Custom; written into
  the op only when above 0, so a map that never hangs a light saves the same
  JSON it always did. The same slider in the Selected panel for a held light
  (an *Edit light* step; undo removes the field again). A hung light shows
  a small "10 ft up" tag beside its marker while the Light tool is out.
- Not in the Universal VTT export (no field). Players' copy lights from the
  same height. Walls still stop it at any height. Square grids only, like
  the heights. Extension API additive (`API_VERSION` stays 1):
  `api.render.lightHeight`, and the `height` field documented in
  EXTENSIONS.md.

**Art version 29 (lamps and lights).** Textures, all floors: **basketweave
parquet** (`_basketweave`; pixel-centre sampling so the two-pixel joints sit
evenly either side of a block edge -- the first bake's one-sided joints made
the wrap seam the worst line in the tile, which the seam check caught),
**sooty flagstones** (`_sootflags`, built on `_flagstone`, soot laid over in
drifts, scorch rings and wax), **brass-inlaid stone** (`_brassinlay`, dark
veined stone with a brass grid, lozenges and rosettes, two pattern cells
across the tile). Stamps, a new `lamps` group (in `VARIED`), three variants
each, each on its own pool of light (`_pool`): cartwheel chandelier, hanging
lantern, candelabrum, cresset, votive candle stand, light crystal, standing
oil lamp, rushlight holder. New constants `CRYSTAL`, `CRYSTAL_DARK`. The
candles reuse the wizard's-study `_candle`; a first draft defined a second
`_candle` below the first, which shadowed it and broke the summoning circle
-- caught by baking the whole pack, renamed away and then dropped for the
original. All 807 assets of version 28 bake byte-identical at seed `v1`; 834
at version 29 (plus `pack.json`). ASSETS.md: 101 textures, 253 symbols. The
first contact sheet's soot was too faint and its scorches read as holes;
redrawn before the final bake, and the hanging lantern drawn larger.

**Verification.** New suite `hanglight` (45): `node test/hanglight.mjs
http://127.0.0.1:7871` (`npm run hanglight`). It makes "Hung Light Check"
(battle). Its first run failed three of its own expectations rather than the
feature: `Infinity` read as the floor where the eye height clamps it to the
limit (now the limit, for consistency), a check that expected a 10 ft
pillar to stop a light hung 4 ft up when it stands only 6 ft above it,
under the layer's 10 (the rule is the threshold, so the check was wrong),
and a probe so far from the light that the falloff alone made it
dark (now read behind the obstacle against the same place with nothing
there). Then every suite twice, back to back, on the work server: 2,127
of 2,127 across fifty-two suites both times, plus `battle` and `demo` with
no errors. No perf flake. Screenshots looked at: a torch hung 10 ft up beside a 10 ft
pillar, the floor behind and the pillar top lit and the tag reading *10 ft
up*; the line-of-sight box lifted clear of the blocking square; contact
sheets of the three textures tiled two by two and the twenty-four new
symbols.

**Limits, left honestly.** The rule is still the layer's threshold, not a
real shadow length: a light 4 ft up beside a 10 ft pillar on a layer set to
10 is not stopped at all (6 ft is under 10), where a real lamp would throw
a short shadow. One height per light, not a cone tilted down. Not in the
tabletop export. Art ideas left: shop signs; a plunge pool; a field
kitchen; curved mine rails, points and a turntable; a wizard's bedchamber
or library.

---

## 2026-12-26 -- line of sight over the heights, and the galley-and-hold art

Anthony's working copy matched `origin/main` (`6cbf144`, "update 12/25"):
every one of the 139 tracked files was the same size, the eleven files the
12/25 run delivered plus `tools.js`, `server/http.py`, `server/safe.py` and
`app.py` were staged and compared byte for byte, and nothing untracked lay
outside what `.gitignore` covers. So this was a feature day.

**Baseline: green.** 2,027 of 2,027 across the fifty suites, plus `battle`
and `demo` with no errors, from a pristine clone on 7871 while the day's
work ran in a separate copy on 7872. (`pro` now prints 25 and `ext` 17, not
the 24 and 16 the run's instructions still give.) The Playwright symlink
trap from 12/25 applied again.

**Review.** `node --check` on every module, extension and test,
`py_compile` on the server and generators, the non-ASCII scan of the diff
(the only hit is the em dash already in the `api.map` row of EXTENSIONS.md).
The new code was given to a separate reviewer that had not seen it written;
it also re-checked that every client path in `server/` goes through
`safe.py` (`under`, `slug`) and that the Origin check still refuses a
cross-origin `GET /api/projects` (403 live). It fuzzed `sightBetween`
against a brute-force 3D sampling over about 25,000 random fields and
segments and found:

- *A line lying exactly along a grid line was in the square on one side of
  it.* `squareSpans` took the square under the span's midpoint, which on a
  grid line is the one below or to the right, so a ledge on that side
  stopped the line and the same ledge opposite did not. Such a line is now
  in neither square. Only reachable with snapping off or through the API,
  since the mode snaps to square middles. Fixed; checked in the suite.
- *An end at infinity hung the tab* (the grid-line walk never ended), only
  through the API. Now answered as clear.
- *A cleared eye box was a height of 0 after a reload* (NaN saves as null,
  and `Number(null)` is 0). Null, NaN and '' now mean the default; Infinity
  clamps to `HEIGHT_LIMIT` rather than falling back.
- *Backspace in sight mode took one end off* and the line jumped to an
  earlier, hidden stop carried over from route mode. It now clears the line.
- *Pre-existing:* the 'document' listener cleared `points` but not the
  Measure tool's `down`, so a map opened mid-press started its next
  measurement from the old map's point. It now clears `down` too.

Left as they are, and said here: a wall exactly collinear with the sight
line does not stop it, and one passing through an end point stops it at
once (neither reachable from middle-snapped ends unless a wall runs through
a square's middle); the default eye height is written into the tool
settings from the first map's cell size, so a later map with a different
cell keeps the first one's value until changed.

**The feature: line of sight over the heights.** Research: Foundry's
*Terrain Height Tools* has a "Line of Sight Ruler" that is white where clear
and coloured and dashed where it meets raised ground, and *Elevated Vision*
shadows token sight by terrain height; Cartograph has had heights since
12/23 and heights that stop the light since 12/25, and 12/25's limits said
plainly there was no line-of-sight ruler. It is the question a GM asks every
round on a map with a dais or a pit. Passed over: lights with a height of
their own (useful, but a change to the lighting's invariants for a smaller
gain); heights and difficult terrain in the frame legend (small, still a
natural slice); a measured route kept as a path; heights in the Universal
VTT export (the format has nothing whose blocking depends on the viewer's
height).

- `sightBetween(doc, from, to, { eye, walls })` in doc.js: an eye `eye` map
  units (default one cell's worth) above each end's own square, a straight
  line between, stopped by any square between whose ground stands above the
  line anywhere in it -- open ground included, so a deep pit is hidden from
  far off -- and by `walls` at any height. Ground level with the line grazes
  it; a line through a corner passes between the squares that meet there
  (exact intervals, `squareSpans`, not the eighth-of-a-square sampling of
  `squaresAlong`, which would clip the corner). Returns `clear`, `t`, `at`,
  `by`, `square`, `height`, `squares`, the eye heights and `text`.
- The Measure tool: *Measure* -- *Distance along a route* (as before) or
  *Line of sight* -- and, for the second, *Eyes this high above the ground
  (unit)*. A drag or two clicks; a third starts again; Backspace and Esc
  clear. Snaps to square middles in this mode. Drawn green to where it is
  stopped, an X there, red and dashed beyond, the squares in the way shaded
  red, the answer and the distance above it. Uses `R.wallSegments`, so doors,
  secret doors and blocking paths stop it and windows do not. Not in the map,
  not an undo step.
- Extension API (additive; `API_VERSION` stays 1): `api.map.sightBetween`.

**Art version 28 (the galley and the hold).** Textures, all floors:
**stone ballast** (`_ballast`), **dunnage boards** (`_dunnage`, label "Dunnage
Boards"), **cable tier** (`_cabletier`). Stamps, a new `hold` group (in
`VARIED`), three variants each: galley stove, ship's coppers, cask tier,
water butts, bread room bins, hen coops, hold stanchion, pig iron ballast
(`ballast-pigs`). New constants `BISCUIT`, `BISCUIT_DARK`, `PIG_IRON`,
`RUST`; helper `_cask_lying`, which draws nothing from the random stream.
All 780 assets of version 27 bake byte-identical at seed `v1`; 807 at
version 28. ASSETS.md: 98 textures, 245 symbols. After the first contact
sheet the ballast had a seam (`int()` folding two columns into one at
negative coordinates; now `math.floor`), the dunnage frames did not show
between the boards, the cable coils were too small, and the stove's top
looked like the coppers; all redrawn before the final bake.

**Verification.** New suite `sight` (55): `node test/sight.mjs
http://127.0.0.1:7871` (`npm run sight`). It makes "Sight Check" (battle).
Its first run failed three of its own expectations, not the feature (a
scene where the floor really did block, a pixel probe under the reading's
tag, and a map measuring the straight line rather than squares). Then every
suite twice, back to back, on the work server: 2,082 of 2,082 across
fifty-one suites both times, plus `battle` and `demo` with no errors. No
perf flake. Screenshot looked at: a 10 ft pillar between two squares on the
floor, the line green to its face, red beyond, the square shaded, *Out of
sight: ground at 10 ft in the way - 50 ft*; contact sheets of the three
textures tiled two by two and the twenty-four new symbols.

**Limits, left honestly.** Squares only, like the heights. One eye height
for both ends -- a rider and a halfling are the same height to it. Walls stop
it at every height, as they stop the light, so a low stone wall drawn as a
path hides a giant. Not a token's vision and no fog; it answers a question,
it does not hide anything from the players. Art ideas left: shop signs; a
plunge pool; a field kitchen; curved mine rails, points and a turntable; a
wizard's bedchamber or library.

---

## 2026-12-25 -- heights that stop the light, and the ship's-cabin art

Anthony's working copy matched `origin/main` across all 125 tracked source
files (every one staged and compared byte for byte; the committed
`__pycache__` files left out, as `.gitignore` covers them). The 2026-12-24
run had skipped because the 12/23 work was still uncommitted; it has been
committed since, so this was a feature day. The 12/24 run wrote no log
entry, which is why there is none above this one.

**Baseline: green.** 1,982 of 1,982 across the forty-nine suites, plus
`battle` and `demo` with no errors, run from a pristine clone on 7871 with
the day's work in a separate copy on 7872, as the last two entries say to.
One harness note for the next run: the suites import Playwright as an ES
module, and ESM does not find a globally installed package, so in a
container where Playwright is global every suite dies at the import.
`node_modules/playwright` (and `playwright-core`) symlinked to the global
ones fixes it; `node_modules/` is ignored, so nothing is committed.

**Review.** `node --check` on every module, extension and test,
`py_compile` on the server and generators, the non-ASCII scan (comments and
strings only, no change against `origin/main`), and an AST check that no
module-level name is defined twice in either generator. The reading went
to the lighting: `wallSegments`, `renderLights`, `playersLights`, `relight`,
`relightAll`, `castsShadow` and every caller of it, and `invalidate`'s grid
hook, since today's feature is built into them. No pre-existing defect
found. The new code was then given to a separate reviewer that had not seen
it written, which found four things, all fixed before the final run:

- *A GM-only heights layer leaked into the players' copy.* The first draft
  only gave the players' copy its own lighting when a GM-only layer itself
  stopped the light, but any heights layer sets the height of a lamp
  standing on it: a lamp down a secret pit was walled in on screen, and the
  players' copy reused that picture, outlining the pit. Now any visible
  GM-only heights layer with squares sends the players' copy down its own
  path once some layer stops the light.
- *One layer's setting shut in lights standing in another's pits.* The
  open ground took its height from the uppermost stopping layer, so turning
  the setting on for a dais layer walled in every lamp down a pit on an
  unrelated layer that had it off. A pit is now walled in by the ground only
  when the pit's own layer stops the light, at that layer's height. This
  also took away a value the players' cache key had been missing.
- *The grid as a shadow input.* Heights are squares of the grid, so with no
  grid there are no height shadows; `castsShadow` now answers yes for the
  grid while some heights layer stops the light, so a layer delete relights,
  and `insertLayer` invalidates a grid it adds rather than only rebuilding
  it. The editor has no Delete button for the grid, so only an extension can
  reach this today.
- *The height box was whole numbers from 1.* A metric map could not ask for
  a metre and a half; it now takes hundredths, as the heights do.

**The feature: heights that stop the light.** Research: Foundry's
*Elevated Vision* ("lights can create shadows based on wall height and
terrain elevation") and *Terrain Height Tools* (line of sight "with respect
to these heights") both let raised ground hide what is behind it; Cartograph
had heights since 12/23 and lights since September, and the two knew
nothing of each other -- a torch at the foot of a 10 ft dais lit its top and
the floor behind it, which tells a table something false. It was the first
item in 12/23's "limits, left honestly". Passed over: a line-of-sight ruler
(Terrain Height Tools' other half -- the Measure tool would need a second
mode, a separate day); heights in the Universal VTT export (the format has
walls but nothing whose blocking depends on where the light stands); heights
and difficult terrain in the frame legend (small, and still a natural
slice); keeping a measured route as a path.

- Layer fields `blocks` (off unless set, so every existing map lights as it
  did) and `blockAt` (map units, default `HEIGHT_SHADOW_DEFAULT`, 10). A
  square stops a light when it stands at least `blockAt` above the square
  the light is in; a light down a pit on such a layer is walled in by the
  open ground round it. A light on a ledge shines down off it.
- `heightField(doc, { players })` reads the squares once a render, the way
  `elevationSquares` does (upper layer wins, hidden layers count for
  nothing) and without GM-only layers in the players' copy;
  `heightSegments(field, light)` gives the edges that stop one light,
  joined along each grid line. When the ground stops the light the set of
  stopping squares is endless, so the outline is drawn round the finite set
  that does not; checked by the reviewer against a brute-force unit-edge
  outline over 3,000 random fields.
- `renderLights` adds them per light (the walls stop every light alike, the
  heights do not) and caches them across its two passes. `castsShadow` is
  true for every heights layer, so the Height tool and its undo, the eye,
  a deleted group, restacking (`restacked` now relights for heights too) and
  paste all relight; `invalidate` on the grid relights when heights stop the
  light. `playersLights` keys its cache on the squares the players see.
- Layers panel: *Raised squares stop the light*, and while it is on, *Stops
  a light from this high above it (ft)*. Not undo steps, like the rest of
  that panel.
- Extension API (additive; `API_VERSION` stays 1): `api.render.heightField`,
  `api.render.heightSegments`, `api.render.HEIGHT_SHADOW_DEFAULT`.

**Art version 27 (below decks).** Textures: **bilge water** (water,
`_bilge`: dark still water, an oil skin banding the light from the levels of
one wrapped field, drifts of scum, chips of wood), **copper roof** (roof,
`_copperroof`: sheets between standing seams half a bay in from the edge,
staggered cross-joints, verdigris in streaks of a whole-period sine and
along the seams), **painted floorcloth** (floor, `_floorcloth`: a lattice of
dark and light lozenges along the diagonals, a whole number to the tile,
lined out in red with a dot in each light one, crazed and worn to the
canvas). The first draft of the bilge read as camouflage and the floorcloth's
crazing as cracks; both were toned down after looking at a contact sheet.
Stamps, a new `cabin` group (added to `VARIED`), top-down, three variants
each: hammock, chart table (its rhumb lines clipped to the chart after the
contact sheet showed them running over the wood), sea chest, box bunk, stern
windows and locker, binnacle, mess table, chain pump. New constants
`CANVAS_SLUNG`, `SEA_PAINT`, `CHART`, `CHART_SEA`; helper `_becket`. All
753 assets of version 26 bake byte-identical at seed `v1`; 780 at version
27. ASSETS.md: 95 textures, 237 symbols.

**Verification.** New suite `heightlight` (45): `node test/heightlight.mjs
http://127.0.0.1:7871` (`npm run heightlight`). It makes "Height Light
Check" (battle, 30x20, saved and reloaded). Its first run failed two checks:
one was the pit fault, a real defect (ground has no op, so it was never in
the set of squares that could stop a light, and a lamp down a pit lit the
room), the other the suite reading a sunken square's own darker wash as
lack of light. Then every suite twice, back to back, on a freshly started
server: 2,027 of 2,027 across fifty suites both times, results identical
suite by suite, plus `battle` and `demo` with no errors. No perf flake. Screenshots looked at: a battle map with a 10 ft dais and a
lamp on it, a -10 pit with a lamp in it, a 15 ft pillar and two torches on
the floor -- the pillar throwing a hard wedge, the dais lamp lighting the
floor below its edge, the pit lamp's glow staying inside the rim; and
contact sheets of the three textures tiled two by two and the twenty-four
new symbols.

**Limits, left honestly.** Squares only, like the heights themselves.
Light only: a token's sight is not modelled anywhere in Cartograph, and
there is no line-of-sight ruler. A light is taken to stand on its square,
with no height of its own above it -- a lantern hung high does not see over
a low wall. A square that stops a light has its top in shadow too, which is
right for a light below it and is the whole effect. Not in the Universal
VTT export. Not in the frame legend. Art ideas left: shop signs; a plunge
pool; a field kitchen; curved mine rails, points and a turntable; a
wizard's bedchamber or library; a ship's galley and hold to go with today's
cabin.

---

## 2026-12-23 -- heights on a square grid, and the wizard's-study art

Anthony's working copy matched `origin/main` across all 123 tracked source
files (every one staged and compared byte for byte; the committed
`__pycache__` files were left out, as `.gitignore` covers them). A feature
day.

**Baseline: green.** 1,931 of 1,931 across the forty-eight suites, plus
`battle` and `demo` with no errors. One false start worth recording: the
first baseline ran against the same folder the day's edits were going into,
and the server serves `web/` live, so the later suites were testing
half-written code. It was stopped and run again from a pristine copy of
`origin/main` on 7871, with the work on 7872 -- as yesterday's entry says to
do, and as the next run should do from the start.

**Review.** `node --check` on every module, extension and test,
`py_compile` on the generators, the non-ASCII scan (comments and UI strings
only, before and after), and an AST check that no module-level name is
defined twice in either generator. The reading was aimed at yesterday's
difficult terrain, which today's feature is built beside: `measureRoute`'s
pricing loop and the legs' `steps`, `difficultSquares`, `renderDifficult`,
the Difficult tool's stroke and `commitHexes`, `invalidate`'s grid hook and
`addUnderStamps`. No defect found. One inconsistency noted and left: the
renderer and the Difficult tool take a hand-edited cost above 4 as it is,
while `difficultSquares` caps it at `DIFFICULT_COST_MAX`, so such a file
draws as triple and measures as four. The tool cannot write one, and the
measurement is the one that matters, so nothing was changed.

**The feature: heights on a square grid.** Research: Foundry's *Terrain
Height Tools* ("painting grid cells with terrain heights") and *Elevated
Vision* ("fill by grid... set the elevation for that grid space") both set
heights a grid square at a time, and printed battle maps (and
Dungeonographer) mark a change of level with a ledge line and hachures down
the side that falls away. Cartograph had nothing for it: a dais or a pit was
a picture, and the Measure tool could not say a route went up ten feet.
Elevation has been in the hand-off's "passed over" list every day for a
week. Passed over again: keeping a measured route as a path (a convenience);
difficult terrain in the frame legend (small, and a natural next slice);
line of sight over heights, Terrain Height Tools' other half (a real
feature, but Cartograph's sight is walls in `light.js`, and heights casting
shadow is a second day's work); multi-level maps (DungeonFog's levels --
large, and an architectural change to what a map is).

- An `elevation` layer kind, labelled *Heights* (`LAYER_KINDS`, a recipe, an
  icon). One op a square, `{ col, row, height }`, in the grid's columns and
  rows and the map's own units, negative below ground; ground level is no op
  at all. Layer fields `color` (the ledges), `shade`, `numbers`.
- `elevationSquares(doc)` (`doc.js`) is the one reader: visible layers only,
  the upper layer's height where two set a square, each kept within
  `HEIGHT_LIMIT` (1000) either side of the ground, empty off a square grid.
- `measureRoute` returns `climb`, `drop` and `climbText` (*climbs 10 ft,
  drops 5 ft*): the square path when the map counts squares, and when it
  measures the straight line, the squares under each leg's line, sampled
  at an eighth of a square (`squaresAlong`). The Measure tool's tag shows it.
- The Measure tool's stops go in the middle of a square on a map with
  heights, even under the straight-line rule (`snapTo`). Found by the new
  suite: corner snapping ran the line along a grid line, which is in the
  squares either side of it, and `squareAt` put it in the row below the
  dais. Corner to corner and middle to middle are the same distance, so no
  reading changes.
- `web/js/elevation.js` (new): `readHeights`, `planHeights` and
  `cleanHeight`; the squares, the brush and the line along a drag are
  yesterday's, from `difficult.js`.
- The **Height** tool: *Set the height* or *Back to ground level*, a height
  in the map's units stepping a square's worth (5 ft; 10 to start),
  *Squares round it* 0-3. Nothing touches the layer until the release,
  which is one undo step (*Set height*, *Clear heights*), and none for a
  stroke that changes nothing. The "add a layer" link and the New layer menu
  both put the layer under the stamps (`addElevationLayer`).
- Rendering (`renderElevation`): a raised square washed lighter and a
  sunken one darker, more the further from the ground relative to the
  layer's own highest; a ledge wherever two squares differ, drawn once from
  the square above or to the left, with four hachures into the lower square,
  longer for a deeper drop; one number to each patch of level ground,
  flooded from its first square in reading order and written in the middle
  of it (the first draft put it in the corner, and a pit's hachures ran
  through it -- seen in the screenshot, not the source). Drawn from the ops
  and the grid alone, not the scale, which can change without the layer
  being redrawn; `invalidate()` on the grid rebuilds heights layers with the
  difficult ones. Layers panel: *Shade raised and sunken squares*, *Write the
  heights*, *Ledges* colour.
- Extension API: `api.map.elevationSquares`, `api.map.HEIGHT_LIMIT`;
  `measureRoute` gives `climb`, `drop`, `climbText`. `API_VERSION` stays 1.

**Art version 26 (the wizard's study).** Textures: **lapis tiles** (floor,
`_lapis`: four slabs to the tile of mottled blue, calcite streaks from one
ridged field across all of them, pyrite pricks, a gilt fillet in every
joint), **rune-cut flagstones** (floor, `_runeflags`: a running bond of grey
slabs, each course scaled to fill the tile, a third of the big slabs cut
with a made-up rune whose groove holds a faint glow; `_rune_glyph`),
**blighted ground** (land, `_blight`: ash-mauve earth cracked along the
creases of a ridged field, sickly green welling up in the wider cracks, dead
stalks). Stamps, a new `arcane` group (added to `VARIED`), top-down, three
variants each: alchemist's bench, athanor, summoning circle (a five-, six- or
seven-pointed star; chalk, or red one time in three), orrery, scroll rack,
scrying pool, telescope, specimen jars. New constants `CHALK`, `WARD_GLOW`,
`POTION`, `PICKLE`; helpers `_flask`, `_candle`, `_glyph`. All 726 assets of
version 25 bake byte-identical at seed `v1`; 753 at version 26. ASSETS.md: 92
textures, 229 symbols. The README had not been told about art versions 24
and 25; it has a paragraph for each now, and one for 26.

**Verification.** New suite `heights` (51): `node test/heights.mjs
http://127.0.0.1:7871` (`npm run heights`). It makes "Heights Check" (battle,
saved and reloaded) and "Heights Hex" (hex, unsaved, last open). Its first
run failed five checks: four were the corner-snapping fault above, and one
was the suite's own stray undo. Then every suite twice, back to back, on a freshly started server: 1,982 of
1,982 across forty-nine suites both times, results identical suite by suite,
plus `battle` and `demo` with no errors. Screenshots looked at: a
battle map with a +10 dais, a -5 pit and a +15/+5 stepped platform, a route
over it reading *40.3 ft · climbs 15 ft, drops 15 ft*, and a close view
showing the hachures outside the dais and inside the pit; and contact sheets
of the three textures tiled two by two and the twenty-four new symbols.

**Limits, left honestly.** Squares only: a gridless or hex map has no
heights. Heights do not block sight or cast shadow, and the walls know
nothing of them. Climbing is reported, not priced: what a climb costs is a
rule (5e's climbing speed, Pathfinder's Climb checks) the Measure tool does
not guess at, and a ledge is not a wall a route goes round. The numbers are
the height only, without the unit. Heights are not in the frame's legend or
the Universal VTT export (the picture carries them). Art ideas left: shop
signs; a plunge pool; a field kitchen; a ship's cabin set; curved mine
rails, points and a turntable; a wizard's bedchamber or library to go with
today's study.

## 2026-12-22 -- difficult terrain on a square grid, and the menagerie art

Anthony's working copy matched `origin/main` across all 121 tracked source
files (every one staged and compared with line endings normalised; the
committed `__pycache__` files were left out, as `.gitignore` covers them). A
feature day.

**Baseline: green.** 1,886 of 1,886 across the forty-seven suites, plus
`battle` and `demo` with no errors, against a pristine clone on port 7871
while today's work went into a second copy on 7872.

**Review.** `node --check` on every module, extension and test, `py_compile`
on every Python file, the non-ASCII scan (comments and UI strings only, before
and after), and the Origin check in `server/http.py`. The reading was aimed at
what today's feature leans on: `measureRoute`'s pricing loop (the hex going
and the road shares) and yesterday's `squareSteps`, the Hex paint tool's
stroke and `commitHexes`, `invalidate`'s grid hook that drags the frames
along, `insertLayer` and `addPathsLayer`, and the tool panel's "add a layer"
link. No defect found. One thing worth knowing: `commitHexes` has nothing to
do with hexes -- it puts an op list on a layer as one undo step, or none for
no change -- so today's tool uses it rather than a copy of it.

**The feature: difficult terrain on a square grid.** Research: on Foundry,
difficult terrain long came from community modules -- a terrain layer
(*Enhanced Terrain Layer*, and the older *TerrainLayer*, which painted
difficult squares and used 5e's triangle as the mark) and a ruler that reads
it (*Terrain Ruler*, *Drag Ruler*). Cartograph's Measure tool counted
squares by the map's diagonal rule since yesterday, but every square cost the
same, so a route through rubble read like one across a ballroom. Yesterday's
hand-off named it as the next slice. Passed over: keeping a measured route as
a path (a convenience, not a gap); drawn regions with a cost, Foundry-style
(Cartograph's regions are smoothed splines, which on a battle grid turn a
rectangle of rubble into a blob, so squares are the honest unit here);
elevation, as before.

- A `difficult` layer kind (`LAYER_KINDS`, a recipe, an icon). One op a
  square, `{ col, row, cost }`, in the grid's own columns and rows, kept in
  reading order so the same marking always writes the same file. The marks
  belong to the grid: `invalidate()` on the grid rebuilds every difficult
  layer, as it already did frames.
- `difficultSquares(doc)` (`doc.js`) is the one reader: visible layers only,
  the dearer where two mark one square, empty off a square grid.
  `DIFFICULT_COSTS` is 2 (*Difficult*) and 3 (*Very difficult*).
- `measureRoute`, when the map counts squares and something is marked,
  prices each step at the rule's cost times the square it enters. Under
  one-then-two, a diagonal into marked ground is a flat 1.5 times its cost and
  stays out of the one-two count -- Pathfinder's core rule ("each diagonal
  move into a difficult terrain square counts as 3 squares"). The first draft
  multiplied the alternating 1-or-2 instead, which averages three but gives
  two or four; the rule text was checked and the code changed to match it.
  `goingText` reads *moving costs 50 ft* (not rounded to whole squares,
  since triple ground diagonally is four and a half); `roughSteps` and
  `onDifficult` say which squares were dear, and the overlay shades those
  darker.
- `web/js/difficult.js` (new): the squares on the map, a square brush, the
  plan of a stroke, and the squares along a drag.
- The **Difficult** tool: click or drag, *Mark as* double, triple or *Clear
  squares*, *Squares round it* 0-3. Nothing touches the layer until the
  release, which is one undo step. On a map still measuring the straight
  line, the first marks bring a toast pointing at *Diagonals*; on a hex map it
  says the going does this job there. The tool panel's "add a layer" link and
  the New layer menu both add the layer under the stamps (`addDifficultLayer`,
  sharing `addUnderStamps` with `addPathsLayer`), as one undo step.
- Rendering (`renderDifficult`): a light wash, then hatching laid along lines
  of the whole map so neighbouring squares read as one patch (crossed for the
  worst ground), or a triangle to a square (filled for the worst), or the
  tint alone; the rim drawn only where marked meets unmarked. Layers panel:
  *Marked with* and *Colour*.
- Extension API: `api.map.difficultSquares`, `api.map.DIFFICULT_COSTS`;
  `measureRoute` gives `roughSteps`, `onDifficult`, and each leg's `steps`.
  `API_VERSION` stays 1.

**Art version 25 (the menagerie).** Textures: **wooden shingles** (roof,
`_shakes`: split shakes of uneven widths in staggered courses, each course
scaled to fill the tile exactly, grain along the shake, moss in the damp
joints), **glasshouse roof** (roof, `_glasshouse`: whole columns and rows of
panes in white glazing bars, the sky lying across in two whole periods of
diagonal sheen, growth up from the laps, a cracked pane or two), **tanbark**
(floor, `_tanbark`: shredded bark chips lit on one edge, pale fibres). Stamps,
a new `menagerie` group (added to `VARIED`), top-down, three variants each:
cage wagon, bear pit, aviary, hurdle pen (`animal-pen`), tethering post, snake
charmer's basket, bow perch (`falconry-perch`), beast crate. New constants
`PELT` and `BARS` and helper `_beast`; an AST check found no module-level name
defined twice in either generator. All 699 assets of version 24 bake
byte-identical at seed `v1`; 726 at version 25. ASSETS.md: 89 textures, 221
symbols.

**Verification.** New suite `difficult` (45): `node test/difficult.mjs
http://127.0.0.1:7871` (`npm run difficult`). It makes "Difficult Check"
(battle, saved and reloaded) and "Difficult Hex" (hex, unsaved, last open).
Its first run failed one check, and the fault was the check (it expected the
wrong square on the path to be marked), not the code. Then every suite twice, back to back: 1,931 of 1,931 across forty-eight
suites both times, results identical suite by suite, plus `battle` and `demo`
with no errors. Screenshots looked at: a battle map with a row of hatched
double-cost squares, a cross-hatched triple square and a cleared brush patch,
a route over them reading *35 ft · 7 squares · moving costs 55 ft* with the
dear squares shaded darker, on a reopened map; and contact sheets of the
three textures tiled two by two and the twenty-four new symbols.

**Limits, left honestly.** Squares only: a gridless or hex map has no marks
(a hex map has the going). Marks are per square, not drawn shapes, so a
diagonal river bank is a staircase. Flying, or a creature that ignores some
kinds of ground, is not modelled -- the Measure tool prices the ground, not
the mover. 5e's "difficult terrain costs one extra foot" and Pathfinder's
double are the same number; Pathfinder 2e's "greater difficult terrain" is
triple, which *Very difficult* covers. The frame's legend does not list
difficult terrain yet, and the Universal VTT export has no field for it (the
marks go across in the picture). The *Selected* panel's path length is still
the line. Art ideas left: covered bridge (now has its roof), shop signs;
library scroll shelves, plunge pool; a field kitchen; a ship's cabin set;
curved mine rails, points and a turntable.

## 2026-12-21 -- diagonals on a square grid, and the fair-day art

Anthony's working copy matched `origin/main` across all 120 tracked source
files (every one staged and compared with line endings normalised; the
committed `__pycache__` files were left out, as `.gitignore` covers them). A
feature day.

**Baseline: green.** 1,844 of 1,844 across the forty-six suites, plus `battle`
and `demo` with no errors, against a pristine clone on port 7871 while
today's work went into a second copy on 7872.

**Review.** `node --check` on every module, extension and test, `py_compile`
on every Python file, the non-ASCII scan (comments and docstrings only, before
and after), and the Origin check in `server/http.py`. The reading was aimed at
what today's feature leans on: `measureBetween` and `measureRoute`, the
Measure tool's snapping and overlay, how `define()` keeps a tool (by
reference, so a getter on a tool stays live -- the Room tool already relies
on that for `snaps`), and the Map panel's scale section. Yesterday's
`roadHexes` and the road branch of `measureRoute` were read again with an
empty price list on either side; both fall back to 1 as they should. No
defect found, and nothing changed outside the feature.

**The feature: diagonals on a square grid.** Research: Foundry VTT (v12 on)
has a *Square Grid Diagonals* setting -- equidistant, exact, approximate,
rectilinear, alternating 1/2 and 2/1 -- and the module that used to add
alternating diagonals was retired for it; Owlbear Rodeo's grid has
Chebyshev, alternating, Euclidean and Manhattan measurement. Cartograph's
Measure tool on a square grid read only the straight line, so a 5e table
read 21 ft where its rules say 15, and a Pathfinder one could not have its
1-2-1 at all. The gap is real, small enough to do whole, and needs nothing
outside the constraints. Passed over: difficult terrain on square maps (the
natural next slice, now that squares are counted one by one -- see below);
keeping a measured route as a path; elevation, as before.

- `DIAGONAL_RULES` (`doc.js`): `exact` (the straight line, the default, so
  older maps read the same), `equal` (every square one), `alternate` (one,
  then two, in turn) and `manhattan` (along the sides only). Kept as
  `scale.diagonals`, written only when not `exact`; `diagonalRule(doc)` is
  the one reader, and gives `exact` off a square grid or for nonsense.
- `squareAt(grid, pt)` and `squareSteps(grid, from, to, rule, before)`: the
  squares between two points, one step at a time (a dog-leg at each diagonal
  under `manhattan`), with the cost. `before` is the diagonals already made,
  so the one-two count runs on across a stop of a route, as Foundry's does
  across waypoints.
- `measureBetween` takes an optional `{ diagonals }`, and under any rule but
  the straight line returns `square: true`, whole `cells`, `diagonals` and
  `path` as `{ col, row }` squares. `measureRoute` carries the diagonal count
  through the legs and returns `square` and `diagonals`. Readings say both:
  *20 ft · 4 squares*.
- Measure tool: `snapTo` is now a getter -- the middle of a square when the
  map counts squares, the corner as before when it does not. The overlay
  shades the squares counted, as it shades hexes.
- Map panel, *Scale*: a *Diagonals* select on square grids only. Not an undo
  step, like the rest of the scale.
- Extension API: `api.map.diagonalRule`, `api.map.squareSteps`,
  `api.map.DIAGONAL_RULES`. `API_VERSION` stays 1.

**Art version 24 (fair day).** Textures: **trodden grass** (land, `_trodden`:
the green worn to earth along a crowd's ways, a crease in one wrapping ridged
field, mud in the low places, a fair's litter in the grass), **sawdust**
(floor, `_sawdust`: fine grain in raked drifts, rake marks and boot prints),
**lavender field** (land, `_lavender`: rows of domed bushes, a whole number of
rows and of bushes to a row, so the planting crosses the seam). Stamps, a new
`fair` group (added to `VARIED`), top-down, three variants each: carousel,
puppet booth (`puppet-stage`), ring-toss stall, high striker, fortune
teller's tent (`fortune-tent`), archery butts, tilt barrier, skittle alley.
New constants `STRIPE` and `STAR` and helpers `_wedges` and `_target`; every
module-level name was checked for a clash (none). All 672 assets of version 23
bake byte-identical at seed `v1`; 699 at version 24. ASSETS.md: 86 textures,
213 symbols.

**Verification.** New suite `diagonals` (42): `node test/diagonals.mjs
http://127.0.0.1:7871` (`npm run diagonals`). It makes "Diagonal Check"
(battle, saved and reloaded) and "Diagonal Hex" (hex, unsaved, last open).
Then every suite twice, back to back: 1,886 of 1,886 across forty-seven suites both
times, results identical suite by suite, plus `battle` and `demo` with no errors. Screenshots looked at: a
4-by-3 drag under one-then-two with the squares shaded (*25 ft · 5
squares*) on a reopened map, a two-leg route along the sides only turning its
corners (*70 ft · 14 squares · 2 legs*) with the Map panel's *Diagonals*
beside it, and contact sheets of the three textures tiled two by two and the
twenty-four new symbols.

**Limits, left honestly.** The rule counts squares; it does not yet price
them -- difficult terrain on a square map (drawn regions or painted squares
at a cost, as Foundry's Enhanced Terrain Layer does) is the obvious next
slice and would reuse `squareSteps`' path. The *exact* and *approximate*
Foundry rules beyond these four are not offered (the straight line covers
exact). A held path's length in the Selected panel is still the line along
it, not squares. The Universal VTT export has no field for the rule, so it is
chosen again on the tabletop side. Art ideas left: covered bridge, shop
signs, greenhouse; library scroll shelves, plunge pool; siege camp tents and a
field kitchen; a ship's cabin set; curved mine rails, points and a turntable;
a menagerie (cages, a bear pit) to go with the fair.

## 2026-12-20 -- roads in the going, and the market-day art

Anthony's working copy matched `origin/main` across all 131 tracked files
(every one staged and compared with line endings normalised). A feature day.

**Baseline: green.** 1,800 of 1,800 across the forty-five suites, plus
`battle` and `demo` with no errors, against a pristine clone on port 7871
while today's work went into a second copy on 7872.

**Review.** `node --check` on every module, extension and test, `py_compile`
on every Python file, and the non-ASCII scan (UI strings, docstrings and
comments only, before and after). The reading was aimed at what today's
feature leans on: `measureRoute` and `terrainCosts`, the hex paint readers,
`pathCourse` and the spline walkers, the Path tool's commit and undo, the
Selected panel's `editObject`, and the Measure overlay. No defect in the
existing tree that a person would have met, but three soft spots, all fixed
because the feature made them matter:

- The Path tool's undo and redo did not emit `layers`, so anything listening
  for paths coming and going (now the Map panel's road boxes) went stale on
  undo. They emit it both ways now, as Hex paint's do.
- `editObject` refreshed the Layers panel but not the Map panel, so turning a
  held trail into a hedge left a box for trails. It refreshes both; the Map
  panel is not the one holding the focus, so nothing is lost by it. The new
  suite proves the check fails without the change.
- The Measure tool centred its reading over the line with no regard for the
  canvas, so a route near the left edge put half its tag off it -- and
  today's tag is longer. Tags are held on the canvas now.

**The feature: roads in the going.** Research: the hexcrawl write-ups agree
that a road helps only while you follow it -- "roads reduce the travel time
for the terrain they pass through by half, but only if following the road"
(World Anvil), "traveling a road or trail cuts the cost of the terrain in
half" (zarban.com), and the Pathfinder GM guide's hexes with a road through
them; Worldographer's travel tables do the same. Yesterday's hand-off named it
as the next slice. Passed over: keeping a measured route as a path (useful,
smaller, but a convenience rather than a gap); difficult terrain on square
battle maps (Foundry's Enhanced Terrain Layer does it with drawn regions,
which Cartograph has no reader for yet); elevation, as before.

- `web/js/course.js` (new): `sharpen` and `flattenSpline` moved out of
  `render.js` unchanged, plus `splineCourse(item)`. `doc.js` needs a road's
  drawn line and cannot import the renderer; `render.js` imports them back,
  and `pathCourse` reads the spline branch through `splineCourse`, so the
  going and the drawing walk one line.
- `roadCosts(doc)` (`doc.js`) is the one reader of `scale.roadCost`: path kind
  to the share of a hex's going it costs when followed. Only `road` and
  `trail` (`ROAD_KINDS`), only shares under 1, held at `ROAD_COST_MIN` (0.1).
- `roadHexes(doc, grid)`: `'q,r'` to a Map of path id to kind, walked along
  the drawn line an eighth of a hex at a time, from visible paths layers only.
- `measureRoute`: a step is along a road when one road is in both the hex it
  leaves and the hex it enters; that hex then costs its terrain price times
  the share. So the hex where a route joins a road is paid in full, and two
  roads that merely end side by side are not joined. New fields `byRoad`,
  `alongRoad` (one boolean per hex of `path`), `roadText`. Where nothing is
  priced every route measures as before.
- Map panel, *Going*: shown on a hex map with painted hexes or a road or
  trail; one box per kind actually drawn (*Along a road*, *Along a trail*),
  `data-road` holding the kind. Not an undo step, like the rest of the scale.
- Measure overlay: hexes entered by road shaded paler; *3 hexes by road* in
  the tag after the going.
- Extension API: `api.map.roadCosts` and `api.map.roadHexes` added.
  `API_VERSION` stays 1.

**Art version 23 (market day).** Textures: **orchard in blossom** (land,
`_orchard`, a whole number of rows each way so the planting runs across the
seam), **rutted track** (land, `_ruts`, two tracks to a tile running across
it, as the vineyard's rows do), **duckweed pond** (water, `_duckweed`). Stamps,
a new `market` group (added to `VARIED`), top-down, three variants each:
baskets of apples, cheese wheels, bolts of cloth, spice sacks, flower buckets,
weighing scales, pots for sale (`pottery-mat`), a pile of rugs. New constants
`APPLE APPLE_GREEN SPICE CLOTH PETAL RUG` and a helper `_mix_hex`; the
existing `CABBAGE` list is reused rather than shadowed (a first draft
redefined it and broke the stocks). All 645 assets of version 22 bake
byte-identical at seed `v1`; 672 at version 23.

**Verification.** New suite `roads` (44): `node test/roads.mjs
http://127.0.0.1:7871` (`npm run roads`). It makes "Road Check" (hex, saved
and reloaded) and "Road Square" (battle, unsaved, last open). Then every
suite twice, back to back: 1,844 of 1,844 across forty-six suites both times,
results identical suite by suite, plus `battle` and `demo` with no errors. Screenshots looked at: a route
along a road through priced forest reading *5 hexes · going as 4.5 hexes · 3
hexes by road · 3 days* with the road hexes shaded; the Map panel's Going
section with the three new textures and the road and trail boxes; the three
textures laid by Hex paint and the eight symbols on a hex map.

**Limits, left honestly.** A route is not steered onto a road; it gets the
road's help only where it follows one. A road that runs along the border
between two rows of hexes counts for both. One share per kind for every
traveller (no mounted or flying rates). A road on a hidden layer is ignored,
but hidden hex paint still prices its hexes, as before. Art ideas left:
covered bridge, shop signs, greenhouse; library scroll shelves, plunge pool;
siege camp tents and a field kitchen; a ship's cabin set; curved mine rails,
points and a turntable; a fairground (booths, a carousel, a puppet stage).

## 2026-12-19 -- the going: routes costed by their country, and the kitchen art

Anthony's working copy matched `origin/main` across all 130 tracked files
(every one staged and compared with line endings normalised). A feature day.

**Baseline: green.** 1,760 of 1,760 across the forty-four suites, plus
`battle` and `demo` with no errors, against a pristine clone on port 7871
while today's work went into a second copy on 7872.

**Review.** `node --check` on every module, extension and test; the non-ASCII
scan (UI strings and comments only); every client-supplied name in
`server/api.py` traced to `slug()`/`under()` (projects, prefabs, backups,
exports, extensions); the Origin check in `server/http.py`. The reading was
aimed at yesterday's Measure tool rewrite, `measureRoute`, `pathCourse` and
the hex paint readers today's feature leans on, and at whether undoing hex
paint refreshes the Map panel (it does: `commitHexes` emits `layers` both
ways). No defect found in the existing tree.

**The feature: the going.** Research: Foundry's Terrain Ruler and Drag Ruler
charge a ruler for the difficult terrain it crosses; Worldographer and the
hexcrawl write-ups (the Alexandrian's "movement points", World Anvil travel
tables) price a hex by its terrain -- plains 1, forest and hills 2, mountains
3. Yesterday's hand-off named it as the next slice: hex paint already knows
each hex's country. Passed over: keeping a route as a path; roads that halve
the price of the hexes they run through (needs a path-to-hex reading of its
own); difficult terrain on square battle maps (no per-cell terrain to read
there yet); elevation, as before.

- The pure readers of hex paint -- `isHexFill`, `gridKey`, `insideRing`,
  `readHexes`, `hexLayer` -- moved from `hexpaint.js` to `hex.js`, because
  `doc.js` needs them and cannot import the module that paints without
  importing the editor. `hexpaint.js` re-exports them, so no caller changed;
  `going.mjs` checks they are the same functions.
- `terrainCosts(doc)` (`doc.js`) is the one reader of `scale.terrainCost`
  (texture id to cost): only entries that are numbers above 0 and not 1,
  clamped to `TERRAIN_COST_MIN`..`MAX` (0.25..10). Nonsense counts as 1.
- `measureRoute` gains `effort` (each hex entered at its price, the first not
  entered, a joint between legs once), `costed`, `goingText` ("going as 9
  hexes"), `plainDays`, and `effortUpTo` on each leg. `days` now counts the
  going: `effort * perCell / perDay`. Where nothing is priced `effort ===
  cells`, so every route that measured before measures the same.
- Map panel: *Going*, under the day's travel, on a hex map with painted
  hexes only -- one number box per texture the brush has laid, labelled from
  the library, sorted by name, `data-going` holding the id. Not an undo step,
  like the rest of the scale. 1 deletes the entry; the last one gone deletes
  the table.
- Measure overlay: the going goes in the tag between the distance and the
  days.
- Extension API: `api.map.terrainCosts` added, and `api.map.hex` now carries
  `readHexes` and `hexLayer`. `API_VERSION` stays 1.

**Art version 22 (the kitchen).** Textures: **cloud forest** (land, `_cloudforest`),
**terrazzo** (floor, `_terrazzo`, two bays of brass strip to a tile so the
strips line up), **rock pools** (land, `_rockpools`). Stamps, a new
`kitchen` group, top-down at battle scale, three variants each: kitchen
range, butcher's block, bread oven, spit roast, rack of pans, butter churn,
stone sink, larder shelf. All 618 assets of version 21 bake byte-identical at
seed `v1`; 645 at version 22. Two stamps decide their main variation on the
first draw (`joint`, `beast`), so what is on them does not hang on how many
draws the detail took -- with the default seed the first draft gave all three
blocks no joint and all three spits a whole beast.

**Verification.** New suite `going` (40): `node test/going.mjs
http://127.0.0.1:7871` (`npm run going`). It makes "Going Check" (hex, saved
and reloaded) and "Going Square" (battle, unsaved, last open). Then every
suite twice, back to back: 1,800 of 1,800 across forty-five suites both times,
results identical suite by suite, plus `battle` and `demo`. Screenshots looked at: the route tag on a painted
row; the Map panel's Going boxes beside a two-leg route reading *12 hexes · 2
legs · going as 28 hexes · 7 days*; and the three new textures laid by Hex
paint on a hex map.

**Limits, left honestly.** The going is read from the fills Hex paint laid on
the grid as it is now (a fill from before a grid change, or paint from
another brush over a hex, does not change its price); a hidden paint layer
still prices its hexes; one price per texture for every traveller. Art ideas
left: covered bridge, shop signs, orchard in blossom, greenhouse; library
scroll shelves, plunge pool; siege camp tents and a field kitchen; a
market-day set; a ship's cabin set; curved mine rails, points and a turntable.

## 2026-12-18 -- routes in legs and days, and the art for the long road

Anthony's working copy matched `origin/main` across all 116 tracked source
files (every one staged and compared with line endings normalised, the
committed `.pyc` files aside). A feature day.

**Baseline: green.** 1,717 of 1,717 across the forty-three suites, plus
`battle` and `demo` with no errors, against a pristine clone on port 7871
while today's work went into a second clone on 7872.

**Review.** `node --check` on every module, extension and test, `py_compile`
on every Python file, the non-ASCII scan of the diff and the new suite
(nothing), the `layer.visible`/`layer.opacity` grep in `render.js` (only the
comment that says not to), the Origin and Host checks in `server/http.py`.
The reading was aimed at what today's feature touches: the Measure tool,
`measureBetween`, `distanceLabel` and `gridStepPx`, the frame's `dayTravel`,
the Map and Selected panels, the path kinds' drawn course (`flattenSpline`,
`sharpen`, `pathNameLayout`) and the `on('document')` hook that empties tool
state when a map changes. No defect found in the existing tree. Two found in
today's own first draft and fixed before the rounds: the press before a drag
drew a "0 mi, 0 legs" label for a frame, and changing the scale bar's day left
the Map panel's note about it stale.

**The feature: routes in legs and days, and the length of a held path.**
Research: Campaign Cartographer users measure "Length Along" a drawn road and
then split it by terrain by hand; Azgaar's generator has a route opisometer and
a ruler that extends from its end; Inkarnate's feedback board has "Distance
Ruler" merged with "the distance of a line drawn with the path tool"; World
Anvil and D&D Beyond users ask for waypoint routes with travel time; Redcap
Press built a web tool for exactly that. Cartograph's Measure tool measured one
straight line, and the 12-15 scale bar already knew what a day's travel was
but only drew it on the frame. Passed over: terrain costs per hex (the natural
next slice, now that hex paint knows each hex's country, but a day of its own);
repeating or de-colliding path names; a drawbridge; elevation (as before).

- `measureRoute(doc, points)` in `doc.js`: `measureBetween` leg by leg, added
  up, zero-length legs dropped. On a hex grid each leg counts its own hexes and
  the shaded path joins the legs end to end without counting the joints twice.
  Returns the legs with running totals, `distance` in map units, and `days`.
- `travelPerDay(doc)`: the map's own `scale.dayTravel`, else the first frame
  with a `dayTravel`, else 0. One authority, read by the tool, the panel and
  the extension API. `daysText` writes "half a day", "1 day", "2.5 days".
- The Measure tool: a drag measures one leg as before (both old suites that
  drag it are unchanged and pass); a click adds a stop from the end of the
  route; Backspace takes the last stop off; Esc clears; a new drag starts
  afresh. The overlay labels each stop with the running total and the end
  with the whole, the leg count and the days. Not an undo step, as nothing on
  the map changes; cleared with the rest of the tools' state when a map is
  opened.
- Map panel: *A day's travel* under *Scale*, stored as `scale.dayTravel` (an
  emptied or negative box takes it off), with a note when routes are using the
  scale bar's day instead. Saved with the map, like the rest of the scale, and
  like the rest of the scale not an undo step.
- Selected panel: a held path's length, *Length about 99 mi, 3.3 days at 30 mi
  a day.*, measured along `R.pathCourse(item)` -- the line as drawn, point to
  point for a river, round the spline for the rest. `pathNameLayout` now takes
  its line from the same function, so the name and the length cannot be read
  off two different lines. `R.pathLength(item)` exported beside it.
- Extension API: `api.map.measureRoute` and `api.map.travelPerDay`, added;
  `API_VERSION` stays 1.

Limits (in the README too): a route is not saved or exported; every leg goes
at one pace, so a day in the mountains is a day on the plain.

**Art version 21.** The long road, with three hex countries from the
hand-off's list. Textures, all `land`: `steppe` (`_steppe`: every blade combed
by one wind, which is what tells it from a meadow), `glacier` (`_glacier`:
flow bands, one ragged moraine to the tile, crevasses bowed down the flow in
fields where the ice is stretched) and `canyon` (*Canyon Country*, `_canyon`:
gorges drawn by depth from warped ridged noise, the wall towards the light in
shadow and the other lit, water at the deepest). Stamps, in the existing
`wilds` group, side-on: `caravan`, `mountain-pass`, `ford`, `cairn` (*Waymark
Cairn*), `rope-bridge`, `caravanserai`, `hill-fort`, `nomad-camp`. New
constants `CAMEL CAMEL_DARK FELT FELT_DARK` and helper `_camel`; the
duplicate-name scan found none. Redrawn after looking: the first glacier's
moraine was three ruled lines and its crevasses dashes, the second's were
little boats, and at map scale the third was too busy and was thinned; the
ford's signpost read as a grave cross until its board got a point; the rope
bridge's gorge was a flat black hole until it had a far wall; the nomad camp
lost a tent off its edge and had a horse nobody could read, now a horse-tail
standard. Old and new bakes at the same seed: all 591 old assets
byte-identical; 618 at v21. The new textures render at 16, 32 and 512 px.
`ASSETS.md` now says seventy-seven textures and a hundred and eighty-nine
symbols.

**Tests.** New suite `routes.mjs`, 43 checks (`npm run routes`). Proved
against broken code two ways: with the scale bar's day not consulted, the two
fallback checks fail; with a path's length taken point to point, the road's
check fails. Screenshots looked at: a hex route of three legs; a hex crawl
painted in the three new countries with the eight symbols and a four-leg
route read in days; the three textures tiled; all 24 stamp variants.
Two full rounds of all forty-four suites after the last change to the code,
back to back: both green and identical, 1,760 of 1,760, plus `battle` and
`demo` with no errors.

---

## 2026-12-17 -- terrain in the legend, and more art for the wilds

Anthony's working copy matched `origin/main` across all 114 tracked source
files (every one staged and compared with line endings normalised, the
committed `.pyc` files aside). A feature day.

**Baseline: green.** 1,666 of 1,666 across the forty-two suites, plus `battle`
and `demo` with no errors, against a pristine clone on port 7871 while today's
work went into a second clone on 7872.

**Review.** `node --check` on every module, extension and test, `py_compile` on
every Python file, the non-ASCII scan of the diff and the new files (nothing),
the `layer.visible`/`layer.opacity` grep (only the toggles and sliders that own
the fields, and the comment that says not to), the Origin and Host checks and
`_refuse` in `server/http.py`. The reading was aimed at what today's feature
touches, not the whole tree: the legend, hex paint and its tool, every kind of
stroke and mask the paint and land layers can hold, the canvas resize. No
defect found in the existing tree.

**The feature: terrain in the legend, for hex paint.** Yesterday's legend left
out painted ground, because paint can be painted over and the map does not know
what still shows; on a hex crawl that is the half of the legend people look for.
Hexographer makes a map key from the symbols a map uses, and Cartograph's own
hexes are countable in a way free paint is not. Passed over: multi-leg measuring
(still good, still at the desk and not on the page), listing free paint by
reading pixels back (a whole map at every composite), elevation (as before).

- New module `web/js/ground.js`. `groundShowing(doc, layers)` answers from the
  ops, not the pixels: for each hex the hex brush filled it tests seven points
  (the middle, brought onto the map when the edge cuts the hex, and six inside
  the corners) against everything laid over them -- later ops on the layer,
  paint and land layers above, a sea or a floor above. A texture is listed while
  one point of one of its hexes shows.
- It leans towards "still there". Only paint at 95% or more, in Normal, hides
  what is under it, and only the solid core of a soft stroke; dabs never do. A
  line too many does less harm than a country left out.
- Asked at every composite, so the last answer is kept with what it was worked
  out from, ops compared by identity; `rebuildLayer` and `setDocument` drop it.
  About 0.2 ms to ask again with 400 strokes on the layer.
- In `legendItems` the sort is `ground`, keys `ground:<texture>`, first in the
  list and in the texture picker's order, through the same names, ticks and
  players' copy as the rest. Frame field `legendGround`, **default on**: a legend
  put on a hex map yesterday gains its terrain lines, which is the one change
  to how a saved map draws.
- The sample is one hex the way up its own grid has it, with the texture
  brought down to no less than half size, or a wood and a marsh are both green.
- The panel's *Terrain, by the hex* toggle is shown only on a map with hexes.
- No extension API change; `API_VERSION` stays 1.

Found while building it: a hex with only a sliver on the map had all seven
points off it and was not counted; that is why the middle is brought to the
edge.

Limits (in the README too): ground painted freehand is still not listed.

**Art version 20.** The hex-crawl ideas from the hand-off's list, to go with the
legend. Textures, all `land`: `savanna` (`_savanna`), `mangrove` (*Mangrove
Swamp*, `_mangrove`: every tree's roots before any tree's leaves) and
`autumn-forest` (`_autumn`: neighbours turn together, in drifts). Stamps, in the
existing `wilds` group, side-on: `ziggurat`, `great-tree`, `sinkhole`,
`battlefield` (*Old Battlefield*), `hamlet`, `geyser`, `giant-bones`,
`wizard-tower`. New constants `STEAM AMBER`. Redrawn after looking: the
battlefield's arrows read as bare twigs and its crows as a tear in the
standard; the mangroves stood in one stripe down the tile; the autumn wood was
half bare ground. Old and new bakes at the same seed: all 564 old assets
byte-identical; 591 at v20. The new textures render at 16, 32 and 512 px.
`ASSETS.md` now says seventy-four textures and a hundred and eighty-one symbols.

**Tests.** New suite `ground.mjs`, 51 checks (`npm run ground`): hexes painted
with the mouse, each way of covering one and of only seeming to, the layers
above, the players' copy, the edge of the map, another grid, the panel, reload,
and the art. Proved against broken code two ways: with nothing ever counted as
covering, eleven checks fail; with the kept answer never dropped, fifteen.
Screenshots looked at: a hex crawl in eight terrains with all eight new symbols
and the legend, in the editor and at full size; the three textures tiled; all
24 stamp variants.
Two full rounds of all forty-three suites after the last change to the code,
back to back: both green and identical, 1,717 of 1,717, plus `battle` and
`demo` with no errors.

---

## 2026-12-16 -- a legend made from the map, and the shipyard art

Anthony's working copy matched `origin/main` across all 113 tracked source
files (every one staged and compared with line endings normalised, the
committed `.pyc` files aside). A feature day.

**Baseline: green.** 1,609 of 1,609 across the forty-one suites, plus `battle`
and `demo` with no errors, against a pristine clone on port 7871 while today's
work went into a second clone on 7872.

**Review.** `node --check` on every module, extension and test, `py_compile` on
every Python file, the non-ASCII scan of the diff and the new suite (nothing),
the `layer.visible`/`layer.opacity` grep in `render.js` (only the comment that
says not to), the Origin and Host checks and `_refuse` in `server/http.py`. The
reading was aimed at what today's feature touches, not the whole tree: the
frame, its title and scale bar, `compositeAll` and everything that calls it,
the players' copy, the path and wall drawing, the asset caches, the frame's
panel. No defect found in the existing tree.

**The feature: a legend made from what is on the map.** The natural next piece
after the title, the references and the scale bar. Research: in the mapping
tools looked at, a legend is laid out by hand (ProFantasy's forum has people
asking how, and World Anvil has a request, declined, for a legend generated
from the pins in use); Watabou's city generator does make one, whose lines can
be renamed and deleted, which is where the panel's two controls come from.
Passed over: multi-leg measuring (at the desk, not on the page), keeping path
names apart, elevation (as before).

- On the **frame layer**: `legend` (one of `LEGEND_PLACES`, default `none`, so
  an older frame draws as it did), `legendTitle`, `legendSize` (0.5-2),
  `legendSymbols` / `legendLines` / `legendRegions` (which sorts to list;
  territories off to begin with, being named on the map), all through
  `frameValue`; and two bags by key, `legendNames` and `legendShow`, holding
  only what differs from the default.
- **What it lists is not stored.** `legendItems(layer, doc, { players })`
  reads it from the layers. Keys are `symbol:<id>` (variants folded together),
  `path:<kind>:<colour>`, `wall:<kind>` and `region:<name>`.
- **Following the map** is done in one place. Dozens of routes can change the
  list and they share only that the map is composited afterwards, so
  `compositeAll` calls `followLegend()`, which compares the list (as JSON) with
  the one the frame last drew and, when it differs, rebuilds the frame and
  composites the whole map whatever box it was handed. Nothing to remember when
  adding a route. No measurable cost at 5,000 stamps.
- The symbol shown for a set of variants is the lowest of those *in use*, not
  the base one: only used images are decoded when a map is opened, so the base
  might have been there before a reload and not after.
- Samples are drawn by the real thing: `drawSprite`, `PATH_STYLES[..].draw`,
  and `drawWall`, split out of `renderWalls` unchanged for this.
- `legendBox` takes as few columns as fit a little over half the height, then
  the full height, then smaller lettering; stands clear of the title, the scale
  bar and the references; and is null, with the panel saying so, when nothing
  fits.
- **The players' copy** has its own (`playersFrame`): a secret door, or a
  symbol only on a GM-only layer, would otherwise have been listed beside the
  picture it was left out of.
- Panel: a row per line with a tick and a name. Renaming does not rebuild the
  panel, or Tab would lose the row it was on its way to. The panel redraws when
  the list changes (`view.onLegend`). *Add a legend to the map* in the palette;
  `addScaleBar` and `addLegend` share `addToFrame`.
- No extension API change; `API_VERSION` stays 1.

Found by the new suite while building it: the comparison first covered only the
lines shown, so a symbol that starts unticked (a compass rose) never reached
the panel where it could be ticked.

Limits (in the README too): painted ground is not listed, since paint can be
painted over and nothing knows what still shows -- hex paint's whole hexes
would be the way in; one legend to a map; no order of your own; recolouring a
renamed path makes it a new line.

**Art version 19.** The shipyard, from the hand-off's list. Textures, all
`floor`: `deck-planks` (*Ship's Deck*, `_deck`: butts shifted three beams a
strake, so no two joints lie side by side), `wood-shavings` (`_shavings`) and
`sailcloth` (`_sailcloth`). Stamps, new group `shipyard` (in `VARIED`), battle
scale: `ship-ribs` (*Hull in Frame*), `ship-mast` (*Mast and Yard*),
`ships-wheel`, `deck-cannon` (*Deck Gun*), `cargo-hatch`, `saw-pit`,
`pitch-pot`, `timber-stack`. New constants `BRASS_LIGHT GUN_IRON GUN_LIGHT
PITCH PITCH_SHINE SAWDUST`. The duplicate-name scan earned its keep: the first
draft redefined `BRASS`, as it happened to the same colour. The first deck's
seams were too heavy and were thinned. The ship's wheel is drawn tipped towards
the eye, a wheel from dead overhead being a plank on edge. Old and new bakes at
the same seed: all 537 old files byte-identical; 564 assets at v19. The new
textures render at 16, 32 and 512 px. `ASSETS.md` now says seventy-one textures
and a hundred and seventy-three symbols.

**Tests.** New suite `legend.mjs`, 57 checks (`npm run legend`). After every
route that changes the map it compares the frame on screen, and the flat map,
with a fresh rebuild. Proved against broken code three ways: with the legend
not following, ten checks fail; with the players sharing the GM's, the check
for it fails; with the caller's box kept, nothing failed at first -- no tool in
the program changes a listed layer through a small box, though the extension
API can -- so two checks were added that do. Screenshots looked at: a region map
with every kind of path, with and without the atlas frame, title, references
and scale bar; a battle map in the GM's and the players' copy; the editor with
the panel open; the three textures tiled; all 24 shipyard variants; and a yard
laid out with them under a rope frame.
Two full rounds of all forty-two suites after the last change to the code, back
to back: both green and identical, 1,666 of 1,666, plus `battle` and `demo`
with no errors.

---

## 2026-12-15 -- a scale bar on the map, and the mine art

Anthony's working copy matched `origin/main` across all 112 tracked source
files (every one staged and compared with line endings normalised, the
committed `.pyc` files aside). A feature day.

**Baseline: green.** 1,564 of 1,564 across the forty suites, plus `battle` and
`demo` with no errors, against a pristine clone on port 7871 while today's work
went into a second clone on 7872.

**Review.** `node --check` on every module, extension and test, `py_compile` on
every Python file, the non-ASCII scan of the diff and the new suite (nothing),
the `layer.visible`/`layer.opacity` grep in `render.js` (only the comment that
says not to), the Origin and Host checks in `server/http.py`. The reading was
aimed at what today's feature touches rather than the whole tree: the frame,
cartouche and grid-reference code, `invalidate`, `gridStepPx`, the Map and Grid
panels, `field()`, the palette. One defect found and fixed:

- **An emptied *One cell is* box was stored as the map's scale.** `field()`
  hands a number box's `parseFloat('')` straight on, so clearing it wrote `NaN`
  to `doc.scale.perCell` and `null` to `project.json`; the canvas scale bar
  vanished and the measure tool quietly counted one unit to the cell. A
  negative number went in too, the box's `min` being a hint to the browser and
  not a check. Anything not above nought is now refused and the box put back.
  It is the only number box built through `field()` that existed before today.

**The feature: a scale bar on the map.** Research: guides to fantasy maps list
the scale marker beside the title and the compass rose; Campaign Cartographer
and DungeonFog have one to put on the sheet; and travel time off a map is asked
for often enough that Foundry has several modules for it. Cartograph had the
title since 10-09 and a compass stamp, but its scale bar was drawn over the
canvas and followed the zoom, so an exported map said nothing about how big
anything was. Passed over: a legend built from the symbols in use (the natural
next piece, and a day of its own), multi-leg measuring (useful, but at the
desk, not on the page), elevation (as before).

- It lives on the **frame layer**, as the title does: `scaleBar` (one of
  `SCALE_PLACES`, default `none`, so an older frame draws as it did; checked),
  `scaleSize` (0.5-2) and `dayTravel` (map units, 0 for none), all through
  `frameValue`.
- **No distance is stored.** `scaleBarBox(layer, doc)` works the bar out from
  `doc.scale` and `gridStepPx` when the frame draws: the longest of 1, 2, 2.5
  or 5 times a power of ten that fits, never part of a hex, divided into whole
  cells where two to five of them make it up. What that asks is a redraw on
  every route that changes either: `frameFollowsGrid` is now true of a frame
  with a bar, so `invalidate` on the grid carries it, and the Map panel's scale
  and unit fields go through `rescale()`, which invalidates every frame
  `frameFollowsScale` names.
- `dayTravel` rules a second line under the bar, to the same scale and from the
  same mark, in as many whole days as fit (or a half or a quarter of one); a
  day longer than that is left off and the panel says so.
- The plate is the cartouche's, empty, in the frame's style (the ornate one
  ruled, its ribbon ends being a title's). The bar stands inside the grid
  references, moves clear of a title in the same place, sets its lettering
  smaller when its place is narrow, and is not drawn where it would cover the
  border.
- A frame style **`none`** (*No border*), so that a title or a scale bar does
  not cost an atlas band. *Put the scale on the map, as a bar* in the palette
  adds such a frame in one step, or puts the bar on the frame that is there. It
  was *Put a scale bar on the map* until the first full round: the palette ranks
  by the longest run of matching letters, so that title beat *Show or hide the
  scale bar* for anyone typing "scale bar" and pressing Enter, and a habit that
  toggled an overlay now changed the map. `regress.mjs` caught it; the title was
  reworded, not the test, and the new suite checks the order.
- Numbers are written by `plainNumber`, not `toLocaleString`: a map has to draw
  the same on a machine set to another language.
- No extension API change; `API_VERSION` stays 1.

Limits: one bar to a map; it goes in six places, not anywhere; no second unit
(miles over kilometres); changing the map's scale is still not an undo step, as
it never was.

**Art version 18.** The mine, from the hand-off's list. Textures, all `floor`:
`hewn-rock` (`_hewn`: faces from a warped nearest-point split, each with its
own lie of pick marks), `ore-vein` (`_vein`: quartz walks that swell and pinch,
metal in clots along them, strings running off) and `coal-seam` (`_coal`:
city-block Worley, which breaks the rock square, each piece one tilted plane).
Stamps, new group `mine` (in `VARIED`), battle scale: `mine-rails` (drawn with
no margin, so lengths join), `mine-cart` (*Ore Cart*), `windlass` (*Shaft and
Windlass*), `ore-heap`, `timber-set`, `sluice-box`, `powder-kegs`,
`crystal-cluster`. New constants `ORES GEMS RAIL RAIL_LIGHT` and helper
`_ore_lump`; the duplicate-name scan found none. The first hewn rock read as
fur (hairline marks, no faces) and was redrawn; the first ore heap and cart had
the floor showing through the middle and were bedded; the powder trail began
nowhere near its keg. Old and new bakes at the same seed: all old files
byte-identical; 537 assets at v18. The new textures render at 16, 32 and 512 px.
`ASSETS.md` now says sixty-eight textures and a hundred and sixty-five symbols.

**Tests.** New suite `scalebar.mjs`, 45 checks (`npm run scalebar`). Proved
against broken code four ways: with the scale fields not redrawing the frame,
with the grid not carrying it, with the bar not moving off the title, and with
the bar drawn nine tenths of its length, the checks for each fail.
`frames.mjs` asserted exactly five styles; it now asserts those five and
*No border*. Screenshots looked at: six frames across the three map kinds with
the title, references and days in different places, the editor with the bar from
the palette, the three textures tiled, and all 24 mine symbol variants.
Two full rounds of all forty-one suites after the last change to the code,
back to back: both green and identical, 1,609 of 1,609, plus `battle` and
`demo` with no errors.

---

## 2026-12-14 -- names along paths, and the churchyard art

Anthony's working copy matched `origin/main` byte for byte across all 111
tracked source files (every one staged and compared, the committed `.pyc`
files aside). A feature day.

**Baseline: green.** Every suite passed before anything was changed, against
a pristine clone on port 7871 while today's work went into a second clone on
7872: 1,511 of 1,511 across the thirty-nine suites, plus `battle` and `demo`
with no errors. (`ext` now reports 17, not the 16 the daily brief lists.)

**Review.** `node --check` on every module, extension and test,
`py_compile` on every Python file, the non-ASCII scan of the diff and the new
suite (nothing), the `layer.visible`/`layer.opacity` grep in `render.js`
(none), the Origin and Host checks in `server/http.py` and `under()` on the
export route (all in place). The reading went to what today's feature
touches: `renderPaths` and the path kinds' draw functions (a river is
stroked point to point by `taperedStroke`, every other kind along
`traceSpline` -- which matters for anything set along a path), `flattenSpline`,
`walkLine`, the text-on-a-path helpers (`readable`, `pathWalker`,
`drawOnPath`), `editObject`, `setFields`/`SET_SKIP`, `suggestName` and
`names.js`. No defect found in the existing tree. Noted and left:
`flattenSpline` is not symmetric -- its first piece curves from the very first
point, its last runs straight into the last -- so a path's spline is not
quite the same curve drawn the other way; harmless (the points are what is
stored) but worth knowing before anything else measures along one.

**The feature: names along paths.** Research: every comparable tool sets a
river's name as a separate curved label laid over the line by hand
(Wonderdraft, Inkarnate, Campaign Cartographer's "text along a curve", whose
own tip is to draw a separate guide line for a winding river), so the name
and the river part company the first time the river is reshaped; GIS label
engines instead letter a river from its own geometry, along a generalised
line, offset from it, on its straightest stretch (ArcGIS Maplex's "river
placement"). Cartograph had rivers from a seed since 10-12 and names from a
generator since 10-13 but no way to put one on the other. Passed over:
elevation (still too large for one day with the art), "blocks movement but
not sight" (no field for it in the tabletop format), gatehouse follow-ups
(smaller and less asked for), collision avoidance between labels (a real
piece of work of its own; see the limits).

- Stored on the path: `name`, and optionally `nameSize` (default 22),
  `namePlace` (`beside` or `on`), `nameAlong` (0..1 of the course in drawn
  order, as gates are) and `nameColor` (default water blue for rivers and sea
  routes, ink for the rest). Water kinds are lettered in the water label
  style (italic), the rest in the settlement style.
- `pathNameLayout` (render.js) measures the name and picks the middle of its
  stretch: the stored place if it is a number, else `straightestStretch` --
  the window of the name's length plus a letter whose summed absolute heading
  change is least (prefix sums, one pass), with a small pull to the middle to
  break ties. Kept wholly on the path when it fits; centred when it does not.
- `pathNameBaseline` builds the line the letters go on: sampled every 3 px
  along the course as it is drawn (point to point for a river or an unknown
  kind, the spline for the rest), smoothed by a moving average about a
  letter's height wide, read left to right by its own stretch's ends, and for
  *beside* offset above (left of the reading direction) by the kind's reach
  (0.6 widths, 1.25 for a towered wall), a little over half a letter, and the
  widest the real line swings towards the name. Where any of the stretch runs
  right to left -- a short hooked stream -- the name is set straight along the
  stretch's long axis through its middle instead, clear of the whole bend.
  The first draft followed every kink (the screenshot showed "River
  Hazelden" running through its own river); the second, smoothed, curled a
  long name round a hooked tributary with half its letters upside down; the
  first fallback triggered on total turning and flattened a U that read fine
  curved, so the trigger is now "any of it reads backwards".
- Drawn by `renderPaths` after every path on the layer, as region names are,
  unless the layer's `showNames` is false. Exported: `pathNameAlong(item)`
  (the panel's slider value), `pathNameLine(item)` (the baseline, for tests),
  `pathNameColour`, `PATH_NAME_DEFAULTS`.
- Selected panel: *Name*, *Name size*, *Name sits*, *Name along it* (shown
  where the name is now, so touching it starts from there), *Name colour*;
  and once the name has been moved along, *Name on the straightest stretch*,
  which takes `nameAlong` off. All one `Edit path` step each. `SET_SKIP.paths`
  keeps the name and its place out of a set. Layers panel: *Show names* for a
  paths layer.
- *Suggest a name* works on a held path (`NAMED.paths`), in a river's words
  for a river, and in two new kinds added after the rest so no older kind's
  draws change: `road` (road, trail, sea route) and `wall` (every other
  kind, cliffs and borders included). `namesOnMap` counts path names.
- No extension API change; `API_VERSION` stays 1.

Limits (in the README too): names are not kept apart from each other or from
other features (two tributaries meeting can letter over each other -- move
one along); one name per path, not repeated down a long road; the name is not
clickable, the path is; a name on a curve tight compared with its size bunches
on the inside.

**Art version 17.** Per Anthony's note of 2026-10-06, the churchyard (on the
hand-off's list of art ideas). Textures: `ledger-stones` (*Ledger Stones*,
floor: grave slabs two or three to a course, a border cut round each a
little in, a long cross on some, a worn brass on others), `moss` (*Moss*,
land: cushions built as clusters of small tufts, lit north-west, stones
showing through) and `bone-field` (*Scattered Bones*, land: long bones,
ribs, skulls and chips over dust, each with a short shadow). New helpers
`_ledger`, `_moss`, `_bone`, `_bones`. The first ledger stones hung the bake
-- three slabs a course could never all be 1.4 course-heights long on a
256-px tile, so the rejection loop never ended -- five courses and a 1.3
ratio fixed it; the first moss was polka dots (one disc per cushion); the
first bones were too small to read at battle scale. Stamps, new group
`graveyard` (in `VARIED`), battle scale: `headstone` (*Grave*), `stone-cross`
(*Churchyard Cross*), `tomb-chest` (*Table Tomb*), `mausoleum`, `lych-gate`,
`yew`, `open-grave`, `coffin` (*Coffin on a Bier*). New constants `YEW
YEW_LIGHT YEW_BARK TURF GRAVE_EARTH GRAVE_EARTH_DARK LICHEN WREATH` and
helpers `_lichen`, `_flowers`; the duplicate-name scan found none. Old and new
bakes at the same seed: all 483 old files byte-identical; 510 assets at v17.
`ASSETS.md` now says sixty-five textures and a hundred and fifty-seven
symbols.

**Tests.** New suite `pathnames.mjs`, 53 checks (`npm run pathnames`). Proved
against broken code: with the straightest-stretch search replaced by "the
middle", the placement check fails; with the hooked-stream fallback turned
off, the reading-forwards check fails. Screenshots looked at: a test sheet of
a river, a road (name on the line), a city wall and a brook; a generated
island with generated rivers, each given a suggested name, and a road (three
rounds of it, as above); a hooked and a dipping stream side by side; the
three textures tiled 2 x 2 and at 2x; a contact sheet of all 24 graveyard
symbol variants and a second of eight seeds each of the tomb, cross and grave.
`names.mjs` asserted exactly seven name kinds; it now asserts nine, the
first seven unchanged and in order (the first round after the change caught
it, and both rounds were run again from the start). Two full rounds of all
forty suites after the change, back to back: both green and identical, 1,564
of 1,564, plus `battle` and `demo` with no errors.

---

## 2026-12-13 -- gatehouses in the city wall, the road art, and a dialog that stole the focus

Anthony's working copy matched `origin/main` byte for byte across all 110
tracked source files (every one staged and compared, the committed `.pyc`
files aside). A feature day.

**Baseline: one suite red, intermittently.** 1,446 of 1,454 against a
pristine clone on port 7871 while today's work went into a second clone on
7872. All eight misses were in `notes`: the first note's body had been typed
onto the end of its title. Run alone it then crashed once, failed once
(32/36) and passed once, so it is a race, not a perf ceiling. The cause is
in `modal()` (`web/js/util.js`): a dialog focuses its first field 30 ms after
it opens, unconditionally. On a busy page the timer fired after the suite had
already moved into the textarea, took the focus back to the title, and the
body went in there. A person is rarely that quick, but the dialog has no
business taking the focus from a field someone is already in. **Fixed:** the
late focus now only happens if nothing inside the dialog has the focus yet.
It would not reproduce on demand afterwards (three runs of the pristine
copy under artificial CPU load all passed), so the fix is argued from the
symptom rather than proved by a failing-then-passing run. The fixed tree
passed `notes` in every run made one at a time: three under the same load
and both full rounds. (Three copies run in parallel against one server trip
over each other's export file, pristine and fixed alike; that is the
harness, not this.)

**Review.** `node --check` on every module, extension and test,
`py_compile` on every Python file, the non-ASCII scan of the diff and the new
suite (nothing), the `layer.visible`/`layer.opacity` grep in `render.js`
(none), the Origin check in `server/http.py` and `under()` on the export
route (both in place). The reading went to what today's feature touches:
the city wall's draw and `cityTowers`, `pathShadowLine` and its two callers
(`wallSegments` and `toUVTT`), the Selected panel's `editObject`,
`renderSelection` and `setFields`, and `modal()`, where the race above was
found. No other defect found. Noted and left: `editObject` given `undefined`
leaves the key on the object in memory with no value (harmless -- JSON drops
it -- and changing it would touch every field in the panel).

**The feature: gatehouses.** Yesterday's city walls had no way through
them; the hand-off listed a gatehouse first, and it is the obvious next
thing anyone walling a town needs. Dungeondraft and Wonderdraft users build
gates from bought asset packs and leave the wall open under them, which
lights wrongly and exports no door. Passed over: elevation (still too large
for one day with the art), "blocks movement but not sight" (no field for it
in the tabletop format), river names and arms on settlement labels (smaller
and less asked for).

- Stored on the wall as `gates: [{ at, shut }]`, `at` a fraction of the
  wall's length in the order its points were drawn. A fraction so a scaled,
  mirrored or reshaped wall keeps its gate in proportion; drawn order so
  *Run it the other way* turns the battlements without walking the gate to
  the far end.
- `gateSpans(item, poly, reversed)` (exported) is the one authority on
  where gates stand: the drawing, `wallSegments` and `toUVTT` all ask it, on
  their own polylines. A gate is kept a whole gatehouse (`gateHalf(w)`, 2.6
  widths) from either end of a long enough wall, and goes in the middle of a
  shorter one. Non-towered kinds have none, a hand-edited `at` that is not a
  number goes to the middle, a null entry is skipped.
- Drawn as two square towers standing out 1.25 widths past the outer face
  either side of a paved passage 1.6 widths across, the portcullis slot by
  the mouth, and the two leaves across the passage when shut or back against
  the towers when open. The wall is drawn with each gatehouse's footprint
  clipped out (evenodd against a huge rectangle), so the passage is open
  ground rather than paint over wall. A round tower *between* corners that
  would crowd a gatehouse is left out; `cityTowers` now marks a run's ends as
  `fixed`, and those (the corners and the wall's ends) are kept unless the
  gatehouse stands right over them. The first draft dropped the corner tower
  next to a gate; the screenshot showed it.
- Light: `pathShadowRuns(item, { all })` (exported) is the shadow line cut
  at the open gates (or, with `all`, at every gate). `wallSegments` casts
  from it, so an open gate lets torchlight through and a shut one does not.
- Tabletop export: the wall goes across in pieces cut at every gate, and
  each gate as a `portals` entry spanning its passage, `closed` as it is
  shut -- a door that opens and shuts on the tabletop, which is what a gate
  is in a game.
- Selected panel (`gateControls` in `ui.js`): *Add a gate* (the middle of
  the widest gap among the ends and the gates there), and per gate *Gate N
  along the wall* (a percentage slider), *Gate N shut* and *Remove gate N*;
  up to eight. Every change is one `Edit path` step through `editObject`.
  Each change reads the wall's gates as they are now: a slider's edit does
  not redraw the panel, and a second edit built from the list the panel was
  drawn with would quietly undo the first (there is a check for exactly
  that). Kept out of `OBJECT_FIELDS` on purpose so a set of walls is never
  offered one list of gates. The last gate removed takes the field with it.
- The Select tool's reach for a gated wall is 1.25 widths, the gatehouse's
  outer face. No extension API change; `API_VERSION` stays 1.

Limits (in the README too): gatehouses are square, set straight across the
wall at their middle (on a tight curve the wall can show past their sides);
towers and gatehouses cast no shadows of their own, the wall's centre line
does; a gate's passage width follows the wall's width and is not set on its
own.

**Art version 16.** Per Anthony's note of 2026-10-06, for the road to the
gate. Textures: `rush-matting` (*Rush Matting*, floor: plaited strips sewn
edge to edge, the slant turned about strip by strip), `leaf-litter`
(*Fallen Leaves*, land: 1,300 leaves drawn oldest first, each darker the
older it is, with twigs) and `salt-flat` (*Salt Flat*, land: a wrapping
pattern of plates with heaved ridges and brine in three of them). New
helpers `_rushmat`, `_leaf`, `_leaves`, `_saltflat`. Ashlar was the first
idea for the floor and was dropped on reading `_flagstone`, which is already
squared courses. The first matting read as corduroy and, worse, had a seam
on x (its strand index wrapped at twice the tile width) which the new suite's
seam check caught; the first leaves were confetti on bare earth; the first
salt flat had dark wedges where the difference of two centre distances was
used as the distance to a crack -- the true distance to the bisector fixed
it. Stamps, new group `road` (in `VARIED`), battle scale: `toll-gate
sentry-box milestone hitching-rail maypole dovecote coach beacon`. New
constants `ROAD_PAINT DOVE DOVE_DARK RIBBON`; the duplicate-name scan found
none. Old and new bakes at the same seed: all 456 old files byte-identical;
483 assets at v16. `ASSETS.md` now says sixty-two textures and a hundred and
forty-nine symbols.

**Tests.** New suite `gates.mjs`, 57 checks (`npm run gates`). Proved
against broken code: with `wallSegments` casting from the uncut line, the
three light checks fail. Screenshots looked at: a battle map with a gated
corner wall and a gated curve, at 2x; the texture tilings 2 x 2 (three
rounds of them); a contact sheet of all 24 road symbol variants; the suite's
own lit map, torchlight through the open gate and darkness beyond the shut
one; and the eight symbols stamped on a map.
Two full rounds of all thirty-nine suites after the change, back to back:
both green and identical, 1,511 of 1,511, plus `battle` and `demo` with no
errors.

---

## 2026-12-12 -- city walls with towers, and the siege art

Anthony's working copy matched `origin/main` byte for byte across all 109
tracked source files (every one staged and compared; the only difference
seen was the clone's own `package.json`, rewritten by `npm install` here and
put back before anything else). A feature day.

**Baseline: green.** Every suite passed before anything was changed, against
a pristine clone on port 7871 while today's work went into a second clone on
7872: 1,413 of 1,413 across the thirty-seven suites, plus `battle` and
`demo`. (`pro` now reports 25, not the 24 the daily brief lists.)

**Review.** `node --check` on every module, extension and test,
`py_compile` on every Python file, the non-ASCII scan (nothing new outside
comments and UI strings), the `layer.visible`/`layer.opacity` grep in
`render.js` (none), the Origin check in `server/http.py` and the export
route's `under()` (both in place). The reading went to what today's feature
touches -- `PATH_STYLES`, `PATH_PRESETS` and the two places the kinds are
listed, the Selected panel's path fields, the Select tool's pick reach,
`transform.js`'s handling of sided paths -- and to `hexpaint.js`, which had
only been read on the day it was written. Nothing in the existing tree was
found broken. Two things noted and left: every tool's `targetLayer` will
draw on a hidden layer (long-standing and consistent, so a design question
rather than a bug); and a 140-px city wall turned into a hedge in the
Selected panel keeps its width, which the hedge's 60-px slider then cannot
show until it is touched.

**The feature: city walls with towers.** Research: Wonderdraft's and
Inkarnate's users build town walls from bought "modular ramparts" asset
packs, and a recurring forum question is how to draw walls and gates at all;
Dungeondraft does it with path textures. Cartograph had fences, hedges,
stone walls and palisades as path kinds since 12-10, and yesterday's
blocking paths, but nothing to wall a town with. Passed over: elevation (too
large to finish properly in a day alongside the art), river names and arms
on settlement labels (smaller and less asked for), "blocks movement but not
sight" (no field for it in the tabletop format).

- `PATH_STYLES.citywall` (*City wall*): `barrier: true`, `sided: true`,
  and a new flag `towered: true`. Drawn as a shadow, an inked wall, a paler
  wall-walk down the middle, merlons along the outer edge a merlon apart,
  and round towers (radius 1.15 widths) with a crenellated rim, lit
  north-west like the symbols. The battlements face the *left* of the way it
  was drawn, so a town walled clockwise faces out; *Run it the other way*
  turns them, and `transform.js` already flips a `sided` kind on a mirror.
- `cityTowers(item, pts, poly, w)` (exported): both ends, every corner of a
  sharp wall, and each run shared out evenly at about `towers` widths (0 for
  ends and corners only), the shared corner counted once, a run's far end
  added when `walkLine` loses it to rounding. A positive spacing under one
  width is raised to one, so a hand-edited 0.001 cannot ask for fifty
  thousand towers.
- `item.towers` is written by the tool for this kind only, from
  `towers_citywall` (default 10). The renderer's fallback of 10 serves a
  hedge turned into a city wall in the Selected panel. *Towers every* appears
  in the tool and the Selected panel only where `towered` is set, so set
  editing (by key since yesterday) leaves it out of a mixed set.
- `pathWidthMax(style)` in `render.js`: 160 for a towered kind, 60 for the
  rest, used by both width sliders -- a battle map's ten-foot curtain wall is
  140 px. The Select tool's pick reach for a towered path is 1.15 widths, so
  clicking a tower picks up its wall.
- Lighting and the tabletop export come free from `barrier`: the wall casts
  from its centre line and goes to `objects_line_of_sight`. No extension API
  change; `API_VERSION` stays 1.

Limits (in the README too): no gatehouse yet -- end a run either side of the
gate and its end towers flank it; towers are drawn but do not cast their own
round shadows (the wall's line does); towers are round only.

**Art version 15.** Per Anthony's note of 2026-10-06, for a siege, to go with
the walls. Textures: `churned-mud` (*Churned Mud*, land: boot and hoof prints
in worked mud, wheel ruts that fade in and out with rain lying in their
deepest stretches), `trampled-snow` (*Trampled Snow*, land: paths of paired
prints wandering across snow, grey where trodden, mud showing through) and
`charred-boards` (*Charred Boards*, floor: boards scorched to their own
depth, the worst crazed into blocks of charcoal with ash in the cracks). New
helpers `_footprint`, `_churned`, `_slush`, `_charred`. The first mud had
round puddles that read as stones and unbroken ruts that read as contour
lines; the next had the ruts so faded that one fragment became a repeating
motif; the first char was grey and striped like a metal grating. Stamps, new
group `siege` (in `VARIED`), battle scale: `trebuchet ballista battering-ram
siege-tower mantlet gabion cheval-de-frise shot-pile`. New constants
`SIEGE_HIDE SIEGE_HIDE_DARK SHOT EARTH` and helpers `_beam`, `_wheel` -- the
first draft named the hide colour `HIDE`, which would have repainted the
tanning rack (it already uses that name); caught by a duplicate-name scan
before any bake. The first shot pile was clipped by its own canvas. Old and
new bakes at the same seed: all 429 old files byte-identical; 456 assets at
v15. `ASSETS.md` now says fifty-nine textures and a hundred and forty-one
symbols. `barriers.mjs` asserted the pack was at *exactly* version 14; it now
asserts 14 or later, as every older art suite does.

**Tests.** New suite `citywall.mjs`, 41 checks (`npm run citywall`). Proved
against broken code: with `sided` taken off the kind, the two mirror checks
fail. Screenshots looked at: the three textures tiled 2 x 2 and the mud 4 x 2;
a contact sheet of all 24 siege symbol variants on churned mud; a sharp and a
curved city wall at 2x, battlements outward; a lit battle map with a torch
inside the wall and the shadow falling outside it; and a siege map floored
with the three textures and the eight symbols stamped on it.
Two full rounds of all thirty-eight suites after the change, back to back:
both green and identical, 1,454 of 1,454, plus `battle` and `demo` with no
errors.

---

## 2026-12-11 -- hedges and walls that stop the light, and the harbour art

Anthony's working copy matched `origin/main` byte for byte across all 108
tracked source files (every one staged and compared). A feature day.

**Baseline: green.** Every suite passed before anything was changed, against a
pristine clone on port 7871 while today's work went into a second clone on
7872: 1,369 of 1,369 across the thirty-six suites, plus `battle` and `demo`.

**Review.** `node --check` on every module, extension and test,
`py_compile` on every Python file, the non-ASCII scan (nothing new outside
comments and UI strings) and the `layer.visible`/`layer.opacity` grep in
`render.js` (none). The server was unchanged since the last full review and
`guards` covers it. The reading went to what today's feature touches:
`wallSegments`, `renderLights`, `playersLights`, `relight` and every caller
that asks "was that the walls?", `toUVTT`, the Selected panel and set editing.
Found:

- *Set editing matched fields by position.* `setFields` compared the n-th
  field of every thing held, which holds only while every object of a kind
  offers the same fields in the same order. The first conditional field --
  today's, offered to a hedge and not to a river -- made a box round a hedge
  and a river throw (`Cannot read properties of undefined`) and blank the
  Selected panel. It now matches by key and leaves out a field any of the set
  lacks. Latent in the existing tree; caught by today's test before it
  shipped.
- *The players' lighting cache assumed it had nothing to cast against.* Its
  key left the segments out on the grounds that, with the walls hidden from
  the players, there were none. True until today; with hedges the players can
  see still casting, moving one would have hit a stale cache. The key now
  holds the segments.
- *The export dialog only ticked the tabletop file for walls.* A hedged
  garden with no walls has sight lines to send too; it now ticks for either,
  and the note says the file carries light-blocking hedges.

**The feature: hedges, stone walls and palisades that block light and
sight.** Yesterday's limit, and the obvious next step from it. Research:
Dungeondraft's path tool has a *Block Light* option, and it is what makes a
hedge maze or a walled garden something to play in rather than look at;
Roll20's Universal VTT importer reads the format's `objects_line_of_sight`
list as opaque objects. Cartograph's hedges were picture only, and the export
always wrote that list empty. Weighed and passed over: a hex coastline mode,
river names, `registerExporter`, arms on settlement labels and elevation, none
of which build on what is half-done.

- `PATH_STYLES` gains `barrier` -- `true` for hedge, stone wall and palisade,
  `false` for fence (you can see through a fence) and cliff, absent for the
  rest. **Blocks light and sight** appears in the Path tool and the Selected
  panel only where it is defined; the tool remembers it per kind.
- A path blocks only if it carries `blocks: true` (written only when true)
  *and* its kind has a `barrier` say, so a river that was once a hedge never
  casts. The default lives in the tool, not the renderer: a hedge drawn
  yesterday has no `blocks` and lights exactly as it did, which is what keeps
  an old map's reload pixel-identical.
- `pathShadowLine` is the one line both the lighting and the export use: the
  spline the picture strokes, walked at 16 px instead of 6, with a sharp
  corner's zero-length pieces dropped. `wallSegments` adds blocking paths from
  every visible paths layer (not a GM-only one in the players' copy), and
  `toUVTT` sends the same lines, from the same layers, to
  `objects_line_of_sight`. 20 lights against a winding 20-point hedge of 197
  segments relight in 17 ms here, against 38 ms for 170 wall segments on
  2026-09-21.
- `castsShadow(layer)` (walls or paths) replaces `kind === 'walls'` in
  `relight` (and its group branch), `invalidateAll`, the clipboard's rebuild
  order and layer deletion, so the Selected panel, a drag, a transform, a
  paste, a layer's eye, a group's eye, undo and redo all relight.
  `restacked` stays walls-only on purpose: every paths layer counts, so their
  order cannot change a shadow. No extension API change; `API_VERSION` stays 1.

Limits (in the README too): the shadow starts at the middle of the line, as a
wall's does; there is no "blocks movement but not sight"; whether a given
Foundry importer reads `objects_line_of_sight` was not checked here.

**Art version 14.** Per Anthony's note of 2026-10-06, for a harbour, to go
with yesterday's sea routes. Textures: `wharf-boards` (*Wharf Boards*, floor:
silvered boards with the water dark between them, a nail pair on every joist,
tar and gull lime), `fan-setts` (*Fan Setts*, floor: granite setts laid in
overlapping fans, a whole number across the tile, a shadow along each rim)
and `kelp-wrack` (*Kelp Wrack*, land: rippled sand with weed and shells). The
first wharf grain read as a contour map; the first fans did not read as fans
until the rims were shaded; and the first wrack had a few large tangles that
made the tile's repeat obvious across a beach, so it has many small ones.
Stamps, new group `harbour` (in `VARIED`), battle scale: stacked crates, a
treadwheel harbour crane, lobster pots, a bollard, a capstan, a net drying
rack, a fish stall and a coil of rope. New constants `HEMP HEMP_DARK TAR
FISH ICE NET` and helper `_rope_ring`, none shadowing anything. The first
crate stack cast the fourth crate's shadow when it had three. Old and new
bakes at the same seed: all 402 old files byte-identical; 429 assets at v14.
`ASSETS.md` now says fifty-six textures and a hundred and thirty-three
symbols.

**Tests.** New suite `barriers.mjs`, 44 checks (`npm run barriers`). Proved
against broken code: with `relight` put back to walls-only, six checks fail,
including the round trip (the screen kept a shadow a reload did not draw);
with set editing matching by position, the mixed-set check fails and the page
throws. Two full rounds of all thirty-seven suites
after the change, back to back: both green and identical, 1,413 of 1,413,
plus `battle` and `demo`. The `notes.mjs` race seen yesterday did not recur.
Screenshots looked at: a lit battle map with a sharp-cornered hedge, a stone
wall and a palisade each throwing its shadow; the three textures tiled 2 x 2
and the wrack 4 x 2; a quay floored with all three and the eight symbols
stamped on it; and a contact sheet of all 24 harbour symbol variants on wharf
boards.

---

## 2026-12-10 -- fences, hedges and cliffs as path kinds, and the garden art

Anthony's working copy matched `origin/main` byte for byte across all 107
tracked source files (every one staged and compared; the `.pyc`s left out). A
feature day.

**Baseline: green.** Every suite passed before anything was changed, against a
pristine clone on port 7871 while today's work went into a second clone on
7872: 1,328 of 1,328 across the thirty-five suites, plus `battle` and `demo` --
the same counts as yesterday's last round.

**Review.** `node --check` on every module, extension and test, `py_compile`
on every Python file, the non-ASCII scan (comments and UI strings only; the
one new line is a UI string beside two others with the same dash) and the
`layer.visible`/`layer.opacity` grep in `render.js` (none). The tree had been
reviewed end to end twice the day before and was unchanged, so the reading went
to what today's feature touches: `renderPaths` and the four path kinds, the
Select tool's hit test, the Selected panel's path fields, `transform.js` and
the New layer dialog. Found:

- *A path could only be picked up at the points that were clicked.* The hit
  test walked `item.points` and nothing between them, so a road of two clicks
  a map apart could be grabbed at its two ends and nowhere along it. It now
  measures the distance to the drawn line (`R.pathDistance`, which walks the
  same spline the renderer strokes). This was a defect in the existing tree;
  with fences of two posts forty feet apart it would have been a trap.
- *A battle map had no way to get a paths layer.* The New layer dialog offered
  paint, group, frame and trace; the paths layer comes only with region and
  hex maps. Not a bug until today, since a battle map had nothing to draw on
  one, but the Path tool's refusal ("This map has no paths layer") also said
  the same thing when the layer was merely locked. Both put right below.
- *In today's own code before it shipped:* mirroring a held cliff with the
  Select tool turned its teeth to the uphill side, because the teeth hang off
  the right hand of the direction of travel and a mirror swaps right for left.
  `mirrorSelection` now turns a `sided` path kind round as it mirrors it.
  Found by asking what else moves a path, not by a test; the test came after.

**The feature: fences, hedges, stone walls, palisades, cliffs and sea routes.**
Research: Dungeondraft's path tool is its most used feature for exactly this --
fences, hedges and cliffs drawn as textures along a line (with an option to
block light) -- and Wonderdraft users buy path packs for cliffs, sea routes and
dashed borders, art whose licence has to be taken on trust. Cartograph's Path
tool had four kinds, all strokes, and a battle map could not even have a paths
layer. Weighed and passed over: arms on settlement labels (small, and
yesterday's feature), a hex coastline mode, river names, `registerExporter` and
elevation, which is still a design rather than a day; the cliff kind is the
honest slice of elevation that fits in a line.

- Six new kinds in `PATH_STYLES`, each drawn in code: **Fence** (rails, then
  square posts at even bays, a post at every corner of a sharp fence),
  **Hedge** (shadow, dark body, clumps of leaf lit on the north-west side),
  **Stone wall** (two courses of coping stones with staggered joints, each its
  own shade), **Palisade** (stake heads shoulder to shoulder), **Cliff** (a
  line with hachure teeth on the right-hand side of the direction drawn) and
  **Sea route** (dashed, with chevrons). Each has its own remembered width and
  colour in the tool.
- **Sharp corners** (`item.sharp`, written only when true): the path's
  corners are doubled before it is drawn, which collapses the midpoint spline
  into straight runs meeting at the clicks -- so every kind, old and new, gets
  it from the one spline. On by default for the four field boundaries.
- **Run it the other way** (`item.flip`) in the Selected panel reverses the
  path at draw time, never in the data: it moves a cliff's teeth, a sea route's
  arrows and the end a river widens towards. One step through `editObject`.
- **+ -> Paths** in the Layers panel and *Add a paths layer* in the palette
  (`addPathsLayer` in `ui.js`): one step, under the stamps so a gate can stand
  on the line. The Path tool's refusal now says where to get one, or that the
  layer is locked.
- All the jitter along a path (clump sizes, stone lengths, tooth lengths) comes
  from an FNV-style hash of the path's id and the step, never `Math.random`, so
  a rebuild and a reload are pixel-identical. Path layers redraw whole on every
  change; no box, mask or stroke invariant is involved. A remembered kind this
  build does not know falls back to a river in the tool, as one in a file
  already did in the renderer. No extension API change; `API_VERSION` stays 1.

Limits (the first is in the README too): hedges, stone walls and palisades are
picture only -- they cast no shadow in the lighting and do not go to a virtual
tabletop as walls. Making them block light would mean teaching both
`light.js` and the UVTT export about them at once (the two must agree, and
`regress.mjs` checks that they do), which is a day of its own. The stone wall's
corner stones overlap rather than mitre.

**Art version 13.** Per Anthony's note of 2026-10-06, for a manor's garden and
its kitchen, to go with the hedges and fences. Textures: `gravel` (*Garden
Gravel*, floor: packed rounded stones, each with a shadow and a glint),
`lawn` (*Striped Lawn*, land: bands mown one way and then the other, a whole
number of them across the tile, bent a little, with blades and the odd daisy)
and `quarry-tiles` (*Quarry Tiles*, floor: unglazed red squares in a dozen
firings, wide pale joints, worn arrises, the odd chipped corner and a stain).
The first gravel was too sparse and read as sand; the lawn's stripes wandered
too much. Stamps, new group `garden` (in `VARIED`), battle scale: topiary,
sundial, garden bench, herb bed, rose arch, bird bath, gazebo, cold frame. New
constants `BOX BOX_LIGHT ROSE LAVENDER GLASS GLASS_LIGHT SEEDLING` and helper
`_foliage`, none shadowing anything. Old and new bakes at the same seed: all
375 old files byte-identical; a version-12 pack rebakes to 402 assets on
launch. `ASSETS.md` had been saying forty-one textures and ninety-three
symbols since version 8 or so; it now says fifty-three and a hundred and
twenty-five and names the four groups it had missed. The README's list of test
scripts was missing the last four suites; they are in it now.

**Tests.** New suite `paths.mjs`, 41 checks (`npm run paths`). Proved against
broken code: with the mirror's turn-round removed the mirrored-cliff check
fails; with sharp corners ignored the sharp-corner check fails (its first draft
sampled the corner itself, where a post stands either way, and passed on the
broken build -- it now samples the rail just short of the corner). Rounds of all
thirty-six suites after the change: the first green, 1,369 of 1,369, plus
`battle` and `demo`. The second, back to back, failed four checks in
`notes.mjs` and nothing else: the second note's title came back as its title
and its body run together ("SaltmarketFish, rope and rumour."), and the three
checks after it fell with it. Nothing today touches the notes, the note dialog
or `modal()`; `notes.mjs` then passed three times on its own and a third full
round, back to back again, was green and identical to the first, 1,369 of
1,369. So it is written up here as a harness race under load (the suite
cancels one dialog, waits 350 ms and fills the next by selector) rather than
chased; if it comes back, that `place()` helper is where to look. Screenshots
looked at: all ten path kinds on a battle map, after the round trip; a close
crop of sharp fence, stone wall and palisade corners, a curved cliff and a sea
route; a walled garden floored with the three textures, hedged and fenced,
with the eight symbols stood in it; the three textures tiled 2 x 2; and a
contact sheet of all 24 garden symbol variants.

---

## 2026-12-09 (later) -- coats of arms for the regions, the keep art, and a false that was not a node

A second run on the same day. Anthony had committed the morning's work ("update
12/9"), and his working copy matched `origin/main` byte for byte across all 103
tracked source files (every one staged and compared; sizes matched for the rest
of the 1,278 files on his disk). A feature day.

**Baseline: green.** Every suite passed before anything was changed, against a
pristine clone on port 7871 while today's work went into a second clone on
7872: 1,280 of 1,280 across the thirty-four suites, plus `battle` and `demo` --
the same counts as this morning.

**Review.** `node --check` on every module, extension and test, `py_compile` on
every Python file, the non-ASCII scan (comments and docstrings only), the
`layer.visible`/`layer.opacity` grep in `render.js` (none) and `markDirty()`
without `scheduleAutosave()` in the new code (none). The tree had been reviewed
end to end a few hours earlier and had not changed since, so the reading went
to the code today's feature touches: `renderRegions`, the Selected panel,
`editObject` and the region layer panel. One real defect was found, in today's
own code before it shipped, by the first full round rather than by reading:

- *A held label broke the Selected panel.* The Coat of arms button was written
  `layer.kind === 'regions' && el(...)`, which is `false` for a label, and `el()`
  skips only a `null` child, so holding any label threw on `appendChild(false)`.
  `labels.mjs` caught it (its "no console errors" check); `arms.mjs` only ever
  held regions. It is now `? el(...) : null`, and `arms.mjs` holds a label and
  checks the panel draws without an error (on the old line the suite dies on
  exactly that TypeError).

**The feature: coats of arms.** Research: Azgaar's Fantasy Map Generator gives
every state, province and town a generated coat of arms (its Armoria system,
with a blazon for each), while Wonderdraft and Inkarnate users buy heraldry
asset packs from third parties -- art whose licence has to be taken on trust,
which constraint 5 rules out. Cartograph's regions had a name and a tint and
nothing that said whose they were. Weighed and passed over: square-cell paint
(the Room tool already floors square cells), a hex coastline mode, river names,
`registerExporter`, and elevation, which is still a design rather than a day.

- **Coat of arms…** in the Selected panel for a held region (and in the
  palette): a dialog with a large preview, the blazon underneath (*Azure, a
  chevron Or between three towers argent*), a select for each part -- field,
  division (7), second tincture, ordinary (10) and its tincture, charge (10), its
  tincture and how many -- and Another, Remove, Cancel, Use these. One step in
  the history through `editObject`, as every other field. *How many* offers only
  the counts the ordinary has slots for; one charge on a band ordinary sits on
  the band ("on a fess argent a tower sable").
- **Arms for every region** in the regions layer's panel (and the palette): a
  coat for each region with none, no two alike on the map, one undo entry.
  Regions that already have arms keep them. The layer also has *Show arms*,
  *Shield* (heater, round-based, square, round, lozenge: one shape for the map)
  and *Shield size*, stored as `showArms`, `armsShield`, `armsSize`.
- `web/js/arms.js`. **A coat is a few words of JSON on the region**
  (`item.arms = {field, division, field2, ordinary, ordinaryTincture, charge,
  chargeTincture, count}`), drawn in code by `drawArms` in `renderRegions` after
  the fills and before the names. Every reader goes through `normaliseArms`,
  which replaces anything not in the tables -- a tincture becomes a fill colour,
  and only the table may supply one. The generator (`randomArms(seed, avoid)`)
  keeps the rule of tincture and never gives a bare field. Regions redraw whole
  on every change, so no box, stroke or mask path is touched; the render
  invariants are not in play. No extension API change; `API_VERSION` stays 1.
- The shield is drawn with one shadow from the bare shape, the parts clipped to
  it, a light from the top left, and charges outlined by stroking at twice the
  width under the fill, so a tree's overlapping crowns read as one canopy (the
  first draft outlined every circle). A contact sheet of every charge, ordinary,
  division and shield shape was looked at.

Limits, said here and not in the README: a copied or duplicated region carries
its coat, so two regions can share one that way (a copy is a copy); arms go on
regions only, not on settlement labels -- that would be the next step; there are
no furs, lines of partition other than straight, or animal charges.

**Art version 12.** Per Anthony's note of 2026-10-06, for the inside of a
castle. Textures: `chequer` (*Chequered Stone*, floor: limestone and slate
squares, each stone its own shade, bevelled, the odd one cracked), `encaustic`
(*Encaustic Tiles*, floor: red clay with a pale inlay, four tiles to a design --
quarter rings round the shared corner and a quarter quatrefoil on the far one,
worn thin in patches; the first draft, with a border on every tile, was too
busy) and `bath-water` (*Bath Water*, water: a tiled pool bottom seen through
the water, the joints wavering, and a bright net of light from the ridges of a
wrapped noise field). Stamps, new group `keep` (in `VARIED`), battle scale:
throne, pew, lectern, bathtub, armour stand, font, writing desk, hearth. New
constants `GILT GILT_LIGHT VELVET TINCTURE METAL STONE_LIGHT BATH_WATER COPPER
COPPER_LIGHT PAGE` and helper `_book`, none of which shadows anything. Old and
new bakes at the same seed: all 348 old files byte-identical; a version-11 pack
rebakes to 375 assets on launch. The bath water's tile joints at first lay along
the texture's own edge, and the seam check measured 1.05 against its ceiling of
1; the joints were moved half a tile in rather than the ceiling raised, and it
measures 0.13. The hearth's fire had a pale ellipse at its heart that read as a
plate; it is three small hot embers now.

**Tests.** New suite `arms.mjs`, 48 checks (`npm run arms`). Proved against
broken code: with the repeat-avoidance removed, with the `arms` key left behind
by Remove, with the lock ignored by Arms for every region, and with charges
given any tincture (115 clashes in 400) -- each fails exactly its own check;
with the label bug back, the suite dies on it. Rounds of all thirty-five suites
after the change: the first was green but for `labels` (the bug above); with it
fixed, two rounds back to back, identical and all green, 1,328 of 1,328 each
time, plus `battle` and `demo`. Screenshots looked at: two regions with their shields above their names
after a reload; the dialog; a contact sheet of 54 coats across every part and
shield; the three textures tiled 2 x 2; all 24 symbol variants; and a keep
floored with the three textures with the eight symbols stood in it.

---

## 2026-12-09 -- hexes painted whole, the hex-crawl art, and a review of the new tool

Anthony's working copy matched `origin/main` byte for byte across all 103
tracked files but the `.pyc`s (every one staged and compared; nothing on his
disk was newer than the 2026-10-14 commit). A feature day. This is the first
run since 2026-10-14.

**Baseline: green.** Every suite passed before anything was changed, run
against a pristine clone on port 7871 while today's work went into a second
clone served on 7872: verify 82, lighting 29, hex 27, pro 25, ext 17, theme 16,
labels 8, brushes 8, guards 66, regress 135, regions 25, notes 36, clipboard
40, selection 43, prefabs 41, transform 52, hatch 32, print 29, players 31,
setedit 21, art 17, caverns 25, backups 21, frames 34, cartouche 39, refs 35,
dungeon 34, generate 27, props 37, trace 45, rivers 48, names 54, rooms 53 --
1,232 -- plus `battle` and `demo`.

**Review.** `node --check` on every module, extension and test,
`py_compile` on every Python file, the non-ASCII scan (only docstrings and UI
strings), a grep for any `markDirty()` without `scheduleAutosave()` (none),
and a check of every reader of `op.rings` and of generated ops for anything
that would misread a new kind of generated op (only `shapeMask`, which draws
it). A second reader went through today's new tool cold and reproduced one
real defect in it before it shipped, fixed below. One real defect in the
existing tree, found by the final test rounds rather than by reading:

- *`demo.mjs` drew on whatever map was open.* It never called `newMap`, so it
  painted on the map the editor reopened -- the last one saved -- and worked
  only while the suite before it happened to save a region or battle map. Once
  `hexpaint` (which saves a hex crawl to prove the round trip) ran before it,
  the first label never opened its dialog and the script died on a timeout.
  Reproduced on the pristine clone by saving a hex map and running `demo`;
  it now starts a region map of its own, and passes after a hex map.

**The feature: Hex paint.** Research: Hexographer, Hex Kit, Worldographer and
the hex-crawl plugins for Obsidian and Foundry all start a hex map by picking a
kind of country and clicking the hexes that are that kind. Cartograph's hex
crawl had a grid to snap to and measure across, and nothing to fill a hex with
but a round brush that never lands on a hex's edges. Elevation was weighed
again and is still a design rather than a day; the Room tool's next steps and
`registerExporter` are still open.

- **Hex paint** (`X`, after Room in the toolbar): click or drag to fill whole
  hexes with the picked texture; *Rings round it* 0-3 (1, 7, 19 or 37 hexes);
  *Fill alike hexes* floods the run joined to the clicked hex holding the same
  texture or none; *Clear hexes*. A drag walks `hex.line` between pointer
  events, so a quick drag misses no hex. The held drag previews the texture in
  the overlay on the layer's own lattice. Escape cancels a drag.
- `web/js/hexpaint.js`. **The rings are the only record**, as in the Room
  tool: one `stroke`/`shape: 'generated'` op per texture,
  `gen: {kind: 'hexes', grid: gridKey}`, one six-corner ring per hex (rounded
  to hundredths), filled even-odd by the existing `shapeMask` branch -- no
  renderer change. `readHexes` credits each ring to the hex its corners centre
  on, if that hex's centre is inside it. Each stroke reads, changes and derives
  the ops again where the first old one was, so brush paint over the hexes
  stays on top. One undo entry per stroke or fill, nothing pushed for no
  change.
- **Fills belong to the grid they were painted on** (`gen.grid`). Resize, turn
  or shift the grid and the old fills are left exactly as drawn; re-deriving
  them on the new grid would move every hex and drop those that no longer line
  up (the first draft did: ten rings left of the line). Clear on such a hex
  says why it does nothing.
- **Fills live on one layer** (`hexLayer`): the paint layer already holding
  this grid's fills, else the one the tool would draw on. The tool gained a
  `target()` that `toolTarget` asks first, so the banner names that layer.
  This was the reviewer's finding: with a second paint layer selected, Clear
  silently missed a hex that showed and Fill flooded 305 hexes over visible
  ones. `toolTarget`'s `target()` hook is additive; no extension API change,
  `API_VERSION` stays 1.
- Square grids and a locked layer are refused with a toast. Measured by the
  reviewer on the 44 x 30 preset: Fill on an empty map about 350 ms (almost
  all the layer rebuild), 1,373 rings, about 111 kB of JSON; the overlay about
  6 ms a frame with 775 hexes outlined.

Limits, said in the README: an eraser stroke laid after the fills stays on top
of a fill put back later (Clear is the way to take one off); hexes painted on an
old grid are not moved onto a new one. Written up, not changed: the hover
outline stays where the pointer left the canvas until it moves again (the Room
tool has the same shape); Fill treats hexes painted on an old grid as empty.

Found while testing and **not** chased: a stroke op pushed straight into
`layer.ops` by a test, with no rebuild, and then first drawn by the hex commit,
came out differently in its own box from every later rebuild of the same ops
(9,593 pixels). It did not reproduce from a script doing the same thing
outside the suite, nor with a real Terrain brush stroke, which is what the suite
now uses. No user route writes an op that way; noted in case it is the box
trap (section 12 of the hand-off) showing through somewhere else.

**Art version 11.** Three textures and eight symbols, per Anthony's note of
2026-10-06, for the hex crawl. Textures, all `land`: `badlands` (*Badlands*,
a new `_badlands` pattern: an fBm field quantised into seven terraces, each a
stratum of red or ochre, a dark scarp where a terrace drops to the next; the
ridged and banded recipes tried first read as corduroy and as wood grain),
`heath` (*Heather Moor*, a recipe: olive-brown ground under 620 purple
canopy blobs; 150 small ones did not read as purple) and `jungle` (*Jungle*, a
`_jungle` pattern: packed lit crowns in four greens with no ground showing,
and palms whose fronds break the round shapes up, which is what tells it from
the broadleaf forest). Stamps, new group `wilds` (in `VARIED`), side-on at the
mountains' scale: barrow, temple (standing or fallen), obelisk (carved or
glowing), monster lair, mesa, oasis, crater and wayside inn, with new
constants (`SAND SAND_DARK MESA MESA_LIGHT MESA_DARK PALM_LEAF BONE SHADOW`)
that shadow nothing. Old and new bakes at the same seed: all 321 old files
byte-identical; a pack baked at version 10 is rebaked on launch (348 assets).
Each texture tiled 2 x 2 and looked at, and a contact sheet of all 24 variants
(the barrow's hatching ran above its mound; fixed).

**Tests.** New suite `hexpaint.mjs`, 48 checks (`npm run hexpaint`). Checks
proved against broken code: with the drag no longer walking the hex line,
the line check fails; with new fills always appended, the paint-on-top check
fails (its first draft clicked a hex off the bottom of the map, committed
nothing and passed either way -- rewritten to require a step); with fills
re-derived onto a new grid, both grid checks fail; and on the code before the
review, all five checks for its fixes fail. Full rounds of all thirty-four
suites after the change: the first was green but for `demo` (above); with
`demo` fixed, two rounds back to back, identical and all green, 1,280 of 1,280
each time, plus `battle` and `demo`. Screenshots looked at: a hex crawl filled
with grassland, badlands, heather and jungle hexes with the eight wilds
symbols standing in them and a jungle drag previewing in two hexes; each new
texture tiled 2 x 2; and all 24 symbol variants on one sheet.

---

## 2026-10-14 -- rooms by the drag, the workshop art, and two things the review found

Anthony's working copy matched `origin/main` byte for byte across all 99
tracked files but the `.pyc`s and the two screenshots (every one staged and
compared). A feature day.

**Baseline: green.** Every suite passed before anything was changed, run
against a pristine clone on port 7871 while today's work went into a second
clone served on 7872: verify 82, lighting 29, hex 27, pro 25, ext 17, theme 16,
labels 8, brushes 8, guards 66, regress 135, regions 25, notes 36, clipboard
40, selection 43, prefabs 41, transform 52, hatch 32, print 29, players 31,
setedit 21, art 17, caverns 25, backups 21, frames 34, cartouche 39, refs 35,
dungeon 34, generate 27, props 37, trace 45, rivers 48, names 51 -- 1,176 --
plus `battle` and `demo`.

**Review.** `node --check` on every module, extension and test,
`py_compile` on every Python file, and the non-ASCII scan: clean. A second
reader went through yesterday's names end to end, reproducing each finding on
a running copy, and found the generator, the undo entries, the dialogs and the
chips (text only, never `innerHTML`) sound. Two real defects, each now caught
by a check in `names.mjs` that fails on the 2026-10-13 code:

- *A waiting name followed you to another map.* A name picked from the palette
  with nothing held waits for the next label -- in a module variable that
  nothing cleared, so opening or starting another map left it there, and the
  first label drawn on the new map opened with a name checked against the old
  map's names. The name is now kept with the map it was picked for, and
  `takePendingName()` gives nothing on any other.
- *More could offer a name it had just shown.* Each page is its own seeded
  draw and only the map's own names were avoided, so pages overlapped -- up to
  21 names in 48 over four pages for Southern regions. The chooser now
  remembers everything it has shown for the style and kind in hand and avoids
  that too. The check pins the dialog's random starting seed so it measures
  the same five pages every run (54 different names of 60 on the old code).

Written up, not changed: a waiting name is taken when the dialog opens, so
cancelling that dialog loses it; *Suggest a name* from the palette while
holding a path, a stamp or a wall treats it as holding nothing and switches to
the Label tool, where holding two things is refused; with the Region tool up the
toast still says "click the map to place it" and the dialog offers settlement
names; and the word filter checks the parts of a name, not the joined name (a
sweep of 300 seeds in every style and kind found nothing through it).

**The feature: the Room tool.** Research: Dungeon Scrawl's rectangle tool,
Dungeondraft's room tool and DungeonFog's all make a room from one drag -- floor
and wall together -- and merge rooms that touch. Cartograph had the dungeon
generator at one end and the Wall tool at the other: a room drawn by hand was
four clicks of wall and a separate Shape fill, and joining two meant cutting a
wall up by hand. Elevation was weighed again and is still a design rather
than a day; river names along the generated rivers and lakes are smaller and
still open; `registerExporter` still has nobody asking.

- **Room** (`O`, after Wall in the toolbar): drag a room, on the square grid
  whether snapping is on or not. Modes: *Add a room*, *Carve back to rock*, and
  *Put in a door* (Door, Secret door or Window), which lights the wall edge
  under the pointer and toggles a door there. *Shade the rock* darkens
  everything outside the rooms. The floor texture comes from the picker and is
  decoded through `requireAsset`, as every other route must.
- `web/js/rooms.js`. **The floor rings are the only record of which cells are
  rooms**: `readCells` tests each cell's centre against the room floor ops'
  rings (even-odd, the rule the renderer fills by), so there is no cell list
  beside the picture to drift from it -- the value-in-two-places trap designed
  out. Each drag reads the cells, changes a box of them, and derives
  everything again: one floor op per texture (`stroke`/`shape: 'generated'`,
  `gen: {kind: 'rooms'}`, the generator's own op shape and `floorRings`), the
  rock shade (`gen.kind 'rooms-shade'`), and the walls between room cells and
  the rest, merged into runs and tagged `gen: 'rooms'`. The new ops go where
  the old ones were in the paint layer, so paint laid over the rooms stays on
  top of them; a run that comes out where one already was keeps its old op and
  id.
- **Doors.** The tool's own doors are tagged too, and stay while the outline
  runs under them; any door, secret door or window on the outline -- the
  tool's or one drawn with the Wall tool -- leaves a gap in the wall. Walls and
  doors drawn by hand are otherwise never touched.
- **One step**: `commitRooms` swaps the two layers' op lists, invalidates the
  walls layer last so the relight sees the walls that are there now, and
  pushes nothing for a change to nothing. Reload is pixel-identical by
  construction -- the layers are rebuilt from their ops on every step.
- The tool's `snaps` is a getter: off in door mode, where a pointer snapped to
  a corner is equally near two edges. Hex maps, a locked or missing walls
  layer and a locked floor layer are refused with a toast.
- No extension API change; `API_VERSION` stays 1. No renderer change.

Limits, said in the README: a room's walls are derived, so a room wall deleted
by hand comes back on the next drag (put a door in it instead); there is no
open archway that is not a door; and two touching rooms always merge -- a wall
between them has to be drawn with the Wall tool, and is then kept.

**Art version 10.** Three textures and eight symbols, per Anthony's note of
2026-10-06, for the rooms: the workshops of a town. Textures, all `floor`:
`herringbone` (*Herringbone Parquet*: blocks two by one along x and along y,
stepping diagonally -- a lattice of (1,1) and (2,-2) that repeats every four
block widths, so the tile holds whole repeats and each block's tone is keyed
with the tile's repeats folded away), `hex-tiles` (*Hexagonal Tiles*: fired
clay in a pale mortar, the odd greyer tile; a regular hexagon will not repeat on
a square, so the rows are squeezed about one per cent to fit eight columns and
seven rows exactly) and `cinders` (*Smithy Cinders*: sooty earth, ash in the
low places, clinker, the odd ember; the first bake was grey clouds on black and
was reworked). Stamps, new group `workshop` (in `VARIED`): forge, workbench,
loom, spinning wheel, potter's wheel, grindstone, kiln and tanning frame, with
new constants (`COAL COAL_GLOW CLAY CLAY_LIGHT CLAY_DARK KILN_BRICK HIDE
HIDE_DARK LEATHER WOOL YARN`) that shadow nothing. Names checked against both
catalogues. Old and new bakes at the same seed: all 294 old files
byte-identical. Each texture tiled 2 x 2 and looked at, and a contact sheet of
all 24 variants (a pale warp vanished into the loom and the bellows had no
handle; both fixed).

**Tests.** New suite `rooms.mjs`, 53 checks (`npm run rooms`), and three more
in `names.mjs` (54). Checks proved against broken code: with the door gaps
removed three door checks fail; with the walls rebuilt without relighting, the
lamp check fails (the first draft lit the room after the walls were placed and
passed either way, so it was rewritten to put the lamp down first). Its
neighbour, "and undoing it lifts them", cannot fail on that mutant -- there is
never a shadow to lift -- and is kept for the undo route it covers. Two full rounds of all thirty-three suites back to
back, after the change: identical and all green, 1,232 of 1,232 each time,
plus `battle` and `demo`. Screenshots looked at: a dungeon of rooms in
three floors with two carved pillars, two doors and a room being dragged, and
the three new floors as rooms with the eight workshop symbols at their real
size against the grid.

---

## 2026-10-13 -- names for the map, the town art, and four things the review found

Anthony's working copy matched `origin/main` byte for byte across all 97
tracked files but the `.pyc`s (every one staged and compared). A feature day.

**Baseline: green.** Every suite passed before anything was changed, run
against a pristine clone on port 7871 while today's work went into a second
clone served on 7872: verify 82, lighting 29, hex 27, pro 25, ext 17, theme 16,
labels 8, brushes 8, guards 66, regress 135, regions 25, notes 36, clipboard
40, selection 43, prefabs 41, transform 52, hatch 32, print 29, players 31,
setedit 21, art 17, caverns 25, backups 21, frames 34, cartouche 39, refs 35,
dungeon 34, generate 27, props 37, trace 45, rivers 44 -- 1,121 -- plus
`battle`.

**Review.** `node --check` on every module, extension and test,
`py_compile` on every Python file, and the non-ASCII scan: clean. A second
reader went through yesterday's rivers end to end. Four real defects, each
now caught by a new check in `rivers.mjs` that was run against the unfixed
code and fails there:

- *Land to the bottom edge read as sea.* `landGrid` drew a source rectangle
  running past the mask whenever the map is not a whole number of cells
  (2048 x 1536 at 7 px is 219.4 rows), and Chromium left that whole last row
  empty -- worse than the partial coverage the reviewer predicted. Land
  running off the frame got a false coast and rivers ran out of the map into
  it. The mask is now copied onto a canvas exactly the grid's size, its last
  row and column of pixels stretched over the overhang, before it is sampled.
- *A map that is land from edge to edge never got rivers.* The flood already
  started from the frame when there is no sea, but a mouth had to be beside
  sea, so there were none. Frame cells are now mouths on such a map, the
  river leaves by the nearest side, and the distance field is measured from
  the frame rather than from nothing.
- *A river could be wider than "Width at the mouth".* Widths were scaled
  against the first river chosen, which the seeded nudge does not guarantee
  is the biggest; the old code drew 24 px for a 20 px setting. Scaled against
  the largest main river now.
- *A hidden Paths layer was drawn on out of sight,* with a toast saying the
  rivers had been made, and the first Paths or Landmass layer was used even
  when another was selected or the first was locked or empty. It now takes
  the layer the Path tool would, and refuses a hidden one by `layerVisible()`.

Also fixed: the dialog's preview scaled the rivers by the width alone, so on a
long thin map they sat in the top third of a stretched picture. Written up,
not changed: the "do not hug" margin between tributaries is not cleared between
river systems, so a later system's tributaries also keep off earlier ones --
harmless, and the per-system margin mostly covers it already.

**The feature: names.** Research: Azgaar's generator names everything it makes
from name bases built on real-language word lists, one per culture; Inkarnate
and Wonderdraft have nothing, and their users keep a name-generator website
open in another tab -- which Cartograph cannot assume, being offline by
promise. Every map is mostly names, and the empty label dialog is where a
session stalls. Elevation was considered again and is still a design rather
than a day; lakes and river names along the rivers are smaller and still open.

- `web/js/names.js`, pure but for the chooser: six styles written by hand for
  this file (*Common*, *Northern*, *Fair*, *Deep*, *Southern*, *Imperial*,
  plus *Mixed*), each a few dozen word parts -- a feel, not a real language, so
  nothing in it is a list of real places whose provenance would have to be
  trusted -- and seven kinds of feature with the patterns a cartographer uses
  ("Isle of X", "the X Wood", "Kingdom of X"), plus a few per style ("X
  Brook", "Xfjord", "Mons X"). Seams are glued by `join` so no three vowels
  run and no doubled a, i or u; a stem that met itself ("Kharkhar") or holds a
  fragment from a short filter list is dropped. `suggestNames({seed, style,
  kind, count, avoid})` is deterministic.
- The Label and Region dialogs carry the chooser under the text box: twelve
  chips, a style menu (remembered in `settings.tools.names.style`), a kind menu
  that starts from the label's style (water asks for a sea), and More. A chip
  fills the box and does not place anything, so a suggestion can be edited.
  Names already on the map are not offered.
- *Suggest a name...* in the Selected panel for a held label or region renames
  it through `editObject`, so it is the same one history step typing would
  make. The palette has the same command; with nothing held, the name waits
  for the next label (`setPendingName` / `takePendingName`, taken once).
- `closeModal(value)` added to `util.js` (additive) so a dialog can be
  settled from a click in its body. No extension API change; `API_VERSION`
  stays 1.

**Art version 9.** Roofs and the town square, per Anthony's note of
2026-10-06. Textures, in a new group `roof`: `thatch` (reed courses with lit
tops and overhanging lips, moss in the shade), `slate-roof` (staggered slates,
the odd paler replacement, lichen rosettes), `pantiles` (S-curved clay tiles
with scalloped lips, lichen in the troughs). Thatch and pantiles start their
courses and tiles half a step in, so the seam falls mid-tile; the first bake of
each failed the seam check by a few per cent and was moved rather than the
check loosened. Stamps, new group `town` (in `VARIED`): fountain, wayside
shrine, gallows, banner, chicken coop, stocks, notice board and street lamp.
A new colour constant first shadowed the underground set's `FLAME` and changed
fifteen of their files; caught by the byte comparison, renamed `LAMPLIGHT`.
Old and new bakes at the same seed: all 267 old files byte-identical. Each
texture tiled 2 x 2 and looked at, and a contact sheet of all 24 variants.

**Tests.** New suite `names.mjs`, 51 checks (`npm run names`), and four more
in `rivers.mjs` (48). Two full rounds of all
thirty-two suites back to back, after the change: identical and all green,
1,176 of 1,176 each time, plus `battle`. Screenshots looked at: the
Label dialog with the Fair suggestions over a generated island, and the eight
town symbols on a battle map at their real size against the grid.

---

## 2026-10-12 -- rivers from a seed, the river art, and three things the review found

Anthony's working copy matched `origin/main` byte for byte across all 97
tracked files but the `.pyc`s (every one staged and compared). A feature day.

**Baseline: green.** Every suite passed before anything was changed, run
against a pristine clone on its own port (7872) while today's work went into
the working tree: verify 82, lighting 29, hex 27, pro 25, ext 17, theme 16,
labels 8, brushes 8, regions 25, notes 36, generate 27, dungeon 34, props 37,
guards 66, regress 135, clipboard 40, selection 43, prefabs 41, transform 52,
hatch 32, print 29, players 31, setedit 21, art 17, caverns 25, backups 21,
frames 34, cartouche 39, refs 35, trace 42 -- 1,074 -- plus `battle`.

**Review.** `node --check` on every module, extension and test,
`py_compile` on every Python file, and the non-ASCII scan: clean. A second
reader went through yesterday's trace images end to end (the server's layer
endpoint and sweep, `saveTraces`, the backup borrowing, every export) and found
the server side and the exports sound and three real defects on the client,
all of the value-in-two-places kind. Each was reproduced by a new check in
`trace.mjs` that fails on the old code and passes on the new:

- *Delete the open map, then save it.* The Projects tab cleared `app.slug` but
  not what `trace.js` remembered was on disk, and a save under the same name
  makes the same slug -- so every picture looked "already written" and none
  was. Reopened, the map said its picture was missing, and the only copy had
  been in memory. The delete now calls `traceOpened(doc, null)`.
- *A restored backup showed the wrong picture, stretched.* A backup holds a
  picture's size and name, not the picture, and borrows the file from the old
  folder -- which may since have been replaced by another picture. It was drawn
  at the backup's size and the first save copied it in as the right one. A
  borrowed picture whose size is not the size the document records is now
  `missing`, and the panel offers to choose it again.
- *A save made while a picture was still loading skipped it for good.* The
  save cleared the dirty flag and moved a restored map into its own folder
  without the picture, and nothing wrote it later. `drawTrace` keeps the load
  as a promise and `saveTraces` waits for it.

Written up, not changed: a map reopened while its own save is still writing a
picture can read a 404 and show the picture as missing until it is opened
again. Nothing is lost, and the window is a few hundred milliseconds.

**The feature: rivers from a seed.** Research: Azgaar's generator runs rivers
downhill over its height map, while Wonderdraft, Inkarnate and Dungeondraft
leave them to the hand as far as their documentation shows; Cartograph had
seeded land since 2026-09-25 and nothing to put on it but what you drew.
Elevation is still too large for a day, so the height is made up: the
distance from the sea (a two-pass chamfer over the Landmass mask sampled to a
grid of a few hundred cells), roughened by seeded noise scaled to the land's
own depth. A priority flood outward from the coast (Barnes et al., 2014) gives
every land cell a way down that ends at the sea -- no river stalls in a hollow
of the noise -- and the order cells came out in is the order to add the
drainage in. The biggest basins, with a seeded nudge and a minimum spacing
between mouths, become the rivers, each traced upstream along its largest
stream; tributaries are streams carrying enough of the river's water, two
levels deep at most.

- **Generate rivers…** in the Path panel and the palette: seed and re-roll,
  Rivers (1-12), Tributaries, Meander, Width at the mouth, Colour, and
  *Rivers generated before: Replace them / Keep them*, with a preview.
- What lands in the document is ordinary river paths with `gen: 'rivers'`,
  never the height field, for the reason generated land keeps its rings: the
  map must reopen pixel-identical even after this file changes how a seed is
  drawn. Generating again replaces only tagged rivers; a road drawn by hand is
  never touched, and a river copied and pasted loses the tag (`clipboard.js`
  already strips `gen`) and is kept. One undo entry.
- Rivers are written source first, so the renderer's widening runs the right
  way, and the main stem ends on the line between the last land cell and the
  sea, so it meets the coast's ink rather than stopping short of it.
- Rivers draining opposite sides of a ridge rose a cell apart and read as one
  river crossing the land; each system now claims a margin round its water
  (4% of the long side) that other systems' sources stop at, and a tributary
  may not hug its parent or a sibling once clear of its junction. The check
  for this uses a synthetic thin island and fails without the margin (23 px
  against 48).
- `fbm` is exported from `generate.js` (additive); `rivers.js` is otherwise
  self-contained. No extension API change; `API_VERSION` stays 1.

Rejected today: elevation proper (still a design, not a day); rivers that
follow the land when it is edited later (they are paths, deliberately; generate
again); lakes as their own feature (a carved bay inland already is one, and
rivers end in it); and `registerExporter` (still nobody asking). Known limit:
the grid is sampled from the mask by the browser's own downscaler, so the same
seed may draw slightly different rivers in another browser -- the map stores
the rivers, so a saved map is unaffected.

**Art version 8.** Three textures and eight symbols, per Anthony's note of
2026-10-06, for the river. Textures: `riverbed` (water, *Stony Riverbed*:
pebbles laid largest first and then washed over by the water's own colour, with
soft bands of moving light at whole-number wave counts), `mudflat` (land: wet
mud, pools holding a little sky, creeks that are random walks on the torus so
they cross the seam), `reed-bed` (land: dark water between stands of reeds,
blades fanning from a root with seed heads, leaning with the wind). Stamps, new
group `river` (in `VARIED`, three variants each): waterfall, watermill,
stepping stones, lily pads, rapids, rope ferry, weir (stone or timber,
sometimes a sluice) and fish trap (one to three wicker cones, sometimes an
eel). Names checked against both catalogues. Old and new bakes at the same
seed: all 240 old files byte-identical. Each texture tiled 2 x 2 and looked at
(the first riverbed was polka dots on blue, the first mudflat's creeks were
hair and its reed bed tufts on a marsh; all three were reworked), and a
contact sheet of all 24 variants (the stepping stones' wakes read as stalks and
were turned into ripples).

**Tests.** New suite `rivers.mjs`, 44 checks (`npm run rivers`), and three
more in `trace.mjs` (45). Two full rounds of all thirty-one suites back to back:
identical and all green, 1,121 of 1,121
each time, plus `battle`. Screenshots looked at: an island with ten generated rivers and their
tributaries in the editor, the dialog's preview, and the eight river symbols
on a battle map at their real size against the grid.

---

## 2026-10-11 -- trace images, and the farm art

Anthony's working copy matched `origin/main` byte for byte across all 95
tracked files but the `.pyc`s (every file staged and compared; the `.pyc`s
left out, as `.gitignore` says they should be). A feature day.

**Baseline: green.** Every suite passed before anything was changed, run
against a pristine clone on its own port while today's work went into the
working tree (the first attempt ran against the working tree and was
restarted once edits began landing -- the trap the 2026-10-09 entry names):
verify 82, lighting 29, hex 27, pro 25, ext 17, theme 16, labels 8, brushes 8,
regions 25, notes 36, generate 27, dungeon 34, props 37, guards 66, regress
135, clipboard 40, selection 43, prefabs 41, transform 52, hatch 32, print 29,
players 31, setedit 21, art 17, caverns 25, backups 21, frames 34, cartouche
39, refs 35, plus `battle`. (The scheduled prompt still lists eight suites and
the counts of 2026-09-21; these are the real ones.) In the scheduled run's
container Playwright needs `CG_CHROME=/opt/pw-browsers/chromium`.

**Review.** `node --check` passed on every module, extension and test,
`py_compile` on every Python file, and the non-ASCII scan found nothing outside
comments and UI strings. A second reader went through `print.js`, `pdf.js`,
`transform.js`, the players' copy in `render.js` and the export dialog (page
tiling, the mm/DPI arithmetic, PDF byte offsets, the players' cache keys, the
transform undo's deep copies, every visibility read) and found them sound. One
small thing fixed: `transform.js` decided for itself what a cone light is
(`cone < 360`) where `light.isCone` also requires `cone > 0`, so a light
hand-edited to `cone: 0` -- drawn round -- had its angle turned and the turn
counted as a change. It calls `isCone` now; the one definition of a cone is in
`light.js`. Unreachable from the panel (its Spread starts at 15), so no check
was added for it. Written up, not changed: in the players' copy a room reached
only by a secret door, and not touching the rock, is hatched as rock, because
the hatching parity is worked out from walls with the secret doors already
turned into walls. That arguably hides the room, which is what a players' copy
is for -- a design call.

**The feature: trace images.** Research: tracing a sketch is a standing
request against Dungeon Alchemist, asked about on the Campaign Cartographer
forum, and a reference overlay is asked for in World Machine; Wonderdraft and
Dungeondraft users trace by importing a picture as a layer. Most maps start on
paper, and Cartograph had no way to put the paper under the pen. The server
has had a slot for a layer's own pixels all along (`PUT
/api/projects/<map>/layer/<id>`, `layers/<id>.png`, kept by the save's sweep
while the layer exists) and nothing in the editor used it; this is the first
thing that does.

- A new layer kind, `trace` (*Trace image* in the New layer dialog and *Add a
  trace image to draw over* in the palette), put on top of the stack under the
  note pins at 50% opacity. *Choose a picture...* loads a PNG, JPEG, WebP, GIF
  or BMP; *Size* (`zoom`), *Across* and *Down* (`offsetX`, `offsetY`, shares of
  the map's size, so resizing the canvas keeps it in place) and *Fit to the
  map* line it up. Every change is one undo entry, and a change to nothing is
  none. The panel says Blend set to Multiply drops a scan's paper out.
- **Never in the map's output.** `flatten()` gained `trace` (default false),
  so every export, print sheet, players' copy, Universal VTT image and
  thumbnail leaves it out without each caller having to know.
- **The picture is a file, the document holds its size and name.**
  `web/js/trace.js` re-encodes whatever was chosen as a PNG, capped at 4096 on
  the long side, and draws the PNG *decoded again*, not the canvas it came
  from -- a canvas holds premultiplied alpha and the file does not, so drawing
  the canvas would make the screen and the reopened map disagree (invariant
  (a)). The decoded picture is kept in a WeakMap keyed on the very
  `layer.image` object the document holds, so undo, which swaps the object,
  brings its picture with it.
- **The document and the folder are saved separately, which is the
  value-in-two-places trap.** `saveTraces` runs after `project.json` is
  written: it knows which picture each layer's file holds, forgets the files
  the save has just swept (layers not in the document), and writes any layer
  whose picture is not the one on disk. So *delete the layer, save, undo,
  save* writes the picture back, and *replace the picture, save, undo, save*
  leaves the first one in the folder. Both were proved to matter by breaking
  the code on purpose: without the forgetting, the first fails; comparing by
  layer id instead of by picture, the second fails (a check reading the file
  itself was added after the first draft of the suite let that mutant through
  on a screen-only comparison).
- **A restored backup** has no folder of its own, and a backup holds no
  pictures. `traceBorrow` points it at the folder of the map it was taken from
  (`restoreBackup` reads the backup's slug before deleting it), and its first
  save writes the picture into its own folder. Without that the panel said
  "Reading the picture..." for ever. A map naming a picture whose file has gone
  says so in the panel and offers to choose it again.
- No extension API change and `API_VERSION` stays 1; the new module reaches
  nothing through `api.render`. `trace` joins the built-in kinds an extension
  may not register.

Rejected today: `registerExporter` (still a no-op, still nobody asking);
elevation (too large for a day); a rotation control for the trace (a scan is
nearly always square to the page; it can come later if anyone asks); storing
the picture inline in `project.json` as a data URL (it would make every
autosave and every backup megabytes, against the "a map is kilobytes" rule).
Left: backups do not carry the picture, so a backup of a map whose folder has
since been deleted restores without it -- said in the panel and the README.

**Art version 7.** Three textures and eight symbols, per Anthony's note of
2026-10-06, all for the farm. Textures: `vineyard` (land: rows of vines over
bare earth, a whole number of rows to the tile, posts at a spacing that divides
it, a bunch of grapes here and there), `wheat-field` (land, *Wheat Field*:
wind-combed bands at whole-number wave counts, a dense stubble of stalks
leaning one way with pale ears, the odd poppy) and `packed-earth` (floor: brown
clay worn darker where feet go, small stones trodden in, wisps of straw).
Stamps, new group `farm` (in `VARIED`, three variants each): fence (sometimes
with a field gate or a rail down), scarecrow (sometimes with a crow that is
not fooled), beehives (one to three skeps, a bench under two or more), trough
(wood or stone), wheelbarrow (earth, stones, turnips or empty), vegetable
patch (cabbages, carrots or pumpkins), grain sacks and a millstone. Every new
name was checked against both catalogues (the 2026-10-10 trap). Old and new
bakes at the same seed: all 213 old files byte-identical. Each texture tiled
2 x 2 and looked at (the first wheat read as sand with hairs; the bands and
stalks were strengthened), and a contact sheet of all 24 stamp variants looked
at (the first gate swung out of its box; it is a closed field gate now).

**Tests.** New suite `trace.mjs`, 42 checks (`npm run trace`); every check
named above as proving something was run against code broken on purpose and
failed there. Two full rounds of all thirty suites back to back, identical and
all green: 1,074 of 1,074 each time, plus `battle`. Screenshots looked at: a
hand-drawn island sketch traced under a landmass stroke, and the eight farm
symbols on a battle map at their real size against the grid.

## 2026-10-10 -- grid references on the frame, and the coast art

Anthony's working copy matched `origin/main` byte for byte across all 94
tracked files but the `.pyc`s (staged and compared with line endings
normalised; the `.pyc`s left out, as `.gitignore` says they should be). A
feature day.

**Baseline: green.** Every suite passed before anything was changed, run
against an untouched clone while today's work went into a second one: verify
82, lighting 29, hex 27, pro 25, ext 17, theme 16, labels 8, brushes 8, regions
25, notes 36, generate 27, dungeon 34, props 37, guards 66, regress 135,
clipboard 40, selection 43, prefabs 41, transform 52, hatch 32, print 29,
players 31, setedit 21, art 17, caverns 25, backups 21, frames 34, cartouche
39, plus `battle`. (The counts in the scheduled prompt are still a day or two
stale -- pro 24 and ext 16 there; these are the real ones.)

**Review.** `node --check` passed on every module and test, `py_compile` on
every Python file, and the non-ASCII scan found nothing outside comments and
UI strings. Read again: yesterday's cartouche end to end (`cartoucheBox`,
`drawCartouche`, the rename handler and every other writer of `doc.name` --
the restore in `tabs.js` renames before it opens, so a rebuild follows; no
route was missed), the grid panel's `regrid`, and every bare `markDirty()` (all
four are followed by `scheduleAutosave()` a line later). Nothing new found,
and nothing changed on the strength of reading alone. One trap of the run's own
making, caught by the new suite rather than by eye: the first draft of the
coral-reef texture was called `reef`, and so was the new reef symbol, and the
two collided on the asset id `starter/reef` -- the loose-pack id collision the
hand-off already lists, reached from inside the starter pack. The texture is
`coral-reef`. A new art name wants checking against both catalogues.

**The feature: grid references on the frame.** Research: Azgaar's generator
grew a grid-numbering mode, Dungeon Alchemist's users ask for lettered squares,
and the atlas plates the frame styles imitate are lettered round the neatline;
yesterday's entry named "coordinate ticks on the atlas band" as the next slice
of frames. Under *Grid references* in the frame's properties:

- `refs` is one of `FRAME_REFS` -- `none` (the default, so a frame saved
  before today draws exactly as it did; checked), `sheet` (the map divided into
  `refCols` columns, 2-26, and as near-square rows as fit) or `grid` (the map's
  own squares or hexes). Both fields go through `frameValue`.
- **Read from the grid at draw time, never copied.** `frameRefs(layer, doc)`
  is the one layout, used by the renderer, the panel and the tests. The route
  that must redraw is any rebuild of the grid layer, so it is in
  `invalidate()` itself -- the one place the panel's `regrid`, and an
  extension's `api.invalidate`, both pass through -- rather than in the panel.
  Checked: with that hook taken out, two checks fail (the frame on screen no
  longer matches a fresh draw, and the reload is no longer pixel-identical).
- **A reference is the grid's own index**, column 0 being the one that reaches
  in from the left edge, so widening the frame never renames a square already
  written in someone's notes. The cost is that the first lettered column on a
  battle map is B or C, the squares under the frame keeping their letters; the
  README says so. Hex maps use the offset coordinates the hex-coordinates
  extension prints (columns read along row 0, rows along column 0).
- Drawn on a strip of the frame's ground inside the band, ruled off from the
  map, with a tick at every division and plain squares where the strips meet;
  a label that would run into a corner square is left off. The first
  screenshot, before the strip, had the column and row labels set on top of
  each other in every corner -- invisible in the source, obvious in the
  picture. A grid too fine to letter every square gets every 2nd, 5th or 10th.
  A map with no grid falls back to dividing the sheet, and the panel says so.
- Each change is one undo entry through the frame's existing `set`. No
  extension API change: the new exports (`FRAME_REFS`, `frameRefs`,
  `refLetters`, `frameFollowsGrid`) reach extensions through `api.render` as
  everything in the module does. `API_VERSION` stays 1.

Rejected: editing the origin of the lettering (A1 at the first visible square)
-- it would make references change when the frame does, which is the thing the
design avoids; `registerExporter` (still a no-op, still nobody asking);
elevation (too large for a day).

**Art version 6.** Three textures and eight symbols, per Anthony's note of
2026-10-06, all for the coast. Textures: `mosaic` (floor: tesserae with a
grout gap and a lit top edge, laid in nested lozenges crossed by gold lines,
the motif a whole number of times across the tile), `shingle` (land, *Shingle
Beach*: a bed of grit and rounded pebbles laid largest first, each lit from the
north-west over its own shadow) and `coral-reef` (water: sand under clear
turquoise, and clusters of lumpy coral heads, one colour to a head). Stamps,
new group `coast` (in `VARIED`, three variants each): rowing boat (oars
shipped or out), jetty, anchor (with a chain some of the time), fishing net,
buoy, reef, sea cliff and shipwreck. Old and new bakes at the same seed: all
186 old files byte-identical; every texture renders at 16, 32 and 256 px.
Each texture tiled 2 x 2 and looked at (the first shingle shaded stripes into
its own pebbles -- the shadow pass now goes down whole before the stone -- and
the first reef read as bubbles, then as a political map, before it read as
coral); a contact sheet of all 24 stamp variants looked at (an anchor chain ran
out of its box).

**Tests.** New suite `refs.mjs`, 35 checks (`npm run refs`). Two full rounds
of all twenty-nine suites back to back, identical and all green: 1,032 of
1,032 each time, plus `battle`. Screenshots looked at: a 40 x 30 battle map
lettered from its grid, a hex map lettered by its columns, and a region map
with a divided sheet under an ornate cartouche.

## 2026-10-09 -- a title cartouche on the frame, and the camp art

Anthony's working copy matched `origin/main` byte for byte across all 93
tracked files but the `.pyc`s (staged and compared with line endings
normalised; the `.pyc`s by size). A feature day.

**Baseline: green.** Every suite passed before anything was changed: verify
82, lighting 29, hex 27, pro 25, ext 17, theme 16, labels 8, brushes 8, regions
25, notes 36, generate 27, dungeon 34, props 37, guards 66, regress 135,
clipboard 40, selection 43, prefabs 41, transform 52, hatch 32, print 29,
players 31, setedit 21, art 17, caverns 25, backups 21, frames 34, plus
`battle`. (The counts in the scheduled prompt -- pro 24, ext 16 -- are a day
or two stale; these are the real ones.) The second half of the baseline ran
against a pristine checkout of `HEAD` on its own port, because this run's first
edits landed while the first half was still running against the working tree.
`guards.mjs` has to be run from the folder the server under test is serving --
it writes its malformed files beside itself -- and failed with `ENOENT` the
one time it was not; noted for the next run.

**Review.** `node --check` passed on every module and test; the non-ASCII scan
of the day's diff found nothing. Read again: yesterday's frame code end to end
(`frameValue`, `frameBand`, `frameSides`, the five drawers, `renderFrame`,
`addFrame` and its undo, `renderFrameProps`), the extension host's new
built-in-kind guard, and the Ctrl-key handler in `main.js`. Nothing new found;
the frame's only randomness is still the fixed `rng(0x5713)`, every panel
change is one entry, and `flatten({ paper: false })` leaves it off. Written up
again rather than changed: Ctrl+S/E/P/N still act while a dialog is up (the
dialog is settled as cancelled by `modal()`, so nothing is lost; whether Ctrl+S
should save behind a dialog is a design call), and the items on yesterday's
list. One trap of the run's own making: `node --check` does not catch a second
top-level `function roundRect` in a module -- the browser refuses the whole
module at load. The editor would not boot; the first test run said so in
thirty seconds. A helper name new to `render.js` wants a grep first.

**The feature: a title cartouche.** Research: cartouches, banners and compass
roses are sold together as asset packs for Wonderdraft and Inkarnate, and the
title plate is the one of the three Cartograph lacked (there is a compass rose
stamp; there are frames since yesterday). Yesterday's entry named it as the
natural second slice of frames. It lives **on the frame layer**, not as a
label, because it is laid out from the frame and dressed in its style:

- `cartouche` is one of `CARTOUCHE_PLACES` -- `none` (the default, so a frame
  saved yesterday draws exactly as it did; checked), `top` and `bottom`
  (centred, straddling the band, a quarter of the plate outside its middle
  line), and the four corners (just inside the band). `title`, `subtitle` and
  `titleSize` (0.5-2) beside it, all through `frameValue`, so a hand-edited
  file is held to sense (80 characters, a known place).
- **With no title of its own the plate shows the map's name**, read at draw
  time by `cartoucheText` and never copied into the layer -- the
  value-in-two-places class designed out. What that leaves is one route that
  must redraw: the project-name field in `main.js` invalidates every frame
  `frameFollowsName` names, and re-renders the panel so the title field's
  placeholder follows. Opening, restoring and new maps rebuild every layer
  anyway. The suite checks that after a rename the canvas on screen is exactly
  what a fresh `rebuildLayer` draws.
- `cartoucheBox(layer, doc)` is the one layout, used by the renderer and
  exported for the tests. A title too wide for its room (80% of the map across
  the top or bottom, 44% in a corner, so two corners cannot meet) is set smaller
  rather than allowed off the map. The ornate plate's ribbon ends stand past its
  sides, so a corner plate in that style is moved in by their width.
- Five dresses, one per frame style: plain double rule, atlas (corner blocks),
  ornate (a swallow-tailed ribbon scroll with lozenges), rope (a corded rounded
  edge) and stone (a bevelled tablet lit from the north-west). Lettering is
  `LABEL_STYLES.title` with `drawSpaced`, as the Label tool's titles are.
- Panel: *Title cartouche* under the frame's settings, fields carrying
  `data-frame="cartouche|title|subtitle|titleSize"`, each change one undo entry
  through the existing `set`. A blank or all-space title is stored as no title,
  so it goes back to following the name rather than drawing an empty plate.
- The first screenshot showed the ornate scroll's tails drawn inwards, hidden
  behind the plate (a sign error in the side vector); fixed and looked at again.

Rejected: coordinate ticks on the atlas band (useful, but wants the grid's
lattice and a decision about hex grids -- another day); `registerExporter`
(still a no-op, still nobody asking); elevation (as before, too large for a
day).

**Art version 5.** Three textures and eight symbols, per Anthony's note of
2026-10-06. Textures: `sandstone` (`_ashlar`: courses of uneven height whose
shares sum to the tile, long blocks, the stone's bedding a sine at a whole
number of periods in each block's own phase), `straw` (`_straw`: a shadowed bed
and 1,400 strands, most lying one way as forked straw does, each with a lit and
a dark side; group `floor`) and `ice` (`_ice`: clear dark patches in white ice,
and forking cracks with a pale lip and a dark underside; group `land`, label
*Frozen Lake*). A wrapping one-pixel `_line` helper in `terrain.py` serves the
last two. Stamps, new group `camp` (in `VARIED`, three variants each): tent (a
ridge tent with guy ropes, or a bell tent a third of the time), market stall
(striped awning over a counter of fruit, cloth or pots), signpost (two to four
arms), weapon rack (spears, swords and axes across two rails), bedroll (laid
out, or rolled with a pack), haystack, cart (shafts, wheels edge-on, sacks or
barrels or empty) and woodpile. Old and new bakes at the same seed: all 159 old
files byte-identical. Each texture tiled 2 x 2 and looked at; a contact sheet
of all 24 stamp variants looked at, which caught a two-armed signpost whose arms
lay straight across each other and read as one plank (a pair is now set 80 to
140 degrees apart). The first full round caught the worse one: `art.mjs` bakes
a pack at a 32-px tile, and `_ashlar`'s rejection loop asked for blocks longer
than a 32-px tile can hold three of -- it never finished, and on a real
`config.json` with a small `tileSize` the launch would never have finished
either. The rule is now held to what the tile allows, with a bounded number of
tries and evenly spaced joints after that; every size from 16 to 512 checked.

**Tests.** New suite `cartouche.mjs`, 39 checks (`npm run cartouche`). Two
full rounds of all twenty-eight suites back to back, identical and all green:
997 of 997 each time, plus `battle`. The rename checks were run once with the
`main.js` handler taken out, and all three failed, as they should.

## 2026-10-08 -- map frames, the fittings art, and a guard on layer kinds

Anthony's working copy matched `origin/main` byte for byte across the 90
tracked text files (the screenshots and the tracked `.pyc` files by size). A
feature day.

**Baseline: green.** Every suite passed against the clone before anything was
changed: verify 82, lighting 29, hex 27, pro 25, ext 17, theme 16, labels 8,
brushes 8, regions 25, notes 36, generate 27, dungeon 34, props 37, guards 66,
regress 135, clipboard 40, selection 43, prefabs 41, transform 52, hatch 32,
print 29, players 31, setedit 21, art 17, caverns 25, plus `battle`. `backups`
went 20/21 in that pass only because it ran while this run was mid-edit on
`extensions.js` (a `ReferenceError` from the half-written guard below); it
passes in both final rounds.

**Review.** `node --check` passed on every module; the non-ASCII scan found
nothing outside comments, docstrings and UI strings. Read again: the backups
module and `confirmDiscard` (yesterday's newest code), the frame's path
through `compositeAll`, `flatten`, the players' copy and printing, and the
extension host. One thing fixed, two written up:

- *An extension could register a layer kind with a built-in id* (`paper`,
  `walls`, now `frame`). `registerLayerKind` overwrote `LAYER_KINDS[id]`, the
  switch in `rebuildLayer` still drew the built-in, the panel showed the
  extension's label, and unloading the extension then deleted the built-in's
  entry outright -- after which `kindOf` fell back to a stand-in for every
  paper layer. It now throws for any id the program owns (taken as a set
  before any extension runs), and EXTENSIONS.md says so. Additive: no shipped
  extension used a built-in id, and `API_VERSION` stays 1.
- *Written up:* a crash between `mkstemp` and the link in `backups.write`
  leaves a `.backup-*.tmp` in `backups/` that nothing removes. Harmless (the
  listing ignores it) and rare; not changed.
- *Written up, again:* the `.pyc` files are still tracked; README's count for
  `guards.mjs` said 63 where it is 66 (fixed).

**The feature: map frames.** Research: Wonderdraft and Inkarnate both make
much of decorative borders, and frames and cartouches are sold as asset packs
in their own right. Cartograph's only border was the paper layer's double
rule, drawn at the paper's 42% Multiply -- so a light colour in it vanishes
and a dark one goes grey. A frame is now a layer kind of its own, `frame`,
added from the Layers panel's **+** or *Add a frame round the map* in the
palette, one per map, placed on top of everything but the note pins:

- Five styles, all drawn in code: **atlas bars** (the graduated survey-sheet
  border, each side divided into a whole number of blocks so the run ends at
  the corner square), **double rule**, **ornate corners** (beads, a lozenge
  mid-side, a boss in each corner), **rope** (strands clipped to the band) and
  **stone blocks** (uneven dressed blocks from a fixed seed, so a reloaded map
  draws the same frame).
- Width, margin, *Fill the margin* (the mat, so the land stops at the frame),
  ink and ground colour. Measured from the short side of the map, so a resize
  keeps the proportions. Every change is one undo entry holding the one field
  it touched, as the walls' hatching does; adding the frame is one too.
- `render.frameValue` defaults and clamps every field, so a hand-edited file
  cannot ask for a band wider than the map; `frameBand` is exported for the
  tests. `flatten({ paper: false })` leaves frames off along with the paper,
  so the Export dialog's *Include the paper and border* governs both -- which
  matters for a battle map going to a VTT, where a frame covers the outer
  squares.
- The first screenshot caught the right-hand side of every style drawn one
  band-width inside the frame (its start point was the band's inner edge, not
  its outer). Invisible in the source, obvious in the picture.

Rejected: a title cartouche (wants text layout inside a decorated box --
a natural second slice, not finished today); elevation and contour shading
(a large change to the land pipeline for one day); `registerExporter` (still
a no-op, but nobody is asking).

**Art version 4.** Three floors and eight fittings, per Anthony's note of
2026-10-06. Floors: `brick` (running bond, eight courses of four, every other
course half a brick over), `carpet` (a lozenge lattice in gold thread on x + y
and x - y at a whole number of repeats, medallions, weave and worn pile) and
`marble` (a pale and dark chequer veined by one ridged field across the whole
tile). Stamps, new group `fittings`, three variants each: door (in its frame
across a one-square gap, swung open), portcullis, trapdoor (open with a ladder
in a third of variants), wall torch (against the top of its box), statue,
anvil, cauldron and chair. Old and new bakes at the same seed and size: all
132 old files byte-identical. Checked in `test/frames.mjs` alongside the
frame.

**Tests.** New suite `frames.mjs`, 34 checks. Two full rounds of all
twenty-seven suites back to back, identical and all green: 958 of 958 each
time, plus `battle`.

## 2026-10-07 -- caverns, the underground art, and five things the review found

Anthony's working copy matched `origin/main` byte for byte across the 87
tracked text files, and the two screenshots by size. (The one difference on
first compare was this run's own `npm install` bumping Playwright in the
clone's `package.json`, put back before anything else.) A feature day.

**Baseline: green.** 872 of 872, plus `battle`, against the working tree.

**Review.** Two readers, reading only, each reproducing on its own clone and
port: one on the renderer, lighting, printing, transforms, the generators and
the art pipeline; one on the server and the front-end state. `node --check`
passed on every module and the non-ASCII scan found nothing outside comments,
docstrings and UI strings. The Origin and Host checks are in place, every early
return in `_handle` goes through `_refuse`, every client path through
`safe.py`. Five findings fixed, each with a check in `regress.mjs` (129 -> 135;
all five fail against a pristine clone, the sixth -- *and reloads at that
width* -- is kept as the precondition of the one before it and passes there):

- *A pen held at one pressure painted at the full brush width.* `endPaint`
  drops a uniform `widths` array and left `op.size` at the slider, so a stylus
  at a steady 0.3 asking for 44 px drew 120 px, live and committed. The size
  now becomes that width when the array goes (and `livePaintOp` does the same
  for the preview). The width never exceeds `op.size`, so this only narrows the
  stroke and every box measured from it. Mouse strokes are unchanged.
- *Rescan left the open map unable to redraw its own textures.* It emptied the
  decoded images and decoded nothing again; the screen survived until the next
  rebuild of any layer drew the terrain flat grey. Written up on 2026-09-22 and
  reproduced today. Rescan now re-warms what the map uses and redraws it.
- *A `tileSize` in config.json that is not a number stopped the program* before
  the server bound (`int("large")`). It is now held to the same bounds as a size
  read back from a baked pack, else 256.
- *A `pack.json` saved with a byte-order mark was rebaked from the config's
  seed*, because `ensure_starter_pack` read it with `json.load`, not
  `safe.load`. With a different seed in config that changes every map's art.
- *The dungeon dialog asked about one walls layer and replaced another.* With
  the first walls layer locked, "Walls already drawn" described the locked
  layer while `commitDungeon` replaced the first unlocked one. It asks about the
  unlocked one now.

**Opening a map or making a new one discarded unsaved work without asking**
(reproduced: a never-saved map with a stroke on it was gone after Open on
another card). It had been on the hand-off's deliberately-not-fixed list as a
design question, and Anthony settled it the same day -- see *Later the same
day* below. Still open: the Import dialog's
Group field is ignored; `wallSegments`/`toUVTT`/`playersLights` read only the
first walls layer (reachable only by hand-editing a file); Ctrl+S/E/P/N do not
check `modalOpen()`.

**The feature: caverns.** *Generate dungeon...* has a new first setting, *Dig
out*: **Rooms and corridors** (what it always did, and the default) or
**Caverns**. A cave is grown on a lattice of two points to the grid cell by a
cellular automaton (noise, then five passes of a 3 x 3 majority), every pocket
worth keeping is tunnelled to the biggest so all of it can be walked to, and
the outline is smoothed once and traced with the land generator's marching
squares (`traceRings`, `simplifyRing` and `ringArea` are exported from
`generate.js` for it). It writes what a dungeon writes -- a floor op with
rings, the shaded rock, wall ops (one closed run per outline, so a pillar of
rock is one wall) and a numbered note per chamber, the chambers being the
widest places, kept apart, numbered from the bottom by nearest neighbour. So
shadows, hatching, the VTT export, the players' copy, undo and replace all
came for free. The dialog hides the room settings for a cave and shows
*Hollow*; choosing Caverns lays the cave floor unless a floor was picked.
`isDungeonOp` and `commitDungeon` are unchanged; settings remembered from
before have no style and mean rooms. No extension API change.

Why this: today's art had to be somewhere to go, and the generator only made
buildings. Watabou's Cave/Glade generator, Roll20's new random dungeon and the
cave packs people buy for Dungeondraft all say the same: caves are half of
what is underground, and Cartograph could not make one without drawing every
wall by hand. It was on the hand-off's candidate list. Rejected today: making
`registerExporter` work (real, small, and still worth a day of its own);
elevation (a design, not a day); the unsaved-work prompt (a product decision).

**The art (version 3).** Three textures -- **Cave Floor** (group *floor*),
**Underground Pool** (*water*) and **Lava Flow** (*floor*; a wrapping Worley
field read the other way round from the cobbles, the joints the bright part,
heat bleeding into the crust beside them) -- and eight symbols in a new group,
*underground*, three variants each, drawn from above at the furnishings' five
feet to seventy pixels: pillar, stalagmites, rubble, campfire, altar, stairs
down, brazier, cave mushrooms. `ART_VERSION` 2 -> 3. Baked old and new side by
side at the same seed and size: all 105 files the old generators wrote are
byte-identical and every old manifest entry is unchanged.

**Tests.** A new suite, `test/caverns.mjs` (25): the dialog's settings for each
kind, what a cave writes, its walls closed and off the grid, every chamber's
pin on the floor, the cave in one piece, the same seed the same cave, Hollow
doing what it says, rooms unchanged, the walls casting shadows (and lifting
them when hidden), one undo step, the round trip pixel-identical, and the
underground art in the library, tiling, painted and placed through the real
tools. `regress` 129 -> 135.

Looked at: a contact sheet of the three textures in 2 x 2 repeat and all 24
symbol variants (the first rubble was too pale and the first lava too bright;
both tuned before shipping), the dialog at 1600 x 1000 with Caverns chosen, a
40 x 30 cavern in the cave floor, a hatched 30 x 20 cavern lit by four lights
in its chambers (shadows stop at the cave walls; the relight took 55 ms), and
every new symbol placed on a battle map beside a stroke of lava.

**Tests:** 82 verify, 37 props, 29 lighting, 27 hex, 25 pro, 25 regions, 17 ext,
16 theme, 66 guards, 135 regress, 8 labels, 8 brushes, 27 generate, 36 notes,
34 dungeon, 40 clipboard, 43 selection, 41 prefabs, 52 transform, 32 hatch,
29 print, 31 players, 21 setedit, 17 art, 25 caverns -- 903 checks, all
passing, plus `battle`, over two full back-to-back rounds on the finished
tree, with `CG_CHROME` pointed at `/opt/pw-browsers/chromium-1194/chrome-linux/chrome`.

Anthony's pack has `artVersion` 2, so his next launch prints "Adding the new
art to the starter pack" and takes about fifteen seconds once. What is left
for caverns, if anyone asks: water and lava pools laid in the low chambers,
stalagmites scattered on the floor, and a mixed dungeon (rooms opening off a
cave).

**Later the same day: asking before unsaved work goes, and a backup either
way.** Anthony's decision on the open question above: ask "Creating a new map
will discard all currently unsaved changes to this project, proceed anyway?",
and keep a backup separate from the project whatever the answer, so a click
through the question without reading it can be undone. He chose a folder of
its own with a list in the Projects tab over saving backups as ordinary maps.

- `confirmDiscard(what)` in `app.js` is the one gate. `openProject`,
  `newMapDialog` (after Create, so the question names what is about to
  happen) and the new `restoreBackup` call it; boot and `openDocument` itself
  do not. It writes the backup **before** putting the question, so Cancel
  keeps one too, and if the backup fails the dialog says so and still asks.
- "Unsaved work" is `app.dirty && app.edits > app.editsAtOpen`: a new map is
  dirty (it is not on disk) but one nobody has touched has nothing to lose, and
  asking about it would teach people to click through the question. That is
  also what keeps the `newMap()` test helper's first map, and the race check in
  `regress.mjs`, quiet.
- `server/backups.py`: one JSON file per backup in `backups/` (gitignored,
  made at startup, never served statically), named `<timestamp> <map name>`,
  holding the document verbatim beside its name, the reason and the time.
  Claimed with a hard link from a private temp file as prefabs are; the
  newest twenty are kept. `GET/POST /api/backups`, `GET/DELETE
  /api/backups/<id>`, ids through `slug`/`under`, bodies through `_body`, the
  document held to the tests `projects.read` makes.
- The Projects tab lists them under the map cards (`#backup-list`,
  `data-backup`, `data-action="restore-backup"`/`"delete-backup"`). Restore
  opens the backup as a new unsaved map named "... (restored)" with no slug,
  so it can never overwrite the map it came from and its first save makes a
  project of its own. Settings shows the folder and an *Open backups* button.
- `test/browser.mjs`'s `newMap()` answers the question when it comes (a suite
  that painted on its last map abandons it, as a person would), and waits for
  the document to change rather than for its kind.

A new suite, `test/backups.mjs` (21). Looked at the question and the Backups
list in screenshots at 1280 x 800.

**Tests after the backups:** 924 checks across twenty-six suites, all passing,
plus `battle`, over two full back-to-back rounds. The round before those had
three `backups.mjs` checks fail for the suite's own reason: they counted the
backups, and by then the other suites had filled the folder to its twenty, so
a new one pushed an old one out and the count stood still. They compare the
newest backup's id now.

---

## 2026-10-06 -- floors and furnishings, and nine things the review found

Anthony's working copy matched `origin/main` byte for byte across all 88
tracked non-`.pyc` files, so this was a feature day. The `.pyc` files are still
tracked, though `.gitignore` names them; `git rm --cached` would end that.

**Baseline: green.** 846 of 846, plus `battle`, against the working tree.

**From today the run also adds art.** Anthony's note on the scheduled prompt
asks for three new textures and eight new stamps every day. The pack was baked
once on first launch and never again, so art added to the generators would
have reached nobody who had already run the program. That had to be fixed
first, and it is the day's feature (below). The rules for adding art are now in
`ASSETS.md` under *Adding to the generated art*: add, never change; every recipe
on its own random stream; no id ending in `-<number>`.

**Review.** Two readers, reading only, each on its own copy and port: one on
the renderer, lighting, printing, transforms, the dungeon and land generators;
one on the server, `tools/` and the front-end state. `node --check` passed on
every module and the non-ASCII scan found nothing outside comments, docstrings
and UI strings. Origin and Host checks are in place; every client path still
goes through `safe.py`. Nine findings; seven were fixed, each with a check in
`regress.mjs` (nine checks), and every one of those checks fails against a
pristine clone on its own port (the create race only once the body is heavy
enough for the requests to overlap, which is how the check is written):

- *The coast's ink was missing past a grid line until a reload.* `growInk`
  regrew the ring only inside the stroke's reach snapped to `SHELF_GRID`, but
  the ring stands up to `inkWidth` outside the mask. A stroke ending a few
  pixels short of a grid line left the new ring beyond it out of the cache (340
  pixels at width 12). The dirty box is grown by the ring's radius before it is
  snapped. Undo goes through the same function.
- *The Scatter brush cut dabs off along a straight line.* `opBox` measured a
  dabs op with `strokeBox`, but a dab lands up to half the jitter off the path,
  is up to `0.4 * size * (1 + sizeJitter)` across and is then blurred: at the
  tool's defaults up to 1,810 pixels of a stroke were sliced away, on screen and
  on reload alike. `dabsBox` measures dabMask's own reach, and the live stroke
  uses it. **A saved map with Scatter strokes near their edges draws the
  missing dabs once reopened** -- a one-time change, towards what was painted.
- *Two assets in one pack could share an id.* The id is the pack and the stem,
  so `rock.png` imported as a stamp and again as a texture -- or `forest/rock`
  beside `desert/rock` in a dropped-in folder -- were two files with one id,
  and the editor's lookup kept the last: picking the stamp drew the texture. An
  import now skips any stem already used in the pack under any extension, and a
  loose pack gives a second file of the same name an id from its path (the
  first keeps the plain id, so maps that use it still find it).
- *Two creates of one map name at once wrote into one folder.* `unique_slug`
  checked and `write` made the folder later; the second save overwrote the
  first and both were told it had worked. The folder is now claimed with
  `os.mkdir` in the same step that finds it free, and removed again if the
  document is then refused.
- *An extension whose setup threw halfway could not be removed.* What it had
  registered stayed, and nothing recorded it, so unticking it found nothing.
  `loadOne` now records it and unloads it at once.
- *A long map name made the players' copy look like a GM file.* The server
  keeps 64 characters of a name, and a 70-character map lost `-players` to it.
  Export and Print cut the map's name to 40 characters before any suffix.
- *`--host` with any other address refused every request with 421.* The
  allowed Host and Origin lists only ever held 127.0.0.1 and localhost; the
  address bound is now added (bracketed for IPv6). The wildcards add nothing.

Written up, not changed: a "(mixed)" select in the set panel shows the
primary's value, and choosing that same value fires no `change` in a real
browser, so it never reaches the rest of the set (Playwright always fires
`change`, so this is reasoned, not reproduced; a blank "(mixed)" option would
fix it). And the coastline settings in the Layers panel -- ink, widths, shelf
colours -- are not on the undo stack. Neither are the other layer settings, so
that is a design question rather than a slip.

**The feature: the starter pack grows, and the first of it.** Three things:

- `ART_VERSION` in `tools/genpack.py`, written into the pack's `pack.json`.
  `ensure_starter_pack` rebakes a pack whose version is older (or whose
  `pack.json` does not parse) from the seed and tile size recorded in it, not
  today's settings. Baked old and new side by side: all 78 files the old
  generators wrote are byte-identical, and every manifest entry is unchanged.
- Three floor textures, group *floor*: **flagstones** (courses of dressed
  slabs, the joints staggered and wobbled by a wrapping field), **wooden
  floorboards** (sixteen boards to the tile, sawn to random lengths, grain
  from a sine bent by noise, nails either side of every joint) and
  **cobblestones** (a wrapping Worley field, F2 - F1 for the mortar, each
  stone domed and lit from the north-west). All three are built rather than
  noised, and wrap by construction.
- Eight furnishings, group *furnishing*, in three variants each: barrel, crate,
  table, bed, chest, bookshelf, rug, well. Drawn from above at five feet to
  seventy pixels, in the pack's ink palette, with three timbers and five cloths
  to vary them.

Why this: the brief asked for art, and every texture and symbol in the pack
was overland -- the Floor layer of a battle map defaulted to bare rock and the
dungeon generator to parchment, because there was nothing else. Dungeondraft's
library is floors and furniture first; Cartograph had none. Without the
rebake, the art would not have reached Anthony's own copy. Rejected for the
art: anything downloaded (constraint 3), and changing the battle map's default
floor from rock to flagstones -- a product decision, left for Anthony.

**Tests.** A new suite, `test/art.mjs` (17): the rebake in a temporary folder
through the real `ensure_starter_pack` (an old pack rebaked keeping its seed
and size, a current one left alone, a broken `pack.json` rebaked), a bake
repeatable byte for byte; then in the browser the new textures and stamps in
the library, each texture's wrap no worse than its worst interior joint, the
Floor layer laid in flagstones from the Layers panel, the dungeon dialog
offering all three floors, a stroke in floorboards and every furnishing placed
through the real tools, the round trip, no request off 127.0.0.1, no console
errors. `regress` 120 -> 129.

Looked at: a 2x2 repeat of each texture for seams, a sheet of all 24 furniture
variants, and the editor with a flagstone floor, a band of floorboards and one
of each furnishing on it.

**Tests:** 82 verify, 37 props, 29 lighting, 27 hex, 25 pro, 25 regions, 17 ext,
16 theme, 66 guards, 129 regress, 8 labels, 8 brushes, 27 generate, 36 notes,
34 dungeon, 40 clipboard, 43 selection, 41 prefabs, 52 transform, 32 hatch,
29 print, 31 players, 21 setedit, 17 art -- 872 checks, all passing, plus
`battle`, over two full back-to-back rounds on the finished tree, with
`CG_CHROME` pointed at `/opt/pw-browsers/chromium-1194/chrome-linux/chrome`.
Anthony's existing starter pack has no `artVersion`, so his next launch prints
"Adding the new art to the starter pack" and takes about fifteen seconds once.

---

## 2026-10-05 — editing a set, and ten things the review found

Anthony's working copy matched `origin/main` byte for byte across all 87
tracked non-`.pyc` files, and nothing untracked sat beside the sources, so
this was a feature day. The `.pyc` files are still tracked.

**Baseline: green.** 815 of 815, plus `battle`, against the working tree. (The
counts in the scheduled prompt are older than the suites; these are the
current ones.)

**Review.** Two readers, reading only, each reproducing on its own copy and
port: one on the renderer, lighting, printing, `transform.js`, the hatching and
the players' copy; one on the server and the front-end state. `node --check`
passed on every module and the non-ASCII scan found nothing outside comments,
docstrings and UI strings. The server was re-probed over raw sockets (smuggled
second request on both branches, foreign Host, chunked, disagreeing and huge
Content-Length, OPTIONS with a body, traversal through every path-taking
endpoint, NUL in the path, non-object and NaN bodies) and held everywhere. One
hardening note, not a defect: an empty `Transfer-Encoding:` header passes the
check, since `headers.get` returns `""`; it matters only behind a proxy.

Ten findings were fixed. Each has a check in `regress.mjs`, and all ten were
run against a pristine clone on its own port and fail there (the last as an
equivalent probe script, the other nine as the checks themselves):

- *The players' copy drew the hidden walls in shadow.* A walls layer marked GM
  only was left out of the players' picture, but the lighting was the GM's,
  cast against those walls, so the darkness drew a hard-edged shape exactly
  where they were (416,619 pixels against the same map with the walls really
  gone). `wallSegments(doc, { players })` returns none for a GM-only walls
  layer, and `playersCanvas` relights such a map for the copy, cached as the
  walls canvas is. Export's PNG and Print's PDF both had it; the `.dd2vtt` did
  not (its image is unlit and its walls were already left out).
- *Export drew the players' copy from whatever was on screen by then.* Every
  picture after the first was drawn after an upload, and the window is live,
  so opening another map while a large GM image went up wrote that map as
  `<this map>-players.png`. The same race Print was closed against yesterday.
  Every picture and both tabletop payloads are now drawn before the first
  await.
- *A wall round the whole frame brought back the hatched front room.*
  Yesterday's fallback seeded the walk from the regions just inside such a
  wall but never counted them as framed, so a door in a room's outside wall
  cost nothing again and the room behind it was hatched as rock (14,161 ink
  pixels inside it). The fallback is worked out before the links and marks
  what it seeds. Maps with any open edge are untouched.
- *Dragging a walls layer past another in the Layers panel did not relight.*
  Shadows come from the first walls layer; `moveLayer` and `moveGroup` only
  composited, so the screen kept the old shadows and a reload drew new ones
  (58,827 pixels at half scale). A second walls layer is easy to get without
  an extension: lock the walls and generate a dungeon. Both now go through
  `restacked()`, which relights when a walls layer moved.
- *Export hid "Include the lighting" when the darkness was nought*, though
  lamps still draw their pools without it -- the rule fixed in Print yesterday,
  left in Export. Same rule now.
- *The GM's `.dd2vtt` took the bare map name* while the image beside it had
  been numbered, so the second export's tabletop file sat beside the first
  export's picture. It is named from the image actually written, as the key and
  the players' files already were.
- *Space over the map, with a panel switch still focused, went to the switch.*
  Click *Locked* or any tool toggle and the focus stays on it; Space then never
  started a pan, the drag painted a stroke, and the key toggled the switch.
  Space over the map now pans and takes the focus off a switch, range or
  colour control; a text box keeps it.
- *Changing the autosave interval left a pending deadline where it was.* 900
  turned down to 15 still waited out the 900. `rescheduleAutosave()` in
  `app.js` re-arms from now.
- *Deleting the open map left the top bar saying "saved".* It says "not saved
  yet" now. Whether to mark such a map dirty, or warn on closing, is left as a
  decision.
- *A saved map reopened at launch said "not saved yet".* Found in today's
  screenshot, not by the readers. `markDirty(false)` emits only when the flag
  moves, and a clean open moves nothing, so the label kept the page's initial
  text (or the previous map's). `openDocument` emits it.

**The feature: editing a set.** When everything the Select tool holds is one
kind of thing, the Selected panel now offers the fields they share, and a
change goes to all of them as one step: six torches turned blue, a corridor of
doors made secret, every village label set in one size. A field the things
disagree on is marked "(mixed)" and shows the primary's value. Left out: a
label's wording, a region's name, a note's title and text (one value across six
things is six copies of one name), and a stamp's angle, which the Turn buttons
already do for the set about its middle. A mixed set offers no fields, as
before.

Why this one: it has been on the candidate list since the selection set landed
on 2026-09-29 and was passed over each day as smaller than the day's choice;
with sets, prefabs and turning all done, it is the obvious gap in that line of
work. Dungeondraft's Select tool edits a multi-selection's shared properties
(Encounter Library's guide to its object tools and select tool), and in
Cartograph the only way to recolour a row of torches was one at a time. It
passes the three tests: not there (`renderSetSummary` said, in so many words,
that it offered no fields); no dependency; and squarely a one-person-at-a-desk
thing. Rejected today: caverns for the dungeon generator (bigger, and wants its
own day), making `registerExporter` work, prefab rescaling, hatching across
all walls layers, and elevation (still a design rather than an addition).

How it is built: `setFields(set)` in `ui.js` takes the kind's `OBJECT_FIELDS`
row for every thing held, drops `SET_SKIP`, and marks a field mixed where the
values differ; `editSet(set, key, value)` is `editObject` across the lot --
deep copies both ways, nothing pushed when nothing moved, keys a snapshot
lacks taken off on undo (a torch with no colour of its own gets none back),
one entry named "Edit 3 lights", and every layer touched rebuilt through
`invalidateAll`, walls last, so turning walls into windows relights. Unlike a
single edit it re-renders the panel at once, since no field offered for a set
takes typing and the "(mixed)" marks have to come off. A light's radii are set
in map units and stored in pixels, as for one light. `API_VERSION` stays 1;
nothing in `api.tools` changed.

**Tests.** A new suite, `test/setedit.mjs` (21), on its own map, picking things
up with a box dragged on empty map: the shared fields offered and the mixed
mark; one change reaching every torch held and nothing else, as one step; a
radius in feet stored as pixels; undo giving each its own colour back and
taking one off the torch that had none; redo; the screen after both matching a
rebuild; a no-op change pushing nothing; a mixed set offering nothing; three
walls made windows in one step and the light reaching past them (32 -> 137
brightness); labels offered no wording and sized together; the round trip; no
request off 127.0.0.1; no console errors. `regress` 110 -> 120.

Looked at in a screenshot: three torches held and turned blue, the panel with
its shared fields under the count, the windows letting the lamp below through.

**Tests:** 82 verify, 37 props, 29 lighting, 27 hex, 25 pro, 25 regions, 17 ext,
16 theme, 66 guards, 120 regress, 8 labels, 8 brushes, 27 generate, 36 notes,
34 dungeon, 40 clipboard, 43 selection, 41 prefabs, 52 transform, 32 hatch,
29 print, 31 players, 21 setedit -- 846 checks, all passing, plus `battle`,
over two full back-to-back rounds on the finished tree, with `CG_CHROME`
pointed at `/opt/pw-browsers/chromium-1194/chrome-linux/chrome` as before.

---

## 2026-10-04 — the players' copy, and eight things the review found

Anthony's working copy matched `origin/main` byte for byte across all 84
tracked text files (the two screenshots and the tracked `.pyc` files were not
compared), so this was a feature day. The `.pyc` files are still tracked; that
still needs `git rm --cached` from Anthony.

**Baseline: green.** 777 of 777, plus `battle`. Most of it ran against the
working tree; the last eight suites were run against a pristine clone on its
own port, because the first hatching fix landed in the working tree while the
baseline was still running against it.

**Review.** Two readers, reading only, each reproducing on its own copy and
port. One covered the renderer, printing, `pdf.js`, lighting, `transform.js`,
`dungeon.js` and the hatching. The other covered the server and the front-end
state. `node --check` passed on every module, and the non-ASCII scan found
nothing outside comments, docstrings and UI strings. The server's guards
(Origin, Host, refuse-before-route, `safe.py` on every path, `safe.load` on
every body) were re-read and found sound.

Six findings were fixed. Each has a check that fails on a pristine clone:

- *A print drew each sheet from whatever was on screen at that moment.*
  `buildPrint` takes a document, but every sheet comes from `R.flatten`, which
  reads `view.doc`, and the window stays live between sheets. Opening another
  map 30 ms into an 18-sheet print gave a 248 KB PDF instead of 1.2 MB, most
  of it the other map, under the first one's name. A stroke painted during a
  long print mixed before and after the same way. The build now stops with
  "the map changed while it was being drawn" if the map on screen or
  `app.edits` moves while it runs (`print.mjs`).
- *The Print dialog could leave the lighting out unseen.* Its switch showed only
  when the darkness was above nought, but lights still draw their pools without
  it, and with no switch shown the setting left from an earlier print decided
  it. The switch now shows for any visible lighting layer with lights in it, and
  when it is not shown the lighting is printed (`print.mjs`).
- *A wall all the way round the frame took the hatching off the whole map.*
  The walk starts from regions touching the edge of the map, and there were
  none, so every region came out unreached, which the parity test reads as
  floor. When the edge is entirely wall, the regions just inside it now start
  the walk instead, as if the wall were the map's edge. Maps with any open
  edge are untouched, so every saved map draws as before. The comment that
  said an unreached region is rock was wrong, and now says what the code does
  (`hatch.mjs`, +2; "and the room inside it clean" passes on the pristine clone
  too and is kept on purpose, as the guard against seeding at the wrong parity).
- *A tool letter pressed with the button down lost the work.* The release went
  to the new tool. A Select drag moved the wall with no undo entry and no dirty
  flag, and a brush stroke never reached `endPaint`, so it stayed on screen and
  was not in the map. Tool letters now wait while a drag or a pan is in
  progress (`regress.mjs`).
- *Turning autosave off did not stop an autosave already due.* It saved over
  the map regardless, which is exactly what someone unticking it before
  something risky does not want. The deadline checks the setting when it
  fires, and the checkbox clears it (and, turned back on, arms one if there is
  unsaved work, which closes the 2026-09-26 note that it waited for the next
  edit) (`regress.mjs`).
- *Dragging a group row left its members behind.* Already written up on
  2026-09-26. `moveGroup` in `ui.js` now moves the group and its members as one
  block, beside the target's whole run, never into another group's
  (`regress.mjs`).

Written up, not changed:

- *An extension whose manifest id is not slug-shaped cannot be turned off*
  (`acme:tokens`, `@acme/tokens`): `index()` accepts any string and keys
  `enabled` on it, and `POST /api/extensions/<id>` refuses it with a 400. The
  handoff already listed this. The fix (fall back to the folder name, or key on
  `dir`) changes the ids of tools registered under it, so it wants deciding.
- Ctrl+S/E/P/N in `main.js` do not check `modalOpen()`, so Ctrl+E over the Note
  tool's dialog cancels the note. Settled safely (that is `modal()`'s
  contract), so small.

**The feature: the players' copy.** Export can write a second image, and Print
a second PDF, of the map as the players are meant to see it:

- secret doors drawn as plain wall;
- note pins left off;
- every layer marked **GM only** left out. The switch is in each layer's
  properties; a group marked GM only takes its members with it
  (`layerGM(doc, layer)` in `doc.js`, read the way `layerVisible` is), and the
  layer row carries a **GM** badge. Marking is one undo step.

The dialogs say what the copy will change before it is made. Export writes
`<map>-players.png` beside the GM's image, named from the file the server
actually wrote, as the key is, and, with Universal VTT ticked,
`<map>-players.dd2vtt`, where a secret door goes across as a sight line rather
than a portal so the tabletop does not show players a door icon. Print writes
`<map> - players - print.pdf` with "(players' copy)" on every sheet.

Why this one: "GM versus player export, the rest of it" has been on the
candidate list since 2026-09-24, was called small and more useful once
generated dungeons had secret doors, and yesterday's printing made it more
useful again: a dungeon printed for the table with its secret doors dashed in
is printed twice. Forum threads (Roll20, Paizo) still ask how to get a player
map with the secret doors taken out; how each comparable tool handles it was
not checked one by one. It passes the three tests:

- *Not there.* Nothing in the code had a GM flag or a second rendering; hiding
  the notes layer was the whole of it.
- *No dependency.* It is a flag on a layer and a branch in `flatten`.
- *Fits.* One person at a desk making the table's copy and their own.

Rejected today: hatching across all walls layers and the hand-inked wall line
(polish), `registerExporter`, prefab rescaling, and elevation (still a design,
not an addition).

How it is built:

- **Nothing is stored but the flag.** The players' copy is made at export from
  the same layers, so the two copies cannot drift apart. The flag changes
  nothing on screen and nothing in the GM's copy, and `players.mjs` checks both
  pixel for pixel.
- `flatten({ players: true })` skips what `forPlayers(layer)` refuses, and
  draws a walls layer holding a secret door from `playersCanvas`, which runs
  the ordinary `renderWalls` on a copy of the layer with each secret door's
  kind set to `wall` (`playersWalls`). That canvas is cached per layer on a key
  of the layer's own JSON, because a print asks for it once a sheet and the
  hatching under it is not cheap. Without `players`, `flatten` takes exactly
  the old path.
- `toUVTT(..., { players: true })` leaves out a GM-only walls or lights layer,
  as the picture does, and sends secret doors as walls.
- The hatching is the same in both copies. A secret door is a door to the walk,
  so the players' copy shows a dead-end corridor with clean floor beyond the
  wall rather than rock, which is what a player standing there would see.
- `API_VERSION` stays 1. `flatten`'s new option and `forPlayers` reach
  extensions through `api.render`, and `EXTENSIONS.md` says so.

**Tests.** A new suite, `test/players.mjs` (31), in the style of the others,
on its own map. It checks:

- the players' copy is pixel-identical to the GM's picture drawn after really
  turning the secret door into a wall and with the pins off;
- the GM-only switch: one undo step called "GM only", the GM badge, the layer
  left out of the players' copy, and the GM's copy and the screen unchanged;
- undo and redo of the mark;
- a group marking its members;
- the summary the dialogs show;
- the tabletop file: both doors as portals for the GM, the secret door as a
  wall for the players, and no walls at all from a GM-only walls layer;
- the mark surviving save and reload, and the map reloading pixel-identical;
- Export writing `-players.png` and `-players.dd2vtt` and offering both
  downloads;
- Print offering the copy, writing the players' PDF, and naming it on every
  sheet;
- nothing fetched off 127.0.0.1, and no console errors.

The fixes added checks to `regress` (+3), `print` (+2) and `hatch` (+2).

Looked at in screenshots: the layer panel with the GM switch and badge, the
Export dialog with the summary line, and a generated dungeon exported both
ways side by side, zoomed on its secret door: dashed in the GM's copy, solid
wall in the players'.

**Tests:** 82 verify, 37 props, 29 lighting, 27 hex, 25 pro, 25 regions, 17 ext,
16 theme, 66 guards, 110 regress, 8 labels, 8 brushes, 27 generate, 36 notes,
34 dungeon, 40 clipboard, 43 selection, 41 prefabs, 52 transform, 32 hatch,
29 print, 31 players -- 815 checks, all passing, plus `battle`, over two full
back-to-back rounds on the finished tree, with `CG_CHROME` pointed at
`/opt/pw-browsers/chromium-1194/chrome-linux/chrome` as before.

---

## 2026-10-03 — printing at scale, and seven things the review found

Anthony's working copy matched `origin/main` byte for byte across all 81
tracked source files (the screenshots and the tracked `.pyc` files were not
compared), so this was a feature day. One thing noticed in passing: the ten
`server/__pycache__` and `tools/__pycache__` `.pyc` files are tracked in git
even though `.gitignore` names them. They were committed before the ignore
line, so git goes on tracking them. Nothing was done about it, because it needs
`git rm --cached`, which is Anthony's to run.

**Baseline: green.** 742 of 742, plus `battle`. The second half was run against
a pristine clone on its own port, because the first run had been serving files
that were already being edited.

**Review.** Two readers, reading only, in parallel with the baseline. One
covered the renderer, the hatching, lighting, `transform.js`, `dungeon.js` and
the walls panel. The other covered the server and the front-end state.
`node --check` passed on all 50 modules. The non-ASCII scan found nothing
outside comments and UI strings.

Seven findings were reproduced and fixed. Each has a check that fails on a
pristine clone (the hatch one hangs there instead):

- *A room with a door in its outside wall was hatched inside, as rock.* A door
  cost nothing to cross in the 0-1 walk. So a room entered from the rock through
  a front door took the outside's parity, and so did every room beyond it. A
  tavern with a front door came out hatched throughout. A door now costs a wall
  when either side of it is a region touching the frame. Between rooms it still
  costs nothing.
- *A tiny stroke length in a map file hung the tab.* The work grows with
  1/size^2, and only the panel's slider kept it at 8 or more. Probed at 0.5 it
  took 5.3 s; at 0.05 it would take minutes. The new check really did hang the
  pristine clone. Width and stroke length are now clamped to the panel's ranges
  when read, and a value that is not finite falls back to the default.
- *Importing art wrote through a dangling link out of its pack.* `exists()` is
  False for a broken link, and `open()` then followed it. Reproduced with a link
  out to `exports/`. Names are now claimed with `O_EXCL`, which refuses any
  existing name, a link included, and also closes the exists-then-open race.
- *Deleting a linked map folder deleted the map it pointed at.* `under()`
  resolves links, so `rmtree` ran on the target, which is a different map. The
  link is now unlinked and the target is left alone. The same problem for
  prefabs stays written up, as it was yesterday.
- *A prefab or paste holding a stamp this session had not decoded put down
  nothing visible.* It was saved, and it appeared after a reload. `place()` now
  warms any cold stamp and redraws when it lands, as the Stamp tool does.
- *Extension event listeners outlived their extension.* `api.events.on` was the
  bare `on`, so a switched-off extension went on hearing events, and each Reload
  added another copy of the handler. They are now owned and taken away on
  unload. This is additive, and `API_VERSION` stays 1.
- *A map save did not fsync before its rename.* After a power cut, NTFS can
  leave an empty `project.json`, which loses the whole map. This was fixed by
  reading and has no check, because it cannot be reproduced without the crash.

Written up, not changed:

- *Dragging a set that includes walls on a hatched map rebuilds all the hatching
  on every pointer move.* That is 50-250 ms a move here, so a few frames a
  second. Hatching off is 2 ms. The fix is to freeze the hatching during a
  Select drag and rebuild once at pointer-up. It touches the drag path the
  transform work depends on, so it was left for a day with room to test it.
- The Light tool's first light sets `layer.visible = true`. Put into a lights
  layer inside a hidden group, it turns on darkness nobody can see. It is a
  write, not a read, so the `layerVisible()` rule covers it only loosely.

**The feature: printing at scale.** **Print** in the top bar (Ctrl+P, or the
palette) writes a PDF that puts the map on paper at a chosen size per grid
cell, across as many sheets as it takes:

- One inch to the square by default, or 25, 30 or 20 mm, or half an inch. On a
  hex map it is one hex across the flats.
- A4, Letter, A3 or Tabloid, either way round, or whichever gives fewer sheets.
- Overlap of 0 to 15 mm between sheets, with dashed lines to lay the next sheet
  on and corner marks to cut at.
- A label on every sheet (A1, B2...), naming the sheets it goes beside.
- A scale bar on every sheet, to check with a ruler before cutting.
- An optional first page with the sheets drawn over the whole map.

It went into `exports/` and offers a download, like Export.

Why this one: print tiling has been on the candidate list since 2026-09-21 and
was put off every day for one reason, "needs a PDF writer, verified by
printing". Both are now done. The writer is `web/js/pdf.js`, about 130 lines.
It writes pages, JPEGs placed as they are (PDF takes `DCTDecode` without
re-encoding), lines and Helvetica text, which every reader carries, so nothing
is embedded. The verification was done with poppler in the container:

- `qpdf --check` is clean.
- `pdfinfo` reads 19 A4 pages.
- One sheet rendered at 150 dpi has its grid lines at 150, 150, 150, 151 and
  150 px, which is one inch.

Elsewhere the gap is real. Dungeondraft exports a picture and leaves the inch
to a poster-printing tool; there are blog posts (Dan Q's "Printing Maps from
Dungeondraft") on doing it by hand. Other tools were not checked one by one. It
passes the three tests:

- *Not there.* Nothing in the code wrote PDF or tiled.
- *No dependency.* It is canvas, `toBlob('image/jpeg')` and a byte array.
- *Fits.* It is the one-person-at-a-desk job, the step between making a battle
  map and using it.

Rejected today:

- Hatching across all walls layers, and the hand-inked wall line: polish on
  yesterday.
- GM/player export in one go: smaller.
- `registerExporter`.
- Elevation: still a design, not an addition.

How it is built:

- `render.flatten` takes an optional `rect` and draws one piece of the map.
  A 40 x 30 map at 300 dpi would be a 12000-px canvas, which browsers refuse,
  so each sheet is drawn on its own. The default path is untouched.
- `printPlan` is pure arithmetic in millimetres. Sheets step by the printable
  area less the overlap. The overlap is capped at half a sheet, so no part of
  the map lands on three sheets.
- `buildPrint` draws each sheet onto white, because a JPEG has no alpha and the
  map's transparent edges would print black. It yields between sheets.
- More than 200 sheets is refused before anything is drawn.
- Printing never touches the document or the history.
- The server's export allowlist gained `.pdf`.
- Ctrl+P is taken from the browser, whose own print would put the editor's
  toolbars on paper.

Not done: the thumbnail labels use canvas text, which looks a little different
from font to font. Also, the bar label's position is estimated from Helvetica's
average width rather than its real metrics.

**Tests.** There is a new suite, `test/print.mjs` (27). It checks:

- the sheet counts on A4 both ways and the fewest-sheets choice;
- coverage with nothing past the map, and exactly 10 mm shared between
  neighbours;
- a square printing 25.4 mm, the spreadsheet labels, abutting with no overlap,
  Letter, and the 200-sheet refusal;
- the PDF: header and trailer, every xref offset landing on its object, 19
  pages, the A4 MediaBox, the first sheet placed at exactly its millimetres,
  and nothing but ASCII outside the pictures;
- a piece of the map matching the whole (within 2 levels);
- printing leaving the map and its history alone;
- a hex map's cell measured across the flats;
- Ctrl+P opening the dialog, and the plan following the settings;
- Make the PDF writing a `.pdf` into `exports/`, plus the download and the
  palette entry;
- no request off 127.0.0.1, and no console errors.

The fixes added checks to `guards` (+3: the dangling link, and the linked map
folder twice), `hatch` (+3: the front door twice, the tiny stroke length),
`clipboard` (+1) and `ext` (+1).

Looked at in screenshots and rendered pages: the dialog on a generated
dungeon, the assembly page with its 18 labelled sheets, and sheet A1 at
150 dpi with its dashed lines, corner marks, label and bar.

**Tests:** 82 verify, 37 props, 29 lighting, 27 hex, 25 pro, 25 regions, 17 ext,
16 theme, 66 guards, 107 regress, 8 labels, 8 brushes, 27 generate, 36 notes,
34 dungeon, 40 clipboard, 43 selection, 41 prefabs, 52 transform, 30 hatch,
27 print -- 777 checks, all passing, plus `battle`, over two full back-to-back
rounds on the finished tree, with `CG_CHROME` pointed at
`/opt/pw-browsers/chromium-1194/chrome-linux/chrome` as before.

---

## 2026-10-02 — hatching the rock, and five things the review found

Anthony's working copy matched `origin/main` byte for byte across all 80
tracked source files (the two screenshots were not compared), so this was a
feature day.

**Baseline: one red check, not a regression.** 705 of 706 passed, plus
`battle`. The one failure, `verify.mjs`'s *a custom layer kind renders through
the extension hook*, failed the same way on a rerun, so it was looked at rather
than rerun again. The check reads the pixel at the token's exact centre, which
is where the token's letter is drawn. Probed on the running program, the centre
read 164,119,114 (white glyph blended into the red), while 26 px to the left
read 181,94,94, plainly the disc. Where the fallback serif puts its stroke
depends on the fonts the machine has, so this check has been passing by luck of
the font. It now reads beside the centre. The program was not changed for it.

**Review.** Two readers in parallel, reading only, while the baseline ran: one
on the renderer, lighting, `transform.js` (new yesterday), the clipboard and
prefabs, the other on the server and front-end state. `node --check` passed on
every module, and the non-ASCII scan found nothing outside comments and
strings. Both readers found the first item below independently. Five were
reproduced and fixed, each with a check that fails on a pristine clone:

- *R pressed in the middle of a Select drag half-turned the set.* The drag
  writes every position back from its pointer-down snapshot on the next move,
  which undid the turn's positions but not a cone's `angle` or a stamp's `rot`.
  The Turn entry's "before" was a mid-drag copy, so undoing both steps left the
  set where the drag had been, not where it began. R is now eaten and ignored
  while a drag is in progress, and `transformSet` refuses one as well (for the
  palette and extensions).
- *Turning a lone round lamp, a pin or a straight label pushed an undo entry
  that changed nothing.* `pivotFor` turns a lone point-like thing about itself.
  The entry still took one of 32 slots and threw the redo stack away. There is
  now no entry when nothing moved.
- *A cone aimed by dragging lost precision on its first turn.* `angleDeg`
  rounded every angle to four places, so 22.126334809373287 came back from R
  then Shift+R as 22.1263. Now only an angle a hair from a whole degree is put
  on it; the round trip is good to 1e-9 (adding and taking away 90 can move the
  last bit of a double).
- *On Half snapping, a hex edge's midpoint drifted off the lattice when turned.*
  `settle` tried only corners and centres, so a sixth turn left a midpoint
  ~5e-7 px off the point the Wall tool snaps to. With Half snapping on, it now
  also tries `snapPoint`'s half lattice.
- *A bad port stopped the program starting.* `bind()` raises `OverflowError`
  for 70000 and `TypeError` for `"7870"` in quotes in a hand-edited
  `config.json`. Neither is an `OSError`, which is all `app.py` caught.
  Reproduced with `--port 70000`. It now says so and picks a free port.

Fixed by reading and not covered by a check: `transform.js` reused the cached
pivot after the grid or the snapping changed between two turns. The lattice is
now part of the cache key.

Written up, not changed:

- An extension whose manifest id is not slug-shaped (`@me/aging`) loads, but it
  cannot be switched off. The toggle route runs the id through `slug()`, which
  refuses it with a 400. This sits next to the known "enabled keyed on manifest
  id" item.
- The Extensions tab's Reload bypasses yesterday's `toggling` queue, so a
  Reload clicked during a toggle's import could still register an extension
  twice.
- Two prefab files differing only in case (`Hall.json`, `Hall.JSON`) share one
  slug on a case-sensitive disk.
- Deleting a prefab that is a symlink removes its target, because `under()`
  resolves links.
- `deletePrefab` returns true after a failed delete. The user still sees the
  toast.
- The "Autosaved" toast fires even when the save stood down because another
  map was opened mid-save.

**The feature: hatching the rock around the walls.** This is the old
hand-drawn dungeon look: short bundles of pen strokes hugging the rock side of
every wall, with the rock beyond left bare. It is the signature style of Dyson
Logos, of Dungeon Scrawl and of Watabou's one-page dungeons. Campaign
Cartographer users build it by hand. Cartograph's only options were the
dungeon generator's flat dark shade or nothing.

It passed the three tests:
- *Not already there.* There was no hatching anywhere in the code.
- *Within the founding constraints.* It is arithmetic and canvas strokes.
- *Fits what this is.* It is a style for one person's battle maps.

Rejected today:
- GM/player export in one go. Smaller, and it was weighed yesterday.
- Editing a set's fields.
- Making `registerExporter` work.
- Print tiling and elevation.

How it works:

- **It belongs to the walls layer, not to an op.** It has to follow every wall
  that is drawn, moved, turned, pasted or deleted, and every one of those routes
  already ends in `R.invalidate(walls)`. `renderWalls` draws it first, under the
  lines, from `hatch`, `hatchWidth`, `hatchSize` and `hatchColor` on the layer.
  All four are read with defaults, so old maps are unchanged.
- **Which side is rock is worked out from the walls.** They are rasterised at
  4 px a cell, and the gaps are labelled as regions. Whatever touches the frame
  is rock. Otherwise a region's class is the parity of the fewest walls between
  it and the frame, found by a 0-1 walk where a door (any `portal` kind) costs
  nothing, because a door joins floor to floor.
  - The first version flooded from the frame and called everything unreached a
    room. That left every pocket of rock inside a ring of corridors bare, which
    was obvious in a screenshot of a generated dungeon and invisible in the
    source.
  - A lone wall in open rock is hatched on both sides.
  - A room open to the frame counts as rock. The panel says so.
- **Each bundle is placed and turned from a hash of its lattice position**, not
  from a running random sequence. A wall added in one corner leaves the
  hatching elsewhere bit-identical (checked), and the rebuild is a pure
  function of the layer, which is invariant (a).
- A bundle is placed by its middle, so the band ends raggedly a bundle at a
  time. Each stroke is then cut back where it leaves the rock by marching along
  it on the region grid.
  - The first version clipped with a full-map `destination-in` mask instead.
    That cost 45 ms of a ~200 ms rebuild on a 2800 x 2100 dungeon.
  - It now takes 50-80 ms in this container (software-rendered) against 2 ms
    with hatching off. Nothing feeds `applyStroke`, so no box of the dangerous
    kind was touched.
- **Panel:** the Walls layer has a properties section for the first time: a
  toggle, *Width*, *Stroke length* and *Ink*. Every slider and colour is
  `commit: true`. Unlike the layer panels around it, these are undoable, one
  entry per change and none for a change to nothing. That makes them a small
  model for the known "layer edits are not undoable" item.
- **Dungeon generator:** *Shade the rock around it* became *Rock: Shaded /
  Hatched along the walls / Left plain*.
  - `normalise` still honours an old `shade: false`.
  - Hatched writes no shade op and sets `walls.hatch`, inside `commitDungeon`'s
    one step. Undo puts back the old value, or the absence of one.
  - A dungeon generated with the rock shaded turns off a previous dungeon's
    hatching, but never adds `hatch: false` to a map that had none.
  - The dialog's plan shows the choice.
- Extension API: unchanged apart from `HATCH_DEFAULTS`, which `api.render`
  exposes automatically. `API_VERSION` stays 1.

What is left, for a later day:
- Hatching the walls of every walls layer together. Each layer works out its
  own rooms today, as each layer must redraw from its own ops.
- A hand-inked rough edge on the walls themselves.
- A flagstone floor texture to go with it.

**Tests.** There is a new suite, `test/hatch.mjs` (27). It throws on a pristine
clone, which has no hatching control. It checks:
- a closed room left clean and the rock round it hatched;
- hatching stopping short of rock far from walls;
- two rooms joined by a door both clean;
- a pocket of rock inside a ring of corridor hatched, and the ring left clean;
- a wall added far away leaving another corner bit-identical;
- a lone wall hatched both sides;
- Width widening the band, as one undo step that undo and redo put back
  exactly;
- no entry for setting a value to itself;
- the round trip pixel-identical;
- a rebuild under 300 ms (fastest of four);
- the dungeon dialog's *Hatched* turning it on in one step that undo takes off
  (key and all), and *Shaded* turning it off again.

`transform.mjs` went from 43 to 52 checks:
- six fail on a pristine clone: the half-lattice midpoint, R mid-drag (three:
  no half-turn, one Move entry not two, undo back to where the drag began), the
  round lamp's entry and the dragged cone's angle;
- two are preconditions, kept deliberately: the path really is on edge
  midpoints, and the round lamp really is the only thing held;
- one, *the Select tool is still in hand*, passes on a pristine clone and is
  kept because it guards today's choice to eat R mid-drag rather than let it
  fall through to the Shape tool.

The `verify.mjs` change is described above. The `app.py` port fix was checked
by hand, `--port 70000` against a copy, since no suite starts the program.

Looked at in screenshots at 1440 x 900: a 17-room generated dungeon with
hatched rock. The rooms and corridors are clean, every rock pocket between the
loops is hatched, and the bundles meet the walls under the line.

**Tests:** 82 verify, 37 props, 29 lighting, 27 hex, 25 pro, 25 regions, 16 ext,
16 theme, 63 guards, 107 regress, 8 labels, 8 brushes, 27 generate, 36 notes,
34 dungeon, 39 clipboard, 43 selection, 41 prefabs, 52 transform, 27 hatch --
742 checks, all passing, plus `battle`, over two full back-to-back rounds on the
finished tree, with `CG_CHROME` pointed at
`/opt/pw-browsers/chromium-1194/chrome-linux/chrome` as before.

---

## 2026-10-01 — turning a set round, and eight things the review found

Anthony's working copy matched `origin/main` byte for byte across all 80
tracked source files (the two screenshots were not compared), so this was a
feature day. The baseline was green: 648 checks across eighteen suites, plus
`battle`. (`npm install playwright` rewrote `package.json` here too, as the
hand-off warns; it was put back before comparing.)

**Review.** Two readers in parallel, reading only, each with a private copy on
its own port and told to reproduce before reporting: renderer, lighting,
clipboard, prefabs and generators; server and front-end state. `node --check`
passed on every module, and the non-ASCII grep found nothing outside comments
and UI strings. Eight defects fixed, each with a check that fails on a
pristine clone:

- *Undoing a landmass stroke after narrowing the shelf left a band of the old
  shelf* -- a gap in yesterday's fix. The undo puts back pixels drawn under the
  wide shelf, and `repaintLand` then cleared only as far as the narrow one
  reaches, because narrowing it had already lowered `coastReach`. 38,817 pixels
  off a rebuild. The entry now tells `repaintLand` how far its snapshot can have
  painted (`reachThen`); that box only clears and re-tints, so it is the safe
  kind (§12).
- *Paste, duplicate and prefab placement could take walls off the grid.*
  `offsetFor` snapped the first snapping thing in the set and moved the rest by
  the same amount, which keeps the rest on the lines only if that one was on
  them: a lamp Alt-placed off centre carried a copied wall half a cell off, and
  on a hex map a corner moved onto a different kind of corner took half a path
  off the lattice. The delta is now the difference of two cell centres
  (`latticePoint` in `doc.js`), a translation of the grid onto itself on square
  and hex grids alike. A consequence: on *Half* snapping a paste now moves by
  whole cells, and something placed off the grid with Alt stays off it by the
  same amount, as it would if dragged.
- *Undoing a move could bring back an edit undone during the drag.* The Move
  entry restored whole snapshots taken when the button went down; Ctrl+Z
  mid-drag undoing *Lit* left the light dark again after the Move was undone,
  with no step left to relight it. The entry now holds positions only
  (`placeOf`/`setPlace`).
- *A save of a new map wrote its slug onto whichever map was open when the
  reply came back* -- open another map while the first save of a new one is in
  flight and the opened map took the new one's folder, and its next save
  overwrote the new map. Data loss, reproduced end to end. `saveProject` now
  holds on to the document it was called for and touches nothing else after an
  await.
- *Two saves at once on a new map made two folders* (Ctrl+S twice, or Ctrl+S on
  an autosave). Saves now run one at a time; one asked for while another is in
  flight waits for it, and a save with nothing in flight still snapshots there
  and then, which `regress.mjs` checks.
- *Turning an extension on then off before its import finished left it on, and
  two ons at once registered it twice*, the first set never removable.
  `setExtensionEnabled` runs one toggle at a time, and `loadOne` unloads an id
  that is already loaded before loading it again. API-level only -- the
  checkbox round trip on loopback is too fast to hit it by clicking.
- *Two extension folders with one id* -- a copied folder -- both loaded and the
  second overwrote the first's record, leaving its commands in the palette for
  good. The second is refused with a message naming the first.
- Server: a prefab saved as `Hall.JSON` by hand was listed and then refused on
  delete (a 404 on a case-sensitive file system), and a folder named
  `Hall.json` was a 500 on delete. The delete finds the file by the rule the
  list uses, and refuses a folder with a 404.

Found and not changed: nothing new beyond what the hand-off already lists. Ctrl+S,
Ctrl+E and Ctrl+N still act while a dialog is up; E and N replace the dialog
and settle its promise, so it was judged benign.

**The feature: turning and mirroring a set.** The hand-off's first prefab
"next step", taken further: Dungeondraft turns and mirrors a selection from its
Select tool and Dungeon Scrawl added the same, and in Cartograph a prefab came
down facing the way it was saved with no way to turn it, nor any set. Not
already there (no rotation of anything but a stamp's own tilt), nothing beyond
arithmetic, and squarely a one-person-at-a-desk thing. Rejected today: editing a
set's fields (smaller and less asked for), GM/player export in one go, making
`registerExporter` do something, print tiling and elevation.

- **R** turns what Select holds clockwise, **Shift+R** anticlockwise -- only with
  something held; otherwise R is the Shape tool as before. *Turn left*, *Turn
  right*, *Mirror* and *Flip* are in the Selected panel (one thing or a set) and
  the palette. `web/js/transform.js`.
- **The grid decides the turn.** A square grid maps onto itself only under
  quarter turns about a corner or a cell centre, a hex grid under sixth turns
  about a hex centre; mirrors likewise. The pivot is the middle of the set's box
  moved to the nearest such point, a lone stamp, lamp or pin turns where it
  stands, and with snapping off the set turns about its own middle. Turned
  points within a hair of a lattice point are put exactly on it (`settle`), so a
  dozen turns do not walk a wall end off the corner the Wall tool snaps to.
- **The same pivot for consecutive turns of the same set.** A box that is not
  square changes shape under a quarter turn, so a pivot worked out afresh made R
  then Shift+R land a cell away from the start. The last pivot is reused while
  the set is the same things, untouched since; four quarter turns, six sixths
  and two mirrors land exactly home. A stamp's angle is folded onto exact
  multiples of pi/12 for the same reason.
- **What turns.** Every `x`/`y` and every point; a stamp's `rot` (and `flip` on a
  mirror -- across the horizontal it is also turned half round); a cone light's
  `angle`. A straight label keeps reading left to right and only its anchor
  moves; a curved one follows its curve.
- One undo step, deep copies both ways, keys the snapshot lacked taken off
  (undoing a mirror leaves no `flip: false` behind); walls invalidated last,
  through `invalidateAll` (now exported from `tools.js`), so a turned wall
  relights.
- **A turned stamp is clicked where it is drawn**: the Select hit test and its
  ring work in the stamp's own rotated frame. The Selected panel's stamp slider
  is now *Turn*, the whole circle, rather than *Tilt* at +/-0.8 -- a turned
  stamp would otherwise have shown pinned at the end and been unturned by a
  touch. That also affects a stamp's tilt set by hand.
- Extension API, additive: `api.tools.turnSelection(dir)` and
  `api.tools.mirrorSelection(axis)`. `API_VERSION` stays 1.

What is left, for a later day: turning by any angle (a stamp could, walls could
not); turning *while placing* a prefab rather than after; rescaling prefabs
between grid sizes.

**Tests.** A new suite, `test/transform.mjs` (43): a room on a battle map turned
by key, by button and back -- walls on grid lines and their lengths kept, the
cone and the stamp turned with them, Shift+R undoing R exactly, four turns home,
undo and redo exact, Mirror and Flip with no stray `flip` left by an undo, a
lone wall turned off a lamp's line lifting its shadow, a turned stamp clicked
where it is drawn and not where it stood, R with nothing held still picking the
Shape tool, the round trip pixel-identical, and on a hex map a path along hex
edges kept on hex corners through sixth turns, a mirror and a flip. It throws on
a pristine clone, which has no `transform.js`. `regress.mjs` 95 -> 107: twelve
new checks, eleven failing on a pristine clone and one precondition kept
deliberately (unticking *Lit* really does put the light out, which is what makes
"and undoing the move does not bring it back" mean anything). `guards.mjs` 60 ->
63, two failing on a pristine clone and one precondition (the prefab really was
saved). Looked at in screenshots at 1440 x 860: a walled room with a door, a
cone lamp and two stamps held and turned -- walls on the grid, the cone now
facing south and clipped by the walls, the stamps on their sides inside turned
rings -- and the panel's buttons, which first came out as three and an orphan
and are now two pairs.

**Tests:** 82 verify, 37 props, 29 lighting, 27 hex, 25 pro, 25 regions, 16 ext,
16 theme, 63 guards, 107 regress, 8 labels, 8 brushes, 27 generate, 36 notes,
34 dungeon, 39 clipboard, 43 selection, 41 prefabs, 43 transform -- 706 checks,
all passing, plus `battle`, over two full back-to-back rounds on the finished
tree. In this container the suites need `CG_CHROME` pointed at
`/opt/pw-browsers/chromium-1194/chrome-linux/chrome`, as the hand-off says.

---

## 2026-09-30 — prefabs, and nine things the review found

Anthony's working copy matched `origin/main` byte for byte across all 75 tracked
source files (the `.pyc`s and the two screenshots were not compared), so this
was a feature day. The baseline was green: 596 checks across seventeen suites,
plus `battle`. (The scheduled prompt's expected counts are older than the
suites: `pro.mjs` has 25, not 24, and there are eight suites it does not list.)

**Review.** Two readers in parallel, reading only, with every finding then
reproduced here before it was fixed: renderer, lighting and generators; server
and front-end state. `node --check` passed on every module, and the non-ASCII
grep found nothing outside comments and UI strings. Nine defects fixed, each
with a check that fails on a pristine clone:

- *Undoing a landmass stroke after changing the coast brought the old look
  back.* The undo restores a pixel snapshot drawn in the ink colour, shelf
  width and texture of the moment; change any of them, undo, and that
  rectangle kept the old look while the rest of the map (and a reload) had the
  new one -- 54,870 pixels off a rebuild. The entry remembers the look it was
  drawn in and calls `repaintLand` on undo and redo when it has moved on; when
  it has not, the snapshot is exact and nothing slower runs.
- *A texture nothing had decoded painted flat grey.* Only a click in the picker
  decoded one, so the texture remembered from last session, a preset's, and the
  dungeon dialog's Floor all painted `#888` while the op saved the name, and the
  map reopened textured (44,504 pixels). Boot decodes the remembered texture and
  stamp, a preset decodes its asset, the dungeon dialog awaits its floor, and
  `requireAsset` starts a decode and rebuilds the layer when it lands.
- *A stroke on a Multiply layer previewed darker than it landed*: the live
  canvas was blended with the map and the layer under it separately. A layer
  whose own blend is not Normal now takes the copy-and-composite path of
  invariant (h).
- *Ctrl+Z in the middle of dragging a duplicate* pushed a `Move` for a copy no
  longer on the map and threw its redo away. The Select tool's `up()` drops
  items that have left the map and puts them back where they were, so the redo
  restores them there.
- *Keys reached the map behind the command palette* once its box lost focus --
  Delete took the held stamp, a letter swapped the tool. `input.js` and
  `main.js` stand down while `paletteOpen()`.
- *The Escape that closed a dialog also reached the tool*, throwing away a wall
  half drawn behind the dungeon dialog. The dialog's listener stops it.
- *Autosave never fired during steady work.* It was a debounce: every edit
  restarted the clock, so a stroke a minute with a 90-second setting was never
  saved. It is a deadline set by the first edit after a save now, re-armed if
  more arrived while the save was in flight.
- *A map with a layer missing its `ops` list* threw out of `setDocument` after
  `app.doc` had switched: "Could not open" on screen, and Ctrl+S then saved the
  broken map over the name. `openDocument` gives such a layer an empty list.
- Server: a `Content-Length` of 5,000 digits passed the digit check and made
  `int()` itself raise (Python's 4,300-digit guard), killing the handler with no
  reply. Anything over 18 digits is refused with a 400.

Found and not changed, written up in the hand-off: `api.registerExporter` is
documented and does nothing -- the Export dialog never reads
`extensions.exporters` (making it work is a feature, not a patch); Fill *Inside
/ Outside the landmass* ignores Feather (live and reload agree, and fixing it
changes how every saved fill of that kind looks, so it wants deciding); a
failure inside `setDocument` for any *other* reason still leaves the editor half
switched (only the reproduced trigger is fixed); `layer.__maskVersion` is
written into `project.json` and never read; the palette's Save and a project
card's Delete show nothing when they fail; `newMap` marks the map dirty without
arming autosave, which may be deliberate (a new map is not on disk until first
saved, and every suite relies on that).

**The feature: prefabs.** Next on the hand-off's list since the selection set
landed, and still the gap today's look at Dungeondraft, Inkarnate and Dungeon
Scrawl found: Dungeondraft saves a selection as a prefab and places it from a
tab, and nothing in Cartograph outlived the page. Not already there (no
`prefab` anywhere in the code); standard library and a JSON file, nothing
fetched; and a folder of reusable rooms is squarely a one-person-at-a-desk
thing. Rejected today: editing a set (smaller, and less asked for), GM/player
export in one go, print tiling and elevation, as before.

- **Save as prefab…** in the Selected panel (one thing or a set), *Save
  selection…* in the Select tool's panel, and the palette. The name is asked
  for; the file is `prefabs/<name>.json` beside the program -- the clipboard's
  own `{entries, kinds}`, deep-copied, with no layer ids (they name layers on
  the old map), plus the grid step it was drawn on and the map kind. A second
  prefab of the same name gets a number rather than replacing the first.
- **Putting one down** is a chip in the Select tool's panel, or *Place …* in the
  palette. It goes through the clipboard's own `place()`, so it is a paste in
  every way that matters: one undo step, each part onto a layer of its own kind,
  walls snapped to the grid and relit, the first lamp turning the night on,
  fresh ids, and the copies picked up ready to drag. It lands in the middle of
  the view -- the button is in the rail, so the pointer is nowhere useful. A
  prefab saved on a different grid size says so, because its walls will not
  sit on the new lines. **The x on a chip deletes the file, after asking**;
  copies already placed stay.
- **Server**: `server/prefabs.py`, with `GET`/`POST /api/prefabs` and `DELETE
  /api/prefabs/<name>`. Names go through `slugify`/`slug`/`under`, files through
  `safe.load`, and `check()` refuses what the editor could not place -- a kind
  that is not an object kind, an entry with no position, a point that is not a
  finite number, mismatched lists, anything deeper than `MAX_DEPTH`, over 2 MB,
  or over 2,000 things. A broken file in the folder is skipped, never allowed to
  empty the list. The folder is never served statically, so nothing in it can
  run as a page. The name is claimed with a hard link from a private temp file,
  so two saves racing for one name cannot lose one. `prefabs/` is in
  `.gitignore`, like `projects/`.
- `OBJECT_NOUNS` moved from `ui.js` to `doc.js` so the set summary and a
  prefab's description cannot come to call one thing two names. No extension API
  change.

What is left, for a later day: rotating and mirroring a prefab as it goes down
(Dungeondraft has both); adding a layer the new map lacks (a note in a prefab
put on a map with no notes layer is left out with a message, as a paste does);
and scaling between grid sizes.

**Tests.** A new suite, `test/prefabs.mjs` (41): the strip and its disabled
Save link; saving from the Selected panel; the file on disk; placing on a second
map as one step, picked up, shape kept, walls on grid lines, fresh ids, centred
on the view, the night turned on; undo and redo; placing from the palette; the
round trip pixel-identical; a same-name save getting a number; a name full of
markup shown as text; seven malformed bodies refused, a foreign Origin refused,
a delete naming a path out of the folder refused, a broken file skipped; and
delete asking first. It throws on a pristine clone, which has no strip. It names
every prefab it saves with a run tag and removes them in a `finally`.
`regress.mjs` 85 -> 95: nine new checks, all failing on a pristine clone, and
one precondition kept deliberately (the active texture really is undecoded,
which is what makes "and it is not left grey" mean anything). `guards.mjs` 59
-> 60, failing on a pristine clone. Looked at in screenshots at 1440 x 860: the
save dialog over a generated dungeon ("86 things (9 notes, 77 walls)"), and the
same dungeon put down on a fresh battle map from its chip, walls on the grid and
held, with the nine notes left out and the toast saying so.

**Tests:** 82 verify, 37 props, 29 lighting, 27 hex, 25 pro, 25 regions, 16 ext,
16 theme, 60 guards, 95 regress, 8 labels, 8 brushes, 27 generate, 36 notes,
34 dungeon, 39 clipboard, 43 selection, 41 prefabs -- 648 checks, all passing,
plus `battle`, over two full back-to-back rounds on the finished tree.

---

## 2026-09-29 — holding several things at once, and nine things the review found

Anthony's working copy matched `origin/main` byte for byte across all 76 tracked
source files (the `.pyc`s were not compared), so this was a feature day. The
baseline was green: 541 checks across sixteen suites, plus `battle`.

**Review.** Two readers in parallel, each on its own running copy and each
reproducing before reporting: renderer, lighting and the generators; server and
front-end state. `node --check` passed on every module, and the non-ASCII grep
found only em dashes, times, degree and middle-dot signs, ellipses and curly
quotes in comments and UI strings. Nine front-end defects, none on the known
list, all reproduced and fixed; two server nits, fixed:

- *Undoing a dungeon took away layers added after it.* `commitDungeon`'s undo
  restored a snapshot of the whole stack, and adding a layer is not itself an
  undo step (known, hand-off 13) -- so a paint layer added after generating
  vanished on undo, paint and all, and redo did not bring it back either. The
  step now takes away and puts back only the layers it added, at their places.
- *Undoing a dungeon that had added the walls layer left its shadows behind.*
  The relight only ran if the walls layer was still in the document. It calls
  `relightAll()` when it is not.
- *A paste with the pointer over the grey margin landed off the map* (both
  readers found it): saved, selected and invisible. The cursor is tracked over
  the whole canvas; a paste now uses it only when it is over the map.
- *Something picked up before its layer was locked or hidden could still be
  deleted, cut or edited.* `hitTest` refused such layers and `selectedObject()`
  did not. It does now, `selectObject` refuses them, and the Locked toggle
  emits `'selection'` so the panel steps down.
- *A pasted or duplicated label was pulled onto the grid*, which the Label tool
  never does. The paste now reads how to snap off the kind's own tool rather
  than guessing from the op's shape.
- *Ctrl+E and Ctrl+N opened their dialogs underneath an open palette*, and the
  next palette command then ran behind the waiting dialog. `palette.js` exports
  `paletteOpen()` and `main.js` stands those two down while it is true.
- *An extension's shortcut fired while typing in a text field* (Ctrl+Shift+A in
  the map name aged the paper).
- *"Go back to the start of this session", and clicking the history row you
  were already on, marked a saved map dirty.* Both now check `jumpTo`'s return.
- Server: `Content-Length` was parsed with `int()`, which reads `1_0` as ten and
  takes `+2`; it must be ASCII digits now. And `do_OPTIONS` was the one handler
  without the Host check; it refuses an unknown Host with 421 like the rest.

Found and not changed: the Select tool's drag is not snapped, so a wall dragged
on a battle map leaves the grid lines (true before today too; snapping the
drag's delta is small, but it changes how every move feels, so it wants
deciding). Also noted, not reproduced: after a space-pan `view.cursor` is not
updated, so a paste straight after one may use a stale point.

**The feature: a selection set.** First on the hand-off's candidate list since
yesterday, and today's research agreed: Dungeondraft's Select tool box-selects
and shift-adds, and "select stamps from different groups" is an open request on
Inkarnate's board. Not already there (read the code: `state.grabbed` was one
item); no dependency; squarely a one-person-at-a-desk thing. Rejected today:
prefabs (they build on this, so they are the natural next day), GM/player
export in one go, print tiling and elevation (as before).

- **Shift-click** adds a thing or puts it back down and moves nothing. **A box
  dragged on empty map** picks up what it *wholly* encloses -- touching is not
  enough, because a region covers half the map and a box drawn round three
  doors must not pick up the kingdom they are in. Shift and a box adds to the
  set. A click on empty map puts everything down; so does Escape. Ctrl+A picks
  up everything on every drawn, unlocked layer, and the palette has both.
- **The set is not stored twice.** The tool keeps its primary (`grabbed`, what
  the Selected panel edits and what `selectedObject()` has always returned) and
  a list of the rest, and `selectedObjects()` is the only reading of it: each
  thing is checked against the document, its layer's lock and its visibility
  every time, so an undo, a delete or a lock simply drops it out.
- **Drag any of it and all of it moves**, each item from its own snapshot plus
  one delta rather than accumulating per frame, as one `Move` step. Walls are
  invalidated last so the light is recast against where they are now; moving a
  wall off a lamp's line lifts its shadow and undo puts it back (measured).
- **Delete, cut, copy, paste and duplicate take the whole set**, as one step
  however many layers it spans. The clipboard carries each op's kind, so a room
  copied with its walls, doors, lamps and furniture pastes each part onto a
  layer of its own kind; a part with no drawn, unlocked layer to go to is left
  out with a toast rather than refusing the lot. The set keeps its shape, and
  the delta is snapped as the first snapping thing in it snaps, so walls stay
  on grid lines. The first light on an empty lighting layer still turns the
  night on.
- **The Selected panel** says what is held ("5 things picked up: 3 walls, 2
  lights") with Duplicate, Copy and Delete. It offers no fields for a set,
  deliberately: "the colour" of a wall, a lamp and a stamp has no single
  meaning. Editing a set is the next step if anyone wants it -- `editObject`
  applied across it.
- **Extension API, additive:** `api.tools.selectedObjects()` and
  `api.tools.selectObjects(list)`. `API_VERSION` stays 1.

**Tests.** A new suite, `test/selection.mjs` (43): building a set by shift-click
and taking one out; the panel's summary and its lack of fields; the box taking
the lamp and wall inside it and not the road through it; shift-box adding;
moving a set as one step with the far ends moved alike, the shadow lifting and
coming back on undo; the round trip pixel-identical; deleting a set as one step;
copying a set that spans walls and lighting and pasting it at the pointer,
shape kept, walls on grid lines, copies held; duplicating a set; a paste with
the lighting hidden landing its wall only; Ctrl+A; and a lock dropping a wall
out of the set so Delete takes only the lamp. It throws on a pristine clone,
which has no `selectedObjects`. `regress.mjs` 75 -> 85: nine new checks, all
failing on a pristine clone, and one precondition kept deliberately (the
dungeon's walls do cast shadows, which is what makes "and undo takes them away"
mean anything). `guards.mjs` 57 -> 59, both new checks failing on a pristine
clone. Looked at in a screenshot at 1440 x 860 on a generated dungeon: the
dashed box while dragging, then two rooms' walls and pins ringed and the panel
reading "14 things picked up: 2 notes, 12 walls".

**Tests:** 82 verify, 37 props, 29 lighting, 27 hex, 25 pro, 25 regions, 16 ext,
16 theme, 59 guards, 85 regress, 8 labels, 8 brushes, 27 generate, 36 notes,
34 dungeon, 39 clipboard, 43 selection -- 596 checks, all passing, plus
`battle`, over two full back-to-back rounds on the finished tree.

---

## 2026-09-28 — copy and paste, and a dialog that owns the keyboard

Anthony's working copy matched `origin/main` byte for byte across all 74 tracked
files other than the `.pyc`s (sizes matched for those too), so this was a
feature day. The baseline was green: 498 checks across fifteen suites, plus
`battle`.

**Review.** Two readers in parallel -- renderer, lighting and the generators;
server and front-end state -- each on its own running copy, plus `node --check`
on every module and a non-ASCII grep (clean: every hit is an em dash, a times
sign or a degree sign in a comment or a UI string). The server came back with
nothing new. What was found:

- *The command palette opened over a dialog, and a dialog did not own the
  keyboard.* `.palette-root` sits above `.modal-root`, and nothing in
  `initPalette` asked whether a dialog was up, so Ctrl+K inside Generate land or
  Generate dungeon opened the palette on top, took the focus out of the seed
  box, and would run Undo (or anything else) against the map the dialog was
  still waiting on; the Escape that closed the palette then cancelled the
  dialog too. The same family, one level down: with the focus on one of the
  dialog's checkboxes Ctrl+Z undid the map behind it (`main.js` only exempts
  text fields), and after a click on the dialog's plan a tool letter changed
  the tool and Delete removed the selected thing behind it. `util.js` now
  exports `modalOpen()`, and the palette, extension shortcuts, the tool keys in
  `input.js`, and undo/redo and the new clipboard keys in `main.js` all stand
  down while it is true. Three checks in `regress.mjs`; all three fail on a
  pristine clone.
- *The Select tool's ring outlived what it held.* The overlay drew from
  `state.grabbed` without asking `selectedObject()`, so undoing the placing of
  the thing in hand left a ring marking where nothing was. Found in today's
  screenshot, not by reading. One check in `regress.mjs`, which fails on a
  pristine clone. A light's selection mark is also a ring round its grab radius
  now rather than the box a stamp gets, which was drawn off to one side of it.
- *Layer adds and reorders are not undoable* -- reproduced again and already
  on the known list (hand-off section 13), so not re-reported as new and not
  fixed today.
- Suspected and not reproduced: a straight corridor in `dungeon.js` passing
  through a third room it was not joining (it would still be a valid dungeon);
  `dungeon.floorLayer()` is exported and unused.

**The feature: copy, cut, paste and duplicate.** Next in line on the hand-off's
candidate list since 2026-09-24, and today's research agreed: Dungeondraft's
select tool copies, pastes and saves selections as prefabs, Inkarnate copies
and pastes stamps, and Cartograph had no way at all to make a second of
anything except drawing it again and setting every property by hand -- which
the properties panel had made more noticeable, not less. It passes all three
tests: not already there (read the code: no clipboard, no Ctrl+C binding
anywhere), no dependency, and it is exactly the desk-and-one-person kind of
thing. Rejected today: GM/player export in one go (small, and hiding the notes
layer already gives the players' copy), print tiling (needs a PDF writer
verified by printing), elevation (touches coast, shelf and lighting at once),
and prefabs-to-disk (tomorrow's half of this -- see below).

`web/js/clipboard.js`, wired to Ctrl+C / Ctrl+X / Ctrl+V / Ctrl+D, to four
palette commands, and to Duplicate / Copy / Delete buttons in the Selected
panel. The decisions:

- **A copy is a deep copy of the op; a paste is an ordinary op** on a layer of
  the same kind, with a fresh id from the prefix its tool mints. Nothing below
  this module learned anything new, which is why the round trip is
  pixel-identical without a line of renderer change.
- **Where it lands.** Under the pointer if the pointer is on the map (the
  thing's bounding box is centred there), otherwise a cell on from the
  original, one cell further for each paste in a row. A duplicate is always a
  cell on. The anchor is then **snapped as the thing's own tool snaps** --
  centres for stamps, lights and notes, corners for walls, paths and regions --
  so a door copied off a grid line lands on one, and on a hex map a copy lands
  on the hex lattice rather than a square step off it.
- **Which layer.** The one it came from if this map still has it, then the
  active layer, then the topmost of that kind -- each only if drawn and
  unlocked. A map with none says so and writes nothing.
- **The clipboard outlives changing maps**, deliberately: carrying furniture
  from one battle map to the next is the point. It does not survive a reload,
  and nothing goes to the system clipboard (reading it back needs a permission
  prompt, and no other program can use a map op).
- **One undo step each**, and the copy is picked up so it can be dragged
  straight into place. Cut is Copy plus the Select tool's own Delete, factored
  out of its `key()` into `deleteSelection()` so the Delete key, the panel
  button and Cut are one route.
- **A pasted wall relights**: the paste goes through `R.invalidate`, so a wall
  pasted between a lamp and the floor shades it at once and undoing it lifts
  the shadow (measured). The first light pasted onto an empty lighting layer
  turns the night on, as the Light tool's first light does, and undo turns it
  back off.
- **A copy is the user's own**: `gen` is dropped, so a note copied out of a
  generated dungeon is not swept away when the dungeon is regenerated.
- Keys typed into a field stay the field's -- Ctrl+C in the note's title box
  copies text. Ctrl+C with nothing picked up is left to the browser.
- No extension API change; `API_VERSION` stays 1.

**What remains of it**, for a later day: a selection *set* (shift-click or a
marquee) so several things copy at once -- the clipboard is already a list of
entries so that it pastes through the same code -- and then prefabs, a
selection saved as a JSON file in a `prefabs/` folder beside `assets/`, which
wants an endpoint through `safe.py`. Also worth knowing: a wall is still picked
up by its end points only (hand-off 6a), so copying one means clicking an end.

**Tests.** A new suite, `test/clipboard.mjs` (39): nothing to paste, the door
copied and pasted under the pointer on grid lines with its own id, one undo
step and the copy in hand, the pasted wall shading a lit floor and its undo
lifting it, duplicate one cell on in a cell centre with the clipboard left
alone, the panel's Duplicate and Delete, cut then pasting off the map stepping
each copy on, a generated note losing its tag, the reload pixel-identical, a
lamp carried to another map turning its night on (and undo turning it off), a
map with no such layer refusing, a hex duplicate landing on the lattice, and
the clipboard keys inside a text field. `regress.mjs` 71 -> 75, all four new
checks failing on a pristine clone. Looked at in a screenshot at 1440 x 860: a
walled room, a pasted wall beside it, the Selected panel's new buttons, and --
the reason the ring fix exists -- the ghost ring after undoing a duplicate.

**Tests:** 82 verify, 37 props, 29 lighting, 27 hex, 25 pro, 25 regions, 16 ext,
16 theme, 57 guards, 75 regress, 8 labels, 8 brushes, 27 generate, 36 notes,
34 dungeon, 39 clipboard -- 541 checks, all passing, plus `battle`, over two
full back-to-back rounds on the finished tree.

---

## 2026-09-27 — a dungeon from a seed, and sixteen things the review found

Anthony's working copy matched `origin/main` across all 72 tracked source files
(the `.pyc` files git also tracks were not compared), so this was a feature day.
The baseline was green: 447 checks across fourteen suites, plus `battle`.

**Review.** Three readers in parallel -- renderer and lighting, server, front-end
state -- each reproducing on its own running copy before reporting. Sixteen
findings, none already on the known list, all reproduced, all fixed. Every fix
has a check, and every new check was run against a pristine clone of
`origin/main`: all 4 new guard checks and all 13 new regression checks fail
there. Two drafts passed on the pristine tree for the wrong reason and were
rewritten, not kept: the notes-list undo check passed because the list was
already stale from the step before (it now checks undo *and* redo), and the
dialog check cancelled Export with Escape -- which the first dialog's leaked
Escape listener heard, settling it and hiding the very bug under test (it now
clicks Cancel).

**Fixed, server side.**

- *A whole number too big for a double saved, and the map then opened blank.*
  The 2026-09-26 guard went through `parse_float`, which never sees an integer;
  `1` followed by 400 zeros came back to the browser as `Infinity` and the
  editor showed `Infinity x 1536` on an empty canvas. `safe.loads` checks
  integers too now.
- *A byte-order mark broke every JSON file on disk* -- and Notepad and
  PowerShell's `Out-File` write one, on the platform this is developed on. A
  `pack.json` or `extension.json` was reported broken, a `project.json` vanished
  from the Projects tab, and a `config.json` was discarded *and overwritten with
  the defaults* at startup. `safe.load` strips it.
- *`POST /api/projects` answered 500 for any body that was not an object*, and
  for `write()`'s own depth refusal, where `PUT` answers 400. Both are 400 now.
- *On port 80 every API call from the editor was refused.* The Host set got the
  bare names a browser sends for the default port; the Origin set did not.
  Not covered by a check: it needs a privileged port.
- *A hand-dropped art file called `tree #2.png` never loaded*: its URL was not
  encoded and the `#` began a fragment. `assets.js` encodes each segment.

**Fixed, in the editor.**

- *A light beside a wall that ran out past its reach lost a wedge of its own
  side of the room*, and so did a light near two walls crossing: rays were cast
  only at segment ends. `light.js` clips each wall to the light's bounding
  square and adds wall crossings as corners. 1,238 of 11,502 probe pixels were
  wrongly dark before; none after.
- *A curved label longer than its curve piled its extra letters on the two end
  points* -- nine glyphs drawn at one spot. `pathWalker` runs on along the end
  segments.
- *A brush set to Multiply (or any blend) previewed as Normal and changed on
  release*, and a stroke on a layer below full opacity previewed wrong too.
  The live stroke is now blended onto a copy of the layer's box, the route
  invariant (h) built for the eraser. Measured mid-drag and after release: the
  same pixel.
- *Letter spacing counted UTF-16 units*, so a name in the fraktur letters people
  paste in for fantasy names sat 51 px off its anchor.
- *`wantsHover` was documented and read nowhere*: only the Path tool got moves
  with no button down, so Wall and Region drew no line to the cursor between
  clicks and the Note tool no preview pin. `input.js` reads the flag; Measure
  lost its, since its `move` would otherwise keep dragging a finished reading.
- *The top bar said "saved" while the map was not*, when an edit landed during
  a save.
- *Adding a group from inside a group split the old group's run*, and left a
  layer that had just left a hidden group undrawn and unlit.
- *The numbered notes list went stale* after a Delete, an edit in the Selected
  panel, or their undo -- the list and the key disagreed, which is the one thing
  the notes design promises cannot happen.
- *Battle-token numbers came from a counter in the module*, so undo, a reload
  or a second map handed out numbers already on the board.
- *An extension command bound with `keys`*, as `EXTENSIONS.md` says, was shown
  in the palette and never bound; `map-aging`'s `shortcut` was bound and never
  shown. Both spellings do both now.
- *`modal()` replaced an open dialog without settling it*, so the Note tool --
  waiting on its dialog behind a busy flag -- never placed another note once
  Ctrl+E had opened Export over it; and every dialog closed by a button left its
  Escape listener behind. `modal()` settles the dialog it replaces.
- And one found by today's own test: *a dialog taller than the window put its
  buttons below the fold* with no way to reach them. `.modal` is capped to the
  window and its body scrolls.

**Written up rather than fixed.** Two minor ones from reading: a Fill set to
*Outside the landmass* on a map with no landmass is not rebuilt when a
landmass layer is later added; and `withKey` gives a note title no `maxWidth`,
so one very long word runs past the key strip. Also from the server review:
`load_config` discards a `config.json` it cannot read and startup then rewrites
it with the defaults, so a typo in a hand-edited file silently costs every
setting in it.

**The feature: a dungeon from a seed.** First on the hand-off's candidate list
since 2026-09-24, and today's research agreed: Dungeon Scrawl has a random
dungeon tool (size, room count and size, straight to winding layouts, door
density) but no seed and no room numbers; Donjon has seeds and options but is a
web page; Watabou's one-page dungeons show what a plan plus a numbered key is
worth. A battle map here still started at a blank floor, and the notes of
2026-09-26 meant the key was already half built. Rejected today: copy/paste and
prefabs (next in line -- medium, and a change to the Select tool), GM/player
export in one go (small, and hiding the notes layer already does half of it),
print tiling (a PDF writer, verified by printing) and elevation (touches coast,
shelf and lighting at once).

*Generate dungeon…* sits at the top of the Wall panel and in the palette. A
dialog with a live plan offers a seed, room count, room size, straight or
winding corridors, loops, how many doorways get doors, secret doors, the floor
texture, shading the rock, and numbering the rooms. The decisions worth knowing:

- **Everything is laid out in grid cells and written as ordinary ops.** Rooms
  are rectangles of cells two apart and one from the frame; a minimum spanning
  tree joins them and a share of the shortest spare pairs adds loops; each join
  is carved as a path of cells, and every step from outside a room into one is
  a doorway. A wall is any edge between an open cell and a closed one, or
  between a room and a corridor that did not step in there. Collinear edges
  merge into runs, so a long wall is one op the Select tool picks up whole.
- **The walls are walls.** They go on the Walls layer as `wall`, `door` and
  `secret` ops, so they cast shadows, travel into the Universal VTT export as
  sight lines and portals (checked: one portal per door), and can be selected
  and edited one at a time. Every one lies on a grid line.
- **The floor is one shape op on the paint layer**, `shape: 'generated'` with
  `rings` of cell corners filled even-odd -- the one renderer change, a branch
  in `shapeMask` mirroring the landmass one. The rock around it is a second op
  whose rings are the frame plus the floor's, which even-odd turns into
  everything else. Both are `hardness: 1`, so no blur and nothing for a box to
  clip. The settings ride on the floor op's `gen`, as generated land's do.
- **Rooms are numbered from the way in.** The entrance is the room nearest the
  bottom of the map, the rest breadth first along the corridors, nearest first;
  each note carries the room's size in map units. The notes are tagged
  `gen: 'dungeon'`, so generating again replaces them and leaves the user's own.
- **Secret doors only ever go on a loop's doorway.** A room whose only way in is
  hidden is a room nobody finds.
- **One step, undone whole.** Walls, floor, notes, and any layer the dungeon had
  to add (a notes layer, or a paint layer when none was free) come and go
  together; a layer taken away keeps its canvases for the redo, as `deleteLayer`
  does. Walls are invalidated last, so the relight sees them.
- **Square grids only.** A hex map is told so and nothing changes.
- No extension API change; `API_VERSION` stays 1.

**Tests.** A new suite, `test/dungeon.mjs` (34): the entry points, the plan in
the dialog, cancel, determinism, every room reachable, rooms kept apart, every
wall on a grid line, secret doors only on loops, *open arches only*, a note per
room with the entrance first, the floor lighter than the shaded rock, a light
held in by the walls, VTT sight lines and one portal per door, undo taking the
notes layer away and redo restoring the same pixels, regenerating replacing
rather than adding while keeping the user's notes, *keep* and *replace* walls,
the round trip pixel-identical, a map with no paint layer, and the hex refusal.
`guards.mjs` 53 -> 57, `regress.mjs` 58 -> 71. Looked at in screenshots: the
dialog at a 1440 x 860 window, the generated map, and the map lit by two torches
with the walls holding the light in.

**Tests:** 82 verify, 37 props, 29 lighting, 27 hex, 25 pro, 25 regions, 16 ext,
16 theme, 57 guards, 71 regress, 8 labels, 8 brushes, 27 generate, 36 notes,
34 dungeon -- 498 checks, all passing, plus `battle`, over two full back-to-back
rounds on the finished tree.

---

## 2026-09-26 — notes with a key beside the map, and other people's files

Anthony's working copy matched `origin/main` across all 71 tracked source files
(the `.pyc` files git also tracks were not compared), so this was a feature
day. The baseline was green: 388 checks across thirteen suites, plus `battle`.

**Review.** Three readers in parallel again -- renderer and generator, server,
front-end state -- turned up twenty candidates, one already on the known list
(map-aging's stains) and the rest each reproduced on a running copy before
anything was changed. Sixteen were fixed. Every fix has a check,
and every check was run against a pristine clone of `origin/main`: 8 of the 9
new guard checks and 13 of the 14 new regression checks fail there. The one
that passes on each is a precondition -- *the editor's own files are left
alone* beside the sandbox check, and *the label is picked up* before the
dropdown checks. Two drafts passed on the unfixed tree for the wrong reason and
were rewritten, not kept: the region-colour check set its colour with a `change`
event a colour input never hears, and the empty-label check depended on the
step before it having failed.

**Fixed, server side.**

- *A file in an art pack could drive the whole API.* Pack and map folders were
  served from the editor's own origin with no sandbox, so an SVG or HTML file
  with a script in it, opened as a page, ran as the editor: same origin, an
  Origin the guard accepts. Reproduced end to end: a stamp SVG created a
  project. `/assets/` and `/projects/` now carry `Content-Security-Policy:
  sandbox` and `nosniff`; an `<img>` or a canvas ignores both, so the editor's
  own use is untouched. Extensions are code by design and are left alone.
- *A NaN anywhere on disk stopped the editor starting.* Python reads `NaN`,
  `Infinity` and `1e999` and writes them back out; `JSON.parse` refuses all
  three. One in a `pack.json` took `/api/packs` -- read at boot -- with it; a
  `width: 1e999` saved with a 200 and then emptied the Projects tab.
  `safe.loads`/`safe.load` refuse them, every loader and every request body goes
  through them, and a body that does not parse is now a 400 from one place
  (`api._body`) rather than a 500 from whichever handler read it.
- *Listed maps that would not open.* `list_projects` checked less than `read`,
  so a map with no layers was listed, and when it was the newest the editor
  reopened it on launch and came up with no document; a folder named `Old Map
  (copy)` was listed and could be neither opened nor deleted. The list applies
  `read`'s tests now, `read` requires string layer ids as the save's sweep
  already did, and boot falls back to a blank map if the reopen fails anyway.
  That fallback should also cover the hand-off's "deleted last-open map stops
  the editor booting", but that exact case was not reproduced today.
- *Importing `tree (1).png` was a 400.* `import_asset` validated the stem with
  `slug` instead of tidying it with `slugify`.
- *An export name of 64 four-byte letters was a 500*, past the 255-byte file
  name limit. Capped by bytes, and the name now goes through `under()` -- the
  hand-off asked for that on the day `.md` joined the allow-list, which is today.

**Fixed, in the editor.**

- *Pressing ] mid-stroke made the stroke wider than `op.size`*, breaking the
  invariant every box relies on: clipped on screen, and on the landmass an undo
  that left 32,931 pixels of ghost land in the mask. `move()` reads `live.op.size`.
- *A one-pixel seam round every landmass stroke.* The composite box is padded by
  an ink width of 2.5, and a fractional clip half-blends its outline: 105,786
  channel values on screen differed from a full composite. `compositeAll` rounds
  its box out to whole pixels. That box only copies from finished canvases and
  never reaches `applyStroke`, so it is the safe kind (hand-off section 12).
- *Keys typed in a focused dropdown went to the tools.* Delete in a label's
  Style menu deleted the label; "w" to reach Water picked up the Wall tool.
- *A half-drawn wall, path or region carried over into the next map*, and Enter
  committed the old map's coordinates into it. Tool state is cleared on
  `'document'`.
- *A label emptied in the Selected panel became unclickable* (no text, no hit
  width). The panel refuses an empty label text, and an empty note title.
- *The region colour menu went dead* the first time a custom colour was picked.
  Whichever of the two was touched last now wins; settings from before keep the
  old rule.
- *Generate land with the seed box emptied* re-rolled on every preview redraw
  and committed a third seed nobody had seen. It falls back to one held seed,
  shown as the placeholder.
- *The palette's scale-bar toggle was never saved*; the coordinates extension's
  *Show or hide* command made its layer hidden on first use; and the coordinates
  did not follow a change of grid size (`regrid` now rebuilds extension layers).

**Written up rather than fixed.**

- *Generate land's Replace keeps every dead op.* Each replace appends a `clear`
  and the new land, so four replaces left ten ops and 37 kB replayed on every
  rebuild. Dropping the old ops is safe for undo, but it is a change to
  yesterday's stated design, so it is left for a day that decides it.
- *The Fill shape box is smaller than its feather blur* (30 px against about
  42 px at Feather 1), a faint hard edge. Live and reload agree, so invariant
  (a) holds; it feeds `applyStroke`, so it is the dangerous kind of box.
- `tools/import_folder.py --group ../x` joins a CLI argument into a path without
  `under()`. Local trust only.
- Git tracks `server/__pycache__/*.pyc` and `tools/__pycache__/*.pyc` despite
  `.gitignore`. `git rm --cached` them when convenient.

**The feature: notes, with the key beside the map.** Second in line on
2026-09-25, and the research agreed today: Inkarnate's own feedback board has a
*Notes export* request, Dungeondraft numbers rooms with the plain text tool, and
Foundry, Azgaar and LegendKeeper all have pins -- but nobody puts the key on the
exported picture, and a numbered map without its list is half a thing at the
table. Rejected today: GM/player export as its own feature (a hidden notes layer
now does the useful half of it), prefabs and copy/paste (larger, and a change to
the Select tool), print tiling (a PDF writer, verified by printing), elevation
(touches coast, shelf and lighting at once), and a dungeon generator.

- A `notes` layer kind; no map kind starts with one, and the Note tool's panel
  offers to add it, as the Region tool does. It goes on top of the stack, above
  the paper, because a pin under the vignette is a pin you squint at.
- A note is `{ id, x, y, title, body, color }`. **The number is not stored**: it
  is the note's place in its layer, so the pin, the list in the Layers panel and
  the key cannot disagree, and deleting note 2 renumbers the rest everywhere at
  once. Each notes layer counts from 1 -- which keeps a layer drawable from that
  layer alone -- and a map with two gets a heading per layer in the key.
- The Note tool (N) places a pin through a title-and-note dialog, one undo step.
  Select picks a pin up by clicking it, drags it and deletes it; the Selected
  panel edits title, note (a new `textarea` field type) and colour. The Layers
  panel lists the notes in order, and clicking one selects it and brings it into
  view if it is off screen. Pin size and *Show titles beside the pins* are
  layer settings.
- The export dialog offers, when there are visible notes: *Include the note
  pins*, *Set the key beside the image*, and *Also write the key as a Markdown
  file*, named after the image the server actually wrote (`map-2-key.md` beside
  `map-2.png`). The key strip is measured from the image, so a half-size export
  gets a half-size key, and a key longer than the map runs on below it. A hidden
  notes layer is neither drawn nor keyed, and the dialog stops offering it --
  that is the players' copy.
- `R.drawPin`, `R.withKey`, `R.centreOn`, `noteKey`, `keyMarkdown` and
  `NOTE_DEFAULTS` are new exports; `api.tools.selectObject` is new in the
  extension API (additive; `API_VERSION` stays 1).

**Tests.** A new suite, `test/notes.mjs` (36): the layer and where it goes, the
dialog and cancel, the pin in its colour, undo and redo, the list and selecting
from it, Selected-panel edits one undo step at a time, the empty-title refusal,
moving by the pin, renumbering in the key, the list and the drawn pin, titles
beside pins, pins left out of an export, the hidden layer leaving the key and
the dialog, the real export writing a wider PNG and a matching `-key.md`, a key
that runs below the map, two layers, and the round trip. `guards.mjs` 44 -> 53,
`regress.mjs` 44 -> 58. Looked at in screenshots: the editor with pins, the
Selected panel on a note, and an exported key.

**Tests:** 82 verify, 37 props, 29 lighting, 27 hex, 25 pro, 25 regions, 16 ext,
16 theme, 53 guards, 58 regress, 8 labels, 8 brushes, 27 generate, 36 notes --
447 checks, all passing, plus `battle`, over two full back-to-back rounds.

---

## 2026-09-25 — land from a seed, and a fill that follows the coast

Anthony's working copy matched `origin/main` across all 69 tracked source files,
so this could be a feature day. The baseline was green: 342 checks across twelve
suites, plus `battle`.

**Review.** Three readers in parallel again — the renderer and lighting, the
server, and the front-end state — turned up about twenty candidates. Each was
checked against the code before anything was changed, and every one that was
fixed has a check that was run against a pristine clone of `origin/main` and
**failed there**: 8 of the 9 new guard checks and 7 of the 10 new regression
checks, and all three of the new "fill follows the land" checks against the
current tree with only that fix reverted. The four that pass on both do so on
purpose — they are preconditions: *while localhost by name is still answered*
for the Host checks, and in `regress.mjs` that the light snapped onto the wall,
that unticking Lit puts it out, and that undoing the delete brings the painted
layer back.

**Fixed, server side.**

- *DNS rebinding could read every map.* The Origin guard stops another site
  driving the API, but a page on `attacker.example` that re-points its own name
  at 127.0.0.1 is same-origin with the server, and a same-origin GET carries no
  Origin at all. `/api/state`, `/api/projects` and each map came back 200 to
  `Host: attacker.example:7871`. Any request whose `Host` is not
  `127.0.0.1:<port>` or `localhost:<port>` is now refused with 421 and the
  connection closed, ahead of the routing split like the other guards — a
  rebound page can read static files under `/projects/` just as well. A request
  with no Host at all is not a browser and is left to the other guards.
- *A document nested ~980 deep saved and then broke the Projects tab.* It
  parsed, `projects.write` replaced `project.json`, and the reply — which echoes
  the document two levels deeper — ran out of stack: a 500 for a save that
  landed. The file on disk then raised `RecursionError`, which is a
  `RuntimeError` and not the `ValueError` the loaders catch, so `GET
  /api/projects` went 500 and the whole tab emptied. `write` now refuses
  anything nested more than 64 deep before it makes a folder (a real map is
  about seven), and the four JSON loaders — projects, packs, extensions and
  `config.json` — catch `RecursionError` too.
- *A thumbnail for a deleted map recreated its folder.* `write_blob` made the
  folder it was writing into, so a thumb landing after another tab deleted the
  map left a folder holding only `thumb.png` — invisible in the Projects tab,
  and enough for `unique_slug` to avoid that name for good. The same class as
  the `projects.write` fix of 2026-09-24. Refused with 404 now.

**Fixed, in the editor.**

- *Undoing a Selected-panel edit of a field the item did not have did nothing.*
  Light ops are placed with no `on`; untick Lit, press Ctrl+Z, and
  `Object.assign(item, before)` — which never deletes a key — used up the step
  and left the light out. Same for a stamp's first Opacity and several region
  and label fields. Keys the snapshot lacks are removed first now.
- *A light standing on a wall lit nothing.* Every ray hit the wall at `t = 0`
  and the visibility polygon collapsed to a point. Snapping puts lights exactly
  there — a diagonal wall crosses a square's centre, and hex half-snapping lands
  on corners. A wall through the light itself is now taken as not in the way.
- *Deleting the painted layer, then undoing twice, left the stroke on screen and
  took it out of the file.* The 2026-09-24 fix covered every other layer's
  entries but not the deleted layer's own: the delete dropped its canvases, the
  undo rebuilt it into fresh ones, and its own paint entry then restored into
  the orphan. `forgetLayer` now returns what it dropped and `adoptLayer` puts
  the same canvas objects back; the entry is charged for holding them.
- *Clearing the landmass left the old coast's ink cached.* `renderLand` returned
  on an empty layer before it wiped the ink, and the next stroke nearby tinted
  across the stale cache: 13,166 pixels of old coastline against a rebuild.
- *Ctrl+Z while typing undid the map*, and the history change then rebuilt the
  Selected panel and threw the half-typed text away. Text fields keep it now.
- *Ctrl+Z with nothing to undo marked the map unsaved*, prompted on close and
  had autosave rewrite an identical file. Undo and redo count as edits only when
  they moved.
- *Delete on a selection that had been undone away* pushed a dead entry that
  threw away the redo. The Select tool asks `selectedObject()` first.
- Bare `markDirty()` with no autosave rearm in the Landmass ground picker and in
  both bundled extensions; the coordinates extension's sliders and colour now
  commit on release, since each tick redrew text in every cell of the grid.

**Written up rather than fixed.** Each is real by reading; none was fixed today.

- *map-aging's stains are not in the document.* The command draws straight
  onto the paper canvas, so they vanish on reload and on any paper rebuild, and
  undoing after such a rebuild restores a snapshot with the old vignette in it.
  Fixing it means storing the ageing as paper-layer data — a change to a worked
  example's design, not a patch.
- *Reload extensions leaves extension layers blank* until something invalidates
  them: `loadExtensions` re-registers the kind but, unlike the per-extension
  toggle, neither rebuilds the orphaned layers nor emits `'layers'`.
- *A `setup()` that throws after registering things leaks them*, since the
  extension never reaches `extensions.loaded` for `unloadExtension` to find.
- *Only the first walls layer casts shadows or exports sight lines*
  (`wallSegments` and `toUVTT` use `find`), though every walls layer draws.
- *A save with no `layers` key sweeps every blob and leaves an unopenable map.*
  Not changed, because `guards.mjs` deliberately asserts that saves with
  `layers: null` and `layers: []` succeed; refusing them is a contract change.
- Saved files are created 0600 (`mkstemp`), which matters on a shared folder;
  `tools/import_folder.py --name starter` overwrites the starter pack; Windows
  device names (`nul`, `con`) pass `SLUG_RE`; a non-numeric `port` in
  `config.json` crashes startup outside the `OSError` fallback; a hex grid with
  an offset over one column leaves an edge without lines.

**The feature: land from a seed.** The 2026-09-24 research named seeded
generation the largest category gap, and today's check agreed: Wonderdraft's
Landmass Wizard, Inkarnate's World Generator (whose feature board has requests
for more control over it), Azgaar's heightmap templates and Watabou's whole line
all start you at something to push around, and Cartograph started you at a
blank page. Rejected today: pins with an exported key (good, and next in line —
it needs the export allow-list and `safe.py` work), prefabs and copy/paste (a
larger change to the Select tool), print tiling (a PDF writer), and GM/player
export (small, and better paired with pins).

*Generate land…* sits at the top of the Landmass panel and in the palette. A
dialog with a live preview offers a seed (typed, or re-rolled as three readable
words), eight shapes — one continent, a single island, an archipelago, scattered
lands, and a coast to each compass point — land share, feature size, how ragged
the coast is, whether to keep clear of the frame, and whether to replace or add
to the land already there. The decisions worth knowing:

- **The document is ops, so the height field is not stored.** It is
  thresholded, traced into closed rings with marching squares, simplified with
  Douglas-Peucker, and written as one ordinary landmass op:
  `{ t: 'stroke', mode: 'shape', shape: 'generated', rings: [[x, y, …], …],
  gen: {…settings}, points: [corners] }`. The rings are saved, not just the
  seed, so a map reopens pixel-identical even if a later generator draws that
  seed differently; the settings are kept beside them so the result can be read
  and re-rolled. A continent is about 8 kB. `points` holds the extent's two
  corners, which is what every existing box function already reads, so nothing
  downstream needed teaching.
- **Rings are filled even-odd**, in one new branch of `applyMaskStroke`, so a
  lake inside a continent and an island in the lake come out right without
  anyone deciding which ring is which. Everything after the mask — the shelf,
  the ink, the texture, the eraser — is the existing landmass pipeline.
- **Sea level is picked by rank**, so *Land 40%* is forty per cent whatever the
  seed did to the heights (40.3% measured).
- **The trace is padded** with a ring of edge heights carried 24 px past the
  frame and then deep sea, so every contour closes, and land that meets the
  frame carries on past it instead of growing an ink line along the border.
- **Replace is a `clear` op then the new land**, which the mask replay has
  always honoured, so the step undoes to exactly the land that was there.
- Noise is hashed value noise with a domain warp and each octave turned against
  the last. Before the base octave was turned too, several seeds on the
  tuning sheet had a ruler-straight north-south coast; the tuning was done against a sheet of
  seeds for every shape, in a screenshot.

**And a fill that follows the coast.** A Fill set to *Inside the landmass* was
already meant to follow a redrawn coast, and did not: it is baked into its
raster layer like any stroke, and nothing redrew that layer when the mask
changed — the generator would have made that obvious on the first click.
`followLand()` rebuilds every paint layer holding a land- or sea-bound fill, and
is called from `invalidate` on a landmass and from the Landmass brush's commit,
undo and redo; a paint entry on such a layer rebuilds instead of restoring a
snapshot taken against the old coast. Separately, `setDocument` rebuilds the
landmass first, because `doc.layers` is bottom-first and a fill layer *below* a
see-through landmass was rebuilt against an empty mask on opening, and vanished.
Measured: 94,501 samples differed from a rebuild after regenerating with the
fix reverted, and 1,378 after one brush stroke; none with it.

**Tests.** A new suite, `test/generate.mjs` (27): determinism to the byte, the
op's shape and size, the dialog and its preview, cancel, the land share, edge
clearance, the eraser on generated land, the round trip, replace and add with
undo and redo to identical pixels, a west coast meeting the frame without a
coastline, a lake as a hole, the fill following regeneration and the brush, the
load order, and the palette. `guards.mjs` 35 → 44, `regress.mjs` 34 → 44.

**Tests:** 82 verify, 37 props, 29 lighting, 27 hex, 25 pro, 25 regions, 16 ext,
16 theme, 44 guards, 44 regress, 8 labels, 8 brushes, 27 generate — 388 checks,
all passing, plus `battle`, over two full back-to-back rounds.

---

## 2026-09-24 — a properties panel, and a paint layer that would not go away

Anthony's working copy matched `origin/main` byte for byte across all 66 tracked
source files, so this could be a feature day.

**The baseline was not quite green, and the reason is worth reading.**
`test/pro.mjs` failed one check — *hiding a group hides its members* — against a
pristine `git clone` as surely as against the working tree, so it was not a
regression in the program. The preset section of that suite reloads the page to
prove a preset outlives it, and **a new map lives only in memory until the first
save**: `newMap` posts nothing to the server, `app.slug` is null until
`saveProject` runs, and autosave does not fire for fifteen seconds. So the
reload did not bring "Pro Workbench" back at all — it reopened whatever map was
last written to disk, which is the *previous suite's*. The group section then
grouped and hid layers on that map and measured it. It passed for as long as the
inherited map happened to have paint on a raster layer and failed the first day
it did not, a long way from the cause. That is the same poisoning `newMap` and
`ready` exist to stop, arriving through a reload rather than through omission.
The section now makes its own map and paints on it, with a precondition check
saying so, which is what its neighbour is measured against.

**The feature: changing a thing after it has been drawn.** Research first —
Dungeondraft treats its Selection Tool as the primary property editor, Azgaar
opens a properties window on any marker, Foundry gives every map note a config
dialog, and Inkarnate, which largely does not have this, has a stamp-tool
feature board dominated by requests for it. Cartograph had fifteen tools writing
six op kinds, every one of them fully-specified JSON carrying exactly the fields
a panel would expose — and no way to reach any of them. A region's colour, a
road's width, a label's wording, a door's kind and a lamp's reach were all fixed
at the moment the tool committed them, and the only way to change one was to
delete it and draw it again. This is the gap against the baseline rather than an
addition on top of it, and it is the only candidate on the list that retrofits
six landed features at once.

There is a **Selected** panel at the top of the right rail, there only while the
Select tool is holding something. Three things about it were decisions.

It is **one table, not six hand-written panels**. Every field goes through a
single `editObject`, so the two mistakes this invites — a colour input firing on
every tick of a drag inside the picker, and an undo entry that hands the item
back the snapshot's own arrays — are one fix each rather than six. Every
expensive control carries `commit: true`; the undo entry deep-copies in both
directions; an edit that changes nothing pushes no entry, because at 32 slots a
dead one evicts a real step.

Edits go through **`R.invalidate(layer)`**, not `compositeAll`. That matters for
exactly one case and it is the case the suite measures: turning a door into a
window has to lift the shadows behind it, and `invalidate` is the route that
relights. A light's Bright and Dim are shown in **map units and stored in
pixels**, the conversion `unitPx()` makes, so a light edited here is worth the
same as one placed there.

`hitTest` learnt about **walls**, which it did not cover at all, so a wall can
now be picked up and restyled. Hit testing on a wall is by its points — a
straight one has exactly two — which is why the suite grabs it by reading the op
rather than by clicking where the drag started; snapping has moved the ends onto
the grid by then.

The panel sits **first in the rail**, above Layers. It is what you are working
on at that moment, and the Layers panel is long enough to push anything under it
off the bottom of a short window — which is exactly what happened to the first
version, and was obvious in a screenshot and invisible in the source.

**Two bugs that lost work.** Both were found by reading and then reproduced.

*Undoing past a layer delete left the paint on the canvas and took the ops out
of the document.* `deleteLayer`'s undo called `R.setDocument(app.doc)`, which
empties `layerCanvases` and mints fresh ones — and every painting entry below it
in the stack is a closure holding the canvas it snapshotted. The next undo wrote
its pixels into an orphan while still splicing the op out of `layer.ops`, so the
stroke stayed on screen and left the file; the next save wrote a map without it.
Measured on the unfixed tree the flattened map was byte-for-byte unchanged while
the ops were gone. The undo now rebuilds just the layer it put back, which is
the only one whose canvas was dropped. `resizeDialog` has the same shape and no
targeted fix is available — every canvas really is replaced — so it clears the
history, as opening a map does.

*Narrowing a coastline left a band of the wider one behind.* `repaintLand`
clears only the rectangle it is about to draw and grew that rectangle from the
*current* shelf and ink widths. Drag *Shallow width* from 120 down to 2 and the
wider band falls outside the clear and stays on the canvas, in 64-px steps,
until something forces a full rebuild — and a full rebuild clears the whole
canvas, so the map did not come back from disk the way it was on screen. That is
invariant (a). There is a `coastReach` map now: cleared as far as the coast has
ever reached on that layer, drawn as far as it reaches now. The box is still
snapped to `SHELF_GRID` inside `paintLand`, so widening it by whole grid steps
moves nothing the shelf downscale depends on — this is not the `opBox` change
that was reverted yesterday, because nothing here feeds `applyStroke`. Measured
against a full rebuild of the same layer: 595,585 bytes differed before, none
after.

**The stroke under the cursor was not the stroke that got committed.**
`strokePath` picks a different rasteriser depending on whether `op.widths` is
there: with widths it stamps discs along the straight chords between points,
without them it strokes the corner-cutting spline. `endPaint` deletes a uniform
widths array — and `dynamicWidth` returns a flat `size` for every point on a
mouse, because only a pen has pressure to read. So that was *every ordinary
stroke*: angular under the cursor, smooth the instant the button came up. The
comment justifying the deletion said it was "a different rendering path for no
difference at all", which was the wrong half of true. The live preview drops a
uniform array too now, so both sides take the spline. Nothing committed changed,
which is why no fingerprint moved; 35,579 samples moved between preview and
commit on the unfixed tree, none after.

**Server robustness, four things that answered 500 where they should have
answered 400 or nothing at all.** `projects.write` made
`projects/<name>/layers/` and *then* reached the line that rejects a body which
is not an object, so every refused PUT left a folder behind — invisible in the
Projects tab and enough to make `unique_slug` walk away from that name for ever.
`/api/open-folder` put an unhashable `which` straight into a dict lookup.
`disabledExtensions` holding anything but a list took **both** extension
endpoints down with "not iterable", which empties the Extensions tab and leaves
no way to repair it from inside the program; a bare string there was worse,
exploding into its own characters and being written back that way. And
`load_config`'s "config.json ignored" net caught `OSError` and `ValueError` but
not the `TypeError` that `dict.update` raises on valid JSON of the wrong shape —
so a `config.json` holding `5` or `[1,2]`, which is what a crash during
`save_config`'s truncating in-place write can leave, stopped the program
starting at all.

**Three races, fixed and not covered by a check.** `sweep_blobs` ran `os.remove`
unguarded, *after* `projects.write` had already replaced `project.json` — so an
autosave landing on top of a manual save had both threads removing the same
stale blob and the loser reported a failed save for one that was on disk and
complete, which skips `markDirty(false)` and leaves the document dirty for good.
`write_blob` used a fixed `<name>.tmp`, one name per blob rather than one per
write: the identical bug `projects.write` was given `mkstemp` for, twelve lines
below it. `projects.delete` surfaced the loser of an `isdir`-then-`rmtree` race
as a 500 rather than a 404. All three now behave. **No check went in for any of
them**: the drafts passed against a pristine clone as readily as against the
fixed tree — this container serialises them too well — and one of them reset the
connection under load. A check that cannot fail is a lie about the program, so
they were deleted rather than kept, as the dabs-box assertion was yesterday.
Worth re-attempting on real hardware.

**Smaller things, all of them things you would meet.** `markDirty` and
`scheduleAutosave` travel together, and sixteen places in `ui.js`, three in the
command palette and the project-rename field called the first without the
second — so an undo, a jump in the History panel, a rename, a layer opacity or a
coast colour set after the last autosave had fired marked the document dirty and
rearmed nothing, and the file on disk kept what had been changed away. The
scatter preview drew without the layer's style, so a run of trees previewed flat
and gained every drop shadow and tint at once on release. `[` and `]` wrote the
brush size straight into the settings bag instead of through `setToolSetting`,
so it never reached `localStorage` and reverted at the next launch. A stamp
whose variant finished decoding after pointerup was in `project.json` and
missing from the map, because the warm handler asked for a redraw rather than a
rebuild and `renderObjects` skips an asset `imageNow` has not decoded. `toUVTT`
threw on a degenerate wall where `renderWalls` and `wallSegments` both skip one.

**Tests.** One new suite and six new assertions elsewhere, 342 in all.
`test/props.mjs` (37) is the feature: the panel absent with nothing picked up,
a region picked up by its border and its five fields offered, a colour change
reaching the op *and* the map, one undo step named for what it changed, a
re-set of the same value pushing nothing, undo restoring the colour and the
pixels and the control, select and text fields writing through, a label
reworded and resized, a path widened, the panel going away when another tool is
picked up and when the selection is deleted, the whole lot surviving a save and
a reload, a wall picked up at all, a door turned into a window *and the light
coming through it*, undo putting the shadow back, a light's radii reading in
feet while stored in pixels, and a wider dim radius lighting what it now
reaches. Three new checks in `regress.mjs` and three in `guards.mjs`. All six
were run against a pristine clone of `origin/main`: **6 of 6 fail there**, and
`props.mjs` cannot run there at all — there is no `#panel-selection` to ask
about. Two region measurements were rewritten rather than kept as first
written: one sampled a point outside the territory entirely, and the first
colour was another blue over a blue sea, which is a check that cannot tell the
tint from what is under it. The light check moved to a 40x30 battle map,
because on the default 20x15 room every corner is already inside a torch's
reach and "it lights further" cannot move.

**Tests:** 82 verify, 37 props, 35 guards, 34 regress, 29 lighting, 27 hex, 25
pro, 25 regions, 16 ext, 16 theme, 8 labels, 8 brushes — 342 assertions, all
passing, plus `battle`, over two full back-to-back rounds.

**Not done, deliberately.** The extension API is additive only and
`API_VERSION` is still 1: `api.tools` gained `selectedObject()` and
`clearSelection()`, and there is a `'selection'` event. Three findings were
written up rather than changed. The layer **Opacity** slider is the only range
field in the Layers panel without `commit: true` and runs a full-map
`compositeAll` on every pointer tick — but live feedback is most of the point of
an opacity slider, so that is a judgement call rather than a defect, and it
belongs to whoever decides which way it should feel. The Shape tool commits with
`live.box`, the union of every frame, while a reload replays it with `opBox`
alone, so dragging an ellipse out and back in before releasing keeps a little
more of the feather's tail than the reload reproduces; it is sub-visible above
about Feather 71% and it is squarely in the territory of yesterday's two
reverted box changes, so it was left alone. And the handler sets no socket
timeout, so sixty connections that declare a `Content-Length` and then dribble
one byte pin sixty threads indefinitely — reproduced, bounded by this being a
desktop app, and a behaviour change to the request path that deserves its own
day rather than a corner of a feature day.

---

## 2026-09-23 — regions, and two fixes that were not one-liners

A feature day. Anthony's working copy matched `origin/main` byte for byte and
the baseline was green twice over — 258 assertions across ten suites — so this
was the first day since the backlog emptied that could add something.

**The Region tool.** Click round the border of a territory, press Enter, give
it a name: a tinted area, an outline and the name set across the middle of it.
Kingdoms, duchies, the reach of a forest. Wonderdraft has regions, Azgaar has
states and provinces, Inkarnate gets there with brushes; Cartograph had no
`regions` layer at all, and the region-map half of the program has had the
least attention of the three kinds. It is pure canvas, a new layer kind and a
tool, so it costs the founding constraints nothing.

Three things about it were decisions rather than defaults. The fill is a
**tint** at 28% rather than paint, because a political boundary that hides the
terrain under it is worse than useless on a map you are also meant to read;
that is why the suite asserts the parchment still shows through rather than
merely that something changed. The outline is a **closed spline**, the same
quadratic-midpoint curve the paths use but wrapped, so a territory does not
show the corner where you happened to start drawing it. And the name sits at
the **area-weighted centroid**, not the mean of the vertices: the mean drags
towards whichever stretch of border you clicked most finely and lands outside
anything crescent-shaped. Borders are solid, dashed, dotted or off — an area
with no agreed edge is a real thing to want to draw.

A region map does **not** start with a regions layer. Picking the tool on a map
without one gets the panel's existing offer to add it, which is how the wall and
light tools already work, and it leaves every existing map and every existing
suite's layer stack untouched.

Regions come with the Select tool for free, because it moves anything with a
`points` array — grab any point on a border and the whole outline follows. Hit
testing is by border point and deliberately not by the filled area: a region
covers half the map, and a fill you can grab is a trap over everything under it.

**Two bugs found on the server that stopped the editor booting.** Neither is
about shape, which is what last two days' guards were about, so neither was
caught. `png.dimensions` did a bare `open()`, and `_walk_loose` calls it for
every `.png` it finds — so a broken symlink, an unreadable file or a cloud
placeholder in any pack folder raised `OSError` out of `/api/packs`, and
`boot()` reads the library, so the whole editor came up as *"Cartograph could
not reach its own server."* One unreadable file, wrong message, no editor.
`index()` now reports a bad pack as broken and keeps the rest. Separately,
`urlparse` raises `ValueError` on an absolute-form target with a malformed IPv6
literal, and it ran as the first statement of `_handle`, before any of the body
handling — so the handler died without writing a byte and printed a traceback
for every one. That is the same shape as the NUL-byte hole `safe.under()`
documents, one layer up. It goes through `_refuse` now, like every other early
return in that function.

**A save that landed and reported failure.** `api.py` built its blob keep-list
with `doc.get("layers", [])`, which does not cover an explicit `"layers": null`,
and `sweep_blobs` concatenated `id + ".png"` without checking the id was a
string. Both raise *after* `projects.write` has already replaced
`project.json`, so the map was on disk and the editor was told the save had
failed — which means `markDirty(false)` is skipped and the document stays dirty
for good. And `projects.read` had none of the shape checking `list_projects`
has, so a hand-edited map went straight to `openDocument` and threw outside any
`try`. That one is half of the known "a deleted or malformed last-open map stops
the editor booting"; it is refused with a 404 now rather than handed over.

**`slugify` threw away every long map name.** `SLUG_RE` caps the whole string
at 64 characters and the match was tested against the *untrimmed* text, so
anything longer failed and fell back — one long title saved to
`projects/untitled`, the next to `projects/untitled 2`. `text[:64]` was dead
code. It trims first now. It also did `(text or "").strip()` on whatever the
request body held, so a name that was a number was a 500 out of the one helper
that exists to be the safe front door for untrusted text.

**Smaller things, all of them things you would meet.** A click with the Shape
tool that never dragged pushed a "Fill" step that undid nothing — at 32 slots
that quietly evicts real steps — and wrote a zero-area op into the map that was
replayed on every rebuild afterwards. The Light tool's *first light turns the
night on* was tested on the ambient value rather than on whether the layer held
any lights, so pulling Darkness to nought to look at the art underneath snapped
the map back to 80% night on the very next light placed. `toUVTT` exported a
hidden walls layer's sight lines while the lights half of the same export
checked visibility, so a tabletop got barriers for walls that were not in the
picture. `path.finish()` had no null-layer guard, so locking the paths layer
part way through a route threw and lost it. Four colour pickers — the coast Ink
and Shallow, the lighting Night and the grid Colour — ran a full repaint or
relight on every tick of a drag inside the picker; the objects panel had been
fixed for exactly this and these were missed. The land mask ignored `op.widths`
while its own preview honoured them, so a tapered coastline snapped to full
brush width the instant you let go.

**A map holding a layer kind nothing knows about now opens.** `LAYER_KINDS[
l.kind].paint` was dereferenced unguarded in `openDocument`, `paintableLayers`,
`layerRow` and `deleteLayer`. Open a map that uses a kind from an extension that
is switched off or has been removed and it threw before anything was drawn —
and the layer could not then be reached to delete it either, which is the state
you are most likely to be in when you meet this. There is a `kindOf(layer)` in
`doc.js` now that returns a usable stand-in.

**Two fixes attempted and reverted, which is the more useful half of today.**
Both looked like one-line corrections of a stated invariant and both turned out
to be contract changes.

*Invariant (c), live strokes.* `paintLive` computes its box from every point in
the stroke, not the segment just drawn, so it grows monotonically and each frame
of a drag allocates two canvases the size of the whole stroke and re-composites
every layer over all of it — exactly the slowdown the comment three lines below
it warns about. Taking the box from the last two points instead made the mid-drag
erase preview stop being pixel-identical to the committed result: `applyStroke`
draws the path into a canvas the size of the box it is handed, so a per-segment
box clips the soft brush's blur at its own edge and leaves a faint seam at every
segment boundary. The measured distance went from 0 to 57. Doing it properly
means letting `applyStroke` draw into a padded canvas and blit only the middle.
Put back, with the reasoning in the comment.

*`opBox` under-measures a scatter stroke.* A dab is thrown up to `size*jitter/2`
off the path and drawn at up to `0.4*size*(1+sizeJitter)` radius, against a box
grown for a stroked line — about 94 px where the real reach is ~133, so the
outermost dabs are sliced off along a straight edge. Growing the box **broke
invariant (a) intermittently**: `brushes.mjs`'s "reloads pixel-identical" failed
3 runs in 5 against 0 in 9 on a pristine clone. `opBox` sizes the canvas
`applyStroke` allocates, so changing it changes how much geometry is available
to the blur — and the incremental paint and the full rebuild stopped agreeing.
The reach and the live paint box have to move together. Reverted; the clipping
is real and is now a known issue rather than a guess.

That second one is worth the next run's attention for the general lesson: in
this renderer a box is not only a clip, it is the size of the canvas the blur
runs in, so widening one on its own changes pixels.

**Tests.** Forty new assertions and one new suite. `test/regions.mjs` (25) is
the feature: the tool, the offer to add the layer, four clicks making one
region, the tint reading as a tint, the name drawn at the centroid with its
halo and taken off again by *Show names*, two points making nothing, Escape
abandoning the outline, undo and redo, dragging a border point, and the round
trip. Seven new checks in `guards.mjs` and eight in `regress.mjs` for the bugs
above. All fifteen were run against a pristine clone of `origin/main`: **7 of 7
new guard checks and 7 of 8 new regress checks fail there.** The one that passes
on both trees is kept deliberately — "the first light turns the darkness on" is
the precondition that makes "and a later one leaves it where it was put" mean
anything, and it would fail if the fix over-corrected. One draft check was
thrown away rather than kept: the dabs-box assertion, because its fix was
reverted and a check for behaviour the program does not have is a lie about it.
Three checks in the regions suite were rewritten rather than kept as first
written — they were measuring the name's halo, comparing two different points,
and counting the blue sea as dark ink.

**Tests:** 82 verify, 29 lighting, 27 hex, 24 pro, 32 guards, 31 regress, 25
regions, 16 ext, 16 theme, 8 labels, 8 brushes — 298 assertions, all passing,
plus `battle`, over two full back-to-back rounds.

**Not done, deliberately.** The extension API is untouched: `API_VERSION` is
still 1, `regions` is a core layer kind, and `REGION_BORDERS`, `REGION_DEFAULTS`
and `regionCentroid` came to extensions for free through `api.render`, so
`EXTENSIONS.md` needed no change. Regions have no per-region editing panel — you
set the colour, fill and border on the tool before you draw, and changing one
afterwards means deleting it and drawing it again. That is the obvious next
slice and it wants the Select tool to grow a properties panel, which is a piece
of design rather than an addition. The asset-id collision across sub-folders
(`terrain/rock.png` and `stamps/rock.png` both becoming `user/rock`) was left
alone on purpose: the fix changes the ids of assets already on disk, so it would
break saved maps that reference them, and it needs a migration rather than a
patch.

---

## 2026-09-22 — the guard that was only half a guard

A review day, and not by choice. The baseline was green — 239 assertions across
ten suites, twice — so this should have been a feature day. It stopped being one
about twenty minutes in, when the Origin guard turned out to be walkable past
again by a route yesterday's fix never covered. Everything below is a bug that
was in the program this morning; nothing was added.

**The Origin guard, round two.** Yesterday the refusal machinery was built and
the `/api/` path was routed through it: settle the body length first, hang up
rather than answer, refuse chunked with a 411. All of that is still correct.
But it was put *inside* the `if path.startswith("/api/")` branch, and eight
lines below it sat the static path's `if method != "GET": return self._send(405,
…)` — which answers, does not read the body, and does not close the connection.
Same keep-alive socket, same desync, same result: the body is parsed as the next
request, that one carries no `Origin`, and it sails through. Reproduced on the
running program: one connection, a cross-origin `POST /not-api` whose body was a
second request, and `projects/SMUGGLED/` appeared on disk. A CORS-simple `fetch`
with `Content-Type: text/plain` sends exactly those bytes with no preflight, so
any page the user had open could reach every mutating endpoint — the same full
exposure as yesterday, through a different door.

A plain `GET` with a body had it too, for the same reason: the static branch has
no use for the bytes, but not reading them is what lets the next parse find a
request in them. The lesson is that the guard cannot live in one arm of the
routing split, because the socket does not know which arm was going to answer
it. The length check and the refusal now run *before* the split, the 405 goes
through `_refuse`, a static GET drains its body, and `do_OPTIONS` refuses
chunked rather than leaving it behind. Two `Content-Length` headers that
disagree are refused too — we would have read one of them and left the
difference on the wire, which is the same bug wearing a hat.

**One bad file, three empty libraries.** `read_pack` checks that the manifest is
an object and that `assets` is a list, and then does `"/" not in a.get("id", "")`
— so an asset whose `id` is a number reaches `"/" not in 123` and takes the
whole `/api/packs` call down with a `TypeError`. Every good pack on disk
disappears because of one bad file, which is precisely what the comment three
lines above says it is guarding against. `extensions.index` had the same shape
(`entry["id"] not in disabled` with an unhashable id) and so did
`projects.list` — there the `try` covers the parse but not the use, so a
`project.json` holding a bare list raises `AttributeError` out of the endpoint.
That last one is the worst of the three: `main.js` reads the project list
outside any `try`, so one hand-edited or half-written map stopped the editor
booting at all. `os.path.getmtime` was outside the `try` as well, so a folder
deleted between the `listdir` and the stat did the same.

**Undo quietly died partway through a long session.** `history.bytes` accounts
for the past *and* the future — `undo()` moves an entry across without repaying,
because the entry is still holding its pixels. But `pushEntry` discards the redo
stack with `history.future.length = 0` and never repaid those bytes. So every
undo-then-draw-something-else leaked a snapshot's worth, permanently. Once the
leak passed the 220 MB ceiling the eviction loop fired on *every* push, shifted
the entry just made, hit `if (history.past.length <= 1) break`, and returned
with the stack empty — and `bytes` could never come down again, because nothing
it was counting was still in `past` to be subtracted. Simulated at forty
paint-and-undo cycles: 216 MB held, nought steps kept. What that looks like from
the chair is Undo greying out the instant you use it and staying that way, no
matter how much you draw, until you reload the page.

**The eraser showed nothing until you let go.** A stroke in progress goes on the
live canvas, which `compositeAll` draws *over* the layer — and source-over
cannot subtract, so a `destination-out` stroke had nothing to subtract from and
the composite had nothing to show. Both halves were wrong, as it turns out:
`paintLive` ran the destination-out against an empty live canvas, so the live
canvas stayed blank; and even a correct one could not have been laid on top.
Now the live canvas carries the stroke's *shape* and `compositeAll` uses it as a
cutter — the layer's box is copied, the shape is cut out of the copy, and the
copy is what gets drawn. Carving sea with the Landmass tool had the same dead
preview and is fixed by the same change. Measured mid-drag, the preview is now
pixel-identical to what the release produces. The remains of the old mask-based
preview path (`view.liveMask`, allocated per document, cleared per stroke, read
by nothing) went with it — about 12.6 MB and a full-canvas clear per stroke, for
nothing.

**Shadows, again, by two more routes.** `relight` is called from the eye in the
Layers panel and from `invalidate`, and both are right. Filing the walls into a
group is neither: `setLayerGroup` composited and stopped, so dragging the Walls
layer into a folder that was already hidden left every shadow exactly where it
was, over floor that now looks empty. Deleting a group is worse, because it
*frees* its members rather than deleting them — so the walls come back into view
and start casting again, and by the time `deleteLayer` could ask `relight`
whether the group held any, nothing points at the group any more. That one needs
the question asked before the mutation and the rebuild asked for after it, which
is what `relightAll()` is now for. It is additive to the extension API; `relight`
is unchanged.

**Smaller things, all of them things you would meet.** Clicking a stamp with the
Select tool pushed a `Move` entry that moved nothing — at 32 slots, clicking
around pushed real steps off the bottom of the stack. Its undo used
`Object.assign(grabbed, before)`, which puts the *snapshot's own* `points` array
back on the item, so the next drag rewrote a snapshot the history was still
holding; both sides deep-copy now. Every eraser stroke read "Paint" in the
History panel, because `LABELS[op.t]` always won and the `op.erase` branch after
it was unreachable. The Light tool's Bright and Dim sliders declared `rerender`
without `commit`, and a rerender rebuilds the panel — so the first pixel of a
drag destroyed the slider being dragged, and you had to click again for every
step; the colour beside them had it worse, and `field()` honoured `commit` for
ranges only, which it no longer does. The grid Cell size slider ran a full
`invalidate` plus a whole-document composite plus a panel rebuild on every input
event, which on a hex map at small sizes is tens of thousands of hexes a frame;
it and the paper Vignette and Border sliders now wait for the release, like
every slider around them already did.

**Tests.** Nineteen new assertions — nine in `guards.mjs`, ten in `regress.mjs`
— taking the total to 258. All of them were run against a pristine clone of
`origin/main` to prove they catch what they claim: seven of the ten browser
checks and eight of the nine socket checks fail there. The three that pass on
both trees are kept deliberately and are not comfort — each is the precondition
its neighbour is measured against ("the eraser takes the paint off" is what
makes "and it showed while the button was down" mean anything), and each would
fail if a fix over-corrected. Two draft checks were thrown away rather than
kept: one asserted `past.length > 1` after a sequence that leaves exactly one
entry by construction, and one measured alpha where the parchment underneath is
opaque and the value cannot move. A check that cannot fail is worse than no
check.

**Found by reading and written up rather than changed.** The review turned up
more than could honestly be fixed and tested in one day, and a fix nobody has
reproduced is a guess. The full list is in section 13 of the hand-off doc, split
into what was reproduced and what was only read. The ones worth naming here:
*Rescan* clears the decoded images without re-warming them, so the open map goes
on looking right until the next stroke rebuilds a layer and the terrain repaints
as flat grey; deleting the map that is currently open leaves `app.dirty` false,
so the editor says "saved" about a map that no longer exists anywhere; the
Import dialog's **Group** field is collected, sent, echoed back and then thrown
away, so it does nothing at all; `packs.import_asset` and `unique_slug` still do
exists-then-open on a threaded server, which is the race `/api/export` was fixed
for; `config.json` is a read-modify-write with no lock and a truncating write,
so two extension toggles at once can lose one or corrupt the file; and a saved
map holding a layer kind from an extension that is switched off throws on open,
because `LAYER_KINDS[l.kind].paint` is dereferenced without a guard.

**No feature today, deliberately.** Step one of the routine says that a second
day's changes piled on an unreviewed first day make the diff unreviewable, and
that reasoning does not stop applying just because both days are mine. The
production diff is about 145 lines across seven files, one of them a remotely
reachable hole that Anthony should be able to read, understand and land without
a feature sitting on top of it. The research was done anyway, so tomorrow does
not start from a blank page. Three candidates, each checked against the three
tests:

- **Region layer.** Shade a kingdom, name it, give it a colour and a border.
  Azgaar, Inkarnate and Wonderdraft all have some form of it; Cartograph has no
  `regions` layer at all, and the region-map half of the program has had the
  least attention of the three. Pure canvas, a new layer kind and tool, labels
  already exist. My pick.
- **Map pins and notes.** A numbered pin carrying a title and a body, listed in
  the side rail, exported as a readable key beside the image. Every VTT has it
  and LegendKeeper sells on it. Notes are text in `project.json`, which is as
  local-first as it gets.
- **Print tiling.** Export a large map across several pages with overlap and
  crop marks — the thing people actually do with a battle map. Canvas plus the
  PNG encoder we already have.

Elevation stays parked. It is still the honest gap, and it is still a piece of
design rather than an addition: it interacts with the coastline, the lighting
and the shelf all at once.

**Tests:** 82 verify, 29 lighting, 27 hex, 24 pro, 25 guards, 23 regress, 16
ext, 16 theme, 8 labels, 8 brushes — 258 assertions, all passing, plus `battle`,
over two full back-to-back rounds.

---

## 2026-09-21 (later) — a review day: the guards, and state that drifted

No feature today. The code review turned up enough real defects, one of them
serious, that shipping a feature on top would have made the diff unreviewable —
and the first bug below is the kind you fix the day you find it.

**The Origin guard could be walked straight past.** `_handle` refused a
cross-origin request *before* reading its body, and this is a keep-alive server
with `protocol_version = "HTTP/1.1"`. The body therefore stayed on the socket,
and the next thing the parser read was the attacker's bytes — as a brand new
request, with no `Origin` on it, which sailed through the check the first one
had just failed. `fetch(url, {mode:'no-cors', headers:{'Content-Type':'text/plain'}, body: raw})`
sends exactly that with no preflight, so any page the user had open could reach
every mutating endpoint: delete a map, write into `exports/`, call
`/api/open-folder`, shut the server down. Reproduced on the running program
before and after. The 413 path and `do_OPTIONS` had the same hole, and
`Transfer-Encoding: chunked` was not handled at all, so a chunked body was
treated as empty and its bytes left behind too. Every refusal now hangs up
instead of replying and reading on, chunked is refused with a 411, and the
Origin check covers GET as well — no GET handler has a side effect, but a guard
with a hole in it is a guard nobody can reason about.

Two more things on that path answered with nothing at all: a `Content-Length`
that was not a number raised out of `_read_body`, and a NUL byte in a static
path reached `os.path.realpath`, which raises `ValueError` rather than anything
the callers catch. A negative `Content-Length` was worse than either — it
reached `rfile.read(-1)`, which blocks until the peer closes, so a handful of
open sockets held a thread each indefinitely. All three answer properly now.

**Every layer blob was deleted on every save.** The sweep kept
`[l["id"] for l in layers if l.get("raster")]` — and no layer has ever had a
`raster` property, because `raster` is a layer *kind*. The keep list was
therefore always empty and `sweep_blobs` removed every PNG under
`projects/<map>/layers/`. Nothing in the shipped editor calls `writeLayer`,
which is the only reason this had not bitten yet; any extension importing
pixels would have lost them at the next autosave, silently, fifteen seconds
later. Every layer still in the document now keeps its blob, and a layer with
no `id` no longer 500s a save that had already half-committed.

**Shadows did not follow the walls by every route.** `invalidate()` was doing
its job, but two routes went round it. Clicking the eye on the Walls layer, or
*Hide Walls* in the palette, composited and nothing else — so the shadows of a
wall nobody could see stayed exactly where they were until something unrelated
forced a relight, at which point the map changed under you. And `wallSegments`
read `layer.visible` directly instead of `layerVisible()`, so putting the walls
in a group and hiding the group left them stopping light they were no longer
drawing — that one survived a correct relight, because the source of truth
itself was wrong. There is now a `relight(layer)` in render.js that both the
eye and `invalidate` go through, and it covers a group holding a walls layer as
well as the layer itself. It composites the whole map rather than the caller's
box, because a shadow reaches as far as the light that casts it.

`toUVTT`, `ambientArgb`, the export dialog and `hitTest` read `layer.visible`
directly too. The first three meant the picture and the data in one export
disagreed about whether the lighting existed; the last meant you could select,
drag and delete stamps on a layer you had folded away and hidden.

**The grid and the paper applied their own opacity twice.** Both baked
`layer.opacity` into their offscreen canvas, and `compositeAll` then applied
`layerAlpha` to the same canvas — so a battle grid set to 34% drew at 12%, and
the Opacity slider moved one of the two factors while a reload rebuilt both.
The map did not come back the way it was put away, which is invariant (a). The
bake is gone; the opacity belongs to `compositeAll` alone. **This changes how
existing maps look**: a battle grid comes out at the 34% the panel always
claimed rather than 12%, and the parchment at 42% rather than 18%. Both
screenshots are worth a look before/after — on the old rendering the grid on a
battle map was very nearly invisible, which cannot have been the intent, so
this reads as the bug having hidden the design rather than the fix changing it.

**Undo left things behind.** Drawing a wall writes `thickness` onto the layer,
which restyles every wall already on it, and the history entry restored only
the op list — so drawing one wall at 20 and undoing it left the other five at
20 with no step that could put them back. Placing the first light sets
`layer.visible = true` and the undo restored ops and ambient but not that, so
undoing a light on a deliberately-hidden lighting layer plunged the map into
darkness it had never been in. Both entries now carry what they change.

**Smaller things.** Deleting a layer left its offscreen canvases in
`layerCanvases` forever — about 12.6 MB a time at the default map size — so
there is a `forgetLayer(id)` now. `saveProject` cleared the dirty flag after
three round trips and a PNG encode, discarding anything painted while the save
was in flight and marking it clean, so autosave skipped it and `beforeunload`
did not warn; it now compares an edit counter across its own awaits. Undo and
redo marked the document dirty without rearming the autosave timer, so an undo
after the last autosave had fired left the map unsaved for good. *Rescan*
cleared the pattern cache but not the image cache the patterns are built from,
so replacing a file on disk under a name the library already knew went on
drawing the old picture until a page reload. Layer names were interpolated into
`innerHTML` in the tool panel — names come out of `project.json`, so with the
Origin hole above that was one-shot CSRF turning into script execution in the
app's own origin. A malformed `pack.json` or `extension.json` that was valid
JSON but the wrong shape (a bare list, say) took out the whole `/api/packs` or
`/api/extensions` call, so one bad file emptied the library. Concurrent exports
raced between `os.path.exists` and `open`, and one overwrote another — proved
with six at once, which produced five files. `unique_slug` appended " 2" past
the 64 characters `slug()` allows, so saving a long-named map was refused by
our own validator. And `--port` and `--verbose`, and the free port picked when
the pinned one was busy, were all written back into `config.json`, so a single
debugging session became a permanent setting.

**One thing deliberately not claimed as a fix.** `scratch()` did not reset the
canvas transform, and `applySoften` left a `translate` on the mask canvas it
borrowed from the pool, so by inspection two soften strokes of the same box
size share a canvas with a stale transform on it. Both are now put right — the
pool's contract is that you get a cleared canvas with an identity transform,
and it is now true. But no arrangement of strokes could be found that rendered
so much as one channel differently, on the unfixed build, with the fix, in
either order, through `rebuildLayer` or by calling `applySoften` directly. So
it is hardening with an unproven symptom, not a bug that was biting anybody.

**Two things found and written up rather than changed.** Opening a project
replaces `app.doc` outright without consulting `app.dirty`: `beforeunload`
guards closing the tab, nothing guards double-clicking a card in the Projects
tab, and ten minutes of painting goes with no dialog. The fix is a confirm, but
which buttons it offers ("Save and open"?) is a design decision rather than a
defect fix, so it is left for a day that can make it. Separately, if the map
that was open is deleted from disk, the editor throws on boot and never comes
up — seen while testing, not chased down.

**Tests.** Two new suites. `test/guards.mjs` (16) drives the server over raw
sockets with no browser at all, because everything it checks is about byte
order on the wire; 10 of its 16 fail against the unfixed code. `test/regress.mjs`
(13) is the browser half — the relight routes, the group veto, the VTT
agreement, both undo entries and the opacity round trip; 6 of its 13 checks
fail against the unfixed code. Both were run against a pristine clone of
`origin/main` to prove they catch what they claim to, which is how the soften
check above came to be dropped rather than kept as false comfort.

**Tests:** 82 verify, 29 lighting, 27 hex, 24 pro, 16 ext, 16 theme, 16 guards,
13 regress, 8 labels, 8 brushes — 239 assertions, all passing, plus `battle`
and `demo`, over two full back-to-back rounds.

---

## 2026-09-21 — the backlog, cleared

Two sessions in one day. The first added hex support; the second emptied the
rest of the backlog so that the daily run starts from a blank list.

**Hex grids became first-class.** `web/js/hex.js` is now the single definition
of where the hexes are, and the renderer, the snapping, the measure tool, the
coordinates extension and the New Map dialog all read it. Stamps snap to hex
centres, walls and paths to corners, half-cells to edge midpoints; measurement
counts hexes along the cube line and highlights the ones it counted; flat-top
and pointy-top are both supported; and there is a Hex crawl map kind.

**Lighting and darkness for battle maps.** A `lights` layer holds light sources
and renders as darkness with a hole cut for each one. `web/js/light.js` casts
the shadows — the classic visibility polygon, with rays doubled either side of
each wall corner. Windows let light through because `WALL_KINDS.blocks` already
said they should. Sources are set in map units (a torch really is 20/40 feet),
lights can be shuttered into a cone, and they travel into the Universal VTT
export as real light data with the image written unlit, so a tabletop does not
light an already-lit map. Measured at 38 ms to rebuild 20 lights against 170
wall segments in software rendering.

**Extension unload.** Turning an extension off takes its tools, panels,
commands and layer kinds back out there and then — no page reload. Layers whose
kind belonged to the extension keep their ops and are marked "(off)" rather
than being deleted, and come back intact when it is turned on again. Setup can
return a teardown function, or call `api.onUnload`.

**Text along a path.** Dragging with the Label tool lays the name along the
curve; clicking still places a straight one. A curve drawn right to left is
turned round rather than set upside down.

**Brush dynamics.** Pen pressure or speed drives the brush width. Width only,
never opacity — painting is mask-then-texture precisely so overlapping parts of
one stroke do not darken each other, and varying opacity along a stroke would
put that back. The width never exceeds the size on the slider, which is what
lets `strokeBox` keep reaching far enough for a rebuild to match a live
repaint. A mouse has no pressure to read, so it keeps the old stroke path
exactly.

**Layer groups.** A `group` layer is a folder: membership is an id on the
member, so `doc.layers` stays the flat array everything else walks. Group
visibility and opacity fold into the members, joining a group moves the layer
next to the others so the run stays contiguous, and deleting a group frees its
members rather than deleting them.

**Stamp shadow and tint**, set once on the Objects layer rather than per stamp,
with the silhouettes cached.

**Hex and the tabletop export.** Universal VTT has no field for a hex grid.
The walls and the image go across correctly because `pixels_per_grid` is the
across-flats step, and the export dialog now says plainly that you pick the hex
grid type once on the tabletop side.

**Open issues cleared.** An empty asset pack now explains what the folder is
for instead of reading "licence not stated, 0 assets". History moved above Map
in the right rail, because History is read while you work and Map is set once.

**Two bugs found by reading.** Changing the grid cell size never updated
`scale.cellPx`, so the scale bar and the measure tool silently drifted away
from the grid; `gridStepPx(doc)` is now the single authority. And all seven
test scripts hard-coded a Linux Chromium path, so none of them could run on the
machine this project is developed on.

**The harness.** Suites were poisoning each other: the editor reopens the last
map on launch, so a suite that assumed a region map inherited whatever the
previous one saved and failed five checks a long way from the cause. Every
suite now makes its own map through `newMap()`, and waits for the editor to
finish booting with `ready()` rather than sleeping and hoping. Proven by two
full back-to-back rounds with identical results.

**Left alone deliberately.** The landmass full rebuild measures 948 ms on a
deliberately heavy 16-stroke continent at 2048x1536, software-rendered on a
two-core container; `repaintLand` re-tints from the cache in 57 ms, which is
the path colour changes take and the one that has to feel instant. That is the
design working, so nothing was optimised on the strength of a number from a
container. To measure it on real hardware:

```js
const land = __cg.app.doc.layers.find(l => l.kind === 'land');
const best = f => { let m = Infinity; for (let i = 0; i < 5; i++) { const t = performance.now(); f(); m = Math.min(m, performance.now() - t); } return m; };
best(() => __cg.R.rebuildLayer(land));   // full rebuild
best(() => __cg.R.repaintLand(land));    // re-tint from the cache
```

**Tests:** 82 verify, 29 lighting, 27 hex, 24 pro, 16 ext, 16 theme, 8 labels,
8 brushes — 210 assertions, all passing, plus `battle` and `demo`.

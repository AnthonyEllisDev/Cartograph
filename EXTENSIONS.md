# Writing a Cartograph extension

An extension is a folder. Drop it in `extensions/`, restart the program, and
whatever it registers is part of the editor: tools in the rail, layer types the
renderer understands, panels beside the layer stack, commands in the palette,
formats in the Export dialog.

There is no build step, no package manager and no bundler. The file the program
imports is the file you wrote — an ES module, loaded by the browser directly.

> **A word about trust.** Extensions are not sandboxed. An extension runs with
> the same reach the editor has: your maps, your asset folders, the local API.
> That is the bargain a local, open program makes. Read an extension before you
> put it in the folder, the same way you would read a script before running it.

---

## The shape of one

```
extensions/
  my-extension/
    extension.json     <- the manifest, required
    main.js            <- the module, required
    icon.svg           <- anything else you want, optional
```

### `extension.json`

```json
{
  "id": "my-extension",
  "name": "My Extension",
  "version": "1.0.0",
  "author": "You",
  "description": "One sentence. This is what the Extensions tab shows.",
  "main": "main.js",
  "apiVersion": 1
}
```

`id` must be unique and is used to namespace everything you register.
`main` must exist or the program lists the extension with an error instead of
loading it. `apiVersion` is the version of the API below that you were written
against; a build that only provides an older one refuses to load you rather
than failing halfway through.

### `main.js`

```js
export default function setup(api) {
  api.registerCommand({
    id: 'hello',
    title: 'Say hello',
    run: () => api.ui.toast('Hello from my extension', 'good'),
  });
}
```

The default export is called once at startup with the API object. It may be
`async`. If it throws, the program reports *that extension* as broken in the
Extensions tab and carries on loading the others — one bad file never takes the
editor down with it.

---

## The API

Everything below hangs off the single `api` argument.

### Identity and files

| | |
|---|---|
| `api.version` | the API version this build provides (currently `1`) |
| `api.id` | your extension's id |
| `api.manifest` | the parsed `extension.json` |
| `api.url(file)` | a URL for a file inside your own folder — use it for images, workers, extra modules |

### `api.registerTool(spec)`

Adds a tool to the left rail. The spec is exactly the shape the built-in tools
use, so `web/js/tools.js` is the reference implementation for all of it.

```js
api.registerTool({
  id: 'token',                       // becomes "my-extension:token"
  label: 'Token',
  iconSvg: '<svg …>',                // or icon: 'brush' to reuse a built-in
  hint: 'Drop a labelled disc. Click to place, drag to size.',
  writesTo: ['tokens'],              // layer kinds this tool draws on
  snaps: true, snapTo: 'centre',     // 'corner' | 'centre'
  options: () => ([                  // rebuilt every time the panel renders
    { key: 'size', type: 'range', label: 'Size', min: 1, max: 6, step: 1, value: state.size },
    { key: 'colour', type: 'color', label: 'Colour', value: state.colour },
  ]),
  onOption: (key, value) => { state[key] = value; },
  down(pt, ev, layer) { … },
  move(pt, ev, layer) { … },
  up(pt, ev, layer) { … },
  overlay(ctx) { … },                // optional, drawn over the canvas each frame
  actions: () => ([                  // optional: one-off buttons above the options
    { id: 'reset', label: 'Clear every token…', run: () => { … } },
  ]),
});
```

`actions` is for things a tool *does* rather than settings it draws with — the
Landmass tool's *Generate land…* is the built-in example. Each becomes a button
at the top of the tool's panel, carrying `data-action="<id>"`. Optional, and
added within API version 1: a Cartograph from before it simply shows no button.

Option types are `range`, `number`, `color`, `select`, `toggle`, and — for
anything else — plain text. A `range` may carry `percent: true` or
`suffix: 'px'` to say how its readout reads; a `select` takes
`options: [[value, label], …]`. Add `rerender: true` to have the whole panel
rebuild when that option changes, and `commit: true` to a range so it fires on
release rather than on every pixel of the drag — worth it for anything
expensive.

### `api.registerLayerKind(spec)`

Teaches the renderer a kind of layer it has never seen. Your `render` runs
whenever the layer is rebuilt; the ops list is yours to define and is saved
verbatim into `project.json`, so a map made with your extension still opens
years later as long as the extension is present.

```js
api.registerLayerKind({
  id: 'tokens',                         // used verbatim — pick something unlikely to clash
  label: 'Tokens',
  icon: 'stamp',
  render(layer, ctx, helpers) {         // helpers: { R, doc, assets }
    for (const op of layer.ops) { … }   // ctx is the layer's own canvas
  },
  make() {                              // optional: what "+ → this kind" creates
    return api.map.makeLayer('tokens', { name: 'Tokens' });
  },
});
```

An id the program already uses for a layer of its own -- `paper`, `frame`,
`trace`, `walls` and the rest -- is refused with an error, which the Extensions tab
shows. Before 2026-10-08 it was accepted and quietly broke the built-in kind.

Unlike tool ids, layer-kind ids are **not** namespaced for you: the id goes
into `project.json` verbatim, so a map keeps working if you rename your
extension, and breaks if two extensions pick the same word. Give `make()` and
the "+" button in the Layers panel offers your kind next to the built-in ones.

### `api.registerPanel(spec)`

Adds a panel to the right rail, under the map properties. `render(root, tools)`
is called again whenever the document or the layer selection changes, so read
your state fresh each time rather than holding onto nodes.

```js
api.registerPanel({
  title: 'Coordinates',
  where: 'right',
  render(root, { el, field }) {
    root.appendChild(el('p', { class: 'muted', text: 'Writes a reference into every cell.' }));
    root.appendChild(el('button', { class: 'btn', text: 'Add the layer', onclick: add }));
  },
});
```

### `api.registerCommand(spec)`

Adds an entry to the command palette (**Ctrl+K**). Give it `keys` and it also
gets a shortcut, shown beside it in the palette. (`shortcut` is read as a
synonym, because the bundled `map-aging` example was written with it; until
2026-09-27 each spelling worked for only half of that — `keys` was shown and
never bound, `shortcut` was bound and never shown.)

```js
api.registerCommand({
  id: 'foxing',
  title: 'Age the paper',
  detail: 'Speckles the paper layer with foxing',
  keys: 'Ctrl+Shift+A',
  run: () => { … },
});
```

### `api.registerExporter(spec)`

Adds a format to the Export dialog. `build` returns a `Blob`, a string, or
anything the `Blob` constructor accepts.

```js
api.registerExporter({
  id: 'geojson',
  label: 'GeoJSON',
  extension: '.geojson',
  build: (doc) => JSON.stringify(toGeoJSON(doc)),
});
```

---

## What else is on `api`

| | |
|---|---|
| `api.app` | the live app state object |
| `api.doc()` | the open document, or `null` |
| `api.activeLayer()` | the selected layer |
| `api.layers()` | every layer in the open document |
| `api.settings()` | the settings bag — put your own keys under your id |
| `api.events` | `{ on, emit }` — `'document'`, `'layers'`, `'tool'`, `'selection'`, `'library'`, `'dirty'`, `'saved'` |
| `api.render` | the whole render module: `invalidate`, `relight`, `relightAll`, `forgetLayer`, `compositeAll`, `requestDraw`, `flatten` (which takes `rect: { x, y, w, h }` in map pixels for one piece of the map, and `players: true` for the players' copy), `forPlayers(layer)`, `wallSegments(doc, { players })` (the segments that cast shadows; with `players: true`, none from a walls layer marked GM only), `heightField(doc, { players })` and `heightSegments(field, light)` (the raised ground that stops one light; see *Heights that stop the light*), `lightHeight(light)` (how high a light hangs, in map units), `mapToScreen`, `screenToMap`, `view` |
| `api.tools` | `{ TOOLS, clearSelection, currentTool, mirrorSelection, selectObject, selectObjects, selectedObject, selectedObjects, setTool, turnSelection }` |
| `api.assets` | `{ library, image, imageNow, pattern, warm }` — the texture and stamp library |
| `api.history` | `{ push, snapshot, restore }` — see below |
| `api.server` | the local HTTP API: `state`, `packs`, `importAsset`, `projects`, `createProject`, `readProject`, `writeProject`, `deleteProject`, `writeLayer`, `writeThumb`, `exportImage`, `openFolder` |
| `api.ui` | `{ el, modal, toast, icon }` |
| `api.util` | `{ clamp, rng, uid, hashString }` — `rng` is seeded, for repeatable noise |
| `api.map` | `{ makeLayer, snapPoint, distanceLabel, measureBetween, measureRoute, sightBetween, coverBetween, COVER_GRADES, travelPerDay, terrainCosts, roadCosts, roadHexes, gridStepPx, diagonalRule, squareSteps, DIAGONAL_RULES, difficultSquares, DIFFICULT_COSTS, elevationSquares, HEIGHT_LIMIT, hex, LAYER_KINDS }` — see *Grids* below |
| `api.onUnload(fn)` | run `fn` when the extension is turned off — see *Unloading* |
| `api.markDirty()` | mark the document changed |
| `api.scheduleAutosave()` | poke the autosave timer |
| `api.invalidate(layer, box)` | rebuild a layer, optionally only inside a rectangle |
| `api.render.relight(layer)` | rebuild the lighting if `layer` is something the shadows come from |
| `api.render.relightAll()` | rebuild the lighting unconditionally |
| `api.render.forgetLayer(id)` | drop the offscreen canvases a layer you have removed was using |

`api.tools.selectedObject()` returns `{ layer, item }` for whatever the Select
tool is holding, or `null` — including when another tool is picked up, because
only Select has a selection. It is checked against the document every time, so
it never hands back something that has been deleted or undone away.
`'selection'` fires whenever that answer changes, which is what the properties
panel in the right rail listens to; `api.tools.clearSelection()` drops it.
`api.tools.selectObject(layer, item)` does the opposite: it picks up the Select
tool and hands it `item`, as though it had been clicked, and returns `false` if
`item` is not on `layer`. The notes list in the Layers panel is built on it.

Select can hold several things at once. `api.tools.selectedObjects()` returns
every one of them as `{ layer, item }`, the primary first — the one
`selectedObject()` returns and the Selected panel edits — or an empty list.
Like `selectedObject()` it is checked every time, and anything whose layer has
since been locked or hidden drops out, as it does from `selectedObject()`.
`api.tools.selectObjects(list)` replaces the whole set with a list of
`{ layer, item }` (the first becomes the primary), skips anything not on its
layer or on a hidden or locked one, and returns how many it took.
`api.tools.turnSelection(dir)` turns whatever is held one step clockwise
(`dir` 1) or anticlockwise (-1) -- a quarter turn, or a sixth on a hex map --
and `api.tools.mirrorSelection(axis)` mirrors it, `'x'` left to right and `'y'`
top to bottom. Each is one undo step and returns `false` when nothing is held.
Both move `x`/`y` and every point in `points`, so an extension layer kind the
Select tool could one day pick up turns for free if it keeps to those fields.
Nothing was removed for any of this, and `API_VERSION` is still 1.

`api.invalidate` relights for you when the layer you pass is a walls layer, or a
group holding one, because a wall that moves without its shadow leaves light
spilling through a wall that is no longer there. When it does it re-composites
the whole map and ignores your `box` — a shadow reaches as far as the light that
casts it, which is nothing like the rectangle you just edited. If you change
what a walls layer draws by some other route — hiding it, for instance — call
`api.render.relight(layer)` yourself.

`relight` decides from the layer you hand it, which is no use if you have
already done the thing: take a walls layer out of a group and the group no
longer knows it ever held one. For that case work out whether the walls were
involved *before* you mutate, and call `api.render.relightAll()` afterwards.

The landmass works the same way. A terrain fill set to *Inside the landmass* or
*Outside the landmass* is drawn from the landmass mask, so `api.invalidate` on a
landmass layer also rebuilds every paint layer holding such a fill, and
composites the whole map. If you change a landmass's ops and rebuild it some
other way, call `api.render.followLand()` afterwards. To grow land from a seed
yourself, `generateLand(params, width, height)` in `web/js/generate.js` returns
an ordinary landmass op; push it onto the layer's `ops` and invalidate.

### Unloading

An extension can be turned off without reloading the page. Everything it
registered is taken back out: its tools leave the rail, its panels leave the
side rail, its commands leave the palette, and its layer kinds stop rendering.

Listeners added with `api.events.on` are taken away with it too, as are the
things above; `on` still returns a function that removes one early.

If it holds anything of its own — a timer, a listener on something outside the
editor — clean it up either by returning a function from `setup`, or by calling
`api.onUnload(fn)`:

```js
export default function setup(api) {
  const id = setInterval(tick, 1000);
  return () => clearInterval(id);
}
```

**Layers keep their contents.** A document holding a layer of your kind does
not lose it when your extension is turned off; the layer stops drawing, is
marked `(off)` in the panel, keeps every op, and renders again the moment the
extension is turned back on. A layer is somebody's work, not a menu entry.

### Grids

`api.map.gridStepPx(doc)` is how many pixels one cell is — the grid layer is the
authority, not `doc.scale.cellPx`, and on a hex grid the step is across the
flats rather than the corner-to-corner `size` the layer stores. Anything
reporting a distance should go through it.

`api.map.measureBetween(doc, from, to)` returns `{ text, cells, pixels, hex,
path }`. On a hex grid `cells` is a count of hexes and `path` is the hexes
crossed; on a square grid `cells` is a fraction and `path` is `null` -- unless
the map counts squares (below).

**Diagonals on a square grid.** `api.map.diagonalRule(doc)` is how the map
counts a diagonal: `'exact'` (the straight line, and the answer off a square
grid or for a map that never chose), `'equal'` (every square is one, as 5e
counts), `'alternate'` (one, then two, in turn, as Pathfinder counts) or
`'manhattan'` (along the sides only). `api.map.DIAGONAL_RULES` is the four with
the Map panel's names for them. It reads `doc.scale.diagonals`, which is only
written when the rule is not `'exact'`. Under any rule but `'exact'`,
`measureBetween` returns `square: true`, a whole number of `cells`, the
`diagonals` it made, and `path` as the squares moved over, each `{ col, row }`,
the first being the square it starts in; it takes an optional fourth argument
`{ diagonals }`, the diagonals already made, so the one-two count can carry on
across a stop. `measureRoute` does that for you and gives `square` and
`diagonals` for the whole route. `api.map.squareSteps(grid, from, to, rule,
before)` is the same count with no document: `{ cells, diagonals, path }`.

**Difficult terrain on a square grid.** A `difficult` layer holds one op a
marked square, `{ col, row, cost }`, in the grid's own columns and rows (the
square `measureBetween`'s `path` would name), `cost` being 2 or 3 as the
Difficult tool marks it. `api.map.difficultSquares(doc)` reads every visible
one into a Map of `'col,row'` to cost (the dearer, where two layers mark the
same square; empty off a square grid), and `api.map.DIFFICULT_COSTS` is the
costs with the tool's names for them. When the map counts squares,
`measureRoute` prices each step at the rule's cost times the square it
enters (under `'alternate'`, a diagonal into a marked square is a flat 1.5
times its cost and is left out of the one-two count): `effort` is the route in squares of open ground, `costed` says
whether that differs from `cells`, `goingText` reads *moving costs 50 ft*,
`roughSteps` counts the dear squares entered and `onDifficult` marks them
along `path`. An extension that makes a layer with `api.map.makeLayer
('difficult')` and puts ops on it is read the same way.

**Heights on a square grid.** An `elevation` layer holds one op a square
standing above or below the ground, `{ col, row, height }`, in the grid's
columns and rows and the map's own units (negative is below ground; ground
level is no op at all). `api.map.elevationSquares(doc)` reads every visible
one into a Map of `'col,row'` to height (the upper layer's, where two set the
same square; empty off a square grid), each kept within
`api.map.HEIGHT_LIMIT` either side of the ground. `measureRoute` walks a
route square by square over them -- the square path when the map counts
squares, the squares under each leg's line when it measures the straight line
-- and returns `climb` and `drop`, the total up and down in map units, and
`climbText`, *climbs 10 ft, drops 5 ft*, or `''` on the level.

**Heights that stop the light.** An `elevation` layer with `blocks: true`
casts shadows on the lighting: a square stops a light when it stands at least
the layer's `blockAt` (map units; `api.render.HEIGHT_SHADOW_DEFAULT`, 10, when
unset) above the square the light is in, and a light down a pit on such a
layer is walled in by the open ground round it. A layer without `blocks`
casts nothing, so older maps light as they did. The edges are worked out per
light: `api.render.heightField(doc, { players })` reads the squares once
(with `players: true`, none from a GM-only layer) and
`api.render.heightSegments(field, light)` gives the segments that stop one
light, `{ a, b }` as `wallSegments` gives them. An extension that changes a
heights layer calls `api.render.invalidate(layer)`, which relights, as it
does for walls; `castsShadow(layer)` is true for every heights layer, and for
the grid while some heights layer stops the light.

A light op may carry `height`: how far above the ground of its own square it
hangs, in map units (absent, zero or not a number is the floor; at most
`api.map.HEIGHT_LIMIT`). The test above is made from there, so a lantern hung
10 ft up stands level with the top of a 10 ft pillar beside it and is not
stopped by it. `api.render.lightHeight(light)` reads the field the way the
renderer does. An extension that changes it calls `api.invalidate` on the
lighting layer, as for any other light field.

**Line of sight over the heights.** `api.map.sightBetween(doc, from, to,
{ eye, eyeTo, walls })` is what the Measure tool's *Line of sight* mode reads: a
straight line from an eye `eye` map units above the ground at `from` (default
one cell's worth) to one `eyeTo` above the ground at `to` (default `eye`, so
a call without it answers as it always did), stopped by any
square between whose height stands above the line -- the open ground too, so
a deep pit is hidden from far off -- and by any of `walls`, `{ a, b }`
segments that stop it at every height (pass
`api.render.wallSegments(doc)`; none when left out). The squares the two
ends stand in never stop it. Returns `{ clear, t, at, by, square, height,
squares, eye, eyeTo, fromEye, toEye, text }`: `eye` and `eyeTo` the heights
asked for at each end (null, blank and NaN read as the default, negatives as
0, anything past `HEIGHT_LIMIT` as the limit), `fromEye` and `toEye` the eyes'
heights with each end's own ground under them; `t` (0 to 1) and `at` are where the
line is first stopped, `by` is `'height'` or `'wall'`, `square` and `height`
the first square in the way, `squares` every square above the line as
`{ col, row, height }`, and `text` *In sight* or *Out of sight: ground at
10 ft in the way*. Heights count only on a square grid, as everywhere else.

**Cover.** `api.map.coverBetween(doc, from, to, { eye, eyeTo, walls })` is
the Measure tool's *Cover* mode: the fifth edition DMG's four-corner rule on
a square grid, for a target in the square `to` is in, attacked from the
square `from` is in. It takes the same options as `sightBetween` and draws
each of its lines with it, so walls and heights stop them the same way. From
every corner of the attacker's square (each taken a fiftieth of a square
inside it) it counts how many of the four lines to the target's corners are
blocked, and keeps the corner that leaves the least, the nearer to the
target on a tie. Returns `{ grade, label, bonus, blocked, corner, lines,
corners, fromSquare, toSquare, text }`: `grade` one of `'none'`, `'half'`,
`'three-quarters'`, `'total'`; `bonus` 0, 2 or 5, or null for total cover;
`blocked` 0 to 4; `corner` the point the lines were drawn from; `lines` four
`{ a, b, clear, at, by }`; `corners` how many attacker corners gave that same
answer. Null on a hex grid, with no grid, from a square to itself, or with an
end at infinity. `api.map.COVER_GRADES` lists the grades in order as
`{ id, label, bonus, upTo }`, `upTo` the most blocked lines each allows.

`api.map.measureRoute(doc, points)` measures a route through any number of
points, leg by leg, as the Measure tool does: `{ text, cells, pixels, distance,
hex, square, diagonals, path, points, legs, perDay, days, daysText, effort, costed, goingText,
byRoad, alongRoad, roadText, roughSteps, onDifficult, climb, drop, climbText, plainDays }`. Each of `legs` is `{ from, to, cells, upTo, steps, text }`, `upTo`
being the running total. Zero-length legs are dropped. `distance` is in the
map's units. `api.map.travelPerDay(doc)` is the day's travel: the map's own
(`doc.scale.dayTravel`), else a scale bar's, else 0.

On a hex map whose hexes have been painted and priced, `effort` is the route
in hexes of clear going -- every hex entered at its price, the first not
entered -- and each leg gains `effortUpTo`, its running total. Anywhere else
`effort` equals `cells`. `costed` says whether they differ, and `goingText`
says it in words (*going as 9 hexes*), or is empty. `days` is `effort *
perCell / perDay`, so it counts the going; `plainDays` is the distance alone.
Both are 0 when the map has no day's travel.

`api.map.terrainCosts(doc)` is the price list as a `Map` of texture id to
cost, holding only the prices that are not 1 and clamped to the quarter to ten
the Map panel allows. It reads `doc.scale.terrainCost`; read it through this
rather than the field, so a hand-edited file means the same to an extension as
to the Measure tool. `api.map.hex` also carries `readHexes(grid, layer)` --
which hexes the brush has painted, as a `Map` of `'q,r'` to texture id -- and
`hexLayer(doc, grid)`, the paint layer they are on.

Roads come into the going the same way. `api.map.roadCosts(doc)` is a `Map`
of path kind (`road`, `trail`) to the share of a hex's going it costs when a
route follows that kind through it -- only shares under 1, held at 0.1 or
more -- read from `doc.scale.roadCost`. `api.map.roadHexes(doc, grid)` is a
`Map` of `'q,r'` to a `Map` of path id to kind: the hexes each road and
trail on a visible layer runs through, walked along the line as drawn. A
step is along a road when one road is in both the hex it leaves and the hex
it enters. `measureRoute` then gives `byRoad`, the number of hexes entered
that way, `alongRoad`, a boolean for each hex of `path`, and `roadText`
(*3 hexes by road*), or an empty string; `effort` already includes the
discount. Where no road or terrain is priced, or off a hex map, `byRoad` is 0
and `alongRoad` is `null`.

`api.map.hex` is the geometry itself, and anything drawing into hexes should use
it rather than working the arithmetic out again — that is exactly how a grid
ends up drawn in one place and snapped to in another. Every function takes the
grid layer as its first argument and reads `size` and `orientation` off it.

| | |
|---|---|
| `at(grid, pt)` | the hex containing a point, as axial `{q, r}` |
| `toPixel(grid, q, r)` | that hex's centre |
| `corners(grid, q, r)` | its six vertices, in drawing order |
| `edgeMidpoints(grid, q, r)` | the middle of each of its six edges |
| `neighbours(q, r)` | the six hexes around it |
| `distance(a, b)` | hexes crossed between two axial coordinates |
| `line(a, b)` | every hex on the shortest path, ends included |
| `snap(grid, pt, prefer, mode)` | what `snapPoint` calls for hex grids |
| `forEach(grid, w, h, fn)` | every hex on the map: `fn(x, y, col, row, q, r)` |
| `fromOffset` / `toOffset` | axial ↔ the `col, row` a person reads off a map |
| `step(grid)` | centre-to-centre distance |
| `spacing(grid)` | `{ col, row }` — how far apart columns and rows sit |

### Undo

Anything an extension does to a document should be undoable, or the editor's
undo stack starts lying. Push an entry with the two closures that put the
change in and take it back out:

```js
const before = api.history.snapshot(canvas, box);   // pixels you are about to overwrite
draw();
api.history.push({
  label: 'Coffee ring',
  bytes: before ? before.w * before.h * 4 : 0,      // so the stack can budget memory
  undo() { api.history.restore(canvas, before); api.render.compositeAll(box); api.render.requestDraw(); },
  redo() { draw(); api.render.compositeAll(box); api.render.requestDraw(); },
});
```

`label` is what the History panel shows, so name it after the thing the user
did, not after your function.

---

## The three that ship

Read these before writing your own — between them they use every register
function.

| Folder | Shows |
|---|---|
| `extensions/battle-tokens` | `registerTool` + `registerLayerKind` — a tool with options, a custom layer kind, click-and-drag placement, undo entries |
| `extensions/hex-coordinates` | `registerLayerKind` + `registerPanel` — a generated layer driven by controls in the side rail |
| `extensions/map-aging` | `registerCommand` — drawing straight onto an existing layer and pushing a proper undo entry |

## Loading, reloading and turning off

Extensions load once at startup, in folder order. There is no hot reload:
change a file and press **Reload** on the Extensions tab (it reloads the page).
Toggling one off writes its id into `config.json` and it stays off until you
turn it back on — useful for bisecting when the editor starts misbehaving.

If your extension throws during `setup`, the Extensions tab shows the message
next to it. Errors thrown later — inside a tool or a layer renderer — go to the
browser console, which you can open with F12.

## Compatibility

`apiVersion` is `1`. Within a major version, things are added and not removed:
a new register function or a new key on `api` may appear, but a `1` extension
keeps working. If the number goes to `2`, this document will say what moved.

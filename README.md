# Cartograph

A map maker for tabletop games that runs on your own machine. It opens in a
browser, but it is not a website: it is a program in a folder, with your maps,
your art and your exports sitting next to it as ordinary files you can open,
copy, back up and edit.

No account, no upload, no network. After the first launch it works with the
network cable out.

![A map made in Cartograph](docs/example-map.jpg)

![The editor](docs/editor.jpg)

## Running it

**Windows** — double-click `run.bat`.
**macOS / Linux** — `./run.sh`.

Either way it starts a small local server, opens your browser at it, and prints
what it is doing in the console window. Close the window to stop it.

It needs **Python 3.8 or newer** and nothing else. No `pip install`, no virtual
environment, no download step — the whole program is the standard library plus
the browser you already have. If Windows says Python is not installed, get it
from [python.org](https://www.python.org/downloads/) and tick *Add Python to
PATH* during setup.

The first launch spends about ten seconds generating the starter art pack. It
does it once more whenever an update adds art to the generators, from the same
seed, so the new textures and symbols appear and everything already on your
maps comes back exactly as it was.

```
python app.py                    start it
python app.py --port 7860        pin the port
python app.py --no-browser       do not open a browser
python app.py --regen-pack --seed harbour    re-roll the generated art
```

`--port` and `--verbose` apply to that run only; they are not written back into
`config.json`. Neither is the free port picked when the one you pinned is busy.
To change the port for good, edit `config.json`.

## What is in the folder

```
run.bat / run.sh      launchers
app.py                entry point — first-run setup, then serve
config.json           written on first launch: port, whether to open a browser
server/               the local HTTP server and file API (standard library only)
  http.py               transport, static files, the security guards
  api.py                the JSON endpoints
  projects.py           reading and writing maps
  prefabs.py            reading and writing prefabs
  backups.py            the copies kept before unsaved work is discarded
  packs.py              indexing asset folders
  png.py                a PNG writer in eighty lines of zlib
  safe.py               every client-supplied path goes through here
tools/                the art generators
  terrain.py            seamless terrain tiles
  stamps.py             map symbols, as SVG
  noise.py              seamless value noise
  genpack.py            bakes the starter pack
web/                  the editor itself — plain ES modules, no build step
  js/hex.js             hex geometry: the one definition of where hexes are
  js/light.js           shadow casting for the lighting layer
  js/generate.js        seeded land: noise, marching squares, the dialog
  js/rivers.js          seeded rivers run downhill over the land, the dialog
  js/dungeon.js         seeded dungeons: rooms and corridors or caverns, walls, the key
  js/rooms.js           rooms dragged out by hand: cells, the floor, the walls, doors
  js/ground.js          which painted hexes still show, for the legend
  js/hexpaint.js        terrain painted a whole hex at a time: reading and writing the fills
  js/arms.js            coats of arms for regions: the tables, the generator, the drawing, the dialog
  js/clipboard.js       copy, cut, paste and duplicate
  js/prefabs.js         sets saved to put down on any map
  js/transform.js       turning and mirroring what Select holds
assets/packs/         asset packs; drop folders in here
  starter/              generated on first launch
  user/                 anything you import
projects/             your maps, one folder each
exports/              PNGs you export
prefabs/              sets of things you saved to reuse, one JSON file each
backups/              maps as they stood before unsaved changes were discarded
extensions/           extensions; one folder each, loaded at startup
  battle-tokens/        worked example: a tool and a layer kind
  hex-coordinates/      worked example: a generated layer and a side panel
  map-aging/            worked example: commands that draw on an existing layer
test/verify.mjs       82 end-to-end checks against the running program
test/lighting.mjs     29 more, for darkness, shadows and the VTT lights
test/hex.mjs          27 more, for hex snapping and hex-native measurement
test/guards.mjs       66 more, for the server's guards, over raw sockets
test/regress.mjs      135 more, for bugs that have been in here once already
test/generate.mjs     27 more, for seeded land generation
test/dungeon.mjs      34 more, for seeded dungeons
test/caverns.mjs      25 more, for caverns and the underground art
test/backups.mjs      21 more, for the unsaved-work question and backups
test/frames.mjs       34 more, for map frames and the fittings art
test/cartouche.mjs    39 more, for the title cartouche and the camp art
test/refs.mjs         35 more, for grid references on the frame and the coast art
test/trace.mjs        45 more, for trace images and the farm art
test/rivers.mjs       44 more, for generated rivers and the river art
test/clipboard.mjs    39 more, for copy, paste and duplicate
test/selection.mjs    43 more, for holding several things at once
test/prefabs.mjs      41 more, for saving a set and putting it down elsewhere
test/transform.mjs    52 more, for turning and mirroring a set
test/hatch.mjs        27 more, for hatching the rock around the walls
test/names.mjs        54 more, for generated names and the town art
test/rooms.mjs        53 more, for the Room tool and the workshop art
test/hexpaint.mjs     48 more, for Hex paint and the hex-crawl art
test/arms.mjs         48 more, for coats of arms and the keep art
test/paths.mjs        41 more, for fences, hedges, cliffs and the garden art
test/barriers.mjs     44 more, for paths that block the light and the harbour art
test/citywall.mjs     41 more, for city walls with towers and the siege art
test/gates.mjs        57 more, for gatehouses in a city wall and the road art
test/pathnames.mjs    53 more, for names along paths and the churchyard art
test/scalebar.mjs     45 more, for a scale bar on the map and the mine art
test/legend.mjs       57 more, for a legend made from the map and the shipyard art
test/ground.mjs       51 more, for terrain in the legend and more art for the wilds
test/routes.mjs       43 more, for routes in legs and days and the art for the long road
test/going.mjs        40 more, for routes costed by their country and the kitchen art
test/roads.mjs        44 more, for roads that speed the going and the market-day art
test/diagonals.mjs    42 more, for diagonals on a square grid and the fair-day art
test/difficult.mjs    45 more, for difficult terrain on a square grid and the menagerie art
test/heights.mjs      51 more, for heights on a square grid and the wizard's-study art
test/heightlight.mjs  45 more, for heights that stop the light and the ship's-cabin art
test/sight.mjs        55 more, for line of sight over the heights and the galley-and-hold art
test/hanglight.mjs    45 more, for lights hung high and the lamp art
test/keeproute.mjs    37 more, for a measured route kept as a path and the bathhouse art
test/eyes.mjs         47 more, for a far end at its own height and the bedchamber art
test/cover.mjs        46 more, for cover by the four-corner rule and the library art
docs/DAILY-LOG.md     what changed, day by day
EXTENSIONS.md         how to write your own extension
ASSETS.md             how to add your own art
```

## How a map is stored

A project is a folder, not an opaque file:

```
projects/The Sundered Coast/
  project.json      the whole map as readable JSON
  thumb.png         the picture shown on the Projects tab
  layers/           PNGs, only for layers holding imported pixels -- the
                    picture behind a trace layer is one
```

`project.json` holds every brush stroke, stamp, path and label as **data** —
positions, sizes, textures, colours. The map is re-rendered from that when you
open it, which is why a saved map is a few kilobytes rather than a few
megabytes, and why you can diff two versions of it in git and see what changed.
Copy the folder to back a map up. Delete it to remove it.

**Unsaved work is never dropped without a word.** Opening another map,
starting a new one or restoring a backup while the map on screen has unsaved
changes asks first -- *Creating a new map will discard all the unsaved changes
to ... Proceed anyway?* -- and before it asks it keeps a **backup** of the map as
it stands, whichever answer you then give. Backups are listed at the bottom of
the Projects tab, newest first, with when and why each was kept; **Restore**
opens one as a new unsaved map named "... (restored)", so it never overwrites
the map it came from, and saving it makes a project of its own. The newest
twenty are kept, one readable JSON file each in `backups/` beside the program.
A new map nobody has touched yet has nothing to lose, and is not asked about.

## Working in it

The Map tab is the editor. Tools down the left with their options underneath and
the relevant art below that; the map in the middle; layers and map properties on
the right.

**Landmass** is the tool to start with. Paint where the land is and the
coastline draws itself — an ink line round the edge and a banded shallow-water
shelf outside it, both derived from the shape you painted and both updating as
you paint. Turn on *Carve sea instead* to cut bays and inlets back out of it.

Or let it start you off: **Generate land…** at the top of the Landmass panel
(and in the command palette) grows a coastline from a seed. Pick a shape — one
continent, a single island, an archipelago, scattered lands, or a coast running
off one side of the map — how much of the map is land, how large the features
are and how ragged the coast, and watch the preview change as you do. *Land 40%*
means forty per cent, whatever the seed. The same seed and settings always give
the same land, so a seed is worth writing down. What it writes is ordinary
landmass: the brush adds to it, the eraser bites into it, undo takes it back,
and a terrain fill set to *Inside the landmass* follows the new coast. The map
file keeps the traced coastline itself, a few kilobytes, with the seed and
settings beside it — so a map reopens exactly as it was even if a later version
of the generator draws that seed differently.

**Terrain** paints textures onto a normal paint layer: forest, sand, highland,
marsh, whatever is in your packs. **Stamp** places symbols — click for one, drag
to scatter a row of them, with size, tilt and spacing variation so a forest does
not look stencilled. It mixes the three drawn variants of each symbol by
default.

**Path** draws rivers, roads, trails and borders. Click along the route, press
Enter to finish, Esc to cancel, Backspace to drop the last point. Rivers widen
as they run. Each kind remembers its own width and colour.

It also draws the lines a field, a garden or a coast is divided by, set along
the route rather than stroked: a **fence** (posts and rails, a post at every
corner), a **hedge** (clipped, lit on its north-west side, with its shadow), a
dry-**stone wall** (two staggered courses of coping stones, each its own
shade), a **palisade** of stakes, a **cliff** (the engraver's teeth hanging
off the downhill side) and a **sea route** (dashed, with chevrons for the way
the ships sail). The first four take *Sharp corners* by default, so a field
boundary turns where you clicked rather than rounding the corner off; any kind
can be given or spared them. A cliff's teeth, a sea route's arrows and the end
a river widens towards all follow the direction the path was drawn in, and
*Run it the other way* in the Selected panel turns any of them round without
moving a point. Mirroring a cliff with the Select tool keeps it falling the
way it did. A path can be picked up anywhere along its line, not just at the
points that were clicked. Everything along a line is placed from the path's
own id, so a hedge looks the same each time the map is opened.

A battle map starts without a paths layer; **+** in the Layers panel ->
*Paths* (or *Add a paths layer* in the palette) adds one under the stamps, so a
gate or a bench can stand on the line, in one step of the history.

A hedge, a stone wall or a palisade stops the light the way a wall does:
**Blocks light and sight**, in the Path tool and in the Selected panel, is
ticked by default for those three and can be ticked for a fence or a cliff
too (a fence starts unticked, because you can see through one). A blocking
path casts a shadow in the lighting from the line it is drawn along, moves its
shadow with it however it is moved, and goes to a virtual tabletop in the
Universal VTT file's list of objects that block sight -- the list Dungeondraft
sends its own light-blocking paths to. Rivers, roads, trails, borders and sea
routes never block. A hedge drawn before this existed keeps lighting as it
did; tick the box to make it cast. The shadow starts at the middle of the
line, as a wall's does, and a path blocks sight and light alike -- there is
no "blocks movement but not sight" setting.

A **city wall** is the curtain wall round a town: a broad wall with a walk
along its top, battlements along its outer edge, and round towers at both
ends, at every corner and shared out evenly between -- *Towers every* (in the
Path tool and the Selected panel) sets roughly how many wall-widths apart,
and 0 leaves only the ends and the corners. The battlements face the left of
the way it was drawn, so a town walled clockwise faces its enemies; *Run it
the other way* turns them round, and mirroring the wall with the Select tool
keeps them facing out. It is sharp-cornered and blocks light and sight by
default, like a stone wall, and it can be made as wide as a battle map's ten
feet (160 px, where every other kind stops at 60), or kept narrow round a town
on a region map. A tower can be clicked to pick its wall up.

A city wall has **gates**. Hold the wall with the Select tool and press *Add a
gate* in the Selected panel: a gatehouse goes in the middle of the longest
stretch without one, two square towers standing out from the wall's outer
face either side of a paved passage, with the portcullis slot by its mouth.
*Gate 1 along the wall* moves it (as a share of the wall's length, so a wall
that is scaled, mirrored or reshaped keeps its gate in proportion, and *Run it
the other way* leaves it where it is), *Gate 1 shut* swings the two leaves
across the passage, and *Remove gate 1* takes it out; up to eight to a wall.
An open gate lets the light through and a shut one stops it, and the tabletop
file gets each gate as a door that can be opened and shut there, with the
wall either side of it as separate lines. A gatehouse is kept a whole
gatehouse from the ends of the wall when the wall is long enough. The round
tower a gatehouse would stand on is left out, but a corner or an end keeps its
own. Gates are offered for one wall at a time, never to a set; a wall turned
into another kind keeps its gates in the file and ignores them until it is a
city wall again. Towers and gatehouses are drawn but do not cast round shadows
of their own -- the wall's centre line does.

Any path can carry a **name**: hold it with the Select tool and type one into
*Name* in the Selected panel (or press *Suggest a name…*, which offers a
river's words for a river, a road's for a road, trail or sea route, and
walls, dykes and edges for the rest). The name belongs to the path, so it is
set along the path's own course every time the map is drawn: reshape the
river, move it, mirror it, and the name goes with it, where a separate curved
label would be left behind. It sits **beside** the line, above it as it
reads, or **on** it (*Name sits*), and reads left to right whichever way the
path was drawn. On its own it goes on the straightest stretch of the course,
nudged towards the middle, which is the rule cartographers letter rivers by;
*Name along it* moves it (the slider starts from where the name is now), and
*Name on the straightest stretch* hands the choice back. *Name size* and *Name
colour* (blue for water, ink for everything else) are there too. A set of
paths can be given one size, place and colour, never one name. *Show names* in
the Layers panel hides every name on a paths layer at once. A name longer than
its path runs off both ends. The name is lettered along the course with its
small wiggles smoothed out and kept clear of the widest swing of the line
towards it; where the stretch under a name turns back on itself (a short
hooked stream, say), the name is set straight along it instead, so no letter
is ever upside down. Names are not kept apart from each other or from other
things on the map: where two tributaries meet, move one with *Name along it*.
The name is not something to click on -- click the path. One name to a path,
set once along it, not repeated down a long road.

Or let the land decide where they go: **Generate rivers…** at the top of the
Path panel (and in the command palette) runs rivers downhill over whatever is
on the Landmass layer -- painted, carved or generated -- from the middle of the
land to the coast. The land has no heights, so the height is how far each
point is from the sea, roughened by noise from a seed; water runs down it, every
river reaches the sea or a lake (or, on a map that is land from edge to edge,
the side of the map), and the biggest basins become the rivers. Pick
how many, how readily tributaries join them, how much they meander, the width at
the largest mouth and the colour, and watch the preview. Rivers draining
opposite sides of a ridge stop short of each other rather than meeting head on.
What lands on the map is ordinary river paths: Select moves or edits one, and
the whole lot is one step in the history. Generating again replaces the rivers
generated before (or keeps them, if you say so) and never touches a path drawn
by hand or a river you have copied and pasted. The same seed on the same land
gives the same rivers on one machine; the map stores the rivers themselves, so
it reopens exactly as it was wherever it is opened. Change the coast afterwards
and the rivers stay put -- generate them again to follow it.

**Region** shades a territory. Click round its border, press Enter to close it,
and give it a name: you get a tinted area, an outline and the name set across
the middle of it. Kingdoms, duchies, the reach of a forest, whose land is whose.
The fill is deliberately a tint rather than paint, so the terrain underneath
goes on reading through it, and the border can be solid, dashed or dotted — or
turned off, for an area with no agreed edge. A region map does not start with a
regions layer; pick the tool and the panel offers to add one.

**Coats of arms** go over the regions. Hold a region with Select and press
*Coat of arms…* in the Selected panel: a shield is drawn above its name, and the
dialog shows it large with its blazon underneath -- *Azure, a chevron Or between
three towers argent* -- and a select for each part: the field, a division (per
pale, per fess, per bend, quarterly, per chevron, per saltire), an ordinary (a
chief, fess, pale, bend, chevron, cross, saltire, pile or bordure) and its
tincture, and a charge (a mullet, crescent, roundel, annulet, lozenge, cross
pattee, tower, crown, sun or tree), its tincture and how many. *How many*
offers only the counts the ordinary has room for; one charge with a band
ordinary sits on the band. **Another** draws a fresh coat; **Remove** takes the
arms off. *Arms for every region* in the regions layer's panel gives a coat to
each region that has none, no two alike on the map, as one step in the history.
The generator keeps the rule of tincture -- metal is not set on metal nor colour
on colour -- so a charge can be told from its field at the size of a map symbol.
The layer's panel also turns the shields off, sets their size, and picks one
shield shape for the whole map: heater, round-based, square, round or lozenge.
A coat of arms is a handful of words in the map file, drawn in code like the
rest of the art, so it costs a few dozen bytes, opens and exports the same
anywhere, and is as much yours as the map is.

**Names** come with the dialogs that ask for them. The Label and Region dialogs
offer twelve suggestions under the text box -- click one to put it in the box,
where it can be kept, edited or added to -- in one of six styles (*Common*,
*Northern*, *Fair*, *Deep*, *Southern*, *Imperial*, or *Mixed* for a map of many
peoples) and for whatever is being named: a settlement, a region, a river,
mountains, a forest, a sea or an island. A label's style decides which kind it
asks for first, a water label asking for a sea, and **More** gives twelve
others. The style is remembered from one dialog to the next, and a name already
on the map is never offered again. With a label or a region held by Select,
*Suggest a name…* in the Selected panel renames it, as one step in the
history; from the command palette with nothing held, the name picked waits for
the next label placed. The names are made on this machine from word parts
written for Cartograph -- a feel, not a real language -- so they work with the
network cable out and every one of them is yours to keep.

**Label** places text in four cartographic styles. **Select** picks up anything
you have placed — a stamp, a path, a region by any point on its border, a wall,
a light, a label or a note. Drag it to move it, Delete to remove it, and change what it
is in the **Selected** panel at the top of the right rail: a region's colour,
fill and border, a road's width, a label's wording and size, a door turned into
a window, a lamp's reach in feet. Nothing here has to be decided before it is
drawn any more, and every change is one step in the history like any other.

What Select is holding can be **copied, cut, pasted and duplicated** — Ctrl+C,
Ctrl+X, Ctrl+V and Ctrl+D, or the Duplicate and Copy buttons in the Selected
panel. A paste lands under the pointer, or a cell on from the original when the
pointer is off the map; a duplicate lands one cell on. Either way it moves by a
whole number of cells, so a door copied off a grid line lands on a grid line and
a lamp copied from the middle of a cell (or of a hex) lands in the middle of
another, and the copy is
picked up ready to drag. It goes back onto the layer it came from, or onto the
same kind of layer on another map — the clipboard outlives opening a different
map, so a room's worth of furniture carries from one battle map to the next. A
pasted wall casts shadows at once, a note copied out of a generated dungeon
becomes your own (regenerating will not sweep it away), and every paste is one
step in the history.

Select can hold **several things at once**. Shift-click adds one or puts it back
down; drag a box on empty map to pick up everything the box wholly encloses
(wholly, so a box round three doors does not pick up the kingdom they stand in),
and hold Shift while dragging to add to what is already held. Ctrl+A picks up
everything on the map and Escape puts it all down. Drag any one of them and the
rest come with it; Delete, cut, copy, paste and duplicate all act on the whole
set, as one step in the history however many layers it spans — a room's walls,
its doors, its lamps and its furniture copy and paste together, each part onto
a layer of its own kind. Something on a layer you then lock or hide drops out
of what is held.

The Selected panel says what is held, and when it is all **one kind of thing**
it offers the fields they share: six torches turned blue, a corridor of doors
made secret, every village label set in one size, as one step in the history.
A field the things disagree on is marked *(mixed)* and shows the value of the
one clicked first. What makes each thing itself is left out — a label's
wording, a territory's name, a note's title and text — and so is a stamp's
angle, which the Turn buttons handle for the set as a whole. A mixed set (walls
and lamps, say) offers no fields; to change one thing on its own, press Escape
and click it.

Whatever Select holds can be **saved as a prefab** — *Save as prefab…* in the
Selected panel, *Save selection…* in the Select tool's panel, or the palette —
and put down again on any map, next week or on a friend's copy of the program. A
prefab is one readable JSON file in `prefabs/` beside the program, so it can be
copied, backed up and handed over like a map. The Select tool's panel lists them
as chips: click one to put it down in the middle of the view, picked up and ready
to drag into place; the × deletes the file, after asking. Putting one down is a
paste in every way that matters — one step in the history, each part onto a
layer of its own kind, walls snapped to the grid and casting shadows at once, the
first lamp turning the night on — and every prefab is also in the command palette
as *Place …*. A part with no layer of its kind on the new map (a note on a map
with no notes layer, say) is left out with a message, as a paste leaves it out.
Things go down at the size they were drawn: a prefab saved on a 70-px grid and
put down on a 100-px one says so, because its walls will not sit on the new
grid's lines.

Whatever Select holds can be **turned and mirrored**: R turns it clockwise and
Shift+R anticlockwise, and *Turn left*, *Turn right*, *Mirror* (left to right)
and *Flip* (top to bottom) are in the Selected panel and the palette. The set
turns as one rigid thing, so a stamp's own angle and a cone light's facing go
round with it and a chair still faces its table; text keeps reading left to
right. On a square grid a turn is a quarter, about a grid corner or a cell
centre; on a hex map it is a sixth, about a hex centre — the only turns that put
walls drawn on the lines back on the lines. A prefab comes down picked up, so it
can be turned into place straight away. Each turn is one step in the history,
four quarter turns land exactly where they started, and a turned wall casts its
shadow at once. With nothing held, R is still the Shape tool.

**Scatter** throws a handful of stamps down at once, thinning towards the edge
of the brush. **Fill** floods a whole region — the sea, the land, everything —
with one texture. **Shape** draws rectangles and ellipses, snapped to the grid
if you want them to be. **Soften** blurs whatever is under it, for taking the
hard edge off a coastline or a texture join. **Measure** reads out a distance in
the map's own units and stays on screen until you press Esc.

**A route, in legs and in days.** A journey is never one straight line, so the
Measure tool measures routes: drag for the first leg as before, then click to
add a stop from where the route ends -- round the hills, over the pass, along
the coast road. Each stop shows the running total, and the end shows the whole
and how many legs it took; on a hex map each leg counts its hexes and shades
them, so a dog-leg of three and four hexes is seven, not the five between its
ends. Backspace takes the last stop off, Esc clears the route, and a fresh drag
starts another. Set *A day's travel* under *Scale* in the Map panel (in the
map's own units) and every route is read in days as well: *115 mi · 2 legs ·
5.7 days*. Left empty, a scale bar's day is used, and the panel says so.
Measuring changes nothing on the map, so none of it is in the history; the day
is saved with the map.

**Keeping a route.** When the route is the one the party will take, press
Enter (or *Keep the route as a path* in the tool's panel) and it becomes a
path on the paths layer: a trail by default, or a road or a sea route as
*Keep it as* says, in the width and colour the Path tool draws that kind in.
Its corners are the route's stops, drawn sharp, so the path's own length in
the Selected panel is the distance that was measured; and with *Name it
with the distance* ticked (the default) it carries the reading as its name,
*80.1 mi · 3.3 days*, lettered along it like any path's name. It is one
undo step, the route is cleared once it is kept, and from then on it is an
ordinary path: reshape it, rename it, give it another kind. A line of sight
is not a journey, so it cannot be kept, and a locked paths layer leaves the
route on screen to try again once it is unlocked.

**The length of a path.** Hold a road, river or wall with Select and the panel
says how long it is, along the line as drawn -- a river from point to point,
a road round its curves -- and, with a day's travel set, how many days it is
on foot. It changes as you reshape the path.

**The going.** A day in the mountains is not a day on the plain, and a
hexcrawl says so by pricing its hexes: a forest as two hexes of clear going, a
mountain as three. Once Hex paint has laid some country on a hex map, the Map
panel's *Going* lists every texture on it with a box beside each, starting at
1. Put the forest at 2 and the marsh at 3 and a route across them counts every
hex it enters at its price -- the hex it starts in is not entered -- and its
days come from that: *12 hexes · 2 legs · going as 28 hexes · 7 days*. The
distance stays the distance. A price under 1 is allowed, for a road or a river
you mean to follow; prices run from a quarter to ten. They are kept on the map's
scale with the day's travel and saved with it, and like the rest of the scale
they are settings rather than undo steps. Undo the paint and the route goes
back to bare hexes; the prices wait for the paint to come back.

**Roads in the going.** Most hexcrawl rules halve a hex for a party that keeps
to the road through it. Draw a road or a trail across a hex map with the Path
tool and *Going* gains a box for it -- *Along a road*, *Along a trail* --
starting at 1, which is no help. Put the road at 0.5 and every hex a route
enters along it costs half its going: a road through forest priced at 2 makes
each of those hexes 1, not clear country's half. *Along it* means one road
runs through both the hex the route leaves and the hex it enters, so the hex
where a route first joins the road is paid in full, and two roads that only
end in neighbouring hexes are not a way between them. The Measure tool shades
the hexes it entered by road paler and adds *3 hexes by road* to its reading.
Shares run from a tenth to 1, are saved on the map's scale beside the terrain
prices, and only roads and trails count -- a river, a border or a sea route is
not something to walk along. A road on a hidden layer is not on the map, so it
is not followed.

Limits: a route is not saved and is not drawn on an export until it is
kept as a path (above), which then reports its own length. The going is counted on hex maps
only, from the hexes Hex paint has filled -- paint laid over a hex with
another brush does not change what it costs, and a square-grid battle map
has no difficult terrain yet. A route is not steered onto a road: it goes
where it is drawn, and gets the road's help only where it follows one.

Whichever tool is selected, the panel says in words which layer it is about to
draw on — and offers to select that layer, or to make one, if the tool cannot
draw on what you have selected. That is the one thing about a layered editor
that is worth spelling out rather than leaving to be discovered.

### Battle maps

*New map* offers a battle map as well as a region map: feet instead of miles,
five-foot squares, snapping on by default, and a walls layer.

**Diagonals.** A battle map is moved over square by square, and the games
disagree about what a diagonal square costs. Under *Scale* in the Map panel,
*Diagonals* says which rule this map is played by, and the Measure tool counts
squares by it: **Every square is one** (D&D 5e: four across and three down is
four squares), **One, then two, in turn** (Pathfinder and 3.5: the first
diagonal is one, the second two, the third one again, and the count runs on
across the stops of a route), or **Along the sides only** (no diagonals: four
across and three down is seven). The reading gives both -- *20 ft · 4
squares* -- and shades the squares it counted, turning the corner at each
diagonal under the last rule. Under any of the three the Measure tool's stops
land in the middle of a square, where a token stands. **Straight line**, the
default, measures as Cartograph always has, so an older map reads the same.
The rule is saved with the map and is not an undo step, like the rest of the
scale; a hex map counts hexes and is not asked.

**Difficult terrain.** Rubble, a bog, a thicket: ground that costs more to
move over. The **Difficult** tool marks it a square at a time -- click a
square or drag across several, with *Squares round it* for a wider brush --
as **Difficult** (each square costs double) or **Very difficult** (triple);
*Clear squares* takes the marks off. Each stroke is one undo step. The marks
go on a *Difficult terrain* layer, which the tool offers to add (under the
stamps, so a crate standing in the rubble stands on it), and the Layers
panel draws them as hatching (crossed for the worst ground), a triangle to a
square, or a plain tint, in a colour of your choosing. Once the map counts
squares (*Diagonals*, above), the Measure tool prices a route square by
square -- each step at the rule's price times what the square it enters is
marked as, and under one-then-two a diagonal into difficult ground is the
flat three squares Pathfinder's rules give it -- and says so: *30 ft · 6 squares · moving costs 50 ft*, with the
dear squares shaded darker. The marks belong to the grid, so they move with
it; a hidden layer's marks are not counted; and on a hex map the going (see
*Hex crawls*) does this job instead.

**Heights.** A dais, a gallery, a pit, the shelves of a cave climbing away
from its pool: ground that stands above or below the floor round it. The
**Height** tool sets it a square at a time -- choose a height in the map's
units (negative is below ground), then click a square or drag across
several, with *Squares round it* for a wider brush; *Back to ground level*
clears them. Each stroke is one undo step. The heights go on a *Heights*
layer, which the tool offers to add (under the stamps, so a statue on a dais
stands on it), and are drawn the way a printed battle map draws them: a
raised square washed lighter and a sunken one darker, a ledge inked wherever
two squares stand at different heights, with hachures running down the side
that falls away, and each patch of level ground numbered once (+10, -5). The
Layers panel turns the shading and the numbers off and sets the ledges'
colour. The Measure tool says how far a route goes up and down, square by
square: *35 ft · climbs 10 ft, drops 10 ft*. On a map with heights the
Measure tool's stops go in the middle of a square, where a token stands, even
when it measures the straight line -- a line run along a grid line could be
in the squares either side of it, and a ledge is not; the distances are the
same. Where two visible layers set one square the upper one counts. Heights
belong to the grid and move with it, and a hex map has none.

**Heights that stop the light.** Tick *Raised squares stop the light* in a
Heights layer's panel and its ground casts shadows on the Lighting layer, as
a wall does. Whether a square is in the way depends on where the light
stands: a square stops a light when it stands at least the layer's height
(*Stops a light from this high above it*, 10 ft to start) above the square
the light is in. So a torch at the foot of a 10 ft dais lights up to its face
and leaves the dais top and the floor behind it dark; a lantern on the dais
shines down off its edge onto the floor below; a lamp down a 10 ft pit
lights the pit and nothing outside it; and a 5 ft step stops nothing unless
you lower the height. The setting is per layer and off until you turn it on,
so a map made before it lights exactly as it did. A heights layer marked GM
only casts no shadows in the players' copy, which would give it away.

**Lights hung high.** A light can hang above its square: *Hung this high*, in
the Light tool and in the Selected panel when a light is held, in the map's
own units and nought (on the floor) to start. Every height that stops it is
then measured from the flame rather than the floor, so a lantern hung 10 ft up
beside a 10 ft pillar shines over it and lights its top, a chandelier over a
hall lights the dais as well as the floor in front of it, and a lamp hung up
the side of a 10 ft pit shines out over the rim -- while a 15 ft ledge still
stops a lantern hung at 10 ft against a layer set to 5. A hung light carries
its height in a small tag beside its marker while the Light tool is out.
Changing it is one undo step, it is kept in the file, and the players' copy
lights from the same height. Walls still stop a light at any height, as they
stop the eye; a light placed before this sits on its floor and lights exactly
as it did. Heights belong to square grids, so on a hex map the setting does
nothing. The tabletop export has no field for a light's height and leaves it
out.

**Line of sight.** Set the Measure tool's *Measure* to **Line of sight** and
drag, or click twice, from one creature to another: the line is green as far
as an eye at the near end can see along it, and red and dashed beyond the
point where something stops it, with the squares in the way shaded red and
the answer above it -- *In sight · 50 ft*, or *Out of sight: ground at 10 ft
in the way*. The eyes stand *Eyes this high above the ground* (one cell's
worth to start, 5 ft on a five-foot grid) above each end's own square, and
the sight line runs straight between them, so an archer on a 15 ft ledge sees
over a 10 ft pillar to a goblin on the floor, two goblins either side of it do
not see each other, and one at the bottom of a 30 ft pit is hidden from
across the room but seen from the rim. Ground exactly level with the line
only grazes it, and a line through the corner where two ledges meet passes
between them. Walls, doors and the hedges and walls drawn as paths that stop
the light stop the eye too, at any height; a window does not. A third click
starts a new line; Backspace or Esc clears it. Like a route, it is not saved
in the map and is not an undo step.

Two creatures are not always the same height. Untick *The same at the far
end* and a second box, *Far end: this high*, sets the far end's height on
its own (it starts at the near end's, so unticking changes nothing until it
is changed); each end of the line then carries a tag with its height. A
20 ft giant behind a 10 ft pillar half way across the room is seen over it
by a halfling on the other side, where a creature of the halfling's own
height would not be; but a halfling standing close behind the pillar is
still hidden from the giant six squares beyond it, because the line rises
from 5 ft to 20 ft and is still under the pillar's top where it passes it.
The line is the same line from either end, so if one sees the other, the
other sees it, and which creature is clicked first does not matter. Tick
the box again and both ends stand at the first
height, as before; the far height is remembered for next time.

**Cover.** Set *Measure* to **Cover (four-corner rule)** and drag from the
attacker to the target: the answer is the fifth edition DMG's rule for a
grid. The attacker picks a corner of its square and a line is drawn from it
to each corner of the target's; one or two of the four blocked is *Half
cover (+2 AC)*, three is *Three-quarters cover (+5 AC)*, and all four is
*Total cover*. (The DMG itself calls four blocked lines three-quarters
cover when the attack can still get through, as through an arrow slit; a
wall on the map is a line with no slit in it, so here four is total, as
Foundry's Simple Cover 5e reads it. At an arrow slit, read three-quarters.)
The attacker gets the corner that leaves the target the least
cover, as a player choosing would and as Foundry's cover modules do, so a
creature peeking round the end of a wall from the corner of its square
that sees past it gets the shot. On the map, that corner is marked, the
four lines are green as far as they go and red and dashed past whatever
stopped them, and the target's square is tinted by the answer -- green,
yellow, orange or red -- with the reading above it: *Half cover (+2 AC) · 2
of 4 lines blocked · 40 ft*. Each line is a line of sight, so walls, doors,
blocking paths and raised ground stop it exactly as they stop the eye, and
the same eye heights apply, the far end's box included: a giant behind a
bank that hides a person entirely may have no cover at all. The corners are
taken a hair inside each square, so a wall running along the edge of the
target's own square counts only from the side it faces. Only a square grid
has the corners the rule needs; on a hex map, or from a square to itself,
the reading says so instead. Creatures in the way are not counted (the map
has no creatures), nor is a creature bigger than one square: for a large one,
measure to the square of it the attacker can see best. Like the rest of the
Measure tool it is not saved in the map and is not an undo step.

**Wall** draws walls, doors, secret doors and windows along the grid. They are
drawn on the map *and* written into the export as data: tick *Also write a
Universal VTT file* and you get a `.dd2vtt` next to the PNG, which Foundry,
Roll20 and the rest import with line of sight and door positions already built.

**Room** (`O`) draws a room in one drag: the floor in the texture you pick and a
wall all the way round it, on the grid. Drag another room that touches or
overlaps it and the two become one, the wall between them gone, so an L-shaped
hall, a corridor or a cross-shaped chapel is two or three drags; a room dragged
inside another lays a new floor there and adds no wall. Each room keeps the
floor it was drawn with. Set *Mode* to **Carve back to rock** and the drag takes
cells away instead -- carve one square out of the middle of a hall and you have
a pillar with a wall round it. **Put in a door** turns the pointer into a door
setter: the wall edge under it lights up, a click puts a door, secret door or
window there and opens the wall behind it, and a click on a door takes it out
again. A door stays as long as the wall it sits in does; draw a room across it
and it goes with the wall. *Shade the rock* darkens everything outside the
rooms. Every drag and every door is one undo step.

What the Room tool writes is ordinary map, the same as the dungeon generator:
the floor on the lowest paint layer, the walls and doors on the **Walls** layer,
so they cast shadows, hatch, go to a virtual tabletop as sight lines and doors,
and can be selected and changed like any wall. A wall or a door you draw with
the **Wall** tool is left alone -- and a door you draw on a room's outline that
way opens the room's wall too, the next time the rooms change. A room's walls
are worked out again from the floor each time, so a room wall deleted by hand
comes back on the next drag; put a door in it instead. Rooms are laid out on
square grids; a hex map is told so.

Or let it start you off: **Generate dungeon…** at the top of the Wall panel
(and in the command palette) lays out rooms and corridors from a seed on the
map's own grid, with a plan of it in the dialog as you change the settings —
how many rooms and how big, straight or winding corridors, how many loops, how
many doorways get doors, and whether a few of the doors on the loops are
secret. What it writes is ordinary map, not a picture:

- the walls, doors and secret doors go on the **Walls** layer as walls, so they
  cast shadows, go to a virtual tabletop as sight lines and doors, and can be
  selected and changed one at a time like any wall you drew;
- the floor goes on the **Terrain** paint layer in the texture you pick, so
  painting over it works as it always has, and the rock around it is shaded,
  hatched along the walls (see below) or left plain, as *Rock* says;
- and, if you like, every room gets a numbered **note** — *Entrance* first,
  then the rooms in the order a party would meet them, each with its size —
  which is the key the export can already set beside the map.

**Caverns.** Set *Dig out* to **Caverns** and the same dialog grows a cave
instead: winding passages and chambers with walls that follow the rock rather
than the grid, the way a cave was never planned. *Hollow* is how much of the
rock is open, *Chambers* how many get a numbered note (the widest places first,
numbered from the one nearest the bottom of the map), and every pocket of the
cave is tunnelled to the rest, so all of it can be walked to. The walls are
ordinary walls -- one closed run per outline, so a pillar of rock left standing
is one wall you can select -- and they cast shadows, hatch and export like any
other. A cave is laid in the *Cave Floor* texture unless you pick another.

The same seed and settings always give the same dungeon on a map of that size.
Generating again replaces the dungeon — its floor, its walls and its numbered
notes, but not notes of your own — and one Ctrl+Z takes the whole thing away.
A secret door is only ever a second way into somewhere: a room whose only door
is hidden is a room nobody finds. Dungeons are laid out on square grids; a hex
map is told so.

**Hatching.** Select the Walls layer and tick *Hatch the rock around the walls*
for the look of an old hand-drawn plan: short bundles of pen strokes hugging the
rock side of every wall, the rock beyond left bare. *Width* is how far the band
reaches from the wall, *Stroke length* the size of the bundles, and *Ink* their
colour; each change is one undo step. Nobody has to say which side of a wall is
rock — it is worked out from the walls themselves, the way you would read the
plan: whatever touches the edge of the map is rock, a room closed off by walls
is floor, a corridor through its door is floor too, and a pocket of rock that a
ring of corridor closes off is rock again. So it works for walls you draw by
hand as much as for a generated dungeon, and it follows every wall you add,
move or delete. A room left open to the edge of the map counts as rock and is
hatched inside; close it with a wall or a door. The strokes are placed from
their position on the map, not drawn at random each time, so a wall added in
one corner leaves the hatching everywhere else exactly as it was, and the map
reloads exactly as it was saved. Generating a dungeon with *Rock: Hatched along
the walls* turns it on as part of the same step.

### Lighting for battle maps

A battle map comes with a **Lighting** layer. It is darkness with a hole cut in
it for every light, and it starts switched off — the first light you drop turns
the night on, and undo turns it back off.

- **The Light tool** drops a source where you click, and dragging aims a
  shuttered one. Sources are set in the map's own units, so a torch really is
  20 feet bright and 40 dim, and the presets are the ones from the rulebook:
  candle, torch, hooded lantern, light spell, campfire, daylight.
- **Walls cast the shadows.** A window is a wall you can see through, so it
  lights the room behind it; a closed door does not. Moving a wall moves its
  shadow with it. Hedges, stone walls and palisades drawn with the Path tool
  cast them too (see *Path*, above), and so can raised ground on a Heights
  layer (see *Heights that stop the light*, above), measured from the height
  the light hangs at (see *Lights hung high*, above).
- **The Lighting layer's panel** sets how dark the unlit map goes, the colour
  of the night, how much colour the lights wash over what they light, and
  whether walls cast shadows at all.
- **The tabletop export carries the lights as data**, and writes the image
  *without* the darkness. A virtual tabletop does its own lighting, and giving
  it a map that is already lit washes the whole thing out.

### Hex crawls

*New map* also offers a hex crawl, sized in hexes rather than pixels, and hexes
are first-class rather than merely drawable:

- **Stamps land in the middle of a hex** and walls, paths and shapes land on the
  corners, the same corner-or-centre distinction squares get. *Snap to half
  cells* adds the edge midpoints. Alt still ignores the grid entirely.
- **The measure tool counts hexes**, because a hex crawl counts in hexes and
  three hexes north-east is three hexes however long the pixel line is. It
  highlights the hexes it counted, so you can see the path it charged you for.
  With a real-world unit set it reads both: *24 mi · 4 hexes*.
- **Flat-top or pointy-top**, switchable in the Grid layer's panel. Everything
  that touches the grid follows, including the coordinates extension.

- **Hex paint** (X) fills whole hexes with a texture, edge to edge, the way
  a hex crawl is usually drawn: pick grassland, forest, badlands or anything in
  the texture picker and click a hex, or drag across a run of them. *Rings
  round it* widens the brush from one hex to seven, nineteen or thirty-seven.
  *Fill alike hexes* floods every hex joined to the one clicked that holds the
  same texture (or none) -- start a map with Fill on grassland, then paint the
  forests and the hills into it -- and *Clear hexes* takes a fill off again.
  Each stroke or fill is one step in the history, and a held drag shows the
  texture in the hexes before the button comes up. The fills live on one paint
  layer, the one the banner names, so brush work laid over them stays on top
  and the Terrain brush can still soften an edge. Two limits: a hex taken off
  with the eraser stays erased under a fill put back later (use *Clear hexes*
  instead), and hexes painted before the grid was resized, turned or moved are
  kept exactly as they were drawn rather than being moved onto the new grid --
  the tool leaves them alone, and the eraser can take them off.

The hex layer's *Hex width* is measured corner to corner. The distance the scale
counts is across the flats, which is shorter — the panel tells you both, because
a map that quietly measures 15% long is worse than one with no scale at all.

### Notes and the key

**Note** (N) pins a numbered note to the map: a title and as much text as it
needs under it. The room key of a dungeon, the points of interest on a hex
crawl, the rumour attached to a village. Pick the tool and its panel offers to
add a notes layer, which sits on top of everything else so a pin is never under
the grid or the paper.

- **The number is its place in the list.** Delete note 2 and the old 3 becomes
  2 — on the pin, in the list and in the key at once, because none of them keeps
  a number of its own that could disagree. The Notes layer's panel lists them in
  order, and clicking one selects it.
- **Select edits them**: title, note and pin colour in the Selected panel, drag
  to move, Delete to remove, each one a step in the history.
- **The export sets the key beside the image** — the same pins, numbered the
  same, on a strip of parchment down the right-hand side — and can also write
  it as a Markdown file named after the image, `Harbour-key.md` beside
  `Harbour.png`. A key longer than the map runs on below it rather than being
  cut off.
- **The players' copy leaves the pins off** (see below), and a hidden notes
  layer's pins are neither drawn nor keyed. Two notes layers — yours and
  theirs, say — each count from 1 and get their own heading in the key.

### Printing at scale

A battle map is still most often used on a table, under miniatures, and a
miniature wants a one-inch square. **Print** in the top bar (Ctrl+P, or *Print
at scale…* in the palette) writes a PDF that puts the map on paper at that
size, across as many sheets as it takes:

- **One square prints the size you choose** — an inch, 25 mm, 30 mm, 20 mm or
  half an inch. On a hex map it is one hex measured across the flats, the way
  hex mats are sold. A region map prints its grid cell at that size.
- **A4, US Letter, A3 or Tabloid**, portrait or landscape, or whichever of the
  two takes fewer sheets. The dialog shows the sheets over a picture of the map
  and says how many there are and how big the whole thing comes out.
- **Each sheet carries a strip of overlap** (none, 5, 10 or 15 mm) printed on
  both neighbours. Trim a sheet at the edge of its picture on the left and at
  the top, where the corner marks are, and lay it over its neighbours with
  that edge on their dashed line; the strip underneath takes the glue.
- **Every sheet is labelled** like a spreadsheet — A1, B1, A2 — with the sheets
  it goes beside, and has a **scale bar** at its foot to check with a ruler
  before cutting. Print at 100% (*Actual size*); a printer set to *Fit to page*
  shrinks everything, and the bar is how you find out.
- **An optional first page** shows the whole map with the sheets drawn over it.

The PDF goes into `exports/` beside the PNGs, and a copy downloads. Quality
runs from 100 to 300 dpi; 150 is plenty for a battle map. The grid, the
lighting and the note pins can each be left off, as on export. A print of more
than 200 sheets is refused — that is a poster, and wants a print shop and a
PNG. Printing does not touch the map and is not a step in the history.

### The players' copy

The map the GM keeps and the map the players are shown are not the same
picture. Tick **Also write a players' copy** in the Export dialog, or pick
*Copy: The players'* in the Print dialog, and Cartograph makes the second one
from the same layers:

- **Secret doors are drawn as plain wall**, the way the players believe them
  to be. The GM's copy keeps the dashed door.
- **Note pins are left off.** The numbers are the GM's key, and a numbered
  room is a spoiler.
- **Any layer marked GM only is left out.** The switch is in every layer's
  properties, under *Locked*; a group marked GM only takes every layer in it
  out too, and the layer row says **GM**. Traps, a hidden treasure stamp, the
  GM's own labels — put them on a layer of their own and mark it.

The dialog says what the players' copy will change before you make it. Export
writes `Harbour-players.png` beside `Harbour.png`, and with the Universal VTT
box ticked a `Harbour-players.dd2vtt` too, in which a secret door goes across
as a wall rather than a door, so the tabletop does not give it away with a door
icon; turn it into a door there when it is found. Printing writes
`Harbour - players - print.pdf`, and says *(players' copy)* on every sheet.

Nothing about the players' copy is stored except the GM-only mark: it is the
same map looked at another way, so the two copies cannot drift apart. Marking a
layer changes nothing on screen or in the GM's copy, and is a step in the
history like anything else.

### Framing the map

A map meant for a wall, a handout or a poster wants a border, and the paper's
double rule is only the start of one. **+** in the Layers panel → *Frame* (or
*Add a frame round the map* in the palette) puts a frame on a layer of its own,
over everything but the note pins. Five styles: **atlas bars**, the alternating
graduated border of an old survey sheet; a **double rule**; **ornate corners**,
with a boss in each corner and a lozenge mid-side; **rope**; and **stone
blocks**, for a dungeon level framed as if cut into the rock. *No border* draws
none of them, for a map that wants only a title, a scale bar or a legend.

Its settings are in the layer's properties: the width of the band, the margin
outside it, whether that margin is filled (so the land stops at the frame
rather than running on to the edge of the sheet), and two colours, the ink and
the ground. All of it is measured from the short side of the map, so a frame
keeps its shape when the canvas is resized, and every change is one step in the
history, as adding the frame is.

A frame is part of the picture, so it is in the export, the print and the
players' copy. Untick **Include the paper and border** in the Export dialog to
leave it off -- worth doing for a battle map going to a virtual tabletop, where
the frame would cover the outer squares.

**A title cartouche** sits on the frame: under *Title cartouche* in the frame's
properties, pick a place -- across the top or the bottom of the band, as the
plate on an atlas sheet does, or tucked inside any of the four corners -- and
the plate appears, dressed in the frame's style (a ribbon scroll for ornate
corners, a bevelled tablet for stone, a corded edge for rope) and in its ink
and ground. It shows the map's name unless it is given a title of its own, so
renaming the map renames the plate; a second line takes a region, a date or a
scale, and *Lettering* sizes the type. A title too long for the room is set
smaller rather than allowed off the map. Every change is one step in the
history, and the plate goes wherever the frame goes -- including staying off
an export without the paper.

**Grid references** letter the map round the inside of the frame -- letters
across, numbers down -- so "the inn at C4" names one square on the table.
Under *Grid references* in the frame's properties, *Divide the sheet* cuts the
map into as many columns as you ask for (2 to 26) and as near-square rows as
fit, the way an atlas plate is lettered; *Follow the map's grid* letters the
map's own squares or hexes, so a reference is a square a token can stand on.
They sit on a strip of the frame's ground just inside the band, with a tick at
every division, and a grid too fine to letter every square gets every second or
fifth. A reference is the grid's own column and row counted from the edge of
the map, so the first square or two under the frame keep their letters (a 40 x
30 battle map's first lettered column may be C) and widening the frame never
renames a square already written into your notes. Change the grid and the
references follow it; a map with no grid falls back to dividing the sheet and
the panel says so. On a hex map the columns and rows are the offset
coordinates the hex-coordinates extension prints. Each change is one step in
the history, and the references go wherever the frame goes.

**A scale bar** puts the map's scale into the picture, where an export, a print
or a handout keeps it (the one over the canvas belongs to the window and never
leaves it). Under *Scale bar* in the frame's properties, pick a corner or the
middle of the top or bottom edge; or run *Put the scale on the map, as a bar* from the
palette, which on a map with no frame adds one with no border, so you get the
bar and nothing else. It is drawn on a plate in the frame's style, as long as
the roundest distance that fits (1, 2, 2.5 or 5 and as many noughts as it
takes), marked in whole squares on a battle map where a handful fit and never
in parts of a hex on a hex crawl. *A day's travel* takes the distance your
party covers in a day and rules a second line under the bar in days, so "how
long to the coast?" can be answered off the paper. *Bar size* sets the lot.
Nothing about distance is kept in the frame: change *One cell is*, the unit or
the grid and the bar changes with it, so it always agrees with the measure
tool. It stands clear of a title in the same place and of the grid references,
and is left off rather than drawn over the border where there is no room. Each
change is one step in the history, and it goes wherever the frame goes.

**A legend** says what the marks on the map mean, and is made from the marks
that are on it. *Add a legend to the map* in the palette puts one in the bottom
right-hand corner (on a frame with no border, where the map has no frame), or
pick a corner or the middle of a side under *Legend* in the frame's properties.
It lists every symbol in use, in the order the Stamp picker has them, with the
variants of one symbol on one line; every kind of path, two colours of border
being two lines; doors, secret doors and windows; and, if you tick
*Territories*, the named regions with their colours. Each sample is drawn by
whatever draws the thing on the map, tint and colour included. Nothing about
what it lists is stored, so there is nothing to keep up to date: put down a
first lighthouse, hide a layer or undo either, and the legend has followed
before you look. What you can say about it is in the same panel, a row to each
line: untick one to leave it out, or type over its name to call *Village*
*Elven hamlet* on this map alone. A compass rose starts unticked. It sets
itself in columns, then in smaller letters, to keep to its corner, stands clear
of the title, the scale bar and the references, and is left off, with the panel
saying so, when it will not fit. **The players' copy gets a legend of its own**,
without secret doors or anything that is only on a *GM only* layer.

**On a hex crawl it lists the terrain too**, one hex of each kind of country
[Hex paint](#hex-crawls) has laid down, above the symbols and in the texture
picker's order, so *Pine Forest* can be renamed *The Mirkwold* in its row like
anything else. A terrain is listed for as long as any of it shows: paint over
its last hex, rub it out, or cover it from a layer above, and the line goes;
undo, and it is back. A thin stroke, a glaze or a scatter across a hex does not
count as covering it. *Terrain, by the hex* in the panel turns the sort off.

Its limits: ground painted freehand is not listed, only whole hexes, because a
brush stroke can be half painted over in ways that only the pixels know; there is one legend to a map; its lines
cannot be put in an order of your own; and recolouring a path you have renamed
in the legend makes it a new line with the plain name again.

### Tracing a sketch

Most maps start on paper: a sketch on squared paper, a photograph of a
hand-drawn map, an old campaign map that wants redrawing. **+** in the Layers
panel → *Trace image* (or *Add a trace image to draw over* in the palette) puts
a trace layer on top of the map, and *Choose a picture...* in its properties
loads a PNG, JPEG, WebP, GIF or BMP into it. It shows at half strength so
what you draw underneath shows through; *Opacity* sets how strongly, and
*Blend* set to *Multiply* drops the white or cream paper of a scan out and
leaves the ink. *Size*, *Across* and *Down* line it up with the map (it starts
fitted inside the map and centred), and *Fit to the map* puts it back. Drag the
layer down the stack to put it under the paint instead of over it.

**A trace is scaffolding, never part of the map.** It is left out of every
export, print, players' copy, Universal VTT image and thumbnail, and nothing
on the export dialog puts it back. Hide the layer to look at the map without
it; delete the layer when the tracing is done.

The picture is kept as a PNG in the map's own folder (`layers/<layer id>.png`),
cut down to 4096 pixels on its long side, and `project.json` records only its
size and the name it came from -- so the map stays a few kilobytes of readable
JSON. Choosing, sizing and moving it are each a step in the history, and undo
works across saves: delete the layer, save, undo, and the next save writes the
picture back into the folder. A backup keeps the map, not the picture: a
restored map reads the picture from the folder of the map it was taken from,
and its first save copies it into a folder of its own; if that map has gone,
the panel says the picture is missing.

### Working at scale

**Layer groups** are folders. Add one from the **+** in the Layers panel and
drag layers onto it; its visibility and opacity apply to everything inside, and
folding it away gets a long stack back under control. Deleting a group frees
its members rather than deleting them — it is a folder, not a container.

**Brush dynamics** let a pen's pressure, or the speed of the stroke, drive the
brush width. Width only, never opacity: painting here is mask-then-texture
precisely so that overlapping parts of one stroke do not darken each other, and
varying the opacity along a stroke would put that back. A mouse has no pressure
to report, so on a mouse the pressure setting changes nothing.

**Stamp shadow and tint** are set once on the Objects layer rather than on each
symbol, because a map wants every tree lit from the same direction.

### Presets, history and the palette

Any tool's settings — every slider plus the texture or stamp it is pointing at —
can be saved as a named preset from the bottom of the tool panel, and come back
in one click. Presets are searchable in the command palette too.

The **History** panel on the right lists every step of the session. Click any
one of them to wind the map to that point, and click a later one to replay
forwards. Panels in that rail fold away by their headings, and stay folded.

**Ctrl+K** opens the command palette: every tool, command, layer, preset and tab
in one list you can type at. It matches subsequences, so `ftm` finds *Fit the
map in the window*.

### Making it yours

Settings → Interface has five themes, six accents plus a colour picker,
interface scale, which side the tools live on, panel widths, corner rounding,
canvas backdrop, a compact icon-only tool rail, and switches for the status bar
and the scale bar. It is all CSS custom properties underneath, so a theme is a
table of colours and adding one is a few lines.

| | |
|---|---|
| `B` `E` `L` | Terrain brush · Eraser · Landmass |
| `G` `F` `R` | Scatter · Fill · Shape |
| `S` `P` `T` | Stamp · Path · Label |
| `W` `O` `M` | Wall · Room · Measure |
| `X` | Hex paint |
| `V` `H` | Select · Pan |
| `[` `]` | Smaller and larger brush |
| Space + drag | Pan from any tool |
| Scroll | Zoom about the pointer |
| `0` | Fit the map in the window |
| `Ctrl+K` | Command palette |
| `Ctrl+S` `Ctrl+E` `Ctrl+N` | Save · Export · New map |
| `Ctrl+Z` `Ctrl+Shift+Z` | Undo · Redo |
| `Ctrl+C` `Ctrl+X` `Ctrl+V` `Ctrl+D` | Copy · Cut · Paste · Duplicate |
| `R` `Shift+R` (holding something) | Turn what Select holds clockwise · anticlockwise |
| Shift+click, drag on empty map | Add to what Select holds · pick up what a box encloses |
| `Ctrl+A` `Esc` | Pick up everything · put it all down |
| Alt (held) | Ignore grid snapping |

## Extensions

Everything the editor can do, an extension can add to: tools, layer types,
panels, commands, export formats. An extension is a folder under `extensions/`
with a manifest and an ES module — no build step, no bundler, no package
manager. Three worked examples ship with the program and
[EXTENSIONS.md](EXTENSIONS.md) documents the API.

They are not sandboxed. An extension runs with the same reach the editor has, so
read one before you put it in the folder. The Extensions tab lists what loaded,
what failed and why, and lets you turn any of them off.

### Furnishing a battle map

The starter pack has floors as well as ground: **flagstones**, **wooden
floorboards** and **cobblestones**, under *floor* in the texture picker. Pick
one for the Floor layer in the Layers panel, paint it with **Terrain**, or give
it to **Generate dungeon…** as its floor. They tile at five feet to the
seventy-pixel square, the scale of a new battle map.

And furnishings to stand on them, drawn from above rather than side-on, under
*furnishing* in the stamp picker: a barrel, a crate, a table, a bed, a chest, a
bookshelf, a rug and a well, three variants of each. At a size of 1 they are
drawn to the grid -- a table is two squares long, a bed one by two -- and the
Stamp tool mixes the variants as it does for trees.

For going underground there is a **cave floor**, an **underground pool** and a
**lava flow** among the textures, and under *underground* in the stamp picker a
pillar, stalagmites, rubble, a campfire, an altar, stairs down, a brazier and
cave mushrooms, again three variants of each and drawn to the same scale.

For a house, a keep or a temple there is **brick**, a **woven carpet** and
**marble tiles** among the floors, and under *fittings* in the stamp picker the
things built into a room or too heavy to carry out of it: a door, a portcullis,
a trapdoor, a wall torch, a statue, an anvil, a cauldron and a chair. The door,
the portcullis and the wall torch are drawn to sit on a wall: the door across a
one-square gap, the torch against the top edge of its box. A starter pack baked
before any of these existed gains them on the next launch, from its own seed.

For the road and the market square there are **sandstone blocks** and **straw**
among the floors and a **frozen lake** among the land textures, and under
*camp* in the stamp picker a tent (a ridge tent or a bell tent), a market stall,
a signpost, a weapon rack, a bedroll, a haystack, a cart and a woodpile, three
variants of each and drawn to the battle-map scale.

For the shore there is a **mosaic floor** for the villa above the harbour, a
**shingle beach** among the land textures and a **coral reef** among the water,
and under *coast* in the stamp picker a rowing boat (oars shipped or out), a
jetty, an anchor, a fishing net, a buoy, a reef breaking the water, a sea cliff
and a shipwreck, three variants of each. The first five are drawn to the
battle-map scale; the reef, the cliff and the wreck read on a chart as well.

For the workshops of a town there is a **herringbone parquet**, **hexagonal
tiles** in fired clay and the black **smithy cinders** among the floors, and
under *workshop* in the stamp picker a forge (hearth, bellows, sometimes a
quench tub), a workbench with its tools, a loom, a spinning wheel, a potter's
wheel, a grindstone, a kiln (lit or cold) and a tanning frame, three variants of
each and drawn to the battle-map scale -- the things to put in the rooms the
Room tool draws.

For a hex crawl there are three more kinds of country among the land
textures -- red **badlands** cut into terraces, a purple **heather moor** and a
dense **jungle** -- made to be told apart at a glance when Hex paint lays them a
hex at a time, and under *wilds* in the stamp picker the things a hex can hold:
a barrow, a temple (standing or fallen), an obelisk, a monster's lair, a mesa,
an oasis, a crater and a wayside inn, three variants of each and drawn at the
scale of the mountains and the ruins.

For the inside of a castle there is a **chequered stone** hall floor and the
inlaid red **encaustic tiles** of a chapel among the floors, and **bath water**
over a tiled pool among the water, and under *keep* in the stamp picker a
throne on its dais, a pew, a lectern (some with a brass eagle), a bathtub
(coopered or copper), an armour stand with a shield in a heraldic colour, a
font, a writing desk and a hearth (lit or cold), three variants of each and
drawn to the battle-map scale.

For a manor's garden and its kitchen there is **garden gravel** and the red
**quarry tiles** of a scullery among the floors, and a **striped lawn**, mown
one way and then the other, among the land textures; and under *garden* in the
stamp picker a topiary (a ball, a block or a tiered yew), a sundial, a garden
bench (wood or stone, sometimes with a basket or a book left on it), a herb bed
with its lavender, a rose arch, a bird bath (with a bird, now and then), a
gazebo with a six- or eight-sided roof, and a cold frame of seedlings with a
light propped open, three variants of each and drawn to the battle-map scale.
Hedges, fences and stone walls to put round it are path kinds, above.

For a harbour there are **wharf boards** -- the silvered deck of a timber
quay, with the water dark between the boards and a pair of nails on every
joist -- and **fan setts**, granite laid in overlapping fans, among the floors,
and **kelp wrack**, the tide line strewn with weed and shells, among the land
textures; and under *harbour* in the stamp picker a stack of crates (three or
four, stencilled), a treadwheel harbour crane with its jib swung out, lobster
pots, a bollard (iron or timber, sometimes with a line made fast), a capstan
with four or six bars, a net hung to dry on its rack, a fishmonger's slab on
ice with baskets beside it, and a coil of rope, three variants of each and
drawn to the battle-map scale.

For a siege there are **churned mud**, cut by the siege train's wheel ruts
with rain lying in them and trodden by boots and hooves, and **trampled
snow**, white between the paths a camp has walked and the mud showing
through them, among the land textures, and **charred boards**, a floor after
the fire, burnt to charcoal in places and crazed into blocks, among the
floors; and under *siege* in the stamp picker a trebuchet (its arm swung to
a different angle each time, a stone in the sling), a ballista with bolts
beside it, a battering ram under its roof of hides, a siege tower with its
drawbridge raised, a mantlet to shoot from behind, a wicker gabion of earth,
a cheval de frise and a pile of stone shot, three variants of each and drawn
to the battle-map scale. City walls to besiege are a path kind, above.

Art version 16 adds the road to the gate: **rush matting**, plaited strips
sewn edge to edge with the slant turned about from strip to strip, among the
floors, and **fallen leaves**, a wood floor in autumn, and a **salt flat**, a
white crust broken into plates by heaved ridges with brine lying in the
lowest, among the land textures; and under *road* in the stamp picker a toll
gate with its banded pole and counterweight, a sentry box, a milestone, a
hitching rail (sometimes with a trough), a maypole with its ribbons out, a
dovecote with its birds, a travelling coach with the luggage roped on its
roof, and a beacon, lit or ready, three variants of each and drawn to the
battle-map scale.

Art version 17 adds the churchyard and what lies under it: **ledger stones**,
grave slabs let into a chapel floor with their borders cut round them, a cross
on some and the brass of a memorial on others, among the floors, and **moss**,
low cushions crowding over damp ground with a stone or two showing through,
and **scattered bones**, a charnel pit's or a dragon's floor, among the land
textures; and under *graveyard* in the stamp picker a grave with its stone
(fresh earth or grassed over, kerbed or not, flowers now and then), a
churchyard cross on its three steps, a table tomb (a carved effigy on some),
a mausoleum under a pitched stone roof or a dome, a lych-gate in the
churchyard wall, a yew with its red berries, an open grave with the spoil
heaped beside it and the spade left in, and a coffin on its bier, under a
pall, a wreath or with its lid set aside, three variants of each and drawn to
the battle-map scale.

Art version 18 goes down the mine: **hewn rock**, a driven level with the pick
marks still in its faces, **ore vein**, gold in quartz wandering through dark
rock, and **coal seam**, broken square and shining where it catches the lamp,
all among the floor textures; and under *mine* in the stamp picker a length of
mine rails (two squares long and flush at both ends, so lengths laid end to end
join; turn *Tilt*, *Size variation* and *Mirror some* off to lay a line of
them), an ore cart, heaped with ore or coal or empty, a timbered shaft with its
windlass and ladder, an ore heap, a timber set to hold the roof up, a sluice
box with the gold caught behind its riffles, powder kegs, sometimes with a
trail run from one, and a crystal cluster in violet, blue or green, three
variants of each and drawn to the battle-map scale.

Art version 19 builds a ship: a **ship's deck** of narrow planks with pitch in
the seams, the **wood shavings** and adze chips of the yard, and **sailcloth**
laid out on the loft floor, all among the floor textures; and under *shipyard*
in the stamp picker a hull in frame on the slip, a mast with its yard and
furled sail, a ship's wheel, a deck gun on its carriage, a cargo hatch
(sometimes with a grating off and a ladder down), a saw pit, a pitch pot over
its coals and a timber stack.

Art version 20 goes back out into the wilds, for the hex crawls: **savanna**,
gold grass worn to red earth with flat-topped thorn trees standing apart on it,
**mangrove swamp**, low dark trees wading on their roots along mud banks, and
**autumn forest**, a wood turning in drifts of amber and russet, all among the
land textures; and under *wilds* in the stamp picker, side-on and about the size
of a hex, a ziggurat (overgrown, sometimes), a great tree with ordinary ones at
its foot to measure it by, a sinkhole, some with a stream falling in, an old
battlefield, a thatched hamlet, a geyser, a giant's bones and a wizard's tower,
three variants of each.

Art version 21 is for the long road across a hex crawl: **steppe**, short grass
combed one way by the wind, with low shrubs and grey stones, a **glacier**,
blue-white ice carrying a stripe of moraine with a field of crevasses opening
across the flow, and **canyon country**, a warm plateau cut by winding gorges
with one wall in the sun and one in shadow and water at the bottom, all among
the land textures; and under *wilds* in the stamp picker, side-on, a caravan of
pack camels, a mountain pass with the road zigzagging up to the saddle, a ford
with its stones showing and a signpost on the bank, a waymark cairn, a rope
bridge slung over a gorge, a walled caravanserai, a grassed-over hill fort and
a camp of round felt tents with a horse-tail standard, three variants of each.

Art version 22 is the kitchen. **Cloud forest**, a wet mountain wood packed with
dark crowns and tree ferns with the cloud lying over it in drifts, and **rock
pools**, dark wet rock at low tide with pools that deepen to blue, weed at
their rims and barnacles on the dry stone, are among the land textures;
**terrazzo**, chips of marble and stone in pale mortar between brass strips,
is a floor. Under *kitchen* in the stamp picker, seen from above at battle
scale: an iron kitchen range with its hotplates and a pot on the fire, a
butcher's block of end grain with a joint and a cleaver, a domed bread oven
with its peel and loaves cooling, a roast on a spit over a ring of fire
stones (a whole beast or a row of fowl), a rack of copper pans, a butter
churn, a stone sink with its pump and draining board, and a larder shelf of
crocks, jars and cheeses, three variants of each.

Art version 23 is market day. An **orchard in blossom**, fruit trees on a grid
with every other row set over and petals already down on the grass, and a
**rutted track**, packed earth worn into two pairs of wheel ruts with grass
left down the middle and rain standing in the ruts, are among the land
textures; a **duckweed pond**, still dark water drawn over with mats of weed,
is water. Under *market* in the stamp picker, seen from above at battle scale:
baskets of apples (red, green, or a cabbage or two), a stack of cheese wheels
with or without a wedge cut, bolts of cloth on a trestle, open sacks of spice
with a scoop in one, buckets of cut flowers, a merchant's scales with goods in
one pan and weights in the other, a potter's wares on a reed mat and a pile
of folded rugs, three variants of each.

Art version 24 is fair day: **trodden grass**, a green the crowd has walked
bare in patches, and a **lavender field** in rows, are land; **sawdust**, as
laid in a show ring or a booth, is a floor. Under *fair*: a carousel, a
puppet booth, a ring-toss stall, a high striker, a fortune teller's tent,
archery butts, a tilt barrier and a skittle alley.

Art version 25 is the menagerie: **wooden shingles** and a **glasshouse
roof** are roofs, **tanbark** a floor. Under *menagerie*: a cage wagon, a
bear pit, an aviary, a hurdle pen, a tethering post, a snake charmer's
basket, a falconer's bow perch and a beast crate.

Art version 26 is the wizard's study. **Lapis tiles**, polished slabs of
lapis lazuli streaked with calcite and pricked with gold, set in gilt
fillets, and **rune-cut flagstones**, grey slabs in a running bond with a
warding rune glowing in the groove of some of them, are floors; **blighted
ground**, ash-grey earth split by cracks where something green and sickly
wells up, among dead stalks, is land. Under *arcane*, seen from above at
battle scale: an alchemist's bench with its alembic over a spirit lamp,
vials, mortar and book of receipts; an athanor, the alchemist's round brick
furnace with a crucible in its sand bath and the coals glowing at the stoke
hole; a summoning circle chalked (or painted in red) with a five-, six- or
seven-pointed star and a candle at every point; an orrery on its round
table; a rack of scrolls in pigeonholes; an octagonal scrying pool of black
water with the wrong stars in it; a brass telescope on its tripod with the
astronomer's stool and chart; and a crowd of specimen jars, three variants
of each.

Art version 27 is below decks. **Bilge water**, dark and still with a skin of
oil banding the light and drifts of scum and wood chips on it, is water; a
**copper roof**, long sheets between standing seams gone green in streaks
where the rain runs, is a roof; a **painted floorcloth**, canvas painted in a
lattice of dark and light lozenges lined out in red, crazed and worn back to
the canvas where feet go most, is a floor. Under *cabin*, seen from above at
battle scale: a hammock slung between its rings; the master's chart table,
fiddled round the edge, with the chart weighted at its corners, the track
pricked off, a parallel rule, dividers and a gimballed lamp; a sea chest with
rope beckets and a painted lid; a box bunk with its lee-board and curtain; the
stern windows with the cushioned locker under them; the binnacle, its compass
card under a brass hood between the two corrector spheres; a mess table with
its fiddles up and the men's plates and mugs in them, a bench either side; and
the chain pump that keeps the bilge down, its crank handles out either side
and the dale carrying the water away. Three variants of each.

Art version 28 goes down into the hold and the galley. **Stone ballast**, a
bed of rounded grey stones shaded one by one; **dunnage boards**, loose
planks laid across the frames with the dark of the bilge between them; and a
**cable tier**, the great anchor cables coiled flat in rows, the twist of the
rope showing on every turn -- all three floors. Under *hold*: the galley stove,
an iron firehearth on its brick bed with the boiler under two lids and the
grate glowing; the ship's coppers, two great pots let into the hearth; a cask
tier, casks lying side by side in their chocks; water butts lashed to the
rail; the bread room's bins of biscuit; hen coops with the birds between the
slats; a hold stanchion with its iron knees; and pig iron ballast stacked on
the shingle. Three variants of each.

Art version 29 is for the rooms the lamps light, made the day lights could be
hung. **Basketweave parquet**, square blocks of oak strips woven at right
angles; **sooty flagstones**, the flagstone floor blackened in drifts round a
hearth, with scorch rings and spatters of wax; and **brass-inlaid stone**,
dark polished stone with brass lines, lozenges and rosettes let into it -- all
three floors. Under *lamps*, each standing in its own pool of light: a
cartwheel chandelier on its chains, candles round the rim; a hanging lantern
on its chain from the beam, four-sided or six; a candelabrum, branched in a
row or round like a tree; a cresset, an iron basket of burning pitch throwing
sparks; a votive candle stand, rows of candles in a tray of sand with the
alms box; a light crystal on its plinth, faceted and glowing in one of four
colours; a standing oil lamp with the flame at its spout; and a rushlight in
its iron clip. Three variants of each, some unlit.

## Adding your own art

See [ASSETS.md](ASSETS.md). Short version: drop a folder of PNGs into
`assets/packs` and press *Rescan folder*, or use *Import files…* on the Assets
tab. Anything in a `terrain` sub-folder becomes a brush texture; everything else
becomes a stamp.

## Notes on how it is built

**It only listens to itself.** The server binds to `127.0.0.1`, never to the
network. Any request carrying an `Origin` that is not this server is refused, so
a page open in another tab cannot drive the file API. A refused request also
closes the connection rather than answering and reading on: this is a keep-alive
server, and a body left unread on the socket is parsed as the next request —
one that carries no `Origin` and so passes the check the first one just failed.
That is true of **every** request, not only the ones addressed to the file API:
a body is read or refused before the server decides what the request was for,
because the socket does not care which handler was going to answer. Every path a
request names — project, pack, asset — is resolved and then checked to be inside
the folder it belongs to before anything is opened.

**Other people's files run nothing.** Art packs and map folders are served with
a sandboxing header, so an SVG or an HTML file in a pack you downloaded cannot
run a script as the editor if it is opened as a page. Numbers JSON cannot
carry — `NaN`, `Infinity` — are refused on the way in, from a request or from a
file on disk, rather than written back out in a form the browser cannot read.

**The art is generated, not downloaded.** `tools/terrain.py` and
`tools/stamps.py` write the whole starter pack from a seed, so there is nothing
shipped whose licence you have to take on trust, and the pack can be re-rolled.
Terrain tiles are raster and wrap seamlessly; symbols are SVG so they stay sharp
when you export at print size. The pack records the version of the generators
that baked it (`ART_VERSION` in `tools/genpack.py`), and an older pack is
rebaked on launch from its own seed and tile size. That only works because art
is only ever added: a recipe already in the pack is never changed, since every
map on disk is drawn from it, and `test/art.mjs` checks that a bake is
byte-for-byte repeatable.

**Painting is a mask, then a texture poured into it.** A stroke is drawn as a
shape first and the texture is filled into that shape, rather than the texture
being smeared along the path. That is what stops the overlapping parts of a
single stroke darkening each other at anything below full opacity.

**Only what changed is redrawn.** Each layer owns an offscreen canvas; those are
composited into one flat image, and the flat image is what the screen draws
under the pan-and-zoom transform. Panning and zooming re-run no painting at all,
and a brush stroke re-composites only the rectangle it just touched — so a long
drag costs the same per frame as a short one.

**The chrome is one table of custom properties.** Every colour, radius and rail
width in the interface is a CSS variable on `:root`; a theme sets a dozen of
them and the light-mode flag is derived from the background's luminance rather
than hard-coded, so a theme added by hand gets readable selection colours for
free.

**A reloaded map is pixel-identical to the one you saved.** The coastline is
derived work — a shelf grown from the land mask, an ink line traced round it —
and deriving it in pieces while you paint has to produce exactly what deriving
it in one go at load time produces. The repaint rectangles are snapped to a grid
and the shelf is grown on a whole-canvas copy of the mask for precisely that
reason. `test/verify.mjs` asserts it.

## Testing

Start the program, then:

```
node test/verify.mjs http://127.0.0.1:7870
```

82 checks driving the real program in a real browser: the server's two security
guards, every tool actually painting, undo and redo, the save/reload round trip
rendering identically, importing a file and finding it in the picker without a
restart, export writing a correctly sized PNG, layout at two window sizes, the
two painting costs that have to stay inside a frame, theming and interface
settings surviving a restart, presets round-tripping, the history panel winding
a map back and replaying it to exactly the same pixels, the scale bar, and the
extension host loading all three examples and rendering a custom layer kind.

There are narrower scripts beside it, 2,257 assertions in all: `cover.mjs`
(cover by the four-corner rule: the mode and its panel, open ground, a wall
across the whole of a target's face and across half of it, one corner
showing past the end of a wall, peeking round a corner from the one corner
that sees, raised ground and a giant's eye height over it, the target's
square and the red lines on screen, one square to itself, a hex grid,
nothing in the history, the extension API; and the three textures and eight
symbols for a library), `eyes.mjs` (a
line of sight between creatures of different heights: the far end's box and
the tick that hides it, a halfling close behind a pillar not seeing a giant
beyond it, the answer the same measured from either end, a
giant seen over a pillar half way and a shorter one not, the line redrawn
when a box changes, each end's tag, the far height remembered while ticked
and ignored, the values a saved file can hold, a far end on a ledge, the
answer with one height unchanged; and the three textures and eight symbols
for a bedchamber), `keeproute.mjs`
(a measured route kept as a path: the button and the kind it becomes, Enter
keeping a route of three legs as one path with a corner at every stop,
drawn sharp, named with the distance and the days and as long as the route,
in the Path tool's width and colour, the route cleared, one undo step and
its redo, a road and a sea route, no name when naming is off, no days on a
map with no day's travel, a kind nobody travels falling back to a trail,
nothing kept with no route or from a sight line, a locked paths layer
keeping the route on screen, a reopened map; and the three textures and
eight symbols for a bathhouse), `hanglight.mjs` (a light's height above its
own square: the shadows behind a pillar, outside a pit and beside a ledge
from the floor and hung at several heights, the Light tool's slider and the
Selected panel's with their undo, the players' copy, the marker, a reopened
map; and the eight symbols for lamps and their three textures), `sight.mjs`
(the Measure tool's line of sight on a battle map: the mode and the eye
height in the map's units, open ground, a wall stopping it where it crosses
and a window not, a hidden walls layer, a pillar hiding one creature from
another and the square and height named, two ledges seeing over it, a ledge
seeing down past it, ground level with the eyes only grazing, a taller eye
height, a creature's own square, pits seen from near and far, a diagonal
through the corner between two ledges, a line along a grid line, two clicks
and a third, Backspace, the picture's colours, nothing in the map or its
history, the route mode untouched, the extension API; and the three textures
and eight symbols for a ship's galley and hold), `heightlight.mjs`
(raised ground on a battle map stopping the light: off until asked, the
Layers panel's setting and its height in the map's units, a pillar
shadowing what is behind it and its own top but not the ground beside it, a
five-foot step let through at the ten-foot default and stopped at five, a
light on a ledge shining down off it and one at its foot kept off it, a lamp
down a pit walled in and lighting its own floor, one beside the pit shining
across it, one layer's setting leaving another layer's pit alone, the edges
joined along the grid, the Height tool's stroke and its undo and redo
relighting, hiding the layer, moving the grid, a GM-only layer left out of
the players' copy, a reopened map lit the same; and the three textures and
eight symbols for a ship's cabin), `heights.mjs`
(the Height tool on a battle map: the layer offered, added under the stamps
as one undo step, the height in the map's units, a drag raising the squares
it crosses one op a square, the wash, the ledge and which side its hachures
fall, one number to a patch, a pit, the climb and drop of a route measured
as the straight line and counted in squares, the stops in the middle of a
square, Back to ground level and its undo and redo, a clear over nothing
pushing no step, a hidden layer not measured, the limit on a height, the
Layers panel's shading and numbers, a file out of order drawn the same, the
upper of two layers winning, the heights moving with the grid, the extension
API, a reopened map drawn and measured the same, a hex map left alone; and
the three textures and eight symbols for the wizard's study), `difficult.mjs`
(the Difficult tool on a battle map: the layer offered, added under the
stamps as one undo step, a drag marking the squares it crosses one op a
square, the picture, the toast on a map measuring the straight line, routes
priced under every square one, one-then-two and along the sides only, a
route's price carried leg to leg, the wider brush, Clear and its undo and
redo, a clear over nothing pushing no step, a hidden layer not counted, the
three marks in the Layers panel, the marks moving with the grid, the
extension API, a reopened map drawn and priced the same, a hex map left
alone; and the three textures and eight menagerie symbols), `diagonals.mjs`
(the four rules for a square grid chosen in the Map panel: the straight line
measuring as before with corner snapping, every square one with the squares
charged for shaded and each a step of one, one-then-two with the count
running on across a stop but not into a fresh measurement, along the sides
only turning the corner at each diagonal, days on the squares, a map in hexes
as its unit, corners and a hair either side of one, nonsense in a file and a
hex map both read as the straight line, the rule taken off the scale, the
extension API, the rule saved and reopened, no rule offered on a hex map; and
the three textures and eight fair symbols), `roads.mjs`
(a road drawn with the Path tool on a hex map: no box before there is one, a
box only for the kinds drawn, shares stored only below 1 and held at a tenth,
nonsense and other path kinds ignored, the hexes entered along the road at
their share and the one where the route joins it at full price, a road
through priced forest, days and legs on that, two neighbouring roads not
joined, a trail priced as a trail, a hidden road not followed, undo and redo
of the path taking its box out and back, a trail turned into a hedge in the
Selected panel taking its box with it, the renderer and the going reading
one line, the shares saved and reopened, a square map left alone; and the
three textures and eight market symbols), `going.mjs`
(a route on a hex map priced by its country: nothing asked before anything is
painted, a box for each painted texture named as the library names it, prices
stored only when not 1 and held between a quarter and ten, nonsense in a file
counted as 1, each hex entered counted once and the first not at all, the
running going at each stop, days on the going with the plain figure kept,
undo and redo of the paint, a repainted hex, the prices saved and reopened, a
square map left alone; and the three textures and eight kitchen symbols),
`routes.mjs`
(routes in the Measure tool, driven with the mouse: a drag as one leg saying
what it always said, clicks adding stops with the total the legs added up and
a running total at each, a double click, Backspace, Esc and a fresh drag;
the day's travel on the map, emptied, refused when negative, taken from a
scale bar when the map has none and saved with the map; hex legs counted and
shaded end to end; a held river's and a held road's length along the line as
drawn, and after reshaping; then the steppe, glacier and canyon textures
tiling and the eight symbols for the long road), `ground.mjs`
(terrain in the legend: hexes painted with the mouse, covered by every kind of
shape, stroke, eraser and layer and uncovered again, with what only seems to
cover them left alone; hexes cut by the edge of the map or laid on another
grid; the players' copy; the panel; and reloading pixel-identical; then the
savanna, mangrove and autumn-forest textures tiling and the eight new symbols
for the wilds), `legend.mjs`
(a legend made from the map: every route that changes what is on it, from a
stamp put down with the mouse to a layer hidden, an undo and a redo, leaving
the frame on screen the same as one drawn afresh; lines renamed, left out and
put back, each in one step; its place clear of the border, the references, the
title and the scale bar in forty-eight arrangements; forty symbols more set in
columns; nonsense in a hand-edited file passed over; the players' copy without
the secret door or the GM's layer; and reloading pixel-identical; then the
deck-planks, wood-shavings and sailcloth textures tiling and the eight shipyard
symbols), `scalebar.mjs`
(a scale bar on the map: the palette putting one on a map with no frame and no
border, in one step; its length the distance it claims by the measure tool and
by its pixels; a round distance at every scale from a hundredth to ten
thousand; the scale, the unit and the grid each taking the bar with them, and
an emptied scale box put back; the day's travel ruled to the same scale and
left off when it will not fit; every place, style and size clear of the title
and the border; whole squares on a battle map and whole hexes on a hex one;
left off an export without the paper, and reloading pixel-identical; then the
hewn-rock, ore-vein and coal-seam textures tiling and the eight mine symbols
placed with the real tools), `pathnames.mjs`
(names along paths: the fields offered for a held river, in water blue; a name
given as one step and set beside the river above the line, in the middle and
not along the whole course; On the line moving it onto the river; Name size,
undone on its own; Name along it kept as a share of the course, the button
that hands the place back, undone and redone; the straightest stretch found
on a course that zigzags past its middle, the same from either end, the
middle of a straight one, a name longer than its path centred, a hand-edited
place ignored and one at the very end kept whole; a name on a stream that
hooks back set straight and reading forwards, and one on a stream that only
dips kept curved; a river drawn east to west still lettered above; a river moved taking its name with it; Show names on
the layer; an empty name or one of spaces drawing nothing; a set offered no
name; Suggest a name in a road's words for a road, as one step; the map
reloading pixel-identical; and the churchyard art: three textures that tile
and eight symbols, three variants of each, placed with the Stamp tool),
`gates.mjs`
(gatehouses: Add a gate on a held city wall as one step, in the middle; the
passage drawn as open ground with a square tower either side out past the
wall's face, the round tower under it left out and the end towers kept; an
open gate letting the torchlight through and a shut one stopping it, and in
the tabletop file as a door, open or shut, with the wall in two pieces; a
second gate in the widest gap; a move and then a shut from the panel both
kept, two steps, undone and redone in turn; Remove gate renumbering the rest
and leaving no empty field behind; Run it the other way leaving the gate in
place with its towers turned, and a mirror moving it with the wall; a
gatehouse tower clicked picking up its wall; a stone wall offering no gates
and casting one line; a set of walls offered none; hand-edited gates with no
number, at the ends and on a short wall; the map reloading pixel-identical;
and the road art: three textures that tile and eight symbols, three variants
of each, placed with the Stamp tool), `citywall.mjs`
(city walls: the kind offered with Towers every, sharp, blocking and up to
160 px wide; a drawn wall written with its towers as one step; towers at the
ends, the shared corner and evenly between, and only the ends and corners at
0; a tower standing out past the wall and nothing between; the battlements
on the left of the way it was drawn, turned by Run it the other way and kept
facing out by a mirror; Towers every in the Selected panel as one step with
undo; a tower clicked picking up its wall; the torch's shadow and the
tabletop file; a hedge made a city wall; a set with a hedge leaving the field
out; the map reloading pixel-identical; and the siege art: three textures
that tile and floor a room, and eight symbols, three variants of each, placed
with the Stamp tool), `barriers.mjs`
(paths that block the light: the option offered for a hedge and ticked, for a
fence and unticked, and not for a river; a drawn hedge throwing a shadow
behind it and leaving the near side as it was; the hedge in the export's
objects that block sight, in grid cells, and the lighting and the export
casting from the same line; the shadow following the Selected panel's tick
box as one step with undo and redo, a drag with the Select tool, the layer's
eye, a group's eye and a GM-only layer in the players' copy; a river, or a
hedge saved before this, never casting; a hedge and a river held together
editing their shared fields; the export dialog ticking the tabletop file for
a hedged map; the round trip pixel for pixel; then the wharf-board, fan-sett
and kelp-wrack textures tiling and flooring rooms, and the eight harbour
symbols placed with the real tools), `paths.mjs` (the
path kinds: a battle map's Path tool saying where to get a paths layer, +
adding one under the stamps as one step with undo and redo, the palette, all
ten kinds in the Kind list, Sharp corners offered and ticked for a fence, each
new kind drawing with its own width and colour as one step, a rebuild drawing
the jitter identically, a cliff's teeth below a line drawn left to right, Run
it the other way moving them above as one step and leaving the points alone,
undo, a mirrored cliff keeping its side, a fence picked up between its ends and
not from fifty pixels off, the kind changed in the Selected panel, a kind this
build does not know drawn as a river from the tool and from a file, a locked
layer called locked, the round trip pixel for pixel; then the gravel, lawn and
quarry-tile textures tiling and flooring rooms, a fence's sharp corner, and the
eight garden symbols placed with the real tools), `arms.mjs`
(coats of arms: the same seed giving the same coat, 400 seeds keeping the rule
of tincture with no bare field and at least 300 different coats, a coat already
on the map not drawn again, the blazon of six coats word for word, anything in
a file that is not a coat replaced from the tables; then on a map, Arms for
every region as one step with undo and redo and nothing pushed the second time,
the shield drawn above the name, Show arms and the shield shape, the dialog
opening on the region's coat, a chevron offering only one or three charges, the
blazon following the selects, Use these, Another, Cancel and Remove as one step
each, a held label offering no arms, the palette, a locked layer refused, a
coat the program never wrote drawn without an error, and the round trip pixel for pixel; then the chequered,
encaustic and bath-water textures tiling and flooring rooms and the eight keep
symbols placed with the real tools), `hexpaint.mjs`
(Hex paint: a click filling one hex out to its six corners and not its
neighbour, painting it again pushing nothing, a quick drag filling every hex on
its line, a second texture taking a hex over, the one-ring brush, undo and
redo, Clear, Fill flooding the empty hexes and swapping a painted run, a half
hex at the map's corner, brush paint staying on top of the hexes, a second
paint layer selected without splitting the fills, Escape, a locked layer and a
square grid refused, hexes painted before the grid was resized left as drawn,
and the round trip pixel for pixel; then the badlands, heather and jungle
tiling and painting hexes and the eight wilds symbols placed with the real
tools), `rooms.mjs`
(the Room tool: a drag making one floor op and four runs of wall on the grid,
a click making nothing, a touching room joining the first with no wall left
between them and every edge of the outline walled once, undo and redo, a
second floor keeping its own texture with no wall where the floors meet, a
room inside a room retexturing it, carving a pillar and seeing the old floor
through the hole, a door making a gap exactly one edge wide and a click away
from a wall refused, a door surviving a room elsewhere and going with its wall
when a room is drawn across it, a hand-drawn wall left alone and a hand-drawn
door opening the outline, a room drawn round a lamp casting shadows at once
and undo lifting them, the walls and doors in the Universal VTT export, the
rock shade on and off, a locked walls layer and a hex map refused, and the
round trip pixel for pixel; then the parquet, hexagonal-tile and cinder floors
tiling and flooring rooms and the eight workshop symbols placed with the real
tools), `names.mjs`
(suggested names: the same seed, style and kind giving the same twelve and
another seed others, a name to avoid avoided whatever its case, every style
naming every kind, islands called islands and mountains mountains, a sweep of
seven thousand names with nothing from the filter's list, no unprintable
character and no three vowels running, the chooser in the Label dialog showing
exactly the generator's names for its seed, More, a chip filling the box
without placing anything, Place as one step, a water label asking for a sea,
the style remembered, a name on the map not offered again, the Region dialog,
renaming a held label and a held region from the Selected panel as one step
that undo and redo take back and bring back, Cancel changing nothing, a name
from the palette waiting for the next label on that map and only that one,
five pages of More never repeating a name, and the round
trip pixel for pixel; then the thatch, slate and pantile roofs tiling and the
eight town symbols placed with the real tools), `rivers.mjs`
(generated rivers: the same seed on the same land giving the same rivers and
another seed others, every point but the mouth on land, each main river ending
beside the sea and starting inland, the river count and the tributaries doing
what they say, the widest river the width asked for, tributaries narrower,
rivers from opposite shores of a thin island stopping short of each other,
Cancel changing nothing, Generate one step in the history that undo and redo
take back and bring back exactly, a hand-drawn road and a duplicated river
surviving a second generation, Keep them adding, the round trip point for point
and pixel for pixel, and a locked layer, a map with no land and a battle map
refused with a message; land running to the edge of a map that is not a whole
number of cells read as land, a map with no sea still getting rivers that leave
by the frame, no river wider than the width asked for whichever basin is picked
first, and a hidden Paths layer refused; then the riverbed, mudflat and reed-bed textures tiling
and the eight river symbols placed with the real tools), `trace.mjs`
(trace images: offered by the new-layer dialog, adding it one undo step, an
empty one changing nothing, the picture recorded by size and name and never as
pixels, fitted and centred, on screen at half strength and in no export --
the players' copy included -- unless asked for by name, hidden with its layer,
Size, Across, Down and Fit each one step, the save writing the picture into the
map's folder, the reload pixel-identical, a layer deleted, saved and undone
having its picture written back, a picture replaced, saved and undone leaving
the first one in the folder, a restored backup reading the picture from the
map it came from and its first save copying it, a large JPEG cut down to a
4096-px PNG, and a missing file said to be missing; then the vineyard, wheat-field and
packed-earth textures tiling and the eight farm symbols placed with the real
tools; and a map deleted while open and saved again, a backup whose picture the
old folder no longer holds, and a save made while a picture is still loading),
`refs.mjs`
(grid references: none on a new frame or one saved before them, a divided
sheet lettered A to H and numbered from 1, the column count, a map with no grid
falling back and saying so, a battle map lettered square by square with the
grid's own indices, widening the frame renaming nothing, a grid change carrying
the frame with it to exactly what a fresh draw gives, a fine grid lettered
every few squares, hex columns, a hand-edited setting held to sense, left off
an export without the paper, and the round trip; then the mosaic, shingle and
coral-reef textures tiling and the eight coast symbols placed with the real
tools), `cartouche.mjs`
(the title plate: none on a new frame and none on a frame saved before it
existed, the map's name read rather than copied, renaming the map redrawing it
to exactly what a fresh draw gives, a title of its own, a blank one going back
to the name, a second line, lettering size, all seven places, each frame style
dressing it differently, a long title shrunk to fit, a hand-edited one held to
sense, left out of an export without the paper, and the round trip; then the
sandstone, straw and frozen-lake textures tiling and the eight camp symbols
placed with the real tools), `frames.mjs`
(map frames: offered by the new-layer dialog, one per map, on top and
selected, the margin filled and the middle untouched, five styles each drawn
differently, every panel change one undo step, left out of an export without
the paper, a hand-edited frame held to range, the palette command, adding it
undone and redone, and the round trip; then the brick, carpet and marble
floors tiling and the eight fittings placed with the real tools), `backups.mjs`
(unsaved work: an untouched map replaced quietly, the question before a new
map, an open and a restore, a backup kept before the answer and on Cancel too,
a failed backup said so, a restore exactly as it was and saved as a project of
its own, delete, pruning to twenty, and the server's guards), `caverns.mjs`
(caverns: the dialog's settings for each kind, the floor, rock, walls and
notes a cave writes, walls off the grid and closed, every chamber reachable,
the same seed giving the same cave, the walls casting shadows, one undo step,
the round trip, and the underground textures and symbols in the library,
tiling, painted and placed with the real tools), `art.mjs`
(the starter pack's art: an older pack rebaked on launch from its own seed and
size, a current one left alone, a bake repeatable byte for byte, the floor
textures in the library and meeting their own edges, the furnishings and their
variants, the floor laid from the layer panel and offered to the dungeon
generator, a stroke in floorboards and every furnishing placed with the real
tools, and the round trip), `setedit.mjs`
(editing a set: the fields one kind of thing shares offered and the ones that
make each thing itself left out, a disagreement marked, one change reaching
them all as one step and coming back exactly on undo and redo, a mixed set
offering nothing, walls made windows relighting the map, and the round trip),
`players.mjs`
(the players' copy: exactly the GM's picture with the pins off, the secret
doors drawn as walls and the GM-only layers out, the GM's copy and the screen
untouched by the mark, a group marking its members, the mark's undo step and
round trip, the tabletop file agreeing with the picture, and Export and Print
writing the copy), `print.mjs`
(printing at scale: the sheets covering the map with exactly the overlap
between them, a square printing exactly its size on A4, Letter and a hex map,
the PDF's cross-references, a piece of the map matching the whole, the map
and its history left alone, Ctrl+P and the file in `exports/`), `hatch.mjs`
(hatching: a closed room clean and the rock round it hatched, a door joining
floor to floor, a front door from the rock, a pocket of rock inside a ring of corridor, the panel's undo
steps, stability as walls are added, the dungeon's Rock setting and the round
trip), `transform.mjs`
(turning and mirroring a set: walls kept on the grid and the hex lattice, a
stamp's angle and a cone's facing turned with it, four turns home exactly, undo,
the shadow following a turned wall, and the round trip), `prefabs.mjs`
(saving a set, the file on disk, putting it down on another map as one step
with its shape kept and its walls on the grid, the round trip, names shown as
text, and the server refusing what could not be placed), `selection.mjs`
(holding several things: shift-click, the box, moving, deleting and pasting a
set across layers, a lock dropping one out, and the round trip), `clipboard.mjs`
(copy, cut, paste and duplicate: where a copy lands, which layer, undo, the
round trip, and between maps), `dungeon.mjs`
(seeded dungeons: the layout, the walls as walls, undo and the round trip), `notes.mjs`
(numbered notes, their renumbering, and the key beside the image and in
Markdown), `generate.mjs` (seeded land, its round trip, and a fill that follows it), `props.mjs`
(changing a thing after it has been drawn), `lighting.mjs`
(darkness, wall shadows, cone lights and the tabletop lights), `hex.mjs` (hex
snapping, measurement and both orientations), `labels.mjs` (text along a path),
`regions.mjs` (territories, their names and the round trip), `brushes.mjs` (the
newer brush types, brush dynamics, stamp shadow and tint), `ext.mjs` (the
extension host, including unload), `pro.mjs` (presets, history and layer
groups), `theme.mjs` (interface settings), `battle.mjs` (grid snapping and the
VTT export), `guards.mjs` and `regress.mjs`.

`guards.mjs` is the odd one out: it needs no browser, because what it checks is
what the server does with bytes a browser would never send in that order — a
body left on a keep-alive socket after a request is refused, two `Content-Length`
headers that disagree, a `Content-Length` that is not a number, a NUL byte in a
path, a `Host` header naming some other site, and a manifest that is valid JSON
of entirely the wrong shape. `regress.mjs` is a standing guard
against the bugs listed in `docs/DAILY-LOG.md` coming back.

Every suite makes its own map before it starts. The editor reopens the last map
on launch, which is right for a person and wrong for a test — without it, two
suites run back to back and the second inherits the first one's map, then fails
somewhere with nothing to do with the cause.

```
npm install playwright
npm run browser            # playwright install chromium
npm run verify -- http://127.0.0.1:7870
```

If Playwright cannot find a browser — a container that keeps them somewhere
unusual — point `CG_CHROME` at a Chrome or Chromium binary. `CG_BASE` sets the
server URL for every script, as does passing it as the first argument. Nothing
in the program itself needs Node.

## Licence

MIT — see [LICENSE](LICENSE). The generated art pack is CC0.

/* The command palette.
 *
 * Ctrl+K. Everything the program can do in one list you can type at: tools,
 * layers, tabs, and whatever commands extensions have added. It exists because
 * a program with fourteen tools and four tabs has more in it than a toolbar can
 * show, and hunting through menus for something you already know the name of is
 * the slowest way to use software.
 */

import { activeLayer, app, emit, markDirty, saveProject, saveSettings, scheduleAutosave } from './app.js';
import { extensions } from './extensions.js';
import { generateDialog } from './generate.js';
import { riversDialog } from './rivers.js';
import { dungeonDialog } from './dungeon.js';
import { printDialog } from './print.js';
import { jumpTo, redo, undo } from './history.js';
import { allPresets, applyPreset } from './presets.js';
import { describeKinds, placePrefab, prefabs, saveSelectionAsPrefab } from './prefabs.js';
import { copySelection, cutSelection, duplicateSelection, paste } from './clipboard.js';
import { mirrorSelection, turnSelection } from './transform.js';
import * as R from './render.js';
import { TOOLS, clearSelection, selectAll, setTool } from './tools.js';
import { addFrame, addLegend, addPathsLayer, addScaleBar, addTrace, armsForAll, regionArms, renderAssetPicker, renderToolOptions, suggestName } from './ui.js';
import { $, el, modalOpen, toast } from './util.js';

let root = null;
let items = [];
let filtered = [];
let cursor = 0;

const BUILT_IN = [
  { id: 'save', group: 'File', title: 'Save the map', keys: 'Ctrl+S', run: () => saveProject() },
  { id: 'print', group: 'File', title: 'Print at scale…', keys: 'Ctrl+P',
    detail: 'A PDF across as many sheets as it takes, one square to the inch',
    run: () => printDialog() },
  { id: 'fit', group: 'View', title: 'Fit the map in the window', keys: '0', run: () => R.fitView() },
  { id: 'zoom-100', group: 'View', title: 'Zoom to 100%', run: () => { R.view.zoom = 1; R.requestDraw(); } },
  // markDirty and scheduleAutosave travel together. The toolbar buttons were
  // fixed for this and these duplicates were not: an undo after the last
  // autosave had fired marked the document dirty and rearmed nothing, so the
  // step that was undone stayed in project.json for good.
  { id: 'undo', group: 'Edit', title: 'Undo', keys: 'Ctrl+Z',
    run: () => { if (undo()) { markDirty(); scheduleAutosave(); } } },
  { id: 'redo', group: 'Edit', title: 'Redo', keys: 'Ctrl+Shift+Z',
    run: () => { if (redo()) { markDirty(); scheduleAutosave(); } } },
  { id: 'select-all', group: 'Edit', title: 'Select everything', keys: 'Ctrl+A',
    detail: 'Every stamp, path, region, wall, light, label and note on a drawn, unlocked layer',
    run: () => { if (!selectAll()) toast('Nothing on this map to pick up'); } },
  { id: 'select-none', group: 'Edit', title: 'Put everything down', keys: 'Esc', run: () => clearSelection() },
  { id: 'copy', group: 'Edit', title: 'Copy the selection', keys: 'Ctrl+C', run: () => copySelection() },
  { id: 'cut', group: 'Edit', title: 'Cut the selection', keys: 'Ctrl+X', run: () => cutSelection() },
  { id: 'paste', group: 'Edit', title: 'Paste', keys: 'Ctrl+V',
    detail: 'At the pointer, or a cell on from where it was copied', run: () => paste(null) },
  { id: 'duplicate', group: 'Edit', title: 'Duplicate the selection', keys: 'Ctrl+D',
    run: () => duplicateSelection() },
  { id: 'turn-right', group: 'Edit', title: 'Turn the selection clockwise', keys: 'R',
    detail: 'A quarter turn, or a sixth on a hex map, keeping walls on the grid',
    run: () => turnSelection(1) },
  { id: 'turn-left', group: 'Edit', title: 'Turn the selection anticlockwise', keys: 'Shift+R',
    run: () => turnSelection(-1) },
  { id: 'mirror', group: 'Edit', title: 'Mirror the selection', detail: 'Swap left and right',
    run: () => mirrorSelection('x') },
  { id: 'flip', group: 'Edit', title: 'Flip the selection', detail: 'Swap top and bottom',
    run: () => mirrorSelection('y') },
  { id: 'save-prefab', group: 'Edit', title: 'Save the selection as a prefab…',
    detail: 'Keep what the Select tool is holding, to put down on any map',
    run: () => saveSelectionAsPrefab() },
  { id: 'revert-all', group: 'Edit', title: 'Go back to the start of this session',
    detail: 'Undoes everything still in the history',
    run: () => { if (jumpTo(0)) { markDirty(); scheduleAutosave(); } R.requestDraw(); } },
  { id: 'generate-land', group: 'Map', title: 'Generate land…',
    detail: 'Grow a coastline from a seed onto the Landmass layer',
    run: () => generateDialog() },
  { id: 'generate-rivers', group: 'Map', title: 'Generate rivers\u2026',
    detail: 'Run rivers downhill from the middle of the land to the coast, from a seed',
    run: () => riversDialog() },
  { id: 'suggest-name', group: 'Map', title: 'Suggest a name\u2026',
    detail: 'For the label or region held, or the next one placed: towns, rivers, seas, in six styles',
    run: () => suggestName() },
  { id: 'region-arms', group: 'Map', title: 'Coat of arms\u2026',
    detail: 'A shield for the region held: a field, an ordinary and a charge, drawn above its name',
    run: () => regionArms() },
  { id: 'arms-all', group: 'Map', title: 'Arms for every region',
    detail: 'A coat for each region on the selected regions layer that has none, no two alike',
    run: () => {
      const layer = activeLayer();
      if (!layer || layer.kind !== 'regions') { toast('Select a regions layer first', 'bad'); return; }
      armsForAll(layer);
    } },
  { id: 'generate-dungeon', group: 'Map', title: 'Generate dungeon…',
    detail: 'Rooms, corridors, walls and doors from a seed, with the rooms numbered',
    run: () => dungeonDialog() },
  { id: 'add-frame', group: 'Map', title: 'Add a frame round the map',
    detail: 'Atlas bars, a double rule, ornate corners, rope or stone, on a layer of its own',
    run: () => addFrame() },
  // Worded so that typing "scale bar" still offers the View toggle first: the
  // palette ranks by the longest unbroken run of letters, and the one that
  // changes nothing on the map is the safer thing to find under Enter.
  { id: 'add-scale-bar', group: 'Map', title: 'Put the scale on the map, as a bar',
    detail: 'Part of the picture, so it is in the export and the print; set from the map\'s scale',
    run: () => addScaleBar() },
  { id: 'add-legend', group: 'Map', title: 'Add a legend to the map',
    detail: 'The symbols, lines and doors in use and what they mean, kept up as the map changes',
    run: () => addLegend() },
  { id: 'add-paths', group: 'Map', title: 'Add a paths layer',
    detail: 'For fences, hedges, stone walls and palisades on a battle map, or a second set of roads',
    run: () => addPathsLayer() },
  { id: 'add-trace', group: 'Map', title: 'Add a trace image to draw over',
    detail: 'A sketch, scan or photo shown under your drawing, never exported',
    run: () => addTrace() },
  { id: 'scale-bar', group: 'View', title: 'Show or hide the scale bar',
    run: () => {
      app.settings.showScaleBar = !(app.settings.showScaleBar !== false);
      // Saved, as the Settings tab's checkbox saves it; this lived only in
      // memory and came back on the next launch.
      saveSettings();
      R.view.showScaleBar = app.settings.showScaleBar;
      R.requestDraw();
    } },
];

function collect() {
  const out = [];
  for (const tool of Object.values(TOOLS)) {
    out.push({
      id: 'tool:' + tool.id, group: 'Tool', title: tool.label,
      detail: tool.hint || '', run: () => setTool(tool.id),
    });
  }
  for (const cmd of BUILT_IN) out.push(cmd);
  for (const preset of allPresets()) {
    const tool = TOOLS[preset.tool];
    if (!tool) continue;
    out.push({
      id: 'preset:' + preset.id, group: 'Preset', title: preset.name,
      detail: tool.label,
      run: () => {
        setTool(preset.tool);
        applyPreset(preset.id);
        renderToolOptions(); renderAssetPicker(); R.requestDraw();
      },
    });
  }
  for (const prefab of prefabs()) {
    out.push({
      id: 'prefab:' + prefab.slug, group: 'Prefab', title: 'Place ' + prefab.name,
      detail: describeKinds(prefab.kinds),
      run: () => placePrefab(prefab.slug),
    });
  }
  for (const cmd of extensions.commands) {
    out.push({
      id: 'ext:' + cmd.id, group: cmd.group || 'Extension', title: cmd.title,
      detail: cmd.detail || '', keys: cmd.keys || cmd.shortcut,
      run: () => {
        try { cmd.run(); } catch (err) { toast(String(err.message || err), 'bad'); }
      },
    });
  }
  if (app.doc) {
    for (const layer of app.doc.layers) {
      out.push({
        id: 'layer:' + layer.id, group: 'Layer', title: 'Select ' + layer.name,
        run: () => { app.activeLayerId = layer.id; emit('layers'); },
      });
      out.push({
        id: 'layer-vis:' + layer.id, group: 'Layer', title: (layer.visible ? 'Hide ' : 'Show ') + layer.name,
        run: () => {
          layer.visible = !layer.visible;
          // Hiding the walls has to relight: see render.relight.
          R.relight(layer);
          R.compositeAll(); R.requestDraw(); markDirty(); scheduleAutosave(); emit('layers');
        },
      });
    }
  }
  for (const tab of ['map', 'assets', 'projects', 'extensions', 'settings']) {
    out.push({
      id: 'tab:' + tab, group: 'Go to', title: tab[0].toUpperCase() + tab.slice(1) + ' tab',
      run: () => document.querySelector(`.tab[data-tab="${tab}"]`).click(),
    });
  }
  return out;
}

/** Subsequence match, the way every command palette works: "flw" finds
 *  "Fit the map in the window". */
function score(text, query) {
  if (!query) return 0.001;
  const haystack = text.toLowerCase();
  let i = 0, hits = 0, run = 0, best = 0;
  for (const ch of query.toLowerCase()) {
    const at = haystack.indexOf(ch, i);
    if (at < 0) return -1;
    run = at === i ? run + 1 : 1;
    best = Math.max(best, run);
    hits += at === 0 ? 3 : 1;
    i = at + 1;
  }
  return hits + best * 2 - haystack.length * 0.01;
}

function render(list, query) {
  const body = $('.palette-list', root);
  body.innerHTML = '';
  if (!list.length) {
    body.appendChild(el('div', { class: 'palette-empty', text: 'Nothing matches “' + query + '”' }));
    return;
  }
  list.forEach((item, i) => {
    body.appendChild(el('button', {
      class: 'palette-item' + (i === cursor ? ' is-active' : ''),
      onclick: () => { close(); item.run(); },
      onmousemove: () => { if (cursor !== i) { cursor = i; render(list, query); } },
    }, [
      el('span', { class: 'pgroup', text: item.group }),
      el('span', { class: 'ptitle', text: item.title }),
      item.keys ? el('kbd', { text: item.keys }) : null,
    ]));
  });
}

export function open() {
  if (root) return;
  items = collect();
  filtered = items.slice(0, 40);
  cursor = 0;
  const input = el('input', { type: 'text', placeholder: 'Type a command…', spellcheck: 'false' });
  root = el('div', { class: 'palette-root', onclick: (e) => { if (e.target === root) close(); } }, [
    el('div', { class: 'palette' }, [
      el('div', { class: 'palette-head' }, [input]),
      el('div', { class: 'palette-list' }),
    ]),
  ]);
  document.body.appendChild(root);
  const update = () => {
    const q = input.value.trim();
    filtered = items
      .map((item) => ({ item, s: score(item.group + ' ' + item.title, q) }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 40)
      .map((x) => x.item);
    cursor = 0;
    render(filtered, q);
  };
  input.addEventListener('input', update);
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowDown') { cursor = Math.min(filtered.length - 1, cursor + 1); render(filtered, input.value); ev.preventDefault(); }
    else if (ev.key === 'ArrowUp') { cursor = Math.max(0, cursor - 1); render(filtered, input.value); ev.preventDefault(); }
    else if (ev.key === 'Enter') { const item = filtered[cursor]; close(); if (item) item.run(); }
    else if (ev.key === 'Escape') close();
  });
  update();
  input.focus();
}

/** Whether the palette is up. It sits above the dialog layer, so anything
 *  that would open a dialog has to ask: Ctrl+E under it opened Export beneath
 *  the palette, and the next palette command ran behind the waiting dialog. */
export function paletteOpen() { return !!root; }

function typingIn(t) {
  return t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement
    || (t instanceof HTMLInputElement && !['range', 'checkbox', 'color', 'button'].includes(t.type));
}

export function close() {
  if (!root) return;
  root.remove();
  root = null;
}

export function initPalette() {
  window.addEventListener('keydown', (ev) => {
    // A dialog on screen owns the keyboard. The palette used to open over it
    // (it sits above the dialog), take its focus, run Undo underneath it, and
    // then the Escape that closed the palette cancelled the dialog as well.
    if (modalOpen()) return;
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') {
      ev.preventDefault();
      if (root) close(); else open();
      return;
    }
    if (root) return;
    // A key typed into a field is the field's. Ctrl+Shift+A in the map's name
    // box aged the paper underneath it.
    if (typingIn(ev.target)) return;
    // extension shortcuts
    for (const cmd of extensions.commands) {
      // EXTENSIONS.md documents `keys`; the bundled map-aging uses `shortcut`.
      const combo = cmd.shortcut || cmd.keys;
      if (!combo) continue;
      if (matches(combo, ev)) {
        ev.preventDefault();
        try { cmd.run(); } catch (err) { toast(String(err.message || err), 'bad'); }
        return;
      }
    }
  });
}

function matches(shortcut, ev) {
  const parts = String(shortcut).toLowerCase().split('+').map((p) => p.trim());
  const key = parts.pop();
  const wantCtrl = parts.includes('ctrl') || parts.includes('cmd');
  const wantShift = parts.includes('shift');
  const wantAlt = parts.includes('alt');
  return ev.key.toLowerCase() === key &&
         !!(ev.ctrlKey || ev.metaKey) === wantCtrl &&
         ev.shiftKey === wantShift && ev.altKey === wantAlt;
}

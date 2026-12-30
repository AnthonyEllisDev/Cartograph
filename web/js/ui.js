/* The left and right rails: tool picker, tool options, asset picker, layer
   stack and map properties. Every panel rebuilds itself from app state when an
   event fires, so there is one direction of data flow and no stale widgets. */

import { assetsOfKind, groupNames, library, warm } from './assets.js';
import { app, activeLayer, emit, markDirty, on, saveSettings, scheduleAutosave,
         setActiveLayer, setToolSetting } from './app.js';
import { DIAGONAL_RULES, DIFFICULT_MARKS, HEIGHT_LIMIT, LAYER_KINDS, NOTE_DEFAULTS, OBJECT_NOUNS, ROAD_COST_MIN, ROAD_KINDS, TERRAIN_COST_MAX, TERRAIN_COST_MIN, daysText, gridLayer, gridStepPx, groupOf, kindOf, layerGM, layerVisible, makeLayer, membersOf, roadHexes, travelPerDay } from './doc.js';
import * as hex from './hex.js';
import { hexGrid, isHexFill } from './hexpaint.js';
import { clearHistory, history, jumpTo, pushEntry, timeline } from './history.js';
import { applyPreset, deletePreset, presetsFor, savePreset } from './presets.js';
import { extensions } from './extensions.js';
import { icon } from './icons.js';
import * as R from './render.js';
import { TOOLS, currentTool, deleteSelection, invalidateAll, selectObject, selectedObject, selectedObjects, setTool, toolForLayer, toolTarget, unitPx } from './tools.js';
import { copySelection, duplicateSelection } from './clipboard.js';
import { loadPrefabs, prefabStrip, saveSelectionAsPrefab } from './prefabs.js';
import { mirrorSelection, turnSelection, turnStep } from './transform.js';
import { $, el, modal, toast } from './util.js';
import { importTrace, traceRect, traceState, traceValue } from './trace.js';
import { kindForLabelStyle, kindForPathStyle, pickName, setPendingName } from './names.js';
import { ARMS_DEFAULTS, SHIELDS, armsDialog, blazon, randomArms } from './arms.js';

/* ------------------------------------------------------------------ fields */

export function field(spec, onChange) {
  const wrap = el('div', { class: 'field' });
  const readout = el('b', { text: formatValue(spec, spec.value) });

  if (spec.type === 'toggle') {
    const box = el('input', { type: 'checkbox' });
    box.checked = !!spec.value;
    box.addEventListener('change', () => onChange(box.checked));
    return el('label', { class: 'check' }, [box, el('span', { text: spec.label })]);
  }

  wrap.appendChild(el('label', {}, [el('span', { text: spec.label }),
    spec.type === 'range' ? readout : null]));

  let input;
  if (spec.type === 'range') {
    input = el('input', { type: 'range', min: spec.min, max: spec.max, step: spec.step });
    input.value = spec.value;
    // `commit` sliders drive something too expensive to run sixty times a
    // second. The number under the cursor still tracks the drag; the work
    // happens when the mouse comes up.
    input.addEventListener('input', () => {
      const v = parseFloat(input.value);
      readout.textContent = formatValue(spec, v);
      if (!spec.commit) onChange(v);
    });
    if (spec.commit) input.addEventListener('change', () => onChange(parseFloat(input.value)));
  } else if (spec.type === 'select') {
    input = el('select');
    for (const [value, label] of spec.options) {
      const opt = el('option', { value, text: label });
      if (String(value) === String(spec.value)) opt.selected = true;
      input.appendChild(opt);
    }
    input.addEventListener('change', () => onChange(input.value));
  } else if (spec.type === 'color') {
    input = el('input', { type: 'color', value: spec.value });
    // A colour input fires on every tick of a drag inside the picker, which is
    // too often for anything that rebuilds a layer or the panel itself.
    input.addEventListener(spec.commit ? 'change' : 'input', () => onChange(input.value));
  } else if (spec.type === 'textarea') {
    // Committed on change, as a text field is: an edit per keystroke would be
    // an undo step per keystroke.
    input = el('textarea', { rows: spec.rows || 5 });
    input.value = spec.value || '';
    input.addEventListener('change', () => onChange(input.value));
  } else if (spec.type === 'number') {
    input = el('input', { type: 'number', min: spec.min, max: spec.max, step: spec.step, value: spec.value });
    input.addEventListener('change', () => onChange(parseFloat(input.value)));
  } else {
    input = el('input', { type: 'text', value: spec.value || '' });
    input.addEventListener('change', () => onChange(input.value));
  }
  wrap.appendChild(input);
  return wrap;
}

function formatValue(spec, v) {
  if (spec.percent) return Math.round(v * 100) + '%';
  if (spec.suffix) return (Math.round(v * 100) / 100) + spec.suffix;
  return String(Math.round(v * 100) / 100);
}

/* ----------------------------------------------------------------- toolbar */

export function renderToolbar() {
  const root = $('#toolbar');
  root.innerHTML = '';
  for (const tool of Object.values(TOOLS)) {
    const button = el('button', {
      class: 'tool' + (app.tool === tool.id ? ' is-active' : ''),
      'data-tool': tool.id,
      title: tool.hint || tool.label,
      html: icon(tool.icon) + `<span>${tool.label}</span>`,
      onclick: () => setTool(tool.id),
    });
    root.appendChild(button);
  }
}

/* ------------------------------------------------------------ tool options */

export function renderToolOptions() {
  const root = $('#tool-options');
  root.innerHTML = '';
  const tool = currentTool();
  const panel = el('section', { class: 'panel' });
  panel.appendChild(el('h3', { text: tool.label }));

  // Which layer this tool is about to write to, spelled out. Not knowing that
  // is the single most confusing thing about a layered editor.
  if (tool.writesTo && app.doc) {
    const target = toolTarget(tool);
    const current = activeLayer();
    if (!target) {
      // Offering only a paint layer here left the wall and light tools with a
      // dead end on any map that happened not to have their layer.
      const kind = tool.writesTo.includes('raster') ? 'raster' : tool.writesTo[0];
      const label = (LAYER_KINDS[kind] || {}).label || 'layer';
      panel.appendChild(el('div', { class: 'target is-warn' }, [
        el('span', { text: 'No layer this tool can draw on.' }),
        el('button', {
          class: 'link', text: 'Add a ' + label.toLowerCase() + ' layer',
          onclick: () => {
            if (kind === 'raster') addPaintLayer();
            else if (kind === 'difficult') addDifficultLayer();
            else if (kind === 'elevation') addElevationLayer();
            else insertLayer(makeLayer(kind));
            renderToolOptions();
          },
        }),
      ]));
    } else if (current && current !== target) {
      panel.appendChild(el('div', { class: 'target is-warn' }, [
        el('span', {}, ['Draws on ', el('b', { text: target.name }), ', not the selected ',
                        el('b', { text: current.name }), '.']),
        el('button', { class: 'link', text: 'Select ' + target.name,
                       onclick: () => setActiveLayer(target.id) }),
      ]));
    } else {
      panel.appendChild(el('div', { class: 'target' },
        [el('span', {}, ['Drawing on ', el('b', { text: target.name })])]));
    }
  }

  // One-off things a tool can do, as opposed to settings it draws with: the
  // Landmass tool's generator is the first. Optional, so no tool has to care.
  const actions = tool.actions ? tool.actions() : [];
  if (actions.length) {
    panel.appendChild(el('div', { class: 'tool-actions' }, actions.map((a) =>
      el('button', { class: 'btn', text: a.label, 'data-action': a.id || null, onclick: () => a.run() }))));
  }

  const specs = tool.options();
  if (!specs.length) panel.appendChild(el('p', { class: 'empty', text: tool.hint || 'No options.' }));
  for (const spec of specs) {
    panel.appendChild(field(spec, (value) => {
      // Built-in tools keep their settings in the shared bag; a tool from an
      // extension keeps its own, and just wants to be told.
      if (tool.onOption) tool.onOption(spec.key, value);
      else setToolSetting(tool.id, spec.key, value);
      // Any setting can change what a tool's overlay says -- the brush ring's
      // size, or the answer a line of sight gives at a new eye height -- and
      // a frame drawn for nothing costs less than a stale answer on screen.
      R.requestDraw();
      if (spec.rerender) renderToolOptions();
    }));
  }
  if (specs.length && tool.hint) panel.appendChild(el('p', { class: 'empty', text: tool.hint }));
  if (specs.length) panel.appendChild(presetStrip(tool));
  // Prefabs sit with the Select tool: it is the tool that picks a set up to
  // save, and the one in hand after one is put down.
  if (tool.id === 'select') panel.appendChild(prefabStrip({ canSave: selectedObjects().length > 0 }));
  root.appendChild(panel);
}

/* ---------------------------------------------------------------- presets */

function presetStrip(tool) {
  const wrap = el('div', { class: 'presets' });
  wrap.appendChild(el('div', { class: 'presets-head' }, [
    el('span', { text: 'Presets' }),
    el('button', {
      class: 'link', text: 'Save current…',
      onclick: async () => {
        const name = await promptFor('Save preset', 'Name', suggestPresetName(tool));
        if (name === null) return;
        savePreset(tool.id, name);
        renderToolOptions();
        toast('Preset saved', 'good');
      },
    }),
  ]));
  const list = presetsFor(tool.id);
  if (!list.length) {
    wrap.appendChild(el('p', { class: 'empty', text:
      'Save the sliders and the texture you have set now, and get them back in one click.' }));
    return wrap;
  }
  const row = el('div', { class: 'preset-row' });
  for (const preset of list) {
    row.appendChild(el('span', { class: 'chip' }, [
      el('button', {
        class: 'chip-main', text: preset.name, title: describePreset(preset),
        onclick: () => {
          applyPreset(preset.id);
          renderToolOptions();
          renderAssetPicker();
          R.requestDraw();
        },
      }),
      el('button', {
        class: 'chip-x', text: '×', title: 'Delete this preset',
        onclick: () => { deletePreset(preset.id); renderToolOptions(); },
      }),
    ]));
  }
  wrap.appendChild(row);
  return wrap;
}

function suggestPresetName(tool) {
  const size = (app.settings.tools[tool.id] || {}).size;
  const asset = tool.assetKind === 'terrain' ? app.settings.activeTexture : app.settings.activeStamp;
  const named = asset ? library.byId.get(asset) : null;
  const base = named ? named.label : tool.label;
  return size ? `${base} ${Math.round(size)}px` : base;
}

function describePreset(preset) {
  return Object.entries(preset.opts)
    .map(([k, v]) => k + ' ' + (typeof v === 'number' ? Math.round(v * 100) / 100 : v))
    .join(' · ');
}

/** A one-field modal, because window.prompt is blocked in some browsers. */
export async function promptFor(title, label, value = '') {
  const input = el('input', { type: 'text', value });
  let ok = false;
  input.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter') return;
    ev.preventDefault();
    const save = document.querySelector('.modal .foot .btn-primary');
    if (save) save.click();
  });
  await modal({
    title,
    body: el('div', { class: 'field' }, [el('label', { text: label }), input]),
    buttons: [{ label: 'Cancel' },
              { label: 'Save', class: 'btn-primary', onClick: () => { ok = true; } }],
  });
  return ok ? input.value : null;
}

/* ---------------------------------------------------------- history panel */

export function renderHistory() {
  const root = $('#history-list');
  if (!root) return;
  root.innerHTML = '';
  const entries = timeline();
  const cursor = history.past.length;

  const base = el('li', {
    class: 'hist' + (cursor === 0 ? ' is-here' : ''),
    onclick: () => { if (jumpTo(0)) afterJump(); },
  }, [el('span', { class: 'hist-name', text: 'Opened' })]);
  root.appendChild(base);

  entries.forEach((entry, i) => {
    root.appendChild(el('li', {
      class: 'hist' + (i + 1 === cursor ? ' is-here' : '') + (i + 1 > cursor ? ' is-ahead' : ''),
      onclick: () => { if (jumpTo(i + 1)) afterJump(); },
    }, [
      el('span', { class: 'hist-name', text: entry.label || 'Edit' }),
      el('span', { class: 'hist-n', text: String(i + 1) }),
    ]));
  });

  if (!entries.length) {
    root.appendChild(el('li', { class: 'empty', text: 'Nothing to undo yet.' }));
  }
  const foot = $('#history-foot');
  if (foot) {
    foot.textContent = entries.length
      ? `${entries.length} step${entries.length > 1 ? 's' : ''} · ${Math.round(history.bytes / 1048576)} MB kept`
      : '';
  }
}

function afterJump() {
  // Only reached when the jump moved: clicking the row you are already on
  // marked a freshly saved map dirty. Pairs with markDirty everywhere else:
  // winding the timeline back after the last autosave had fired left the map
  // dirty with no timer to write it.
  markDirty(); scheduleAutosave();
  renderHistory();
  renderLayers();
  R.requestDraw();
}

/* ----------------------------------------------------------- asset picker */

const pickerState = { group: { terrain: 'all', stamp: 'all' }, query: '' };

export function renderAssetPicker() {
  const root = $('#asset-picker');
  root.innerHTML = '';
  const tool = currentTool();
  const kind = tool.assetKind;
  if (!kind) return;

  const toLayer = tool.assetTarget === 'layer';
  const panel = el('section', { class: 'panel' });
  panel.appendChild(el('h3', { text: tool.assetLabel || (kind === 'terrain' ? 'Brush texture' : 'Stamps') }));
  if (toLayer) {
    panel.appendChild(el('p', { class: 'empty',
      text: 'Sets the ground the whole layer is made of. Changing it repaints the land you have already drawn.' }));
  }
  root.appendChild(panel);

  const search = el('input', { type: 'text', placeholder: 'Search…', value: pickerState.query });
  search.addEventListener('input', () => { pickerState.query = search.value; paint(); });
  root.appendChild(el('div', { class: 'picker-head' }, [search]));

  const tabs = el('div', { class: 'group-tabs' });
  root.appendChild(tabs);
  const grid = el('div', { class: 'asset-grid' });
  root.appendChild(grid);

  const activeKey = kind === 'terrain' ? 'activeTexture' : 'activeStamp';
  const selectedId = () => (toLayer && tool.currentAsset ? tool.currentAsset() : app.settings[activeKey]);

  function paint() {
    const groups = ['all'].concat(groupNames(kind));
    tabs.innerHTML = '';
    for (const g of groups) {
      tabs.appendChild(el('button', {
        class: pickerState.group[kind] === g ? 'is-active' : '',
        text: g === 'all' ? 'All' : g,
        onclick: () => { pickerState.group[kind] = g; paint(); },
      }));
    }
    const q = pickerState.query.trim().toLowerCase();
    const list = assetsOfKind(kind).filter((a) => {
      if (pickerState.group[kind] !== 'all' && (a.group || 'other') !== pickerState.group[kind]) return false;
      if (q && !(a.label + ' ' + a.id).toLowerCase().includes(q)) return false;
      return true;
    });
    grid.innerHTML = '';
    if (!list.length) {
      grid.appendChild(el('p', { class: 'empty', text: 'Nothing here yet. Add files under the Assets tab.' }));
      return;
    }
    for (const asset of list) {
      const cell = el('div', {
        class: 'asset' + (asset.kind === 'stamp' ? ' is-stamp' : '') +
               (selectedId() === asset.id ? ' is-active' : ''),
        title: asset.label,
        onclick: () => {
          if (toLayer && tool.applyAsset) tool.applyAsset(asset.id);
          else { app.settings[activeKey] = asset.id; saveSettings(); }
          warm([asset.id]).then(() => R.requestDraw());
          paint();
        },
      }, [
        el('img', { src: asset.url, alt: asset.label, loading: 'lazy' }),
        el('span', { class: 'cap', text: asset.label }),
      ]);
      grid.appendChild(cell);
    }
  }
  paint();
}

/* ------------------------------------------------------------------ layers */

export function renderLayers() {
  const list = $('#layer-list');
  list.innerHTML = '';
  const layers = app.doc ? app.doc.layers : [];
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i];
    // A collapsed group's members are folded away, which is the whole point of
    // having one on a map big enough to need it.
    const group = groupOf(app.doc, layer);
    if (group && group.collapsed) continue;
    list.appendChild(layerRow(layer, !!group));
  }
  renderLayerProps();
}

function layerRow(layer, inGroup) {
  const isGroup = layer.kind === 'group';
  const dimmed = !layerVisible(app.doc, layer);
  const row = el('li', {
    class: 'layer' + (layer.id === app.activeLayerId ? ' is-active' : '')
           + (dimmed ? ' is-hidden' : '') + (inGroup ? ' in-group' : '')
           + (isGroup ? ' is-group' : ''),
    draggable: 'true',
    dataset: { id: layer.id },
    onclick: () => selectLayer(layer),
  });
  if (isGroup) {
    const n = membersOf(app.doc, layer).length;
    row.appendChild(el('span', {
      class: 'fold', text: layer.collapsed ? '\u25b8' : '\u25be',
      title: layer.collapsed ? 'Open the group' : 'Fold the group away',
      onclick: (e) => { e.stopPropagation(); layer.collapsed = !layer.collapsed; markDirty(); scheduleAutosave(); renderLayers(); },
    }));
    row.title = n + (n === 1 ? ' layer' : ' layers') + ' in this group';
  }
  row.appendChild(el('span', {
    class: 'eye', html: icon(layer.visible ? 'eye' : 'eyeOff'), title: 'Show or hide',
    onclick: (e) => {
      e.stopPropagation();
      layer.visible = !layer.visible;
      // Hiding the walls changes what casts a shadow: see render.relight.
      R.relight(layer);
      R.compositeAll(); R.requestDraw(); markDirty(); scheduleAutosave(); renderLayers();
    },
  }));
  row.appendChild(el('span', { class: 'lname', text: layer.name }));
  if (layerGM(app.doc, layer)) {
    row.appendChild(el('span', { class: 'lgm', text: 'GM',
      title: layer.gm ? 'GM only: left out of the players\' copy' : 'GM only, with its group' }));
  }
  row.appendChild(el('span', { class: 'lkind', text: kindOf(layer).label }));
  row.addEventListener('dragstart', (e) => {
    e.dataTransfer.setData('text/plain', layer.id);
    row.classList.add('is-dragging');
  });
  row.addEventListener('dragend', () => row.classList.remove('is-dragging'));
  row.addEventListener('dragover', (e) => e.preventDefault());
  row.addEventListener('drop', (e) => {
    e.preventDefault();
    moveLayer(e.dataTransfer.getData('text/plain'), layer.id);
  });
  return row;
}

/** Put a layer into a group, or take it out of whatever it is in.
 *
 * Joining also moves the layer to sit with the group's other members. The
 * group layer marks the top of its run, so a contiguous run below it both
 * reads as a folder in the panel and means something in the draw order — a
 * group whose members are scattered through the stack is a lie about what is
 * drawn on top of what. */
export function setLayerGroup(layer, groupId) {
  const was = layer.group || null;
  const wasAt = app.doc.layers.indexOf(layer);
  if (was === (groupId || null)) return;

  const apply = (id, restoreTo) => {
    if (id) layer.group = id; else delete layer.group;
    if (restoreTo != null) {
      const now = app.doc.layers.indexOf(layer);
      if (now >= 0) app.doc.layers.splice(now, 1);
      app.doc.layers.splice(Math.min(restoreTo, app.doc.layers.length), 0, layer);
    } else if (id) {
      const now = app.doc.layers.indexOf(layer);
      if (now >= 0) app.doc.layers.splice(now, 1);
      const at = app.doc.layers.findIndex((l) => l.id === id);
      app.doc.layers.splice(at < 0 ? app.doc.layers.length : at, 0, layer);
    }
    // Filing the walls inside a hidden group -- or taking them out of one --
    // changes what casts a shadow: see render.relight.
    R.relight(layer);
    R.compositeAll(); R.requestDraw(); emit('layers');
  };
  apply(groupId || null);
  pushEntry({
    label: groupId ? 'Group' : 'Ungroup',
    bytes: 0,
    undo() { apply(was, wasAt); },
    redo() { apply(groupId || null); },
  });
  markDirty(); scheduleAutosave();
}

/** A new group, holding whatever is selected to start with. */
export function addGroup() {
  const group = makeLayer('group', { name: 'Group ' + (app.doc.layers.filter((l) => l.kind === 'group').length + 1) });
  const current = activeLayer();
  // Above the whole run of any group the selection is in: inserted inside it,
  // the new group split that run and the panel filed the old members under it.
  const home = current ? groupOf(app.doc, current) : null;
  const anchor = home || current;
  const at = anchor ? app.doc.layers.indexOf(anchor) + 1 : app.doc.layers.length;
  app.doc.layers.splice(at, 0, group);
  R.rebuildLayer(group);
  if (current && current.kind !== 'group') {
    if (home) {
      app.doc.layers.splice(app.doc.layers.indexOf(current), 1);
      app.doc.layers.splice(app.doc.layers.indexOf(group), 0, current);
    }
    current.group = group.id;
    // Leaving a hidden group changes what layerVisible says: see render.relight.
    R.relight(current);
    R.compositeAll(); R.requestDraw();
  }
  markDirty(); scheduleAutosave();
  emit('layers');
  setActiveLayer(group.id);
  return group;
}

/** Selecting a layer also picks a tool that can edit it — but only when the
 *  current tool cannot, so choosing a layer to change its opacity does not
 *  quietly take the brush out of your hand. */
function selectLayer(layer) {
  setActiveLayer(layer.id);
  const tool = currentTool();
  if (tool.writesTo && !tool.writesTo.includes(layer.kind)) {
    const better = toolForLayer(layer);
    if (better) setTool(better);
  }
}

/** Mark a layer as the GM's alone, or not. Nothing on screen changes -- the
 *  players' copy is made at export -- so this is only a flag, but it is one a
 *  person sets on purpose and expects Ctrl+Z to take back. */
export function setLayerGM(layer, gm) {
  const was = !!layer.gm;
  if (was === !!gm) return;
  const apply = (v) => { if (v) layer.gm = true; else delete layer.gm; emit('layers'); };
  apply(gm);
  pushEntry({ label: gm ? 'GM only' : 'For the players', bytes: 0,
              undo() { apply(was); }, redo() { apply(gm); } });
  markDirty(); scheduleAutosave();
}

/** Drag a group, and its members go with it: a group row moved on its own
 *  left them where they were, filed in the panel under a folder that was no
 *  longer anywhere near them. The run lands beside the target's whole run,
 *  never inside another group's. */
function moveGroup(moving, target) {
  const layers = app.doc.layers;
  const block = layers.filter((l) => l === moving || l.group === moving.id);
  if (block.includes(target)) return;
  const home = target.kind === 'group' ? target : groupOf(app.doc, target);
  const run = home ? layers.filter((l) => l === home || l.group === home.id) : [target];
  const below = layers.indexOf(block[block.length - 1]) < layers.indexOf(run[0]);
  for (const l of block) layers.splice(layers.indexOf(l), 1);
  const at = below ? layers.indexOf(run[run.length - 1]) + 1 : layers.indexOf(run[0]);
  layers.splice(at, 0, ...block);
  restacked(block);
}

function moveLayer(fromId, toId) {
  if (!fromId || fromId === toId) return;
  const target = app.doc.layers.find((l) => l.id === toId);
  const moving = app.doc.layers.find((l) => l.id === fromId);
  if (moving && target && moving.kind === 'group') return moveGroup(moving, target);
  // Dropping onto a group puts the layer in it; dropping onto an ordinary
  // layer moves it there and gives it whatever group that layer is in, which
  // is what makes a drag out of a group actually leave the group.
  if (moving && target && moving.kind !== 'group') {
    setLayerGroup(moving, target.kind === 'group' ? target.id : (target.group || null));
    if (target.kind === 'group') { renderLayers(); return; }
  }
  const from = app.doc.layers.findIndex((l) => l.id === fromId);
  const to = app.doc.layers.findIndex((l) => l.id === toId);
  if (from < 0 || to < 0) return;
  const [moved] = app.doc.layers.splice(from, 1);
  app.doc.layers.splice(to, 0, moved);
  restacked([moved]);
}

/** After a drag in the Layers panel. The shadows come from the first walls
 *  layer in the stack, so moving one past another changes which walls cast
 *  them: composited alone, the screen kept the old shadows and a reload drew
 *  the new ones. Only a moved walls layer can change which is first. */
function restacked(moved) {
  // So can moving a heights layer past another: the upper one's heights win.
  if (moved.some((l) => l.kind === 'walls' || l.kind === 'elevation')) R.relightAll();
  R.compositeAll(); R.requestDraw(); markDirty(); scheduleAutosave(); renderLayers();
}

function renderLayerProps() {
  const root = $('#layer-props');
  root.innerHTML = '';
  const layer = activeLayer();
  if (!layer) return;

  root.appendChild(field({ type: 'text', label: 'Name', value: layer.name }, (v) => {
    layer.name = v || layer.name; markDirty(); scheduleAutosave(); renderLayers();
  }));
  root.appendChild(field({ type: 'range', label: 'Opacity', min: 0, max: 1, step: 0.01,
    value: layer.opacity, percent: true }, (v) => {
    layer.opacity = v; R.compositeAll(); R.requestDraw(); markDirty(); scheduleAutosave();
  }));
  root.appendChild(field({ type: 'select', label: 'Blend', value: layer.blend,
    options: [['source-over', 'Normal'], ['multiply', 'Multiply'], ['overlay', 'Overlay'],
              ['screen', 'Screen'], ['soft-light', 'Soft light']] }, (v) => {
    layer.blend = v; R.compositeAll(); R.requestDraw(); markDirty(); scheduleAutosave();
  }));
  root.appendChild(field({ type: 'toggle', label: 'Locked', value: layer.locked }, (v) => {
    layer.locked = v; markDirty(); scheduleAutosave();
    // The Selected panel stops offering what it can no longer touch.
    emit('selection');
  }));
  if (layer.kind !== 'paper') {
    const gm = field({ type: 'toggle', label: 'GM only', value: !!layer.gm }, (v) => setLayerGM(layer, v));
    gm.title = layer.kind === 'group' ? 'Leaves every layer in the group out of the players\' copy'
      : 'Left out of the players\' copy when you export or print one';
    gm.dataset.layer = 'gm';
    root.appendChild(gm);
  }

  if (layer.kind === 'water' || layer.kind === 'floor' || layer.kind === 'land' || layer.kind === 'paper') {
    root.appendChild(textureField(layer, 'Texture'));
  }
  if (layer.kind === 'land' && layer.coast) {
    // None of these change the shape anyone painted, so none of them replay the
    // strokes — see render.repaintLand.
    const coast = (key, value) => { layer.coast[key] = value; R.repaintLand(layer); markDirty(); scheduleAutosave(); };
    root.appendChild(el('h3', { text: 'Coastline' }));
    root.appendChild(field({ type: 'toggle', label: 'Ink outline', value: layer.coast.ink },
      (v) => coast('ink', v)));
    root.appendChild(field({ type: 'range', label: 'Line width', min: 0.5, max: 12, step: 0.5,
      value: layer.coast.inkWidth, suffix: 'px', commit: true }, (v) => coast('inkWidth', v)));
    root.appendChild(field({ type: 'color', label: 'Ink', value: layer.coast.inkColor, commit: true },
      (v) => coast('inkColor', v)));
    root.appendChild(field({ type: 'toggle', label: 'Shallow water', value: layer.coast.shallow },
      (v) => coast('shallow', v)));
    root.appendChild(field({ type: 'range', label: 'Shallow width', min: 2, max: 120, step: 1,
      value: layer.coast.shallowWidth, suffix: 'px', commit: true }, (v) => coast('shallowWidth', v)));
    root.appendChild(field({ type: 'range', label: 'Depth bands', min: 1, max: 6, step: 1,
      value: layer.coast.shallowSteps || 3, commit: true }, (v) => coast('shallowSteps', v)));
    root.appendChild(field({ type: 'color', label: 'Shallow', value: layer.coast.shallowColor, commit: true },
      (v) => coast('shallowColor', v)));
  }
  if (layer.kind === 'group') {
    const members = membersOf(app.doc, layer);
    root.appendChild(el('p', { class: 'empty', text: members.length
      ? `Holding ${members.length} layer${members.length === 1 ? '' : 's'}. `
        + 'Its visibility and opacity apply to all of them. Drag a layer onto this row to add it.'
      : 'Empty. Drag a layer onto this row to put it in the group.' }));
    if (members.length) {
      root.appendChild(el('button', {
        class: 'btn', text: 'Take them all out',
        onclick: () => { for (const m of members) setLayerGroup(m, null); renderLayers(); },
      }));
    }
  }
  if (layer.kind === 'objects') {
    const restamp = () => { R.invalidate(layer); markDirty(); scheduleAutosave(); };
    root.appendChild(el('h3', { text: 'Drop shadow' }));
    root.appendChild(field({ type: 'range', label: 'Strength', min: 0, max: 1, step: 0.02,
      value: layer.shadow || 0, percent: true, commit: true }, (v) => { layer.shadow = v; restamp(); }));
    root.appendChild(field({ type: 'range', label: 'Direction', min: 0, max: 359, step: 1,
      value: layer.shadowAngle != null ? layer.shadowAngle : 55, suffix: '\u00b0', commit: true },
      (v) => { layer.shadowAngle = v; restamp(); }));
    root.appendChild(field({ type: 'range', label: 'Length', min: 0, max: 0.6, step: 0.01,
      value: layer.shadowLength != null ? layer.shadowLength : 0.16, percent: true, commit: true },
      (v) => { layer.shadowLength = v; restamp(); }));
    root.appendChild(field({ type: 'range', label: 'Softness', min: 0, max: 0.3, step: 0.005,
      value: layer.shadowBlur != null ? layer.shadowBlur : 0.05, percent: true, commit: true },
      (v) => { layer.shadowBlur = v; restamp(); }));
    // Every slider around these two waits for the release, because restamp()
    // re-renders every sprite on the layer. The colours were the two that
    // could not, and ran it on every tick of a drag inside the picker.
    root.appendChild(field({ type: 'color', label: 'Shadow', value: layer.shadowColor || '#241c10', commit: true },
      (v) => { layer.shadowColor = v; restamp(); }));
    root.appendChild(el('h3', { text: 'Tint' }));
    root.appendChild(field({ type: 'range', label: 'Strength', min: 0, max: 1, step: 0.02,
      value: layer.tintStrength || 0, percent: true, commit: true },
      (v) => { layer.tintStrength = v; restamp(); }));
    root.appendChild(field({ type: 'color', label: 'Colour', value: layer.tint || '#6f8a4a', commit: true },
      (v) => { layer.tint = v; restamp(); }));
  }
  if (layer.kind === 'paths') {
    const named = layer.ops.filter((o) => o.name).length;
    root.appendChild(field({ type: 'toggle', label: 'Show names', value: layer.showNames !== false },
      (v) => { layer.showNames = v; R.invalidate(layer); markDirty(); scheduleAutosave(); }));
    root.appendChild(el('p', { class: 'empty', text: named
      ? `${named} named. A path's name follows it when it is reshaped.`
      : 'Hold a path with the Select tool to give it a name.' }));
  }
  if (layer.kind === 'regions') {
    const redraw = () => { R.invalidate(layer); markDirty(); scheduleAutosave(); };
    const named = layer.ops.filter((o) => o.name).length;
    root.appendChild(field({ type: 'toggle', label: 'Show names', value: layer.showNames !== false },
      (v) => { layer.showNames = v; redraw(); }));
    root.appendChild(field({ type: 'range', label: 'Name size', min: 12, max: 90, step: 1,
      value: layer.nameSize || 34, suffix: 'px', commit: true },
      (v) => { layer.nameSize = v; redraw(); }));
    root.appendChild(el('h3', { text: 'Coats of arms' }));
    root.appendChild(field({ type: 'toggle', label: 'Show arms', value: layer.showArms !== false },
      (v) => { layer.showArms = v; redraw(); }));
    root.appendChild(field({ type: 'select', label: 'Shield', value: layer.armsShield || ARMS_DEFAULTS.shield,
      options: Object.entries(SHIELDS).map(([id, k]) => [id, k.label]) },
      (v) => { layer.armsShield = v; redraw(); }));
    root.appendChild(field({ type: 'range', label: 'Shield size', min: 24, max: 200, step: 2,
      value: layer.armsSize || ARMS_DEFAULTS.size, suffix: 'px', commit: true },
      (v) => { layer.armsSize = v; redraw(); }));
    root.appendChild(el('div', { class: 'tool-actions' }, [
      el('button', { class: 'btn', text: 'Arms for every region', 'data-action': 'arms-all',
                     title: 'A coat of arms for each region that has none, no two alike',
                     onclick: () => armsForAll(layer) }),
    ]));
    root.appendChild(el('p', { class: 'empty', text: layer.ops.length
      ? `${layer.ops.length} region${layer.ops.length === 1 ? '' : 's'}, ${named} named. `
        + 'Drag a border point with the Select tool to move one, Delete to remove it.'
      : 'Empty. Draw a territory with the Region tool, then name it.' }));
  }
  if (layer.kind === 'difficult') {
    const redraw = () => { R.invalidate(layer); markDirty(); scheduleAutosave(); };
    root.appendChild(field({ type: 'select', label: 'Marked with', value: layer.mark || R.DIFFICULT_DEFAULTS.mark,
      options: Object.entries(DIFFICULT_MARKS) }, (v) => { layer.mark = v; redraw(); }));
    root.appendChild(field({ type: 'color', label: 'Colour', value: layer.color || R.DIFFICULT_DEFAULTS.color, commit: true },
      (v) => { layer.color = v; redraw(); }));
    const n = layer.ops.length;
    const g = gridLayer(app.doc);
    root.appendChild(el('p', { class: 'empty', text: !g || g.type !== 'square'
      ? 'Marked squares follow a square grid; this map has none, so they are not drawn or counted.'
      : n ? `${n} square${n === 1 ? '' : 's'} marked. The Difficult tool marks and clears them; the Measure tool prices a route over them when the map counts squares.`
        : 'Nothing marked yet. The Difficult tool marks squares that cost more to move over.' }));
  }
  if (layer.kind === 'elevation') {
    const redraw = () => { R.invalidate(layer); markDirty(); scheduleAutosave(); };
    root.appendChild(field({ type: 'toggle', label: 'Shade raised and sunken squares', value: layer.shade !== false },
      (v) => { layer.shade = v; redraw(); }));
    root.appendChild(field({ type: 'toggle', label: 'Write the heights', value: layer.numbers !== false },
      (v) => { layer.numbers = v; redraw(); }));
    root.appendChild(field({ type: 'color', label: 'Ledges', value: layer.color || R.ELEVATION_DEFAULTS.color, commit: true },
      (v) => { layer.color = v; redraw(); }));
    // Not an undo step, like every other setting in this panel; the toggle
    // rebuilds the panel so the height box appears and goes with it.
    root.appendChild(field({ type: 'toggle', label: 'Raised squares stop the light', value: layer.blocks === true },
      (v) => { layer.blocks = v; redraw(); renderLayerProps(); }));
    if (layer.blocks === true) {
      const unit = (app.doc.scale && app.doc.scale.unit) || 'ft';
      root.appendChild(field({ type: 'number', label: `Stops a light from this high above it (${unit})`, min: 0.5, max: HEIGHT_LIMIT, step: 0.5,
        value: Number(layer.blockAt) || R.HEIGHT_SHADOW_DEFAULT }, (v) => {
        // A number box passes on whatever was typed. Kept to a hundredth, as
        // the heights are, so a metric map can ask for a metre and a half.
        const n = Math.round(Number(v) * 100) / 100;
        if (!Number.isFinite(n) || n <= 0) return;
        layer.blockAt = Math.min(HEIGHT_LIMIT, n); redraw();
      }));
    }
    const n = layer.ops.length;
    const g = gridLayer(app.doc);
    root.appendChild(el('p', { class: 'empty', text: !g || g.type !== 'square'
      ? 'Heights follow a square grid; this map has none, so they are not drawn or measured.'
      : n ? `${n} square${n === 1 ? '' : 's'} above or below the ground. The Height tool sets and clears them; the Measure tool says how far a route climbs and drops.`
        + (layer.blocks === true ? ' A light is shut out of any square standing that high above its own, and from behind it; a light on a ledge shines down off it.' : '')
        : 'All at ground level so far. The Height tool raises and sinks squares.' }));
  }
  if (layer.kind === 'notes') {
    const redraw = () => { R.invalidate(layer); markDirty(); scheduleAutosave(); };
    root.appendChild(field({ type: 'range', label: 'Pin size', min: 14, max: 90, step: 1,
      value: layer.pinSize || NOTE_DEFAULTS.pinSize, suffix: 'px', commit: true },
      (v) => { layer.pinSize = v; redraw(); }));
    root.appendChild(field({ type: 'toggle', label: 'Show titles beside the pins', value: !!layer.showTitles },
      (v) => { layer.showTitles = v; redraw(); }));
    if (!layer.ops.length) {
      root.appendChild(el('p', { class: 'empty', text:
        'No notes yet. The Note tool pins one; hide this layer to export a map for the players.' }));
    } else {
      // The key, as it will be exported, and a way back to any entry in it.
      // Built from text nodes: a title came out of project.json.
      root.appendChild(el('ol', { class: 'note-list' }, layer.ops.map((item, i) =>
        el('li', {}, [el('button', {
          class: 'note-row', type: 'button', 'data-note': String(i + 1),
          title: 'Select this note',
          onclick: () => { selectObject(layer, item); R.centreOn(item.x, item.y); },
        }, [el('b', { text: String(i + 1) }), el('span', { text: item.title || 'Note ' + (i + 1) })])]))));
      root.appendChild(el('p', { class: 'empty', text:
        'Numbered in this order. The export can set this key beside the image, or write it as Markdown.' }));
    }
  }
  if (layer.kind === 'lights') {
    const relight = () => { R.invalidate(layer); markDirty(); scheduleAutosave(); };
    root.appendChild(field({ type: 'range', label: 'Darkness', min: 0, max: 1, step: 0.02,
      value: layer.ambient != null ? layer.ambient : 0, percent: true, commit: true },
      (v) => { layer.ambient = v; relight(); }));
    root.appendChild(field({ type: 'color', label: 'Night', value: layer.color || '#060912', commit: true },
      (v) => { layer.color = v; relight(); }));
    root.appendChild(field({ type: 'range', label: 'Glow', min: 0, max: 0.8, step: 0.02,
      value: layer.glow != null ? layer.glow : 0.15, percent: true, commit: true },
      (v) => { layer.glow = v; relight(); }));
    root.appendChild(field({ type: 'toggle', label: 'Walls cast shadows',
      value: layer.shadows !== false }, (v) => { layer.shadows = v; relight(); }));
    const n = layer.ops.length;
    root.appendChild(el('p', { class: 'empty', text: n
      ? `${n} light${n === 1 ? '' : 's'}. The Light tool adds them; Select moves and deletes them.`
      : 'No lights yet. The Light tool drops them, and walls cast the shadows.' }));
  }
  if (layer.kind === 'walls') {
    // Unlike the panels around it, these are undoable: one entry per change,
    // holding the one field it touched, and none for a change to nothing.
    const hatch = (key, value, label) => {
      const was = layer[key];
      if (was === value) return;
      const put = (v) => {
        if (v === undefined) delete layer[key]; else layer[key] = v;
        R.invalidate(layer); R.requestDraw();
        if (activeLayer() === layer) renderLayerProps();
      };
      put(value);
      pushEntry({ label, bytes: 0, undo() { put(was); }, redo() { put(value); } });
      markDirty(); scheduleAutosave();
    };
    root.appendChild(el('h3', { text: 'Hatching' }));
    root.appendChild(field({ type: 'toggle', label: 'Hatch the rock around the walls', value: !!layer.hatch },
      (v) => hatch('hatch', v, v ? 'Hatching on' : 'Hatching off')));
    root.appendChild(field({ type: 'range', label: 'Width', min: 8, max: 160, step: 1,
      value: layer.hatchWidth || R.HATCH_DEFAULTS.width, suffix: 'px', commit: true },
      (v) => hatch('hatchWidth', v, 'Hatching width')));
    root.appendChild(field({ type: 'range', label: 'Stroke length', min: 8, max: 60, step: 1,
      value: layer.hatchSize || R.HATCH_DEFAULTS.size, suffix: 'px', commit: true },
      (v) => hatch('hatchSize', v, 'Hatching strokes')));
    root.appendChild(field({ type: 'color', label: 'Ink', value: layer.hatchColor || layer.color || '#20242c',
      commit: true }, (v) => hatch('hatchColor', v, 'Hatching ink')));
    root.appendChild(el('p', { class: 'empty', text:
      'Drawn on the rock side of the walls only. A room the walls close off stays clean, and so '
      + 'does anything reached from it through a door; rock that a ring of corridor closes off is '
      + 'hatched again. A door in an outside wall is a wall as far as this goes, and a room '
      + 'left open to the edge of the map counts as rock.' }));
  }
  if (layer.kind === 'grid') {
    const isHex = layer.type === 'hex';
    // The grid is what a cell is. Change it and the scale, the measure tool and
    // the scale bar have to follow, or the map quietly starts lying about how
    // far apart things are.
    const regrid = () => {
      R.invalidate(layer);
      // A layer an extension draws may be drawn from the grid -- the bundled
      // coordinates are -- and it has no other way to hear that it moved.
      for (const l of app.doc.layers) if (extensions.layerKinds.has(l.kind)) R.invalidate(l);
      if (app.doc.scale) app.doc.scale.cellPx = gridStepPx(app.doc);
      markDirty(); scheduleAutosave();
      renderMapProps();
    };
    root.appendChild(field({ type: 'select', label: 'Grid', value: layer.type,
      options: [['none', 'None'], ['square', 'Square'], ['hex', 'Hex']] },
      (v) => { layer.type = v; regrid(); renderLayerProps(); }));
    if (isHex) {
      root.appendChild(field({ type: 'select', label: 'Orientation',
        value: layer.orientation || 'flat',
        options: [['flat', 'Flat top'], ['pointy', 'Pointy top']] },
        (v) => { layer.orientation = v; regrid(); }));
    }
    root.appendChild(field({ type: 'range', label: isHex ? 'Hex width' : 'Cell size',
      min: 8, max: 320, step: 1, value: layer.size, suffix: 'px', commit: true },
      (v) => { layer.size = v; regrid(); }));
    root.appendChild(field({ type: 'color', label: 'Colour', value: layer.color, commit: true },
      (v) => { layer.color = v; R.invalidate(layer); markDirty(); scheduleAutosave(); }));
    if (isHex) {
      root.appendChild(el('p', { class: 'empty', text:
        'Hex width is corner to corner. One hex measures '
        + Math.round(gridStepPx(app.doc)) + ' px across the flats, which is what '
        + 'the scale and the measure tool count in.' }));
    }
  }
  if (layer.kind === 'frame') renderFrameProps(root, layer);
  if (layer.kind === 'trace') renderTraceProps(root, layer);
  if (layer.kind === 'paper') {
    root.appendChild(field({ type: 'range', label: 'Vignette', min: 0, max: 1, step: 0.01,
      value: layer.vignette, percent: true, commit: true },
      (v) => { layer.vignette = v; R.invalidate(layer); markDirty(); scheduleAutosave(); }));
    root.appendChild(field({ type: 'range', label: 'Border', min: 0, max: 1, step: 0.01,
      value: layer.edge, percent: true, commit: true },
      (v) => { layer.edge = v; R.invalidate(layer); markDirty(); scheduleAutosave(); }));
  }

  const acts = el('div', { class: 'row' });
  if (layer.kind !== 'group' && layer.kind !== 'frame' && layer.kind !== 'trace') {
    acts.appendChild(el('button', { class: 'btn', text: 'Clear', onclick: () => clearLayer(layer) }));
  }
  if (layer.kind === 'raster' || layer.kind === 'group' || layer.kind === 'frame' || layer.kind === 'trace') {
    acts.appendChild(el('button', {
      class: 'btn btn-danger', text: 'Delete layer', onclick: () => deleteLayer(layer),
    }));
  }
  root.appendChild(acts);
}

function textureField(layer, label) {
  const list = assetsOfKind('terrain').map((a) => [a.id, `${a.label}`]);
  return field({ type: 'select', label, value: layer.texture, options: list }, async (v) => {
    layer.texture = v;
    await warm([v]);
    if (layer.kind === 'land') R.repaintLand(layer); else R.invalidate(layer);
    markDirty(); scheduleAutosave();
  });
}

function clearLayer(layer) {
  const before = layer.ops.slice();
  if (!before.length) return;
  layer.ops = [];
  R.invalidate(layer);
  pushEntry({
    label: 'Clear layer',
    undo() { layer.ops = before.slice(); R.invalidate(layer); },
    redo() { layer.ops = []; R.invalidate(layer); },
  });
  markDirty(); scheduleAutosave();
}

function deleteLayer(layer) {
  const index = app.doc.layers.indexOf(layer);
  if (index < 0) return;
  // A group is a folder, not a container: deleting it frees its members rather
  // than deleting somebody's work along with their filing.
  const freed = layer.kind === 'group' ? membersOf(app.doc, layer) : [];
  // Asked before the members are freed, because afterwards nothing points at
  // the group and relight can no longer tell it held the walls (or a hedge).
  const touchedWalls = R.castsShadow(layer) || freed.some((m) => R.castsShadow(m));
  for (const m of freed) delete m.group;
  app.doc.layers.splice(index, 1);
  let kept = R.forgetLayer(layer.id);
  if (touchedWalls) R.relightAll();
  if (app.activeLayerId === layer.id) {
    const next = app.doc.layers.find((l) => kindOf(l).paint) || app.doc.layers[0];
    app.activeLayerId = next ? next.id : null;
  }
  R.compositeAll(); R.requestDraw();
  pushEntry({
    label: 'Delete layer',
    // The canvases are held while this entry is, so they are counted.
    bytes: app.doc.width * app.doc.height * 4 * [...kept.keys()].filter((k) => !k.endsWith(':shape')).length,
    undo() {
      app.doc.layers.splice(index, 0, layer);
      for (const m of freed) m.group = layer.id;
      // The deleted layer's own paint entries sit below this one holding its
      // old canvases; hand those back before the rebuild, or undoing one of
      // them restores into a canvas nothing draws any more.
      R.adoptLayer(kept);
      // Not setDocument: that empties layerCanvases and mints new ones, and
      // every painting entry below this in the stack is a closure holding the
      // canvas it snapshotted. Undoing past a layer delete used to restore
      // pixels into an orphan while still taking the op out of the document,
      // so the stroke stayed on screen and left the file. This layer is the
      // only one whose canvas was dropped, so this layer is the only one that
      // needs rebuilding; invalidate relights if it was the walls.
      R.invalidate(layer);
      emit('layers');
    },
    redo() {
      app.doc.layers.splice(app.doc.layers.indexOf(layer), 1);
      for (const m of freed) delete m.group;
      kept = R.forgetLayer(layer.id);
      if (touchedWalls) R.relightAll();
      R.compositeAll(); R.requestDraw(); emit('layers');
    },
  });
  markDirty(); scheduleAutosave(); emit('layers');
}

export function addPaintLayer() {
  const layer = makeLayer('raster', { name: 'Paint ' + (app.doc.layers.filter((l) => l.kind === 'raster').length + 1) });
  insertLayer(layer);
}

/** Put a new layer under the paths layer — above the ground, below the ink. */
export function insertLayer(layer) {
  const above = app.doc.layers.findIndex((l) => l.kind === 'paths');
  // Notes go on top of everything, the paper included: a pin under the
  // vignette or the grid is a pin you have to squint at.
  const at = layer.kind === 'notes' || above < 0 ? app.doc.layers.length : above;
  app.doc.layers.splice(at, 0, layer);
  // A grid brings the heights back with it, and their shadows: invalidate.
  if (layer.kind === 'grid') R.invalidate(layer); else R.rebuildLayer(layer);
  R.compositeAll(); R.requestDraw();
  setActiveLayer(layer.id);
  markDirty(); scheduleAutosave();
  return layer;
}

/** A paths layer, for a map that started without one -- a battle map, whose
 *  fences, hedges and garden walls are paths. It goes under the stamps, so a
 *  gate or a bench can stand on the line, and adding it is one step in the
 *  history, as a frame is. */
export function addPathsLayer() {
  if (!app.doc) return null;
  return addUnderStamps(makeLayer('paths'), 'Add paths layer');
}

/** A difficult terrain layer, under the stamps for the same reason: a crate
 *  or a tree standing in the rubble stands on it, not under its hatching. */
export function addDifficultLayer() {
  if (!app.doc) return null;
  return addUnderStamps(makeLayer('difficult'), 'Add difficult terrain layer');
}

/** A heights layer, under the stamps too: a statue on a dais stands on it. */
export function addElevationLayer() {
  if (!app.doc) return null;
  return addUnderStamps(makeLayer('elevation'), 'Add heights layer');
}

function addUnderStamps(layer, label) {
  const under = ['objects', 'walls', 'lights', 'labels'];
  let at = app.doc.layers.findIndex((l) => under.includes(l.kind));
  if (at < 0) {
    at = app.doc.layers.length;
    while (at > 0 && app.doc.layers[at - 1].kind === 'notes') at--;
  }
  const was = app.activeLayerId;
  const put = () => {
    app.doc.layers.splice(at, 0, layer);
    R.rebuildLayer(layer);
    R.compositeAll(); R.requestDraw();
    setActiveLayer(layer.id);
  };
  const take = () => {
    const i = app.doc.layers.indexOf(layer);
    if (i >= 0) app.doc.layers.splice(i, 1);
    R.forgetLayer(layer.id);
    if (app.activeLayerId === layer.id) app.activeLayerId = was;
    R.compositeAll(); R.requestDraw();
    emit('layers');
  };
  put();
  pushEntry({ label, bytes: 0, undo: take, redo: put });
  markDirty(); scheduleAutosave();
  return layer;
}

/* ------------------------------------------------------------------ frame */

/** Put a frame round the map: one per map, on top of everything but the note
 *  pins, which have to stay readable over it. Undoable, as deleting it is. */
export function addFrame(extra = {}) {
  if (!app.doc) return null;
  const had = app.doc.layers.find((l) => l.kind === 'frame');
  if (had) {
    setActiveLayer(had.id);
    toast('This map already has a frame -- its settings are in the Layers panel');
    return had;
  }
  const layer = makeLayer('frame', extra);
  let at = app.doc.layers.length;
  while (at > 0 && app.doc.layers[at - 1].kind === 'notes') at--;
  const was = app.activeLayerId;
  const put = () => {
    app.doc.layers.splice(at, 0, layer);
    R.rebuildLayer(layer);
    R.compositeAll(); R.requestDraw();
    setActiveLayer(layer.id);
  };
  const take = () => {
    const i = app.doc.layers.indexOf(layer);
    if (i >= 0) app.doc.layers.splice(i, 1);
    R.forgetLayer(layer.id);
    if (app.activeLayerId === layer.id) app.activeLayerId = was;
    R.compositeAll(); R.requestDraw();
    emit('layers');
  };
  put();
  pushEntry({ label: 'Add frame', bytes: 0, undo: take, redo: put });
  markDirty(); scheduleAutosave();
  return layer;
}

/* A scale bar or a legend lives on the frame, so a map without one gets a
 * frame with no border: asking for a scale is not asking for an atlas band
 * round the land. */
function addToFrame(key, place, name, label) {
  if (!app.doc) return null;
  const had = app.doc.layers.find((l) => l.kind === 'frame');
  if (!had) return addFrame({ name, style: 'none', [key]: place });
  setActiveLayer(had.id);
  if (R.frameValue(had, key) !== 'none') {
    toast('This map already has a ' + name.toLowerCase() + ' -- its settings are under Frame in the Layers panel');
    return had;
  }
  const was = had[key];
  const put = (v) => {
    if (v === undefined) delete had[key]; else had[key] = v;
    R.invalidate(had);
    if (activeLayer() === had) renderLayerProps();
  };
  put(place);
  pushEntry({ label, bytes: 0, undo() { put(was); }, redo() { put(place); } });
  markDirty(); scheduleAutosave();
  return had;
}

/** Put a scale bar on the map. */
export function addScaleBar() {
  return addToFrame('scaleBar', 'bottom-left', 'Scale bar', 'Scale bar place');
}

/** Put a legend on the map, across from where a scale bar goes. */
export function addLegend() {
  return addToFrame('legend', 'bottom-right', 'Legend', 'Legend place');
}

/* The frame's panel. Every change is one undo entry holding the one field it
 * touched, as the walls' hatching does, and a change to nothing makes none. */
function renderFrameProps(root, layer) {
  const set = (key, value, label, rebuild = true) => {
    const was = layer[key];
    if (was === value) return;
    const put = (v, panel) => {
      if (v === undefined) delete layer[key]; else layer[key] = v;
      R.invalidate(layer); R.requestDraw();
      if (panel && activeLayer() === layer) renderLayerProps();
    };
    put(value, rebuild);
    pushEntry({ label, bytes: 0, undo() { put(was, true); }, redo() { put(value, true); } });
    markDirty(); scheduleAutosave();
  };
  const v = (key) => R.frameValue(layer, key);
  root.appendChild(el('h3', { text: 'Frame' }));
  const style = field({ type: 'select', label: 'Style', value: v('style'),
    options: Object.entries(R.FRAME_STYLES).map(([id, s]) => [id, s.label]) },
    (x) => set('style', x, 'Frame style'));
  style.dataset.frame = 'style';
  root.appendChild(style);
  const size = field({ type: 'range', label: 'Width', min: 0.4, max: 3, step: 0.05,
    value: v('size'), suffix: '×', commit: true }, (x) => set('size', x, 'Frame width'));
  size.dataset.frame = 'size';
  root.appendChild(size);
  const margin = field({ type: 'range', label: 'Margin', min: 0, max: 4, step: 0.05,
    value: v('margin'), suffix: '×', commit: true }, (x) => set('margin', x, 'Frame margin'));
  margin.dataset.frame = 'margin';
  root.appendChild(margin);
  // With no border there is no margin outside it to fill.
  if (v('style') !== 'none') {
    const mat = field({ type: 'toggle', label: 'Fill the margin', value: v('mat') },
      (x) => set('mat', x, x ? 'Frame margin filled' : 'Frame margin open'));
    mat.dataset.frame = 'mat';
    root.appendChild(mat);
  }
  const ink = field({ type: 'color', label: 'Ink', value: v('color'), commit: true },
    (x) => set('color', x, 'Frame ink'));
  ink.dataset.frame = 'color';
  root.appendChild(ink);
  const accent = field({ type: 'color', label: 'Ground', value: v('accent'), commit: true },
    (x) => set('accent', x, 'Frame ground'));
  accent.dataset.frame = 'accent';
  root.appendChild(accent);

  // The title plate. Its settings live on the frame because it is laid out
  // from the frame and dressed in its style; see render.cartoucheBox.
  root.appendChild(el('h3', { text: 'Title cartouche' }));
  const place = field({ type: 'select', label: 'Place', value: v('cartouche'),
    options: Object.entries(R.CARTOUCHE_PLACES).map(([id, s]) => [id, s.label]) },
    (x) => set('cartouche', x, 'Cartouche place'));
  place.dataset.frame = 'cartouche';
  root.appendChild(place);
  if (v('cartouche') !== 'none') {
    // Trimmed before it is stored, so a stray space is not an undo step and
    // an all-blank title goes back to following the map's name.
    const text = (x) => x.trim() || undefined;
    const title = field({ type: 'text', label: 'Title', value: v('title') },
      (x) => set('title', text(x), 'Cartouche title'));
    title.dataset.frame = 'title';
    title.querySelector('input').placeholder = app.doc.name || 'The map\'s name';
    root.appendChild(title);
    const sub = field({ type: 'text', label: 'Second line', value: v('subtitle') },
      (x) => set('subtitle', text(x), 'Cartouche second line'));
    sub.dataset.frame = 'subtitle';
    sub.querySelector('input').placeholder = 'Optional -- a region, a date, a scale';
    root.appendChild(sub);
    const tsize = field({ type: 'range', label: 'Lettering', min: 0.5, max: 2, step: 0.05,
      value: v('titleSize'), suffix: '\u00d7', commit: true }, (x) => set('titleSize', x, 'Cartouche lettering'));
    tsize.dataset.frame = 'titleSize';
    root.appendChild(tsize);
    root.appendChild(el('p', { class: 'empty', text:
      'Leave the title empty to show the map\'s name; renaming the map renames the plate.' }));
  }

  // The scale bar. Its length comes from the map's scale when the frame
  // draws; what is kept here is where it goes and how far a day takes you.
  root.appendChild(el('h3', { text: 'Scale bar' }));
  const bar = field({ type: 'select', label: 'Place', value: v('scaleBar'),
    options: Object.entries(R.SCALE_PLACES).map(([id, s]) => [id, s.label]) },
    (x) => set('scaleBar', x, 'Scale bar place'));
  bar.dataset.frame = 'scaleBar';
  root.appendChild(bar);
  if (v('scaleBar') !== 'none') {
    const ssize = field({ type: 'range', label: 'Bar size', min: 0.5, max: 2, step: 0.05,
      value: v('scaleSize'), suffix: '\u00d7', commit: true }, (x) => set('scaleSize', x, 'Scale bar size'));
    ssize.dataset.frame = 'scaleSize';
    root.appendChild(ssize);
    // Empty and nought both mean no line of days; neither is an error.
    const day = field({ type: 'number', label: 'A day\'s travel (' + (app.doc.scale || {}).unit + ', 0 for none)',
      min: 0, max: 100000, step: 1, value: v('dayTravel') },
      (x) => {
        set('dayTravel', x > 0 ? Math.min(100000, x) : 0, 'Day\'s travel');
        // The Map panel says when routes are counting this day; another panel,
        // so rebuilding it costs this box nothing.
        renderMapProps();
      });
    day.dataset.frame = 'dayTravel';
    root.appendChild(day);
    const s = R.scaleBarBox(layer, app.doc);
    root.appendChild(el('p', { class: 'empty', 'data-frame-note': 'scale', text:
      !s ? 'There is no room for a scale bar here. Try it smaller, or a narrower frame.'
        : 'Follows the scale in the Map panel, so it always agrees with the measure tool.'
          + (v('dayTravel') > 0 && !s.days
            ? ' Even a quarter of a day\'s travel is longer than the bar has room for, so it is left off.' : '') }));
  }

  renderLegendProps(root, layer, set);

  // Grid references. Read from the grid when the frame draws, so the only
  // setting kept here is which kind and, for a divided sheet, how many.
  root.appendChild(el('h3', { text: 'Grid references' }));
  const refs = field({ type: 'select', label: 'Letters and numbers', value: v('refs'),
    options: Object.entries(R.FRAME_REFS).map(([id, s]) => [id, s.label]) },
    (x) => set('refs', x, 'Grid references'));
  refs.dataset.frame = 'refs';
  root.appendChild(refs);
  const laid = R.frameRefs(layer, app.doc);
  if (v('refs') === 'sheet' || (laid && laid.mode === 'sheet')) {
    const cols = field({ type: 'range', label: 'Columns', min: 2, max: 26, step: 1,
      value: v('refCols'), commit: true }, (x) => set('refCols', x, 'Reference columns'));
    cols.dataset.frame = 'refCols';
    root.appendChild(cols);
  }
  if (laid) {
    const last = (list) => (list.length ? list[list.length - 1].label : '-');
    const span = laid.cols.length && laid.rows.length
      ? laid.cols[0].label + laid.rows[0].label + ' to ' + last(laid.cols) + last(laid.rows) : 'nothing';
    root.appendChild(el('p', { class: 'empty', 'data-frame-note': 'refs', text:
      (v('refs') === 'grid' && laid.mode === 'sheet'
        ? 'This map has no grid to follow, so the sheet is divided instead. '
        : laid.mode === 'grid' ? 'Lettered from the map\'s grid, so the references are its own squares. ' : '')
      + 'Runs ' + span + '.' }));
  }
  root.appendChild(el('p', { class: 'empty', text:
    'Measured from the short side of the map, so the frame keeps its shape when the canvas is '
    + 'resized. Leave "Include the paper and border" unticked on export to leave it off.' }));
}

/* The legend's part of it. What is listed comes off the map, through the same
 * function the picture is drawn from; what can be set here is where the box
 * goes, which sorts of thing it lists, and for each line whether to have it
 * and what to call it. */
function renderLegendProps(root, layer, set) {
  const v = (key) => R.frameValue(layer, key);
  const add = (key, node) => { node.dataset.frame = key; root.appendChild(node); };
  root.appendChild(el('h3', { text: 'Legend' }));
  add('legend', field({ type: 'select', label: 'Place', value: v('legend'),
    options: Object.entries(R.LEGEND_PLACES).map(([id, s]) => [id, s.label]) },
    (x) => set('legend', x, 'Legend place')));
  if (v('legend') === 'none') return;
  const title = field({ type: 'text', label: 'Heading', value: v('legendTitle') },
    (x) => set('legendTitle', x.trim() || undefined, 'Legend heading'));
  title.querySelector('input').placeholder = 'Legend';
  add('legendTitle', title);
  add('legendSize', field({ type: 'range', label: 'Legend size', min: 0.5, max: 2, step: 0.05,
    value: v('legendSize'), suffix: '\u00d7', commit: true }, (x) => set('legendSize', x, 'Legend size')));
  // Only asked about where the map has hexes to paint, or has had.
  const hexes = hexGrid(app.doc) || app.doc.layers.some((l) => l.ops && l.ops.some(isHexFill));
  for (const [key, label] of [...(hexes ? [['legendGround', 'Terrain, by the hex']] : []),
    ['legendSymbols', 'Symbols'], ['legendLines', 'Lines, doors and windows'], ['legendRegions', 'Territories']]) {
    add(key, field({ type: 'toggle', label, value: v(key) }, (x) => set(key, x, 'Legend: ' + label.toLowerCase())));
  }

  // A new bag each time rather than a change to the old one: the undo entry
  // is holding the old one.
  const say = (bag, key, value, label, rebuild) => {
    const next = Object.assign({}, layer[bag]);
    if (value === undefined) delete next[key]; else next[key] = value;
    set(bag, Object.keys(next).length ? next : undefined, label, rebuild);
  };
  const items = R.legendItems(layer, app.doc);
  const note = el('p', { class: 'empty', 'data-frame-note': 'legend' });
  const tell = () => {
    note.textContent = !items.length
      ? 'Nothing on the map to list yet. ' + (hexes ? 'Painted hexes, stamps' : 'Stamps')
        + ', paths, doors and territories appear here as they are drawn.'
      : !items.some((it) => it.shown) ? 'Every line is unticked, so there is no legend to draw.'
        : !R.legendBox(layer, app.doc) ? 'There is no room for all of it here. Untick some lines, or try it smaller or in another place.'
          : 'Made from what is on the map, and kept up as that changes. Type over a name to change it here only.';
  };
  for (const it of items) {
    const box = el('input', { type: 'checkbox', title: 'List it in the legend' });
    box.checked = it.shown;
    box.addEventListener('change', () => say('legendShow', it.key, box.checked, 'Legend: ' + it.text));
    const name = el('input', { type: 'text', value: it.text === it.label ? '' : it.text,
      placeholder: it.label, maxlength: 40, title: 'What the legend calls it' });
    name.addEventListener('change', () => {
      const text = name.value.trim();
      if ((text || it.label) !== it.text) {
        // The panel stays as it is: this fires on the way to the next name,
        // and rebuilding it would take that box away from under the cursor.
        say('legendNames', it.key, text && text !== it.label ? text : undefined, 'Legend: ' + it.text, false);
        it.text = text || it.label;
        tell();
      }
      name.value = it.text === it.label ? '' : it.text;
    });
    root.appendChild(el('div', { class: 'legend-row', 'data-legend': it.key }, [box, name]));
  }
  tell();
  root.appendChild(note);
}

// Something was drawn, hidden or undone that the legend lists. Left a frame,
// because this comes from the middle of a composite, and not done at all
// while someone is typing one of the names.
let legendQueued = false;
R.view.onLegend = () => {
  if (legendQueued) return;
  legendQueued = true;
  requestAnimationFrame(() => {
    legendQueued = false;
    const at = document.activeElement;
    if (at && at.closest && at.closest('.legend-row') && at.type === 'text') return;
    if (activeLayer() && activeLayer().kind === 'frame') renderLayerProps();
  });
};

/* ------------------------------------------------------------------ trace */

// A picture read from the map's folder lands after the panel was drawn, and
// the panel is what says whether it was found.
R.view.onTraceLoaded = (layer) => { if (activeLayer() === layer) renderLayerProps(); };

/** Add a trace layer: on top of the map, under the note pins, so what is
 *  being traced shows through whatever has been drawn so far. Undoable, as
 *  deleting it is. The picture is chosen in its panel afterwards -- a file
 *  dialog has to be opened by the click itself, and this runs after a modal. */
export function addTrace() {
  if (!app.doc) return null;
  const layer = makeLayer('trace');
  let at = app.doc.layers.length;
  while (at > 0 && app.doc.layers[at - 1].kind === 'notes') at--;
  const was = app.activeLayerId;
  const put = () => {
    app.doc.layers.splice(at, 0, layer);
    R.rebuildLayer(layer);
    R.compositeAll(); R.requestDraw();
    setActiveLayer(layer.id);
  };
  const take = () => {
    const i = app.doc.layers.indexOf(layer);
    if (i >= 0) app.doc.layers.splice(i, 1);
    R.forgetLayer(layer.id);
    if (app.activeLayerId === layer.id) app.activeLayerId = was;
    R.compositeAll(); R.requestDraw();
    emit('layers');
  };
  put();
  pushEntry({ label: 'Add trace image', bytes: 0, undo: take, redo: put });
  markDirty(); scheduleAutosave();
  return layer;
}

/* The trace layer's panel. As the frame's: one undo entry per change, none
 * for a change to nothing. A new picture is a new `image` object, so undo
 * hands the old object back and the old picture comes with it (trace.js). */
function renderTraceProps(root, layer) {
  const set = (changes, label, bytes = 0) => {
    const was = {};
    let moved = false;
    for (const k of Object.keys(changes)) {
      was[k] = layer[k];
      if (layer[k] !== changes[k]) moved = true;
    }
    if (!moved) return;
    const put = (vals) => {
      Object.assign(layer, vals);
      R.invalidate(layer); R.requestDraw();
      if (activeLayer() === layer) renderLayerProps();
    };
    put(changes);
    pushEntry({ label, bytes, undo() { put(was); }, redo() { put(changes); } });
    markDirty(); scheduleAutosave();
  };
  root.appendChild(el('h3', { text: 'Trace image' }));

  const input = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif,image/bmp',
    hidden: true, 'data-trace': 'file' });
  input.addEventListener('change', async () => {
    const file = input.files && input.files[0];
    input.value = '';
    if (!file) return;
    try {
      const image = await importTrace(file);
      // The panel may have been closed, or the layer deleted, while the
      // picture decoded; a picture for a layer no longer there is dropped.
      if (!app.doc.layers.includes(layer)) return;
      set({ image }, 'Trace picture', image.w * image.h * 4);
    } catch (err) {
      toast('That picture could not be used: ' + err.message, 'bad');
    }
  });
  root.appendChild(input);
  const state = traceState(layer);
  const choose = el('button', { class: 'btn', 'data-trace': 'choose',
    text: state === 'none' ? 'Choose a picture...' : 'Replace the picture...',
    onclick: () => input.click() });
  root.appendChild(el('div', { class: 'row' }, [choose]));

  const image = layer.image;
  const says = {
    none: 'Pick a sketch, a scan or a photograph to draw over. It is kept in this map\'s folder.',
    loading: 'Reading the picture from the map\'s folder...',
    missing: 'The picture\'s file is not in this map\'s folder any more. Choose it again to go on tracing.',
    ready: image ? (image.name || 'Picture') + ' -- ' + image.w + ' x ' + image.h + ' px.' : '',
  };
  root.appendChild(el('p', { class: 'empty', 'data-trace-note': state, text: says[state] }));
  if (state === 'none') return;

  const zoom = field({ type: 'range', label: 'Size', min: 0.1, max: 4, step: 0.01,
    value: traceValue(layer, 'zoom'), suffix: '\u00d7', commit: true },
    (x) => set({ zoom: x }, 'Trace size'));
  zoom.dataset.trace = 'zoom';
  root.appendChild(zoom);
  const ox = field({ type: 'range', label: 'Across', min: -1, max: 1, step: 0.005,
    value: traceValue(layer, 'offsetX'), percent: true, commit: true },
    (x) => set({ offsetX: x }, 'Trace position'));
  ox.dataset.trace = 'offsetX';
  root.appendChild(ox);
  const oy = field({ type: 'range', label: 'Down', min: -1, max: 1, step: 0.005,
    value: traceValue(layer, 'offsetY'), percent: true, commit: true },
    (x) => set({ offsetY: x }, 'Trace position'));
  oy.dataset.trace = 'offsetY';
  root.appendChild(oy);
  root.appendChild(el('div', { class: 'row' }, [
    el('button', { class: 'btn', 'data-trace': 'fit', text: 'Fit to the map',
      onclick: () => set({ zoom: 1, offsetX: 0, offsetY: 0 }, 'Trace fitted') }),
  ]));
  const rect = traceRect(layer, app.doc);
  root.appendChild(el('p', { class: 'empty', text:
    (rect ? 'Covers ' + Math.round(rect.w) + ' x ' + Math.round(rect.h) + ' px of the map. ' : '')
    + 'Shown while you work and left out of every export, print and thumbnail. '
    + 'Opacity above sets how strongly it shows; Blend set to Multiply drops white or cream paper '
    + 'out of a scanned sketch and leaves the ink.' }));
}

/* The "+" adds a paint layer, which is what it wants to do nine times in ten.
 * Once an extension has taught the program another kind of layer, it asks. */
async function addLayerClicked() {
  const kinds = [...extensions.layerKinds.values()].filter((k) => typeof k.make === 'function');

  const choice = el('select', {}, [
    el('option', { value: 'raster', text: 'Paint layer' }),
    el('option', { value: 'paths', text: 'Paths — roads, rivers, fences, hedges and cliffs' }),
    el('option', { value: 'group', text: 'Group — a folder for other layers' }),
    el('option', { value: 'difficult', text: 'Difficult terrain — squares that cost more to cross' }),
    el('option', { value: 'elevation', text: 'Heights \u2014 squares raised above or sunk below the ground' }),
    el('option', { value: 'frame', text: 'Frame — a decorative border round the map' }),
    el('option', { value: 'trace', text: 'Trace image — a picture to draw over, never exported' }),
  ].concat(kinds.map((k) => el('option', { value: k.id, text: k.label || k.id }))));
  let go = false;
  await modal({
    title: 'New layer',
    body: el('div', { class: 'field' }, [el('label', { text: 'Kind' }), choice]),
    buttons: [{ label: 'Cancel' },
              { label: 'Add', class: 'btn-primary', onClick: () => { go = true; } }],
  });
  if (!go) return;
  if (choice.value === 'raster') return addPaintLayer();
  if (choice.value === 'paths') return addPathsLayer();
  if (choice.value === 'group') return addGroup();
  if (choice.value === 'difficult') return addDifficultLayer();
  if (choice.value === 'elevation') return addElevationLayer();
  if (choice.value === 'frame') return addFrame();
  if (choice.value === 'trace') return addTrace();
  const kind = kinds.find((k) => k.id === choice.value);
  try {
    const layer = kind.make();
    if (layer) insertLayer(layer);
  } catch (err) {
    toast('That layer could not be created: ' + err.message, 'bad');
  }
}

/* ----------------------------------------------------------------- map box */

export function renderMapProps() {
  const root = $('#map-props');
  root.innerHTML = '';
  if (!app.doc) return;
  const grid = gridLayer(app.doc);
  let cells = '—';
  if (grid && grid.size) {
    if (grid.type === 'hex') {
      const sp = hex.spacing(grid);
      cells = `${Math.round(app.doc.width / sp.col)} × ${Math.round(app.doc.height / sp.row)} hexes`;
    } else {
      cells = `${Math.round(app.doc.width / grid.size)} × ${Math.round(app.doc.height / grid.size)} cells`;
    }
  }
  root.appendChild(el('dl', { class: 'kv' }, [
    el('dt', { text: 'Size' }), el('dd', { text: `${app.doc.width} × ${app.doc.height}` }),
    el('dt', { text: 'Grid' }), el('dd', { text: cells }),
    el('dt', { text: 'Folder' }), el('dd', { text: app.slug ? 'projects/' + app.slug : 'not saved' }),
  ]));

  // The scale is what turns a picture into a map: the measure tool, the scale
  // bar and the tabletop export all read it.
  const scale = app.doc.scale || (app.doc.scale = { unit: 'mi', perCell: 10, cellPx: 96 });
  root.appendChild(el('h3', { text: 'Scale' }));
  // A frame's scale bar is drawn from this, so a change has to take it along.
  const rescale = () => {
    for (const l of app.doc.layers) if (R.frameFollowsScale(l)) R.invalidate(l);
    if (activeLayer() && activeLayer().kind === 'frame') renderLayerProps();
    markDirty(); scheduleAutosave(); R.requestDraw();
  };
  const scaleRow = el('div', { class: 'pair' });
  scaleRow.appendChild(field({ type: 'number', label: 'One cell is', min: 0.01, max: 10000, step: 0.5,
    value: scale.perCell }, (v) => {
    // An emptied or negative box is not a scale. It used to be stored, and
    // went into project.json as null.
    if (!(v > 0)) { renderMapProps(); return; }
    scale.perCell = v;
    rescale();
  }));
  scaleRow.appendChild(field({ type: 'select', label: 'Unit', value: scale.unit,
    options: [['ft', 'feet'], ['m', 'metres'], ['mi', 'miles'], ['km', 'kilometres'], ['hex', 'hexes']] },
    (v) => { scale.unit = v; rescale(); }));
  root.appendChild(scaleRow);
  // On a square grid, how the Measure tool counts a diagonal. Left at the
  // straight line it measures as it always has; any other rule counts the
  // squares moved over, as the game on the table does.
  if (grid && grid.type !== 'hex') {
    const rule = DIAGONAL_RULES[scale.diagonals] ? scale.diagonals : 'exact';
    const diag = field({ type: 'select', label: 'Diagonals', value: rule,
      options: Object.entries(DIAGONAL_RULES) }, (v) => {
      if (DIAGONAL_RULES[v] && v !== 'exact') scale.diagonals = v; else delete scale.diagonals;
      markDirty(); scheduleAutosave(); R.requestDraw();
    });
    diag.dataset.map = 'diagonals';
    root.appendChild(diag);
  }
  // What a day on the road covers, so a route or a held path can be read in
  // days. Left at nothing, a scale bar's day is used, so a map that already
  // says it on its frame is not asked twice.
  const ownDay = Number(scale.dayTravel) > 0 ? Number(scale.dayTravel) : 0;
  const barDay = ownDay ? 0 : travelPerDay(app.doc);
  const dayField = field({ type: 'number', label: 'A day\'s travel (' + (scale.unit || 'units') + ')',
    min: 0, max: 100000, step: 1, value: ownDay || '' }, (v) => {
    if (v > 0) scale.dayTravel = Math.min(100000, v); else delete scale.dayTravel;
    markDirty(); scheduleAutosave(); R.requestDraw();
    // Rebuilt only when the note under it comes or goes, so Tab out of the
    // box still lands on the next one.
    if (!!barDay !== (!(scale.dayTravel > 0) && travelPerDay(app.doc) > 0)) renderMapProps();
    renderSelection();
  });
  dayField.dataset.map = 'dayTravel';
  root.appendChild(dayField);
  if (barDay) {
    root.appendChild(el('p', { class: 'empty', text: 'Routes count ' + barDay + ' ' + (scale.unit || 'units')
      + ' a day, from the scale bar. A figure here is used instead.' }));
  }
  goingFields(root, scale);
  root.appendChild(field({ type: 'select', label: 'Snap to grid', value: app.doc.snap || 'off',
    options: [['off', 'Off'], ['grid', 'To the grid'], ['half', 'To half cells']] },
    (v) => { app.doc.snap = v; markDirty(); scheduleAutosave(); }));
  root.appendChild(el('p', { class: 'empty', text: grid && grid.type === 'hex'
    ? 'Walls, paths and shapes snap to hex corners, stamps to hex centres. '
      + 'Half cells add the edge midpoints. Hold Alt to ignore it.'
    : 'Walls and shapes snap to cell corners, stamps to cell centres. Hold Alt to ignore it.' }));
  root.appendChild(el('button', {
    class: 'btn', text: 'Resize canvas…', onclick: resizeDialog,
  }));
  root.appendChild(el('div', { style: 'height:8px' }));
  root.appendChild(el('button', {
    class: 'btn', text: 'Fit to window', onclick: () => R.fitView(),
  }));
}

/** What each kind of country costs to cross, on a hex map whose hexes have
 *  been painted: one box per texture the hex brush has laid, as hexes of
 *  clear going. Hexcrawl rules price terrain this way -- a forest hex as
 *  two, a mountain as three -- and so does a tabletop's difficult-terrain
 *  ruler. Like the rest of the scale it is a setting, not an undo step. */
function goingFields(root, scale) {
  const grid = hexGrid(app.doc);
  if (!grid) return;
  const painted = hex.readHexes(grid, hex.hexLayer(app.doc, grid, null));
  const texes = Array.from(new Set(painted.values())).filter(Boolean);
  // Only the kinds actually drawn: a box for trails on a map with none
  // would be a question about nothing.
  const kinds = new Set();
  for (const ks of roadHexes(app.doc, grid).values()) for (const k of ks.values()) kinds.add(k);
  const roadKinds = Object.keys(ROAD_KINDS).filter((k) => kinds.has(k));
  if (!texes.length && !roadKinds.length) return;
  const name = (t) => (library.byId.get(t) && library.byId.get(t).label) || t.split('/').pop();
  texes.sort((a, b) => name(a).localeCompare(name(b)));
  root.appendChild(el('h3', { text: 'Going' }));
  if (texes.length) root.appendChild(el('p', { class: 'empty', text: 'What a hex of each costs to cross, in hexes of clear '
    + 'country. Routes measured across the hexes count it, and their days with it.' }));
  const table = scale.terrainCost && typeof scale.terrainCost === 'object' ? scale.terrainCost : {};
  for (const tex of texes) {
    const now = Number(table[tex]) > 0 ? Number(table[tex]) : 1;
    const f = field({ type: 'number', label: name(tex), min: TERRAIN_COST_MIN, max: TERRAIN_COST_MAX, step: 0.5,
      value: now }, (v) => {
      const t = scale.terrainCost && typeof scale.terrainCost === 'object' ? scale.terrainCost : (scale.terrainCost = {});
      // 1 is what an unlisted texture costs, so it is not written down; an
      // emptied box goes back to it.
      if (v > 0 && v !== 1) t[tex] = Math.min(TERRAIN_COST_MAX, Math.max(TERRAIN_COST_MIN, v));
      else delete t[tex];
      if (!Object.keys(t).length) delete scale.terrainCost;
      markDirty(); scheduleAutosave(); R.requestDraw();
    });
    f.dataset.going = tex;
    root.appendChild(f);
  }
  if (!roadKinds.length) return;
  root.appendChild(el('p', { class: 'empty', text: 'What a hex costs when the route follows a road through it, '
    + 'as a share of its going: 0.5 is half. 1 is no help at all.' }));
  const shares = scale.roadCost && typeof scale.roadCost === 'object' ? scale.roadCost : {};
  for (const kind of roadKinds) {
    const now = Number(shares[kind]) > 0 && Number(shares[kind]) < 1 ? Number(shares[kind]) : 1;
    const f = field({ type: 'number', label: ROAD_KINDS[kind], min: ROAD_COST_MIN, max: 1, step: 0.05,
      value: now }, (v) => {
      const t = scale.roadCost && typeof scale.roadCost === 'object' ? scale.roadCost : (scale.roadCost = {});
      // As with the terrain: 1 is what an unlisted kind costs, and is not
      // written down, so a map nobody priced the roads on saves as before.
      if (v > 0 && v < 1) t[kind] = Math.max(ROAD_COST_MIN, v);
      else delete t[kind];
      if (!Object.keys(t).length) delete scale.roadCost;
      markDirty(); scheduleAutosave(); R.requestDraw();
    });
    f.dataset.road = kind;
    root.appendChild(f);
  }
}

async function resizeDialog() {
  const w = el('input', { type: 'number', min: 256, max: 8192, step: 1, value: app.doc.width });
  const h = el('input', { type: 'number', min: 256, max: 8192, step: 1, value: app.doc.height });
  const body = el('div', {}, [
    el('p', { class: 'muted', text: 'Existing artwork keeps its position from the top-left corner.' }),
    el('div', { class: 'field' }, [el('label', { text: 'Width' }), w]),
    el('div', { class: 'field' }, [el('label', { text: 'Height' }), h]),
  ]);
  let ok = false;
  await modal({ title: 'Resize canvas', body, buttons: [
    { label: 'Cancel' }, { label: 'Resize', class: 'btn-primary', onClick: () => { ok = true; } },
  ] });
  if (!ok) return;
  const nw = Math.max(256, Math.min(8192, parseInt(w.value, 10) || app.doc.width));
  const nh = Math.max(256, Math.min(8192, parseInt(h.value, 10) || app.doc.height));
  if (nw === app.doc.width && nh === app.doc.height) return;
  app.doc.width = nw; app.doc.height = nh;
  R.setDocument(app.doc);
  // Every undo entry holding pixels is a closure over the canvas it
  // snapshotted, and setDocument has just replaced all of them. Restoring into
  // an orphaned canvas takes the op out of the document while leaving the
  // paint on screen, which loses work silently at the next save -- so the
  // stack goes, as it does when a map is opened.
  clearHistory();
  renderHistory();
  R.fitView();
  markDirty(); scheduleAutosave();
  renderMapProps();
  toast(`Canvas is now ${nw} × ${nh}`);
}

/* ------------------------------------------------------------------- wiring */

/** Panels contributed by extensions, redrawn whenever the document changes. */
export function renderExtensionPanels() {
  const root = $('#extension-panels');
  if (!root) return;
  root.innerHTML = '';
  for (const spec of extensions.panels) {
    if (spec.where && spec.where !== 'right') continue;
    const panel = el('section', { class: 'panel' });
    panel.appendChild(el('h3', { text: spec.title }));
    const body = el('div');
    panel.appendChild(body);
    try {
      spec.render(body, { el, field });
    } catch (err) {
      body.appendChild(el('p', { class: 'err', text: String(err.message || err) }));
    }
    root.appendChild(panel);
  }
}

/* ------------------------------------------------------- selected object */

/* Everything on this map that was drawn as data can be changed after it was
 * drawn.
 *
 * Until now a region's colour, a road's width, a label's wording and a door's
 * kind were all fixed at the moment the tool committed them: the only way to
 * change one was to delete it and draw it again. The ops have carried the
 * fields all along -- this is the panel that lets anyone reach them.
 *
 * One table, not six hand-written panels. Every field goes through the same
 * editObject below, so the two mistakes this invites -- a colour input firing
 * on every tick of a drag inside the picker, and an undo entry that hands the
 * item back the snapshot's own arrays -- are one fix each rather than six.
 */
const OBJECT_FIELDS = {
  objects: (item) => [
    { key: 'scale', type: 'range', label: 'Size', min: 0.1, max: 4, step: 0.05,
      value: item.scale != null ? item.scale : 1, suffix: '×', commit: true },
    // The full circle, not the stamp tool's few degrees of tilt: a stamp that
    // has been turned with its set reads as a quarter or a half here, and a
    // narrower slider would show it pinned at the end and undo the turn when
    // touched.
    { key: 'rot', type: 'range', label: 'Turn', min: -3.14, max: 3.14, step: 0.01,
      value: item.rot || 0, commit: true },
    { key: 'opacity', type: 'range', label: 'Opacity', min: 0.05, max: 1, step: 0.01,
      value: item.opacity != null ? item.opacity : 1, percent: true, commit: true },
    { key: 'flip', type: 'toggle', label: 'Mirrored', value: !!item.flip },
  ],
  labels: (item) => [
    { key: 'text', type: 'text', label: 'Text', value: item.text || '' },
    { key: 'style', type: 'select', label: 'Style', value: item.style || 'settlement',
      options: [['title', 'Title'], ['region', 'Region'],
                ['settlement', 'Settlement'], ['water', 'Water']] },
    { key: 'size', type: 'range', label: 'Size', min: 8, max: 120, step: 1,
      value: item.size || 24, suffix: 'px', commit: true },
    { key: 'color', type: 'color', label: 'Colour', value: item.color || '#3a2c1e', commit: true },
    { key: 'halo', type: 'toggle', label: 'Halo behind it', value: item.halo !== false },
  ],
  paths: (item) => [
    { key: 'style', type: 'select', label: 'Kind', value: item.style || 'river',
      options: Object.entries(R.PATH_STYLES).map(([id, k]) => [id, k.label]) },
    { key: 'width', type: 'range', label: 'Width', min: 1, max: R.pathWidthMax(item.style), step: 0.5,
      value: item.width || 10, suffix: 'px', commit: true },
    { key: 'color', type: 'color', label: 'Colour', value: item.color || '#4d7fa0', commit: true },
    // Which way a path runs decides which side a cliff's teeth hang, where a
    // sea route's arrows point and which end of a river is the mouth.
    { key: 'flip', type: 'toggle', label: 'Run it the other way', value: !!item.flip },
    { key: 'sharp', type: 'toggle', label: 'Sharp corners', value: !!item.sharp },
    // Offered where it means something; a river that kept a ticked box from
    // when it was a hedge simply ignores it (R.pathBlocks).
    ...((R.PATH_STYLES[item.style] || {}).barrier === undefined ? [] : [
      { key: 'blocks', type: 'toggle', label: 'Blocks light and sight', value: !!item.blocks }]),
    ...((R.PATH_STYLES[item.style] || {}).towered ? [
      { key: 'towers', type: 'range', label: 'Towers every', min: 0, max: 30, step: 1,
        value: item.towers != null ? item.towers : 10, suffix: ' widths', commit: true }] : []),
    // The name is the path's own, set along its course at draw time, so it
    // follows the river when the river is reshaped (drawPathName in render.js).
    { key: 'name', type: 'text', label: 'Name', value: item.name || '' },
    { key: 'nameSize', type: 'range', label: 'Name size', min: 8, max: 96, step: 1,
      value: item.nameSize || R.PATH_NAME_DEFAULTS.size, suffix: 'px', commit: true },
    { key: 'namePlace', type: 'select', label: 'Name sits', value: item.namePlace || R.PATH_NAME_DEFAULTS.place,
      options: [['beside', 'Beside the line'], ['on', 'On the line']] },
    // Shown where the name is now -- the straightest stretch until someone
    // moves it -- so touching the slider starts from there and not from 50%.
    { key: 'nameAlong', type: 'range', label: 'Name along it', min: 0, max: 1, step: 0.01,
      value: typeof item.nameAlong === 'number' ? item.nameAlong : R.pathNameAlong(item),
      percent: true, commit: true },
    { key: 'nameColor', type: 'color', label: 'Name colour', value: R.pathNameColour(item), commit: true },
  ],
  regions: (item) => [
    { key: 'name', type: 'text', label: 'Name', value: item.name || '' },
    { key: 'color', type: 'color', label: 'Colour',
      value: item.color || R.REGION_DEFAULTS.color, commit: true },
    { key: 'opacity', type: 'range', label: 'Fill', min: 0, max: 0.8, step: 0.01,
      value: item.opacity != null ? item.opacity : R.REGION_DEFAULTS.opacity,
      percent: true, commit: true },
    { key: 'border', type: 'select', label: 'Border',
      value: item.border || R.REGION_DEFAULTS.border,
      options: Object.entries(R.REGION_BORDERS).map(([id, k]) => [id, k.label]) },
    { key: 'width', type: 'range', label: 'Border width', min: 1, max: 12, step: 0.5,
      value: item.width || R.REGION_DEFAULTS.width, suffix: 'px', commit: true },
  ],
  notes: (item) => [
    { key: 'title', type: 'text', label: 'Title', value: item.title || '' },
    { key: 'body', type: 'textarea', label: 'Note', value: item.body || '', rows: 6 },
    { key: 'color', type: 'color', label: 'Pin colour', value: item.color || NOTE_DEFAULTS.color, commit: true },
  ],
  walls: (item) => [
    { key: 'kind', type: 'select', label: 'Kind', value: item.kind || 'wall',
      options: Object.entries(R.WALL_KINDS).map(([id, k]) => [id, k.label]) },
  ],
  lights: (item) => {
    // Stored in pixels and shown in whatever the map measures in, the way the
    // Light tool's own sliders read. The conversion is the one unitPx makes,
    // so a light edited here is worth the same as one placed there.
    const px = Math.max(0.0001, unitPx());
    return [
      { key: 'on', type: 'toggle', label: 'Lit', value: item.on !== false },
      { key: 'bright', type: 'range', label: 'Bright', min: 1, max: 200, step: 1,
        value: Math.round((item.bright || 0) / px), suffix: unitLabel(), commit: true,
        scale: px },
      { key: 'dim', type: 'range', label: 'Dim', min: 1, max: 400, step: 1,
        value: Math.round((item.dim || 0) / px), suffix: unitLabel(), commit: true,
        scale: px },
      { key: 'color', type: 'color', label: 'Colour', value: item.color || '#ffb663', commit: true },
      { key: 'intensity', type: 'range', label: 'Intensity', min: 0.1, max: 1, step: 0.02,
        value: item.intensity != null ? item.intensity : 1, percent: true, commit: true },
      { key: 'cone', type: 'range', label: 'Spread', min: 15, max: 360, step: 5,
        value: item.cone != null ? item.cone : 360, suffix: '°', commit: true },
      // Already in the map's units, like a Heights square, so no scale: it is
      // compared with the ground's heights, never with a distance in pixels.
      { key: 'height', type: 'range', label: 'Hung this high', min: 0, max: 60, step: 1,
        value: R.lightHeight(item), suffix: unitLabel(), commit: true },
    ];
  },
};

/* The things that carry a name, and the field it is kept in. */
const NAMED = { labels: 'text', regions: 'name', paths: 'name' };

/**
 * Offer names for what Select is holding and give it the one picked, as one
 * step in the history -- the same step typing it into the field would make.
 * With nothing named held (the palette can ask at any time), the name picked
 * waits for the next label or region drawn instead, whose dialog opens with
 * it filled in.
 */
export async function suggestName() {
  const held = selectedObjects().length;
  // A name is one thing's: renaming a set to one name is never what is meant.
  if (held > 1) { toast('Hold a single label, region or path to rename it', 'bad'); return; }
  const picked = held === 1 ? selectedObject() : null;
  const key = picked && NAMED[picked.layer.kind];
  if (!key) {
    const name = await pickName({ kind: 'settlement', title: 'Suggest a name' });
    if (!name) return;
    setPendingName(name);
    // Region is already a fine home for it; anything else becomes a label.
    if (app.tool !== 'region') setTool('label');
    toast(name + ' \u2014 click the map to place it', 'good');
    return;
  }
  const { layer, item } = picked;
  const kind = layer.kind === 'regions' ? 'region'
    : layer.kind === 'paths' ? kindForPathStyle(item.style) : kindForLabelStyle(item.style);
  const name = await pickName({ kind, title: 'A name for this ' + (OBJECT_NOUNS[layer.kind] || 'thing') });
  // Checked again after the wait: the dialog is modal, but an autosave
  // reload or an extension could still have taken the item off the map.
  if (!name || !layer.ops.includes(item)) return;
  editObject(layer, item, key, name);
  renderSelection();
}

/* --------------------------------------------------------- coats of arms */

/** Every blazon on the map's region layers, so a new coat is not a copy of
 *  one already there. */
function blazonsOnMap() {
  const out = new Set();
  for (const l of (app.doc ? app.doc.layers : [])) {
    if (l.kind !== 'regions') continue;
    for (const it of l.ops) if (it.arms) out.add(blazon(it.arms));
  }
  return out;
}

/** The coat-of-arms dialog for the one region Select is holding; what it
 *  gives goes on as one step in the history, the same step as any field. */
export async function regionArms() {
  const set = selectedObjects();
  const picked = set.length === 1 ? selectedObject() : null;
  if (!picked || picked.layer.kind !== 'regions') {
    toast('Hold a single region with the Select tool to give it arms', 'bad');
    return;
  }
  const { layer, item } = picked;
  const avoid = blazonsOnMap();
  if (item.arms) avoid.delete(blazon(item.arms));
  const got = await armsDialog({ arms: item.arms, shape: layer.armsShield, avoid,
                                 title: item.name ? 'Arms of ' + item.name : 'Coat of arms' });
  // Checked after the wait, as a name is: the region may have gone meanwhile.
  if (!got || !layer.ops.includes(item)) return;
  editObject(layer, item, 'arms', got.remove ? undefined : got.arms);
  if (got.remove) delete item.arms;
  renderSelection();
}

/**
 * A coat for every region on the layer that has none, no two alike, as one
 * step in the history. Regions that already have arms keep them: they may
 * have been chosen with care, and Another in each one's dialog is a click away.
 */
export function armsForAll(layer) {
  if (!layer || layer.kind !== 'regions') return;
  if (layer.locked) { toast('That layer is locked', 'bad'); return; }
  const bare = layer.ops.filter((it) => it.points && it.points.length >= 3 && !it.arms);
  if (!bare.length) {
    toast(layer.ops.length ? 'Every region here already has arms' : 'Draw a region first', 'bad');
    return;
  }
  const avoid = blazonsOnMap();
  let seed = Math.floor(Math.random() * 4294967295);
  const given = bare.map((it) => {
    const arms = randomArms(seed, avoid);
    seed = (seed + 104729) >>> 0;
    avoid.add(blazon(arms));
    return [it, arms];
  });
  const put = (on) => {
    for (const [it, arms] of given) { if (on) it.arms = JSON.parse(JSON.stringify(arms)); else delete it.arms; }
    R.invalidate(layer);
    renderLayers();
    renderSelection();
  };
  put(true);
  pushEntry({ label: 'Arms for ' + given.length + ' region' + (given.length === 1 ? '' : 's'),
              bytes: 0, undo() { put(false); }, redo() { put(true); } });
  markDirty(); scheduleAutosave();
  toast('Arms for ' + given.length + ' region' + (given.length === 1 ? '' : 's'), 'good');
}

/* The one field per kind that cannot be emptied. */
const REQUIRED = { labels: 'text', notes: 'title' };

const unitLabel = () => ' ' + ((app.doc && app.doc.scale && app.doc.scale.unit) || 'units');

/** Change one field of the selected item, undoably.
 *
 * Deep copies on the way out and on the way back: handing the item the
 * snapshot's own `points` array is what let a later drag rewrite a snapshot
 * the history was still holding, and this panel would have invited that
 * mistake at six op kinds at once. Nothing is pushed for an edit that changed
 * nothing -- the stack holds 32 entries and a dead one evicts a real step.
 */
function editObject(layer, item, key, value) {
  // The tools refuse an empty label, and so does this: a label with no text
  // has no width to click, so it could not be selected again or deleted.
  if (REQUIRED[layer.kind] === key && !String(value).trim()) {
    toast('A ' + OBJECT_NOUNS[layer.kind] + ' needs some text', 'bad');
    renderSelection();
    return;
  }
  const before = JSON.parse(JSON.stringify(item));
  item[key] = value;
  if (JSON.stringify(before) === JSON.stringify(item)) return;
  const after = JSON.parse(JSON.stringify(item));
  const put = (snap) => {
    // Keys the snapshot does not have are taken off first. Most fields are
    // optional and read with a default -- a light has no `on` until someone
    // unticks Lit -- and Object.assign never deletes, so undoing the first
    // edit of such a field used up the step and left the edit in place.
    for (const k of Object.keys(item)) if (!(k in snap)) delete item[k];
    Object.assign(item, JSON.parse(JSON.stringify(snap)));
    // invalidate, not compositeAll: it rebuilds the layer and relights when
    // the thing edited was a wall, which changing a door to a window is.
    R.invalidate(layer);
    renderLayers();
    renderMapProps();
    renderSelection();
  };
  // No re-render here: the control the user is holding already shows the new
  // value, and rebuilding the panel under a text field takes the focus with
  // it. Undo and redo do rebuild, because they change values nobody typed.
  R.invalidate(layer);
  // The notes list and the region count in the Layers panel read these ops
  // too. Not emit('layers'): that rebuilds this panel and takes the focus.
  // The Map panel is another panel, and its Going section offers a box for
  // each kind of road drawn, which a road made a hedge here changes.
  renderLayers();
  renderMapProps();
  pushEntry({
    label: 'Edit ' + (OBJECT_NOUNS[layer.kind] || 'object'),
    bytes: 0,
    undo() { put(before); },
    redo() { put(after); },
  });
  markDirty(); scheduleAutosave();
}

/** "Length about 34 mi, 1.4 days" for a held path: what Campaign
 *  Cartographer calls Length Along, without drawing it a second time with
 *  the measure tool. Read along the line as drawn (R.pathCourse), so a
 *  winding river is as long as it looks and not as long as its points. */
function pathLengthLine(item) {
  const scale = app.doc.scale || {};
  const unit = scale.unit || 'units';
  const units = R.pathLength(item) / (gridStepPx(app.doc) || 64) * (scale.perCell || 1);
  const n = units >= 100 ? Math.round(units) : units >= 10 ? Math.round(units * 10) / 10 : Math.round(units * 100) / 100;
  const perDay = travelPerDay(app.doc);
  const days = perDay > 0 ? daysText(units / perDay) : '';
  const text = 'Length about ' + n + ' ' + (unit === 'hex' ? (n === 1 ? 'hex' : 'hexes') : unit)
    + (days ? ', ' + days + ' at ' + perDay + ' ' + unit + ' a day' : '') + '.';
  return el('p', { class: 'muted small', 'data-path-length': String(units), text });
}

export function renderSelection() {
  const panel = $('#panel-selection');
  const root = $('#selection-props');
  if (!panel || !root) return;
  root.innerHTML = '';
  const set = selectedObjects();
  if (set.length > 1) { renderSetSummary(panel, root, set); return; }
  const picked = selectedObject();
  const fields = picked && OBJECT_FIELDS[picked.layer.kind];
  if (!picked || !fields) {
    panel.hidden = true;
    return;
  }
  panel.hidden = false;
  const { layer, item } = picked;
  root.appendChild(el('p', { class: 'muted small',
    text: 'A ' + (OBJECT_NOUNS[layer.kind] || 'thing') + ' on ' + layer.name + '.' }));
  for (const spec of fields(item)) {
    root.appendChild(field(spec, (v) => {
      const placed = typeof item.nameAlong === 'number';
      // A light's radii are shown in map units and stored in pixels.
      editObject(layer, item, spec.key, spec.scale ? v * spec.scale : v);
      // The first move of a path's name brings up the button that hands its
      // place back. A slider at release, so rebuilding takes no focus.
      if (spec.key === 'nameAlong' && !placed) renderSelection();
    }));
  }
  if (layer.kind === 'paths') root.appendChild(pathLengthLine(item));
  if (layer.kind === 'paths' && typeof item.nameAlong === 'number') {
    root.appendChild(el('div', { class: 'tool-actions' }, [
      el('button', { class: 'btn', text: 'Name on the straightest stretch', 'data-action': 'path-name-auto',
                     title: 'Let the name find its own place again, wherever the path is reshaped to',
                     onclick: () => {
                       // Taken off rather than set: with no place stored the
                       // name looks for the straightest stretch every draw.
                       editObject(layer, item, 'nameAlong', undefined);
                       delete item.nameAlong;
                       renderSelection();
                     } }),
    ]));
  }
  if (layer.kind === 'paths' && (R.PATH_STYLES[item.style] || {}).towered) {
    root.appendChild(gateControls(layer, item));
  }
  if (NAMED[layer.kind]) {
    root.appendChild(el('div', { class: 'tool-actions' }, [
      el('button', { class: 'btn', text: 'Suggest a name\u2026', 'data-action': 'suggest-name',
                     title: 'Names made up from word parts, in a style of your choosing',
                     onclick: () => suggestName() }),
      // null, not false, for a label: el() skips a null child and would
      // try to append a false one.
      layer.kind === 'regions' ? el('button', { class: 'btn', text: 'Coat of arms\u2026',
                     'data-action': 'region-arms',
                     title: 'A shield drawn above the name, from a field, an ordinary and a charge',
                     onclick: () => regionArms() }) : null,
    ]));
    // Built as text: the blazon is made from table words, but the habit of
    // never handing a map's contents to innerHTML is worth keeping whole.
    if (layer.kind === 'regions' && item.arms) {
      root.appendChild(el('p', { class: 'muted small arms-line', 'data-arms': 'held-blazon', text: blazon(item.arms) }));
    }
  }
  root.appendChild(setButtons());
  root.appendChild(turnButtons());
  root.appendChild(el('p', { class: 'muted small',
    text: 'Drag it to move it. Ctrl+V pastes a copy at the pointer. Shift-click, or drag a box on empty map, to pick up more than one.' }));
}

/* ------------------------------------------------------------ gates */

/* A city wall's gates, a position and a shut box for each, and the buttons
 * that add and take them away. Kept out of OBJECT_FIELDS on purpose: those
 * are offered to a set, and one list of gates given to six walls at once
 * would be six walls with their gates in the same places. Every change
 * reads the wall's gates as they are now, not as they were when the panel
 * was drawn, because a slider's edit does not redraw the panel and a second
 * edit made from the stale list would quietly undo the first. */

const MAX_GATES = 8;

function gateControls(layer, item) {
  const now = () => (Array.isArray(item.gates) ? item.gates : []).map((g) => ({ ...g }));
  // An empty list is taken off rather than written, so a wall whose last
  // gate went is the same in the file as one that never had any.
  const put = (next, redraw) => {
    editObject(layer, item, 'gates', next.length ? next : undefined);
    if (redraw) renderSelection();
  };
  const wrap = el('div', { class: 'gate-controls', 'data-gates': String(now().length) });
  now().forEach((g, i) => {
    const n = i + 1;
    wrap.appendChild(field({ type: 'range', label: 'Gate ' + n + ' along the wall', min: 0, max: 1, step: 0.005,
      value: Number.isFinite(Number(g.at)) ? Number(g.at) : 0.5, percent: true, commit: true },
      (v) => put(now().map((o, k) => (k === i ? { ...o, at: v } : o)))));
    wrap.appendChild(field({ type: 'toggle', label: 'Gate ' + n + ' shut', value: !!g.shut },
      (v) => put(now().map((o, k) => {
        if (k !== i) return o;
        const out = { ...o };
        if (v) out.shut = true; else delete out.shut;
        return out;
      }))));
  });
  const buttons = [el('button', { class: 'btn', text: 'Add a gate', 'data-action': 'add-gate',
    title: 'A gatehouse in the middle of the longest stretch without one',
    onclick: () => {
      const gates = now();
      if (gates.length >= MAX_GATES) { toast('A wall can have ' + MAX_GATES + ' gates at most', 'bad'); return; }
      // The middle of the widest gap between the ends and the gates already
      // there, so a second gate does not land on the first.
      const marks = [0, ...gates.map((g) => Math.min(1, Math.max(0, Number(g.at) || 0))), 1].sort((a, b) => a - b);
      let at = 0.5, wide = -1;
      for (let k = 0; k < marks.length - 1; k++) {
        if (marks[k + 1] - marks[k] > wide) { wide = marks[k + 1] - marks[k]; at = (marks[k] + marks[k + 1]) / 2; }
      }
      put(gates.concat([{ at: Math.round(at * 1000) / 1000 }]), true);
    } })];
  now().forEach((g, i) => {
    buttons.push(el('button', { class: 'btn', text: 'Remove gate ' + (i + 1), 'data-action': 'remove-gate',
      'data-gate': String(i), onclick: () => put(now().filter((o, k) => k !== i), true) }));
  });
  wrap.appendChild(el('div', { class: 'tool-actions' }, buttons));
  return wrap;
}

function setButtons() {
  return el('div', { class: 'tool-actions' }, [
    el('button', { class: 'btn', text: 'Duplicate', title: 'Ctrl+D', 'data-action': 'duplicate',
                   onclick: () => duplicateSelection() }),
    el('button', { class: 'btn', text: 'Copy', title: 'Ctrl+C', 'data-action': 'copy',
                   onclick: () => copySelection() }),
    el('button', { class: 'btn', text: 'Delete', title: 'Delete', 'data-action': 'delete',
                   onclick: () => deleteSelection() }),
    el('button', { class: 'btn', text: 'Save as prefab…', 'data-action': 'save-prefab',
                   title: 'Keep this set in the prefabs folder, to put down on any map',
                   onclick: () => saveSelectionAsPrefab() }),
  ]);
}

/** Turning and mirroring, in a row of their own under the set buttons. The
 *  step is named because it is not always a quarter: a hex map turns by a
 *  sixth, which is what keeps its walls on the hex lines. */
function turnButtons() {
  const step = turnStep() + '\u00b0';
  // Two pairs, so the row does not wrap one button onto a line of its own.
  return el('div', {}, [
    el('div', { class: 'tool-actions' }, [
      el('button', { class: 'btn', text: 'Turn left', title: 'Shift+R: ' + step + ' anticlockwise',
                     'data-action': 'turn-left', onclick: () => turnSelection(-1) }),
      el('button', { class: 'btn', text: 'Turn right', title: 'R: ' + step + ' clockwise',
                     'data-action': 'turn-right', onclick: () => turnSelection(1) }),
    ]),
    el('div', { class: 'tool-actions' }, [
      el('button', { class: 'btn', text: 'Mirror', title: 'Swap left and right',
                     'data-action': 'mirror', onclick: () => mirrorSelection('x') }),
      el('button', { class: 'btn', text: 'Flip', title: 'Swap top and bottom',
                     'data-action': 'flip', onclick: () => mirrorSelection('y') }),
    ]),
  ]);
}

/** Several things held at once: what they are, and what can be done to all of
 *  them. Built from text nodes, as everything that names a layer is.
 *
 *  When every one of them is the same kind of thing, the fields they share
 *  are offered too, and a change goes to all of them as one step: six torches
 *  turned blue, a corridor of doors made secret, every village label set in
 *  one size. A mixed set offers none, because "the colour" of a wall, a lamp
 *  and a stamp has no single meaning. */
function renderSetSummary(panel, root, set) {
  panel.hidden = false;
  const counts = new Map();
  for (const s of set) {
    const noun = OBJECT_NOUNS[s.layer.kind] || 'thing';
    counts.set(noun, (counts.get(noun) || 0) + 1);
  }
  const parts = [...counts].map(([noun, n]) => n + ' ' + noun + (n > 1 ? plural(noun) : ''));
  root.appendChild(el('p', { class: 'muted small', 'data-selection-count': String(set.length),
    text: set.length + ' things picked up: ' + parts.join(', ') + '.' }));
  const shared = setFields(set);
  for (const spec of shared) {
    root.appendChild(field(spec, (v) => editSet(set, spec.key, spec.scale ? v * spec.scale : v)));
  }
  root.appendChild(setButtons());
  root.appendChild(turnButtons());
  root.appendChild(el('p', { class: 'muted small',
    text: (shared.length ? 'A change above goes to every one of them. ' : '')
      + 'Drag any of them to move them all; R turns the lot. Shift-click adds or removes one. To edit one of them on its own, press Escape to put the rest down and click it.' }));
}

/* What makes each thing itself is not offered for a set: a label's wording,
 * a territory's name, a note's title and text. Set to one value across six
 * things they would be six copies of one name. A stamp's turn is left to the
 * Turn buttons, which turn the set about its middle; one angle for all of
 * them would spin each on its own spot instead. */
// A path's place along its own course means nothing for another path, so it
// goes with the name.
const SET_SKIP = { labels: ['text'], regions: ['name'], notes: ['title', 'body'], objects: ['rot'],
                   paths: ['name', 'nameAlong'] };

/** The fields a set shares, shown at its primary's value and marked where the
 *  things held disagree. None for a set of more than one kind. */
function setFields(set) {
  const kind = set[0].layer.kind;
  if (!set.every((s) => s.layer.kind === kind)) return [];
  const make = OBJECT_FIELDS[kind];
  if (!make) return [];
  const skip = SET_SKIP[kind] || [];
  const all = set.map((s) => make(s.item));
  const out = [];
  all[0].forEach((spec) => {
    if (skip.includes(spec.key)) return;
    // By key, not by position: some fields are offered only to some kinds (a
    // hedge's "Blocks light" and not a river's), and a field one of the set
    // does not have is not one the set shares.
    const same = all.map((specs) => specs.find((o) => o.key === spec.key));
    if (same.some((o) => !o)) return;
    const mixed = same.some((o) => JSON.stringify(o.value) !== JSON.stringify(spec.value));
    out.push(Object.assign({}, spec, { label: spec.label + (mixed ? ' (mixed)' : '') }));
  });
  return out;
}

/** One field of every thing held, as one undo step. The same rules as
 *  editObject, applied across the lot: deep copies both ways, nothing pushed
 *  when nothing moved, keys a snapshot lacks taken off on the way back, and
 *  every layer touched rebuilt -- walls last, so the lighting is cast from
 *  where the walls are now. */
function editSet(set, key, value) {
  const steps = [];
  for (const { layer, item } of set) {
    const before = JSON.parse(JSON.stringify(item));
    item[key] = value;
    if (JSON.stringify(before) === JSON.stringify(item)) continue;
    steps.push({ layer, item, before, after: JSON.parse(JSON.stringify(item)) });
  }
  if (!steps.length) return;
  const layers = new Set(steps.map((st) => st.layer));
  const done = () => { invalidateAll(layers); renderLayers(); renderSelection(); };
  const put = (which) => {
    for (const st of steps) {
      const snap = st[which];
      for (const k of Object.keys(st.item)) if (!(k in snap)) delete st.item[k];
      Object.assign(st.item, JSON.parse(JSON.stringify(snap)));
    }
    done();
  };
  // Rebuilt at once, unlike a single edit: no field offered for a set takes
  // typing, and the "(mixed)" marks have to come off what was just evened out.
  done();
  const noun = OBJECT_NOUNS[set[0].layer.kind] || 'thing';
  pushEntry({
    label: 'Edit ' + steps.length + ' ' + noun + (steps.length > 1 ? plural(noun) : ''),
    bytes: 0,
    undo() { put('before'); },
    redo() { put('after'); },
  });
  markDirty(); scheduleAutosave();
}

function plural(noun) { return /(s|x|ch|sh)$/.test(noun) ? 'es' : 's'; }

/* ------------------------------------------------------- collapsible panels */

/* The right rail holds four panels and a map with a lot of layers pushes the
 * later ones off the bottom. Letting each one fold — and remembering that —
 * is cheaper than a resizable splitter and does the same job. */
export function initPanels() {
  const closed = new Set(app.settings.closedPanels || []);
  for (const panel of document.querySelectorAll('.rail-right .panel[id]')) {
    const head = panel.querySelector('h3');
    if (!head) continue;
    panel.classList.add('foldable');
    if (closed.has(panel.id)) panel.classList.add('is-closed');
    head.addEventListener('click', (ev) => {
      // the "+" button inside the Layers heading is not a fold handle
      if (ev.target.closest('button')) return;
      panel.classList.toggle('is-closed');
      const now = new Set(app.settings.closedPanels || []);
      panel.classList.contains('is-closed') ? now.add(panel.id) : now.delete(panel.id);
      app.settings.closedPanels = [...now];
      saveSettings();
    });
  }
}

export function initUI() {
  renderToolbar();
  renderToolOptions();
  renderAssetPicker();
  renderHistory();
  renderSelection();
  on('tool', () => {
    renderToolbar(); renderToolOptions(); renderAssetPicker(); renderSelection();
    // Re-read the folder each time the Select tool is picked up, so a prefab
    // file dropped in by hand appears without a rescan button to find.
    if (currentTool().id === 'select') loadPrefabs();
  });
  on('selection', () => {
    renderSelection();
    // The Prefabs strip's Save link follows whether anything is held.
    if (currentTool().id === 'select') renderToolOptions();
  });
  on('prefabs', () => { if (currentTool().id === 'select') renderToolOptions(); });
  // The selection can be undone away or have its layer deleted under it, so
  // the panel is rebuilt whenever either could have happened.
  on('layers', () => { renderLayers(); renderMapProps(); renderToolOptions(); renderExtensionPanels(); renderSelection(); });
  on('document', () => { renderLayers(); renderMapProps(); renderExtensionPanels(); renderHistory(); renderSelection(); });
  on('tool-registry', () => renderToolbar());
  on('panels', renderExtensionPanels);
  on('library', () => renderAssetPicker());
  $('#btn-add-layer').addEventListener('click', addLayerClicked);
  initPanels();
  loadPrefabs();
}

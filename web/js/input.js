/* Pointer and keyboard handling for the canvas.
 *
 * Space-drag and middle-drag pan from any tool, the wheel zooms about the
 * cursor, and everything else is handed to the active tool in map coordinates
 * so no tool has to know the view transform exists. */

import { app, setToolSetting, toolSetting } from './app.js';
import { snapPoint } from './doc.js';
import { paletteOpen } from './palette.js';
import * as R from './render.js';
import { TOOLS, currentTool, setTool } from './tools.js';
import { $, clamp, modalOpen } from './util.js';

const state = { drag: null, space: false, panning: null, lastPoint: null, over: false };

function pointFromEvent(ev, tool) {
  const rect = R.view.canvas.getBoundingClientRect();
  const raw = R.screenToMap(ev.clientX - rect.left, ev.clientY - rect.top);
  // Alt is the universal "ignore the grid for a moment" key; honour it here so
  // no tool has to think about snapping at all.
  if (!tool || !tool.snaps || (ev && ev.altKey) || !app.doc) return raw;
  return snapPoint(app.doc, raw, tool.snapTo || 'corner');
}

function brushRadius() {
  const tool = currentTool();
  if (!app.settings.showCursor) return 0;
  const size = toolSetting(tool.id, 'size', 0);
  if (tool.id === 'stamp') return 0;
  return size ? size / 2 : 0;
}

export function initInput() {
  const stage = $('#stage');
  const canvas = R.view.canvas;

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('pointerdown', (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    const pt = pointFromEvent(ev, currentTool());
    const wantsPan = state.space || ev.button === 1 || ev.button === 2 || app.tool === 'pan';
    if (wantsPan) {
      state.panning = { x: ev.clientX, y: ev.clientY, vx: R.view.x, vy: R.view.y };
      stage.classList.add('is-panning');
      return;
    }
    if (ev.button !== 0) return;
    state.drag = true;
    const tool = currentTool();
    if (tool.down) tool.down(pt, ev);
  });

  canvas.addEventListener('pointermove', (ev) => {
    const tool = currentTool();
    const pt = pointFromEvent(ev, tool);
    state.lastPoint = pt;

    if (state.panning) {
      R.view.x = state.panning.vx + (ev.clientX - state.panning.x);
      R.view.y = state.panning.vy + (ev.clientY - state.panning.y);
      R.requestDraw();
      return;
    }

    R.view.cursor = { x: pt.x, y: pt.y, r: brushRadius() };
    if (state.drag && tool.move) tool.move(pt, ev);
    else if (tool.move && tool.wantsHover) tool.move(pt, ev);
    else R.requestDraw();

    $('#hud-pos').textContent = `${Math.round(pt.x)}, ${Math.round(pt.y)}`;
  });

  const release = (ev) => {
    if (state.panning) { state.panning = null; stage.classList.remove('is-panning'); return; }
    if (!state.drag) return;
    state.drag = false;
    const tool = currentTool();
    if (tool.up) tool.up(pointFromEvent(ev, tool), ev);
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  canvas.addEventListener('pointerenter', () => { state.over = true; });
  canvas.addEventListener('pointerleave', () => {
    state.over = false;
    R.view.cursor = null;
    R.requestDraw();
  });

  canvas.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const factor = Math.exp(-ev.deltaY * 0.0016);
    R.zoomAt(ev.clientX - rect.left, ev.clientY - rect.top, factor);
    $('#hud-zoom').textContent = Math.round(R.view.zoom * 100) + '%';
  }, { passive: false });

  window.addEventListener('keydown', (ev) => {
    // Space over the map is the pan, even with a switch in a panel still
    // focused from the click that set it: the focus stayed on the checkbox,
    // the key went to it, and the drag that should have panned painted
    // instead -- and the release toggled the switch. A text box keeps it.
    const t = ev.target;
    if (ev.code === 'Space' && state.over && t instanceof HTMLInputElement
        && ['checkbox', 'radio', 'range', 'color', 'button'].includes(t.type)
        && !modalOpen() && !paletteOpen()) {
      ev.preventDefault();
      if (!state.space) { state.space = true; t.blur(); }
      return;
    }
    // A dropdown takes keys too: it jumps to the option you type. Without it
    // here, Delete in a label's Style menu deleted the label, and typing "w"
    // to reach Water picked up the Wall tool.
    if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement
        || ev.target instanceof HTMLSelectElement) return;
    // Nor do they belong to the map while a dialog is up: after a click on the
    // dungeon dialog's plan the focus is on the page, and a tool letter swapped
    // the tool, or Delete removed the selected wall, behind it.
    if (modalOpen()) return;
    // The command palette is the same: click its "Nothing matches" line and
    // the focus leaves its box, and Delete then took the selected stamp off
    // the map behind it, or a letter swapped the tool.
    if (paletteOpen()) return;
    if (ev.code === 'Space' && !state.space) { state.space = true; ev.preventDefault(); return; }

    const tool = currentTool();
    if (tool.key && tool.key(ev)) { ev.preventDefault(); return; }

    const size = toolSetting(tool.id, 'size', null);
    if (size != null && (ev.key === '[' || ev.key === ']')) {
      const next = clamp(ev.key === '[' ? size * 0.85 : size * 1.18, 2, 900);
      // Through setToolSetting, not into the bag: writing the bag directly
      // skips saveSettings, so a size set with [ or ] lived only in memory.
      setToolSetting(tool.id, 'size', Math.round(next));
      R.requestDraw();
      window.dispatchEvent(new CustomEvent('cartograph:tool-options'));
      return;
    }

    const shortcuts = {
      b: 'brush', e: 'erase', l: 'land', g: 'scatter', f: 'fill', r: 'shape',
      s: 'stamp', p: 'path', t: 'label', n: 'note', w: 'wall', o: 'room', x: 'hexpaint', m: 'measure', v: 'select', h: 'pan',
    };
    if (!ev.ctrlKey && !ev.metaKey && shortcuts[ev.key.toLowerCase()]) {
      // Not with the button down: the release would go to the new tool, so a
      // stroke never reached its commit and a Select drag moved things with no
      // undo entry and no dirty flag.
      if (state.drag || state.panning) { ev.preventDefault(); return; }
      setTool(shortcuts[ev.key.toLowerCase()]);
      ev.preventDefault();
    }
    if (ev.key === '0' && !ev.ctrlKey) { R.fitView(); $('#hud-zoom').textContent = Math.round(R.view.zoom * 100) + '%'; }
  });

  window.addEventListener('keyup', (ev) => {
    if (ev.code === 'Space') { state.space = false; state.panning = null; stage.classList.remove('is-panning'); }
  });

  R.view.overlay = (ctx) => {
    const tool = currentTool();
    if (tool.overlay) tool.overlay(ctx);
  };
}

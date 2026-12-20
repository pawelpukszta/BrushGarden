// Strokes: turns pointer movement over the island into steps of the brush in hand.
import * as THREE from 'three';
import { canvas, controls } from '../core/renderer.js';
import { brushSettings, editing } from '../core/state.js';
import { world } from '../world/world.js';
import { BRUSHES } from '../brushes/index.js';
import { scheduleSave } from '../persistence/save.js';
import { closeSettingsPanel } from '../ui/toolbar.js';
import { pickGround } from './picking.js';
import { brushCursor } from './brushCursor.js';
import { beginRecord, endRecord } from './undo.js';

let lastStep = null; // where the brush last stepped
let stroke = [];     // every step position of the stroke in progress

function beginStroke() {
  beginRecord(BRUSHES[editing.tool.id].masks || []);
  stroke = [];
  lastStep = null;
}

function strokeTo(position) {
  const brush = BRUSHES[editing.tool.id], settings = brushSettings[editing.tool.id];
  if (lastStep && position.distanceTo(lastStep) < brush.gap(settings)) return;
  lastStep = position.clone();
  stroke.push(lastStep);
  brush.step(position, settings);
}

function endStroke() {
  BRUSHES[editing.tool.id].end?.(stroke);
  if (stroke.length) scheduleSave();
  endRecord(stroke.length > 0);
}

/** Start listening to the pointer. Call once, after the world exists. */
export function initStrokes() {
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    closeSettingsPanel();
    const hit = pickGround(event);
    if (hit) {
      editing.painting = true;
      controls.enabled = false;
      beginStroke();
      strokeTo(hit);
      document.getElementById('hint').classList.add('gone');
    } else { // dragging the sky orbits the camera
      controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
      controls.touches.ONE = THREE.TOUCH.ROTATE;
    }
  }, { capture: true }); // before OrbitControls' own listener on the canvas: it reads these settings on the same event
  addEventListener('pointermove', (event) => {
    const hit = event.target === canvas && pickGround(event);
    brushCursor.visible = !!hit;
    if (!hit) return;
    brushCursor.position.set(hit.x, 0.06 + world.island.terrain.height(hit.x, hit.z), hit.z);
    if (editing.painting) strokeTo(hit);
  });
  addEventListener('pointerup', () => {
    if (editing.painting) endStroke();
    editing.painting = false;
    controls.enabled = true;
    controls.mouseButtons.LEFT = null;
    controls.touches.ONE = null;
  });
}

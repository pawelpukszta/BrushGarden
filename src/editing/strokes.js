// Strokes: turns pointer movement over the island into steps of the brush in hand.
import * as THREE from 'three';
import { canvas, controls } from '../core/renderer.js';
import { brushSettingsOf, editing } from '../core/state.js';
import { world } from '../world/world.js';
import { BRUSHES } from '../brushes/index.js';
import { scheduleSave } from '../persistence/save.js';
import { closeSettingsPanel } from '../ui/toolbar.js';
import { pickGround } from './picking.js';
import { brushCursor } from './brushCursor.js';
import { beginRecord, endRecord } from './undo.js';

/** @type {THREE.Vector3 | null} where the brush last stepped */
let lastStep = null;
/** @type {THREE.Vector3[]} every step position of the stroke in progress */
let stroke = [];
const HOLD_MS = 100; // how often a brush that works while held still (water digs deeper) gets its turn
let holdTimer = 0;

function beginStroke() {
  beginRecord(BRUSHES[editing.tool.id].masks || []);
  stroke = [];
  lastStep = null;
  holdTimer = setInterval(() => { if (lastStep) BRUSHES[editing.tool.id].hold?.(lastStep, brushSettingsOf(editing.tool.id)); }, HOLD_MS);
}

/** @param {THREE.Vector3} position */
function strokeTo(position) {
  const brush = BRUSHES[editing.tool.id], settings = brushSettingsOf(editing.tool.id);
  if (lastStep && position.distanceTo(lastStep) < brush.gap(settings)) return;
  lastStep = position.clone();
  stroke.push(lastStep);
  brush.step(position, settings);
}

function endStroke() {
  clearInterval(holdTimer);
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
    } else { // dragging the sky orbits the camera
      controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
      controls.touches.ONE = THREE.TOUCH.ROTATE;
    }
  }, { capture: true }); // before OrbitControls' own listener on the canvas: it reads these settings on the same event
  addEventListener('pointermove', (event) => {
    const hit = event.target === canvas && pickGround(event);
    brushCursor.visible = !!hit;
    if (!hit) return;
    brushCursor.position.set(hit.x, 0.06 + world.island.terrain.surface(hit.x, hit.z), hit.z);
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

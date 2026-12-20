// Keyboard shortcuts: Ctrl+Z undo, D day / night, [ and ] brush size.
import * as THREE from 'three';
import { brushSettings, editing } from '../core/state.js';
import { undo } from '../editing/undo.js';
import { toggleDayNight } from '../world/sky/timeOfDay.js';
import { refreshToolPanel } from './toolPanel.js';

const BRUSH_SIZE_STEP = 0.08; // of the slider's range per key press

export function initShortcuts() {
  addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    const key = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && key === 'z') { e.preventDefault(); undo(); }
    else if (key === 'd') toggleDayNight();
    else if (key === '[' || key === ']') { // the first control of every brush is its size
      const control = editing.tool.params[0], settings = brushSettings[editing.tool.id];
      settings[control.k] = THREE.MathUtils.clamp(settings[control.k] + (key === ']' ? BRUSH_SIZE_STEP : -BRUSH_SIZE_STEP) * (control.max - control.min), control.min, control.max);
      refreshToolPanel();
    }
  });
}

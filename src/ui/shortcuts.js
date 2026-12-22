// Keyboard shortcuts: Ctrl+Z undo, D day / night, [ and ] brush size.
import * as THREE from 'three';
import { brushSettingsOf, editing } from '../core/state.js';
import { undo } from '../editing/undo.js';
import { toggleDayNight } from '../world/sky/timeOfDay.js';
import { refreshToolPanel } from './toolPanel.js';

const BRUSH_SIZE_STEP = 0.08; // of the slider's range per key press

export function initShortcuts() {
  addEventListener('keydown', (event) => {
    const target = /** @type {HTMLElement} */ (event.target);
    if (target.tagName === 'INPUT' || target.closest('dialog')) return; // typing in a field, or a menu or dialog is open
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && key === 'z') { event.preventDefault(); undo(); }
    else if (key === 'd') toggleDayNight();
    else if (key === '[' || key === ']') { // the first control of every brush is its size
      const control = editing.tool.controls?.[0], settings = brushSettingsOf(editing.tool.id);
      if (control?.type !== 'slider') return;
      settings[control.key] = THREE.MathUtils.clamp(settings[control.key] + (key === ']' ? BRUSH_SIZE_STEP : -BRUSH_SIZE_STEP) * (control.max - control.min), control.min, control.max);
      refreshToolPanel();
    }
  });
}

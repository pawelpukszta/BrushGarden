// What the player has set: the environment (time, season, weather, wind, volumes), the settings of every brush,
// and which tool is in hand. Defaults come from config/tools.js; a saved garden overrides them.
import { SAVE_KEY } from '../config/island.js';
import { TOOLS } from '../config/tools.js';

/** Brush settings by tool id, e.g. brushSettings.grass.size. */
export const brushSettings = {};
/** Atmosphere and audio settings shared by the whole world. */
export const environment = {};
for (const tool of TOOLS) {
  for (const control of tool.params || []) {
    if ('v' in control) (tool.env ? environment : (brushSettings[tool.id] ??= {}))[control.k] = control.v;
  }
}

let saved = null;
try { saved = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { /* corrupt or blocked storage: start fresh */ }
if (saved?.v === 1) {
  Object.assign(environment, saved.env);
  for (const id in saved.params) if (brushSettings[id]) Object.assign(brushSettings[id], saved.params[id]);
} else saved = null;
/** The garden stored by the last session, or null on a first visit. persistence/save.js turns it back into a garden. */
export const savedGarden = saved;

/** The tool in hand and whether a stroke is being painted right now. */
export const editing = { tool: TOOLS[0], painting: false };

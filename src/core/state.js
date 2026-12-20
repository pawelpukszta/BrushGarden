// What the player has set: the environment (time, season, weather, wind, volumes), the settings of every brush,
// and which tool is in hand. Defaults come from config/tools.js; a saved garden overrides them.
import { SAVE_KEY } from '../config/island.js';
import { TOOLS } from '../config/tools.js';
import { upgradeSave } from '../persistence/saveMigration.js'; // no dependencies of its own, so safe to use this early

/** Brush settings by tool id, e.g. brushSettings.grass.size. @type {import('../types').BrushSettings} */
export const brushSettings = /** @type {any} */ ({}); // filled from TOOLS just below
/** Atmosphere and audio settings shared by the whole world. @type {import('../types').Environment} */
export const environment = /** @type {any} */ ({});
for (const tool of TOOLS) {
  for (const control of tool.controls || []) {
    if ('value' in control) (tool.editsEnvironment ? environment : (brushSettings[tool.id] ??= {}))[control.key] = control.value;
  }
}

/** @type {import('../types').SavedGarden | null} */
let saved = null;
try { saved = upgradeSave(JSON.parse(localStorage.getItem(SAVE_KEY))); } catch { /* corrupt or blocked storage: start fresh */ }
if (saved) {
  Object.assign(environment, saved.environment);
  for (const toolId in saved.brushSettings) if (brushSettings[toolId]) Object.assign(brushSettings[toolId], saved.brushSettings[toolId]);
}
/** The garden stored by the last session, or null on a first visit. persistence/save.js turns it back into a garden. */
export const savedGarden = saved;

/** The tool in hand and whether a stroke is being painted right now. */
export const editing = { tool: TOOLS[0], painting: false };

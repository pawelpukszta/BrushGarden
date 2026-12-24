// What the player has set: the environment (time, season, weather, wind, volumes), the settings of every brush,
// and which tool is in hand. Defaults come from config/tools.js; a saved garden overrides them.
import { SAVE_KEY } from '../config/island.js';
import { TOOLS } from '../config/tools.js';
import { upgradeSave } from '../persistence/saveMigration.js'; // no dependencies of its own, so safe to use this early

/** Brush settings by tool id, e.g. brushSettings.grass.size. @type {import('../types').BrushSettings} */
export const brushSettings = /** @type {any} */ ({}); // filled from TOOLS just below
/** Atmosphere and audio settings shared by the whole world. @type {import('../types').Environment} */
export const environment = /** @type {any} */ ({});
/** The same two objects, seen as plain dictionaries while they are filled in from TOOLS and from the save. @type {{ environment: Record<string, any>, brushSettings: Record<string, Record<string, any>> }} */
const defaults = /** @type {any} */ ({ environment, brushSettings });
for (const tool of TOOLS) {
  for (const control of tool.controls || []) {
    if ('value' in control) (tool.editsEnvironment ? defaults.environment : (defaults.brushSettings[tool.id] ??= {}))[control.key] = control.value;
  }
}

/**
 * The settings of one brush, by tool id. Loosely typed, for code that handles whichever brush is in hand;
 * code that knows its brush reads brushSettings.grass and the like, or gets them typed through Brush<Settings>.
 * @param {string} toolId
 * @returns {Record<string, any>}
 */
export const brushSettingsOf = (toolId) => /** @type {Record<string, any>} */ (brushSettings)[toolId];

/** The settings a tool's panel edits: the shared environment, or the brush's own. @param {import('../types').Tool} tool @returns {Record<string, any>} */
export const settingsEditedBy = (tool) => (tool.editsEnvironment ? environment : brushSettingsOf(tool.id));

/** @type {import('../types').SavedGarden | null} */
let saved = null;
try { saved = upgradeSave(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')); } catch { /* corrupt or blocked storage: start fresh */ }
if (saved) {
  Object.assign(environment, saved.environment);
  for (const [toolId, settings] of Object.entries(saved.brushSettings)) if (defaults.brushSettings[toolId]) Object.assign(defaults.brushSettings[toolId], settings);
  // a tile that has since left its brush (mushrooms, ferns among the grass): back to the brush's first choice
  for (const tool of TOOLS) {
    for (const control of tool.controls || []) {
      const settings = tool.editsEnvironment ? defaults.environment : defaults.brushSettings[tool.id];
      if (control.type === 'dots' && !(settings[control.key] < control.options.length)) settings[control.key] = control.value;
    }
  }
}
/** The garden stored by the last session, or null on a first visit. persistence/save.js turns it back into a garden. */
export const savedGarden = saved;

/** The tool in hand and whether a stroke is being painted right now. */
export const editing = { tool: TOOLS[0], painting: false };

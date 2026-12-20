// Brings a save written by an older version of the game up to the current save format (documented in save.js).
// Pure data in, data out: no imports, so core/state.js can use it while the game is still loading.

export const SAVE_VERSION = 2;

// Version 1 used abbreviated names. Version 2 renamed them; the values are unchanged.
const V1_ENVIRONMENT = { windDir: 'windDirection', sunAz: 'sunAzimuth', auto: 'dayCycle' };
/** @type {Record<string, Record<string, string>>} */
const V1_BRUSH_SETTINGS = {
  grass: { len: 'length' },
  flower: { fsize: 'flowerSize', col: 'colour' },
  plant: { psize: 'size' },
  tree: { tsize: 'size', leaf: 'leafColour', full: 'fullness' },
  rock: { rsize: 'size' },
  terrain: { str: 'strength' },
  glow: { gsize: 'size', bright: 'brightness', col: 'colour' },
  fireflies: { fsize: 'fireflySize', bright: 'brightness' },
};
const V1_LIGHT = { s: 'size', b: 'brightness', c: 'colour' };

/** A copy of `object` with the keys listed in `names` renamed; other keys are kept. @param {Record<string, any> | undefined} object @param {Record<string, string>} names */
const renameKeys = (object, names) => Object.fromEntries(Object.entries(object || {}).map(([key, value]) => [names[key] ?? key, value]));

/**
 * The save in the current format, or null when it is missing, damaged or from a newer version of the game.
 * @param {any} save whatever was found in storage
 * @returns {import('../types').SavedGarden | null}
 */
export function upgradeSave(save) {
  if (save?.v === SAVE_VERSION) return save;
  if (save?.v !== 1) return null;
  const { ff, env, params, ...rest } = save;
  return {
    ...rest,
    v: SAVE_VERSION,
    fireflies: (ff || []).map((/** @type {Record<string, any>} */ firefly) => renameKeys(firefly, V1_LIGHT)),
    glows: (save.glows || []).map((/** @type {Record<string, any>} */ glow) => renameKeys(glow, V1_LIGHT)),
    environment: renameKeys(env, V1_ENVIRONMENT),
    brushSettings: Object.fromEntries(Object.entries(/** @type {Record<string, Record<string, any>>} */ (params || {})).map(([toolId, settings]) => [toolId, renameKeys(settings, V1_BRUSH_SETTINGS[toolId] || {})])),
  };
}

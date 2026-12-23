// Brings a save written by an older version of the game up to the current save format (documented in save.js).
// Pure data in, data out: no imports, so core/state.js can use it while the game is still loading.

export const SAVE_VERSION = 3;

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

/** @param {Record<string, any>} save a version 1 save @returns {Record<string, any>} the same garden as version 2 */
function fromVersion1(save) {
  const { ff, env, params, ...rest } = save;
  return {
    ...rest,
    v: 2,
    fireflies: (ff || []).map((/** @type {Record<string, any>} */ firefly) => renameKeys(firefly, V1_LIGHT)),
    glows: (save.glows || []).map((/** @type {Record<string, any>} */ glow) => renameKeys(glow, V1_LIGHT)),
    environment: renameKeys(env, V1_ENVIRONMENT),
    brushSettings: Object.fromEntries(Object.entries(/** @type {Record<string, Record<string, any>>} */ (params || {})).map(([toolId, settings]) => [toolId, renameKeys(settings, V1_BRUSH_SETTINGS[toolId] || {})])),
  };
}

// Version 2 stored the colour of every tree and flower; version 3 stores the index of its swatch, so that a swatch can
// change later. These are the swatches version 2 saves were painted with (two sets of leaf colours were in use).
const V2_LEAF_COLOURS = [0x5c9a2e, 0x9dc03a, 0x2f7a4a, 0xd9a441, 0x6f9f24, 0xa6c62c, 0x3f7d2e, 0xd9a441];
const V2_FLOWER_COLOURS = [0xffffff, 0xf2a6c8, 0x9b7bea, 0xffd84a, 0xf0563c];
/** Red, green and blue of a colour, scaled to length 1: pines were stored darker than their swatch, so only the hue is compared. @param {number} colour */
const hue = (colour) => { const rgb = [colour >> 16 & 255, colour >> 8 & 255, colour & 255], length = Math.hypot(...rgb) || 1; return rgb.map((channel) => channel / length); };
/** Index of the swatch closest in hue to `colour`. @param {number} colour @param {number[]} swatches */
function nearestSwatch(colour, swatches) {
  const [r, g, b] = hue(colour), distances = swatches.map((swatch) => { const [sr, sg, sb] = hue(swatch); return (r - sr) ** 2 + (g - sg) ** 2 + (b - sb) ** 2; });
  return distances.indexOf(Math.min(...distances));
}

/** @param {Record<string, any>} save a version 2 save @returns {Record<string, any>} the same garden as version 3 */
function fromVersion2(save) {
  /** @param {string} model @param {number} tint the colour version 2 stored, or -1 */
  const swatchIndex = (model, tint) => (tint < 0 ? -1
    : /^(CommonTree|Pine|TwistedTree|DeadTree)_/.test(model) ? nearestSwatch(tint, V2_LEAF_COLOURS) % 4
    : model.startsWith('Flower_') ? nearestSwatch(tint, V2_FLOWER_COLOURS)
    : -1); // wispy grass carried its own green: it is the model's tint now
  return {
    ...save,
    v: 3,
    items: Object.fromEntries(Object.entries(/** @type {Record<string, any[][]>} */ (save.items || {})).map(([model, items]) =>
      [model, items.map(([x, z, rotation, scale, scaleY, tint, fullness]) => [x, z, rotation, scale, scaleY, swatchIndex(model, tint), fullness])])),
  };
}

/**
 * The save in the current format, or null when it is missing, damaged or from a newer version of the game.
 * @param {any} save whatever was found in storage
 * @returns {import('../types').SavedGarden | null}
 */
export function upgradeSave(save) {
  if (save?.v === 1) save = fromVersion1(save);
  if (save?.v === 2) save = fromVersion2(save);
  return save?.v === SAVE_VERSION ? save : null;
}

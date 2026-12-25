// Catalogue of the 3D models the brushes can place.
import { COLOURS } from './tuning.js';

/**
 * name -> { category, scale (on top of MODEL_SCALE), wind: 'grad' | 'height' | 'none', flex, shadow, evergreen, tint, late }
 * head: the colour of the cattails or ears of the game's own grass models (tools/build_own_models.py marks them).
 * tint: the colour of leaves or blades. Trees and flowers take the swatch stored with each item instead (world/garden/instancePool.js).
 * category drives what the eraser, path and water brushes are allowed to remove; 'floating' lies on the water, not on its bed.
 * wind 'grad': sway follows the base-to-tip gradient painted into the model; 'height': sway grows with height.
 */
/** @type {Record<string, import('../types').ModelDefinition>} */
export const MODELS = {};
/** @param {string[]} names @param {Partial<import('../types').ModelDefinition> & { category: import('../types').ModelCategory }} definition */
const define = (names, definition) => names.forEach((name) => (MODELS[name] = { scale: 1, wind: 'none', flex: 0, ...definition }));
/** @param {string} baseName @param {number} count */
const numbered = (baseName, count) => Array.from({ length: count }, (_, i) => `${baseName}_${i + 1}`);

define(['Grass_Common_Short', 'Grass_Common_Tall'], { category: 'grass', wind: 'grad', flex: 0.2, scale: 1.3, tint: COLOURS.grassColour });
define(['Grass_Wispy_Short', 'Grass_Wispy_Tall'], { category: 'grass', wind: 'grad', flex: 0.2, scale: 1.3, tint: COLOURS.wispyGrassColour });
define(['Grass_Reed'], { category: 'grass', wind: 'grad', flex: 0.1, scale: 1.3, tint: COLOURS.reedColour, head: COLOURS.reedHeadColour });
define(['Grass_Ears'], { category: 'grass', wind: 'grad', flex: 0.2, scale: 1.3, tint: COLOURS.earsColour, head: COLOURS.earsHeadColour });
define(['Flower_3_Single', 'Flower_3_Group'], { category: 'flower', wind: 'grad', flex: 0.12, tint: 0xffffff, late: true }); // still in bloom in autumn
define(['Flower_4_Single', 'Flower_4_Group'], { category: 'flower', wind: 'grad', flex: 0.12, tint: 0xffffff });
define(['Clover_1', 'Clover_2', 'Plant_1', 'Plant_7', 'Plant_7_Big'], { category: 'plant', wind: 'grad', flex: 0.1 });
define(['Plant_1_Big'], { category: 'plant', wind: 'grad', flex: 0.08, scale: 0.5, shadow: true });
define(['Fern_1'], { category: 'plant', wind: 'grad', flex: 0.06, scale: 0.4, shadow: true });
define(['Bush_Common', 'Bush_Common_Flowers'],
  { category: 'plant', wind: 'height', flex: 0.035, scale: 1.5, shadow: true, tint: COLOURS.bushColour });
define(['Mushroom_Common'], { category: 'plant', scale: 1.6 });
define(['Mushroom_Laetiporus'], { category: 'plant', scale: 0.9 });
define(['Mushroom_FlyAgaric', 'Mushroom_Bolete'], { category: 'plant', scale: 1.6 }); // our own (tools/build_own_models.py); only the island grows them
// our own (tools/build_own_models.py); the Water brush places them. In winter the pads turn a pale sage grey, and
// less duckweed is left, gone white (the author)
define(['Water_LilyPad'], { category: 'floating', scale: 1.5, frozen: 0xb9c9b8 });
define(['Water_Duckweed'], { category: 'floating', scale: 1.5, frozen: 0xf2f5f7, thins: 0.4 });
define(['Water_Lily_White', 'Water_Lily_Yellow'], { category: 'floating', scale: 1.5, blooms: true, frozen: 0xb9c9b8 }); // the blossom alone, set on a pad
define(numbered('CommonTree', 5), { category: 'tree', wind: 'height', flex: 0.03, scale: 1.7, shadow: true, tint: COLOURS.leaf1Colour });
define(numbered('Pine', 5), { category: 'tree', wind: 'height', flex: 0.025, scale: 1.7, shadow: true, evergreen: true, tint: COLOURS.leaf1Colour });
define(numbered('TwistedTree', 5), { category: 'tree', wind: 'height', flex: 0.02, scale: 0.85, shadow: true, tint: COLOURS.leaf1Colour });
define(numbered('DeadTree', 5), { category: 'tree', wind: 'height', flex: 0.012, scale: 0.95, shadow: true });
define(numbered('Rock_Medium', 3), { category: 'rock', scale: 0.55, shadow: true });
define([...numbered('Pebble_Round', 5), ...numbered('Pebble_Square', 6)], { category: 'stone', scale: 1.2 });
define([...numbered('RockPath_Round_Small', 3), ...numbered('RockPath_Square_Small', 3),
  'RockPath_Round_Thin', 'RockPath_Round_Wide', 'RockPath_Square_Thin', 'RockPath_Square_Wide'], { category: 'stone', scale: 1.5 });

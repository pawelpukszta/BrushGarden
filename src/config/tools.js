// The toolbar: every tool, its order, colour and the controls in its panel. The interface is generated from this.
// Names, labels and tips are keys into the language files (src/i18n/): a tool's name is its id there.

// A control is one row of a tool's panel: a slider (min, max), colour dots (options), a toggle or a button.
// `key` names the setting it edits and `value` is that setting's starting value.
// Tools with `editsEnvironment` change the shared environment (core/state.js) instead of a brush's own settings
// and do not replace the brush in hand. Tools with `action` do one thing when clicked and have no panel.
import { COLOURS } from './tuning.js';

/** @typedef {import('../types').Control} Control */
/** @typedef {import('../types').ControlLabel} ControlLabel */
/** @param {string} key @param {ControlLabel} label @param {number} min @param {number} max @param {number} value @param {'clock' | 'degrees'} [display] how the value is shown; default: percent @returns {Control} */
const slider = (key, label, min, max, value, display) => ({ type: 'slider', key, label, min, max, value, display });
/** @param {string} key @param {ControlLabel} label @param {{ colour: string, name?: import('../types').ChoiceName }[]} options @param {number} [value] @returns {Control} */
const dots = (key, label, options, value = 0) => ({ type: 'dots', key, label, options, value });
/** One tile of a dots control: its CSS colour and the key of its name. @param {string} colour @param {import('../types').ChoiceName} [name] */
const option = (colour, name) => ({ colour, name });

/** Values of the Season and Weather controls below (the index of the chosen dot). */
export const SEASON = { SPRING: 0, SUMMER: 1, AUTUMN: 2, WINTER: 3 };
export const WEATHER_TYPE = { CLEAR: 0, RAIN: 1, SNOW: 2, MIST: 3, CHANGING: 4 }; // changing: the weather comes and goes by itself

// The swatches of the tree and flower brushes; a tree or flower stores the index of its swatch. Tuned in the developer panel (COLOURS).
export const LEAF_COLOURS = [COLOURS.leaf1Colour, COLOURS.leaf2Colour, COLOURS.leaf3Colour, COLOURS.leaf4Colour];
export const FLOWER_COLOURS = [COLOURS.flower1Colour, COLOURS.flower2Colour, COLOURS.flower3Colour, COLOURS.flower4Colour, COLOURS.flower5Colour];
export const GLOW_COLOURS = [0xffb45e, 0xff8fc0, 0x7fe0ff, 0xa8ff8a];
/** @param {number[]} colours */
const swatches = (colours) => colours.map((colour) => option('#' + colour.toString(16).padStart(6, '0')));

/** How the toolbar groups its buttons (ids of TOOLS, in toolbar order); a divider is drawn between groups.
 * @type {{ name: import('../types').ToolGroupName, toolIds: import('../types').ToolId[] }[]} */
export const TOOLBAR_GROUPS = [
  { name: 'brushes', toolIds: ['grass', 'flower', 'plant', 'tree', 'rock', 'path', 'water', 'terrain'] },
  { name: 'editing', toolIds: ['eraser', 'undo'] },
  { name: 'lights', toolIds: ['glow', 'fireflies'] },
  { name: 'atmosphere', toolIds: ['wind', 'sky', 'season'] },
];

/** @type {import('../types').Tool[]} */
export const TOOLS = [
  { id: 'grass', buttonColour: '#8bbf3f', radius: (settings) => settings.size, controls: [
    slider('size', 'brush', 0.3, 2.2, 0.9), slider('length', 'length', 0, 1, 0.4), slider('density', 'density', 0.25, 1.75, 1),
    dots('kind', 'kind', [option('#8bbf3f', 'meadow'), option('#4f9a6a', 'wispy')])] },
  { id: 'flower', buttonColour: '#d9c7f2', radius: (settings) => settings.size, controls: [
    slider('size', 'brush', 0.2, 1.6, 0.6), slider('flowerSize', 'flowerSize', 0.5, 1.6, 1),
    dots('colour', 'colour', swatches(FLOWER_COLOURS))] },
  { id: 'plant', buttonColour: '#5f9f4a', radius: (settings) => 0.5 * settings.size, controls: [
    slider('size', 'size', 0.5, 1.8, 1),
    dots('kind', 'kind', [option('#4f8f3a', 'bush'), option('#f2a6c8', 'floweringBush'), option('#2f7a4a', 'fern'),
      option('#9dc03a', 'clover'), option('#6fae5a', 'leafyPlant'), option('#e8a33d', 'mushrooms')])] },
  { id: 'tree', buttonColour: '#e6a14a', radius: (settings) => 0.9 * settings.size, controls: [
    slider('size', 'size', 0.5, 1.6, 0.9),
    dots('kind', 'kind', [option('#6fae3a', 'leafyTree'), option('#2f7a4a', 'pine'), option('#8a6a4a', 'twistedTree'), option('#7a7480', 'bareTree')]),
    dots('leafColour', 'leaves', swatches(LEAF_COLOURS)),
    slider('fullness', 'fullness', 0.15, 1, 0.85)] },
  { id: 'rock', hint: 'pond', buttonColour: '#b9a9e6', radius: (settings) => 0.35 * settings.size, controls: [
    slider('size', 'size', 0.4, 1.8, 0.8)] },
  { id: 'path', buttonColour: '#7fae3f', radius: (settings) => settings.size, controls: [
    slider('size', 'width', 0.3, 1.4, 0.6),
    dots('kind', 'kind', [option('#c98f5a', 'dirt'), option('#b0a8a0', 'roundStones'), option('#8f8a9a', 'squareStones')])] },
  { id: 'water', buttonColour: '#8fd0e6', radius: (settings) => settings.size, controls: [slider('size', 'width', 0.3, 1.6, 0.8)] },
  { id: 'terrain', buttonColour: '#c9b07a', radius: (settings) => settings.size, controls: [
    slider('size', 'brush', 0.8, 3.5, 1.8), slider('strength', 'brushStrength', 0.1, 1, 0.5),
    dots('mode', 'mode', [option('#9fd06a', 'raise'), option('#8a6a4a', 'lower'), option('#cfc4f2', 'smooth')])] },
  { id: 'eraser', buttonColour: '#7fc9a8', radius: (settings) => settings.size, controls: [slider('size', 'brush', 0.3, 2.5, 1)] },
  { id: 'undo', buttonColour: '#f09a4a', action: true },
  { id: 'glow', buttonColour: '#f08a7a', radius: () => 0.4, controls: [
    slider('size', 'size', 0.5, 2, 1), slider('brightness', 'brightness', 0.3, 2, 1),
    dots('colour', 'colour', swatches(GLOW_COLOURS))] },
  { id: 'fireflies', buttonColour: '#f2d06a', radius: (settings) => settings.size, controls: [
    slider('size', 'brush', 0.4, 2.5, 1.2), slider('fireflySize', 'fireflySize', 0.4, 2, 1), slider('brightness', 'brightness', 0.3, 1.5, 1)] },
  { id: 'wind', buttonColour: '#6fb08f', editsEnvironment: true, controls: [
    slider('wind', 'strength', 0, 2, 0.5), slider('windDirection', 'direction', 0, 360, 30, 'degrees')] },
  { id: 'sky', buttonColour: '#f2c14a', editsEnvironment: true, controls: [
    slider('time', 'timeOfDay', 0, 24, 13, 'clock'), slider('sunAzimuth', 'sunDirection', 0, 360, 40, 'degrees'),
    { type: 'toggle', key: 'dayCycle', label: 'dayCycle', value: false }] },
  { id: 'season', buttonColour: '#e68a5a', editsEnvironment: true, controls: [
    dots('season', 'season', [option('#f2a6c8', 'spring'), option('#6fae3a', 'summer'), option('#e68a2e', 'autumn'), option('#dfe8f5', 'winter')], 1),
    dots('weather', 'weather', [option('#ffe08a', 'clear'), option('#6f9fd8', 'rain'), option('#ffffff', 'snow'), option('#a9b0c4', 'mist'),
      option('linear-gradient(135deg, #ffe08a 50%, #6f9fd8 50%)', 'changing')]),
    slider('intensity', 'intensity', 0.1, 1, 0.6)] },
  { id: 'menu', // no toolbar button: opened from the top bar
     buttonColour: '#7f7fd0', editsEnvironment: true, controls: [
    slider('music', 'music', 0, 1, 0.5), slider('sfx', 'sounds', 0, 1, 0.6),
    { type: 'language', label: 'language' },
    { type: 'button', key: 'photo', label: 'takePhoto' },
    { type: 'button', key: 'reset', label: 'newIsland' }] },
];

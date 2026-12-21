// The toolbar: every tool, its order, label, colour and the controls in its panel. The interface is generated from this.

// A control is one row of a tool's panel: a slider (min, max), colour dots (options), a toggle or a button.
// `key` names the setting it edits and `value` is that setting's starting value.
// Tools with `editsEnvironment` change the shared environment (core/state.js) instead of a brush's own settings
// and do not replace the brush in hand. Tools with `action` do one thing when clicked and have no panel.
/** @typedef {import('../types').Control} Control */
/** @param {string} key @param {string} label @param {number} min @param {number} max @param {number} value @param {'clock' | 'degrees'} [display] how the value is shown; default: percent @returns {Control} */
const slider = (key, label, min, max, value, display) => ({ type: 'slider', key, label, min, max, value, display });
/** @param {string} key @param {string} label @param {{ colour: string, title?: string }[]} options @param {number} [value] @returns {Control} */
const dots = (key, label, options, value = 0) => ({ type: 'dots', key, label, options, value });
/** One dot of a dots control: its CSS colour and the name shown on hover. @param {string} colour @param {string} [title] */
const option = (colour, title) => ({ colour, title });

/** Values of the Season and Weather controls below (the index of the chosen dot). */
export const SEASON = { SPRING: 0, SUMMER: 1, AUTUMN: 2, WINTER: 3 };
export const WEATHER_TYPE = { CLEAR: 0, RAIN: 1, SNOW: 2, MIST: 3, CHANGING: 4 }; // changing: the weather comes and goes by itself

export const LEAF_COLOURS = [0x5c9a2e, 0x9dc03a, 0x2f7a4a, 0xd9a441];
export const FLOWER_COLOURS = [0xffffff, 0xf2a6c8, 0x9b7bea, 0xffd84a, 0xf0563c];
export const GLOW_COLOURS = [0xffb45e, 0xff8fc0, 0x7fe0ff, 0xa8ff8a];
/** @param {number[]} colours */
const swatches = (colours) => colours.map((colour) => option('#' + colour.toString(16).padStart(6, '0')));

/** How the toolbar groups its buttons (ids of TOOLS, in toolbar order); a divider is drawn between groups. */
export const TOOLBAR_GROUPS = [
  { label: 'Brushes', toolIds: ['grass', 'flower', 'plant', 'tree', 'rock', 'path', 'water', 'terrain'] },
  { label: 'Editing', toolIds: ['eraser', 'undo'] },
  { label: 'Lights', toolIds: ['glow', 'fireflies'] },
  { label: 'Atmosphere', toolIds: ['wind', 'sky', 'season'] },
];

/** @type {import('../types').Tool[]} */
export const TOOLS = [
  { id: 'grass', label: 'Grass', buttonColour: '#8bbf3f', radius: (settings) => settings.size, controls: [
    slider('size', 'Brush', 0.3, 2.2, 0.9), slider('length', 'Length', 0, 1, 0.4), slider('density', 'Density', 0.25, 1.75, 1),
    dots('kind', 'Kind', [option('#8bbf3f', 'Meadow'), option('#4f9a6a', 'Wispy')])] },
  { id: 'flower', label: 'Flowers', buttonColour: '#d9c7f2', radius: (settings) => settings.size, controls: [
    slider('size', 'Brush', 0.2, 1.6, 0.6), slider('flowerSize', 'Flower size', 0.5, 1.6, 1),
    dots('colour', 'Colour', swatches(FLOWER_COLOURS))] },
  { id: 'plant', label: 'Bushes & plants', buttonColour: '#5f9f4a', radius: (settings) => 0.5 * settings.size, controls: [
    slider('size', 'Size', 0.5, 1.8, 1),
    dots('kind', 'Kind', [option('#4f8f3a', 'Bush'), option('#f2a6c8', 'Flowering bush'), option('#2f7a4a', 'Fern'),
      option('#9dc03a', 'Clover'), option('#6fae5a', 'Leafy plant'), option('#e8a33d', 'Mushrooms')])] },
  { id: 'tree', label: 'Trees', buttonColour: '#e6a14a', radius: (settings) => 0.9 * settings.size, controls: [
    slider('size', 'Size', 0.5, 1.6, 0.9),
    dots('kind', 'Kind', [option('#6fae3a', 'Leafy tree'), option('#2f7a4a', 'Pine'), option('#8a6a4a', 'Twisted tree'), option('#7a7480', 'Bare tree')]),
    dots('leafColour', 'Leaves', swatches(LEAF_COLOURS)),
    slider('fullness', 'Fullness', 0.15, 1, 0.85)] },
  { id: 'rock', label: 'Rocks', hint: 'Close a loop of rocks to make a pond.', buttonColour: '#b9a9e6', radius: (settings) => 0.35 * settings.size, controls: [
    slider('size', 'Size', 0.4, 1.8, 0.8)] },
  { id: 'path', label: 'Path', buttonColour: '#7fae3f', radius: (settings) => settings.size, controls: [
    slider('size', 'Width', 0.3, 1.4, 0.6),
    dots('kind', 'Kind', [option('#c98f5a', 'Dirt'), option('#b0a8a0', 'Round stones'), option('#8f8a9a', 'Square stones')])] },
  { id: 'water', label: 'Water', buttonColour: '#8fd0e6', radius: (settings) => settings.size, controls: [slider('size', 'Width', 0.3, 1.6, 0.8)] },
  { id: 'terrain', label: 'Terrain', buttonColour: '#c9b07a', radius: (settings) => settings.size, controls: [
    slider('size', 'Brush', 0.8, 3.5, 1.8), slider('strength', 'Strength', 0.1, 1, 0.5),
    dots('mode', 'Mode', [option('#9fd06a', 'Raise'), option('#8a6a4a', 'Lower'), option('#cfc4f2', 'Smooth')])] },
  { id: 'eraser', label: 'Eraser', buttonColour: '#7fc9a8', radius: (settings) => settings.size, controls: [slider('size', 'Size', 0.3, 2.5, 1)] },
  { id: 'undo', label: 'Undo (Ctrl+Z)', buttonColour: '#f09a4a', action: true },
  { id: 'glow', label: 'Glow light', buttonColour: '#f08a7a', radius: () => 0.4, controls: [
    slider('size', 'Size', 0.5, 2, 1), slider('brightness', 'Brightness', 0.3, 2, 1),
    dots('colour', 'Colour', swatches(GLOW_COLOURS))] },
  { id: 'fireflies', label: 'Fireflies', buttonColour: '#f2d06a', radius: (settings) => settings.size, controls: [
    slider('size', 'Brush', 0.4, 2.5, 1.2), slider('fireflySize', 'Size', 0.4, 2, 1), slider('brightness', 'Brightness', 0.3, 1.5, 1)] },
  { id: 'wind', label: 'Wind', buttonColour: '#6fb08f', editsEnvironment: true, controls: [
    slider('wind', 'Strength', 0, 2, 0.5), slider('windDirection', 'Direction', 0, 360, 30, 'degrees')] },
  { id: 'sky', label: 'Sky & light', buttonColour: '#f2c14a', editsEnvironment: true, controls: [
    slider('time', 'Time of day', 0, 24, 13, 'clock'), slider('sunAzimuth', 'Sun direction', 0, 360, 40, 'degrees'),
    { type: 'toggle', key: 'dayCycle', label: 'Day cycle', value: false }] },
  { id: 'season', label: 'Season & weather', buttonColour: '#e68a5a', editsEnvironment: true, controls: [
    dots('season', 'Season', [option('#f2a6c8', 'Spring'), option('#6fae3a', 'Summer'), option('#e68a2e', 'Autumn'), option('#dfe8f5', 'Winter')], 1),
    dots('weather', 'Weather', [option('#ffe08a', 'Clear'), option('#6f9fd8', 'Rain'), option('#ffffff', 'Snow'), option('#a9b0c4', 'Mist'),
      option('linear-gradient(135deg, #ffe08a 50%, #6f9fd8 50%)', 'Changing')]),
    slider('intensity', 'Intensity', 0.1, 1, 0.6)] },
  { id: 'menu', label: 'Settings', // no toolbar button: opened from the top bar
     buttonColour: '#7f7fd0', editsEnvironment: true, controls: [
    slider('music', 'Music', 0, 1, 0.5), slider('sfx', 'Sounds', 0, 1, 0.6),
    { type: 'button', key: 'photo', label: 'Take a photo' },
    { type: 'button', key: 'reset', label: 'New island' }] },
];

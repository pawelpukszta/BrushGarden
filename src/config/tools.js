// The toolbar: every tool, its order, label, colour and the controls in its panel. The interface is generated from this.

// Param kinds: slider (min/max/v), dots (opts/v), toggle (v), button (act).
// `env: true` tools edit the shared environment state instead of brush params
// and do not replace the active brush.
const S = (k, label, min, max, v) => ({ type: 'slider', k, label, min, max, v });
const D = (k, label, opts, v = 0) => ({ type: 'dots', k, label, opts, v });

export const LEAF_COLOURS = [0x5c9a2e, 0x9dc03a, 0x2f7a4a, 0xd9a441];
export const FLOWER_COLOURS = [0xffffff, 0xf2a6c8, 0x9b7bea, 0xffd84a, 0xf0563c];
export const GLOW_COLOURS = [0xffb45e, 0xff8fc0, 0x7fe0ff, 0xa8ff8a];
const hex = (n) => '#' + n.toString(16).padStart(6, '0');

export const TOOLS = [
  { id: 'grass', label: 'Grass', hue: '#8bbf3f', radius: (p) => p.size, params: [
    S('size', 'Brush', 0.3, 2.2, 0.9), S('len', 'Length', 0, 1, 0.4),
    D('kind', 'Kind', [{ c: '#8bbf3f', t: 'Meadow' }, { c: '#4f9a6a', t: 'Wispy' }])] },
  { id: 'flower', label: 'Flowers', hue: '#d9c7f2', radius: (p) => p.size, params: [
    S('size', 'Brush', 0.2, 1.6, 0.6), S('fsize', 'Flower size', 0.5, 1.6, 1),
    D('col', 'Colour', FLOWER_COLOURS.map((c) => ({ c: hex(c) })))] },
  { id: 'plant', label: 'Bushes & plants', hue: '#5f9f4a', radius: (p) => 0.5 * p.psize, params: [
    S('psize', 'Size', 0.5, 1.8, 1),
    D('kind', 'Kind', [{ c: '#4f8f3a', t: 'Bush' }, { c: '#f2a6c8', t: 'Flowering bush' }, { c: '#2f7a4a', t: 'Fern' },
      { c: '#9dc03a', t: 'Clover' }, { c: '#6fae5a', t: 'Leafy plant' }, { c: '#e8a33d', t: 'Mushrooms' }])] },
  { id: 'tree', label: 'Trees', hue: '#e6a14a', radius: (p) => 0.9 * p.tsize, params: [
    S('tsize', 'Size', 0.5, 1.6, 0.9),
    D('kind', 'Kind', [{ c: '#6fae3a', t: 'Leafy tree' }, { c: '#2f7a4a', t: 'Pine' }, { c: '#8a6a4a', t: 'Twisted tree' }, { c: '#7a7480', t: 'Bare tree' }]),
    D('leaf', 'Leaves', LEAF_COLOURS.map((c) => ({ c: hex(c) }))),
    S('full', 'Fullness', 0.15, 1, 0.85)] },
  { id: 'rock', label: 'Rocks (close a loop to make a pond)', hue: '#b9a9e6', radius: (p) => 0.35 * p.rsize, params: [
    S('rsize', 'Size', 0.4, 1.8, 0.8)] },
  { id: 'path', label: 'Path', hue: '#7fae3f', radius: (p) => p.size, params: [
    S('size', 'Width', 0.3, 1.4, 0.6),
    D('kind', 'Kind', [{ c: '#c98f5a', t: 'Dirt' }, { c: '#b0a8a0', t: 'Round stones' }, { c: '#8f8a9a', t: 'Square stones' }])] },
  { id: 'water', label: 'Water', hue: '#8fd0e6', radius: (p) => p.size, params: [S('size', 'Width', 0.3, 1.6, 0.8)] },
  { id: 'terrain', label: 'Terrain', hue: '#c9b07a', radius: (p) => p.size, params: [
    S('size', 'Brush', 0.8, 3.5, 1.8), S('str', 'Strength', 0.1, 1, 0.5),
    D('mode', 'Mode', [{ c: '#9fd06a', t: 'Raise' }, { c: '#8a6a4a', t: 'Lower' }, { c: '#cfc4f2', t: 'Smooth' }])] },
  { id: 'eraser', label: 'Eraser', hue: '#7fc9a8', radius: (p) => p.size, params: [S('size', 'Size', 0.3, 2.5, 1)] },
  { id: 'undo', label: 'Undo (Ctrl+Z)', hue: '#f09a4a', action: true },
  { id: 'glow', label: 'Glow light', hue: '#f08a7a', radius: () => 0.4, params: [
    S('gsize', 'Size', 0.5, 2, 1), S('bright', 'Brightness', 0.3, 2, 1),
    D('col', 'Colour', GLOW_COLOURS.map((c) => ({ c: hex(c) })))] },
  { id: 'fireflies', label: 'Fireflies', hue: '#f2d06a', radius: (p) => p.size, params: [
    S('size', 'Brush', 0.4, 2.5, 1.2), S('fsize', 'Size', 0.4, 2, 1), S('bright', 'Brightness', 0.3, 1.5, 1)] },
  { id: 'wind', label: 'Wind', hue: '#6fb08f', env: true, params: [
    S('wind', 'Strength', 0, 2, 0.5), S('windDir', 'Direction', 0, 360, 30)] },
  { id: 'sky', label: 'Sky & light', hue: '#f2c14a', env: true, params: [
    S('time', 'Time of day', 0, 24, 13), S('sunAz', 'Sun direction', 0, 360, 40),
    { type: 'toggle', k: 'auto', label: 'Day cycle', v: false }] },
  { id: 'season', label: 'Season & weather', hue: '#e68a5a', env: true, params: [
    D('season', 'Season', [{ c: '#f2a6c8', t: 'Spring' }, { c: '#6fae3a', t: 'Summer' }, { c: '#e68a2e', t: 'Autumn' }, { c: '#dfe8f5', t: 'Winter' }], 1),
    D('weather', 'Weather', [{ c: '#ffe08a', t: 'Clear' }, { c: '#6f9fd8', t: 'Rain' }, { c: '#ffffff', t: 'Snow' }, { c: '#a9b0c4', t: 'Mist' },
      { c: 'linear-gradient(135deg, #ffe08a 50%, #6f9fd8 50%)', t: 'Changing' }]),
    S('intensity', 'Intensity', 0.1, 1, 0.6)] },
  { id: 'daynight', label: 'Day / night (D)', hue: '#4a4f9a', action: true },
  { id: 'menu', label: 'Island', hue: '#7f7fd0', env: true, params: [
    S('music', 'Music', 0, 1, 0.5), S('sfx', 'Sounds', 0, 1, 0.6),
    { type: 'button', k: 'photo', label: 'Take a photo' },
    { type: 'button', k: 'reset', label: 'New island' }] },
];

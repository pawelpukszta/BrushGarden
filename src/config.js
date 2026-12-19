// Static game data: world sizes, model definitions and tool definitions.
// Everything tweakable lives here so brushes can be rebalanced without touching logic.

// Island size: small, medium or large, chosen with "New island". It is read once, here: everything that depends on the
// radius is built at load, so a new size takes effect through a page reload (main.js), not by rebuilding the world in place.
export const SIZE_KEY = 'brush-garden-size', ISLAND_SIZES = [7, 9, 12];
let size = null;
try { size = localStorage.getItem(SIZE_KEY); } catch { /* blocked storage: medium */ }
export const ISLAND_SIZE = size !== null && ISLAND_SIZES[+size] ? +size : 1;
export const ISLAND_R = ISLAND_SIZES[ISLAND_SIZE]; // nominal island radius in world units
export const ISLAND_K = ISLAND_R / 9;              // scale for anything laid out for the medium island
export const MASK_HALF = ISLAND_R + 2;             // paint masks cover [-MASK_HALF, MASK_HALF] on X and Z
export const MASK_RES = 512;
export const MODEL_SCALE = 0.3;    // raw pack is in metres; the island is a miniature
export const TRI_BUDGET = 2_500_000; // hard cap on painted triangles (60 fps guard)
export const MAX_GLOWS = 6;        // pooled point lights; never changes at runtime (no shader recompiles)
export const MAX_FIREFLIES = 1500;
export const SAVE_KEY = 'brush-garden-v1';

// Pointer trail (src/breeze.js): the cursor presses the plants under it down; they rise again slowly.
// Tunable live in the developer panel. Each entry: [default, min, max, what it does]
export const BREEZE_TUNING = {
  radius: [1.29, 0.3, 3, 'Size of the pressed area around the cursor (world units).'],
  strength: [3.75, 0, 8, 'How far plants lean. Around 5 lays grass almost flat; trees get a fraction through their stiffness.'],
  idle: [0.8, 0, 1, 'Press under a cursor that is not moving. 0 = only movement flattens the grass.'],
  speed: [0.6, 0, 3, 'Extra press per unit of cursor speed: fast sweeps flatten more.'],
  along: [0.8, 0, 1, '0 = blades fall away from the cursor, 1 = they fall in the direction it moves.'],
  bend: [0.55, 0, 1, '1 = a leaning blade keeps its length and lies down, 0 = it only slides sideways.'],
  jitter: [2.61, 0, 3, 'Per-blade spread of the fall direction (radians). 0 = all lean in unison like a comb.'],
  flutter: [0.31, 0, 1, 'Fast shiver of the tips while they are pressed.'],
  attack: [8.9, 1, 60, 'How fast grass goes down under the cursor (per second).'],
  release: [5.32, 0.1, 8, 'How fast grass stands back up. Low = a long visible trail behind the cursor.'],
  treeAttack: [20, 0.3, 40, 'How fast trees and bushes lean. Low = they ease into the motion.'],
  treeRelease: [1.2, 0.1, 8, 'How fast trees and bushes straighten again.'],
};
export const BREEZE = Object.fromEntries(Object.entries(BREEZE_TUNING).map(([k, v]) => [k, v[0]]));

// Waterfalls (src/waterfall.js). Same format as BREEZE_TUNING, tunable live in the developer panel.
export const FALL_TUNING = {
  height: [14.43, 2, 16, 'How far the water falls before it fades into the clouds (world units).'],
  reach: [3, 0.2, 5, 'How far the sheet arcs out from the rim on the way down.'],
  speed: [1.39, 0.2, 3, 'Speed of the streaks, droplets and mist.'],
  breakup: [0.84, 0, 1.5, 'How early the sheet tears into strands. 0 = a solid curtain almost to the bottom.'],
  foam: [1.5, 0, 2.5, 'Amount of white: lip, sheet edges and streaks.'],
  mist: [2, 0, 3, 'Opacity of the mist puffs around the lower half of the fall.'],
};
export const FALL = Object.fromEntries(Object.entries(FALL_TUNING).map(([k, v]) => [k, v[0]]));

// Frozen waterfalls (waterfall.js): the icicles that replace the falling sheet in winter.
export const ICE_TUNING = {
  length: [5, 1, 14, 'Length of the longest icicles (world units). Capped by the waterfall height.'],
  thickness: [0.27, 0.1, 0.8, 'Width of one icicle at its root (world units).'],
  shelf: [0.2, 0, 1, 'Height of the solid ice shelf along the lip (world units).'],
};
export const ICE = Object.fromEntries(Object.entries(ICE_TUNING).map(([k, v]) => [k, v[0]]));

// Light shafts (main.js): at dawn and dusk the glow around the low sun is smeared along rays from it.
export const SHAFT_TUNING = {
  strength: [1, 0, 3, 'Brightness of the shafts. 0 = off.'],
  length: [0.9, 0.2, 1.5, 'How far the rays reach, as a fraction of the way from a pixel to the sun.'],
  threshold: [1, 0.3, 3, 'Only sky brighter than this throws shafts. Lower = wider, hazier glow; higher = only the sun itself.'],
  decay: [0.95, 0.8, 1, 'How quickly a ray fades with distance from the pixel. 1 = no fading.'],
};
export const SHAFT = Object.fromEntries(Object.entries(SHAFT_TUNING).map(([k, v]) => [k, v[0]]));

// Tilt-shift (main.js): blur at the top and bottom of the screen so the island reads as a miniature.
export const TILT_TUNING = {
  blur: [0.98, 0, 3, 'Blur radius at the very top and bottom, in percent of the screen height. 0 = off.'],
  focus: [0.5, 0.2, 0.8, 'Height of the sharp band on screen: 0.5 = the middle, where the camera looks.'],
  band: [0.05, 0, 0.4, 'Half-height of the band that stays fully sharp, as a fraction of the screen.'],
  falloff: [0.6, 0.05, 1, 'How gradually the blur grows outside the sharp band.'],
};
export const TILT = Object.fromEntries(Object.entries(TILT_TUNING).map(([k, v]) => [k, v[0]]));

// Travelling wind (materials.js): gusts roll across the island as waves, read from a scrolling noise map.
export const WIND_TUNING = {
  gust: [0.5, 0, 1, '0 = every plant leans the same steady amount, 1 = calm patches and strong gust fronts.'],
  size: [4.14, 1, 8, 'Length of one gust along the wind (world units).'],
  stretch: [1.06, 1, 5, 'How much wider than long a gust front is. 1 = round blobs, higher = long wave fronts.'],
  speed: [0.65, 0, 6, 'How fast gusts travel at wind strength 1 (world units per second).'],
  sway: [0.56, 0, 1.5, 'Each plant\'s own back-and-forth sway on top of the gusts.'],
};
export const WIND = Object.fromEntries(Object.entries(WIND_TUNING).map(([k, v]) => [k, v[0]]));

// Wind streaks (fx.js): thin white ribbons that drift across the island along the wind. Defaults tuned by the author.
export const STREAK_TUNING = {
  threshold: [0, -0.5, 2, 'Wind strength at which the streaks start to appear (the Wind slider goes from 0 to 2). Below 0 = even in still air.'],
  amount: [0.18, 0, 1, 'Share of the 12 pooled ribbons that are in the air at once.'],
  length: [5.83, 1, 12, 'Length of one ribbon (world units).'],
  speed: [1.94, 1, 20, 'How fast a ribbon travels (world units per second).'],
  width: [0.087, 0.01, 0.3, 'Half-width of a ribbon at its middle (world units).'],
  opacity: [0.19, 0, 1, 'How visible the ribbons are. 0 = off.'],
  height: [4.09, 0.5, 8, 'How high above the ground the highest ribbons fly (world units).'],
};
export const STREAK = Object.fromEntries(Object.entries(STREAK_TUNING).map(([k, v]) => [k, v[0]]));

// Living weather (sky.js): with Weather set to "Changing", rain (snow in winter) and mist come and go by themselves.
export const WEATHER_TUNING = {
  pace: [1, 0.2, 10, 'How fast the weather changes. At 1 a full swing from dry to wet and back takes about 3 minutes.'],
  wet: [0.35, 0, 1, 'How readily it rains or snows: 0 = never, 0.35 = roughly a quarter of the time.'],
  mist: [0.25, 0, 0.5, 'How readily mist forms in the dry spells. 0 = never.'],
};
export const WEATHER = Object.fromEntries(Object.entries(WEATHER_TUNING).map(([k, v]) => [k, v[0]]));

// Thunderstorms (sky.js, audio.js): in heavy rain, lightning lights one side of the island and thunder follows. Defaults tuned by the author.
export const STORM_TUNING = {
  from: [0.7, 0.1, 1, 'Rain intensity from which lightning starts (the Intensity slider goes from 0.1 to 1).'],
  gap: [26.6, 3, 60, 'Average seconds between two lightning flashes.'],
  flash: [1.8, 0, 3, 'Brightness of a flash: the light from the side of the strike and the glow of the sky. 0 = thunder only. Always off when the system asks for reduced motion.'],
  thunder: [0.8, 0, 1.5, 'Loudness of the thunder. 0 = silent lightning.'],
};
export const STORM = Object.fromEntries(Object.entries(STORM_TUNING).map(([k, v]) => [k, v[0]]));

// Glow lights (sky.js): a light that is placed, erased, recycled or lent to the preview fades instead of popping.
export const GLOW_TUNING = {
  fade: [0.5, 0, 3, 'Seconds a glow light takes to fade out or in. With six lights placed, the oldest fades out first and only then the new one fades in. 0 = instant.'],
};
export const GLOW = Object.fromEntries(Object.entries(GLOW_TUNING).map(([k, v]) => [k, v[0]]));

// Tracks in snow (breeze.js): while there is snow on the ground the cursor presses a track into it.
export const SNOW_TUNING = {
  width: [1, 0.2, 1, 'Track width as a fraction of the pointer trail radius.'],
  depth: [1, 0, 1, 'How strongly a track shows: packed, shadowed snow and flattened grass. 0 = no tracks.'],
  fill: [20, 3, 120, 'Seconds until a fresh track has filled in with snow again.'],
  caps: [1, 0, 1.5, 'How much extra snow sits on whatever faces the sky: rock tops, branches, leaf clumps, grass tips. 0 = an even dusting.'],
  drifts: [1, 0, 2.5, 'Height of the snowdrifts: open mounds and the ones blown against trees, bushes and rocks. 0 = none.'],
};
export const SNOW = Object.fromEntries(Object.entries(SNOW_TUNING).map(([k, v]) => [k, v[0]]));

// name -> { cat, s (extra scale), wind: 'grad' | 'height' | 'none', flex, shadow, evergreen, tint, late }
// cat drives what the eraser / path / water brushes are allowed to remove.
export const MODELS = {};
const def = (names, o) => names.forEach((n) => (MODELS[n] = { s: 1, wind: 'none', flex: 0, ...o }));
const seq = (base, n) => Array.from({ length: n }, (_, i) => `${base}_${i + 1}`);

def(['Grass_Common_Short', 'Grass_Common_Tall', 'Grass_Wispy_Short', 'Grass_Wispy_Tall'],
  { cat: 'grass', wind: 'grad', flex: 0.2, s: 1.3, tint: 0x7cc436 });
def(['Flower_3_Single', 'Flower_3_Group'], { cat: 'flower', wind: 'grad', flex: 0.12, s: 1.0, tint: 0xffffff, late: true }); // still in bloom in autumn
def(['Flower_4_Single', 'Flower_4_Group'], { cat: 'flower', wind: 'grad', flex: 0.12, s: 1.0, tint: 0xffffff });
def(['Clover_1', 'Clover_2', 'Plant_1', 'Plant_7', 'Plant_7_Big'], { cat: 'plant', wind: 'grad', flex: 0.1 });
def(['Plant_1_Big'], { cat: 'plant', wind: 'grad', flex: 0.08, s: 0.5, shadow: true });
def(['Fern_1'], { cat: 'plant', wind: 'grad', flex: 0.06, s: 0.4, shadow: true });
def(['Bush_Common', 'Bush_Common_Flowers'],
  { cat: 'plant', wind: 'height', flex: 0.035, s: 1.5, shadow: true, tint: 0x4f8f3a });
def(['Mushroom_Common'], { cat: 'plant', s: 1.6 });
def(['Mushroom_Laetiporus'], { cat: 'plant', s: 0.9 });
def(seq('CommonTree', 5), { cat: 'tree', wind: 'height', flex: 0.03, s: 1.7, shadow: true, tint: 0x5c9a2e });
def(seq('Pine', 5), { cat: 'tree', wind: 'height', flex: 0.025, s: 1.7, shadow: true, evergreen: true, tint: 0x3f7f45 });
def(seq('TwistedTree', 5), { cat: 'tree', wind: 'height', flex: 0.02, s: 0.85, shadow: true, tint: 0x5c9a2e });
def(seq('DeadTree', 5), { cat: 'tree', wind: 'height', flex: 0.012, s: 0.95, shadow: true });
def(seq('Rock_Medium', 3), { cat: 'rock', s: 0.55, shadow: true });
def([...seq('Pebble_Round', 5), ...seq('Pebble_Square', 6)], { cat: 'stone', s: 1.2 });
def([...seq('RockPath_Round_Small', 3), ...seq('RockPath_Square_Small', 3),
  'RockPath_Round_Thin', 'RockPath_Round_Wide', 'RockPath_Square_Thin', 'RockPath_Square_Wide'], { cat: 'stone', s: 1.5 });

// ---- tools -----------------------------------------------------------------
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

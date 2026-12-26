// Values tuned by eye in the developer panel (src/dev/devPanel.js). Each entry: [default, min, max, what it does, step?].
// Without a step a slider moves freely; a step of 1 makes it a switch or a choice.
// An entry whose name ends in "Colour" is a colour (0xRRGGBB): the panel shows a colour picker for it, min and max are not used.
// The game reads the plain objects (TRAIL, FALL, ...); the *_TUNING tables only describe the sliders.

/**
 * The plain object the game reads: every entry of a tuning table at its default value.
 * @template {string} Name
 * @param {Record<Name, (string | number)[]>} table each entry: [default, min, max, note, step?]
 * @returns {Record<Name, number>}
 */
const defaultsOf = (table) => /** @type {any} */ (Object.fromEntries(Object.entries(table).map(([name, entry]) => [name, entry[0]])));

// Pointer trail (world/effects/pointerTrail.js): the cursor presses the plants under it down; they rise again slowly.
export const TRAIL_TUNING = {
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
export const TRAIL = defaultsOf(TRAIL_TUNING);

// Waterfalls (world/effects/waterfalls.js). Same format as TRAIL_TUNING, tunable live in the developer panel.
export const FALL_TUNING = {
  height: [14.43, 2, 16, 'How far the water falls before it fades into the clouds (world units).'],
  reach: [3, 0.2, 5, 'How far the sheet arcs out from the rim on the way down.'],
  speed: [1.39, 0.2, 3, 'Speed of the streaks, droplets and mist.'],
  breakup: [0.84, 0, 1.5, 'How early the sheet tears into strands. 0 = a solid curtain almost to the bottom.'],
  foam: [1.5, 0, 2.5, 'Amount of white: lip, sheet edges and streaks.'],
  mist: [2, 0, 3, 'Opacity of the mist puffs around the lower half of the fall.'],
};
export const FALL = defaultsOf(FALL_TUNING);

// Frozen waterfalls (world/effects/waterfalls.js): the icicles that replace the falling sheet in winter.
export const ICE_TUNING = {
  length: [5, 1, 14, 'Length of the longest icicles (world units). Capped by the waterfall height.'],
  thickness: [0.27, 0.1, 0.8, 'Width of one icicle at its root (world units).'],
  shelf: [0.2, 0, 1, 'Height of the solid ice shelf along the lip (world units).'],
};
export const ICE = defaultsOf(ICE_TUNING);

// Light shafts (core/postprocessing.js): at dawn and dusk the glow around the low sun is smeared along rays from it.
export const SHAFT_TUNING = {
  strength: [1, 0, 3, 'Brightness of the shafts. 0 = off.'],
  length: [0.9, 0.2, 1.5, 'How far the rays reach, as a fraction of the way from a pixel to the sun.'],
  threshold: [1, 0.3, 3, 'Only sky brighter than this throws shafts. Lower = wider, hazier glow; higher = only the sun itself.'],
  decay: [0.95, 0.8, 1, 'How quickly a ray fades with distance from the pixel. 1 = no fading.'],
};
export const SHAFT = defaultsOf(SHAFT_TUNING);

// Tilt-shift (core/postprocessing.js): blur at the top and bottom of the screen so the island reads as a miniature.
export const TILT_TUNING = {
  blur: [0.98, 0, 3, 'Blur radius at the very top and bottom, in percent of the screen height. 0 = off.'],
  focus: [0.5, 0.2, 0.8, 'Height of the sharp band on screen: 0.5 = the middle, where the camera looks.'],
  band: [0.05, 0, 0.4, 'Half-height of the band that stays fully sharp, as a fraction of the screen.'],
  falloff: [0.6, 0.05, 1, 'How gradually the blur grows outside the sharp band.'],
};
export const TILT = defaultsOf(TILT_TUNING);

// Travelling wind (world/garden/foliageMaterial.js): gusts roll across the island as waves, read from a scrolling noise map.
export const WIND_TUNING = {
  gust: [0.5, 0, 1, '0 = every plant leans the same steady amount, 1 = calm patches and strong gust fronts.'],
  size: [4.14, 1, 8, 'Length of one gust along the wind (world units).'],
  stretch: [1.06, 1, 5, 'How much wider than long a gust front is. 1 = round blobs, higher = long wave fronts.'],
  speed: [0.65, 0, 6, 'How fast gusts travel at wind strength 1 (world units per second).'],
  sway: [0.56, 0, 1.5, 'Each plant\'s own back-and-forth sway on top of the gusts.'],
};
export const WIND = defaultsOf(WIND_TUNING);

// Wind streaks (world/effects/particles.js): thin white ribbons that drift across the island along the wind. Defaults tuned by the author.
export const STREAK_TUNING = {
  threshold: [0, -0.5, 2, 'Wind strength at which the streaks start to appear (the Wind slider goes from 0 to 2). Below 0 = even in still air.'],
  amount: [0.18, 0, 1, 'Share of the 12 pooled ribbons that are in the air at once.'],
  length: [5.83, 1, 12, 'Length of one ribbon (world units).'],
  speed: [1.94, 1, 20, 'How fast a ribbon travels (world units per second).'],
  width: [0.087, 0.01, 0.3, 'Half-width of a ribbon at its middle (world units).'],
  opacity: [0.19, 0, 1, 'How visible the ribbons are. 0 = off.'],
  height: [4.09, 0.5, 8, 'How high above the ground the highest ribbons fly (world units).'],
};
export const STREAK = defaultsOf(STREAK_TUNING);

// Living weather (world/sky/sky.js): with Weather set to "Changing", rain (snow in winter) and mist come and go by themselves.
export const WEATHER_TUNING = {
  pace: [1, 0.2, 10, 'How fast the weather changes. At 1 a full swing from dry to wet and back takes about 3 minutes.'],
  wet: [0.35, 0, 1, 'How readily it rains or snows: 0 = never, 0.35 = roughly a quarter of the time.'],
  mist: [0.25, 0, 0.5, 'How readily mist forms in the dry spells. 0 = never.'],
  change: [5, 0, 60, 'Seconds the weather takes to build up to full strength or to die down from it, whoever changed it (the player or the living weather). One kind of weather dies down before the next builds up. 0 = at once.'],
  far: [1, 0, 2, 'How much the box of falling rain, snow, petals and leaves grows as the camera moves away. 0 = a fixed box around the island (it shows as a box from afar), 1 = it always fills the view.'],
};
export const WEATHER = defaultsOf(WEATHER_TUNING);

// Scattering sky (the dome in world/sky/sky.js): by day the sky above the horizon is computed from Rayleigh and Mie
// scattering instead of the two palette colours. Starting values of 25 December, waiting for the author's.
export const SKY_TUNING = {
  amount: [1, 0, 1, 'How much of the scattering sky shows by day. 0 = the old two-colour gradient. Night, rain, snow and mist bring the palette back by themselves.'],
  rayleigh: [3, 0, 6, 'Scattering by air: how blue the sky is by day and how red at sunrise and sunset. 1 = Earth.'],
  haze: [0.035, 0, 0.1, 'Scattering by haze (Mie): a milky horizon and a wider glow around the sun.'],
  glow: [0.8, 0.5, 0.98, 'How tightly the haze glow hugs the sun. Higher = a smaller, sharper halo.'],
  brightness: [0.5, 0.1, 3, 'Brightness of the scattering sky. It never passes white: high values bleach the horizon first.'],
  lower: [0.6, 0, 1, 'Below the horizon: 0 = the colour of the horizon goes on downwards, 1 = it turns into the palette colour that the fog and the clouds under the island have.'],
};
export const SKY = defaultsOf(SKY_TUNING);

// Thunderstorms (world/sky/sky.js, audio/gardenAudio.js): in heavy rain, lightning lights one side of the island and thunder follows. Defaults tuned by the author.
export const STORM_TUNING = {
  from: [0.7, 0.1, 1, 'Rain intensity from which lightning starts (the Intensity slider goes from 0.1 to 1).'],
  gap: [26.6, 3, 60, 'Average seconds between two lightning flashes.'],
  flash: [1.8, 0, 3, 'Brightness of a flash: the light from the side of the strike and the glow of the sky. 0 = thunder only. Always off when the system asks for reduced motion.'],
  thunder: [0.8, 0, 1.5, 'Loudness of the thunder. 0 = silent lightning.'],
};
export const STORM = defaultsOf(STORM_TUNING);

// Glow lights (world/sky/sky.js): a light that is placed, erased, recycled or lent to the preview fades instead of popping.
export const GLOW_TUNING = {
  fade: [0.5, 0, 3, 'Seconds a glow light takes to fade out or in. With six lights placed, the oldest fades out first and only then the new one fades in. 0 = instant.'],
};
export const GLOW = defaultsOf(GLOW_TUNING);

// Wild fireflies (world/sky/wildFireflies.js): the island grows them by itself in groves and over water.
export const FIREFLY_TUNING = {
  grove: [3.3, 1, 8, 'Trees closer together than this are neighbours (world units).'],
  trees: [3, 1, 10, 'How many neighbours a tree needs before fireflies gather around it.', 1],
  perTree: [3, 0, 6, 'Fireflies around each tree of a grove.', 1],
  pondSpacing: [1.2, 0.4, 3, 'One firefly per square of water this wide (world units). Smaller = more fireflies over a pond.'],
  size: [1, 0.4, 2, 'Size of a firefly.'],
  brightness: [1.5, 0.3, 2.5, 'Brightness of a firefly.'],
  limit: [1186, 0, 1500, 'Most fireflies on the island at once. Above it they thin out evenly. 0 = none.', 1],
  every: [10, 0.2, 30, 'Seconds between two looks at the garden: how soon fireflies answer a change.'],
  from: [18, 12, 24, 'Hour of the evening at which fireflies come out.'],
  until: [5.33, 0, 12, 'Hour of the morning at which they go in (5.33 = 5:20).'],
};
export const FIREFLY = defaultsOf(FIREFLY_TUNING);

// Wild mushrooms (world/effects/wildMushrooms.js): around tree trunks in autumn. Every number is a first guess.
export const MUSHROOM_TUNING = {
  share: [0.7, 0, 1, 'Share of the trees that have mushrooms at their foot in autumn.'],
  perTree: [3, 1, 8, 'Most mushrooms around one tree (each such tree has from 1 up to this many).', 1],
  near: [0.3, 0.1, 1, 'Nearest a mushroom stands to the middle of the trunk (world units, for a tree of size 100 percent).'],
  far: [0.8, 0.2, 2.5, 'Farthest a mushroom stands from the trunk.'],
  size: [1.4, 0.3, 2.5, 'Size of the mushrooms.'],
  limit: [300, 0, 1000, 'Most mushrooms on the island. Our own boletes and fly agarics have 160 and 316 triangles, the pale mushroom of the pack 880 and its orange bracket (about one in eight) 3,216; they are not counted in the triangle budget.', 1],
  every: [5, 1, 30, 'Seconds between two looks at the garden: how soon mushrooms follow a planted or erased tree, or the season.'],
};
export const MUSHROOM = defaultsOf(MUSHROOM_TUNING);

// Water (world/island/terrain.js for the bed, world/island/island.js for the look). First guesses of 25 December.
export const WATER_TUNING = {
  shallow: [0.3, 0, 1, 'Depth every piece of water has at least, away from its banks (world units). Ponds of old saves get this depth.'],
  dig: [0.03, 0, 0.2, 'Depth the Water brush adds per dab, and ten times a second while it is held still (world units). The deepest water is 1.'],
  reeds: [0.45, 0, 1, 'Deepest water reeds can be painted in (world units). They stand on the bed, so deeper water hides more of them.'],
  clear: [0.45, 0, 1, 'How much of the bed shows through the shallowest water. 0 = water hides its bed everywhere.'],
  deepAt: [0.8, 0.1, 1, 'Depth at which the water has its deep colour and hides the bed (world units).'],
  mirror: [0.12, 0, 0.6, 'How much of the sky colour the water takes on. More = calmer and greyer, less = livelier.'],
  shallowColour: [0x2fe6cf, 0, 0, 'Colour of shallow water.'],
  deepColour: [0x1272c4, 0, 0, 'Colour of deep water.'],
};
export const WATER = defaultsOf(WATER_TUNING);

// Waves on the water (the water shader in world/island/island.js). The author's values of 26 December; drift is a guess.
export const WAVE_TUNING = {
  wind: [0.16, 0, 1, 'Strength of the wave crests the wind drives across the water, at full wind.'],
  calm: [0.32, 0, 1, 'Share of them left with no wind at all: 0 = a calm pond is a mirror.'],
  length: [0.59, 0.2, 3, 'Distance from one crest to the next (world units).'],
  cursor: [0.29, 0, 1, 'Strength of the ripples the cursor draws when it sweeps over water.'],
  drift: [0.5, 0, 1.5, 'How far water lilies and duckweed move aside under the sweeping cursor (world units); they float back by themselves.'],
  driftIn: [1.6, 0.2, 10, 'How fast they give way (per second). Low = they start late and glide, by the inertia of the water; grass uses about 9.'],
  driftOut: [0.45, 0.05, 4, 'How fast they float back (per second). Low = the gap stays open for a long time.'],
};
export const WAVE = defaultsOf(WAVE_TUNING);

// Foam and rings where things stand in water (world/effects/waterContact.js, drawn by the water shader in island.js).
// All six are the author's values of 26 December, set after the foam was made whiter and narrower at his
// remark (it must hug the thing instead of covering the water around it).
export const CONTACT_TUNING = {
  foam: [0.51, 0, 1, 'Strength of the foam around rocks, stones and trunks that stand in water. 0 = none. Reeds get rings only.'],
  width: [0.09, 0.01, 0.4, 'Width of that band of foam (world units).'],
  rings: [0.59, 0, 1, 'Strength of the rings that travel away from them. 0 = none.'],
  reach: [0.68, 0.1, 1.5, 'How far from a thing its rings reach (world units).'],
  count: [5.5, 1, 8, 'Rings on the way at the same time.'],
  speed: [0.65, 0, 4, 'How fast the rings travel.'],
};
export const CONTACT = defaultsOf(CONTACT_TUNING);

// Mist over water (world/effects/pondMist.js): hangs over ponds on calm spring and autumn mornings.
export const MIST_TUNING = {
  from: [4.5, 0, 12, 'Hour of the morning at which the mist forms.'],
  until: [8.5, 0, 12, 'Hour at which it lifts.'],
  calm: [0.57, 0, 2, 'Wind strength up to which the mist is whole (the Wind slider goes from 0 to 2); it is gone 0.3 above that.'],
  surface: [0.8, 0, 1, 'The veil on the water and on whatever stands low near it. 0 = off, 1 = the water disappears in the densest patches.'],
  top: [2.87, 0.1, 5, 'Height up to which things near water are veiled (world units): densest at the water, nothing above this.'],
  reach: [7, 0, 9, 'How far the veil spreads past the water. Each step doubles it; 4 is about 0.7 units on the medium island, 7 about 5.', 1],
  patch: [0.86, 0.05, 3, 'Grain of the denser and thinner patches drifting through the veil. Smaller = larger patches.'],
  spacing: [0.7, 0.3, 3, 'One puff per square of water this wide (world units). At most 400 puffs: above that they thin out.'],
  size: [2.8, 0.5, 6, 'Width of a puff (world units). Half of it reaches past the water it sits on.'],
  opacity: [0.16, 0, 1, 'How dense a puff is. 0 = no puffs, only the veil.'],
  height: [1.8, 0, 4, 'How high above the water the puffs hang (world units).'],
  flat: [0.62, 0.05, 1, 'Thickness of the mist seen from the side, as a share of the puff size. 1 = round balls.'],
  drift: [2, 0, 4, 'How far a puff wanders around its spot (world units).'],
};
export const MIST = defaultsOf(MIST_TUNING);

// Rainbow over a waterfall (world/effects/rainbow.js): in the spray of a fall, in sun after rain. Defaults tuned by the author on 23 December.
export const RAINBOW_TUNING = {
  soak: [35, 1, 60, 'Seconds of full rain before a rainbow can follow it (lighter rain takes longer).'],
  lasts: [97, 5, 240, 'Seconds the rainbow stays after the rain has stopped; it fades over the last third. A day of the day cycle is 240 seconds.'],
  angle: [48, 20, 60, 'Radius of the bow in degrees, around the point opposite the sun. 42 is the real one.'],
  width: [4.4, 1, 20, 'Width of the band of colours in degrees. The real one is about 2; wider is easier to find.'],
  strength: [0.72, 0, 2, 'Brightness of the colours. 0 = off.'],
  sides: [5.25, 0, 10, 'How far past the sides of a fall its spray reaches, thinning out (world units). The bow is drawn only where there is spray.'],
  spread: [1.53, 0, 3, 'How far in front of the falling water the spray that carries the colours hangs (world units).'],
};
export const RAINBOW = defaultsOf(RAINBOW_TUNING);

// Petals in the spring wind (world/effects/windPetals.js): flowers let go of petals when the wind picks up in spring.
export const PETAL_TUNING = {
  from: [1.6, 0, 2, 'Wind strength at which the first petals come off (the Wind slider goes from 0 to 2, so 1.6 is 80 percent); from there the number of petals grows with the wind, up to the full amount at 2.'],
  perFlower: [0.02, 0, 0.2, 'Petals per second for each flower in the garden.'],
  gusts: [0.7, 0, 1, 'How strong the gust at a flower must be before it lets go. 0 = petals all over the island, higher = only where a gust front passes (the waves in the grass).'],
  most: [20, 0, 80, 'Most petals per second at full wind, however many flowers there are. 0 = off.'],
  cursor: [2.5, 0, 10, 'Petals freed for each world unit the cursor travels over flowers in bloom. 0 = the cursor frees none.'],
  push: [0.5, 0, 3, 'Fastest a petal freed by the cursor moves sideways (world units per second), however fast the cursor is.'],
  reach: [0.7, 0.2, 3, 'How near the cursor a flower must be to lose a petal to it (world units).'],
  size: [0.6, 0.1, 2, 'Size of a petal, as a multiple of the model: at 1 it is about 0.15 world units across.'],
  gravity: [0.3, 0, 2, 'How fast a petal sinks again after rising.'],
  life: [3, 0.5, 8, 'Seconds a petal stays in the air.'],
  lift: [0.5, 0, 2, 'How fast a petal rises as it comes off.'],
  speed: [1.6, 0.2, 5, 'How fast petals travel downwind, per unit of wind strength.'],
};
export const PETAL = defaultsOf(PETAL_TUNING);

// Performance experiments (22 December): switches to find out what limits the frame rate on a real GPU, read in
// core/quality.js. shortcut: developer-panel switches only; remove them or turn the winners into settings after the performance pass.
export const PERF_TUNING = {
  adaptive: [1, 0, 1, 'Adaptive quality (0 = off). Turn it off while measuring, or it lowers the resolution and drops effects as FPS falls and hides the real cost.', 1],
  grass: [1, 0, 1, 'Draw the grass (0 = hidden). The FPS gained is what the grass costs.', 1],
  grassShadows: [1, 0, 1, 'Grass receives the soft shadows of trees and rocks (0 = no shadow lookups on grass pixels).', 1],
  antialias: [1, 0, 3, 'Antialiasing: 0 = none, 1 = FXAA (the default since 22 December: one cheap pass over the finished picture), 2 = MSAA 2x, 3 = MSAA 4x (the old default). MSAA multiplies the cost of every grass pixel.', 1],
  resolution: [1, 0.25, 1, 'Render resolution. If FPS rises a lot as this falls, pixels cost more than triangles.'],
};
export const PERF = defaultsOf(PERF_TUNING);

// Grass brush (brushes/grass.js): clumps keep a distance, so painting over grass again does not stack more on it.
export const GRASS_TUNING = {
  spacing: [0.15, 0.08, 0.5, 'Least distance between two grass clumps at Density 100 percent (it grows as Density falls). Painting over grass adds clumps only where there is room, so grass costs the same triangles however often it is painted. Lower = thicker grass, more triangles.'],
  lawn: [0.2, 0.1, 0.45, 'Height of the lowest lawn, as a share of the model (Length 0 percent). Meadow grass starts at 0.45.'],
  lawnFill: [4, 0.5, 8, 'Lawn: how many times more clumps than tall meadow grass (which is 1). The least distance shrinks with it.'],
  earsFill: [2, 0.2, 6, 'Grass with ears: how many times more clumps than tall meadow grass. A clump has 230 triangles (tall meadow grass: 163).'],
  reedsFill: [1.2, 0.2, 6, 'Reeds: how many times more clumps than tall meadow grass. A clump has 194 triangles.'],
  shortFill: [2.5, 1, 5, 'How many times more clumps low meadow grass (Length up to 50 percent) gets than tall grass, so that it covers the ground instead of standing in tufts. Its clump has half the triangles of the tall one, so 2 costs about the same as tall grass. The least distance above shrinks with it.'],
};
export const GRASS = defaultsOf(GRASS_TUNING);

// Tracks in snow (world/effects/pointerTrail.js): while there is snow on the ground the cursor presses a track into it.
export const SNOW_TUNING = {
  width: [1, 0.2, 1, 'Track width as a fraction of the pointer trail radius.'],
  depth: [1, 0, 1, 'How strongly a track shows: packed, shadowed snow and flattened grass. 0 = no tracks.'],
  fill: [20, 3, 120, 'Seconds until a fresh track has filled in with snow again.'],
  caps: [1, 0, 1.5, 'How much extra snow sits on whatever faces the sky: rock tops, branches, leaf clumps, grass tips. 0 = an even dusting.'],
  drifts: [1, 0, 2.5, 'Height of the snowdrifts: open mounds and the ones blown against trees, bushes and rocks. 0 = none.'],
};
export const SNOW = defaultsOf(SNOW_TUNING);

// Cliff (world/island/cliff.js): the rock under the island. Every change rebuilds its mesh. Defaults tuned by the author on 23 December.
export const CLIFF_TUNING = {
  depth: [6.73, 3, 14, 'How far the deepest peak hangs below the island (world units on the medium island; other sizes scale).'],
  peaks: [3, 1, 6, 'Number of peaks hanging under the island. 1 = a single cone.', 1],
  body: [0.24, 0.1, 0.9, 'Thickness of the slab of rock under the whole island, as a share of the full depth. The peaks hang below it.'],
  spread: [0.8, 0, 1, 'How far from the centre the smaller peaks sit, as a share of the island radius.'],
  uneven: [0.43, 0, 0.9, 'How much shallower the smaller peaks are than the deepest one. 0 = all equally deep.'],
  steep: [5.8, 1, 9, 'How quickly the rock drops below the rim. 1 = a straight slope to the peaks, higher = a steep wall, then a flatter underside.'],
  strata: [1, 0, 1, 'How strongly the rock breaks into horizontal layers. 0 = smooth slopes.'],
  facets: [96, 16, 160, 'Number of rock faces around the island. Low = few large faces.', 1],
  rough: [1.46, 0, 2.5, 'How irregular the rock faces are. 0 = an even grid.'],
  lip: [0.12, 0, 0.8, 'Thickness of the grass lip at the rim.'],
  soil: [0.31, 0, 1.2, 'Thickness of the band of soil under the lip (its lower edge zigzags).'],
  ledge: [0, 0, 1, 'How far the pale ledge under the soil steps out.'],
  lipColour: [0x55801e, 0, 0xffffff, 'Colour of the grass lip. Defaults of the four colours: sampled from the Sky Realms pack, all four then tuned by the author.'],
  soilColour: [0xa58772, 0, 0xffffff, 'Colour of the band of soil.'],
  rockColour: [0xc4b79e, 0, 0xffffff, 'Colour of the rock at the top, right under the soil.'],
  deepRockColour: [0x7a7a7c, 0, 0xffffff, 'Colour of the rock at the deepest peak. The rock turns from the top colour to this one, quickly at first.'],
  light: [2.52, 0.5, 4, 'Brightness of the faces that look down or sideways. The sun never reaches them, so they need more than 1 to read as pale rock.'],
  lowSun: [0.4, 0, 1, 'How much of the light of the sky reaches the rock below the lip early, late and at night: 1 = as at noon. The light the player places is not dimmed: put under the island, it lights the rock in full.'],
  warm: [0.3, 0, 0.4, 'Shifts those faces from the lilac of the sky light towards warm grey.'],
  shade: [0.16, 0, 0.3, 'How much the colour differs from one rock face to the next.'],
  seed: [16, 1, 50, 'Another number, another island: where the peaks hang and how the faces fall.', 1],
};
export const CLIFF = defaultsOf(CLIFF_TUNING);

// Colours of plants, ground and boulders. Trees and flowers store which swatch they have, not the colour itself, so a
// change here repaints everything already planted (world/colours.js). Defaults chosen by the author on 23 December.
export const COLOUR_TUNING = {
  grassColour: [0x9cc42c, 0, 0xffffff, 'Meadow grass, at the tips of the blades (the base is darker). Also the grass fringe around the island.'],
  wispyGrassColour: [0x5fb878, 0, 0xffffff, 'Wispy grass, at the tips.'],
  reedColour: [0x7fa83a, 0, 0xffffff, 'Reeds: stalks and blades, at the tips.'],
  reedHeadColour: [0x4a3a2c, 0, 0xffffff, 'Reeds: the cattails.'],
  earsColour: [0xb4c044, 0, 0xffffff, 'Grass with ears: stalks and blades, at the tips.'],
  earsHeadColour: [0xcfc07a, 0, 0xffffff, 'Grass with ears: the ears.'],
  bushColour: [0x3f7922, 0, 0xffffff, 'Leaves of both bushes.'],
  leaf1Colour: [0x86af45, 0, 0xffffff, 'First leaf swatch of the tree brush. Pines show every swatch a little darker.'],
  leaf2Colour: [0x69b237, 0, 0xffffff, 'Second leaf swatch.'],
  leaf3Colour: [0x3d7f2b, 0, 0xffffff, 'Third leaf swatch.'],
  leaf4Colour: [0xb3c84d, 0, 0xffffff, 'Fourth leaf swatch.'],
  leaf5Colour: [0x2e5e34, 0, 0xffffff, 'Fifth leaf swatch (leaf5 to leaf8 and flower6 to flower8 are starting values of 24 December, waiting for the author).'],
  leaf6Colour: [0x4f9a7a, 0, 0xffffff, 'Sixth leaf swatch.'],
  leaf7Colour: [0x8f9a3a, 0, 0xffffff, 'Seventh leaf swatch.'],
  leaf8Colour: [0xe89ab8, 0, 0xffffff, 'Eighth leaf swatch.'],
  flower1Colour: [0xffffff, 0, 0xffffff, 'First petal swatch of the flower brush.'],
  flower2Colour: [0x0891f2, 0, 0xffffff, 'Second petal swatch.'],
  flower3Colour: [0x7d48ff, 0, 0xffffff, 'Third petal swatch.'],
  flower4Colour: [0xffcc14, 0, 0xffffff, 'Fourth petal swatch.'],
  flower5Colour: [0xf0563c, 0, 0xffffff, 'Fifth petal swatch.'],
  flower6Colour: [0xff7eb6, 0, 0xffffff, 'Sixth petal swatch.'],
  flower7Colour: [0xff8a1f, 0, 0xffffff, 'Seventh petal swatch.'],
  flower8Colour: [0xc2185b, 0, 0xffffff, 'Eighth petal swatch.'],
  groundSpringColour: [0x9cc23a, 0, 0xffffff, 'The ground in spring.'],
  groundSummerColour: [0x8fb42a, 0, 0xffffff, 'The ground in summer.'],
  groundAutumnColour: [0x8f6f38, 0, 0xffffff, 'The ground in autumn.'],
  groundWinterColour: [0x7f9a8a, 0, 0xffffff, 'The ground in winter, under the snow.'],
  bareTreeColour: [0xb8a48c, 0, 0xffffff, 'Tint of the bare tree (its bark texture is a very dark grey; white = brightest).'],
  twistedTreeColour: [0xb09a84, 0, 0xffffff, 'Tint of the twisted tree\'s trunk (its bark texture is dark; white = brightest).'],
  boulderColour: [0xada79d, 0, 0xffffff, 'Tint of the boulders on the rim and of the rocks of the rock brush (their texture is dark grey; white = brightest).'],
};
export const COLOURS = defaultsOf(COLOUR_TUNING);

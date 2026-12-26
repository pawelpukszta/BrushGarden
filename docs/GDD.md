# Brush Garden: Floating Island: Game Design Document

Version 0.69 (26 December 2026). Living document: update it together with the code.

## Status

| Milestone | State |
| --- | --- |
| M0 Proof of concept | Done. Kept in `docs/poc/`. |
| M1 Foundation | Done. Published at https://github.com/pawelpukszta/BrushGarden. |
| M2 Look and feel | Done, plus two additions made along the way: developer panel and pointer trail. Light shafts and hand-drawn icons moved to M3. |
| M3 More to paint | In progress. Done and published: waterfalls, tilt-shift, travelling wind, tracks in snow, winter water (frozen ponds, icicles), deep winter (snow caps, snowdrifts), seasonal character for all four seasons, leaf flurries into autumn and winter, winter clean-up (soft drift edges, even snow cover, faster track fill while erasing). Also done and published: wind streaks (tuned by the author) and living weather (accepted by the author at the default values). Also done and published: thunderstorms (tuned by the author). Also published: glow light preview with fading glow lights (waiting for the author's verdict). Also published: the rest of the model pack (wide path stones, `Plant_7`; waiting for the author's verdict). Also published: light shafts at dawn and dusk (accepted by the author). Also published and accepted by the author on 20 December: terrain brush, island sizes, grass replacement. GUI and UI work, the last part of M3: the new look after the author's mock-up is published; translations into five languages are published (D20). The start screen is built (D22). A performance pass is under way (22 December): grass no longer piles up, FXAA replaced 4x MSAA (D23). The developer panel is rebuilt with Tweakpane (measurements with history and GPU time on top, tuning in tabs). The triangle budget now depends on the island size (D24: 3.4, 5.6 and 10 M). Per-instance culling with InstancedMesh2 was tried and removed: slower on the author's GPU in every view (D25). Fixed on the way: adaptive quality's last steps had brought 4x MSAA back (D23). Grass and flowers now have half their triangles (D26): the same garden holds 60 fps. The cliff and the colours follow the Sky Realms pack, both tuned by the author; trees and flowers store a swatch instead of a colour (D27, save format 3). The living island has begun (D28): fireflies are no longer painted, the island grows them in groves and over water; mist hangs over water on calm spring and autumn mornings; flowers lose petals to the spring wind; a rainbow stands in the spray of a waterfall in sun after rain (tuned by the author). More to paint with (D29, 24 December, waiting for the author's verdict): five kinds of grass (lawn, grass with ears and reeds are new), mushrooms that come up by themselves in autumn and eight colours each for trees and flowers. Sky and light (D31 to D34, 25 December): the renderer stays WebGL after a WebGPU trial; by day the sky is computed from scattering; the light stands where the player puts it with the light ball, also under the island, and the hour is the mood only; the island casts its own shadow; placed lights no longer reach the rock under it. Water (D35): published and accepted by the author on 25 December: real depth, the Water brush digging while it is held, colour and clearness by depth, reeds, water lilies and duckweed painted from the Water panel. Second step, published and tuned by him on 26 December: foam and rings where things stand in water; Density and Length in the Water panel. Third step (26 December, waiting for his verdict): waves with the wind and ripples under the cursor. Next in water, in the author's order: shadows and glints on water, path stones in the shallows, wind on waterfalls. Then accessibility (his decision of 26 December), then an album of discoveries. The move to TypeScript is put off (the same day). |
| M4 to M7 | Planned. |

Left in M3: GUI and UI work (hand-drawn icons, own look, see D15), which the author put last.
The terrain brush (D17) and island sizes (D18) are built. Props (lanterns, fences, benches) wait for
models. Done: the atmosphere pass, the glow light preview, the rest of the pack, light shafts.

Planned by the author, no date: recorded sound files (`.mp3`) for the interface (clicks), for the
garden (rustling when the pointer crosses grass, forest hum, waterfall) and possibly music tracks.
See D6 for what that changes.

Checked so far: the browser smoke test passes; on the author's machine the game holds about 58 fps
at 1912 x 1068 with six glow lights, bloom and shadows on. Waterfalls at the tuned
defaults (`FALL_TUNING`) do not pull it below 60 fps there; with tilt-shift and travelling wind on it still holds 60 fps almost all the time.
The first switch to winter in a session dipped to about 50 fps for a second (worst frame 33 ms); the
first-use work behind it now runs at boot, and the author confirmed the dip is gone.

Measured on 22 December on an integrated Intel GPU (Core Ultra class): see D24. Not checked yet: older or weaker integrated GPUs, touch devices, Firefox and Safari.

Decided on 19 December: the code is MIT (`LICENSE`), and the game gets its own character instead of
following the video that inspired it (decision D15).

## 1. Vision

A cozy browser toy where building a world feels like painting. The player drags a brush over
a small floating island and a garden grows under the cursor: grass, flowers, trees, rocks,
ponds, paths and lights. There is no goal, no score and no failure. It is a five-minute break
that looks and sounds pleasant from the first second.

### Design pillars

1. **Toy, not tool.** Every tool has 2 to 4 controls. No menus inside menus. The only numbers on
   screen are the plain readouts beside the sliders (a percentage, a time, an angle): the author
   lifted the old "no numbers at all" rule on 20 December with his mock-up. The interface must feel
   like a friendly toy for painting a world, not like a professional 3D editor (his words).
2. **Instant delight.** Every stroke gives feedback at once: objects pop in, a soft note plays.
3. **Nothing can go wrong.** Undo is always there, the garden saves itself, no brush destroys
   more than the eraser would.
4. **Smooth always.** 60 fps on an ordinary laptop is a feature. Looks are cut before frame rate.
5. **One island, many moods.** Day, night, season, weather and wind repaint the same garden.

### Audience and platform

Casual players on desktop browsers (mouse or trackpad). Touch works but is not tuned yet.
No install, no account, static files only.

## 2. Core loop

Pick a brush → adjust one or two sliders → paint → look at it from another angle →
change the mood (time, season, weather) → keep painting or take a photo.

## 3. Controls

| Input | Action |
| --- | --- |
| Left drag on the island | Paint with the active brush |
| Left drag on the sky, right drag | Orbit the camera |
| Mouse wheel / pinch | Zoom |
| Middle drag | Pan |
| `[` / `]` | Smaller / larger brush |
| `D` | Toggle day and night |
| `Ctrl+Z` | Undo the last stroke (25 steps) |
| `` ` `` | Developer panel (also `?dev`) |

## 4. Tools

Brushes place objects; settings panels change the world and keep the current brush active.
Fireflies have no brush (D28): they come by themselves around trees that stand close together and
over water, on calm summer evenings (5.4).

| Tool | Controls | Behaviour |
| --- | --- | --- |
| Grass | Brush, Length, Density, Kind | Four kinds (D29): meadow, wispy, lawn (the short meadow clump kept low and close), grass with ears. Reeds moved to the Water brush (D35). Scatters grass clumps; Density sets how close they stand. Clumps keep a least distance (`GRASS_TUNING.spacing`, 0.15 at full Density), so painting over grass again only fills gaps and never piles clumps up: before 22 December every stroke covered each spot about four times and a second pass doubled the triangles. Low meadow grass (Length up to 50 percent) stands closer and gets 2.5 times the clumps per dab (`GRASS_TUNING.shortFill`, 23 December): its clump has few, narrow blades and half the triangles of the tall one, so at the same number it stood in tufts with bare ground between (the author); a stroke of it now costs about as many triangles as a stroke of tall grass. Skips water. Sways strongly in the wind. Grass under 60 percent of the height being painted is removed from under the brush (the author's idea): it would be hidden anyway, and a clump costs 155 to 622 triangles. Undo brings it back. |
| Flowers | Brush, Flower size, Colour | Scatters single flowers and small groups in one of eight colours. |
| Bushes & plants | Size, Kind | One plant per step: bush, flowering bush, fern, clover, leafy plant. Mushrooms are not painted (D28): they come up around tree trunks in autumn (5.4). |
| Trees | Size, Kind, Leaves, Fullness | One tree per click. Four kinds, eight leaf colours, crown density from sparse to full. |
| Rocks | Size | Drops boulders along the stroke. **A closed loop fills with water and becomes a pond.** |
| Path | Width, Kind | Dirt path painted into the ground, or round / square stepping stones. Clears grass. |
| Water | Width, Density, Length, Kind | Kind: water, reeds, water lilies, duckweed (D35). Density shows for the three plants, Length for reeds (the author, 26 December). Water: paints water directly, to widen or reshape a pond, and digs: every dab deepens the bed a little, and so does holding the brush still, down to 1 unit. Reeds: on land and in the shallows (up to `WATER.reeds`, 0.45 deep), standing on the bed. Water lilies (pads; every other one with a white or yellow blossom, in spring and summer) and duckweed: on the water only, floating. |
| Terrain | Brush, Strength, Mode | Raises gentle hills, digs hollows or smooths them out. Everything planted follows the ground. Water stays level; the ground under it is its bed (D35) and dry ground beside it is held at the water's level. |
| Eraser | Brush | Removes everything under the cursor, including water (its bed fills up again, D35), paths and glow lights. Hills and dry hollows stay. |
| Undo | none | Reverts the last stroke. |
| Glow light | Size, Brightness, Colour | Places a glowing orb with a real point light (up to 6; the oldest is recycled). |
| Wind | Strength, Direction | Drives plant sway, falling particles and the wind ambience. |
| Sky & light | Time of day, Sun direction, Day cycle | Continuous 24 h lighting; optional automatic cycle (4 minutes per day). |
| Season & weather | Season, Weather, Intensity | Spring, summer, autumn, winter; clear, rain, snow, mist, or changing (the weather comes and goes by itself). |
| Day / night (top bar) | none | One-click jump between noon and night with a short transition. |
| Settings (top bar) | Music, Sounds, Language, Photo, New island | Volumes, the language of the interface (D20), PNG screenshot, and a new, empty island in one of three sizes (a dialog asks first and can be cancelled). |

## 5. Systems

### 5.1 Island

A top with a wobbly outline (`edgeRadius()`), a low-poly cliff underneath and boulders growing out of
its wall. The cliff (`world/island/cliff.js`, decision D27) is a thin grass lip, a band of soil with a
crumbled lower edge and rock that hangs down in several peaks, layered and coloured per face, pale under
the soil and grey at the tips. Its shape and colours are the `CLIFF` values of `config/tuning.js`.
The top starts flat and the Terrain brush shapes it into gentle hills and hollows (decision D17):
one height value per cell of a 128 x 128 grid (`island.terrain.heights`, 17 cm cells), at most 1.5 units up and
1 unit down. The rim always stays at zero, so the cliff, the rim boulders, the grass fringe and the
waterfalls are untouched, and water is a flat sheet at zero over a bed (D35): the ground under it lies
0.3 to 1 unit lower, and dry ground right beside it is held at zero. No slope is steeper than 0.6 (about 31 degrees): a raised peak
lifts the ground around it and a dug hole deepens it, like piling or scooping sand, and water poured
into a hill ends up in a bowl with gentle banks, not in a well. The ground is a polar grid (160 x 56)
whose vertices are lifted on the CPU; the snow sheet uses the same grid and reads the same heights
from a texture. Painting walks the pointer ray down through the height range of the terrain (48
steps, then 6 halvings) to the first ground it meets; on a flat island it is still one plane test. Brushes keep working in x and z only; every placed item stores its ground height, and the
terrain brush lifts the items under it as it sculpts.

### 5.2 Placed objects

Every painted object is an *item* (`model, x, z, rotation, scale, tint, fullness`) stored in a
`Pool` for its model. A pool is one `InstancedMesh` per model part, so a thousand grass clumps
cost one draw call. Wind, pop-in animation, leaf thinning and season tint are computed in the
vertex and fragment shaders (`world/garden/foliageMaterial.js`); the CPU only touches instance buffers while painting.

### 5.3 Ground and water masks

Dirt and water are two 512 px canvases covering the island. Brushes draw soft dots into them and
the ground and water shaders threshold the result. That gives smooth, blobby outlines, makes
"widen the pond" the same operation as "paint water", and makes undo a pixel copy.

### 5.4 Atmosphere

- **Time of day:** the mood: keyframed sky gradient, colour and strength of the light and of the
  hemisphere light over 24 h, stars at night. It does not move the light (D34): the light stands where
  the player puts it with the light ball, also under the island; by night the same light is the moon. By day, under a clear sky, the
  part of the dome above the horizon is a scattering sky (Rayleigh and Mie, D31) laid over the
  gradient; the gradient still gives the night, the overcast sky, the fog and the clouds below.
- **Seasons:** grass and ground tint, autumn leaf colours, leaf drop, snow cover, and a few drifting
  petals (spring), leaves (autumn) or snowflakes (winter). Evergreens ignore most of it.
- **Seasonal character (author's rules):** every season has its own mood.
  - Spring: everything wakes up. Fresh green grass and small plants are still short (60 percent of full height), tree crowns are
    not quite full, flowers bloom, butterflies appear.
  - Summer: full bloom, everything fully grown. Fireflies join in on calm evenings and nights, from about 18:00 to about 5:20 (the author's rule, `FIREFLY.from` and `until`).
  - Autumn: colourful on purpose (the author: autumn can be beautiful too). Grass, bushes and deciduous
    trees turn late green, amber (#FFC107, the widest band), orange, copper and brown; tree and bush
    leaves also turn red and burgundy, kept to the last sixth of the palette (the author allowed red on
    19 December and on 20 December asked for less of it and more warm yellow; grass and stems stay
    without red), each clump its own
    shade. Fewer flowers: only the late bloomers (`late: true` in `MODELS`) remain. No butterflies,
    no fireflies.
  - Winter: snow and drifts first of all. Deciduous trees are bare; conifers keep their needles in a
    darker green, each tree keeping its own leaf colour and carrying less snow than other trees, so the green stays strong (the author: the greens must stay apart and show). No flowers, butterflies or fireflies. The Flowers brush refuses to plant in winter and a
    hint says why; in autumn it plants late bloomers only, so nothing is planted invisibly. When winter arrives the trees
    and bushes drop their leaves in a short flurry that sails off downwind, and the very same flurry
    plays when autumn arrives from spring or summer. Leaves fall at no other time (the author's
    rule): there is one leaf animation, small tumbling squares in orange, brown and red that start
    large and shrink. Bushes thin out, each
    by its own amount (20 to 60 percent of its leaf clumps), but never vanish: the pack's bush
    models are leaf clumps with no branch geometry, so a fully bare bush would be invisible.
  - In any season butterflies, moths and fireflies hide in rain, snow or wind above about half
    strength. Out-of-season flowers stay in the garden, shrunk to nothing, and return in spring.
- **Weather:** rain, snow or mist with an intensity slider. Changes light, fog, particles and ambience.
  The fifth choice, Changing, lets rain (snow in winter) and mist come and go by themselves; Intensity then caps how rough it gets.
  Weather never jumps (the author, 23 December: real weather does not): whatever the player or the living weather
  asks for, what is there dies down first and the next kind builds up, 5 seconds from nothing to full strength
  (`WEATHER.change`, the author's value). Rain, snow and the drifting petals and leaves fall in a box around the island that grows with
  the camera's distance (`WEATHER.far`), so from afar they fill the sky instead of showing as a box (the author:
  it looked artificial).
- **Mist over water** (D28): on a calm, dry morning in spring or autumn (about 4:30 to 8:30, wind
  up to about 0.57) a pale veil lies on ponds and streams and spreads over their banks, with soft
  puffs hanging in the air above it, in the colour of the sky's horizon.
  It forms and lifts over a few seconds. Not in summer (warm) or winter (the water is frozen).
- **Petals in the spring wind** (D28): in spring, in dry weather, flowers let go of petals in their
  own colour once the wind is strong (from 1.6, 80 percent of the Wind slider: the author's number);
  they rise, tumble and sail off downwind. The number grows with the wind (the author's rule), from
  a few at 1.6 to the full amount at 2, and with the number of flowers, up to 20 a second. They
  come off in waves, here and there: only where a gust front is passing, the same gusts that roll
  through the grass. The cursor frees petals too (the author's idea): sweeping it over flowers in
  bloom sends a few flying the way it moves, in any season with flowers and any wind.
  The petals are the pack's own petal models.
- **Rainbow over a waterfall** (D28): for a while after rain (about a minute and a half), once the sky is
  clear and the sun is up, the spray of a flowing waterfall carries a rainbow. It is a real bow: a
  ring of colours around the point opposite the sun, as the camera sees it (48 degrees wide, the author's value; in nature 42). So it shows
  when the sun is behind the viewer, and it moves over the fall as the camera turns. No rainbow at
  night, while it rains or snows, in mist, or on a frozen fall.
- **Mushrooms in autumn** (D28): when autumn has set in, mushrooms come up at the foot of most trees,
  one to three around a trunk: brown boletes, red fly agarics with white dots, small pale ones, and
  now and then a big orange bracket. They are
  gone when autumn is, and with their tree. They are not painted, saved or erased by themselves.
- **Wind:** one strength and direction shared by plants, particles and sound.
- **Lights:** one shadow-casting sun/moon, one hemisphere light, six pooled point lights for glows.

### 5.5 Audio

All sound is synthesized with Web Audio: a slow generative pad and bell melody, wind and rain
noise that follow the weather, crickets at night and a soft pluck for every brush step.

### 5.6 Persistence

The garden autosaves to `localStorage` about a second after each change (items, both masks,
glow lights, environment, brush settings; fireflies are derived from the garden and not saved). A first visit has no garden: the player starts with New island
and an empty island of the chosen size. Behind its start screen stands the starter garden, the
author's own garden exported from the game into `assets/starter-garden.json` (it replaced a sparse
garden planted by code, which he found lacking in detail), scaled to the island's size.
The save carries a format version; a save in an older format is converted when it loads
(`persistence/saveMigration.js`), so renaming a setting never costs the player a garden.

## 6. Art direction

Stylized and soft: yellow-green grass and leaves, warm pale rock, brown soil, after the floating
islands of the *Sky Realms* pack by Harmashyn (decision D27; only the look, none of its files).
Every colour of plants, ground, cliff and boulders is one value in `config/tuning.js` (`COLOURS`, `CLIFF`). Lighting is Lambert with softened foliage
normals, so leaves never go black from behind. Models come from the Quaternius *Stylized Nature
MegaKit* (CC0).

### Interface (the author's direction, 20 December)

The author set the look with a mock-up and his own low-poly icons. The island stays the centre of
the screen; the interface sits around it on translucent purple panels that do not compete with the
colours of the garden.

- **Toolbar** along the bottom, always visible: 14 tools with the author's icons, in four groups
  (brushes, editing, lights, atmosphere). Exactly one button has the lime glow: the tool whose
  settings the panel shows, or the brush in hand when no settings panel is open.
- **Tool panel** on the left, shown once a tool is chosen: the tool's picture standing on top of the
  panel, mostly outside it, the name centred under it (room for longer names in other languages),
  sliders with a readout, tiles for the choice of kind or colour, and where a tool has one, a tip in
  its own box at the bottom (Rocks: close a loop to make a pond). It has a close button; choosing the
  tool again brings it back.
- **Top bar**, top right: day / night, photo, settings (volumes, language, new island) and main menu. These
  live only here: the author removed their doubles from the toolbar on 21 December.
- **Controls box** bottom right: paint, turn the camera, zoom.
- No logo or name on screen while playing (the author, 21 December: the interface stays clean, the
  game is about playing). The wordmark is for the start screen; the logo is only the favicon's source.
- The top bar and the controls box keep plain line icons on purpose: they should read as another
  set than the toolbar's pictures.
- Every frosted surface (panel, toolbar, top bar, controls box) shares one background, 60 percent
  transparent (the author's number). The panel's close button sits over its top right corner on a
  red ground; tips are in italics.
- **Languages** (D20): English by default, also Polish, German, Spanish and French. Chosen in the
  Settings panel (each language named in itself), applied at once without reloading, remembered in
  the browser and never guessed from the system. Numbers follow the language ("29 %" in French).
- **Start screen** (D22): the first thing on screen, shown at once while the game still loads, and again
  from the main menu button. The wordmark in a column on the left (no logo: the author, 21 December),
  with air under it, then Continue, New island and the five languages. While the game loads, Continue
  is the loading bar. The island turns slowly behind it (one turn in two minutes; it stands still under
  reduced motion) and the game's own interface steps aside. Behind the start screen the game draws at
  30 fps (at full resolution since 24 December: at half, flowers flickered through the light blur). New island opens the size dialog, which says what
  each size means. Escape works as Continue once the game has loaded.
- **First visit** (the author, 22 December): behind the start screen stands the starter garden, a garden
  the author painted (`assets/starter-garden.json`), behind a strong blur: a picture of what the game
  can do, never the player's garden. There is no Continue yet; the way in is New island, where the
  player picks the size of their first, empty island. From then on the start screen always shows the
  player's own island behind a light blur, even an empty one.
- On small screens the panel shrinks and moves above the toolbar (without the picture on top), and
  the controls box hides: the interface gives way, not the island.
- Every colour, size, radius and the font are tokens in `styles/tokens.css`.

Still to come: accessibility (full keyboard use including painting,
screen reader announcements, reduced motion). Pictures on the tiles wait for artwork from the author; until then the tiles show colours. What
each picture should show: `docs/model-reference.png`, rendered from the game's models.

### Inspirations

| What | Source | What we took from it |
| --- | --- | --- |
| The starting point: floating island, brush toolbar, 2 to 4 sliders per tool, day / night look (no longer the target, see D15) | Video by developer PEEP on X: https://x.com/0xpeepai/status/2126072230765326637 | The concept and the visual target. Screenshots from the video were the reference for M1; code, shaders and assets are our own (models: Quaternius, CC0). |
| Pointer trail | *Interactive Trail System* in the procedural grass lab: https://penev.tech/labs/grass, write-up: https://contra.com/community/oPUrbEWu-revisiting-interaction-systems-procedural-grass-with | The idea only: the cursor paints a displacement map, grass goes down fast and rises slowly, each blade turns the fall direction by a random angle. Our version is a CPU lean field (`world/effects/pointerTrail.js`), written from scratch. |
| Atmosphere ideas queued in M3: tilt-shift, travelling wind, wind streaks, freezing ponds, tracks in snow, living weather, thunderstorms | Bruno Simon, folio-2025 (MIT): https://github.com/brunosimon/folio-2025/tree/main/sources/Game | Ideas only. His code targets three.js r187 with WebGPU and TSL, ours is WebGL and GLSL (r188), so nothing can be copied as is. If code is ever adapted, keep his MIT notice. |
| The cliff (grass lip, soil band, pale rock in layers, several hanging peaks) and the colours of grass, soil and rock | *Sky Realms* by Harmashyn, a free pack of floating island models: https://harmashyn.itch.io/sky-realms | The look only (D27): shapes rebuilt procedurally, colours sampled from its atlas and then tuned by the author. No model or texture of the pack is in the game; its licence forbids redistributing them as assets. |
| Mist as a veil in the surface shaders (height fog with drifting noise, no fog geometry) | "Three.js Fog Hacks" by snayss: https://snayss.medium.com/three-js-fog-hacks-fc0b42f63386 and the pen "High-Performance Ground Fog for Games": https://codepen.io/the-red-reddington/full/wBGQQwO | The idea only: patch the fog step of existing materials, fade by height, break it up with scrolling noise. Ours is limited to the surroundings of water through the water mask and uses the game's own value noise; no code was copied. |

Add a row here whenever a feature is modelled on someone else's work.

## 7. Technical design

| Area | Choice |
| --- | --- |
| Rendering | three.js r188 (D30), WebGL 2, `MeshLambertMaterial` + shader patches, bloom via `EffectComposer` |
| Modules | Plain ES modules, import map to `vendor/three` (and `vendor/tweakpane` for the developer panel), no bundler. The layout and what each file is responsible for: `docs/STRUCTURE.md` (keep it in step with every structural change) |
| Assets | `.glb` per model + shared `.webp` textures in `assets/models` |
| State | `environment` (atmosphere, audio), `brushSettings` (per tool) and `editing` (tool in hand), plain objects in `core/state.js` |
| Types | JavaScript checked by the TypeScript compiler through `jsconfig.json` (`checkJs`, strict mode); the shared shapes (garden item, model definition, tool, brush, settings, save) are declared in `src/types.d.ts` and referenced from JSDoc. `npx tsc -p jsconfig.json` must print nothing. TypeScript itself is planned for the near future (decided by the author on 20 December), so code is written to type cleanly: named exports, declared fields, no properties added on the fly |
| Tests | `tools/smoke_test.mjs` (Playwright): paint, undo, grass not piling up when painted over, pond, waterfall, snow track, living weather, thunderstorm, terrain, flowers in winter, glow preview, erase, orbit by dragging the sky, light shafts, reload, new island in another size, the bed under water and the Water brush digging it deeper while held, the eraser filling it, the wave shader reading the wind and the pointer trail, foam where a rock stands in water, the Water brush's Density, its reeds in the shallows and its lilies and duckweed on the water only, tall grass replacing short, the tool panel showing the brush settings, a save in the old format loading converted, switching languages (Polish, the French percent, the choice surviving a reload), the start screen (opened from the main menu button, a language chosen there, half resolution behind it, Escape back to the garden; a first visit with the starter garden behind it, no Continue and Escape doing nothing, the way in through New island; an empty island shown as it is) |

### Performance budget (target: 60 fps, 1080p, integrated GPU)

| Budget | Limit | Enforced by |
| --- | --- | --- |
| Painted triangles | 3.4 M small, 5.6 M medium, 10 M large island (D24) | `TRIANGLE_BUDGETS` / `TRIANGLE_BUDGET` in `config/island.js`, brushes stop and show a hint |
| Draw calls | about 2 per model part in use (colour + shadow) | instancing |
| Point lights | 6, fixed; the glow preview borrows one of them | `MAX_GLOW_LIGHTS` pool (`world/sky/lights.js`) |
| Directional lights | 2: sun or moon (with shadows) and lightning (no shadows, dark between strikes) | `world/sky/sky.js` |
| Effect particles | 72 clouds, 1024 burst particles, 16 butterflies and moths | constants in `world/effects/particles.js` |
| Fireflies | 1186 grown by the island (`FIREFLY.limit`, the author's value); the sprite buffer holds 1500 | `MAX_FIREFLIES` |
| Mist over water | 1 draw call, at most 400 soft sprites, drawn only while mist shows | `MAX_PUFFS` in `world/effects/pondMist.js` |
| Wind streaks | 1 draw call, 12 ribbons, 576 triangles, hidden when there is no wind | constants in `world/effects/particles.js` |
| Waterfalls | 2 draw calls and 700 points for all falls together | constants in `world/effects/waterfalls.js` |
| Wild mushrooms | 4 draw calls, at most 300 mushrooms (160 to 880 triangles each, the bracket 3,216), outside the painted-triangle budget, only in autumn | `MUSHROOM.limit`, `world/effects/wildMushrooms.js` |
| Foam and rings in water | no draw call: one more texture read per water pixel; a 512 px map redrawn on the CPU when the garden or the water changed, at most every 6 frames | `world/effects/waterContact.js` |
| Rainbow | 1 draw call on the waterfall curtain's geometry, drawn only while a rainbow shows; pixels outside the band are discarded | `world/effects/rainbow.js` |
| Ground | 1 draw call, 17,920 triangles; vertices and normals recomputed on the CPU per dab of the terrain brush, never per frame | `world/island/island.js` |
| Snowdrifts | 1 draw call, 18,000 triangles, one 128 x 128 height map rebuilt on garden or wind change, hidden outside winter | constants in `world/effects/snowdrifts.js` |
| Tilt-shift | 1 full-screen pass, 17 texture reads per blurred pixel, 1 in the sharp band | shader in `core/postprocessing.js` |
| Light shafts | 1 full-screen pass, 25 texture reads per pixel, only while a low sun is in view | shader in `core/postprocessing.js` |
| Shadow map | 2048 px, updated every other frame | `core/frameLoop.js` |
| Antialiasing | FXAA, one pass over the finished picture; the scene target is not multisampled (D23) | `core/postprocessing.js` |
| Per-frame CPU | independent of object count | GPU animation only |
| Download | about 12 MB assets, textures at most 1024 px | `tools/build_assets.py` |

If frames stay slow for a few seconds the game lowers the render resolution step by step, then
turns off light shafts (if they are showing), tilt-shift, then bloom and finally shadows (`adaptQuality`).

## 8. Milestones

Each milestone ends in a playable build. Order inside a milestone is a suggestion.

### M0: Proof of concept (done)

Single-file prototype with primitive shapes: grass, path, stones, pond detection, lanterns, undo.
Kept in `docs/poc/index.html`.

### M1: Foundation (done)

- Asset pipeline: raw glTF pack → GLB + shared WebP.
- Instanced pools with GPU wind, pop-in, tint and fullness.
- Ten brushes with 1 to 4 controls each, brush cursor, keyboard brush size.
- Ground / water masks, pond from a rock loop, water brush, eraser, 25-step undo.
- Sky, time of day, auto day cycle, seasons, weather, wind.
- Glow lights and fireflies.
- Procedural music, ambience and brush sounds.
- Autosave, starter garden, photo, adaptive quality, smoke test.

### M2: Look and feel (done; two items moved to M3)

- Bloom on glows, fireflies, sun and moon (HDR target, threshold 1.0, half-resolution blur).
- Clouds drifting below the island; moon disc.
- Grass fringe over the island rim; grass tufts settle against painted rocks.
- Water: sandy shoreline, a little sky reflection, raindrop rings in rain.
- Particle bursts when planting. (Trees also shed single large leaves in strong wind; removed in M3 at the author's request: they looked artificial.)
- Brush preview: a faint ghost of the tree or plant the next click will place.
- Ambient life: butterflies by day, moths around glow lights at night.
- Pointer trail: the cursor paints a 128 x 128 lean field like a brush. Grass under it lies down
  fast in the direction of travel, each blade at its own angle, then rises slowly, leaving a fading
  trail; trees and bushes only ease into a nod. Blades bend along an arc and keep their length.
  All twelve parameters are live sliders in the developer panel.
- Logo and favicon (first an SVG; replaced in December by the author's `assets/logo.png` and `assets/wordmark.png`).
- Tone mapping switched from ACES to Khronos Neutral so pastel colours survive bloom.
- Developer panel (backquote key or `?dev`): FPS, frame time, draw calls, triangles, budget use,
  lights, resolution, effects, GPU resources and JS memory, each with a one-line explanation.
  Rebuilt with Tweakpane in M3 (22 December, see the M3 list).

### M3: More to paint (in progress)

- Soft light shafts at dawn and dusk (built, waiting for the author's verdict; decision D16): while
  the sun is low (from the horizon to about 25 degrees up) and in front of the camera, one pass
  between bloom and tilt-shift smears the bright sky around the sun along rays from it, so trees and
  cliffs in front of the sun cut dark gaps into the glow. They show when the camera looks towards the
  horizon and fade as the sun leaves the screen; rain, snow and mist weaken them. Strength, length,
  threshold and decay are live sliders in the developer panel (`SHAFT_TUNING`).
- Hand-drawn icon set (moved from M2: needs an illustrator or a dedicated pass).
- Waterfalls (done, tuned by the author): where painted water reaches the island rim, it spills over the edge.
  - Detection: sample the water mask along the rim (`edgeRadius()`); each contiguous wet stretch becomes
    one fall whose width follows the stretch. Recomputed when water is painted, erased or undone.
  - Look: a falling sheet with scrolling streaks that thins and breaks up on the way down, foam at
    the lip and along the sheet edges, fine droplets and mist that drift with the wind and fade
    into the clouds below. It has to read as natural water, not a flat blue strip.
  - Extras: day / night and weather tint from the pond shader, a soft waterfall sound that grows
    with the total width, rim boulders and grass fringe parted where the water leaves.
  - Budget: one draw call for all sheets, one point cloud for droplets and mist, no per-frame CPU.
  - As built (`src/world/effects/waterfalls.js`): one curtain mesh hangs around the whole rim and is cut down to the
    wet stretches by a per-vertex wetness value, so adding a fall costs nothing; 700 pooled points
    are shared between droplets and mist. The rim is rescanned (256 mask reads) only when the
    water mask changes. Height, reach, speed, breakup, foam and mist are live sliders in the
    developer panel (`FALL_TUNING`).
- Atmosphere pass, ideas from Bruno Simon's folio-2025 (see Inspirations), in suggested order:
  - Tilt-shift (done, tuned by the author): soft blur at the top and
    bottom of the screen so the island reads as a miniature. One extra full-screen pass in `core/postprocessing.js`
    between bloom and output, 16 taps, early exit inside the sharp band. Blur, focus, band and
    falloff are live sliders in the developer panel (`TILT_TUNING`). Adaptive quality drops it
    first, before bloom (see D11).
  - Travelling wind (done, tuned by the author): plant sway is driven by a scrolling
    noise map so gusts roll across the grass as visible wave fronts instead of every clump swaying
    on its own. A 64 x 64 random texture read twice per vertex in `world/garden/foliageMaterial.js`, in a frame aligned
    with the wind; the scroll offset is accumulated on the CPU so changing wind strength or
    direction never makes the gusts jump. Gust, size, stretch, speed and sway are live sliders in
    the developer panel (`WIND_TUNING`).
  - Tracks in snow (done, tuned by the author): while snow lies on the ground (winter, or
    snowfall in any season) the cursor presses a track into it. A second, slow 128 x 128 field in
    `world/effects/pointerTrail.js`, updated in the same pass as the lean field: pressed at once, filled in again over
    `fill` seconds (in a fifth of that, about 4 seconds, while the eraser is selected, because it sweeps large areas).
    The ground shader draws packed, shadowed snow with a pale ridge; grass and small
    plants in a track stay flattened and lose their snow. Width, depth and fill time are live
    sliders in the developer panel (`SNOW_TUNING`). Not done: tracks do not fill faster in snowfall.
  - Winter water (built and published; icicles lengthened at the author's request): in winter ponds freeze into a still sheet of
    ice with frosted patches, cracks and snow along the shore, and waterfalls freeze into a shelf of
    ice with icicles: their clock stops, the spray and the sound fade out. Driven by one eased
    uniform (`uIce`, winter only: snowfall in other seasons leaves water open). All year, a few
    ripple bands now follow the shoreline. Icicle length, thickness and shelf height are live sliders
    in the developer panel (`ICE_TUNING`).
  - Deep winter (built and published; third drift version, which the author called "not bad"; decision D12): snow caps on whatever faces the
    sky (rock tops, branches, leaf clumps, grass tips), an even snow cover on the ground in the same
    colour as the drifts (so erasing plants uncovers clean snow, not stains), and
    snowdrifts (`src/world/effects/snowdrifts.js`) that swell in winter: 20 wide, lumpy mounds on open ground plus one
    wind-blown drift against every tree, bush and rock, short on the windward side with a long tail
    downwind, deep enough to bury the foot of the obstacle. Every drift starts and ends with zero
    slope. All drifts are summed into one 128 x 128 height map, so neighbours melt into a single
    surface with a smooth saddle between their crests; the map displaces one polar grid whose outer
    ring is the island outline, so the snow ends exactly at the rim. It stays off water and the
    pointer track carves a groove in it. Thin parts of the sheet fade in, so a drift has no outline
    and a pressed track has no hard edge.
    `caps` and `drifts` sliders sit with the track sliders (`SNOW_TUNING`).
  - Wind streaks (done, tuned by the author): a pool of 12 thin white ribbons (`src/world/effects/particles.js`)
    that drift across the island along the wind. The author tuned them to be few, slow and faint,
    and visible in any wind (threshold 0), fading out only as the wind drops to nothing.
    Each ribbon rides its own gently curved lane, tapers at both ends and always faces the camera.
    The pool is stateless (lane and timing come from a seed in the vertex shader) and is not drawn
    at all with the wind at zero. Sliders in the developer panel (`STREAK_TUNING`).
  - Living weather (done, accepted by the author at the default values; decision D13): a fifth Weather choice,
    "Changing". One slowly drifting humidity value (three summed sine waves on a clock that starts at
    a random point each session, `src/world/sky/sky.js`) decides the weather: high = rain, or snow in winter;
    low = mist; in between = clear. So snow falls only in winter and rain only in the other seasons
    (the author's rule). Every spell ramps up from nothing and back, and the Intensity slider caps
    how rough it gets. Temperature and cloud values from the original idea were left out: the season
    already decides rain or snow. Pace, wetness and mist are live sliders in the developer panel
    (`WEATHER_TUNING`). The dot does not show which weather is in effect at the moment.
  - Thunderstorms (done, tuned by the author; decision D14): in rain at
    intensity 0.7 or more, chosen by hand or reached by the living weather, lightning strikes every
    27 seconds on average. Every strike comes from a random side, low in the sky, and lights that side
    of the island (the author's request): one directional light without shadows that stays in the
    scene, dark between strikes, so a strike never recompiles shaders. The flash has a soft shape
    on purpose: two pulses with an 80 ms rise, a slight glow of the whole sky, no drawn bolt and no hard flicker, and it is switched
    off entirely when the system asks for reduced motion (`prefers-reduced-motion`). Thunder is
    synthesized (low-passed noise, `thunder()` in `src/audio/gardenAudio.js`) and arrives 1 to 4 seconds later,
    quieter the longer the wait. Threshold, gap, flash and thunder loudness are live sliders in the
    developer panel (`STORM_TUNING`); the author set the flash bright (1.8) and the strikes rare.
- Glow light preview (author's idea; built, waiting for the author's verdict): with the Glow light
  brush selected, the cursor carries a live light and orb over the island, using the current size,
  brightness and colour, so the result is visible before the click. It borrows a pooled light
  (`lights.preview`, assigned in `PlacedLights.sync()`): a free one, or with all six placed the oldest, which is
  the one the click would recycle, so the preview also shows which light will go out. Glow lights
  no longer pop (the author's request): a light that is placed, erased, recycled or lent to the
  preview fades over `fade` seconds (`GLOW_TUNING`, slider in the developer panel); with six placed
  the oldest fades out first and only then the preview fades in. The click turns the preview itself
  into the light, so it stays lit. It hides right
  on top of the newest light (a fresh click would otherwise look twice as bright until the cursor
  moves) and is left out of photos and saves. Rejected: a seventh pooled light kept for the preview
  (one more light in every lit pixel's shader all the time, and it would not show the recycling).
- The rest of the pack (built, waiting for the author's verdict), with no new control. Every model
  of the pack is now in use except the five petals.
  - Petals (`Petal_1` to `Petal_5`): tried as patches of fallen petals dropped by the Flowers brush
    and removed at the author's request: too much, and mostly hidden when the flowers stand in
    grass. The files stay in `assets/models`, unused.
  - Wide and thin path stones: above Width 0.8 the stone paths use the pack's larger stone groups
    (twice the footprint, two wide to one thin) at half the scale, so a wide path is made of more
    stones instead of ever bigger ones. These groups have 1,800 to 3,500 triangles each (a small
    group has about 1,000), all counted by the triangle budget.
  - `Plant_7` (the small version of the dark leafy plant) joins the Leafy plant mix.
  - Path stones and pebbles have their near-black sides and undersides lifted in the shader
    (`BG_STONE`): the author found the gaps between the stones too dark against the ground.
- Terrain brush (built, waiting for the author's verdict; decision D17): gentle hills and hollows with
  three controls (Brush, Strength, Mode: raise, lower, smooth). Plants, rocks, paths, fireflies, glow
  lights, the brush cursor and the snowdrifts all follow the ground. Undo and autosave cover it.
  Not done: butterflies, weather particles and wind streaks ignore the hills; holding the button
  still does not keep raising (the brush works per step of pointer travel, like every other brush).
- Island sizes (built, waiting for the author's verdict; decision D18): small, medium and large
  (radius 7, 9 and 12; the island so far is the medium one). "New island" opens a dialog with the
  three sizes and "Keep my garden"; the size applies to the new, empty island only. Cliff depth, rim
  boulders, grass fringe, camera range, shadow area, weather box, clouds, butterflies, wind streaks,
  open-ground drifts and the starter garden scale with the radius. A choice of island shapes is not
  built: it can follow, the outline is one function (`edgeRadius`).
- Lanterns, fences, benches (needs new models).
- Performance pass (started 22 December; the author: on the large island grass alone filled the
  triangle budget, and 6 million triangles ran at 45 to 50 fps). Done: grass keeps a least distance
  (see Tools); FXAA instead of 4x MSAA (D23). Temporary: a "Performance experiments" section in the
  developer panel (`PERF_TUNING`: adaptive quality, grass visible, grass shadows, antialiasing,
  resolution) used for the measurements. Grass keeps its shadows: with FXAA the same island holds
  the 60 fps cap with them and without them (the author, 22 December), so turning them off buys
  nothing measurable. At the cap the frame rate hides the headroom left; a GPU frame timer (see the
  developer panel rebuild, built) now shows it. Done next: a triangle budget per island size,
  measured with that timer (D24). Per-instance culling with InstancedMesh2 was tried and removed
  (D25). Done: grass and flowers simplified to half their triangles (D26). Still possible later: a
  lower fixed cost of the full-screen passes, and simplified trees, bushes and rocks.
- Developer panel rebuild: **built on 22 December** (`src/dev/devPanel.js`, `src/dev/gpuTimer.js`,
  `vendor/tweakpane/`). Tweakpane 4.0.5 with Essentials 0.2.1, vendored and mapped in the import map.
  On top, always visible: the Essentials FPS graph, then one-minute graphs (one sample every half
  second) of frame time, GPU time, draw calls, triangles, geometries, textures, shader programs and JS
  memory, the current value in bold under each name; a graph's top only rises, so a past peak stays visible.
  The frame rate also stands in the panel's title. At the author's request (22 December, after
  v0.3.2): the game's colours (Tweakpane's theme mapped to `styles/tokens.css`), every number in bold
  white, sliders like the game's (teal fill, round white knob), and 0 / 1 values as on / off switches
  (a step of 1 over a 0 to 1 range; the game still reads 0 or 1). Also at his request: "Copy
  measurements and settings" under the graphs copies a plain-text report of the last 5 seconds
  (averaged FPS, frame and GPU time, worst frame, per-frame counters) with everything that moves the
  frame rate (island size, painted triangles, screen and pixel ratio, camera distance, effects, the
  performance experiments, grass spacing, season, weather, time, wind, the GPU's name), so a
  measurement is one click and one paste.
  Under it, tabs: Performance (the experiments, then the state of the garden and renderer), Effects,
  Wind, Weather, Grass, Island (the cliff's shape and colours; the colours of plants, ground and
  boulders, with colour pickers); the first section of each tab starts open, only the tabs scroll. Every row
  explains itself on hover (desktop only; there is no hover on touch screens). Values are stored
  under the same keys as before, so tuned values survive the change; "Copy values as JSON" replaces
  the old JSON box. Switches and choices have a step of 1 (a fifth, optional field in a `*_TUNING` entry). Both
  panes collapse by their title, which is how to make room on a phone. Not built: Needle Inspector and
  Spector.js (Chrome extensions, nothing in the game) and the A/B button (not chosen). Known limit:
  the graphs' range is set through Tweakpane internals (marked shortcut in the code), to recheck when
  Tweakpane is updated. The author's request that led to it:
- Developer panel rebuild (the author, 22 December): with more and more settings the panel is hard
  to use; he has to scroll a long list and cannot see how a change affects the frame rate. Wanted: a
  parameter panel for changing values live, joined with an inspector that finds memory leaks, shader
  problems and a growing number of draw calls. **Decided by the author (22 December): build it first
  in the next session, before the measurements of the performance pass**, because every measurement
  now takes longer and longer (for example how the "Performance experiments" switches really change
  the frame rate). His choices:
  - Library: Tweakpane (about 30 KB, vendored into `vendor/`, no CDN) with its Essentials plugin for
    the FPS graph. Rejected: lil-gui (about 5 KB, the one three.js's own examples use, but folders and
    plain controls only; the graph would be hand-written) and Leva (React only, against D19).
    `config/tuning.js` stays the one source of every value; the panel is generated from its tables.
  - Layout: the measurements always visible at the top, tabs under them (performance, effects,
    weather, grass and so on), so nothing needs scrolling. Wider than today: about 30 percent of the
    screen width on a desktop, and fully usable on phones and tablets, where it may take the whole
    width (he wants to use it there too).
  - The top shows: an FPS graph over the last seconds, GPU time per frame in milliseconds
    (`EXT_disjoint_timer_query_webgl2`; visible even at the 60 fps cap, so it shows the headroom;
    the extension exists in desktop Chrome, not everywhere, so the panel must say when it is missing),
    and counters with a short history (draw calls, triangles, geometries, textures, shader programs,
    JS memory), so a value that only grows stands out as a leak. Not chosen: an A/B button that
    measures 5 seconds of each setting.
  - Inspector. Needle Inspector (Chrome extension, free; its Pro version adds memory and leak tools,
    live editing on development servers): scene hierarchy and live property editing of any three.js
    page, no code in the game. Spector.js (Chrome extension): one frame captured call by call, for
    draw calls and shaders. Inside the panel itself: counters with a short history (draw calls,
    triangles, geometries, textures, shader programs, JS memory), so a value that only grows stands
    out as a leak.
  - The extensions run in Chrome on the author's machine; the agent can drive them through Claude in
    Chrome when needed.

### M4: Custom models (roadmap item)

- Drag and drop a `.glb` / `.gltf` onto the page to create a custom brush.
- Then FBX and OBJ through three.js loaders, normalised to the same internal form.
- Per-model settings: scale, sway, casts shadow. Stored in IndexedDB with the garden.
- Triangle and texture limits with a clear message when a model is too heavy.

### M5: Sharing

- Export / import a garden as a file; shareable link for small gardens.
- Photo mode: hidden UI, depth of field, aspect ratio frames, short turntable video.

### M6: Touch, accessibility, languages

- Touch gestures tuned for phones and tablets, larger hit targets, portrait layout.
- Full keyboard control, visible focus everywhere, reduced-motion mode, colour-blind safe palettes.
- Languages: done early, in M3 (D20): English, Polish, German, Spanish, French.

### M7: Release

- GitHub Pages deployment workflow, social preview image.
- Offline support (service worker).
- Level of detail for trees if gardens grow larger.

## 9. Decision log

Each entry: what was chosen, why, what it costs, and what it means long term.

### D1: Model format: GLB with shared external WebP textures

- **Pros:** glTF is the format three.js is built around (fastest to parse, materials map one to one).
  One request per model; each texture is downloaded and uploaded to the GPU once even though
  dozens of models use it. Pack shrank from about 50 MB (glTF + PNG) to about 12 MB.
- **Cons:** A `.glb` that points at external images is less portable than a fully embedded one.
  WebP is referenced by plain URI rather than through `EXT_texture_webp`, which strict validators flag.
- **Rejected:** FBX and OBJ (slower loaders, larger files, weaker material support); fully embedded
  GLB (the bark textures would be duplicated in 20 files).
- **Long term:** M4 imports FBX / OBJ by converting them to the same internal form at load time,
  so the runtime keeps a single code path. Move to KTX2 / Basis textures if GPU memory becomes a limit.

### D2: No build step, three.js vendored in the repository

- **Pros:** Clone, serve, play. Works offline and behind firewalls that block CDNs (the first
  build used a CDN and hung on the loading screen where it was unreachable). GitHub Pages can host the repo as is.
- **Cons:** About 0.8 MB of third-party code in the repo; upgrading three.js means copying four
  files by hand; no minification of game code or tree shaking. (Type checking needs no build: see D19.)
- **Long term:** The code is now about 3,600 lines in 60 modules and TypeScript is planned (D19): that
  migration is the point where a build step (Vite and npm) arrives. The module layout already matches
  what Vite expects, so the switch is mostly configuration.

### D3: Built-in Lambert material with shader patches

- **Pros:** Lights, shadows, fog and tone mapping keep working for free; one small patch adds wind,
  pop-in, tint and snow to every model; cheaper per pixel than the PBR material the pack ships with.
- **Cons:** `onBeforeCompile` depends on three.js shader chunk names, so a three.js upgrade can break
  it. Normal maps from the pack are not used.
- **Long term:** Check `world/garden/foliageMaterial.js` first after every three.js upgrade. A move to WebGPU / TSL
  would mean rewriting this one file.

### D4: Canvas masks for dirt and water

- **Pros:** Any shape, soft edges, trivial undo and save, one extra texture read per pixel.
- **Cons:** Resolution is fixed (512 px, about 4 cm per pixel); water has no depth or real shoreline
  geometry; mask undo snapshots cost about 1 MB each.
- **Long term:** Enough for a flat island. Terrain (M3) would add a height mask with the same class.

### D5: Six pooled point lights

- **Pros:** Real light on the grass with a constant shader cost; adding or erasing a light never
  recompiles materials, so there is no hitch.
- **Cons:** A hard limit the player can hit; the seventh light replaces the oldest.
- **Long term:** For many lights, bake glow into a light mask texture (same idea as D4) or use
  clustered lighting when moving to WebGPU.

### D6: Procedural audio

- **Pros:** Zero bytes to download, no licences, never loops audibly, reacts to weather and time.
- **Cons:** Sounds simple; no recorded instruments or nature recordings.
- **Long term:** The `GardenAudio` buses (music, sounds) stay if recorded tracks replace the synth.
  The author plans to add `.mp3` files (interface clicks, rustling grass, forest, waterfall, maybe
  music): they add download size and need a licence note per file in the README, and the synth can
  stay as the fallback while a file loads or is missing.

### D7: Autosave to localStorage

- **Pros:** Works everywhere with a few lines; no permissions.
- **Cons:** About 5 MB per site, one garden per browser, cleared with site data.
- **Long term:** M4 needs IndexedDB for imported models; move the save there at the same time and
  add export to a file (M5).

### D8: Flat island top

- **Pros:** Exact, free picking; every brush places at `y = 0`; masks map directly to the surface.
- **Cons:** No hills, valleys or cliffs on top.
- **Long term:** Superseded by D17 (19 December): the top can now be sculpted into gentle hills.

### D9: Raw pack ignored, optimized assets committed

- **Pros:** The repository stays small (about 12 MB of assets instead of about 150 MB of FBX, OBJ, glTF and PNG).
- **Cons:** A fresh clone cannot rebuild assets without downloading the pack again.
- **Long term:** Document the pack source in the README (done). Consider Git LFS only if assets
  pass about 100 MB.

### D10: Bloom on by default, switched off automatically

- **Pros:** Nights look the way the game is meant to look without the player finding a setting;
  no fifth control in the Island panel (pillar 1).
- **Cons:** Costs an HDR render target (multisampled until D23) plus the blur passes on every frame; weak GPUs
  pay for it for the first few seconds until adaptive quality turns it off; no manual override.
- **Long term:** If players ask for control, a single "Effects" toggle would have to replace one of
  the four Island controls. Any new custom shader must include the tone mapping chunk (see AGENTS.md).

### D11: Tilt-shift as a screen-space pass, on by default, tied to bloom

- **Pros:** One cheap pass gives the miniature look everywhere, with no depth buffer read and no
  change to any material. It runs before tone mapping, so bright glows blur correctly. No new
  control in the UI (pillar 1); it is the first effect adaptive quality removes.
- **Cons:** The blur follows screen height, not real distance: a tall tree in the foreground blurs
  at its top even though it is "in focus". It lives in the bloom composer, so once adaptive quality
  turns bloom off, tilt-shift is gone too. No manual override for players who dislike blur.
- **Long term:** Photo mode (M5) plans real depth of field; that would replace this pass with a
  depth-based one. If bloom and tilt-shift must be switchable separately, always render through the
  composer and toggle the passes instead of bypassing it.

### D12: Winter depth: shader snow caps plus decorative drift mounds

- **Chosen by the author** over caps only or mounds only.
- **Pros:** Caps cost nothing and work on every model, present and future. The mounds give real
  volume for one draw call. Neither touches painting: the island top stays flat for picking (D8).
- **Cons:** Grass and flowers poke through the drifts instead of being buried. Only the first 200
  trees, bushes and rocks get a blown drift. Two more sliders' worth of look to keep balanced with
  the season tint. (The first version used dome-shaped mounds in a fixed layout; the author
  rejected it as "pancakes": drifts must slope gently and pile up against obstacles. The second
  used one mesh per drift: they intersected instead of merging and their flat skirts stuck out past
  the rim, hence the single height map.)
- **Long term:** A terrain brush (D8) must lift the snow sheet to the terrain height: one more
  height lookup in its vertex shader.

### D13: Living weather as a fifth Weather choice, tied to the season

- **Chosen by the author** over an "Auto" toggle in Season & weather or one switch shared with the day cycle.
- **Pros:** No new control: the Season & weather panel keeps its last free slot (pillar 1).
  "Weather: changing" reads naturally next to clear, rain, snow and mist. Snow only in winter and
  rain only in spring, summer and autumn keeps the seasons' character.
- **Cons:** The dot cannot show which weather is in effect right now. Intensity changes meaning
  while Changing is selected (a cap, not the current strength). Five dots are the most the row
  holds comfortably. Summer snow or winter rain need a manual choice.
- **Long term:** Thunderstorms can hang on the same humidity value (its peaks). A future automatic
  season cycle would need its own control; the free slot is still there for it.

### D14: Lightning as a soft-shaped, directional flash without shadows

- **Chosen by the author:** the soft-shaped flash over a sharp, realistic one; then light from the
  side of the strike; then no shadows from it.
- **Pros:** The lit side of cliffs, trunks and crowns shows where the strike was. No cost between
  strikes and no frame dip at the moment of a strike. The soft rise avoids hard flicker, and the
  flash is off under `prefers-reduced-motion`.
- **Cons:** Flat grass shows the direction weakly (flat top, softened foliage normals). No long
  shadows pointing away from the strike. One more directional light in every lit pixel's shader.
  At the author's brightness (1.8) the flash is strong, so the reduced-motion switch matters.
- **Long term:** Shadows from the bolt can be added later (a second shadow map during a flash, one
  more effect for adaptive quality to drop). M6 can reuse the reduced-motion check.

### D15: Own character; the inspiring video is a starting point, not the target

- **Chosen by the author:** the game should move away from the look of the video it started from.
  The video is one inspiration among others, and the measure of success is that the author likes
  the game.
- **Pros:** The game becomes recognisably its own, and nobody can call it a clone when it is shown
  around. Design questions are settled by the author's taste, not by comparing with screenshots.
- **Cons:** More design work (palette, UI, icons, island shapes) with no reference to copy from.
- **Long term:** When a choice comes up, do not argue from "the video does it this way". The
  hand-drawn icon set and other island shapes (M3) are the natural places to start diverging.

### D16: Light shafts as a screen-space radial blur of the sky around the sun

- **Pros:** One pass, no extra render of the scene and no change to any material. Costs nothing
  outside dawn and dusk, or when the sun is behind the camera: the pass is skipped. Occlusion comes
  for free from the picture itself, so every model, present and future, cuts the light.
- **Cons:** Screen-space only: with the sun off screen the shafts fade out, and from the default
  high camera they are rarely seen until the player looks towards the horizon. 25 texture reads per
  pixel while showing. Bright things other than the sky (glow orbs, fireflies) smear a little too.
  They live in the bloom composer, like tilt-shift: no bloom, no shafts.
- **Rejected:** volumetric cones or cards in the scene (they look fake from above and need
  per-tree placement); a separate occlusion render (twice the draw calls at dawn and dusk).
- **Long term:** Moon shafts or shafts from glow lights would reuse the same pass with another
  source point. A terrain brush changes nothing here.

### D17: Terrain as gentle hills on a CPU height grid; flat rim, level water

- **Chosen by the author** (19 December): gentle hills over full sculpting with steep slopes, and
  water that stays flat at zero over water that follows the terrain. This replaces D8.
- **Pros:** The rim, cliff, waterfalls, ponds, ice and the rock-loop pond keep working unchanged.
  No shader of any placed model changed: items carry their height in the instance matrix, so there
  is no cost per frame, only per dab of the brush (the whole grid is re-limited and every item
  re-seated on each dab: a few milliseconds).
- **Cons:** No cliffs or terraces on top, no lake on a hill. Flat-based models (grass clumps, stones)
  do not tilt with the slope, so on the steepest slopes their feet show or sink a little. A hollow
  next to a pond leaves the water sheet hanging over its edge. (The first version had no slope
  limit and picked by fixed-point steps: water in a hill made a well with vertical walls, and the
  cursor jumped on steep ground. Hence the limit and the ray walk.)
- **Long term:** Steeper terrain later means the same grid with higher limits plus a ray march for
  picking and tilting of items; water at several levels would need a level per pond. Bigger islands
  must scale the grid with the island, or the 17 cm cells grow.

### D18: Three island sizes, chosen with "New island" and applied by loading the page again

- **Chosen by the author** (19 December): a choice of size over one bigger island or sizes plus
  shapes; the size applies to a new island only, not to the garden in progress; radii 7, 9, 12.
- **How:** the size is one stored number (`brush-garden-size`) read once in `config/island.js`.
  Picking another size stores it with an empty garden and reloads the page; picking the current
  size clears the island in place, as before.
- **Pros:** No code rebuilds the world at runtime: every module keeps treating the radius as a
  constant, so nothing can be left over from the old size. Existing saves stay valid as the medium
  island. No fifth control in the Island panel: the dialog replaces the browser's confirm box.
- **Cons:** Changing size loads the page again and shows the start screen once more. The paint masks and
  the terrain grid keep their resolution, so on the large island pond and path edges are about a
  third softer and terrain cells are 22 cm. (Until D24 the triangle budget was the same for every
  size, so a densely planted large island ran out first; it now follows the area.) The
  shadow map covers a larger area there, so shadows are slightly softer.
- **Long term:** Island shapes need `edgeRadius` to depend on a stored shape the same way. Exporting a
  garden (M5) must write the size with it. Resizing a garden in progress would need the runtime
  rebuild this decision avoids.

### D19: Stay on plain three.js; restructure for readability instead of moving to React Three Fiber

- **Chosen by the author** (20 December) after weighing a move to R3F. His priorities: frame rate
  first, then maintainability, ready-made building blocks, and code that developers can read and change.
- **Why not R3F:** it renders through the same three.js, so it cannot raise the frame rate, and its
  declarative instancing costs CPU where this game needs none (thousands of grass clumps). The custom
  shaders, masks, terrain and pools would stay imperative inside it. It needs a build step (against D2).
- **What was done instead:** the code was split by responsibility into `config`, `core`, `world`,
  `brushes`, `editing`, `persistence`, `audio`, `ui`, `dev` (see `docs/STRUCTURE.md`), and the
  abbreviated names were replaced with full ones (garden items, tool settings, model definitions,
  classes and their fields), both with no change in behaviour. Then types: `jsconfig.json` turns on
  type checking of the JavaScript, with the shared shapes in `src/types.d.ts`. Next: the interface
  (styles and icons as files). TypeScript is planned for the near future; the code is being shaped for it.
- **Strict type checking** (the author asked for it on 20 December, right after the first, non-strict
  pass): every parameter has a declared type and `null` has to be handled. Pros: a misspelt field, a
  wrong argument or a forgotten `null` is an error in the editor, and the move to TypeScript becomes a
  change of syntax, not of substance. Cons: a JSDoc line on most functions; a handful of deliberate
  `any` casts remain where a value is built in two steps or the browser API is not in the standard
  types (`world`, the two settings objects, `performance.memory`, `webkitAudioContext`). Long term:
  in TypeScript the same types cost a few characters each and the casts can become proper types.
- **What the renaming cost:** the save format went to version 2 (settings and lights are stored under
  their new names). Old saves are converted on load, but a save written by the new code is not read by
  an older build: going back to an older commit starts with the starter garden.
- **Cons:** about 60 files instead of 13; `git blame` starts over; no drei components.
- **Long term:** React for the interface only stays possible: it would replace `src/ui/` and nothing else.

### D20: Every text in one JavaScript module per language; switched live; chosen in Settings

- **Chosen by the author** (21 December) from three questions, each with the recommended option.
- **Where the texts live:** `src/i18n/en.js` holds every text; `pl.js`, `de.js`, `es.js`, `fr.js` are
  typed against it. Pros: the type check reports a missing, extra or misspelt key in any language, and
  in `config/tools.js` a label or tile name that does not exist; no loading step. Cons: changing a text
  means editing a JavaScript file (no JSON for an outside translator); all five languages load (a few
  kilobytes). Long term: in TypeScript the same check comes for free; a sixth language is one file and
  one line.
- **Changing the language:** applied at once, without reloading. Every part that shows text reads it
  when it draws and draws again on `onLanguageChange`; `index.html` names its texts with `data-text`,
  `data-label`, `data-title`. Pros: no loading screen when switching. Cons: every new text has to follow
  the same rule, or it stays in the old language until the next redraw.
- **Where to choose:** a Language row in the Settings panel, kept after the start screen exists (which
  gets the same choice). The choice is stored in `localStorage` (`brush-garden-language`) and the system
  language is never used.
- Not translated on purpose: the game's name, the developer panel, and the two start-up errors in
  `index.html` (they must work when the game's files fail to load). The author checks the Polish; the
  German, Spanish and French texts were written by the agent and still want a native reader.

### D21: A branch and a pull request for every change; releases tagged by milestone

- **Chosen by the author** (21 December): no more commits straight to `master`; every change gets its
  own branch and a pull request, and releases are tagged so versions are easy to find. Numbering:
  semantic versioning by milestone (his choice over dates or the GDD version): `v0.<milestone>.<release>`,
  so `v0.1.0` = end of M1 (`c62ab3f`), `v0.2.0` = end of M2 (`09280c2`), both tagged afterwards,
  `v0.3.0` = M3 up to the translations (merge of PR #1), then `v0.3.1`, `v0.3.2`... and `v1.0.0` at M7.
- **Pros:** every change has a page with its diff and description; GitHub writes release notes from the
  merged pull requests; the version says how far the game is. **Cons:** a few more commands per change;
  deciding when a release is worth a tag stays a judgement call.
- **Long term:** a GitHub Action can later build and publish each tag (GitHub Pages, M7) and run the
  type check and smoke test on every pull request.

### D22: The start screen is a native modal dialog over the running game

- **Built** (21 December): `<dialog id="startScreen">` opened with `showModal()` as soon as the code has
  loaded (before the 12 MB of models) and from the main menu button. The separate loading screen is gone:
  Continue fills up as the loading bar. The game keeps rendering behind it while OrbitControls'
  `autoRotate` turns the camera.
- **Chosen by the author** (21 December) for the background, from three options each: a live 3D island
  rather than a pre-rendered picture, for new and returning players alike; economy rendering behind it
  (30 fps; at first also half resolution, dropped on 24 December because small bright things such as
  flowers flickered as the island turned; `setEconomy()` in `core/quality.js`, the frame skip in `core/frameLoop.js`,
  adaptive quality paused meanwhile); the start screen at once instead of a loading screen first. On
  22 December: the starter garden is only the background of a first visit, whose way in is New island
  (so it never counts against the player's triangle budget and its island size does not matter); after
  that the player's own island, even an empty one.
- **Pros:** The browser makes the game inert, keeps focus inside, gives Escape and returns focus, so
  there is no hand-written focus trap (Modern Web Guidance, "dialog"). The island behind it is real, with
  wind and the slow orbit. Economy mode draws half as often (and at first a quarter of the pixels, see above): roughly half of
  the GPU work of playing. The language can be chosen while the game loads. The starter garden is never
  saved and never in the undo history.
- **Cons:** Still a running 3D scene: a pre-rendered picture (about 50 KB, GPU idle) would be lighter,
  and would show before the models load; now the screen shows a plain gradient until they have. The
  blur costs a full-screen backdrop filter per frame. Escape gives the page no user activation, so after
  it the sound starts with the first click in the game. The camera keeps the angle it turned to. Picking
  another island size here loads the page again and shows the start screen once more (D18).
- **Long term:** Idea from the author: if performance allows, the start screen could show the island at
  the real time of day and season (more immersion). Garden slots (several saved gardens, M5) fit as more
  buttons in the same column. If weak GPUs struggle, the picture option replaces the reference garden
  without touching the rest.

### D23: FXAA instead of 4x multisampling

- **Measured by the author** (22 December), a densely planted large island, adaptive quality off: no
  antialiasing 60 fps, FXAA 60, MSAA 2x 50 to 56, MSAA 4x (the old default) 40 to 60. Hiding the grass
  gave 60 and half the resolution about 50: the cost was in pixels, and 4x MSAA multiplied the cost of
  every grass pixel in a half-float target.
- **Built:** the scene target has no multisampling; `fxaa` (three.js's FXAAShader, vendored from the
  same release) runs after the output pass. When adaptive quality turns bloom off, the composer is
  skipped and the picture has no antialiasing. (Until 23 December the canvas itself was multisampled for
  that case: Chrome's 4x MSAA, the very cost this decision removed, so adaptive quality's last steps made
  frames slower, not faster. The author's report showed it: everything switched off, 31 fps, GPU 27.5 ms.)
- **Pros:** the frame rate of no antialiasing at the price of one cheap pass; a quarter of the memory
  and bandwidth of the scene target.
- **Cons:** FXAA guesses edges from the finished picture: thin blades can shimmer a little in motion
  and the picture is a touch softer. Not judged by eye in motion yet.
- **Long term:** if the softness bothers, SMAA (three.js addon, three passes) is the next step up;
  MSAA 2x stays one constant away.

### D24: Triangle budget per island size, up to the 60 fps limit of an integrated GPU

- **Measured by the author** (22 December) with the GPU timer of the developer panel, on an integrated
  Intel GPU (Core Ultra class) at 1912 x 1068, large island, dense grass with trees and bushes, FXAA,
  grass shadows on, adaptive quality off, camera at the usual height: GPU time about 10 ms from 2 to
  6 M painted triangles (9.6 to 11.2 ms, noise), then 17.7 to 18.9 ms and 48 to 50 fps at 12 M. So
  about 10 ms is a fixed cost (full-screen passes, shadows, pixels) and triangles add about 1.3 ms per
  million beyond 6 M; the 16.7 ms limit falls near 10 M.
- **Chosen by the author:** the budget at that limit (option A), over a 25 percent margin (2.5, 4.2,
  7.5 M) or no change. Budgets follow the area (radius squared: 49, 81, 144): 3.4 M small, 5.6 M
  medium, 10 M large (`TRIANGLE_BUDGETS`). No existing garden is over its new budget: every size went up.
- **Pros:** every size can be planted equally densely; the large island gets four times the old
  budget. The target machine of this GDD (an integrated GPU) holds 60 fps at a full budget.
- **Cons:** at a full budget there is no headroom on that machine: rain, glows at night, light shafts
  or a camera low over the grass add GPU time and push it below 60 fps, and older integrated GPUs
  get there sooner. Adaptive quality then lowers the resolution and turns effects off, so the game
  stays fluid but softer. Not measured: the camera low over dense grass, Firefox and Safari.
- **Long term:** a budget is hard to lower once gardens fill it (a garden over a lowered budget stops
  growing but stays). Cheaper grass or a lower fixed cost (fewer full-screen passes) are the ways to
  win headroom back. A save holds about 47 bytes per object, so 10 M triangles (about 30,000 objects)
  stay near 1.5 MB, well inside the browser's 5 MB for the save.

### D25: Per-instance culling with InstancedMesh2: tried and removed

- **Why:** the author measured the worst case of D24 (22 December): the large island at 10 M
  painted triangles, camera at the closest zoom and level with the ground: GPU 17.3 ms, 49 fps.
  Every pool was drawn whole (`frustumCulled = false`), so up close the GPU still processed the
  triangles of the whole island.
- **Chosen by the author** from four options (leave it to adaptive quality; split the island into
  about 16 tiles; per-instance culling with a library; a lower budget): the library,
  `@three.ez/instanced-mesh` (InstancedMesh2, MIT), over `cortiz2894/stylized-components`, which is
  React Three Fiber in Next.js (against D19) and draws procedural blades without culling. Grass first,
  then (22 December, after he saw nothing vanish or flicker) every placed model.
- **How it worked:** a BVH of all copies; each frame only the copies in the camera's view were drawn.
  InstancedMesh2 keeps each copy's matrix and per-instance values in textures, so every vertex read
  them with 6 texture fetches instead of plain instance attributes.
- **Measured by the author** (23 December), the same flower-heavy large island at 10.07 M, pixel ratio
  1.00, effects on, adaptive off, the same session, with and without culling (`?nocull`, a temporary
  switch):

  | View | Culling | Drawn | GPU | FPS |
  | --- | --- | --- | --- | --- |
  | From above, far | on | 10.2 M | 37.0 ms | 24.9 |
  | From above, far | off | 10.2 M | 15.7 ms | 54.3 |
  | Level, closest zoom | on | 5.2 M | 20.7 ms | 43.1 |
  | Level, closest zoom | off | 10.2 M | 15.4 ms | 54.0 |

  On his integrated Intel GPU the texture reads cost far more than culling saved: more than twice the
  GPU time from above, and still a third more up close while drawing half the triangles. (The sandbox,
  which renders on the CPU, had shown only about 20 percent more per vertex.)
- **Removed** (23 December): `culledInstancePool.js`, the vendored InstancedMesh2, bvh.js and
  `SortUtils.js`, the `#ifndef` in `foliageMaterial.js` and the switch. `Pool` is again the only pool.
- **Lesson:** measure a new rendering path on the target GPU against the old one, same garden, same
  view, same session, before extending it. A close-up alone looked like a gain because it was taken at
  a lower pixel ratio.
- **Long term:** culling remains possible without textures: about 16 tiles of the island, each a plain
  `InstancedMesh` with its own bounding box, so three.js skips tiles out of view. Gains only views that
  leave part of the island off screen, at the price of more draw calls. Cheaper geometry (simplified
  meshes, level of detail) would help every view.

### D26: Grass and flowers at half their triangles

- **Chosen by the author** (23 December) from four next steps after D25 (tiles for culling, cheaper
  geometry, a lower budget, or moving on to accessibility): cheaper geometry. Then, from renders and
  his own A/B measurement, half the triangles over 30 percent, and the budgets unchanged.
- **Built:** `tools/build_assets.py` runs meshoptimizer's `simplify` on every `Grass_*` and `Flower_*`
  model (`SIMPLIFY_RATIO` 0.5). Only the index buffers change; the vertices stay, so the model's height,
  the wind, the leaf groups for thinning and the tint behave as before. No game code changed:
  `garden.triangles` counts the new, smaller models, so an existing garden costs about half its old budget.
- **Measured by the author** (23 December), the same flower-heavy large island, pixel ratio 1.00,
  effects on, adaptive off:

  | Models | From above | Level, closest zoom | Garden |
  | --- | --- | --- | --- |
  | Original (same morning) | 15.7 ms, 54 fps | 15.4 ms, 54 fps | 10.07 M |
  | Half | 10.9 ms, 60 fps | 12.3 ms, 60 fps | 5.02 M |
  | 30 percent | 11.6 ms, 60 fps | 11.1 ms, 60 fps | 2.98 M |

  Below about 11 ms the fixed cost (full-screen passes, shadows, pixels) is all that is left, so 30
  percent bought nothing more and costs the thinnest stems a little length. Worst frames fell from
  34 to 50 ms to about 17 ms.
- **Pros:** steady 60 fps with headroom for the same garden; twice as many plants fit in each budget.
- **Cons:** a full budget of the new models costs about what a full budget of the old ones did (about
  15.5 ms, 54 fps on his GPU), because the budget counts triangles. Building the assets needs two more
  Python packages (`numpy`, `meshoptimizer`). The old index lists stay in the files as dead bytes.
- **Long term:** trees, bushes and rocks can follow with their own ratio (one more prefix). If a full
  budget must hold 60 fps, lower the budgets by about a quarter (D24 explains why that is hard later).

### D27: Cliff and colours after the Sky Realms pack; trees and flowers store a swatch

- **Question** (the author, 23 December): can the islands of the free *Sky Realms* pack by Harmashyn
  (`SR_01_SmallIsland`, `SR_02_MediumIsland`, `SR_03_StartingIsland`) replace the procedural islands,
  and if not, can their style be carried over?
- **Found:** each island is one mesh with one material and one shared 2048 px colour atlas (3,392,
  3,800 and 5,800 triangles; grass at y = 0). Their outlines are jagged polygons (the medium one an
  oval of 15.8 x 10.4 with terraces), while masks, the terrain grid, water, rim, fringe and waterfalls
  all follow `edgeRadius()`. The top is static, with tufts, roots and the grass lip baked in: no
  sculpting, no seasons, no wind. The licence allows use and changes in games but no redistribution
  of the models as assets and no sublicensing, which a public MIT repository would come close to.
- **Options:** (A) replace the island meshes; (B) the pack's rock from the lip down under our own
  ground, with the outline read from each model; (C) copy the look into the procedural cliff.
- **Chosen by the author:** C, with the pack's colours, and the existing models tuned towards them.
- **Built:**
  - `world/island/cliff.js`: a grass lip, a band of soil with a zigzag lower edge, an optional pale
    ledge, then a height field over a polar grid: a slab under the whole island plus cone-shaped
    peaks, pulled towards horizontal layers and jittered. One flat colour per face, from the top
    rock colour to the deep one over the square root of the depth. Faces that look down or sideways
    are brightened and warmed (`light`, `warm`), because only the dim, lilac sky light reaches them.
  - `CLIFF_TUNING` (shape and four colours) and `COLOUR_TUNING` (grass, wispy grass, bushes, four leaf
    swatches, five flower swatches, the ground of each season, boulders), both in the new Island tab
    of the developer panel. A tuning entry whose name ends in "Colour" gets a colour picker. A cliff
    slider rebuilds the mesh; a colour repaints the running game (`world/colours.js`).
  - Rim boulders: about 84 on the medium island, sunk half-way into the wall at different heights,
    so they read as rock growing out of the island (two tidy rows hid the layers; a sparse row
    looked like stones laid on a shelf, the author).
  - A tree or flower stores the index of its swatch, not a colour (`itemColour()` in
    `world/garden/instancePool.js`; pines show every swatch 30 percent darker; wispy grass has its
    own model tint). Save format 3: older saves are converted by the nearest hue
    (`persistence/saveMigration.js`), the starter garden included.
- **Values:** the cliff's shape and all colours are the author's (his slider and picker values of
  23 December are the defaults). The colours first sampled from the pack's atlas, by area: grass
  #93b828, lip #55801e, soil #824728, rock #c4b79e down to #82817e.
- **Pros:** the island stays procedural: every size, the outline and every system on it work as
  before; no file of the pack is in the repository; the whole palette is tuned live and kept in one
  file; a change of palette repaints old gardens too.
- **Cons:** less hand-made detail than the models (no roots, vines or crystals). The cliff carries
  no snow. The swatch dots of the tool panel are built once at load, so they follow a colour tuned
  in the panel only after a reload. Clover, fern, leafy plants and mushrooms take their colour from
  textures and cannot be tuned. Boulders and the rocks of the rock brush share one colour.
- **Long term:** roots, vines and crystals can come as our own props. A new palette is a change of
  numbers in `config/tuning.js`; because items store swatches, it needs no new save format. If the
  number of swatches ever shrinks, saved indices past the end fall back to the model's tint.
- **Not checked yet:** the small and the large island with these cliff values, autumn and winter
  with the new greens, waterfalls against the new wall.

### D28: The living island: the garden is answered by rules; fireflies are grown, not painted

- **Context (23 December):** the author wants the game to support the cognitive side (cause and
  effect), hold attention and invite experiments, with no score, currency or tasks. Of eight ideas
  (Project doc `claude/IDEAS.md`) he chose the discovery family first.
- **Decided by the author:** (1) rules are hinted, not listed and not fully hidden; the album of
  discoveries comes only after the first three or four phenomena exist; (2) the game places
  fireflies and creatures itself, in its own pool, and the Fireflies brush is removed; (3) the
  island stays natural for now (no glowing plants or crystals); (4) animal models later, he is
  looking for a pack; (5) order: rules and phenomena without new interface, then accessibility,
  then the album.
- **Built first:** wild fireflies (`world/sky/wildFireflies.js`, `FIREFLY_TUNING`, developer panel
  section "Wild fireflies"). A tree with at least 3 other trees within 3.3 units gets 3 fireflies;
  every 1.2 x 1.2 square of water gets one; at most 1186, thinned evenly above that. The island
  looks at the garden every 10 seconds, so they answer a change a little later, not at once.
  These are the author's slider values (23 December), brightness 1.5 included; the sliders for
  brightness and the interval were widened because his values sat at their ends. Positions come
  from a hash of the spot, so fireflies do not jump when the garden changes elsewhere. Season,
  weather and the hour decide whether they show (5.4): summer, no rain, snow or strong wind, and
  only from about 18:00 to about 5:20 (the author's rule; `from` and `until` in `FIREFLY_TUNING`).
- **Built second:** mist over water (`world/effects/pondMist.js`, `MIST_TUNING`, developer panel
  section "Mist over water" in the Weather tab). One point cloud of soft puffs, one per 0.7 square
  of painted water (at most 400), shown on spring and autumn mornings from 4:30 to 8:30 in dry
  weather with the wind at 0.35 or less (gone at 0.65). The Wind slider starts at 0.5, so a new
  player has to calm the air to see it: that is the experiment. Both rules read the water through
  `Mask.paintedSquares()`. A puff is a low, wide patch (the author, after the first version: seen
  along the ground the round puffs hung over the banks like lamps and the charm was gone): round
  from above, a thin band lying on the water from the side (`flat`), a little wider than the water
  it sits on, in a colour close to the fog's.
  Third version, a trial the author asked for (he still saw no mist on the water with the camera
  level, and pointed to two height-fog write-ups, see Inspirations): **a veil drawn by the surfaces
  themselves**. The water, the ground and every model mix their own colour towards the mist colour
  where they are low (`top`) and near water (the water mask read at a coarse mip level, `reach`),
  in drifting patches (`patch`); strength `surface`. `mistChunk` in `world/shaderChunks.js`, used by
  `foliageMaterial.js` and `island.js`. Pros: the water is covered from every angle, banks, rocks and
  flower stems fade into it, no overdraw and nothing to sort. Cons: it is paint on surfaces, not a
  volume, so nothing hangs in the air in front of things (the puffs still do that; `opacity` 0 turns
  them off); one mask read and one noise value per pixel of every model while mist shows (not
  measured on his GPU); the cliff, waterfalls and particles are not veiled. Long term: the same
  chunk can carry ground fog in other weather, or a rainbow's wet haze. The puff defaults are his
  slider values from the second version.
  **Decided by the author (23 December): veil and puffs together**, over the veil alone or the puffs
  alone, with his values as the defaults: calm 0.57, surface 0.8, top 2.87, reach 7 (the veil spreads
  wide over the banks), patch 0.86, puff height 1.8, flat 0.62, drift 2. Sliders whose values sat at
  or near their ends were widened (top, reach, height, drift). The numbers given earlier in this
  entry (wind 0.35, puff sizes) are the first guesses.
- **Built third:** petals in the spring wind (`world/effects/windPetals.js`, `PETAL_TUNING`, developer
  panel section "Petals in the spring wind" in the Wind tab). In spring and dry weather, from wind
  1.6 up (15 percent of the full amount there, growing evenly to all of it at wind 2), any flower of the garden may let go of a petal in its own swatch colour:
  0.02 petals per second per flower, at most 20 a second. The first version used the tumbling
  squares of the leaf flurry; the author: flying dots and squares do not look like petals, use the
  models, and only in a fairly strong wind (about 80 percent). So the petals are now three of the
  pack's petal models (`Petal_1`, `Petal_3`, `Petal_5`, 13 to 15 triangles each, unused since the
  fallen-petal trial), one instanced mesh of 96 per shape, placed, tumbled and faded in the vertex
  shader; the flowers' texture gives the shading, the flower left gives the colour. Three small draw
  calls, and only while petals are in the air. Kept light on purpose: he once rejected fallen petals
  on the ground as too much. Petals come off in waves and in places, not all over the island (the
  author: local gusts help immersion): a flower lets go only while the travelling wind at its spot is
  strong (`gustAt()` in `foliageMaterial.js`, the plant shader's gust value computed on the CPU;
  `PETAL.gusts` 0.7, about a third of the island at any moment). Petals that find no flower in a gust stay owed, up to 14, so a front reaching
  a flower bed frees a small flurry. Pros: the petals and the waves in the grass are one wind.
  Cons: the gust formula now exists twice (GLSL and JavaScript) and must be kept in step; with
  `gust` 0 in the wind tuning every spot reads the same and the waves are gone.
  Petals under the cursor (the author's request, only over a flower meadow): `WindPetals.stir()`, fed
  from the pointer trail's cursor position and speed in `core/frameLoop.js`. Flowers in bloom within
  `reach` 0.7 of the cursor lose `cursor` 2.5 petals per world unit it travels; they get a
  nudge the way it moves, at most `push` 0.5 units per second, plus a little of the wind (the first
  version gave them half the cursor's speed: shot off like from a sling, the author; they must move
  like leaves). Any season in which the flower is in bloom, any wind; not while painting; nothing where
  no flowers stand, and nothing saved up for the next flower bed. A still cursor frees none. The
  other numbers are guesses until he has tuned them.
- **Built fifth** (24 December, the author's idea: mushrooms should be something to discover too):
  mushrooms in autumn (`world/effects/wildMushrooms.js`, `MUSHROOM_TUNING`, developer panel section
  "Wild mushrooms" in the Effects tab). While the eased autumn value is above a half, 70 percent of
  the trees (`share`, chosen by a hash of the tree's spot) get 1 to 3 mushrooms (`perTree`) 0.3 to
  0.8 units from the trunk; none on water or past the rim; at
  most 300. The island looks at the garden every 5 seconds and adds or removes only what changed,
  so a new mushroom pops up like anything planted and the others stay. They live in instance
  pools of their own (one per kind), not in the garden. The Mushrooms tile left the Bushes & plants brush, like
  the Fireflies brush before it (D28, point 2); mushrooms already painted stay in the garden as
  ordinary plants and can be erased. A brush setting that pointed at a tile that no longer exists
  falls back to the brush's first choice when the save loads (`core/state.js`). Pros: one more
  rule to find, and the autumn gets something of its own. Cons: mushrooms cannot be placed by
  hand any more; they vanish at once when the season turns, without shrinking away; a common
  mushroom has 880 triangles, which the budget does not count. All numbers are first guesses.
  Kinds (the author asked for fly agarics and ordinary brown mushrooms the same day): boletes 35
  percent, fly agarics 30, the pack's pale mushroom 22, its orange bracket 13 (`KINDS` in the
  file). The first two are our own models, `Mushroom_Bolete.glb` (160 triangles) and
  `Mushroom_FlyAgaric.glb` (316), built by `tools/build_own_models.py` (the grass script, renamed):
  stems, domed caps with a pale underside and white warts, coloured by vertex colours, no texture.
  Cons: their colours are baked into the files, so they have no picker; change them in the script.
- **Built fourth:** a rainbow over a waterfall in sun after rain (`world/effects/rainbow.js`,
  `RAINBOW_TUNING`, developer panel section "Rainbow over a waterfall" in the Weather tab). The game
  had no memory of past weather: `Rainbow.wet` is that memory, kept by the effect itself (it fills
  in `soak` 8 seconds of full rain and runs out `lasts` 45 seconds after the rain; nothing else needs
  it yet). Mesh near the fall or a band on the screen: neither. The colours are computed per pixel
  from the angle between the line of sight and the point opposite the sun (`angle` 42 degrees,
  `width` 5, wider than the real 2 so that it is easier to find), and drawn additively on one
  see-through sheet: the curtain's geometry pushed `spread` 0.8 units out, with spray that thins out
  `sides` 2.5 units past each fall. The sheet only says where there is spray; the bow itself is
  always a true arc on the screen. Pros: it behaves like a real rainbow (found by standing with the
  sun at one's back, a rule the album can hint at), never looks like a sticker seen from the side,
  costs one draw call and no texture. Cons: from many camera positions there is nothing to see, and
  a fall on the side of the island away from the sun shows none until the sun or the camera moves;
  no second bow, no brighter sky inside it. The numbers above were the first guesses; the defaults are
  the author's slider values (23 December): soak 35, lasts 97, angle 48, width 4.4, strength 0.72,
  sides 5.25 (slider widened to 10), spread 1.53.
- **Removed:** the Fireflies tool (14 toolbar buttons), its brush settings and texts, fireflies in
  the save, the undo record and the eraser. Saves keep format 3: painted fireflies in older saves
  (and in `assets/starter-garden.json`) are ignored. The icon `assets/icons/fireflies.png` stays for
  the album.
- **Pros:** the player learns a rule by watching (plant a grove or dig a pond, come back on a summer
  evening); no limit to manage; smaller save. **Cons:** fireflies cannot be put in an exact place
  any more, and gardens that had painted ones lose them; a garden with neither groves nor water has
  none, and nothing says why until the hints exist.
- **Long term:** the next phenomena (mist over water, petals in spring wind, a rainbow over a
  waterfall) follow the same shape: a pure function from garden and atmosphere to what appears.
  Extract a shared rule table only when a second rule shows what is common. The album and its hints
  need texts in five languages (D20) and keyboard access (step 5).
- **Not judged yet:** fireflies that the garden gains or loses appear and vanish at once, without a
  fade (the hours and the weather do fade them); the lights group of the toolbar now holds a single button.

### D29: Three more kinds of grass, two of them on models of our own; eight swatches for trees and flowers

- **Asked by the author** (24 December), to widen the play: four more leaf colours, three more flower
  colours, and new kinds of grass: reeds, ears, ferns, lawn. He asked for starting swatches and will
  tune them with the pickers.
- **Swatches:** `leaf5Colour` to `leaf8Colour` and `flower6Colour` to `flower8Colour` in
  `COLOUR_TUNING`; the brushes' lists are now read from every `leafNColour` / `flowerNColour` entry
  (`swatchColours()` in `config/tools.js`), so one more swatch is one more line. Items store the
  index of their swatch (D27), so adding at the end needs no new save format. Pros: no cost at run
  time. Cons: eight tiles make the panel taller; pines show every swatch 30 percent darker, which
  suits greens only. Long term: swatches can be added at any time but not removed or reordered
  without converting saves.
- **A pine does not blossom** (the author, 24 December): with the pine chosen, the tree brush offers
  only the leaf swatches that are a green (green is the strongest part of the colour; judged by the
  colour itself, so it follows the swatches as they are tuned), and a brush that held another
  falls back to the first. A `dots` control can carry `allowed(settings, index)` for this
  (`config/tools.js`, drawn by `ui/toolPanel.js`). Pines already planted keep their colour.
  A bare tree has no leaves, so it is offered no leaf colours at all (the row is not drawn). Its
  bark, a very dark grey in the pack, read as black beside the other trunks (the author): it is now
  drawn six times brighter in `bareTreeColour` (`COLOUR_TUNING`, Island tab), like the boulders.
  The twisted tree's trunk got the same treatment at his word, four times brighter in
  `twistedTreeColour` (`lightenBark()` in `modelLoader.js` holds both). The bare tree has no
  Fullness slider either (a slider can carry `shown(settings)`).
- **The panel moves instead of jumping** (the author, 24 December: options vanished at once and the
  panel took its new height in one step). When a choice or another tool changes what the panel
  holds, rows that leave fold away, new rows unfold and tiles pop in or out, so the panel glides to
  its new height; the panel itself fades and grows in when a tool is taken up and out when it is put
  down (0.28 s, `--motion-panel`). `showToolPanel()` in `ui/toolPanel.js` still redraws the panel
  whole, then compares the parts (`data-part`) of the old and the new panel: what is new is animated
  with the Web Animations API, what left is put back, inert, for the length of its animation. The
  show and hide are CSS only (`@starting-style` and a transition of `display`, after Modern Web
  Guidance). A first version used a view transition scoped to the panel: its rows faded, but the
  panel's own height still jumped, and it ran in Chrome and Edge only; removed. Pros: every browser
  animates the height; no library. Cons: about 30 lines of our own animation code; for 0.28 s the
  panel holds rows that are on their way out (they cannot be clicked or focused); Firefox shows the
  panel closing without the fade (it does not transition `display` yet). Off under reduced motion.
  The start screen's buttons stand further apart (`--start-menu-gap`, 20 px).
- **Panels scroll** (the author, 24 December: panels will grow): the controls of a panel sit in a
  scroller (`.rows`), so a panel taller than the screen allows scrolls inside while its picture,
  name and close button stay put. The scrollbar is the browser's own, thin, pale on no track
  (`scrollbar-width`, `scrollbar-color`, `--colour-scroll-thumb`; after Modern Web Guidance), not a
  hand-made one: keyboard, wheel and touch work as everywhere. Tiles are a little smaller (48 px,
  were 54). Cons: in Safari before 26.2 the scrollbar keeps the system's colours.
- **Grass kinds** (`KINDS` in `brushes/grass.js`: models, height range, and which `GRASS` value sets
  how many clumps it gets). The first version gave the new kinds more room per clump; the author:
  too sparse even at full Density. Each kind now has its own slider in the Grass tab, as a multiple
  of tall meadow grass: `lawnFill` 4, `earsFill` 2, `reedsFill` 1.2 (before: 2.5, 0.7, 0.3). Cost: a dense
  stroke of ears holds about three times the triangles of tall meadow grass, reeds about one and
  a half times.
  - Lawn: the short meadow clump at 0.2 to 0.45 of its height (`GRASS.lawn`), with the closer
    spacing of low meadow grass. No new model, no new colour.
  - Ferns were a kind of this brush for a few hours and left it at the author's word the same day:
    a fern is in Bushes & plants (one per click), and one brush is enough for it.
  - Grass with ears and reeds: the pack has neither, so `tools/build_own_models.py` generates
    `Grass_Ears.glb` (230 triangles) and `Grass_Reed.glb` (194 triangles) in the pack's manner:
    flat tapered blades, thin stalks, a base-to-tip gradient in the vertex colour. No texture. The
    alpha of the vertex colour marks cattails and ears; the grass shader paints those in the
    model's `head` colour (`BG_HEAD` in `foliageMaterial.js`), all year round. Four colours in
    `COLOUR_TUNING` (stalks and heads of each). Chosen over building them in Blender on the
    author's machine: a script in the repository can be rerun and changed by anybody, and the
    result is checked by the smoke test's renders in the sandbox. Pros: ours, MIT like the code,
    about 10 KB each, wind, seasons, snow and the spring growth work as for the pack's grass.
    Cons: simpler than a hand-made model; reeds grow wherever they are painted, not only by water.
- **Not judged yet:** every number (heights, room, colours, the shapes themselves) is a first
  guess; the look in motion; autumn and winter on the new models; the panel with five and eight
  tiles on a phone. The tiles are colour dots until there are pictures.
- **Long term:** another grass is one more function in the script, one line in `models.js` and one
  in `KINDS`. A rule for the living island is waiting here: reeds by water could bring something.

### D30: three.js r188, still on the WebGL renderer

- **Asked by the author** (24 December): he wants to borrow ideas later (sky and atmosphere, volumetric
  clouds, water optics, rain, snow and wet surfaces) from a set of three.js skills written for r185, so the
  library first moves on from r170, in a change of its own. Built for r185 first; then he chose the newest
  release, r188 (0.188.0), over staying on r185.
- **Built:** only the vendored files changed. From r171 the build is split in two, and r188 no longer
  ships minified builds, so `vendor/three/build/` now holds `three.module.js` (the WebGL renderer) and
  `three.core.js` (everything shared) as published, and the import map of `index.html` points at the
  first. The `GLTFLoader` now needs `utils/SkeletonUtils.js`. The renderer is still `WebGLRenderer` and
  every shader is still GLSL: nothing was ported to WebGPU or TSL.
- **What changed for us.** `PCFSoftShadowMap` is deprecated and falls back to `PCFShadowMap`, which is
  now the soft one: the game asks for `PCFShadowMap` directly. `@types/three` 0.188 types the data of a
  `DataTexture` as possibly missing: three JSDoc casts. Found on the way, on r185: its
  `ImageBitmapLoader` handed `undefined` to every loader waiting for an image still being fetched
  (three.js issue 34150, fixed in r186), so with the cache on, models that share a texture lost it at
  random, seen as flowers without blossoms. r188 does not have the bug; the smoke test now checks that
  every model texture has its image.
- **Checked:** type check against `@types/three` 0.188, smoke test, and seven stills (four seasons, night,
  rain, close-up) against r170: the same picture apart from particles and slightly different shadow edges.
  Frame time was not measured (no GPU in the test machine): the author measures it.
- **Pros of r188 over r185:** no workaround of our own for the texture bug; three releases less to catch
  up on later. **Cons:** the skill set is written for r185 and TSL changes between releases, so its
  examples may need small corrections; the vendored build is unminified, 2.2 MB instead of 0.7 MB
  (about 0.45 MB instead of 0.17 MB over the wire with compression; the models are 12 MB).
- **Long term:** every later release is the same kind of change (copy the same files from the npm
  package, run the checks). Minifying the build ourselves would need a build step (D2). WebGPU and TSL
  are a separate decision, to be tried on one effect first.

### D31: The renderer stays WebGL; the day sky is computed from scattering

- **Trial** (25 December, branch `trial/webgpu-sky`, not merged): a side page with the bare island under
  three skies (none, the game's gradient in TSL, three.js `SkyMesh`) on `WebGPURenderer`, and the same
  nodes on its WebGL 2 backend. The author's integrated Intel GPU, 1912 x 1068, mean of three rounds:

  | Backend | No sky | Gradient | Scattering |
  | --- | --- | --- | --- |
  | WebGPU | 1.23 ms | 1.65 ms | 1.80 ms |
  | WebGL 2 | 0.56 ms | 1.41 ms | 1.49 ms |

  Scattering costs 0.1 to 0.15 ms more than the gradient; the WebGPU backend was not faster (the camera
  stood at different distances and the two timers measure differently: a hint, not a proof).
- **Where the trial is kept:** branch `trial/webgpu-sky` on GitHub (commit badb75c, on top of `v0.3.12`),
  never merged and never tagged. It adds `trial-sky.html` and, under `vendor/three`, the WebGPU build
  of 0.188.0 (`three.webgpu.js`, `three.nodes.js`, `three.tsl.js`) with `examples/jsm/objects/SkyMesh.js`;
  the game imports none of them. To measure again: `git switch trial/webgpu-sky`, serve the folder as
  for the game, open `trial-sky.html`, press "Measure all three skies" (three rounds, about 40 s; the
  report goes to the clipboard), then follow the link in its panel to repeat on the WebGL 2 backend.
  A fair next trial would port one whole effect with its `onBeforeCompile` patch (grass wind, say), not
  a sky: the sky was too cheap on both backends to tell them apart. After a three.js update, copy the
  same four files from the new npm package first.
- **Chosen by the author:** stay on `WebGLRenderer` and GLSL (water comes next and is built there), and
  bring the scattering sky into the game.
  - Pros: nothing is rewritten, every tuned value stays, work on water starts at once.
  - Cons: the WebGPU / TSL skill set is a source of ideas only; no compute shaders; `onBeforeCompile`
    patches can break when three.js is updated.
  - Long term: every new GLSL shader makes a later port dearer. Look again when an effect needs compute
    shaders, or when three.js stops serving the WebGL renderer well.
- **Built:** the dome shader in `world/sky/sky.js` adds the model of the three.js example `Sky`
  (Preetham; without its clouds, ground and sun disc): what depends on the sun alone per vertex, the rest
  per pixel. Below the horizon the horizon colour goes on and turns into the palette's lower colour
  (fog, clouds under the island). Its share follows the sun (gone just under the horizon, so the palette
  gives dusk's end and the night) and the weather (15 percent left in full rain, snow or mist). The light
  is squeezed under white (`1 - exp(-x)`): unbounded, it sat above the bloom threshold and washed the
  whole view out at noon. `SKY_TUNING` (amount, rayleigh, haze, glow, brightness, lower), section
  "Scattering sky" in the Weather tab; `amount` 0 is the old sky. Smoke test case.
- **Not changed:** sun, hemisphere light, fog, water tint and the clouds below still take their colours
  from the palette, so they do not follow the new sky's blue. Values are starting guesses.

### D32: The rock under the island is shaded and takes no light from placed lights

- **Reported by the author** (25 December, with two screenshots): at night and in the late afternoon the
  underside glowed orange under every placed light, and the whole cliff was as bright as at noon. The
  placed lights are point lights without shadows (D14 kept shadows to the sun), so the ground did not
  stop them; and the cliff's faces carry a baked brightening (`CLIFF.light`) tuned for daylight.
- **Built:** the cliff material's shader is compiled without point lights, and its brightness below the
  lip is multiplied by a value the sky sets from the sun's height: 1 by day (about 9:00 to 15:00),
  `CLIFF.lowSun` (0.4, Island tab) when the sun is low or down. The lip keeps the brightness of the
  ground; the shade sets in over 1.5 units below it. Smoke test case. Since D34 the value follows the
  hour and dims the light of the sky only.
- **Rim boulders** (the author's second report, the same day: they still glowed at night): they share
  their material with the rocks of the Rocks brush, so the rule is per item, not per material. A pool
  item can be `under` (the fourth, so far unused, value of `aInst`); in every model shader the part of
  such an item below ground level takes no placed light and gets the cliff's shade
  (`sharedUniforms.uCliffShade`). Only the rim boulders are marked.
- **Not done:** the ground and the cliff cast no shadow on the cliff (the sun reaches a wall that faces
  it at any height). Real shadows there would need the ground in the shadow map.
- **Long term:** when water digs into the ground (planned), light below ground level comes up again:
  a rule by height will not do, hollows are below level zero too.

### D33: The sun direction slider becomes a light ball

- **Asked by the author** (25 December, in three steps): the slider said little about where the sun would
  stand and its name was untrue at night; then: the light must move in two planes, by press and hold,
  "maybe a sphere"; then: a simpler control, not tied to the time of day, that can also put the light
  under the island. A ring dial and a dome that set the hour were built and replaced the same day.
- **Chosen by the author** (of three): a ball to turn. (The others: a ring plus a height slider,
  recommended for the keyboard and the phone; the dome plus an above / below switch.)
- **Built:** the row "Light position" (five languages) shows a ball: the sky around the island in small,
  seen as the camera sees the island, with the game's own picture of the island (the favicon) in the
  middle (a plain disc first; the author asked for a picture that says at a glance what the light moves
  around, readable for young players too) and a one-line tip under the panel's rows. A marker for the sun (the moon
  by night) stands on the ball where the light stands: top = from above, bottom = from below, faint and
  behind the disc = behind the island. A press or a drag puts the light under the pointer, on the side of the ball that faces the viewer; past
  the edge it stays on the edge (a trackball was built first: the author found it imprecise, and
  unpredictable once the pointer left the ball). It sets `sunAzimuth` and
  the new `lightHeight` (-90 to 90 degrees). The readout names the light ("Sun" / "Moon").
  `ui/toolPanel.js` (`showBall()`, the drag in `drawPanel()`), styles under "light ball" in
  `styles/interface.css`; a slider with `display: 'dial'` in `config/tools.js` gets it.
- **Accessibility:** the range input stays inside the ball, invisible: it takes the focus and the screen
  reader's value text; left and right turn the light around the island, up and down raise and lower it.
- **Not done:** the pointer cannot put the light behind the island (turn the camera: the ball turns with
  it; the arrow keys reach every direction); the
  wind's Direction slider is still a plain slider.

### D34: The light stands where the player puts it; the island casts shadows

- **Asked by the author** (25 December): the place of the light must act on everything on the island
  alike; put below, it lights the underside only and the top stays in shadow; and the hour must not
  decide where the light stands.
- **Chosen by the author:** the hour is the mood only (of three; the others: the hour as a default that
  the control overrides, or no hour at all, with the height of the light deciding day and night), and
  real shadows from the island's body (over darkening by rule).
  - Pros: two independent settings, one rule of light for every object, no special cases.
  - Cons: the player can set what no real sky shows (noon colours with the light from below); the day
    cycle changes colours but no longer moves the shadows.
  - Long term: anything that should follow "the sun" must say which: the light (`sky.lightDirection`:
    shadows, light shafts, the rainbow, the disc in the sky) or the hour (`sky.hourSun`: the colours of
    the scattering sky, night, stars, fireflies, mist).
- **Built:** `Sky.update()` takes the light's direction from `sunAzimuth` and `lightHeight` alone; the
  tilted sun path and the swap to the opposite direction at night are gone, and the light no longer
  dims while "the sun crosses the horizon". The ground (both sides) and the cliff are in the shadow map
  and the cliff receives shadows: light from above leaves the rock in the shadow of the island, light
  from below leaves the garden in it. `CLIFF.lowSun` and the shade of the rim boulders (D32) now dim the
  light of the sky only, so a light put under the island lights the rock in full. Old saves get the
  starting height (55 degrees).
- **Not checked:** GPU time with the ground and the cliff in the shadow map (measure on the author's
  machine); shadow stripes on steep ground under a level light. The scattering sky glows around the
  hour's sun, the disc stands at the light: with the two far apart the sky shows both.

### D35: Water has depth: the bed is the terrain, the Water brush digs while held

- **Asked by the author** (24 and 25 December): water like his four reference pictures: depth read from
  colour, the bed visible in the shallows, livelier colours; the longer the Water brush is held, the
  deeper. His answers: the ground really drops under water (this changes D17); at most 1 unit deep; ponds
  first, flow with a direction later; ponds of old saves get a shallow depth.
- **Built (first step):** no depth channel: the depth is the terrain grid. Under water the ground lies
  at least `WATER.shallow` (0.3) and at most 1 unit (`MAX_HOLLOW_DEPTH`) below the surface; the slope
  limit of D17 shapes the banks, so narrow water stays shallow; the rim still stays at zero, so a
  waterfall's lip is shallow. Dry ground beside water is held at zero, as before. `Terrain.settle()`
  enforces it and `levelWater()` (`world/world.js`) calls it whenever the water mask changes: brush,
  rock-loop pond, loading. A brush can have `hold` (`editing/strokes.js` calls it ten times a second while
  the button is down): the Water brush lowers the bed by `WATER.dig` per dab and per turn. The water
  shader reads the terrain's height texture: colour from `shallowColour` to `deepColour`, and the bed
  shows through the shallows (`clear`, `deepAt`); the bed itself is pale sand. `mirror` replaces the fixed
  28 percent of sky colour, which greyed the water. Whatever stands in water stands on the bed; glow
  lights, fireflies, the brush cursor and picking use the water surface (`Terrain.surface()`).
  `WATER_TUNING`, section "Water: depth and colour" in the Island tab. Smoke test case.
- **Old saves:** no new save format. A save already holds the terrain; when its water mask has loaded,
  the same rule gives every pond its shallow bed. Chosen over a conversion in `saveMigration.js`: that
  file works on plain data and the mask is a picture that decodes later. Pros: one rule for new and old
  water, the starter garden included. Cons: a save written now and opened by an older build shows hollows
  the old code did not expect under water.
- **Pros:** one source of truth for depth; undo, autosave, snowdrifts, mist, waterfalls and fireflies
  keep reading "is water" from the mask unchanged; no cost per frame beyond one texture read in the
  water shader. **Cons:** depth is limited by the 17 cm terrain grid and the slope limit, so a pond
  1 unit deep needs about 1.7 units of bank on every side; every water dab now re-limits the whole grid (a few
  milliseconds), also on a flat island.
- **Erasing water fills its bed** (the author, 25 December, from a screenshot: a dry pit below the water
  level, with water left around it, read as a hole in the water). Where the water mask loses water, the
  terrain raises the bed by the same share (`updateHeightLimits()`), so the eraser needs no rule of its own;
  hills and dry hollows made with the Terrain brush stay. Dry hollows are the Terrain brush's job alone;
  right beside water (about 0.25 units) dry ground is held at the water's level for the same reason.
- **Water plants are painted with the Water brush** (the author, 25 December: reeds could not be painted
  in water; water lilies with and without flowers and duckweed were missing; he chose painting over
  the island growing them, and one place for all three: the Water panel). The Water tool has a Kind
  control: water, reeds, water lilies, duckweed.
  - Reeds left the Grass brush's Kind tiles (a saved choice of them falls back to meadow; reeds already
    planted stay). They grow on land and in water up to `WATER.reeds` deep (`canWade()` in
    `brushes/placement.js`), at a fixed length and density.
  - Water lilies and duckweed are our own models (`tools/build_own_models.py`: `Water_LilyPad`,
    the blossoms `Water_Lily_White` and `Water_Lily_Yellow`, 24 to 33 triangles; `Water_Duckweed`, 44), coloured by vertex
    colours, in a new model category `floating`: such an item lies on the water (`seatHeight()` in
    `world/world.js`), not on the bed, and only the eraser removes it. Half of the lilies carry a blossom: an
    item of its own on the same spot (a model with `blooms`), so it follows the flowers' calendar: there from
    spring, gone as autumn sets in (the author), while the pads stay.
  - Pros: no new tool, mask or save format; the eraser and undo work as for any item. Cons: reeds have
    no Length or Density of their own any more; the colours of lilies and duckweed are baked into the
    files (no picker); they do not drift; leaves
    stay where they are if the water under them is erased from beyond the eraser's reach (undo aside).
  - Painting water still clears soft plants, reeds too, so reeds are painted after the water; digging
    deeper by holding the brush leaves them standing, deeper in the water. Floating leaves stay.
  - In winter the floating leaves are frozen into the ice and washed out (the author, in two steps):
    lily pads towards a pale sage grey, duckweed towards white, and only 40 percent of the duckweed is
    left; almost no snow lies on them. `frozen` (the winter colour) and `thins` in `MODELS`, `BG_FLOATING`
    and `BG_THIN` in `foliageMaterial.js`, eased with `uIce`.
  - Where duckweed may lie is the player's choice; a rule (still water only) can come with flow.
- **Decided by the author (26 December):** painting water keeps clearing reeds (one rule for soft plants);
  no separate marsh marigold on the bank; the Water panel gets Density (all three plants) and Length
  (reeds), so reeds have their sliders back; the Terrain brush stays unable to dig right beside water.
- **Foam and rings where things stand in water** (second step, 26 December; `world/effects/waterContact.js`,
  `CONTACT_TUNING`, section "Water: foam and rings at things" in the Island tab). A map like the paint
  masks holds a soft dot for every rock, path stone, tree trunk and reed in or at water: 1 at the thing,
  0 at `reach` from it. The water shader turns the very top of that range into a thin, white, slightly
  broken band of foam hugging the thing (`width`, 0.09 units) and the rest into rings that travel away
  and fade; none on ice. The author's verdict on the first version (26 December): the foam must be
  whiter and must not fill the water around things, it hid everything that stands in the water. So the
  foam's width no longer follows the reach, it takes the light instead of the water's and the sky's
  colour, the assumed footprints are on the small side (too large shows as a collar on open water), and
  reeds make rings only (a bed of reeds was one sheet of foam). All six values are his, set on that
  version: foam 0.51, width 0.09, rings 0.59, reach 0.68, count 5.5, speed 0.65.
  Chosen over a depth-intersection pass (every object drawn again into a depth target and compared with
  the water's depth: exact outlines for any model, but a second draw of the garden per frame). Pros: no
  draw call, no cost per frame beyond one texture read; works for every future model by its category.
  Cons: the outline is a circle by the item's scale, not the model's real shape (a long boulder gets a
  round collar); rim boulders and floating leaves make none; the foam does not follow the water's
  level, only its mask. Long term: waves under the cursor can draw into the same map.
- **Waves with the wind, ripples under the cursor** (third step, 26 December; the water shader in
  `world/island/island.js`, `WAVE_TUNING`, section "Water: waves" in the Island tab). Crests lie across the
  wind and travel with it: few and faint on a calm pond (`calm`), many in a strong wind (`wind`), and
  stronger where a gust passes. They read the gust map and its travel (`uGustPos`) of the plant shader,
  so water and meadow show one wind and a change of the Wind slider never makes them jump. They replace
  the fixed diagonal ripple bands. The cursor sweeping over water leaves ripples (`cursor`): contour
  lines of the pointer trail's field, which fades by itself; none on ice. Water lilies and duckweed move
  aside under the sweeping cursor and float back (the author, 26 December: like the grass, then: more
  slowly, by the inertia of the water): the pointer trail keeps a third, slow channel for them
  (`driftTexture` in `effects/pointerTrail.js`: the same press, eased in at `driftIn` 1.6 and out at
  `driftOut` 0.45 per second, where grass uses about 9 and 5), which shifts each floating leaf whole, by
  up to `drift` units, turned by an angle taken from its spot (so a blossom stays on its pad);
  `BG_FLOATING` in the vertex shader of `foliageMaterial.js`. The four wave values are his (wind 0.16,
  calm 0.32, length 0.59, cursor 0.29); the three drift values are guesses.
  Chosen (the author took the recommendation by going on): waves drawn on the flat sheet, over a sheet
  that really heaves. Pros: next to no cost (two more texture reads per water pixel), and foam, floating
  leaves and banks need no change. Cons: seen from the side with a low camera the water does not rise
  and fall. Long term: a heaving sheet can be added on top later; the other way round would throw work away.
- **Long term:** flow needs its own field; foam, rings and waves can all read the same depth. Lakes
  at other levels than zero would need a level per pond (D17).
- **Not judged yet:** every number and both colours are first guesses. Not built yet from his list:
  shadows and glints on water, sandier banks,
  path stones in the shallows, wind on waterfalls. Not checked: winter ice over deep water,
  GPU time, the feel of digging.

### Open decisions for the developer

| Decision | Option A | Option B | Long-term effect |
| --- | --- | --- | --- |
| PRO version of the model pack | Stay on the free 68 models | Buy PRO (116 models) | More variety for M3; the licence stays CC0-style but check before committing the files. |

**Next step of the performance pass:** settled. Option 1 (a budget per island size) is D24, option 2
(the GPU timer) is built, option 3 (cheaper grass) is D26 after the culling trial of D25.

## 10. Risks

| Risk | Mitigation |
| --- | --- |
| Slow integrated GPUs | Triangle budget, adaptive resolution, shadows off as last resort |
| three.js upgrade breaks shader patches | Pinned version; patches isolated in `world/garden/foliageMaterial.js`; smoke test |
| Scope creep ("one more slider") | Pillar 1: 2 to 4 controls per tool, otherwise cut |
| Save data lost with browser data | Export to file in M5 |

## 11. Out of scope

Characters, quests, economy, multiplayer, accounts, a general-purpose 3D editor.

# Brush Garden: code structure

Where every file lives and what it is responsible for. Written for developers and AI agents who
need to find their way around or add something.

**Keep this file true.** Any change that adds, removes, renames, moves or splits a file or folder,
or changes what a file is responsible for, must update this document in the same commit.

Status: the structure, the names, the types and the interface files are in place (refactor stages 1 to 4,
20 December 2026), the translations (stage 5) and the start screen (stage 6, both 21 December); see "Refactor plan" at the end.

## The big picture

```
index.html              the page: markup and the import map for three.js and Tweakpane
styles/                 the look of the interface
jsconfig.json           strict type checking of the JavaScript (editors and `npx tsc -p jsconfig.json`)
src/
  main.js               entry point: load, build, start
  types.d.ts            the shapes of the data shared between modules (types only)
  vendor.d.ts           types for the vendored libraries that have none in the repo (Tweakpane)
  config/               static data: what exists and how it is tuned
  core/                 the machinery: renderer, frame loop, shared state
  world/                everything that is in the scene
  brushes/              what each tool does to the world
  editing/              turning pointer input into brush strokes, and undoing them
  persistence/          saving and loading the garden
  audio/                sound
  i18n/                 every text of the interface, in five languages
  ui/                   the interface: toolbar, panels, dialogs
  dev/                  developer panel
assets/                 models, textures, toolbar icons, font, logo
vendor/three/           three.js r188 (only the files the game imports)
vendor/tweakpane/       Tweakpane 4 and its Essentials plugin (the developer panel)
tools/                  asset build script and the browser smoke test
docs/                   this file, the game design document, the prototype
```

Plain ES modules, no build step. Every module uses named exports only.

## How the layers depend on each other

```
config  <-  core  <-  world  <-  brushes  <-  editing  <-  ui  <-  main
```

A module may import from layers to its left, never from layers to its right. The exceptions are few
and deliberate; do not add new ones without a reason written next to the import:

- `core/frameLoop.js` and `core/quality.js` reach into `world`, `brushes`, `editing` and `ui`: they
  are the places that drive everything once per frame or on resize.
- `brushes/placement.js` and `brushes/rocks.js` use `editing/undo.js` to record what a stroke
  changes; `brushes/preview.js` follows `editing/brushCursor.js`.
- `core/state.js` uses `persistence/saveMigration.js` (a pure function with no imports) to read a save while the
  game is still loading.
- `brushes/placement.js` and `brushes/flowers.js` call `ui/toast.js` to tell the player why nothing
  happened; `editing/strokes.js` asks `ui/toolbar.js` to close an open settings panel.

Four folders stand beside the chain:

- `persistence` reads and writes the world. `save.js` is called from wherever something worth saving
  changes (`editing`, `ui`, `world/sky/timeOfDay.js`); `starterGarden.js` lays out a saved garden through `save.js`.
- `audio/gardenAudio.js` depends on nothing in the game and can be imported from anywhere.
- `i18n` holds the texts and the chosen language. It depends on nothing in the game and can be imported from
  anywhere: whatever shows text calls `text()` when it draws and draws again on `onLanguageChange`.
- `dev` only reads: `config` and what `main.js` hands it.

## Every file

### `src/main.js`

Entry point. Opens the start screen, loads the models, creates the world, the interface and the developer panel,
restores the saved garden or, on a first visit, plants the starter garden as a picture, then starts the frame loop and lets the start screen continue. Also publishes
`window.brushGarden` (the world, the settings, the brushes, `frame` and `undo`) for the console and the smoke test.
Nothing else belongs here.

### `src/vendor.d.ts`

Types for the vendored libraries that bring none into the repo: only the part of Tweakpane the developer panel uses.
No imports or exports at the top level on purpose, so its `declare module` blocks are global. Add to it when the panel
uses more of Tweakpane; the full types are in the npm packages `tweakpane` and `@tweakpane/plugin-essentials`.

### `src/types.d.ts`

The shared data shapes: `GardenItem`, `PoolItem`, `ModelDefinition`, `Firefly`, `GlowLight`, `Environment`,
`BrushSettings`, `Tool`, `Control`, `Brush`, `UndoRecord`, `SavedGarden`, `BurstLook`, `LoadedModel`, `ModelPart`,
`FoliageShaderOptions`. Types only: the browser never
loads it. JavaScript refers to them from JSDoc (`/** @type {import('../types').GardenItem} */`). A new setting, item
field or control kind is declared here first.

### `src/config/`: static data

| File | Responsible for |
| --- | --- |
| `island.js` | Island sizes (`ISLAND_SIZES`, `ISLAND_RADIUS`, `ISLAND_SCALE`), mask size, hard limits (`TRIANGLE_BUDGETS` per island size and the island's own `TRIANGLE_BUDGET`, `MAX_GLOW_LIGHTS`, `MAX_FIREFLIES`), storage keys. The island size is read once, here, at load. |
| `tuning.js` | Values tuned by eye: one `*_TUNING` table per effect (`[default, min, max, description, step?]`; a step of 1 on a 0 to 1 range makes an on / off switch in the panel; an entry whose name ends in "Colour" is a colour with a colour picker) and the plain object the game reads (`TRAIL`, `FALL`, `WIND`, ...). Also every colour of the scene: `COLOURS` (plants, ground, boulders) and the cliff's colours in `CLIFF`. The developer panel builds its sliders from the tables. |
| `models.js` | `MODELS`: every 3D model the brushes can place, with its category, scale, wind behaviour and flags. |
| `tools.js` | `TOOLS`: the toolbar. Order, button colours and the controls in each tool's panel (their labels and tile names are keys into `src/i18n/`; a tool's name is its id there), plus the colour palettes (`LEAF_COLOURS` and `FLOWER_COLOURS`, whose colours come from `COLOURS` in `tuning.js`, and `GLOW_COLOURS`) and the values of the Season and Weather controls (`SEASON`, `WEATHER_TYPE`). The interface is generated from this. |

### `src/core/`: machinery

| File | Responsible for |
| --- | --- |
| `dom.js` | `elementById()`: an element of `index.html`, or an error at start-up when the page has none. |
| `renderer.js` | The WebGL renderer, canvas, scene, camera, orbit controls and the current pixel ratio (`view`). |
| `postprocessing.js` | The effect composer: bloom, light shafts, tilt-shift, FXAA. `renderFrame()` draws a frame; `effects` holds what adaptive quality has switched off. |
| `quality.js` | `resize()` and `adaptQuality()`: render resolution follows the window and steps down when frames stay slow. `setEconomy()`: economy mode behind the start screen (30 fps, see `frameLoop.js`). `applyPerformanceExperiments()`: the temporary switches of the performance pass (`PERF_TUNING`). |
| `frameLoop.js` | `frame(now)`: everything that happens once per frame, in order (at 30 fps in economy mode). Read this to see how the parts fit together. |
| `state.js` | What the player has set: `environment` (time, season, weather, wind, volumes), `brushSettings` (per tool), `editing` (tool in hand, painting or not) and `savedGarden` (the save read at start-up). `brushSettingsOf(toolId)` and `settingsEditedBy(tool)` give the settings of whichever tool is in hand. |
| `random.js` | `randomBetween`, `pickOne`, `randomVariant`. |

### `src/world/`: the scene

| File | Responsible for |
| --- | --- |
| `world.js` | `world`: the one object holding the island, garden, sky, placed lights and effects. `createWorld()` builds them; `settleOnTerrain()` re-seats everything after the ground has moved; `levelWater()` gives changed water its bed first; `seatHeight()` says where a model stands (floating leaves on the water). |
| `colours.js` | `applyColours()`: puts the colours of `COLOURS` (`config/tuning.js`) into the running game after the developer panel changed one: swatches, model tints, ground per season, boulders, and everything already planted. |
| `shaderChunks.js` | GLSL shared by several materials: value noise, the mist veil near water (`mistChunk`, driven by `effects/pondMist.js`), and the tail every custom fragment shader must end with. |
| `island/outline.js` | The island outline (`edgeRadius`, `inside`) and the meshes built from it (`polarGrid`, `outlineFan`). |
| `island/paintMask.js` | `Mask`: a canvas the brushes draw soft dots into (dirt, water), with snapshot / restore for undo. `paintedSquares()`: where the mask is painted, for effects that live over water (fireflies, mist). |
| `island/terrain.js` | `Terrain`: the height grid. Sculpting, the slope limit, the flat rim, level water and its bed, ground height lookup (`height()`; `surface()` for what floats or hovers). Also the height limits (`MAX_HILL_HEIGHT`, `MAX_HOLLOW_DEPTH`) and `TERRAIN_MODE`. |
| `island/cliff.js` | `cliffGeometry()`: the rock under the island (grass lip, soil band, pale ledge, rock hanging down in several peaks), built from `CLIFF` in `config/tuning.js` and coloured per face. Its colours are `CLIFF` values too (`lipColour`, `soilColour`, `rockColour`, `deepRockColour`). |
| `island/island.js` | `Island`: ground, water surface, cliff, rim boulders and grass fringe, and their shaders. `rebuildCliff()` builds the cliff again after its sliders move. Owns the two masks and the terrain. |
| `garden/modelLoader.js` | `loadModels()` and `models`: loads the GLB files and prepares geometry and materials for instancing. |
| `garden/instancePool.js` | `Pool`: all copies of one model as one `InstancedMesh` per model part. `itemColour()`: the colour of an item, from its swatch (trees, flowers) or its model's tint. |
| `garden/garden.js` | `Garden`: every item the player has placed; add, remove, query by position. Documents the shape of a garden item. |
| `garden/foliageMaterial.js` | `applyFoliageShader()`: the one shader patch applied to every model (wind, pop-in, tint, seasons, snow, pointer trail) and `sharedUniforms`, the uniforms shared across the whole scene. `gustAt()`: the travelling wind's strength at a spot, for effects that follow the gusts (petals). |
| `sky/sky.js` | `Sky`: time of day, seasons, weather (including living weather and thunderstorms) and wind. Turns the environment settings into light, sky colours, fog, falling particles and shader uniforms. |
| `sky/lights.js` | `PlacedLights`: the glow lights the player places, the glow preview, the fixed pool of point lights behind the glows, and the sprites of the fireflies (`settleFireflies()`). |
| `sky/wildFireflies.js` | `wildFireflies()`: where the island grows fireflies by itself (groves and water), from `FIREFLY` in `config/tuning.js`. The first rule of the living island (GDD D28). |
| `sky/timeOfDay.js` | The day / night button: glides the time of day instead of jumping. |
| `effects/particles.js` | `Particles`: point-sprite effects. Clouds below the island, planting bursts, wind streaks, butterflies and moths. |
| `effects/leafFlurry.js` | The flurry of leaves when the season turns to autumn or winter. |
| `effects/waterfalls.js` | `Waterfalls`: water spilling over the rim; ice shelves and icicles in winter. |
| `effects/snowdrifts.js` | `Snowdrifts`: the winter snow sheet with its drifts. |
| `effects/pondMist.js` | `PondMist`: mist over water on calm spring and autumn mornings, from `MIST` in `config/tuning.js`: when it shows, the puffs in the air, and the strength of the veil that the surface shaders draw. The second rule of the living island (GDD D28). |
| `effects/waterContact.js` | `WaterContact`: the map of what stands in water (rocks, path stones, trunks, reeds), from `CONTACT` in `config/tuning.js`; the water shader in `island/island.js` draws foam and rings from it. |
| `effects/windPetals.js` | `WindPetals`: petals (the pack's petal models, instanced, flown in the vertex shader) that come off the flowers when the wind blows hard in spring, and under the sweeping cursor (`stir()`), from `PETAL` in `config/tuning.js`. The third rule of the living island (GDD D28). |
| `effects/rainbow.js` | `Rainbow`: a rainbow in the spray of a waterfall in sun after rain, from `RAINBOW` in `config/tuning.js`: the memory of rain (`wet`), when it shows, and the sheet in front of the falls (the curtain geometry of `waterfalls.js`) on which the shader draws the bow by the angle to the sun. The fourth rule of the living island (GDD D28). |
| `effects/wildMushrooms.js` | `WildMushrooms`: the mushrooms that come up around tree trunks in autumn, from `MUSHROOM` in `config/tuning.js`: where they stand (`wanted()`), and instance pools of their own (one per kind of mushroom) that follow the garden and the season (`settle()`). Not garden items. The fifth rule of the living island (GDD D28). |
| `effects/pointerTrail.js` | `PointerTrail`: the field the cursor presses into plants, and the tracks it leaves in snow. |

### `src/brushes/`: what the tools do

One file per brush, each exporting one object. `index.js` documents the brush interface (`gap`,
`step`, `masks`, `end`) and maps tool ids to brushes.

| File | Responsible for |
| --- | --- |
| `index.js` | `BRUSHES`: tool id to brush. |
| `placement.js` | Shared helpers: `place`, `scatter`, `canGrow`, `canWade`, `remove`, `removeNear`. |
| `preview.js` | The ghost of the next tree or plant and the live glow light under the cursor. |
| `grass.js`, `flowers.js`, `plants.js`, `trees.js`, `rocks.js`, `path.js`, `water.js`, `terrain.js`, `eraser.js`, `glowLight.js` | One brush each. `rocks.js` also turns a closed loop of rocks into a pond; `water.js` also paints the water plants (reeds through `grass.js`, floating lilies and duckweed). |

### `src/editing/`: from pointer to stroke

| File | Responsible for |
| --- | --- |
| `picking.js` | `pickGround()`: where the pointer ray meets the island. |
| `brushCursor.js` | The ring on the ground that shows the brush position and radius. |
| `strokes.js` | Pointer listeners; turns pointer travel into brush steps, and gives a brush with `hold` a turn ten times a second while the button is down; lends the left button to the camera for drags that start on the sky. |
| `undo.js` | `history`: what each stroke added, removed and overwrote. `undo()` puts it back. |

### `src/persistence/`

| File | Responsible for |
| --- | --- |
| `save.js` | Autosave to `localStorage`, restoring a save, and storing a new island size. Documents the save format. |
| `saveMigration.js` | `upgradeSave()`: converts a save written in an older format to the current one. The save version lives here. |
| `starterGarden.js` | The starter garden, read from `assets/starter-garden.json` and fitted to the island's size: the blurred picture behind the start screen of a first visit. Never the player's garden. |

### `src/i18n/`: texts and languages

| File | Responsible for |
| --- | --- |
| `en.js` | `EN`: every text of the interface in English, grouped by where it appears (`tools`, `toolGroups`, `controls`, `choices`, `hints`, `page`, `messages`). The reference: its shape is the type `Text` (`src/types.d.ts`). |
| `pl.js`, `de.js`, `es.js`, `fr.js` | The same texts in Polish, German, Spanish and French. Each is typed as `Text`, so the type check reports a missing, extra or misspelt key. |
| `language.js` | `LANGUAGES`, the chosen language (remembered in `localStorage`, English by default, never taken from the system), `text()`, `languageCode()`, `setLanguage()`, `onLanguageChange()`. |

### `src/audio/`

| File | Responsible for |
| --- | --- |
| `gardenAudio.js` | `GardenAudio` and its one instance `audio`: generative music, weather ambience, brush sounds, thunder. All synthesized. The Web Audio nodes live in one `AudioGraph`, built on the first click. |

### `src/ui/`: the interface

| File | Responsible for |
| --- | --- |
| `interface.js` | `initInterface()`: connects the interface to the game (what a tool, a control or a button does). Start here to change behaviour. |
| `toolbar.js` | The row of tool buttons, in groups, with arrow-key navigation; which button is pressed (always exactly one). |
| `toolPanel.js` | The panel on the left with the controls of the tool in hand: the tool's picture and name, sliders with a readout, tiles, toggles, buttons, and the tool's tip. |
| `topBar.js` | The top bar: day / night, photo, settings, main menu. Settings opens the panel of the `menu` tool, which has no toolbar button. |
| `icons.js` | The plain line icons of the top bar and the tips (plain on purpose: another set than the toolbar's pictures) and `toolIconUrl()`, where a tool's picture lives. |
| `startScreen.js` | The start screen: a modal dialog over the live island with Continue (the loading bar until the game has loaded), New island and the languages. Shown at start-up and from the main menu button; while open it turns the camera and puts the game in economy mode. On a first visit it hides Continue: the way in is New island. |
| `languageTiles.js` | The choice of language as word tiles, shared by the Settings panel and the start screen. |
| `newIslandDialog.js` | The "New island" dialog (the three sizes, each with what it means) and what its choices do. |
| `photo.js` | "Take a photo". |
| `shortcuts.js` | Keyboard shortcuts. |
| `toast.js` | `showToast()`: a short message at the top of the screen. |
| `pageText.js` | The texts written into `index.html`: elements name their text with `data-text`, `data-label` (aria-label) or `data-title` (tooltip) as a path such as `page.paint`. `translatePage()` writes them and sets the page's `lang`; `setPageText()` gives an element a text that follows the language. |

### `src/dev/`

| File | Responsible for |
| --- | --- |
| `devPanel.js` | The developer panel (backquote key or `?dev`), built with Tweakpane: the measurements on top (FPS graph, then frame time, GPU time, draw calls, triangles, geometries, textures, shader programs and JS memory, each a graph of the last minute with its value in bold under its name; the frame rate also stands in the panel's title), the tuning sliders and colour pickers under them in tabs (Performance, Effects, Wind, Weather, Grass, Island) generated from the `*_TUNING` tables in `config/tuning.js`, and the state of the garden and renderer in the Performance tab. Hover a row to read what it means. "Copy measurements and settings" copies a plain-text report: the averages of the last 5 seconds plus everything that moves the frame rate (island size, painted triangles, screen, camera distance, effects, the performance experiments, season, weather, time, wind, the GPU's name). |
| `gpuTimer.js` | GPU time per frame from `EXT_disjoint_timer_query_webgl2`, averaged between readings; reports `supported: false` where the browser lacks the extension. |

### Outside `src/`

| Path | Responsible for |
| --- | --- |
| `index.html` | Page markup (toolbar, panel, top bar, controls box, start screen, New island dialog, the plain background shown while loading) and the import map. No styles. |
| `styles/tokens.css` | Design tokens: every colour, size, radius, shadow and the font of the interface, as CSS custom properties. Change the look here. |
| `styles/interface.css` | The layout and look of the interface. Uses only the tokens: no colours or sizes of its own. |
| `styles/dev-panel.css` | The developer panel's place and size (about 30 percent of the screen width, the whole width on phones; only its tabs scroll) and its look: Tweakpane's theme variables mapped to the game's tokens, numbers in bold white, game-style sliders, 0 / 1 values as on / off switches. |
| `assets/models/` | Optimized `.glb` models and shared `.webp` textures. |
| `assets/icons/` | The toolbar icons: one 256 x 256 PNG per tool, named after the tool's id in `config/tools.js` (`grass.png`, `daynight.png`, ...). |
| `assets/fonts/` | Nunito, the interface font, upright and italic (the italic is used by the tip box), with its licence. |
| `assets/logo.png`, `assets/wordmark.png`, `assets/favicon.png` | The author's logo (not shown in the game; the favicon is cut from it), the wordmark on the start screen, and the favicon. |
| `assets/starter-garden.json` | The starter garden shown on a first visit: `{ size, garden }`, a save exported from the game and the island size it was painted on. |
| `docs/model-reference.png` | What every grass, plant, tree and path kind looks like in the game: the reference for the tile pictures. |
| `vendor/three/` | three.js r188 (0.188.0), vendored as published (the package has no minified build any more): `build/three.module.js` (the WebGL renderer) imports `build/three.core.js`; under `examples/jsm/` only the addons the game imports and what they import. To update: copy the same files from the npm package, then run the type check and the smoke test. |
| `vendor/tweakpane/` | Tweakpane 4.0.5 and @tweakpane/plugin-essentials 0.2.1 (both MIT, by cocopon; the Essentials bundle carries its own copy of Tweakpane's core), minified, with the licence. Mapped to `tweakpane` and `@tweakpane/plugin-essentials` in the import map of `index.html`. |
| `tools/build_own_models.py` | Generates the game's own models into `assets/models`: the grasses `Grass_Reed.glb` and `Grass_Ears.glb` (GDD D29: the shapes, and the vertex colours the grass shader reads, gradient in red, heads marked by alpha) and the mushrooms `Mushroom_FlyAgaric.glb` and `Mushroom_Bolete.glb` (GDD D28: coloured by vertex colours), and the water plants `Water_LilyPad.glb`, `Water_Lily_White.glb`, `Water_Lily_Yellow.glb`, `Water_Duckweed.glb` (GDD D35: flat, coloured the same way). |
| `tools/build_assets.py` | Converts the raw model pack (`models/`, not in git) into `assets/models`. Grass and flower models keep half their triangles (meshoptimizer, GDD D26). |
| `tools/smoke_test.mjs` | Browser smoke test (Playwright). Run it after every change. |
| `jsconfig.json` | Turns on strict type checking of the JavaScript in `src/`. Run `npx tsc -p jsconfig.json` after every change (README, "Type check"); it must print nothing. |
| `docs/GDD.md` | Game design document: vision, systems, milestones, decision log. |
| `docs/STRUCTURE.md` | This file. |
| `docs/poc/` | The original single-file prototype. |

## Where do I change...

| I want to... | Go to |
| --- | --- |
| Change a colour, a size, a radius, the blur of the panels or the font | `styles/tokens.css` |
| Change where something sits or how it is shaped | `styles/interface.css` |
| Replace a toolbar icon | Drop a PNG with the same name into `assets/icons/` |
| Replace the logo, wordmark or favicon | `assets/logo.png`, `assets/wordmark.png`, `assets/favicon.png` |
| Change a text or a translation | `src/i18n/<language>.js`. New text: add it to `en.js` first; the type check then lists every language that lacks it |
| Add a language | A file in `src/i18n/` typed as `Text`, and a line in `LANGUAGES` (`src/i18n/language.js`) |
| Add a tip to a tool's panel | `hint` on the tool in `src/config/tools.js` (a key), and its text under `hints` in every language file |
| Reorder tools, regroup them, change a slider's range or default | `src/config/tools.js` (`TOOLS`, `TOOLBAR_GROUPS`) |
| Rename a tool, a slider or a tile | `src/i18n/` (names live there, in every language) |
| Replace the starter garden | Paint it in the game, then run this in the browser console on the game's page and put the downloaded file in `assets/`: `(() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ size: +(localStorage.getItem('brush-garden-size') ?? 1), garden: JSON.parse(localStorage.getItem('brush-garden-v1')) })], { type: 'application/json' })); a.download = 'starter-garden.json'; a.click(); })()` |
| Change what the start screen holds | `index.html` (`#startScreen`) and `src/ui/startScreen.js`; its look in `styles/interface.css`; its width, the gap under the name and the two blurs in `styles/tokens.css` |
| Change what the top bar holds | `index.html` (the buttons) and `src/ui/topBar.js` |
| Change what a button or control does | `src/ui/interface.js` |
| Change how a brush behaves | Its file in `src/brushes/` |
| Add a brush | A tool entry and a place in a group in `src/config/tools.js`, its settings in `BrushSettings` (`src/types.d.ts`), a file in `src/brushes/`, a line in `src/brushes/index.js`, an icon in `assets/icons/` |
| Add a 3D model | A line in `src/config/models.js`; run `tools/build_assets.py` if the `.glb` does not exist yet |
| Tune an effect | `src/config/tuning.js`, or live in the developer panel |
| Change how fireflies or glow lights look or behave | `src/world/sky/lights.js` |
| Change where fireflies appear | `src/world/sky/wildFireflies.js`; its numbers: `FIREFLY` in `src/config/tuning.js` (live in the developer panel, Effects tab) |
| Change a season, the weather or the light | `src/world/sky/sky.js`; the autumn palette is in `src/world/garden/foliageMaterial.js` |
| Change the colour of grass, bushes, leaf or flower swatches, the ground, the cliff or the boulders | `COLOURS` and `CLIFF` in `src/config/tuning.js`, or live in the developer panel (Island tab) |
| Change the shape of the cliff | `CLIFF` in `src/config/tuning.js` (live in the developer panel); how it is built: `src/world/island/cliff.js` |
| Change the island's shape | `edgeRadius` in `src/world/island/outline.js`; sizes in `src/config/island.js` |
| Change the terrain rules (heights, slope limit) | `src/world/island/terrain.js` |
| Change what is saved, or rename a setting | `src/persistence/save.js`; raise `SAVE_VERSION` and convert old saves in `src/persistence/saveMigration.js`, or players lose their settings |
| See what happens every frame | `src/core/frameLoop.js` |

## Conventions

- **Names say what a thing is.** No single-letter or abbreviated names outside tight maths and GLSL.
- **One responsibility per file.** If a file's one-line description needs an "and" that joins unrelated
  things, split it.
- **Named exports only**, no default exports.
- **No properties added to objects on the fly.** Declare a class's fields in its constructor. (This is
  what the coming TypeScript migration needs most.)
- **Strict types.** Every parameter has a type (`@param` in JSDoc); shared shapes live in `src/types.d.ts`; a value
  that can be `null` is typed so and handled. Local variables need no annotation: the checker infers them. Do not
  silence an error with `any`: the few `any` casts in the code each carry a comment or an obvious reason. The type
  check must stay clean.
- **No text in code.** Every text the player sees is a key into `src/i18n/`, read with `text()` when it is drawn (or a
  `data-text` path in `index.html`). Two exceptions, both on purpose: the developer panel stays English (a tool for
  developers), and so do the two start-up errors in `index.html`, which must work when the game's own files fail to load.
- **The interface is styled through tokens.** No colour, size or font is written into `interface.css` or into
  JavaScript: add a token. State is styled from ARIA attributes (`[aria-pressed=true]`), not from extra classes,
  so what is seen and what a screen reader announces cannot differ. Motion goes inside
  `@media (prefers-reduced-motion: no-preference)`.
- **Comments say why**, not what. Documentation and comments are in English.
- **Tunable numbers go in `config/tuning.js`**; other magic numbers get a named constant at the top of
  their file.
- **Shared scene objects come from `world`**, shared settings from `core/state.js`. Do not pass them
  around through long parameter lists and do not create second copies.

## Old file names

Notes written before 20 December 2026 (the handoff, older parts of the GDD, commit messages) use the
old flat layout.

| Old file | Now |
| --- | --- |
| `src/config.js` | `src/config/island.js`, `tuning.js`, `models.js`, `tools.js` |
| `src/main.js` | `src/main.js` (boot only), `src/core/*`, `src/brushes/*`, `src/editing/*`, `src/persistence/*`, `src/ui/interface.js`, `newIslandDialog.js`, `photo.js`, `shortcuts.js`, `src/world/world.js`, `sky/timeOfDay.js`, `effects/leafFlurry.js` |
| `src/island.js` | `src/world/island/island.js`, `outline.js`, `paintMask.js`, `terrain.js` |
| `src/garden.js` | `src/world/garden/garden.js`, `instancePool.js`, `modelLoader.js` |
| `src/materials.js` | `src/world/garden/foliageMaterial.js` |
| `src/sky.js` | `src/world/sky/sky.js`, `lights.js` |
| `src/fx.js` | `src/world/effects/particles.js` |
| `src/waterfall.js` | `src/world/effects/waterfalls.js` |
| `src/snow.js` | `src/world/effects/snowdrifts.js` |
| `src/breeze.js` | `src/world/effects/pointerTrail.js` |
| `src/audio.js` | `src/audio/gardenAudio.js` |
| `src/ui.js` | `src/ui/toolbar.js`, `toolPanel.js`, `icons.js`, `toast.js` |
| `src/devpanel.js` | `src/dev/devPanel.js` |

## Old names

Notes written before 20 December 2026 also use names that have since been replaced.

| Old | Now |
| --- | --- |
| `U` | `sharedUniforms` |
| `patch()` | `applyFoliageShader()` |
| `Fx`, `Breeze` | `Particles`, `PointerTrail` |
| `BREEZE`, `BREEZE_TUNING` | `TRAIL`, `TRAIL_TUNING` |
| `ISLAND_R`, `ISLAND_K`, `TRI_BUDGET`, `MAX_GLOWS` | `ISLAND_RADIUS`, `ISLAND_SCALE`, `TRIANGLE_BUDGET`, `MAX_GLOW_LIGHTS` |
| `edgeR()` | `edgeRadius()` |
| `BRUSH`, `params`, `env` | `BRUSHES`, `brushSettings`, `environment` |
| `reseat()`, `islandHit()`, `save()` | `settleOnTerrain()`, `pickGround()`, `scheduleSave()` |
| `island.height()` and the other terrain methods, `island.h` | `island.terrain.height()` ..., `island.terrain.heights` |
| `island.top`, `island.waterMat`, rim entries `{ it, pool, a }` | `island.ground`, `island.waterMaterial`, `{ item, pool, angle }` |
| `sky.fireflies`, `sky.glows`, `sky.preview`, `sky.syncLights()`, `sky.lights` | `lights.fireflies`, `lights.glows`, `lights.preview`, `lights.sync()`, `lights.pointLights` (`world.lights`) |
| `sky.w`, `sky.wi`, `sky.sunDir`, `sky.wxT`, `sky.stormT` | `sky.weather`, `sky.weatherStrength`, `sky.sunDirection`, `sky.weatherClock`, `sky.secondsToLightning` |
| Garden item `{ m, r, sx, sy, c, f, _pool, _i }` | `{ model, rotation, scale, scaleY, tint, fullness, pool, index }` |
| Firefly `{ s, b }`, glow `{ s, b, c }` | `{ size, brightness }`, `{ size, brightness, colour }` |
| Model definition `{ cat, s }`; loaded model `{ def, parts: [{ geo, mat, depth, map }], tris }` | `{ category, scale }`; `{ definition, parts: [{ geometry, material, depthMaterial, texture }], triangles }` |
| `garden.tris` | `garden.triangles` |
| Tool `{ hue, env, params }`, control `{ k, v, opts }`, option `{ c, t }` | `{ buttonColour, editsEnvironment, controls }`, `{ key, value, options }`, `{ colour, title }` |
| Settings `len`, `fsize`, `psize`, `tsize`, `rsize`, `gsize`, `str`, `col`, `leaf`, `full`, `bright` | `length`, `flowerSize` / `fireflySize`, `size`, `strength`, `colour`, `leafColour`, `fullness`, `brightness` |
| Environment `sunAz`, `auto`, `windDir` | `sunAzimuth`, `dayCycle`, `windDirection` |
| Particle burst `{ col, col2, up, grav }` | `{ colour, endColour, lift, gravity }` |
| `H_UP`, `H_DOWN`, `terrain.cells()`, `terrain.pins()` | `MAX_HILL_HEIGHT`, `MAX_HOLLOW_DEPTH`, `terrain.forEachCell()`, `terrain.updateHeightLimits()` |
| Audio: `ctx`, `vol`, `tone()`, `schedule()`, `fall` | `graph.context`, `volumes`, `playTone()`, `scheduleMusic()`, `graph.waterfall` |
| `window.brushGarden` keys `fx`, `falls`, `drifts`, `breeze`, `env`, `tilt`, `shafts`, `BRUSH` | `particles`, `waterfalls`, `snowdrifts`, `pointerTrail`, `environment`, `tiltShift`, `lightShafts`, `brushes` |

Still short on purpose: GLSL code and its uniform names (`uTime`, `uWind`, ...), and loop counters and coordinates
in tight maths.

## Refactor plan

1. **Structure** (done): the layout above, with no change in behaviour.
2. **Names** (done): full names for classes, fields, garden items, tool settings and model definitions; the placed
   lights moved out of `sky.js` into `world/sky/lights.js`; save format 2 with conversion of older saves (format 3 since 23 December: trees and flowers store a swatch index, GDD D27). The table
   "Old names" above lists what changed.
3. **Types** (done): `jsconfig.json` with strict type checking, the shared shapes in `src/types.d.ts`, JSDoc types on
   every parameter; full names inside `gardenAudio.js` and `terrain.js`.
4. **Interface files** (done): CSS out of `index.html` into `styles/`; icons as files in `assets/icons/`; the
   interface rebuilt after the author's mock-up (GDD, "Interface").
5. **Translations** (done): every text of the game in `src/i18n/`; EN, PL, DE, ES, FR, chosen in Settings and applied at once.
6. **Start screen** (done): continue or new island with a choice of size, choice of language, a live island behind it.
7. **Accessibility**: keyboard for everything including painting, screen reader announcements, reduced motion.
8. **Documentation**: bring the README and the GDD fully in line.

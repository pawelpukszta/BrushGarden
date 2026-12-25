# Brush Garden: Floating Island

A cozy browser sandbox where building a world feels like painting. Drag a brush across a small
floating island and a garden grows under the cursor. No goals, no score: a quiet five-minute break.

Built with three.js and plain ES modules. No install, no build step, no CDN: three.js and Tweakpane (developer panel) are vendored in `vendor/`.

## What you can do

- **Paint grass and flowers** with brush size, blade length, five kinds of grass (meadow, wispy, lawn, ears, reeds) and eight flower colours.
- **Plant trees** with one click and choose their size, kind, leaf colour and crown fullness.
- **Add bushes, ferns and clover.**
- **Make ponds with a gesture:** draw a closed loop of rocks and it fills with water. Widen it with the water brush.
- **Let it spill:** paint water up to the island rim and it pours over the edge as a waterfall.
  In winter ponds freeze over and the falls turn into icicles.
- **Watch it answer:** fireflies gather in groves and over ponds on summer evenings, mist hangs over the water on calm spring and autumn mornings, the spring wind carries petals off the flowers, mushrooms come up under the trees in autumn, and when the sun comes out after rain a rainbow stands in the spray of a waterfall (look with the sun behind you).
- **Stir it:** sweep the cursor over flowers in bloom and petals fly up behind it.
- **Place the light:** put the sun, or the moon by night, anywhere around the island with the light ball, even
  under it; the island casts its own shadow, so light from below leaves the garden in shade. The time of day sets
  the mood: the colours of the sky, the night and the stars.
- **Feel the wind:** gusts roll across the grass in waves, and faint white streaks drift along with it.
- **Miniature look:** a soft tilt-shift blur at the top and bottom of the screen.
- **Lay paths:** trodden dirt or stepping stones.
- **Pick your island:** small, medium or large, chosen when you start a new island.
- **Shape the land:** raise gentle hills, dig hollows and smooth them out; everything planted follows the ground.
- **Light it up:** glowing orbs with real light and bloom, and fireflies that come by themselves to groves and ponds on calm summer evenings.
- **Change the mood:** time of day (or an automatic day cycle), rain, snow, mist and wind, or weather that changes by itself. Heavy rain brings distant thunder.
- **Four seasons with a character of their own:** short fresh grass and butterflies in spring, full bloom and
  fireflies on calm summer evenings, yellow, orange and brown in autumn, snow, drifts and bare trees in winter.
  Leaves fly off the trees when autumn and winter arrive.
- **Touch it:** grass lies down under your cursor and slowly stands back up, leaving a fading trail.
  In the snow the cursor leaves tracks that slowly fill in again.
- **Watch it live:** clouds drift below the island, butterflies visit by day, moths circle the lights at night,
  leaves fly off when the season turns to autumn or winter and rain draws rings on the ponds.
- **Listen:** generative ambient music and weather sounds, all synthesized in the browser.
- **Relax:** 25-step undo, autosave, and a photo button.

Every tool has at most four controls.

## Run it

The game is a static site, but ES modules and model loading need an HTTP server (opening
`index.html` from disk will not work).

```bash
git clone https://github.com/pawelpukszta/BrushGarden.git
cd BrushGarden
npx serve .            # or: python -m http.server 3000
```

Open the printed address in a recent Chrome, Edge, Firefox or Safari.

## Controls

| Input | Action |
| --- | --- |
| Left drag on the island | Paint |
| Left drag on the sky, or right drag | Look around |
| Mouse wheel | Zoom |
| `[` and `]` | Brush size |
| `D` | Day / night |
| `Ctrl+Z` | Undo |
| `` ` `` (backquote) | Developer panel: an FPS graph and one-minute graphs of frame time, GPU time, draw calls, triangles, geometries, textures, shaders and JS memory (hover a row for what it means), plus live tuning sliders in tabs: performance experiments, effects, wind, weather, grass and island (the cliff's shape, and colour pickers for cliff, plants, ground and boulders). Also `?dev` in the address. |

## Project layout

```
index.html            page markup and import map
styles/
  tokens.css          every colour, size, radius and font of the interface: change the look here
  interface.css       the layout and look of the interface, built on the tokens
  dev-panel.css       the developer panel
src/
  main.js             entry point: load, build, start
  config/             static data: island sizes, tuning tables, models, toolbar
  core/               renderer, post-processing, frame loop, shared state
  world/              the scene: island, garden, sky, effects
  brushes/            one file per brush
  editing/            pointer picking, strokes, undo
  persistence/        autosave and the starter garden
  audio/              procedural music and sound
  i18n/               every text of the interface: English, Polish, German, Spanish, French
  ui/                 toolbar, tool panel, dialogs, shortcuts
  dev/                developer panel
assets/models/        optimized .glb models and shared .webp textures
assets/icons/         toolbar icons, one PNG per tool id
assets/fonts/         Nunito, the interface font
assets/logo.png, wordmark.png, favicon.png   logo (source of the favicon), wordmark (start screen), favicon
vendor/three/         three.js r188 (only the files the game imports)
vendor/tweakpane/     Tweakpane 4 and its Essentials plugin, for the developer panel
tools/
  build_assets.py     converts the raw model pack into assets/models
  build_own_models.py  generates the game's own models (reeds, grass with ears, fly agarics, boletes, water lilies, duckweed)
  smoke_test.mjs      browser smoke test (Playwright)
docs/
  STRUCTURE.md        every file and what it is responsible for; where to change what
  GDD.md              game design document, milestones, decision log
  poc/                the original single-file prototype
```

New to the code? Start with [docs/STRUCTURE.md](docs/STRUCTURE.md).

## Performance

The target is 60 fps on an ordinary laptop:

- every painted object is an instance, so one model costs one draw call however often it is used;
- wind, grow-in animation and seasonal colours run in shaders, not in JavaScript;
- the number of lights is fixed, so painting never triggers a shader recompile;
- a triangle budget stops the garden from outgrowing the GPU;
- if frames stay slow, the game lowers its render resolution, then switches bloom off and, as a last resort, shadows.

Details and budgets are in [docs/GDD.md](docs/GDD.md).

## Rebuilding the assets

`assets/models` is committed, so this is only needed when you change or add models.

1. Download the free *Stylized Nature MegaKit* from [quaternius.com](https://quaternius.com) and
   unpack it into `models/` (the folder is git-ignored).
2. Run:

   ```bash
   pip install pillow numpy meshoptimizer
   python tools/build_assets.py
   ```

The script packs each glTF model into a `.glb`, converts textures to WebP (max 1024 px) and keeps
them as shared files so each one is downloaded once. To use a new model in the game, add one line
to `MODELS` in `src/config/models.js`.

## Tests

```bash
npm i --no-save playwright && npx playwright install chromium
npx serve . -l 3000
node tools/smoke_test.mjs http://localhost:3000
```

The test paints a tree, undoes it, draws a rock loop into a pond, makes a waterfall, erases, reloads the page and
checks that the garden was restored and that the developer panel reports live numbers.

### Type check

The code is JavaScript with types written as JSDoc, checked in TypeScript's strict mode; the shared shapes are in
`src/types.d.ts`. Editors that read `jsconfig.json` (VS Code does) show type errors as you type. To check the whole project from the command line:

```bash
npm i --no-save typescript @types/three@0.188
npx tsc -p jsconfig.json
```

No output means no errors.

## Roadmap

Done so far: the foundation (M1), the look-and-feel pass (M2) and, from M3, waterfalls, the tilt-shift look,
travelling wind, wind streaks, living weather, thunderstorms and the winter and seasons pass. Planned next in M3: more plants and terrain. Later: importing your own models in
**glTF / GLB**, **FBX** and **OBJ**. Current status and the full plan are in [docs/GDD.md](docs/GDD.md#status).

## Versions

Releases are git tags in [semantic versioning](https://semver.org) form, numbered by milestone: `v0.1.0` is
the end of M1, `v0.2.0` the end of M2, `v0.3.x` the releases made during M3, and so on; `v1.0.0` will be the
public release (M7). Within a milestone the last number goes up with every release. Each release is listed on
the [Releases page](https://github.com/pawelpukszta/BrushGarden/releases). Every change reaches `master`
through its own branch and a pull request.

## Credits

- 3D models: [Quaternius](https://quaternius.com), *Stylized Nature MegaKit*, CC0 1.0.
- Interface font: [Nunito](https://github.com/googlefonts/nunito), SIL Open Font License 1.1 (`assets/fonts/LICENSE-Nunito.txt`).
- Toolbar icons, logo and wordmark: supplied by the author.
- Rendering: [three.js](https://threejs.org), MIT. The day sky uses the scattering model of its `Sky` example (after Preetham et al.), rewritten into the game's sky shader.
- Inspiration for the game as a whole (look, toolbar, brush idea): a video by developer PEEP on X,
  <https://x.com/0xpeepai/status/2126072230765326637>. Brush Garden started as a hobby re-creation of that concept and is now growing its own character.
- Look of the cliff and the colours of grass, soil and rock: after the floating islands of [Sky Realms by Harmashyn](https://harmashyn.itch.io/sky-realms). Only the look is copied; the game contains no asset of that pack.
- Ideas for upcoming atmosphere effects: [folio-2025 by Bruno Simon](https://github.com/brunosimon/folio-2025) (MIT).
- Inspiration for the pointer trail (grass that lies down under the cursor and slowly rises):
  the *Interactive Trail System* in the [procedural grass lab by penev.tech](https://penev.tech/labs/grass),
  described in [Revisiting interaction systems: procedural grass](https://contra.com/community/oPUrbEWu-revisiting-interaction-systems-procedural-grass-with).
  No code was taken from it; the effect here is an independent implementation.
- Code written with help from Claude.

## License

The code is released under the [MIT License](LICENSE). The 3D models in `assets/models` are by Quaternius (CC0 1.0), except `Grass_Reed.glb`, `Grass_Ears.glb`, `Mushroom_FlyAgaric.glb`, `Mushroom_Bolete.glb` and the four `Water_*.glb`, which `tools/build_own_models.py` generates and which are MIT like the code; `vendor/three` is three.js (MIT), and `vendor/tweakpane` is Tweakpane with its Essentials plugin (MIT).

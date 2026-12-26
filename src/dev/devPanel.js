// Developer panel (Tweakpane, vendored): live measurements always on top, tuning sliders in tabs under them.
// The sliders are generated from the *_TUNING tables in config/tuning.js, the one source of every value.
// Hidden by default. Toggle with the ` (backquote) key, or open the game with ?dev.
// Hover a row (desktop) to read what it measures or does.
import { Pane } from 'tweakpane';
import * as EssentialsPlugin from '@tweakpane/plugin-essentials';
import { TRIANGLE_BUDGET, MAX_GLOW_LIGHTS, ISLAND_SIZE, ISLAND_RADIUS } from '../config/island.js';
import { SEASON, WEATHER_TYPE } from '../config/tools.js';
import { applyColours } from '../world/colours.js';
import { levelWater } from '../world/world.js';
import { TRAIL, TRAIL_TUNING, FALL, FALL_TUNING, TILT, TILT_TUNING, SHAFT, SHAFT_TUNING, WIND, WIND_TUNING, SNOW, SNOW_TUNING, ICE, ICE_TUNING, STREAK, STREAK_TUNING, WEATHER, WEATHER_TUNING, SKY, SKY_TUNING, CLIFF, CLIFF_TUNING, COLOURS, COLOUR_TUNING, STORM, STORM_TUNING, GLOW, GLOW_TUNING, FIREFLY, FIREFLY_TUNING, MIST, MIST_TUNING, WATER, WATER_TUNING, CONTACT, CONTACT_TUNING, WAVE, WAVE_TUNING, PETAL, PETAL_TUNING, RAINBOW, RAINBOW_TUNING, MUSHROOM, MUSHROOM_TUNING, GRASS, GRASS_TUNING, PERF, PERF_TUNING } from '../config/tuning.js';
import { createGpuTimer } from './gpuTimer.js';

const formatCount = (/** @type {number} */ value) => Math.round(value).toLocaleString('en-US');
const jsHeap = () => /** @type {any} */ (performance).memory; // Chrome and Edge only, not in the standard types
const REFRESH_SECONDS = 0.5; // the counters show averages over this long and keep one sample per refresh
const HISTORY = 120;         // samples per counter graph: one minute
const REPORT_SAMPLES = 10;   // the copied report averages the last 5 seconds
const ISLAND_SIZE_NAMES = ['small', 'medium', 'large'];
const ANTIALIAS_NAMES = ['none', 'FXAA', 'MSAA 2x', 'MSAA 4x'];
/** @param {Record<string, number>} table @param {number} value */
const nameOf = (table, value) => (Object.keys(table).find((key) => table[key] === value) ?? String(value)).toLowerCase();
const average = (/** @type {number[]} */ values) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** Copy a text, saying on the button whether it worked; where the clipboard is blocked, print it to the console. @param {import('tweakpane').ButtonApi} button @param {string} text */
const copyWithFeedback = (button, text) => {
  const idleTitle = button.title;
  navigator.clipboard.writeText(text).then(() => { button.title = 'Copied'; }, () => { console.log(text); button.title = 'Blocked: printed to the console'; });
  setTimeout(() => { button.title = idleTitle; }, 2000);
};

/**
 * A bold readout added after the text of a Tweakpane label or title, so the number stands out from its name.
 * Tweakpane never rewrites that text afterwards, because the label and the title are set once.
 * @param {HTMLElement} owner the blade or pane element @param {string} selector the element holding the text
 */
const addReadout = (owner, selector) => {
  const readout = document.createElement('output');
  readout.className = 'dev-value';
  /** @type {HTMLElement} */ (owner.querySelector(selector)).append(readout);
  return readout;
};

/** A graph's top: the next 1, 2 or 5 times a power of ten above the value, so the scale stays readable. @param {number} value */
const niceCeiling = (value) => {
  const power = 10 ** Math.floor(Math.log10(value));
  return ([1, 2, 5, 10].find((step) => step * power >= value) ?? 10) * power;
};

/**
 * Builds the panel and returns the frame timer the frame loop calls: { begin(), end(frameSeconds) }.
 * @param {object} game
 * @param {import('three').WebGLRenderer} game.renderer
 * @param {import('../world/garden/garden.js').Garden} game.garden
 * @param {import('../world/sky/sky.js').Sky} game.sky
 * @param {import('../world/island/island.js').Island} game.island for rebuilding the cliff after its sliders move
 * @param {import('../world/sky/lights.js').PlacedLights} game.lights
 * @param {import('../world/effects/waterfalls.js').Waterfalls} game.waterfalls
 * @param {import('../world/effects/wildMushrooms.js').WildMushrooms} game.wildMushrooms settled again after their sliders move
 * @param {() => { pixelRatio: number, bloom: boolean, tiltShift: boolean, lightShafts: boolean }} game.quality what adaptive quality has left switched on
 * @param {import('../types').Environment} game.environment the atmosphere the player has set
 * @param {import('three/addons/controls/OrbitControls.js').OrbitControls} game.controls the camera, for its distance in the report
 */
export function createDevPanel({ renderer, island, garden, sky, lights, waterfalls, wildMushrooms, quality, environment, controls }) {
  const info = renderer.info;
  info.autoReset = false; // one frame = shadow pass + scene + bloom passes; count them together
  const gpuTimer = createGpuTimer(/** @type {WebGL2RenderingContext} */ (renderer.getContext()));
  let frameCount = 0, elapsed = 0, worstFrame = 0; // since the counters were last refreshed
  let fps = 0, frameMs = 0, worstFrameMs = 0, gpuMs = NaN; // what the counters show
  /** @type {{ fps: number, frameMs: number, worstFrameMs: number, gpuMs: number }[]} */
  const recent = []; // the last REPORT_SAMPLES readings, for the copied report

  const panel = document.createElement('aside');
  panel.id = 'dev';
  panel.hidden = !new URLSearchParams(location.search).has('dev');
  const measureBox = document.createElement('div'), tabsBox = document.createElement('div');
  measureBox.className = 'dev-measure';
  tabsBox.className = 'dev-tabs';
  panel.append(measureBox, tabsBox);
  document.body.append(panel);

  // --- measurements: always visible
  const measurePane = new Pane({ container: measureBox, title: 'Developer panel' });
  measurePane.registerPlugin(EssentialsPlugin);
  measurePane.element.title = 'The ` (backquote) key hides the panel; a click on this title folds the measurements.';
  const fpsReadout = addReadout(measurePane.element, '.tp-rotv_t');
  const fpsGraph = /** @type {import('tweakpane').FpsGraphApi} */ (measurePane.addBlade({ view: 'fpsgraph', label: 'FPS', rows: 2, min: 0, max: 120 }));
  fpsGraph.element.title = 'Frames per second over the last seconds. Capped by the display refresh rate; the target is 60. At the cap, read GPU time for the headroom.';

  // [label, read the value, show it in the label, starting top of the graph, what it is and what it affects]
  /** @type {[label: string, read: () => number, show: (value: number) => string, top: number, note: string][]} */
  const counters = [
    ['Frame', () => frameMs, (ms) => `${ms.toFixed(1)} ms, worst ${worstFrameMs.toFixed(1)}`, 50,
      'Time between frames. Above 16.7 ms the game drops below 60 fps; a high "worst" means stutter.'],
    ['GPU', () => gpuMs, (ms) => (Number.isNaN(ms) ? 'waiting' : `${ms.toFixed(1)} ms`), 20,
      'Time the graphics card spends on one frame (EXT_disjoint_timer_query_webgl2). Keeps moving under the 60 fps cap: 16.7 ms is the whole frame, so anything well below that is headroom.'],
    ['Draw calls', () => info.render.calls, formatCount, 100,
      'Separate draw commands per frame, shadow and bloom passes included. Each costs CPU time; instancing keeps this low.'],
    ['Triangles', () => info.render.triangles, formatCount, 1_000_000,
      'Triangles sent to the GPU per frame, counting shadow casters twice. The main cost of dense gardens.'],
    ['Geometries', () => info.memory.geometries, formatCount, 100,
      'Geometries kept in GPU memory. Should stay flat while you paint; a line that only climbs is a leak.'],
    ['Textures', () => info.memory.textures, formatCount, 50,
      'Textures kept in GPU memory. Should stay flat while you paint; a line that only climbs is a leak.'],
    ['Shaders', () => info.programs?.length ?? 0, formatCount, 50,
      'Compiled shader programs. A jump means a recompile (a short freeze); steady growth means a leak.'],
    ['JS memory', () => (jsHeap() ? jsHeap().usedJSHeapSize / 1048576 : NaN), (mb) => (Number.isNaN(mb) ? 'not in this browser' : `${mb.toFixed(0)} MB`), 200,
      'JavaScript heap in use (Chrome and Edge only). Undo snapshots and the item list live here. A saw-tooth is normal garbage collection; a rising floor is a leak.'],
  ];
  if (!gpuTimer.supported) {
    counters.splice(1, 1); // no graph for a value that never comes
    const missing = { text: 'not available: this browser has no EXT_disjoint_timer_query_webgl2 (desktop Chrome has it)' };
    measurePane.addBinding(missing, 'text', { readonly: true, label: 'GPU', multiline: true, rows: 2, interval: 0 });
  }
  const counterGraphs = counters.map(([label, , , top, note]) => {
    const sample = { value: 0 };
    const binding = measurePane.addBinding(sample, 'value', { readonly: true, view: 'graph', label, min: 0, max: top, rows: 1.5, bufferSize: HISTORY, interval: 0 });
    binding.element.title = note;
    const readout = addReadout(binding.element, '.tp-lblv_l');
    // shortcut: Tweakpane 4 has no public setter for a graph's range; this reaches its internal props. Recheck when updating vendor/tweakpane.
    const graphProps = /** @type {any} */ (binding).controller.valueController.props;
    return { sample, binding, graphProps, readout };
  });

  const glContext = renderer.getContext();
  const rendererInfo = glContext.getExtension('WEBGL_debug_renderer_info');
  const gpuName = String(glContext.getParameter(rendererInfo ? rendererInfo.UNMASKED_RENDERER_WEBGL : glContext.RENDERER));

  /** Everything that moves the frame rate, with the measurements of the last 5 seconds: one text to paste into a chat or an issue. */
  const measurementReport = () => {
    if (!recent.length) return 'Brush Garden: no measurements yet, the first arrive half a second after start.';
    const effects = quality();
    const onOff = (/** @type {boolean | number} */ on) => (on ? 'on' : 'off');
    const gpuReadings = recent.map((reading) => reading.gpuMs).filter((ms) => !Number.isNaN(ms));
    const heap = jsHeap();
    return [
      `Brush Garden measurement, ${new Date().toLocaleString('en-GB')}, average of the last ${(recent.length * REFRESH_SECONDS).toFixed(1)} s`,
      `Measured: ${average(recent.map((reading) => reading.fps)).toFixed(1)} FPS, frame ${average(recent.map((reading) => reading.frameMs)).toFixed(1)} ms (worst ${Math.max(...recent.map((reading) => reading.worstFrameMs)).toFixed(1)}), GPU ${gpuReadings.length ? `${average(gpuReadings).toFixed(1)} ms` : (gpuTimer.supported ? 'no reading yet' : 'not available in this browser')}`,
      `Per frame: ${formatCount(info.render.calls)} draw calls, ${formatCount(info.render.triangles)} triangles drawn (shadow casters count twice)`,
      `Memory: ${info.memory.geometries} geometries, ${info.memory.textures} textures, ${info.programs?.length ?? 0} shader programs, JS heap ${heap ? `${(heap.usedJSHeapSize / 1048576).toFixed(0)} MB` : 'not available'}`,
      `Garden: ${ISLAND_SIZE_NAMES[ISLAND_SIZE]} island (radius ${ISLAND_RADIUS}), painted triangles ${formatCount(garden.triangles)} / ${formatCount(TRIANGLE_BUDGET)} (${(garden.triangles / TRIANGLE_BUDGET * 100).toFixed(0)}%), ${formatCount(garden.all().length)} objects in ${Object.keys(garden.pools).length} pools, ${lights.glows.length} glows, ${lights.fireflies.length} fireflies, ${waterfalls.count} waterfalls`,
      `Screen: canvas ${renderer.domElement.width} x ${renderer.domElement.height}, pixel ratio ${effects.pixelRatio.toFixed(2)}, camera ${controls.getDistance().toFixed(1)} units from the centre`,
      `Effects: tilt-shift ${onOff(effects.tiltShift)}, bloom ${onOff(effects.bloom)}, shadows ${onOff(sky.sun.castShadow)}, light shafts ${onOff(effects.lightShafts)}`,
      `Experiments: adaptive ${onOff(PERF.adaptive > 0.5)}, grass ${onOff(PERF.grass > 0.5)}, grass shadows ${onOff(PERF.grassShadows > 0.5)}, antialias ${ANTIALIAS_NAMES[Math.round(PERF.antialias)] ?? PERF.antialias}, resolution ${PERF.resolution}, grass spacing ${GRASS.spacing}`,
      `Scene: ${nameOf(SEASON, environment.season)}, weather ${nameOf(WEATHER_TYPE, environment.weather)} (in effect: ${nameOf(WEATHER_TYPE, sky.weather)} ${sky.weatherStrength.toFixed(2)}), ${environment.time.toFixed(1)} h, wind ${environment.wind.toFixed(2)}`,
      `GPU: ${gpuName}`,
    ].join('\n');
  };
  const reportButton = measurePane.addButton({ title: 'Copy measurements and settings' });
  reportButton.element.title = 'Copies the last 5 seconds of measurements with everything that changes the frame rate. Hold the camera still for 5 seconds first.';
  reportButton.on('click', () => copyWithFeedback(reportButton, measurementReport()));

  // --- tuning and status: one tab per area, under the measurements
  const settingsPane = new Pane({ container: tabsBox, title: 'Tuning' }); // a title makes it collapsible: phones have no backquote key
  const tabs = settingsPane.addTab({ pages: [{ title: 'Performance' }, { title: 'Effects' }, { title: 'Wind' }, { title: 'Weather' }, { title: 'Grass' }, { title: 'Island' }] });
  const [performancePage, effectsPage, windPage, weatherPage, grassPage, islandPage] = tabs.pages;

  /**
   * Sliders write straight into the values the game reads; changes survive a reload so you can iterate.
   * @param {import('tweakpane').FolderApi} page @param {string} title @param {string} storageKey where the changes are kept
   * @param {Record<string, (string | number)[]>} table a *_TUNING table from config/tuning.js
   * @param {Record<string, number>} values the object the game reads
   * @param {boolean} [expanded] open at start; the first section of each tab is
   * @param {() => void} [apply] for values that are built into a mesh: called once stored values are loaded and after every change
   */
  const addTuningSection = (page, title, storageKey, table, values, expanded = false, apply) => {
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
      if (stored) { Object.assign(values, stored); apply?.(); }
    } catch { /* nothing stored */ }
    const folder = page.addFolder({ title, expanded });
    for (const [name, [, min, max, note, step]] of Object.entries(table)) {
      const isSwitch = step !== undefined && +step === 1 && +max - +min === 1;
      // a switch shows a 0 / 1 value as on / off; the game keeps reading the number
      const switchState = { get on() { return values[name] > 0.5; }, set on(on) { values[name] = on ? 1 : 0; } };
      const binding = isSwitch
        ? folder.addBinding(switchState, 'on', { label: name })
        : name.endsWith('Colour') ? folder.addBinding(values, name, { view: 'color' })
        : folder.addBinding(values, name, { min: +min, max: +max, step: step === undefined ? undefined : +step, format: (value) => String(+value.toFixed(3)) });
      binding.element.title = String(note);
    }
    folder.on('change', () => { localStorage.setItem(storageKey, JSON.stringify(values)); apply?.(); });
    folder.addButton({ title: 'Reset to defaults' }).on('click', () => {
      for (const [name, [defaultValue]] of Object.entries(table)) values[name] = +defaultValue;
      folder.refresh(); // fires 'change', which stores the defaults: remove them after it
      localStorage.removeItem(storageKey);
    });
    const copyButton = folder.addButton({ title: 'Copy values as JSON' });
    copyButton.on('click', () => copyWithFeedback(copyButton, JSON.stringify(values)));
  };
  addTuningSection(performancePage, 'Performance experiments', 'brush-garden-perf-3', PERF_TUNING, PERF, true);
  addTuningSection(effectsPage, 'Tilt-shift', 'brush-garden-tilt-1', TILT_TUNING, TILT, true);
  addTuningSection(effectsPage, 'Light shafts', 'brush-garden-shaft-1', SHAFT_TUNING, SHAFT);
  addTuningSection(effectsPage, 'Glow light', 'brush-garden-glow-1', GLOW_TUNING, GLOW);
  addTuningSection(effectsPage, 'Wild fireflies', 'brush-garden-firefly-1', FIREFLY_TUNING, FIREFLY, false, () => lights.settleFireflies());
  addTuningSection(effectsPage, 'Wild mushrooms', 'brush-garden-mushroom-1', MUSHROOM_TUNING, MUSHROOM, false, () => wildMushrooms.settle());
  addTuningSection(effectsPage, 'Waterfall', 'brush-garden-fall-1', FALL_TUNING, FALL);
  addTuningSection(effectsPage, 'Frozen waterfall', 'brush-garden-ice-1', ICE_TUNING, ICE);
  addTuningSection(windPage, 'Travelling wind', 'brush-garden-wind-1', WIND_TUNING, WIND, true);
  addTuningSection(windPage, 'Wind streaks', 'brush-garden-streak-1', STREAK_TUNING, STREAK);
  addTuningSection(windPage, 'Petals in the spring wind', 'brush-garden-petal-1', PETAL_TUNING, PETAL);
  addTuningSection(windPage, 'Pointer trail', 'brush-garden-tuning-3', TRAIL_TUNING, TRAIL);
  addTuningSection(weatherPage, 'Living weather', 'brush-garden-weather-1', WEATHER_TUNING, WEATHER, true);
  addTuningSection(weatherPage, 'Scattering sky', 'brush-garden-sky-1', SKY_TUNING, SKY);
  addTuningSection(weatherPage, 'Thunderstorm', 'brush-garden-storm-1', STORM_TUNING, STORM);
  addTuningSection(weatherPage, 'Mist over water', 'brush-garden-mist-1', MIST_TUNING, MIST);
  addTuningSection(weatherPage, 'Rainbow over a waterfall', 'brush-garden-rainbow-1', RAINBOW_TUNING, RAINBOW);
  addTuningSection(weatherPage, 'Snow: tracks, caps and drifts', 'brush-garden-snow-1', SNOW_TUNING, SNOW);
  addTuningSection(grassPage, 'Grass brush', 'brush-garden-grass-1', GRASS_TUNING, GRASS, true);
  addTuningSection(islandPage, 'Cliff', 'brush-garden-cliff-1', CLIFF_TUNING, CLIFF, true, () => island.rebuildCliff());
  addTuningSection(islandPage, 'Water: depth and colour', 'brush-garden-water-1', WATER_TUNING, WATER, false, levelWater);
  addTuningSection(islandPage, 'Water: waves', 'brush-garden-wave-1', WAVE_TUNING, WAVE);
  addTuningSection(islandPage, 'Water: foam and rings at things', 'brush-garden-contact-1', CONTACT_TUNING, CONTACT);
  addTuningSection(islandPage, 'Colours: plants, ground, boulders', 'brush-garden-colours-1', COLOUR_TUNING, COLOURS, false, applyColours);

  // the state of the garden and the renderer, in the Performance tab under the experiments
  /** @type {[label: string, read: () => string, note: string][]} */
  const statusRows = [
    ['Painted triangles', () => `${formatCount(garden.triangles)} / ${formatCount(TRIANGLE_BUDGET)} (${(garden.triangles / TRIANGLE_BUDGET * 100).toFixed(0)}%)`,
      'Triangles of everything placed with brushes, against the budget. At 100% the brushes stop planting.'],
    ['Painted objects', () => `${formatCount(garden.all().length)} in ${Object.keys(garden.pools).length} pools`,
      'Placed instances and the model pools holding them. More pools means more draw calls; more objects means more triangles.'],
    ['Lights', () => `${lights.glows.length} / ${MAX_GLOW_LIGHTS} glows, ${formatCount(lights.fireflies.length)} / ${formatCount(FIREFLY.limit)} wild fireflies`,
      'Glows are real point lights: every lit pixel pays for all six slots. Fireflies are sprites and nearly free.'],
    ['Waterfalls', () => `${waterfalls.count} falls, ${waterfalls.width.toFixed(1)} units wide`,
      'Stretches of the rim where painted water spills over. All falls share two draw calls; the rim is rescanned only when water changes.'],
    ['Resolution', () => `${renderer.domElement.width} x ${renderer.domElement.height}, pixel ratio ${quality().pixelRatio.toFixed(2)}`,
      'Size of the rendered image. Adaptive quality lowers the pixel ratio by itself when frames stay slow.'],
    ['Effects', () => `tilt-shift ${quality().tiltShift ? 'on' : 'off'}, bloom ${quality().bloom ? 'on' : 'off'}\nshadows ${sky.sun.castShadow ? 'on' : 'off'}, light shafts ${quality().lightShafts ? 'on' : 'off'}`,
      'The most expensive effects. Adaptive quality turns them off, in that order, as a last resort.'],
  ];
  const statusFolder = performancePage.addFolder({ title: 'Garden and renderer' });
  const status = /** @type {Record<string, string>} */ ({});
  const statusBindings = statusRows.map(([label, read, note]) => {
    status[label] = read();
    const lines = status[label].split('\n').length;
    const binding = statusFolder.addBinding(status, label, { readonly: true, multiline: lines > 1, rows: lines, interval: 0 });
    binding.element.title = note;
    return binding;
  });

  addEventListener('keydown', (event) => {
    if (event.key === '`' && /** @type {HTMLElement} */ (event.target).tagName !== 'INPUT') panel.hidden = !panel.hidden;
  });

  /** Take one sample of every counter and redraw the readouts; only while the panel is open. */
  const refresh = () => {
    fpsReadout.textContent = `${fps.toFixed(0)} FPS`;
    counterGraphs.forEach(({ sample, binding, graphProps, readout }, i) => {
      const [, read, show] = counters[i];
      const value = read();
      sample.value = Number.isNaN(value) ? 0 : value;
      if (sample.value > graphProps.get('max')) graphProps.set('max', niceCeiling(sample.value * 1.25)); // only grows, so a past peak stays on the graph
      readout.textContent = show(value);
      binding.refresh();
    });
    statusRows.forEach(([label, read], i) => { status[label] = read(); statusBindings[i].refresh(); });
  };
  refresh();

  return {
    /** Call at the start of every frame, before rendering. */
    begin() { info.reset(); fpsGraph.begin(); gpuTimer.begin(); },
    /** Call after rendering, with the unclamped frame time in seconds. */
    /** @param {number} frameSeconds */
    end(frameSeconds) {
      gpuTimer.end();
      fpsGraph.end();
      frameCount++; elapsed += frameSeconds; worstFrame = Math.max(worstFrame, frameSeconds);
      if (elapsed < REFRESH_SECONDS) return;
      fps = frameCount / elapsed; frameMs = elapsed / frameCount * 1000; worstFrameMs = worstFrame * 1000;
      const measuredGpuMs = gpuTimer.takeAverageMs();
      if (!Number.isNaN(measuredGpuMs)) gpuMs = measuredGpuMs; // no query finished this time: keep the last value
      recent.push({ fps, frameMs, worstFrameMs, gpuMs: measuredGpuMs });
      if (recent.length > REPORT_SAMPLES) recent.shift();
      frameCount = elapsed = worstFrame = 0;
      if (!panel.hidden) refresh();
    },
  };
}

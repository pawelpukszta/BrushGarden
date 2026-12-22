// Developer panel: live performance meters with a one-line note on what each one means.
// It also hosts live tuning sliders for effects that need a human eye (config/tuning.js).
// Hidden by default. Toggle with the ` (backquote) key, or open the game with ?dev.
import { TRIANGLE_BUDGET, MAX_GLOW_LIGHTS, MAX_FIREFLIES } from '../config/island.js';
import { TRAIL, TRAIL_TUNING, FALL, FALL_TUNING, TILT, TILT_TUNING, SHAFT, SHAFT_TUNING, WIND, WIND_TUNING, SNOW, SNOW_TUNING, ICE, ICE_TUNING, STREAK, STREAK_TUNING, WEATHER, WEATHER_TUNING, STORM, STORM_TUNING, GLOW, GLOW_TUNING, GRASS, GRASS_TUNING, PERF, PERF_TUNING } from '../config/tuning.js';

const formatCount = (/** @type {number} */ value) => Math.round(value).toLocaleString('en-US');
const jsHeap = () => /** @type {any} */ (performance).memory; // Chrome and Edge only, not in the standard types
const REFRESH_SECONDS = 0.5; // the meters show averages over this long

/**
 * Builds the panel and returns the frame timer the frame loop calls: { begin(), end(frameSeconds) }.
 * @param {object} game
 * @param {import('three').WebGLRenderer} game.renderer
 * @param {import('../world/garden/garden.js').Garden} game.garden
 * @param {import('../world/sky/sky.js').Sky} game.sky
 * @param {import('../world/sky/lights.js').PlacedLights} game.lights
 * @param {import('../world/effects/waterfalls.js').Waterfalls} game.waterfalls
 * @param {() => { pixelRatio: number, bloom: boolean, tiltShift: boolean, lightShafts: boolean }} game.quality what adaptive quality has left switched on
 */
export function createDevPanel({ renderer, garden, sky, lights, waterfalls, quality }) {
  const info = renderer.info;
  info.autoReset = false; // one frame = shadow pass + scene + bloom passes; count them together
  let frameCount = 0, elapsed = 0, worstFrame = 0; // since the meters were last refreshed
  let fps = 0, frameMs = 0, worstFrameMs = 0;      // what the meters show

  // [label, value, what it is and what it affects]
  /** @type {[label: string, read: () => string, note: string][]} */
  const meters = [
    ['FPS', () => `${fps.toFixed(0)}`,
      'Frames drawn per second, averaged over half a second. Capped by the display refresh rate; the target is 60.'],
    ['Frame time', () => `${frameMs.toFixed(1)} ms (worst ${worstFrameMs.toFixed(1)})`,
      'Time between frames. Above 16.7 ms the game drops below 60 fps; a high "worst" means stutter.'],
    ['Draw calls', () => formatCount(info.render.calls),
      'Separate draw commands per frame, shadow and bloom passes included. Each costs CPU time; instancing keeps this low.'],
    ['Triangles drawn', () => formatCount(info.render.triangles),
      'Triangles sent to the GPU per frame, counting shadow casters twice. The main cost of dense gardens.'],
    ['Painted triangles', () => `${formatCount(garden.triangles)} / ${formatCount(TRIANGLE_BUDGET)} (${(garden.triangles / TRIANGLE_BUDGET * 100).toFixed(0)}%)`,
      'Triangles of everything placed with brushes, against the budget. At 100% the brushes stop planting.'],
    ['Painted objects', () => `${formatCount(garden.all().length)} in ${Object.keys(garden.pools).length} pools`,
      'Placed instances and the model pools holding them. More pools means more draw calls; more objects means more triangles.'],
    ['Lights', () => `${lights.glows.length} / ${MAX_GLOW_LIGHTS} glows, ${formatCount(lights.fireflies.length)} / ${formatCount(MAX_FIREFLIES)} fireflies`,
      'Glows are real point lights: every lit pixel pays for all six slots. Fireflies are sprites and nearly free.'],
    ['Waterfalls', () => `${waterfalls.count} falls, ${waterfalls.width.toFixed(1)} units wide`,
      'Stretches of the rim where painted water spills over. All falls share two draw calls; the rim is rescanned only when water changes.'],
    ['Resolution', () => `${renderer.domElement.width} x ${renderer.domElement.height} (pixel ratio ${quality().pixelRatio.toFixed(2)})`,
      'Size of the rendered image. The game lowers the pixel ratio by itself when frames stay slow.'],
    ['Effects', () => `tilt-shift ${quality().tiltShift ? 'on' : 'off'}, bloom ${quality().bloom ? 'on' : 'off'}, shadows ${sky.sun.castShadow ? 'on' : 'off'}, light shafts ${quality().lightShafts ? 'on' : 'off'}`,
      'The three most expensive effects. Adaptive quality turns them off, in that order, as a last resort.'],
    ['GPU resources', () => `${info.memory.geometries} geometries, ${info.memory.textures} textures, ${info.programs?.length ?? 0} shaders`,
      'Objects kept in GPU memory. These should stay flat while you paint; steady growth means a leak.'],
    ['JS memory', () => (jsHeap() ? `${(jsHeap().usedJSHeapSize / 1048576).toFixed(0)} MB` : 'not available in this browser'),
      'JavaScript heap in use (Chrome and Edge only). Undo snapshots and the item list live here.'],
  ];

  const panel = document.createElement('aside');
  panel.id = 'dev';
  panel.hidden = !new URLSearchParams(location.search).has('dev');
  panel.innerHTML = '<h2>Developer panel <small>press ` to hide</small></h2>'
    + meters.map(([label, , note]) => `<div><b>${label}</b><output></output><p>${note}</p></div>`).join('');

  // --- live tuning: sliders write straight into the values the game reads; they survive a reload so you can iterate
  /**
   * @param {string} title @param {string} storageKey where the changes are kept
   * @param {Record<string, (string | number)[]>} table a *_TUNING table from config/tuning.js
   * @param {Record<string, number>} values the object the game reads
   */
  const addTuningSection = (title, storageKey, table, values) => {
    try { Object.assign(values, JSON.parse(localStorage.getItem(storageKey) ?? 'null')); } catch { /* nothing stored */ }
    const section = document.createElement('section');
    const json = document.createElement('textarea'); // the current values, ready to copy into config/tuning.js
    const showJson = () => { json.value = JSON.stringify(values); };
    /** @type {(() => void)[]} */
    const resets = [];
    section.innerHTML = `<h2>${title} <small>changes apply at once</small></h2>`;
    for (const [name, [defaultValue, min, max, note]] of Object.entries(table)) {
      const row = document.createElement('div');
      row.innerHTML = `<b>${name}</b><span><input type="range" min="${min}" max="${max}" step="any" aria-label="${name}"><output class="tune"></output></span><p>${note}</p>`;
      const input = /** @type {HTMLInputElement} */ (row.querySelector('input')), readout = /** @type {HTMLOutputElement} */ (row.querySelector('output'));
      const setValue = (/** @type {number} */ value) => { values[name] = value; input.value = String(value); readout.textContent = value.toFixed(2); };
      setValue(values[name]);
      input.oninput = () => { setValue(+input.value); localStorage.setItem(storageKey, JSON.stringify(values)); showJson(); };
      resets.push(() => setValue(+defaultValue));
      section.append(row);
    }
    const resetButton = document.createElement('button');
    resetButton.textContent = 'Reset to defaults';
    resetButton.onclick = () => { resets.forEach((reset) => reset()); localStorage.removeItem(storageKey); showJson(); };
    json.readOnly = true;
    json.setAttribute('aria-label', `Current ${title.toLowerCase()} values as JSON`);
    section.append(resetButton, json);
    panel.append(section);
    showJson();
  };
  addTuningSection('Pointer trail', 'brush-garden-tuning-3', TRAIL_TUNING, TRAIL);
  addTuningSection('Waterfall', 'brush-garden-fall-1', FALL_TUNING, FALL);
  addTuningSection('Tilt-shift', 'brush-garden-tilt-1', TILT_TUNING, TILT);
  addTuningSection('Light shafts', 'brush-garden-shaft-1', SHAFT_TUNING, SHAFT);
  addTuningSection('Travelling wind', 'brush-garden-wind-1', WIND_TUNING, WIND);
  addTuningSection('Wind streaks', 'brush-garden-streak-1', STREAK_TUNING, STREAK);
  addTuningSection('Living weather', 'brush-garden-weather-1', WEATHER_TUNING, WEATHER);
  addTuningSection('Thunderstorm', 'brush-garden-storm-1', STORM_TUNING, STORM);
  addTuningSection('Glow light', 'brush-garden-glow-1', GLOW_TUNING, GLOW);
  addTuningSection('Grass brush', 'brush-garden-grass-1', GRASS_TUNING, GRASS);
  addTuningSection('Performance experiments', 'brush-garden-perf-3', PERF_TUNING, PERF);
  addTuningSection('Snow: tracks, caps and drifts', 'brush-garden-snow-1', SNOW_TUNING, SNOW);
  addTuningSection('Frozen waterfall', 'brush-garden-ice-1', ICE_TUNING, ICE);

  document.body.append(panel);
  const meterOutputs = [...panel.querySelectorAll('output:not(.tune)')];

  addEventListener('keydown', (event) => {
    if (event.key === '`' && /** @type {HTMLElement} */ (event.target).tagName !== 'INPUT') panel.hidden = !panel.hidden;
  });

  return {
    /** Call at the start of every frame, before rendering. */
    begin() { info.reset(); },
    /** Call after rendering, with the unclamped frame time in seconds. */
    /** @param {number} frameSeconds */
    end(frameSeconds) {
      frameCount++; elapsed += frameSeconds; worstFrame = Math.max(worstFrame, frameSeconds);
      if (elapsed < REFRESH_SECONDS) return;
      fps = frameCount / elapsed; frameMs = elapsed / frameCount * 1000; worstFrameMs = worstFrame * 1000;
      frameCount = elapsed = worstFrame = 0;
      if (panel.hidden) return;
      meters.forEach(([, read], i) => { meterOutputs[i].textContent = read(); });
      meterOutputs[0].className = fps >= 55 ? 'good' : fps >= 40 ? 'warn' : 'bad';
    },
  };
}

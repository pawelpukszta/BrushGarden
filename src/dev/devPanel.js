// Developer panel: live performance meters with a one-line note on what each one means.
// It also hosts live tuning sliders for effects that need a human eye (pointer breeze).
// Hidden by default. Toggle with the ` (backquote) key, or open the game with ?dev.
import { TRI_BUDGET, MAX_GLOWS, MAX_FIREFLIES } from '../config/island.js';
import { BREEZE, BREEZE_TUNING, FALL, FALL_TUNING, TILT, TILT_TUNING, SHAFT, SHAFT_TUNING, WIND, WIND_TUNING, SNOW, SNOW_TUNING, ICE, ICE_TUNING, STREAK, STREAK_TUNING, WEATHER, WEATHER_TUNING, STORM, STORM_TUNING, GLOW, GLOW_TUNING } from '../config/tuning.js';

const TUNING_KEY = 'brush-garden-tuning-3'; // bump when the set of tunables changes

const n = (v) => Math.round(v).toLocaleString('en-US');

/** ctx: { renderer, garden, sky, falls, state: () => ({ pixelRatio, bloom, tilt }) } */
export function createDevPanel({ renderer, garden, sky, falls, state }) {
  const info = renderer.info;
  info.autoReset = false; // one frame = shadow pass + scene + bloom passes; count them together
  let frames = 0, time = 0, worst = 0, fps = 0, ms = 0, worstMs = 0;

  // [label, value, what it is and what it affects]
  const meters = [
    ['FPS', () => `${fps.toFixed(0)}`,
      'Frames drawn per second, averaged over half a second. Capped by the display refresh rate; the target is 60.'],
    ['Frame time', () => `${ms.toFixed(1)} ms (worst ${worstMs.toFixed(1)})`,
      'Time between frames. Above 16.7 ms the game drops below 60 fps; a high "worst" means stutter.'],
    ['Draw calls', () => n(info.render.calls),
      'Separate draw commands per frame, shadow and bloom passes included. Each costs CPU time; instancing keeps this low.'],
    ['Triangles drawn', () => n(info.render.triangles),
      'Triangles sent to the GPU per frame, counting shadow casters twice. The main cost of dense gardens.'],
    ['Painted triangles', () => `${n(garden.tris)} / ${n(TRI_BUDGET)} (${(garden.tris / TRI_BUDGET * 100).toFixed(0)}%)`,
      'Triangles of everything placed with brushes, against the budget. At 100% the brushes stop planting.'],
    ['Painted objects', () => `${n(garden.all().length)} in ${Object.keys(garden.pools).length} pools`,
      'Placed instances and the model pools holding them. More pools means more draw calls; more objects means more triangles.'],
    ['Lights', () => `${sky.glows.length} / ${MAX_GLOWS} glows, ${n(sky.fireflies.length)} / ${n(MAX_FIREFLIES)} fireflies`,
      'Glows are real point lights: every lit pixel pays for all six slots. Fireflies are sprites and nearly free.'],
    ['Waterfalls', () => `${falls.count} falls, ${falls.width.toFixed(1)} units wide`,
      'Stretches of the rim where painted water spills over. All falls share two draw calls; the rim is rescanned only when water changes.'],
    ['Resolution', () => `${renderer.domElement.width} x ${renderer.domElement.height} (pixel ratio ${state().pixelRatio.toFixed(2)})`,
      'Size of the rendered image. The game lowers the pixel ratio by itself when frames stay slow.'],
    ['Effects', () => `tilt-shift ${state().tilt ? 'on' : 'off'}, bloom ${state().bloom ? 'on' : 'off'}, shadows ${sky.sun.castShadow ? 'on' : 'off'}, light shafts ${state().shafts ? 'on' : 'off'}`,
      'The three most expensive effects. Adaptive quality turns them off, in that order, as a last resort.'],
    ['GPU resources', () => `${info.memory.geometries} geometries, ${info.memory.textures} textures, ${info.programs.length} shaders`,
      'Objects kept in GPU memory. These should stay flat while you paint; steady growth means a leak.'],
    ['JS memory', () => (performance.memory ? `${(performance.memory.usedJSHeapSize / 1048576).toFixed(0)} MB` : 'not available in this browser'),
      'JavaScript heap in use (Chrome and Edge only). Undo snapshots and the item list live here.'],
  ];

  const el = document.createElement('aside');
  el.id = 'dev';
  el.hidden = !new URLSearchParams(location.search).has('dev');
  el.innerHTML = '<h2>Developer panel <small>press ` to hide</small></h2>'
    + meters.map(([label, , note]) => `<div><b>${label}</b><output></output><p>${note}</p></div>`).join('');
  // --- live tuning: sliders write straight into the live values; they survive a reload so you can iterate
  const tuning = (title, key, TUNING, live) => {
    try { Object.assign(live, JSON.parse(localStorage.getItem(key))); } catch { /* nothing stored */ }
    const tune = document.createElement('section');
    const dump = document.createElement('textarea');
    const show = () => { dump.value = JSON.stringify(live); };
    tune.innerHTML = `<h2>${title} <small>changes apply at once</small></h2>`;
    for (const [k, [def, min, max, note]] of Object.entries(TUNING)) {
      const row = document.createElement('div');
      row.innerHTML = `<b>${k}</b><span><input type="range" min="${min}" max="${max}" step="any" aria-label="${k}"><output class="tune"></output></span><p>${note}</p>`;
      const [input, out] = [row.querySelector('input'), row.querySelector('output')];
      const set = (v) => { live[k] = v; input.value = v; out.textContent = (+v).toFixed(2); };
      set(live[k]);
      input.oninput = () => { set(+input.value); localStorage.setItem(key, JSON.stringify(live)); show(); };
      row._reset = () => set(def);
      tune.append(row);
    }
    const reset = document.createElement('button');
    reset.textContent = 'Reset to defaults';
    reset.onclick = () => { tune.querySelectorAll('div').forEach((r) => r._reset()); localStorage.removeItem(key); show(); };
    dump.readOnly = true;
    dump.setAttribute('aria-label', `Current ${title.toLowerCase()} values as JSON`);
    tune.append(reset, dump);
    el.append(tune);
    show();
  };
  tuning('Pointer trail', TUNING_KEY, BREEZE_TUNING, BREEZE);
  tuning('Waterfall', 'brush-garden-fall-1', FALL_TUNING, FALL);
  tuning('Tilt-shift', 'brush-garden-tilt-1', TILT_TUNING, TILT);
  tuning('Light shafts', 'brush-garden-shaft-1', SHAFT_TUNING, SHAFT);
  tuning('Travelling wind', 'brush-garden-wind-1', WIND_TUNING, WIND);
  tuning('Wind streaks', 'brush-garden-streak-1', STREAK_TUNING, STREAK);
  tuning('Living weather', 'brush-garden-weather-1', WEATHER_TUNING, WEATHER);
  tuning('Thunderstorm', 'brush-garden-storm-1', STORM_TUNING, STORM);
  tuning('Glow light', 'brush-garden-glow-1', GLOW_TUNING, GLOW);
  tuning('Snow: tracks, caps and drifts', 'brush-garden-snow-1', SNOW_TUNING, SNOW);
  tuning('Frozen waterfall', 'brush-garden-ice-1', ICE_TUNING, ICE);

  document.body.append(el);
  const outputs = [...el.querySelectorAll('output:not(.tune)')];

  addEventListener('keydown', (e) => {
    if (e.key === '`' && e.target.tagName !== 'INPUT') el.hidden = !el.hidden;
  });

  return {
    /** Call at the start of every frame, before rendering. */
    begin() { info.reset(); },
    /** Call after rendering, with the unclamped frame time in seconds. */
    end(dt) {
      frames++; time += dt; worst = Math.max(worst, dt);
      if (time < 0.5) return;
      fps = frames / time; ms = time / frames * 1000; worstMs = worst * 1000;
      frames = time = worst = 0;
      if (el.hidden) return;
      meters.forEach(([, value], i) => { outputs[i].textContent = value(); });
      outputs[0].className = fps >= 55 ? 'good' : fps >= 40 ? 'warn' : 'bad';
    },
  };
}

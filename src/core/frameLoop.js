// The frame loop: everything that happens once per frame, in order.
import { WEATHER_TYPE } from '../config/tools.js';
import { TRAIL, WIND, PERF } from '../config/tuning.js';
import { renderer, controls } from './renderer.js';
import { updatePostprocessing, renderFrame } from './postprocessing.js';
import { adaptQuality, applyPerformanceExperiments, economy } from './quality.js';
import { environment, editing } from './state.js';
import { world } from '../world/world.js';
import { sharedUniforms } from '../world/garden/foliageMaterial.js';
import { updateTimeGlide } from '../world/sky/timeOfDay.js';
import { updateLeafFlurry } from '../world/effects/leafFlurry.js';
import { audio } from '../audio/gardenAudio.js';
import { brushCursor, updateBrushCursor } from '../editing/brushCursor.js';
import { updatePreview } from '../brushes/preview.js';
import { updateTopBar } from '../ui/topBar.js';
import { refreshToolPanel } from '../ui/toolPanel.js';

/** The developer panel's frame timer; set by main.js once the panel exists. @type {{ begin(): void, end(frameSeconds: number): void }} */
export const frameTimer = { begin() {}, end() {} };

const MAX_FRAME_SECONDS = 0.1; // a longer gap (tab in the background) is treated as this much time
const ECONOMY_FRAME_MS = 1000 / 30 - 2; // 30 fps in economy mode; the 2 ms let a 60 Hz display draw exactly every other frame
let lastFrameTime = performance.now(), frameNumber = 0;

/** Pointer trail: feed the lean field (effects/pointerTrail.js) with the cursor position and its smoothed speed. */
const pointer = { x: 0, z: 0, velocityX: 0, velocityZ: 0, over: false }; // over: the pointer was over the island last frame
/** @param {number} dt seconds since the last frame */
function feedPointerTrail(dt) {
  const x = brushCursor.position.x, z = brushCursor.position.z, over = brushCursor.visible && dt > 0;
  if (over && pointer.over) {
    pointer.velocityX += ((x - pointer.x) / dt - pointer.velocityX) * 0.25;
    pointer.velocityZ += ((z - pointer.z) / dt - pointer.velocityZ) * 0.25;
  } else pointer.velocityX = pointer.velocityZ = 0; // pointer just arrived or left: no phantom fling
  Object.assign(pointer, { x, z, over });
  // the eraser sweeps large areas, so while it is selected tracks in snow fill in 5 times faster (about 4 s)
  world.pointerTrail.update(dt, over, x, z, pointer.velocityX, pointer.velocityZ, editing.tool.id === 'eraser' ? 0.2 : 1);
  if (over && !editing.painting) world.windPetals.stir(dt, x, z, pointer.velocityX, pointer.velocityZ); // not while painting: the stroke itself is the show
  sharedUniforms.uBreeze.value.set(TRAIL.jitter, TRAIL.strength, TRAIL.bend, TRAIL.flutter);
}

/** One frame. @param {number} now a timestamp in milliseconds, as requestAnimationFrame gives it */
export function frame(now) {
  if (economy.on && now - lastFrameTime < ECONOMY_FRAME_MS) return;
  const { sky, lights, particles, waterfalls, snowdrifts } = world;
  const frameSeconds = (now - lastFrameTime) / 1000, dt = Math.min(frameSeconds, MAX_FRAME_SECONDS);
  lastFrameTime = now;
  frameTimer.begin();
  sharedUniforms.uTime.value += dt;

  const gliding = updateTimeGlide(dt);
  controls.update(dt); // with the time step the start screen's slow orbit keeps its speed at any frame rate
  sky.update(dt);
  lights.update(dt, sky.night);
  sharedUniforms.uGust.value.set(WIND.gust, WIND.size, WIND.stretch, WIND.sway);
  sharedUniforms.uGustPos.value.addScaledVector(sharedUniforms.uWindDir.value, sharedUniforms.uWind.value * WIND.speed * dt); // accumulated, so changing the wind never makes the gusts jump
  particles.update(sky, lights);
  waterfalls.update();
  snowdrifts.update();
  world.pondMist.update(dt, sky);
  world.waterContact.update();
  world.windPetals.update(dt, sky);
  world.rainbow.update(dt, sky);
  world.wildMushrooms.update(dt);
  updateLeafFlurry(dt);
  updatePreview();
  audio.update(environment, sky.night, waterfalls.width * (1 - sharedUniforms.uIce.value), sky.weather === WEATHER_TYPE.RAIN ? sky.weatherStrength : 0); // a frozen fall is silent
  updateTopBar();
  refreshToolPanel(); // every frame: the light dial turns with the camera, the sliders follow the day cycle

  feedPointerTrail(dt);
  updateBrushCursor();
  updatePostprocessing(sky);
  renderer.shadowMap.needsUpdate = frameNumber++ % 2 === 0;
  renderFrame();
  frameTimer.end(frameSeconds);
  applyPerformanceExperiments();
  if (frameSeconds < MAX_FRAME_SECONDS && !document.hidden && !economy.on && PERF.adaptive > 0.5) adaptQuality(frameSeconds); // 30 fps on purpose is not slow
}

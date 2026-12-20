// The frame loop: everything that happens once per frame, in order.
import { BREEZE, WIND } from '../config/tuning.js';
import { renderer, controls } from './renderer.js';
import { updatePostprocessing, renderFrame } from './postprocessing.js';
import { adaptQuality } from './quality.js';
import { environment, editing } from './state.js';
import { world } from '../world/world.js';
import { U } from '../world/garden/foliageMaterial.js';
import { updateTimeGlide } from '../world/sky/timeOfDay.js';
import { updateLeafFlurry } from '../world/effects/leafFlurry.js';
import { audio } from '../audio/gardenAudio.js';
import { brushCursor, updateBrushCursor } from '../editing/brushCursor.js';
import { updatePreview } from '../brushes/preview.js';
import { showNightIcon } from '../ui/toolbar.js';
import { refreshToolPanel } from '../ui/toolPanel.js';

/** The developer panel's frame timer ({ begin(), end(seconds) }); set by main.js once the panel exists. */
export const frameTimer = { begin() {}, end(frameSeconds) {} };

const MAX_FRAME_SECONDS = 0.1; // a longer gap (tab in the background) is treated as this much time
let lastFrameTime = performance.now(), frameNumber = 0, wasNight = null;

/** Pointer trail: feed the lean field (effects/pointerTrail.js) with the cursor position and its smoothed speed. */
const cursor = { x: 0, z: 0, vx: 0, vz: 0, on: false };
function feedPointerTrail(dt) {
  const x = brushCursor.position.x, z = brushCursor.position.z, on = brushCursor.visible && dt > 0;
  if (on && cursor.on) {
    cursor.vx += ((x - cursor.x) / dt - cursor.vx) * 0.25;
    cursor.vz += ((z - cursor.z) / dt - cursor.vz) * 0.25;
  } else cursor.vx = cursor.vz = 0; // pointer just arrived or left: no phantom fling
  Object.assign(cursor, { x, z, on });
  // the eraser sweeps large areas, so while it is selected tracks in snow fill in 5 times faster (about 4 s)
  world.pointerTrail.update(dt, on, x, z, cursor.vx, cursor.vz, editing.tool.id === 'eraser' ? 0.2 : 1);
  U.uBreeze.value.set(BREEZE.jitter, BREEZE.strength, BREEZE.bend, BREEZE.flutter);
}

/** One frame. now: a timestamp in milliseconds, as requestAnimationFrame gives it. */
export function frame(now) {
  const { sky, particles, waterfalls, snowdrifts } = world;
  const frameSeconds = (now - lastFrameTime) / 1000, dt = Math.min(frameSeconds, MAX_FRAME_SECONDS);
  lastFrameTime = now;
  frameTimer.begin();
  U.uTime.value += dt;

  const gliding = updateTimeGlide(dt);
  controls.update();
  sky.update(dt);
  U.uGust.value.set(WIND.gust, WIND.size, WIND.stretch, WIND.sway);
  U.uGustPos.value.addScaledVector(U.uWindDir.value, U.uWind.value * WIND.speed * dt); // accumulated, so changing the wind never makes the gusts jump
  particles.update(sky);
  waterfalls.update();
  snowdrifts.update();
  updateLeafFlurry(dt);
  updatePreview();
  audio.update(environment, sky.night, waterfalls.width * (1 - U.uIce.value), sky.w === 1 ? sky.wi : 0); // a frozen fall is silent
  if (sky.night > 0.5 !== wasNight) showNightIcon((wasNight = sky.night > 0.5));
  if (environment.auto || gliding) refreshToolPanel();

  feedPointerTrail(dt);
  updateBrushCursor();
  updatePostprocessing(sky);
  renderer.shadowMap.needsUpdate = frameNumber++ % 2 === 0;
  renderFrame();
  frameTimer.end(frameSeconds);
  if (frameSeconds < MAX_FRAME_SECONDS && !document.hidden) adaptQuality(frameSeconds);
}

// The day / night button: glides the time of day to noon or to night instead of jumping.
import * as THREE from 'three';
import { environment } from '../../core/state.js';
import { world } from '../world.js';
import { scheduleSave } from '../../persistence/save.js';

const GLIDE_SECONDS = 1.8;
let glide = null; // { from, span, progress }

export function toggleDayNight() {
  environment.dayCycle = false;
  const target = world.sky.night > 0.5 ? 13 : 23;
  glide = { from: environment.time, span: (target - environment.time + 24) % 24, progress: 0 }; // always move forward in time
}

/** The player moved the time slider: their value wins. */
export function cancelTimeGlide() { glide = null; }

/** Per frame. Returns true while the time of day is gliding. */
export function updateTimeGlide(dt) {
  if (!glide) return false;
  glide.progress = Math.min(1, glide.progress + dt / GLIDE_SECONDS);
  environment.time = (glide.from + glide.span * THREE.MathUtils.smoothstep(glide.progress, 0, 1)) % 24;
  if (glide.progress === 1) { glide = null; scheduleSave(); }
  return !!glide;
}

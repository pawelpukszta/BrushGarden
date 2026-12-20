// Render resolution: follows the window size, and steps down when frames stay slow.
import { view, renderer, camera } from './renderer.js';
import { composer, tiltShift, lightShafts, effects } from './postprocessing.js';
import { world } from '../world/world.js';

/** Apply the window size and the current pixel ratio to everything that depends on them. */
export function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(view.pixelRatio);
  renderer.setSize(innerWidth, innerHeight);
  composer.setPixelRatio(view.pixelRatio);
  composer.setSize(innerWidth, innerHeight);
  tiltShift.uniforms.uAspect.value = camera.aspect;
  world.sky?.resize(renderer);
  world.lights?.resize(renderer);
  world.particles?.resize(renderer, camera);
}

let slowSeconds = 0;

/** 60 fps guard: when frames stay slow, lower the resolution, then drop light shafts (if showing), tilt-shift, bloom and shadows. */
/** @param {number} frameSeconds */
export function adaptQuality(frameSeconds) {
  slowSeconds = frameSeconds > 1 / 48 ? slowSeconds + frameSeconds : Math.max(0, slowSeconds - frameSeconds * 0.5);
  if (slowSeconds < 2.5) return;
  slowSeconds = 0;
  if (view.pixelRatio > 0.8) {
    view.pixelRatio = Math.max(0.8, view.pixelRatio * 0.8);
    resize();
  } else if (lightShafts.enabled) effects.lightShafts = false;
  else if (tiltShift.enabled) tiltShift.enabled = false;
  else if (effects.bloom) effects.bloom = false; // shortcut: without bloom the composer is skipped, so tilt-shift needs bloom's render path
  else world.sky.sun.castShadow = false;
}

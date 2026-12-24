// Render resolution: follows the window size, and steps down when frames stay slow.
import { view, renderer, camera } from './renderer.js';
import { composer, tiltShift, lightShafts, effects, fxaa } from './postprocessing.js';
import { world } from '../world/world.js';
import { MODELS } from '../config/models.js';
import { PERF } from '../config/tuning.js';

/**
 * Economy mode, behind the start screen: core/frameLoop.js halves the frame rate. The resolution stays whole: at half,
 * flowers and other small bright things flickered through the light blur as the island turned (the author).
 */
export const economy = { on: false };

/** @param {boolean} on */
export function setEconomy(on) {
  economy.on = on;
}

/** Apply the window size and the current pixel ratio to everything that depends on them. */
export function resize() {
  const pixelRatio = view.pixelRatio * PERF.resolution;
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(innerWidth, innerHeight);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(innerWidth, innerHeight);
  tiltShift.uniforms.uAspect.value = camera.aspect;
  fxaa.uniforms.resolution.value.set(1 / (innerWidth * pixelRatio), 1 / (innerHeight * pixelRatio));
  world.sky?.resize(renderer);
  world.lights?.resize(renderer);
  world.particles?.resize(renderer, camera);
}

let appliedSamples = 0, appliedResolution = 1;

/** Apply the switches of PERF_TUNING (see config/tuning.js). Called every frame: pools build new meshes as they grow. */
export function applyPerformanceExperiments() {
  for (const name in world.garden.pools) {
    if (MODELS[name].category !== 'grass') continue;
    for (const mesh of world.garden.pools[name].meshes) {
      mesh.visible = PERF.grass > 0.5;
      mesh.receiveShadow = PERF.grassShadows > 0.5;
    }
  }
  const antialias = Math.round(PERF.antialias), samples = [0, 0, 2, 4][antialias];
  fxaa.enabled = antialias === 1;
  if (samples !== appliedSamples) {
    appliedSamples = samples;
    for (const target of [composer.renderTarget1, composer.renderTarget2]) { target.samples = samples; target.dispose(); }
  }
  if (PERF.resolution !== appliedResolution) {
    appliedResolution = PERF.resolution;
    resize();
  }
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

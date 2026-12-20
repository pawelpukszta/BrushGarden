// Entry point: loads the models, builds the world and the interface, then starts the frame loop.
import { renderer, controls, view } from './core/renderer.js';
import { effects, tiltShift, lightShafts } from './core/postprocessing.js';
import { resize } from './core/quality.js';
import { frame, frameTimer } from './core/frameLoop.js';
import { environment, savedGarden } from './core/state.js';
import { loadModels } from './world/garden/modelLoader.js';
import { world, createWorld } from './world/world.js';
import { audio } from './audio/gardenAudio.js';
import { BRUSHES } from './brushes/index.js';
import { initStrokes } from './editing/strokes.js';
import { undo } from './editing/undo.js';
import { restoreGarden } from './persistence/save.js';
import { plantStarterGarden } from './persistence/starterGarden.js';
import { initInterface } from './ui/interface.js';
import { createDevPanel } from './dev/devPanel.js';

const startButton = document.getElementById('start');
const paused = new URLSearchParams(location.search).has('paused'); // test hook: drive frames by hand

loadModels((fraction) => { document.getElementById('progress').style.width = `${fraction * 100}%`; }).then(() => {
  createWorld();
  resize();
  addEventListener('resize', resize);
  initInterface();
  initStrokes();
  Object.assign(frameTimer, createDevPanel({
    renderer, garden: world.garden, sky: world.sky, falls: world.waterfalls,
    state: () => ({ pixelRatio: view.pixelRatio, bloom: effects.bloom, tilt: tiltShift.enabled && effects.bloom, shafts: lightShafts.enabled && effects.bloom }),
  }));
  if (savedGarden) restoreGarden(savedGarden); else plantStarterGarden();
  startButton.disabled = false;
  startButton.textContent = 'Enter the garden';
  // console and test access (tools/smoke_test.mjs)
  window.brushGarden = {
    frame, garden: world.garden, island: world.island, sky: world.sky, fx: world.particles, falls: world.waterfalls, drifts: world.snowdrifts,
    tilt: tiltShift, shafts: lightShafts, controls, breeze: world.pointerTrail, env: environment, renderer, BRUSH: BRUSHES, undo,
  };
  if (!paused) renderer.setAnimationLoop(frame);
}).catch((e) => {
  console.error(e);
  startButton.textContent = 'Could not load the garden. Serve this folder over http and reload.';
});

startButton.onclick = () => {
  audio.start();
  document.getElementById('intro').classList.add('gone');
};

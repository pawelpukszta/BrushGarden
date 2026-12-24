// Entry point: loads the models, builds the world and the interface, then starts the frame loop.
import { elementById } from './core/dom.js';
import { renderer, controls, view } from './core/renderer.js';
import { effects, tiltShift, lightShafts } from './core/postprocessing.js';
import { resize } from './core/quality.js';
import { frame, frameTimer } from './core/frameLoop.js';
import { environment, brushSettings, savedGarden } from './core/state.js';
import { loadModels } from './world/garden/modelLoader.js';
import { world, createWorld } from './world/world.js';
import { BRUSHES } from './brushes/index.js';
import { initStrokes } from './editing/strokes.js';
import { undo } from './editing/undo.js';
import { restoreGarden } from './persistence/save.js';
import { loadStarterGarden, plantStarterGarden } from './persistence/starterGarden.js';
import { initInterface } from './ui/interface.js';
import { createDevPanel } from './dev/devPanel.js';
import { translatePage, setPageText } from './ui/pageText.js';
import { openStartScreen, showLoadProgress, startScreenReady } from './ui/startScreen.js';

const paused = new URLSearchParams(location.search).has('paused'); // test hook: drive frames by hand
translatePage();
openStartScreen(); // at once: the language can be chosen while the garden loads

Promise.all([loadModels(showLoadProgress), loadStarterGarden()]).then(() => {
  createWorld();
  resize();
  addEventListener('resize', resize);
  initInterface();
  initStrokes();
  Object.assign(frameTimer, createDevPanel({
    renderer, island: world.island, garden: world.garden, sky: world.sky, lights: world.lights, waterfalls: world.waterfalls, wildMushrooms: world.wildMushrooms,
    quality: () => ({ pixelRatio: view.pixelRatio, bloom: effects.bloom, tiltShift: tiltShift.enabled && effects.bloom, lightShafts: lightShafts.enabled && effects.bloom }),
    environment, controls,
  }));
  if (savedGarden) restoreGarden(savedGarden); else plantStarterGarden();
  // console and test access (tools/smoke_test.mjs)
  window.brushGarden = {
    ...world, frame, tiltShift, lightShafts, controls, environment, brushSettings, renderer, brushes: BRUSHES, undo,
  };
  if (!paused) renderer.setAnimationLoop(frame);
  elementById('intro').classList.add('gone'); // the plain background fades into the live island behind the start screen
  startScreenReady();
}).catch((e) => {
  console.error(e);
  setPageText(elementById('start'), 'page.loadFailed');
});

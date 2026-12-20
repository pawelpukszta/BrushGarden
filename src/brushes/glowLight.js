// Glow light brush: one glowing orb with a real point light per click.
import { MAX_GLOWS } from '../config/island.js';
import { GLOW_COLOURS } from '../config/tools.js';
import { world } from '../world/world.js';
import { audio } from '../audio/gardenAudio.js';

export const glowLightBrush = {
  gap: () => Infinity, masks: ['lights'], // one light per click
  step(position, settings) {
    const sky = world.sky;
    // the preview itself becomes the light, so it stays lit through the click
    sky.glows.push(Object.assign(sky.preview || {}, { x: position.x, z: position.z, s: settings.gsize, b: settings.bright, c: GLOW_COLOURS[settings.col] }));
    sky.preview = null;
    if (sky.glows.length > MAX_GLOWS) sky.glows.shift(); // the oldest light makes room
    sky.syncLights();
    audio.pluck(12, 0.9, 0.08);
  },
};

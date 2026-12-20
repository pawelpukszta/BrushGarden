// Glow light brush: one glowing orb with a real point light per click.
import { MAX_GLOW_LIGHTS } from '../config/island.js';
import { GLOW_COLOURS } from '../config/tools.js';
import { world } from '../world/world.js';
import { audio } from '../audio/gardenAudio.js';

/** @type {import('../types').Brush<import('../types').BrushSettings['glow']>} */
export const glowLightBrush = {
  gap: () => Infinity, masks: ['lights'], // one light per click
  step(position, settings) {
    const lights = world.lights;
    // the preview itself becomes the light, so it stays lit through the click
    lights.glows.push(Object.assign(lights.preview || {}, { x: position.x, z: position.z, size: settings.size, brightness: settings.brightness, colour: GLOW_COLOURS[settings.colour] }));
    lights.preview = null;
    if (lights.glows.length > MAX_GLOW_LIGHTS) lights.glows.shift(); // the oldest light makes room
    lights.sync();
    audio.pluck(12, 0.9, 0.08);
  },
};

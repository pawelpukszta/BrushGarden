// Firefly brush: scatters drifting fireflies.
import { MAX_FIREFLIES } from '../config/island.js';
import { randomBetween } from '../core/random.js';
import { world } from '../world/world.js';
import { audio } from '../audio/gardenAudio.js';

/** @type {import('../types').Brush<import('../types').BrushSettings['fireflies']>} */
export const firefliesBrush = {
  gap: (settings) => settings.size * 0.5, masks: ['lights'],
  step(position, settings) {
    const lights = world.lights;
    for (let i = 0; i < 3 && lights.fireflies.length < MAX_FIREFLIES; i++) {
      const angle = randomBetween(0, 6.283), distance = settings.size * Math.sqrt(Math.random());
      // y is the height above the ground
      lights.fireflies.push({ x: position.x + Math.cos(angle) * distance, y: randomBetween(0.3, 2.4), z: position.z + Math.sin(angle) * distance,
        size: settings.fireflySize * randomBetween(0.7, 1.3), brightness: settings.brightness });
    }
    lights.sync();
    audio.pluck(9, 0.5, 0.03);
  },
};

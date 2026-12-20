// Firefly brush: scatters drifting fireflies.
import { MAX_FIREFLIES } from '../config/island.js';
import { randomBetween } from '../core/random.js';
import { world } from '../world/world.js';
import { audio } from '../audio/gardenAudio.js';

export const firefliesBrush = {
  gap: (settings) => settings.size * 0.5, masks: ['lights'],
  step(position, settings) {
    const sky = world.sky;
    for (let i = 0; i < 3 && sky.fireflies.length < MAX_FIREFLIES; i++) {
      const angle = randomBetween(0, 6.283), distance = settings.size * Math.sqrt(Math.random());
      // y is the height above the ground
      sky.fireflies.push({ x: position.x + Math.cos(angle) * distance, y: randomBetween(0.3, 2.4), z: position.z + Math.sin(angle) * distance, s: settings.fsize * randomBetween(0.7, 1.3), b: settings.bright });
    }
    sky.syncLights();
    audio.pluck(9, 0.5, 0.03);
  },
};

// Path brush: trodden dirt painted into the ground, or stepping stones.
import { randomBetween, pickOne, randomVariant } from '../core/random.js';
import { world } from '../world/world.js';
import { inside } from '../world/island/outline.js';
import { audio } from '../audio/gardenAudio.js';
import { place, removeNear, SOFT_PLANTS } from './placement.js';

const ROUND_STONES = 1; // settings.kind: 0 dirt, 1 round stones, 2 square stones

/** @type {import('../types').Brush<import('../types').BrushSettings['path']>} */
export const pathBrush = {
  gap: (settings) => settings.size * (settings.kind ? 0.95 : 0.35), masks: ['dirt'],
  step(position, settings) {
    if (settings.kind) {
      removeNear(position.x, position.z, settings.size * 0.6, ['grass', 'flower']);
      // a wide path gets the pack's larger stone groups (twice the footprint) instead of ever bigger single stones
      const shape = settings.kind === ROUND_STONES ? 'Round' : 'Square', wide = settings.size > 0.8;
      place(wide ? `RockPath_${shape}_${pickOne(['Wide', 'Wide', 'Thin'])}` : randomVariant(`RockPath_${shape}_Small`, 3),
        position.x + randomBetween(-0.1, 0.1), position.z + randomBetween(-0.1, 0.1), (settings.size / (wide ? 1.2 : 0.6)) * randomBetween(0.8, 1.05));
    } else {
      world.island.dirt.stamp(position.x, position.z, settings.size);
      removeNear(position.x, position.z, settings.size * 0.8, SOFT_PLANTS);
      if (Math.random() < 0.18) { // now and then a pebble beside the path
        const angle = randomBetween(0, 6.283), x = position.x + Math.cos(angle) * settings.size * 0.8, z = position.z + Math.sin(angle) * settings.size * 0.8;
        if (inside(x, z, 0.2)) place(Math.random() < 0.5 ? randomVariant('Pebble_Round', 5) : randomVariant('Pebble_Square', 6), x, z, randomBetween(0.8, 1.4));
      }
    }
    audio.pluck(-12, 0.25, 0.04);
  },
};

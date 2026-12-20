// Water brush: paints water directly, to widen or reshape a pond.
import { world } from '../world/world.js';
import { audio } from '../audio/gardenAudio.js';
import { removeNear, levelWater, SOFT_PLANTS } from './placement.js';

/** @type {import('../types').Brush<import('../types').BrushSettings['water']>} */
export const waterBrush = {
  gap: (settings) => settings.size * 0.35, masks: ['water', 'height'],
  step(position, settings) {
    world.island.water.stamp(position.x, position.z, settings.size);
    levelWater();
    removeNear(position.x, position.z, settings.size * 0.8, SOFT_PLANTS);
    audio.pluck(0, 0.5, 0.035);
  },
};

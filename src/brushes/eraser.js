// Eraser: removes everything under the cursor, including paths, water and lights. The terrain stays.
import { world } from '../world/world.js';
import { removeNear } from './placement.js';

/** @type {import('../types').Brush<import('../types').BrushSettings['eraser']>} */
export const eraserBrush = {
  gap: (settings) => settings.size * 0.3, masks: ['dirt', 'water', 'lights'],
  step(position, settings) {
    const { island, lights } = world;
    removeNear(position.x, position.z, settings.size);
    island.dirt.stamp(position.x, position.z, settings.size, false);
    island.water.stamp(position.x, position.z, settings.size, false);
    const outOfReach = (/** @type {import('../types').GroundPoint} */ light) => Math.hypot(light.x - position.x, light.z - position.z) > settings.size;
    lights.fireflies = lights.fireflies.filter(outOfReach);
    lights.glows = lights.glows.filter(outOfReach);
    lights.sync();
  },
};

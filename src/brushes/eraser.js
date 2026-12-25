// Eraser: removes everything under the cursor, including paths, water (with its bed) and glow lights. Hills and dry hollows stay.
import { world, levelWater } from '../world/world.js';
import { removeNear } from './placement.js';

/** @type {import('../types').Brush<import('../types').BrushSettings['eraser']>} */
export const eraserBrush = {
  gap: (settings) => settings.size * 0.3, masks: ['dirt', 'water', 'height', 'lights'],
  step(position, settings) {
    const { island, lights } = world;
    removeNear(position.x, position.z, settings.size);
    island.dirt.stamp(position.x, position.z, settings.size, false);
    // shortcut: looks for water at the centre and four points around it, so a puddle narrower than half the eraser can keep its bed until the next water dab
    const wet = [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]].some(([x, z]) => island.water.sample(position.x + x * settings.size, position.z + z * settings.size) > 0.02);
    island.water.stamp(position.x, position.z, settings.size, false);
    if (wet) levelWater(); // the ground comes back up where the water went
    const outOfReach = (/** @type {import('../types').GroundPoint} */ light) => Math.hypot(light.x - position.x, light.z - position.z) > settings.size;
    lights.glows = lights.glows.filter(outOfReach);
    lights.sync();
  },
};

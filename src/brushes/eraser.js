// Eraser: removes everything under the cursor, including paths, water and lights. The terrain stays.
import { world } from '../world/world.js';
import { removeNear } from './placement.js';

export const eraserBrush = {
  gap: (settings) => settings.size * 0.3, masks: ['dirt', 'water', 'lights'],
  step(position, settings) {
    const { island, sky } = world;
    removeNear(position.x, position.z, settings.size);
    island.dirt.stamp(position.x, position.z, settings.size, false);
    island.water.stamp(position.x, position.z, settings.size, false);
    const outOfReach = (light) => Math.hypot(light.x - position.x, light.z - position.z) > settings.size;
    sky.fireflies = sky.fireflies.filter(outOfReach);
    sky.glows = sky.glows.filter(outOfReach);
    sky.syncLights();
  },
};

// Terrain brush: raises hills, digs hollows or smooths the ground.
import { world, settleOnTerrain } from '../world/world.js';
import { TERRAIN_MODE } from '../world/island/terrain.js';
import { audio } from '../audio/gardenAudio.js';

/** @type {import('../types').Brush<import('../types').BrushSettings['terrain']>} */
export const terrainBrush = {
  gap: (settings) => settings.size * 0.2, masks: ['height'],
  step(position, settings) {
    world.island.terrain.sculpt(position.x, position.z, settings.size, 0.03 + 0.12 * settings.strength, settings.mode);
    settleOnTerrain();
    audio.pluck(settings.mode === TERRAIN_MODE.LOWER ? -9 : -4, 0.3, 0.03);
  },
};

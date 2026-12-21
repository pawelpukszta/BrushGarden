// Grass brush: scatters clumps; taller grass replaces the short grass under it.
import { randomBetween } from '../core/random.js';
import { world } from '../world/world.js';
import { models } from '../world/garden/modelLoader.js';
import { audio } from '../audio/gardenAudio.js';
import { place, scatter, remove } from './placement.js';

/** @type {import('../types').Brush<import('../types').BrushSettings['grass']>} */
export const grassBrush = {
  gap: (settings) => settings.size * 0.45,
  step(position, settings) {
    const model = (settings.kind ? 'Grass_Wispy_' : 'Grass_Common_') + (settings.length > 0.5 ? 'Tall' : 'Short');
    const heightScale = 0.45 + 0.75 * settings.length;
    // grass well under the height being painted would be hidden by it and only cost triangles: take it out
    // (the author's idea; it goes into the stroke's undo record like everything a brush removes)
    for (const item of world.garden.query(position.x, position.z, settings.size * 0.85, (category) => category === 'grass')) {
      if (models[item.model].height * item.scaleY < models[model].height * heightScale * 0.6) remove(item);
    }
    scatter(position, settings.size, Math.ceil(settings.size * settings.size * 9 * settings.density), (x, z) =>
      place(model, x, z, randomBetween(1.2, 1.8), { scaleY: heightScale * randomBetween(0.8, 1.2), tint: settings.kind ? 0x5fb878 : undefined }));
    audio.pluck(4, 0.35, 0.04);
  },
};

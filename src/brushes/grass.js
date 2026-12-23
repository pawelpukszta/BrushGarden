// Grass brush: scatters clumps a least distance apart; taller grass replaces the short grass under it.
import { GRASS } from '../config/tuning.js';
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
    // Without a least distance every dab adds clumps on top of the last ones (a stroke covers each spot about four
    // times, and painting again doubles it), which filled the large island's triangle budget with grass alone.
    // the short meadow clump has few, narrow blades (half the triangles of the tall one): the same number of clumps
    // left bare ground between tufts (the author), so low meadow grass stands closer and gets more of them
    const fill = model === 'Grass_Common_Short' ? GRASS.shortFill : 1;
    const spacing = GRASS.spacing / Math.sqrt(settings.density * fill), spacingSquared = spacing * spacing;
    /** @type {{ x: number, z: number }[]} */
    const near = world.garden.query(position.x, position.z, settings.size + spacing, (category) => category === 'grass');
    scatter(position, settings.size, Math.ceil(settings.size * settings.size * 9 * settings.density * fill), (x, z) => {
      if (near.some((clump) => (clump.x - x) ** 2 + (clump.z - z) ** 2 < spacingSquared)) return;
      place(model, x, z, randomBetween(1.2, 1.8), { scaleY: heightScale * randomBetween(0.8, 1.2) });
      near.push({ x, z });
    });
    audio.pluck(4, 0.35, 0.04);
  },
};

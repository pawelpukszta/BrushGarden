// Grass brush: scatters clumps of the chosen kind a least distance apart; taller grass replaces the short grass under it.
import { GRASS } from '../config/tuning.js';
import { randomBetween } from '../core/random.js';
import { world } from '../world/world.js';
import { models } from '../world/garden/modelLoader.js';
import { audio } from '../audio/gardenAudio.js';
import { place, scatter, remove, canWade } from './placement.js';

export const REEDS = 4; // not on the Kind control: the Water brush paints this kind

/**
 * The kinds of the Kind control, in its order, then the reeds. models: [up to Length 50 percent, above it]; low, high: the height at
 * Length 0 and 100 percent, as a multiple of the model; fill: the GRASS value that says how many times more clumps
 * the kind gets than tall meadow grass (the short meadow model has GRASS.shortFill whatever the kind); wades: it can
 * be painted in shallow water too.
 * @type {{ models: [string, string], low: number, high: number, fill?: 'lawnFill' | 'earsFill' | 'reedsFill', wades?: boolean }[]}
 */
const KINDS = [
  { models: ['Grass_Common_Short', 'Grass_Common_Tall'], low: 0.45, high: 1.2 },
  { models: ['Grass_Wispy_Short', 'Grass_Wispy_Tall'], low: 0.45, high: 1.2 },
  { models: ['Grass_Common_Short', 'Grass_Common_Short'], low: 0, high: 0.45, fill: 'lawnFill' }, // lawn: low is GRASS.lawn
  { models: ['Grass_Ears', 'Grass_Ears'], low: 0.6, high: 1.2, fill: 'earsFill' },
  { models: ['Grass_Reed', 'Grass_Reed'], low: 0.6, high: 1.2, fill: 'reedsFill', wades: true },
];

/** @type {import('../types').Brush<import('../types').BrushSettings['grass']>} */
export const grassBrush = {
  gap: (settings) => settings.size * 0.45,
  step(position, settings) {
    const kind = KINDS[settings.kind], model = kind.models[+(settings.length > 0.5)];
    const heightScale = (kind.low || GRASS.lawn) + (kind.high - (kind.low || GRASS.lawn)) * settings.length;
    // grass well under the height being painted would be hidden by it and only cost triangles: take it out
    // (the author's idea; it goes into the stroke's undo record like everything a brush removes)
    for (const item of world.garden.query(position.x, position.z, settings.size * 0.85, (category) => category === 'grass')) {
      if (models[item.model].height * item.scaleY < models[model].height * heightScale * 0.6) remove(item);
    }
    // Without a least distance every dab adds clumps on top of the last ones (a stroke covers each spot about four
    // times, and painting again doubles it), which filled the large island's triangle budget with grass alone.
    // the short meadow clump has few, narrow blades (half the triangles of the tall one): the same number of clumps
    // left bare ground between tufts (the author), so low meadow grass and lawn stand closer and get more of them
    const fill = kind.fill ? GRASS[kind.fill] : model === 'Grass_Common_Short' ? GRASS.shortFill : 1;
    const spacing = GRASS.spacing / Math.sqrt(settings.density * fill), spacingSquared = spacing * spacing;
    /** @type {{ x: number, z: number }[]} */
    const near = world.garden.query(position.x, position.z, settings.size + spacing, (category) => category === 'grass');
    scatter(position, settings.size, Math.ceil(settings.size * settings.size * 9 * settings.density * fill), (x, z) => {
      if (near.some((clump) => (clump.x - x) ** 2 + (clump.z - z) ** 2 < spacingSquared)) return;
      place(model, x, z, randomBetween(1.2, 1.8), { scaleY: heightScale * randomBetween(0.8, 1.2) });
      near.push({ x, z });
    }, kind.wades ? canWade : undefined);
    audio.pluck(4, 0.35, 0.04);
  },
};

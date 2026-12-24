// Bushes & plants brush: one plant per step, or a small cluster of clover. Mushrooms are not painted: they come up by
// themselves in autumn (world/effects/wildMushrooms.js).
import { randomBetween, randomVariant } from '../core/random.js';
import { audio } from '../audio/gardenAudio.js';
import { place, scatter, canGrow } from './placement.js';
import { takeNext } from './preview.js';

/** @type {import('../types').Brush<import('../types').BrushSettings['plant']>} */
export const plantBrush = {
  gap: (settings) => 0.45 + 0.5 * settings.size,
  step(position, settings) {
    if (!canGrow(position.x, position.z)) return;
    const next = takeNext('plant', settings), scale = settings.size * (next ? next.sizeFactor : randomBetween(0.85, 1.15));
    const single = () => { if (next) place(next.model, position.x, position.z, scale, { rotation: next.rotation }); };
    // by settings.kind: bush, flowering bush, fern, clover, leafy plant
    [single, single, single,
      () => scatter(position, 0.4 * settings.size, 4, (x, z) => place(randomVariant('Clover', 2), x, z, scale)),
      single,
    ][settings.kind]();
    audio.pluck(-2, 0.5, 0.05);
  },
};

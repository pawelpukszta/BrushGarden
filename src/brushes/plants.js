// Bushes & plants brush: one plant per step, or a small cluster of clover or mushrooms.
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
    // by settings.kind: bush, flowering bush, fern, clover, leafy plant, mushrooms
    [single, single, single,
      () => scatter(position, 0.4 * settings.size, 4, (x, z) => place(randomVariant('Clover', 2), x, z, scale)),
      single,
      () => (Math.random() < 0.3 ? place('Mushroom_Laetiporus', position.x, position.z, scale)
        : scatter(position, 0.3 * settings.size, 3, (x, z) => place('Mushroom_Common', x, z, scale * randomBetween(0.7, 1.2)))),
    ][settings.kind]();
    audio.pluck(-2, 0.5, 0.05);
  },
};

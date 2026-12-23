// Tree brush: one tree per click, the one its ghost has been showing.
import { audio } from '../audio/gardenAudio.js';
import { place, canGrow } from './placement.js';
import { takeNext } from './preview.js';

/** @type {import('../types').Brush<import('../types').BrushSettings['tree']>} */
export const treeBrush = {
  gap: (settings) => 1.2 + settings.size,
  step(position, settings) {
    if (!canGrow(position.x, position.z)) return;
    const next = takeNext('tree', settings);
    if (!next) return; // every tree kind has a model: this only satisfies the type checker
    place(next.model, position.x, position.z, settings.size * next.sizeFactor, { tint: settings.leafColour, fullness: settings.fullness, rotation: next.rotation });
    audio.pluck(-5, 0.8, 0.07);
  },
};

// Flower brush: scatters single flowers and small groups in the chosen colour.
import { FLOWER_COLOURS, SEASON } from '../config/tools.js';
import { environment } from '../core/state.js';
import { randomBetween, pickOne } from '../core/random.js';
import { audio } from '../audio/gardenAudio.js';
import { showToast } from '../ui/toast.js';
import { text } from '../i18n/language.js';
import { place, scatter } from './placement.js';

/** @type {import('../types').Brush<import('../types').BrushSettings['flower']>} */
export const flowerBrush = {
  gap: (settings) => settings.size * 0.6,
  step(position, settings) {
    // out of season a flower would stay invisible until spring, so the brush refuses and says why
    if (environment.season === SEASON.WINTER) return showToast(text().messages.noFlowersInWinter);
    const flowerModels = environment.season === SEASON.AUTUMN ? [3] : [3, 4]; // the pack's Flower_3 and Flower_4; autumn: late bloomers only
    scatter(position, settings.size, Math.ceil(settings.size * settings.size * 4), (x, z) =>
      place(`Flower_${pickOne(flowerModels)}_${Math.random() < 0.25 ? 'Group' : 'Single'}`, x, z,
        settings.flowerSize * randomBetween(0.8, 1.15), { tint: FLOWER_COLOURS[settings.colour] }));
    audio.pluck(7, 0.4, 0.04);
  },
};

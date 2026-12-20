// Flower brush: scatters single flowers and small groups in the chosen colour.
import { FLOWER_COLOURS } from '../config/tools.js';
import { environment } from '../core/state.js';
import { randomBetween, pickOne } from '../core/random.js';
import { audio } from '../audio/gardenAudio.js';
import { showToast } from '../ui/toast.js';
import { place, scatter } from './placement.js';

const AUTUMN = 2, WINTER = 3;

export const flowerBrush = {
  gap: (settings) => settings.size * 0.6,
  step(position, settings) {
    // out of season a flower would stay invisible until spring, so the brush refuses and says why
    if (environment.season === WINTER) return showToast('Flowers do not grow in winter. Change the season to plant them.');
    const kinds = environment.season === AUTUMN ? [3] : [3, 4]; // autumn: late bloomers only
    scatter(position, settings.size, Math.ceil(settings.size * settings.size * 4), (x, z) =>
      place(`Flower_${pickOne(kinds)}_${Math.random() < 0.25 ? 'Group' : 'Single'}`, x, z,
        settings.fsize * randomBetween(0.8, 1.15), { c: FLOWER_COLOURS[settings.col] }));
    audio.pluck(7, 0.4, 0.04);
  },
};

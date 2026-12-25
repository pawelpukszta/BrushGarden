// Rock brush: drops boulders along the stroke; a closed loop of them fills with water and becomes a pond.
import { MODELS } from '../config/models.js';
import { randomBetween, randomVariant } from '../core/random.js';
import { world, levelWater } from '../world/world.js';
import { audio } from '../audio/gardenAudio.js';
import { history } from '../editing/undo.js';
import { place, canGrow, remove, SOFT_PLANTS } from './placement.js';

/** If the stroke closes on itself around enough ground, fill it with water. Returns whether a pond was made. @param {import('three').Vector3[]} stroke */
function tryPond(stroke) {
  const { island, garden } = world;
  if (stroke.length < 8 || stroke[0].distanceTo(stroke[stroke.length - 1]) > 1.4) return false;
  let area = 0;
  stroke.forEach((point, i) => { const next = stroke[(i + 1) % stroke.length]; area += point.x * next.z - next.x * point.z; });
  if (Math.abs(area) / 2 < 1.2) return false;
  island.water.fillPolygon(stroke);
  levelWater();
  const inLoop = (/** @type {import('../types').GroundPoint} */ item) => { // even-odd rule
    let isInside = false;
    for (let i = 0, j = stroke.length - 1; i < stroke.length; j = i++) {
      const a = stroke[i], b = stroke[j]; // one edge of the loop
      if ((a.z > item.z) !== (b.z > item.z) && item.x < ((b.x - a.x) * (item.z - a.z)) / (b.z - a.z) + a.x) isInside = !isInside;
    }
    return isInside;
  };
  for (const item of garden.all()) {
    if (SOFT_PLANTS.includes(MODELS[item.model].category) && inLoop(item)) remove(item);
  }
  audio.chime();
  return true;
}

/** @type {import('../types').Brush<import('../types').BrushSettings['rock']>} */
export const rockBrush = {
  gap: (settings) => 0.22 + 0.28 * settings.size, masks: ['water', 'height'],
  step(position, settings) {
    place(randomVariant('Rock_Medium', 3), position.x, position.z, settings.size * randomBetween(0.7, 1.15), { scaleY: settings.size * randomBetween(0.75, 1.1) });
    if (Math.random() < 0.5) { // a tuft of grass settles against the rock
      const angle = randomBetween(0, 6.283), x = position.x + Math.cos(angle) * 0.4 * settings.size, z = position.z + Math.sin(angle) * 0.4 * settings.size;
      if (canGrow(x, z)) place('Grass_Common_Short', x, z, randomBetween(0.9, 1.3), { scaleY: randomBetween(0.4, 0.7) });
    }
    audio.pluck(-7, 0.4, 0.07);
  },
  end(stroke) { if (!tryPond(stroke) && history.current) history.current.water = null; }, // no pond: nothing to undo on the mask
};

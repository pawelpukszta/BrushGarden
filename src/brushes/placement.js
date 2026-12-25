// What the brushes share: placing an item, scattering and clearing.
import { TRIANGLE_BUDGET } from '../config/island.js';
import { WATER } from '../config/tuning.js';
import { MODELS } from '../config/models.js';
import { randomBetween } from '../core/random.js';
import { world, seatHeight } from '../world/world.js';
import { itemColour } from '../world/garden/instancePool.js';
import { inside } from '../world/island/outline.js';
import { history } from '../editing/undo.js';
import { showToast } from '../ui/toast.js';
import { text } from '../i18n/language.js';

/** Model categories that paths, water and ponds clear away. @type {import('../types').ModelCategory[]} */
export const SOFT_PLANTS = ['grass', 'flower', 'plant'];

// The sparkle when something is planted, by model category: number of particles, colour (default: the item's own colour), size.
/** @type {Partial<Record<import('../types').ModelCategory, { count: number, colour: number | null, size: number }>>} */
const PLANTING_BURSTS = {
  tree: { count: 14, colour: null, size: 1 }, plant: { count: 7, colour: 0x9fd06a, size: 0.8 },
  rock: { count: 5, colour: 0xd8d0f0, size: 0.8 }, flower: { count: 2, colour: null, size: 0.6 },
};

/**
 * Put one model on the ground at (x, z).
 * @param {string} model a key of MODELS
 * @param {number} x
 * @param {number} z
 * @param {number} [scale]
 * @param {Partial<import('../types').GardenItem>} [extra] overrides item fields (rotation, scaleY, tint, fullness)
 */
export function place(model, x, z, scale = 1, extra) {
  const { garden, island, particles } = world;
  if (garden.triangles > TRIANGLE_BUDGET) return showToast(text().messages.gardenFull);
  const item = garden.add({ model, x, z, y: seatHeight(model, x, z), rotation: randomBetween(0, 6.283), scale, scaleY: scale, ...extra });
  if (!history.current) return; // starter garden / restore: no undo record, no sparkle
  history.current.added.push(item);
  const burst = PLANTING_BURSTS[MODELS[model].category];
  if (burst) particles.burst(x, 0.2 + (item.y ?? 0), z, burst.count, { colour: burst.colour ?? itemColour(item, MODELS[model]).getHex(), speed: 1.1, lift: 1.9, life: 0.7, gravity: 6, size: burst.size });
}

/** Plants grow on land, a little way in from the rim. @param {number} x @param {number} z */
export const canGrow = (x, z) => inside(x, z, 0.25) && world.island.water.sample(x, z) < 0.4;
/** Reeds also stand in the shallows. @param {number} x @param {number} z */
export const canWade = (x, z) => inside(x, z, 0.25) && (world.island.water.sample(x, z) < 0.4 || world.island.terrain.height(x, z) >= -WATER.reeds);

/**
 * Call plant(x, z) at `count` random spots within `radius` of `centre`, wherever something can grow.
 * @param {import('../types').GroundPoint} centre @param {number} radius @param {number} count @param {(x: number, z: number) => void} plant
 * @param {(x: number, z: number) => boolean} [grows] where it can grow: on land unless told otherwise
 */
export function scatter(centre, radius, count, plant, grows = canGrow) {
  for (let i = 0; i < count; i++) {
    const angle = randomBetween(0, 6.283), distance = radius * Math.sqrt(Math.random());
    const x = centre.x + Math.cos(angle) * distance, z = centre.z + Math.sin(angle) * distance;
    if (grows(x, z)) plant(x, z);
  }
}

/** Remove one item and note it in the stroke's undo record. @param {import('../types').GardenItem} item */
export function remove(item) {
  world.garden.remove(item);
  history.current?.removed.push(item);
}

/** Remove the items within `radius` of (x, z). @param {number} x @param {number} z @param {number} radius @param {import('../types').ModelCategory[]} [categories] limits it to these model categories */
export function removeNear(x, z, radius, categories) {
  for (const item of world.garden.query(x, z, radius, categories && ((category) => categories.includes(category)))) remove(item);
}

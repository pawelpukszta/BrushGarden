// Wild fireflies: the player does not paint them, the island grows them where the garden invites them:
// among trees that stand close together and over water. The first rule of the "living island" (GDD D28).
import { MASK_HALF, MASK_RES } from '../../config/island.js';
import { MODELS } from '../../config/models.js';
import { FIREFLY } from '../../config/tuning.js';

/** A repeatable 0..1 number for a spot: a firefly stays where it is while the garden changes elsewhere. @param {number} x @param {number} z @param {number} n */
const spotNoise = (x, z, n) => Math.abs(Math.sin(x * 12.9898 + z * 78.233 + n * 37.719) * 43758.5453) % 1;

/**
 * Where fireflies live in this garden, the same answer every time for the same garden.
 * @param {import('../garden/garden.js').Garden} garden @param {import('../island/island.js').Island} island
 * @returns {import('../../types').Firefly[]}
 */
export function wildFireflies(garden, island) {
  /** @type {import('../../types').Firefly[]} */
  const fireflies = [];
  /** @param {number} x @param {number} z @param {number} n */
  const add = (x, z, n) => fireflies.push({ x, y: 0.3 + 2.1 * spotNoise(x, z, n), z, size: FIREFLY.size * (0.7 + 0.6 * spotNoise(x, z, n + 0.5)), brightness: FIREFLY.brightness });

  // groves: a tree with enough other trees near it. Trees are sorted into cells one grove wide, so only the 3 x 3 cells around a tree are searched.
  const grove = Math.max(FIREFLY.grove, 0.1), cellOf = (/** @type {number} */ x, /** @type {number} */ z) => `${Math.floor(x / grove)},${Math.floor(z / grove)}`;
  /** @type {Map<string, import('../../types').GardenItem[]>} */
  const cells = new Map();
  const trees = Object.entries(garden.pools).flatMap(([model, pool]) => (MODELS[model].category === 'tree' ? /** @type {import('../../types').GardenItem[]} */ (pool.items) : []));
  for (const tree of trees) {
    const key = cellOf(tree.x, tree.z);
    cells.set(key, [...(cells.get(key) ?? []), tree]);
  }
  for (const tree of trees) {
    let neighbours = -1; // the search finds the tree itself too
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      for (const other of cells.get(cellOf(tree.x + dx * grove, tree.z + dz * grove)) ?? []) neighbours += +(Math.hypot(other.x - tree.x, other.z - tree.z) < grove);
    }
    if (neighbours < FIREFLY.trees) continue;
    for (let n = 0; n < FIREFLY.perTree; n++) {
      const angle = 6.283 * spotNoise(tree.x, tree.z, n + 0.25), distance = 0.4 + 1.2 * spotNoise(tree.x, tree.z, n + 0.75);
      add(tree.x + Math.cos(angle) * distance, tree.z + Math.sin(angle) * distance, n);
    }
  }

  // water: one firefly per square of water, a little off the square's centre
  const water = island.water.snapshot().data, step = Math.max(FIREFLY.pondSpacing, 0.2);
  for (let z = -MASK_HALF + step / 2; z < MASK_HALF; z += step) for (let x = -MASK_HALF + step / 2; x < MASK_HALF; x += step) {
    if (water[4 * ((island.water.toPixel(z) | 0) * MASK_RES + (island.water.toPixel(x) | 0))] < 128) continue;
    add(x + (spotNoise(x, z, 1) - 0.5) * step, z + (spotNoise(x, z, 2) - 0.5) * step, 0);
  }

  // too many for the limit: keep every n-th, so they thin out evenly instead of one corner going dark
  const keepEvery = Math.ceil(fireflies.length / Math.max(FIREFLY.limit, 1));
  return FIREFLY.limit < 1 ? [] : fireflies.filter((_, index) => index % keepEvery === 0);
}

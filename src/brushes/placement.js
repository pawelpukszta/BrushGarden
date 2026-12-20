// What the brushes share: placing an item, scattering, clearing, and keeping the ground level under water.
import { TRI_BUDGET } from '../config/island.js';
import { MODELS } from '../config/models.js';
import { randomBetween } from '../core/random.js';
import { world, settleOnTerrain } from '../world/world.js';
import { inside } from '../world/island/outline.js';
import { history } from '../editing/undo.js';
import { showToast } from '../ui/toast.js';

/** Model categories that paths, water and ponds clear away. */
export const SOFT_PLANTS = ['grass', 'flower', 'plant'];

// particles per placed item, colour (default: the item's tint), size
const BURSTS = { tree: [14, null, 1], plant: [7, 0x9fd06a, 0.8], rock: [5, 0xd8d0f0, 0.8], flower: [2, null, 0.6] };

/** Put one model on the ground at (x, z). extra overrides the item fields (r, sy, c, f); see Garden for their meaning. */
export function place(model, x, z, scale = 1, extra) {
  const { garden, island, particles } = world;
  if (garden.tris > TRI_BUDGET) return showToast('The garden is full. Erase something to plant more.');
  const item = garden.add({ m: model, x, z, y: island.terrain.height(x, z), r: randomBetween(0, 6.283), sx: scale, sy: scale, ...extra });
  if (!history.current) return; // starter garden / restore: no undo record, no sparkle
  history.current.add.push(item);
  const burst = BURSTS[MODELS[model].cat];
  if (burst) particles.burst(x, 0.2 + item.y, z, burst[0], { col: burst[1] ?? item.c ?? 0x9fd06a, speed: 1.1, up: 1.9, life: 0.7, grav: 6, size: burst[2] });
}

/** Plants grow on land, a little way in from the rim. */
export const canGrow = (x, z) => inside(x, z, 0.25) && world.island.water.sample(x, z) < 0.4;

/** Call plant(x, z) at `count` random spots within `radius` of `centre`, wherever something can grow. */
export function scatter(centre, radius, count, plant) {
  for (let i = 0; i < count; i++) {
    const angle = randomBetween(0, 6.283), distance = radius * Math.sqrt(Math.random());
    const x = centre.x + Math.cos(angle) * distance, z = centre.z + Math.sin(angle) * distance;
    if (canGrow(x, z)) plant(x, z);
  }
}

/** Remove one item and note it in the stroke's undo record. */
export function remove(item) {
  world.garden.remove(item);
  history.current?.rem.push(item);
}

/** Remove the items within `radius` of (x, z); categories limits it to some model categories. */
export function removeNear(x, z, radius, categories) {
  for (const item of world.garden.query(x, z, radius, categories && ((category) => categories.includes(category)))) remove(item);
}

/** Water was painted: on a hilly island the ground under it drops to the water level, with gentle banks around. */
export function levelWater() {
  if (!world.island.terrain.hilly) return;
  world.island.terrain.settle();
  settleOnTerrain();
}

// First visit: a small ready-made garden so the island never starts empty.
import * as THREE from 'three';
import { ISLAND_SCALE } from '../config/island.js';
import { randomBetween } from '../core/random.js';
import { world } from '../world/world.js';
import { BRUSHES } from '../brushes/index.js';

export function plantStarterGarden() {
  /** @param {number} x @param {number} z */
  const at = (x, z) => new THREE.Vector3(x * ISLAND_SCALE, 0, z * ISLAND_SCALE); // laid out for the medium island
  const pond = Array.from({ length: 16 }, (_, i) => at(-1.6 + Math.cos(i * 0.3927) * 2.1, 1.4 + Math.sin(i * 0.3927) * 1.3));
  world.island.water.fillPolygon(pond);
  pond.forEach((point, i) => { if (i > 6) BRUSHES.rock.step(point, { size: 1 }); });
  for (let i = 0; i < 120 * ISLAND_SCALE * ISLAND_SCALE; i++) {
    const angle = randomBetween(0, 6.283), distance = randomBetween(0, 8);
    BRUSHES.grass.step(at(Math.cos(angle) * distance, Math.sin(angle) * distance), { size: 1.3, length: Math.random(), density: 1, kind: +(Math.random() < 0.3) });
  }
  BRUSHES.tree.step(at(0.9, -2.3), { size: 1.3, kind: 1, leafColour: 2, fullness: 0.9 });
  BRUSHES.tree.step(at(-3.9, -2.6), { size: 1.0, kind: 0, leafColour: 1, fullness: 0.85 });
  for (const [x, z] of [[-3.2, 3.2], [0.6, 2.9], [-0.4, 3.3]]) BRUSHES.flower.step(at(x, z), { size: 0.7, flowerSize: 1, colour: 0 });
  for (const [x, z] of [[4.5, 1.5], [5.2, -2], [-5.5, 0.5]]) BRUSHES.plant.step(at(x, z), { size: 1.1, kind: 0 });
  BRUSHES.flower.step(at(3.5, 3), { size: 1, flowerSize: 0.9, colour: 2 });
  for (let i = 0; i < 12; i++) BRUSHES.fireflies.step(at(randomBetween(-5, 5), randomBetween(-4, 4)), { size: 1.5, fireflySize: 1, brightness: 1 });
}

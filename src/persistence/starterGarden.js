// First visit: a small ready-made garden so the island never starts empty.
import * as THREE from 'three';
import { ISLAND_K } from '../config/island.js';
import { randomBetween } from '../core/random.js';
import { world } from '../world/world.js';
import { BRUSHES } from '../brushes/index.js';

export function plantStarterGarden() {
  const at = (x, z) => new THREE.Vector3(x * ISLAND_K, 0, z * ISLAND_K); // laid out for the medium island
  const pond = Array.from({ length: 16 }, (_, i) => at(-1.6 + Math.cos(i * 0.3927) * 2.1, 1.4 + Math.sin(i * 0.3927) * 1.3));
  world.island.water.fillPolygon(pond);
  pond.forEach((point, i) => { if (i > 6) BRUSHES.rock.step(point, { rsize: 1 }); });
  for (let i = 0; i < 120 * ISLAND_K * ISLAND_K; i++) {
    const angle = randomBetween(0, 6.283), distance = randomBetween(0, 8);
    BRUSHES.grass.step(at(Math.cos(angle) * distance, Math.sin(angle) * distance), { size: 1.3, len: Math.random(), kind: +(Math.random() < 0.3) });
  }
  BRUSHES.tree.step(at(0.9, -2.3), { tsize: 1.3, kind: 1, leaf: 2, full: 0.9 });
  BRUSHES.tree.step(at(-3.9, -2.6), { tsize: 1.0, kind: 0, leaf: 1, full: 0.85 });
  for (const [x, z] of [[-3.2, 3.2], [0.6, 2.9], [-0.4, 3.3]]) BRUSHES.flower.step(at(x, z), { size: 0.7, fsize: 1, col: 0 });
  for (const [x, z] of [[4.5, 1.5], [5.2, -2], [-5.5, 0.5]]) BRUSHES.plant.step(at(x, z), { psize: 1.1, kind: 0 });
  BRUSHES.flower.step(at(3.5, 3), { size: 1, fsize: 0.9, col: 2 });
  for (let i = 0; i < 12; i++) BRUSHES.fireflies.step(at(randomBetween(-5, 5), randomBetween(-4, 4)), { size: 1.5, fsize: 1, bright: 1 });
}

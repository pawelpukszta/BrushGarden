// Picking: where the pointer touches the island.
import * as THREE from 'three';
import { camera } from '../core/renderer.js';
import { world } from '../world/world.js';
import { inside } from '../world/island/outline.js';
import { H_UP, H_DOWN } from '../world/island/terrain.js';

const hit = new THREE.Vector3();

/**
 * Where the pointer ray first meets the ground, or null when it misses the island.
 * The result has y = 0 (brushes work in x and z) and is reused by the next call: clone it to keep it.
 */
export function pickGround(pointerEvent) {
  const terrain = world.island.terrain, eye = camera.position;
  hit.set((pointerEvent.clientX / innerWidth) * 2 - 1, -(pointerEvent.clientY / innerHeight) * 2 + 1, 0.5).unproject(camera).sub(eye);
  if (hit.y >= 0) return null;
  let t = -eye.y / hit.y; // flat island: the plane y = 0
  if (terrain.hilly) {
    // walk down the ray from the height of the tallest hill to the depth of the deepest hollow until it goes
    // underground, then halve that last step a few times: the first ground the ray meets, whatever the slope
    const above = (s) => eye.y + hit.y * s > terrain.height(eye.x + hit.x * s, eye.z + hit.z * s);
    let a = Math.max(0, (H_UP - eye.y) / hit.y);
    const step = ((-H_DOWN - eye.y) / hit.y - a) / 48;
    for (let i = 0; i < 48 && above(a + step); i++) a += step;
    let b = a + step;
    for (let i = 0; i < 6; i++) { const middle = (a + b) / 2; if (above(middle)) a = middle; else b = middle; }
    t = b;
  }
  hit.multiplyScalar(t).add(eye).setY(0);
  return inside(hit.x, hit.z) ? hit : null;
}

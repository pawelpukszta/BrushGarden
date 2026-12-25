// Picking: where the pointer touches the island.
import * as THREE from 'three';
import { camera } from '../core/renderer.js';
import { world } from '../world/world.js';
import { inside } from '../world/island/outline.js';
import { MAX_HILL_HEIGHT, MAX_HOLLOW_DEPTH } from '../world/island/terrain.js';

const hit = new THREE.Vector3();

/**
 * Where the pointer ray first meets the ground or the water, or null when it misses the island.
 * The result has y = 0 (brushes work in x and z) and is reused by the next call: clone it to keep it.
 * @param {{ clientX: number, clientY: number }} pointerEvent
 */
export function pickGround(pointerEvent) {
  const terrain = world.island.terrain, eye = camera.position;
  hit.set((pointerEvent.clientX / innerWidth) * 2 - 1, -(pointerEvent.clientY / innerHeight) * 2 + 1, 0.5).unproject(camera).sub(eye);
  if (hit.y >= 0) return null;
  let distance = -eye.y / hit.y; // along the ray, in units of its length; flat island: the plane y = 0
  if (terrain.hilly) {
    // walk down the ray from the height of the tallest hill to the depth of the deepest hollow until it goes
    // underground, then halve that last step a few times: the first ground the ray meets, whatever the slope
    const aboveGround = (/** @type {number} */ along) => eye.y + hit.y * along > terrain.surface(eye.x + hit.x * along, eye.z + hit.z * along);
    let above = Math.max(0, (MAX_HILL_HEIGHT - eye.y) / hit.y); // the last point known to be above ground
    const step = ((-MAX_HOLLOW_DEPTH - eye.y) / hit.y - above) / 48;
    for (let i = 0; i < 48 && aboveGround(above + step); i++) above += step;
    let below = above + step;
    for (let i = 0; i < 6; i++) { const middle = (above + below) / 2; if (aboveGround(middle)) above = middle; else below = middle; }
    distance = below;
  }
  hit.multiplyScalar(distance).add(eye).setY(0);
  return inside(hit.x, hit.z) ? hit : null;
}

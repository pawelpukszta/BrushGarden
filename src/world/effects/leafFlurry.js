// Leaves fall only when the season turns: into autumn from spring or summer, and into winter from any season.
// Deciduous trees and bushes then drop them in one short flurry, the same one every time (the author's rule;
// the single large leaves that used to come off in strong wind looked artificial and are gone).
import { MODELS } from '../../config/models.js';
import { SEASON } from '../../config/tools.js';
import { environment } from '../../core/state.js';
import { randomBetween, pickOne } from '../../core/random.js';
import { world } from '../world.js';
import { sharedUniforms } from '../garden/foliageMaterial.js';
import { models } from '../garden/modelLoader.js';

const AUTUMN_LEAVES = [0xd97a2b, 0x8f5a2a, 0xb8442c]; // orange, brown, red
const FLURRY_SECONDS = 1.6;     // about as long as the crowns take to thin out
const LEAVES_PER_SECOND = 500;  // 800 in all; the burst pool holds 1024

/** One leaf comes off a tree or bush and sails away downwind in autumn colours. @param {import('../../types').PoolItem} item @param {number} modelHeight height of its model at scale 1 */
function shedLeaf(item, modelHeight) {
  const wind = sharedUniforms.uWindDir.value, speed = Math.max(sharedUniforms.uWind.value, 0.6) * 1.6; // even on a calm day a falling leaf drifts
  world.particles.burst(item.x + randomBetween(-0.6, 0.6), (item.y || 0) + modelHeight * item.scaleY * randomBetween(0.45, 0.9), item.z + randomBetween(-0.6, 0.6), 1, {
    colour: pickOne(AUTUMN_LEAVES), endColour: pickOne(AUTUMN_LEAVES), leaf: true, speed: 0.3, lift: 0.2, life: 3.2, gravity: 0.5, size: 0.3, drift: { x: wind.x * speed, y: wind.y * speed } });
}

/** @type {number | null} null until the first frame */
let lastSeason = null;
let secondsLeft = 0, leavesDue = 0;

/** @param {number} dt */
export function updateLeafFlurry(dt) {
  const pools = world.garden.pools;
  if (lastSeason !== null && environment.season >= SEASON.AUTUMN && environment.season > lastSeason) secondsLeft = FLURRY_SECONDS;
  lastSeason = environment.season;
  if (!secondsLeft) return;
  secondsLeft = Math.max(0, secondsLeft - dt);
  const leafy = Object.keys(pools).filter((name) => MODELS[name].tint && !MODELS[name].evergreen && pools[name].items.length
    && (MODELS[name].category === 'tree' || name.startsWith('Bush')));
  if (!leafy.length) return;
  // the same number of leaves per second whatever the frame rate
  for (leavesDue = Math.min(leavesDue + dt * LEAVES_PER_SECOND, 14); leavesDue >= 1; leavesDue--) {
    const modelName = pickOne(leafy);
    shedLeaf(pickOne(pools[modelName].items), models[modelName].height);
  }
}

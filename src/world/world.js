// Everything that lives in the scene, created once after the models have loaded.
import { scene, renderer } from '../core/renderer.js';
import { environment } from '../core/state.js';
import { audio } from '../audio/gardenAudio.js';
import { Island } from './island/island.js';
import { Garden } from './garden/garden.js';
import { Sky } from './sky/sky.js';
import { Fx } from './effects/particles.js';
import { Waterfalls } from './effects/waterfalls.js';
import { Snowdrifts } from './effects/snowdrifts.js';
import { Breeze } from './effects/pointerTrail.js';

/**
 * @type {{ island: Island, garden: Garden, sky: Sky, particles: Fx, waterfalls: Waterfalls, snowdrifts: Snowdrifts, pointerTrail: Breeze }}
 */
export const world = /** @type {any} */ ({ pointerTrail: new Breeze() });

export function createWorld() {
  world.island = new Island(scene);
  world.garden = new Garden(scene);
  world.sky = new Sky(scene, renderer, world.island, environment);
  world.sky.onThunder = (delay, volume) => audio.thunder(delay, volume);
  world.particles = new Fx(scene);
  world.waterfalls = new Waterfalls(scene, world.island, world.particles.scale);
  world.snowdrifts = new Snowdrifts(scene, world.island, world.garden);
}

/** The terrain changed (a dab can reshape slopes well beyond the brush): whatever stands on it follows the ground. */
export function settleOnTerrain() {
  const { garden, island, sky } = world;
  for (const item of garden.all()) {
    const y = island.terrain.height(item.x, item.z);
    if (y === item.y) continue;
    item.y = y;
    item._pool.lift(item);
  }
  sky.syncLights(); // fireflies and glow orbs ride on the ground height too
}

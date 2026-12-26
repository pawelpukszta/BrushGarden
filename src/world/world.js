// Everything that lives in the scene, created once after the models have loaded.
import { scene, renderer } from '../core/renderer.js';
import { MODELS } from '../config/models.js';
import { environment } from '../core/state.js';
import { audio } from '../audio/gardenAudio.js';
import { Island } from './island/island.js';
import { Garden } from './garden/garden.js';
import { Sky } from './sky/sky.js';
import { PlacedLights } from './sky/lights.js';
import { Particles } from './effects/particles.js';
import { Waterfalls } from './effects/waterfalls.js';
import { Snowdrifts } from './effects/snowdrifts.js';
import { PondMist } from './effects/pondMist.js';
import { WaterContact } from './effects/waterContact.js';
import { WindPetals } from './effects/windPetals.js';
import { Rainbow } from './effects/rainbow.js';
import { WildMushrooms } from './effects/wildMushrooms.js';
import { PointerTrail } from './effects/pointerTrail.js';

/**
 * The one object holding the parts of the scene. Everything but pointerTrail is null until createWorld() has run.
 * @type {{ island: Island, garden: Garden, sky: Sky, lights: PlacedLights, particles: Particles, waterfalls: Waterfalls, snowdrifts: Snowdrifts, pondMist: PondMist, waterContact: WaterContact, windPetals: WindPetals, rainbow: Rainbow, wildMushrooms: WildMushrooms, pointerTrail: PointerTrail }}
 */
export const world = /** @type {any} */ ({ island: null, garden: null, sky: null, lights: null, particles: null, waterfalls: null, snowdrifts: null, pondMist: null, waterContact: null, windPetals: null, rainbow: null, wildMushrooms: null, pointerTrail: new PointerTrail() });

export function createWorld() {
  world.island = new Island(scene);
  world.garden = new Garden(scene);
  world.sky = new Sky(scene, renderer, world.island, environment);
  world.sky.onThunder = (delay, volume) => audio.thunder(delay, volume);
  world.lights = new PlacedLights(scene, renderer, world.island, world.garden);
  world.particles = new Particles(scene);
  world.waterfalls = new Waterfalls(scene, world.island, world.particles.pointScale);
  world.snowdrifts = new Snowdrifts(scene, world.island, world.garden);
  world.pondMist = new PondMist(scene, world.island, world.particles.pointScale);
  world.waterContact = new WaterContact(world.island, world.garden);
  world.windPetals = new WindPetals(scene, world.garden);
  world.rainbow = new Rainbow(scene, world.waterfalls);
  world.wildMushrooms = new WildMushrooms(scene, world.garden, world.island);
}

/** The terrain changed (a dab can reshape slopes well beyond the brush): whatever stands on it follows the ground. */
const FLOAT_HEIGHT = 0.035; // just over the water sheet, which lies at 0.03 (island.js)

/** Where an item of `model` stands at (x, z): on the ground, or on the water if it floats. @param {string} model @param {number} x @param {number} z */
export const seatHeight = (model, x, z) => (MODELS[model].category === 'floating' ? FLOAT_HEIGHT : world.island.terrain.height(x, z));

/** The water changed (painted, loaded, a pond closed): the ground under it drops to its bed, and what stands there follows. */
export function levelWater() {
  world.island.terrain.settle();
  settleOnTerrain();
}

export function settleOnTerrain() {
  const { garden, island, lights } = world;
  for (const item of garden.all()) {
    const groundHeight = seatHeight(item.model, item.x, item.z);
    if (groundHeight === item.y) continue;
    item.y = groundHeight;
    item.pool?.lift(item);
  }
  lights.sync(); // fireflies and glow orbs ride on the ground height too
}

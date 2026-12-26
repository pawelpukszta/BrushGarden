// Water brush: paints water directly, to widen or reshape a pond, and digs its bed: the longer it is held, the deeper.
// Its other kinds paint what grows in water: reeds in the shallows, water lilies and duckweed on the surface.
import { WATER } from '../config/tuning.js';
import { randomBetween, pickOne } from '../core/random.js';
import { world, settleOnTerrain } from '../world/world.js';
import { inside } from '../world/island/outline.js';
import { TERRAIN_MODE, WATER_EDGE } from '../world/island/terrain.js';
import { audio } from '../audio/gardenAudio.js';
import { grassBrush, REEDS } from './grass.js';
import { place, scatter, removeNear, SOFT_PLANTS } from './placement.js';

const OPEN_WATER = 0, REED_KIND = 1, LILIES = 2; // settings.kind; 3 is duckweed
// what floats, by kind: the models to pick from, how many per square unit of brush and the least distance between two
/** @type {Record<number, { models: string[], perUnit: number, spacing: number }>} */
const FLOATING = {
  [LILIES]: { models: ['Water_LilyPad'], perUnit: 3, spacing: 0.55 },
  3: { models: ['Water_Duckweed'], perUnit: 10, spacing: 0.22 },
};
const BLOSSOMS = ['Water_Lily_White', 'Water_Lily_White', 'Water_Lily_Yellow']; // every other lily carries one: an item of its own, in bloom in spring and summer
/** Floating leaves lie on water, a little way in from its edge. @param {number} x @param {number} z */
const onWater = (x, z) => inside(x, z, 0.25) && world.island.water.sample(x, z) > WATER_EDGE + 0.1;

/** @type {import('../types').Brush<import('../types').BrushSettings['water']>} */
export const waterBrush = {
  gap: (settings) => settings.size * 0.35, masks: ['water', 'height'],
  step(position, settings) {
    if (settings.kind === REED_KIND) return grassBrush.step(position, { size: settings.size, length: settings.length, density: settings.density, kind: REEDS });
    if (settings.kind !== OPEN_WATER) {
      const { models, perUnit } = FLOATING[settings.kind], spacing = FLOATING[settings.kind].spacing / Math.sqrt(settings.density);
      /** @type {{ x: number, z: number }[]} */
      const near = world.garden.query(position.x, position.z, settings.size + spacing, (category) => category === 'floating');
      scatter(position, settings.size, Math.ceil(settings.size * settings.size * perUnit * settings.density), (x, z) => {
        if (near.some((leaf) => (leaf.x - x) ** 2 + (leaf.z - z) ** 2 < spacing * spacing)) return;
        const scale = randomBetween(0.8, 1.3);
        place(pickOne(models), x, z, scale);
        if (settings.kind === LILIES && Math.random() < 0.5) place(pickOne(BLOSSOMS), x, z, scale);
        near.push({ x, z });
      }, onWater);
      return audio.pluck(7, 0.3, 0.035);
    }
    world.island.water.stamp(position.x, position.z, settings.size);
    this.hold?.(position, settings);
    removeNear(position.x, position.z, settings.size * 0.8, SOFT_PLANTS);
    audio.pluck(0, 0.5, 0.035);
  },
  hold(position, settings) {
    if (settings.kind !== OPEN_WATER) return;
    // the terrain keeps the bed under water only, between WATER.shallow and the deepest hollow, with gentle banks
    world.island.terrain.sculpt(position.x, position.z, settings.size, WATER.dig, TERRAIN_MODE.LOWER);
    settleOnTerrain();
  },
};

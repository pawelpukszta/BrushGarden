// Wild mushrooms: the player does not paint them. In autumn they come up by themselves around the trunks of the
// trees, and they are gone when autumn is. The fifth rule of the "living island" (GDD D28).
// They are not garden items: never saved, not counted in the triangle budget, and the eraser takes them only with their tree.
import { MODELS } from '../../config/models.js';
import { MUSHROOM } from '../../config/tuning.js';
import { sharedUniforms } from '../garden/foliageMaterial.js';
import { Pool } from '../garden/instancePool.js';
import { inside } from '../island/outline.js';

/** A repeatable 0..1 number for a spot: a mushroom stays where it is while the garden changes elsewhere. @param {number} x @param {number} z @param {number} n */
const spotNoise = (x, z, n) => Math.abs(Math.sin(x * 12.9898 + z * 78.233 + n * 37.719) * 43758.5453) % 1;

/** What comes up, and how often: boletes most, then fly agarics and the pack's pale mushrooms, now and then its big orange bracket. */
const KINDS = [['Mushroom_Bolete', 0.35], ['Mushroom_FlyAgaric', 0.3], ['Mushroom_Common', 0.22], ['Mushroom_Laetiporus', 0.13]];

export class WildMushrooms {
  /** @param {import('three').Scene} scene @param {import('../garden/garden.js').Garden} garden @param {import('../island/island.js').Island} island */
  constructor(scene, garden, island) {
    this.garden = garden;
    this.island = island;
    /** @type {Record<string, Pool>} */
    this.pools = Object.fromEntries(KINDS.map(([model]) => [model, new Pool(/** @type {string} */ (model), scene)]));
    /** The mushrooms standing now, by what and where they are. @type {Map<string, import('../../types').PoolItem & { model: string }>} */
    this.grown = new Map();
    this.sinceSettled = Infinity; // seconds since the last look at the garden: the first frame looks
  }

  /** The mushrooms this garden has at this time of year: the same answer every time for the same garden. */
  wanted() {
    /** @type {Map<string, import('../../types').PoolItem & { model: string }>} */
    const mushrooms = new Map();
    if (sharedUniforms.uAutumn.value < 0.5) return mushrooms;
    for (const [model, pool] of Object.entries(this.garden.pools)) {
      if (MODELS[model].category !== 'tree') continue;
      for (const tree of pool.items) {
        if (spotNoise(tree.x, tree.z, 0) >= MUSHROOM.share) continue; // not every tree has them
        const count = 1 + Math.floor(spotNoise(tree.x, tree.z, 1) * MUSHROOM.perTree);
        for (let n = 2; n < 2 + count && mushrooms.size < MUSHROOM.limit; n++) {
          const angle = 6.283 * spotNoise(tree.x, tree.z, n), distance = tree.scale * (MUSHROOM.near + (MUSHROOM.far - MUSHROOM.near) * spotNoise(tree.x, tree.z, n + 0.5));
          const x = tree.x + Math.cos(angle) * distance, z = tree.z + Math.sin(angle) * distance;
          if (!inside(x, z, 0.25) || this.island.water.sample(x, z) > 0.4) continue;
          let pick = spotNoise(x, z, 7);
          const model = /** @type {string} */ ((KINDS.find(([, share]) => (pick -= /** @type {number} */ (share)) < 0) ?? KINDS[0])[0]);
          const scale = MUSHROOM.size * (0.7 + 0.5 * spotNoise(x, z, 8));
          const item = { model, x, z, y: this.island.terrain.height(x, z), rotation: angle * 5, scale, scaleY: scale };
          mushrooms.set(`${item.model} ${x.toFixed(2)} ${z.toFixed(2)} ${item.y.toFixed(2)} ${scale.toFixed(2)}`, item);
        }
      }
    }
    return mushrooms;
  }

  /** Let the mushrooms follow the garden and the season. update() does it every MUSHROOM.every seconds; call it to see the answer at once. */
  settle() {
    this.sinceSettled = 0;
    const wanted = this.wanted();
    for (const [key, item] of this.grown) {
      if (wanted.has(key)) continue;
      this.pools[item.model].remove(item);
      this.grown.delete(key);
    }
    for (const [key, item] of wanted) {
      if (this.grown.has(key)) continue;
      this.pools[item.model].add(item, true); // they pop up like anything planted
      this.grown.set(key, item);
    }
  }

  /** Per frame. @param {number} dt */
  update(dt) {
    if ((this.sinceSettled += dt) >= MUSHROOM.every) this.settle();
  }
}

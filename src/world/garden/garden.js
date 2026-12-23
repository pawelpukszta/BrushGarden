// The garden: every item the player has placed, stored in one instance pool per model.
import * as THREE from 'three';
import { MODELS } from '../../config/models.js';
import { models } from './modelLoader.js';
import { Pool } from './instancePool.js';

/**
 * A garden item: { model: name in MODELS, x, z, y: ground height under it, rotation: radians around the vertical,
 * scale: width and depth, scaleY: height, tint?: index of its leaf or petal swatch (trees and flowers), fullness?: share of leaf clumps shown, 0..1 }.
 * While an item is in the garden its pool adds `pool` and `index` (its slot in the pool's buffers).
 */
export class Garden {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    this.scene = scene;
    /** @type {Record<string, Pool>} by model name */
    this.pools = {};
    this.triangles = 0; // of everything placed, checked against TRIANGLE_BUDGET
    this.version = 0; // bumped on every add / remove, so observers (snowdrifts) know when to rebuild
  }

  /** @param {import('../../types').GardenItem} item @param {boolean} [popIn] play the pop-in animation */
  add(item, popIn = true) {
    (this.pools[item.model] ??= new Pool(item.model, this.scene)).add(item, popIn);
    this.triangles += models[item.model].triangles;
    this.version++;
    return item;
  }

  /** @param {import('../../types').GardenItem} item @returns {boolean} false when it was not in the garden */
  remove(item) {
    if (!item.pool) return false; // already gone (e.g. erased, then undone twice)
    item.pool.remove(item);
    this.triangles -= models[item.model].triangles;
    this.version++;
    return true;
  }

  /** Items within `radius` of (x, z); with `acceptCategory`, only models whose category it returns true for. */
  /** @param {number} x @param {number} z @param {number} radius @param {(category: import('../../types').ModelCategory) => boolean} [acceptCategory] @returns {import('../../types').GardenItem[]} */
  query(x, z, radius, acceptCategory) {
    const found = [], radiusSquared = radius * radius;
    for (const modelName in this.pools) {
      if (acceptCategory && !acceptCategory(MODELS[modelName].category)) continue;
      for (const item of /** @type {import('../../types').GardenItem[]} */ (this.pools[modelName].items)) {
        const dx = item.x - x, dz = item.z - z;
        if (dx * dx + dz * dz < radiusSquared) found.push(item);
      }
    }
    return found;
  }

  /** @returns {import('../../types').GardenItem[]} */
  all() { return Object.values(this.pools).flatMap((pool) => /** @type {import('../../types').GardenItem[]} */ (pool.items)); }

  clear() { for (const item of this.all()) this.remove(item); }
}

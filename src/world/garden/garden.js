// The garden: every item the player has placed, stored in one instance pool per model.
import { MODELS } from '../../config/models.js';
import { models } from './modelLoader.js';
import { Pool } from './instancePool.js';

export class Garden {
  constructor(scene) {
    this.scene = scene;
    this.pools = {};
    this.tris = 0;
    this.version = 0; // bumped on every add / remove, so observers (snowdrifts) know when to rebuild
  }

  /** it: { m: model name, x, z, r, sx, sy, c?: tint, f?: fullness, y? } */
  add(it, pop = true) {
    (this.pools[it.m] ??= new Pool(it.m, this.scene)).add(it, pop);
    this.tris += models[it.m].tris;
    this.version++;
    return it;
  }

  remove(it) {
    if (!it._pool) return false; // already gone (e.g. erased, then undone twice)
    it._pool.remove(it);
    this.tris -= models[it.m].tris;
    this.version++;
    return true;
  }

  /** Items within `r` of (x, z) whose category passes `test`. */
  query(x, z, r, test) {
    const out = [], r2 = r * r;
    for (const name in this.pools) {
      if (test && !test(MODELS[name].cat)) continue;
      for (const it of this.pools[name].items) {
        const dx = it.x - x, dz = it.z - z;
        if (dx * dx + dz * dz < r2) out.push(it);
      }
    }
    return out;
  }

  all() { return Object.values(this.pools).flatMap((p) => p.items); }

  clear() { for (const it of this.all()) this.remove(it); }
}

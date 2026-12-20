// Terrain: the height of the island top.
import * as THREE from 'three';
import { MASK_HALF, MASK_RES } from '../../config/island.js';
import { edgeRadius } from './outline.js';

// Terrain: gentle hills and hollows as one height value per cell. The rim always stays at zero (cliff, rim boulders
// and waterfalls rely on it) and water lies flat at zero, so the ground under and around water is pressed down to it.
const H_RES = 128, H_CELL = (2 * MASK_HALF) / H_RES;
export const H_UP = 1.5, H_DOWN = 1; // highest hill, deepest hollow
const H_SLOPE = 0.6;                 // steepest slope allowed (about 31 degrees): no walls, no wells around water
const hillPart = new Float32Array(H_RES * H_RES), hollowPart = new Float32Array(H_RES * H_RES);

/** Limit the slope of `a` in place. sign 1: cut down whatever stands too high above a neighbour; sign -1: lift whatever
 *  lies too far below one. Two chamfer passes (forward, backward) reach every cell. */
function relax(a, sign) {
  const d = H_SLOPE * H_CELL * sign, dd = d * Math.SQRT2, fit = sign > 0 ? Math.min : Math.max;
  for (const dir of [1, -1]) {
    for (let k = 0; k < H_RES * H_RES; k++) {
      const p = dir > 0 ? k : H_RES * H_RES - 1 - k, i = p % H_RES, q = p - dir * H_RES; // q: the row done just before
      let v = a[p];
      if (i - dir >= 0 && i - dir < H_RES) v = fit(v, a[p - dir] + d);
      if (q >= 0 && q < H_RES * H_RES) {
        v = fit(v, a[q] + d);
        if (i > 0) v = fit(v, a[q - 1] + dd);
        if (i < H_RES - 1) v = fit(v, a[q + 1] + dd);
      }
      a[p] = v;
    }
  }
}

export class Terrain {
  /** waterMask: the ground is pressed flat under water. groundGeometry: the polar grid whose vertices follow the heights. */
  constructor(waterMask, groundGeometry) {
    this.water = waterMask;
    this.ground = groundGeometry;
    this.heights = new Float32Array(H_RES * H_RES); // one per cell, row by row along z
    this.heightLimits = null;    // per cell, 0..1: how far it may leave zero (see updateHeightLimits)
    this.limitsForWaterVersion = -1;
    this.hilly = false; // false while the top is still perfectly flat: lets callers skip terrain work
    this.heightMap = new THREE.DataTexture(new Uint16Array(H_RES * H_RES), H_RES, H_RES, THREE.RedFormat, THREE.HalfFloatType);
    this.heightMap.magFilter = this.heightMap.minFilter = THREE.LinearFilter;
    this.heightMap.needsUpdate = true;
  }

  /** Ground height at (x, z): bilinear, with the same texel centres the GPU uses for heightMap. */
  height(x, z) {
    if (!this.hilly) return 0;
    const u = Math.min(Math.max((x + MASK_HALF) / H_CELL - 0.5, 0), H_RES - 1.001), v = Math.min(Math.max((z + MASK_HALF) / H_CELL - 0.5, 0), H_RES - 1.001);
    const i = u | 0, j = v | 0, fu = u - i, fv = v - j, h = this.heights, p = j * H_RES + i;
    return (h[p] * (1 - fu) + h[p + 1] * fu) * (1 - fv) + (h[p + H_RES] * (1 - fu) + h[p + H_RES + 1] * fu) * fv;
  }

  /** Cells within `r` of (x, z), or all of them: fn(index, cellX, cellZ). */
  cells(x, z, r, fn) {
    const all = r === undefined, lo = (c) => (all ? 0 : Math.max(0, Math.floor((c - r + MASK_HALF) / H_CELL))),
      hi = (c) => (all ? H_RES - 1 : Math.min(H_RES - 1, Math.ceil((c + r + MASK_HALF) / H_CELL)));
    for (let j = lo(z); j <= hi(z); j++) {
      for (let i = lo(x); i <= hi(x); i++) fn(j * H_RES + i, (i + 0.5) * H_CELL - MASK_HALF, (j + 0.5) * H_CELL - MASK_HALF);
    }
  }

  /** One dab of the terrain brush. mode: 0 raise, 1 lower, 2 smooth. */
  sculpt(x, z, r, amount, mode) {
    const h = this.heights;
    this.hilly = true;
    this.cells(x, z, r, (p, cx, cz) => {
      const d = Math.hypot(cx - x, cz - z) / r;
      if (d >= 1) return;
      const w = (1 - d * d) * (1 - d * d); // soft dome: zero slope at the centre and at the edge
      if (mode === 2) h[p] += ((h[p - 1] + h[p + 1] + h[p - H_RES] + h[p + H_RES]) / 4 - h[p]) * Math.min(1, amount * 8 * w) || 0; // || 0: map border
      else h[p] += (mode ? -amount : amount) * w;
    });
    this.settle(mode);
  }

  /**
   * Enforce the limits on the whole terrain, then show the result. Hills and hollows are handled apart, so the pinned
   * zeros (rim, water) pull hills down and hollows up around them. mode: the brush mode that just changed the terrain,
   * if any: a raised peak lifts the ground around it and a dug hole deepens it, like piling or scooping sand,
   * instead of being cut off by the slope limit.
   */
  settle(mode) {
    if (!this.hilly) return;
    const h = this.heights;
    for (let p = 0; p < h.length; p++) { hillPart[p] = Math.max(h[p], 0); hollowPart[p] = Math.min(h[p], 0); }
    if (mode === 0) relax(hillPart, -1);
    if (mode === 1) relax(hollowPart, 1);
    this.updateHeightLimits();
    for (let p = 0; p < h.length; p++) {
      hillPart[p] = Math.min(hillPart[p], H_UP * this.heightLimits[p]);
      hollowPart[p] = Math.max(hollowPart[p], -H_DOWN * this.heightLimits[p]);
    }
    relax(hillPart, 1);
    relax(hollowPart, -1);
    for (let p = 0; p < h.length; p++) h[p] = hillPart[p] + hollowPart[p];
    this.refresh();
  }

  /** heightLimits: how far each cell may leave zero, 0..1 (0 at the rim and under water). Rebuilt only when the water mask has changed. */
  updateHeightLimits() {
    if (this.limitsForWaterVersion === this.water.texture.version) return;
    this.limitsForWaterVersion = this.water.texture.version;
    this.heightLimits ??= new Float32Array(H_RES * H_RES);
    const k = MASK_RES / H_RES, s = 1.5 * k | 0, wet = this.water.snapshot().data;
    const wetAt = (i, j) => wet[(Math.min(Math.max(j, 0), MASK_RES - 1) * MASK_RES + Math.min(Math.max(i, 0), MASK_RES - 1)) * 4] / 255;
    this.cells(0, 0, undefined, (p, cx, cz) => {
      // water is a flat sheet at zero: the ground under it and a little around it (1.5 cells, so no bank pokes through) is too
      const i = (p % H_RES + 0.5) * k | 0, j = (Math.floor(p / H_RES) + 0.5) * k | 0;
      let w = 0;
      for (let b = -s; b <= s; b += s) for (let a = -s; a <= s; a += s) w = Math.max(w, wetAt(i + a, j + b));
      // nothing rises or sinks at the rim, and the allowed height grows over the first two units inland
      this.heightLimits[p] = THREE.MathUtils.smoothstep(edgeRadius(Math.atan2(cz, cx)) - Math.hypot(cx, cz), 0.3, 2.3) * (1 - THREE.MathUtils.smoothstep(w, 0.02, 0.3));
    });
  }

  /** Push the height values to the ground mesh and to the texture the snow sheet reads. */
  refresh() {
    const d = this.heightMap.image.data, pos = this.ground.attributes.position;
    for (let i = 0; i < d.length; i++) d[i] = THREE.DataUtils.toHalfFloat(this.heights[i]);
    this.heightMap.needsUpdate = true;
    for (let i = 0; i < pos.count; i++) pos.setY(i, this.height(pos.getX(i), pos.getZ(i)));
    pos.needsUpdate = true;
    this.ground.computeVertexNormals();
    const n = this.ground.attributes.normal; // ring 0 is one point repeated: give all its copies the ring-1 average
    let nx = 0, ny = 0, nz = 0, ring = 0;
    while (pos.getX(ring) === 0 && pos.getZ(ring) === 0) ring++;
    for (let i = ring; i < 2 * ring; i++) { nx += n.getX(i); ny += n.getY(i); nz += n.getZ(i); }
    const len = Math.hypot(nx, ny, nz);
    for (let i = 0; i < ring; i++) n.setXYZ(i, nx / len, ny / len, nz / len);
  }

  /** Replace the whole terrain (undo, load, new island). values: Float32Array or array of heights, or null for flat. */
  setHeights(values) {
    if (values) this.heights.set(values); else this.heights.fill(0);
    this.hilly = this.heights.some((height) => height !== 0);
    this.refresh();
  }
}

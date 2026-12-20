// Pointer trail: a coarse "lean field" over the island, painted by the cursor like a brush.
// Cells under the cursor are pressed down quickly towards the direction the cursor travels; every
// cell then rises back slowly on its own, so a fading trail follows the pointer. No springs, no
// overshoot. Plants sample the field in the vertex shader (see garden/foliageMaterial.js).
// The same pass keeps a second, slow field for tracks in snow: pressed at once, filled in over many
// seconds, read by the ground shader and by grass (which stays flattened in a track).
// Cost: SIZE * SIZE cells per frame, independent of how many plants exist; idle when nothing moves.
import * as THREE from 'three';
import { BREEZE, SNOW } from '../../config/tuning.js';
import { MASK_HALF } from '../../config/island.js';
import { U } from '../garden/foliageMaterial.js';

const SIZE = 128, CELL = (2 * MASK_HALF) / SIZE;

export class Breeze {
  constructor() {
    // per cell: lean x, lean z for grass, then lean x, lean z for trees and bushes (slower)
    this.state = new Float32Array(SIZE * SIZE * 4);
    this.data = new Uint8Array(SIZE * SIZE * 4).fill(128); // RG = grass lean, BA = tree lean, 128 = none
    this.texture = new THREE.DataTexture(this.data, SIZE, SIZE);
    this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;
    U.uField.value = this.texture;
    this.track = new Float32Array(SIZE * SIZE); // 0 = untouched snow, 1 = fully pressed
    this.trackData = new Uint8Array(SIZE * SIZE);
    this.trackTex = new THREE.DataTexture(this.trackData, SIZE, SIZE, THREE.RedFormat);
    this.trackTex.magFilter = this.trackTex.minFilter = THREE.LinearFilter;
    this.trackTex.needsUpdate = true;
    U.uTrack.value = this.trackTex;
    this.alive = false;
  }

  /**
   * on: pointer is over the island at (cx, cz), moving with velocity (vx, vz) in units per second.
   * fillScale: multiplies the time tracks in snow take to fill in (below 1 = they vanish sooner).
   */
  update(dt, on, cx, cz, vx, vz, fillScale = 1) {
    const B = BREEZE, s = this.state, d = this.data, speed = Math.hypot(vx, vz);
    const amp = on ? B.idle + B.speed * Math.min(speed, 12) * 0.12 : 0;
    U.uTrackDepth.value = SNOW.depth;
    U.uSnowLook.value.set(SNOW.caps, SNOW.drifts);
    // tracks are only pressed while snow lies on the ground; without snow old ones vanish in half a second
    const snow = U.uSnow.value > 0.05, trackR = B.radius * SNOW.width, fill = dt / (snow ? SNOW.fill * fillScale : 0.5);
    const tr = this.track, td = this.trackData;
    if (!amp && !this.alive) return;
    // blend between "fall away from the cursor" and "fall the way it moves"
    const along = speed > 1e-3 ? (B.along * Math.min(1, speed / 2)) / speed : 0;
    const ax = vx * along, az = vz * along, radial = 1 - Math.hypot(ax, az);
    // frame-rate independent rates: [press, rise] for grass, then for trees
    const rate = [1 - Math.exp(-dt * B.attack), Math.exp(-dt * B.release), 1 - Math.exp(-dt * B.treeAttack), Math.exp(-dt * B.treeRelease)];
    let energy = 0;
    for (let j = 0, o = 0; j < SIZE; j++) {
      const dz = (j + 0.5) * CELL - MASK_HALF - cz;
      for (let i = 0; i < SIZE; i++, o += 4) {
        let tx = 0, tz = 0; // lean the brush presses this cell towards
        let press = 0;      // how deep the cursor presses the snow in this cell
        if (amp && Math.abs(dz) < B.radius) {
          const dx = (i + 0.5) * CELL - MASK_HALF - cx, dist = Math.hypot(dx, dz);
          if (dist < B.radius) {
            let f = 1 - dist / B.radius;
            f = f * f * (3 - 2 * f) * amp;
            const inv = radial / Math.max(dist, CELL);
            tx = (dx * inv + ax) * f;
            tz = (dz * inv + az) * f;
            if (snow && dist < trackR) { const g = 1 - dist / trackR; press = g * g * (3 - 2 * g); }
          }
        }
        const c = o >> 2, t = tr[c] = Math.max(tr[c] - fill, press, 0);
        td[c] = t * 255;
        energy += t;
        for (let k = 0; k < 4; k += 2) {
          const p = o + k, x = s[p], z = s[p + 1];
          if (tx * tx + tz * tz > x * x + z * z) { // pressed harder than it already is: go down fast
            s[p] = x + (tx - x) * rate[k];
            s[p + 1] = z + (tz - z) * rate[k];
          } else { // otherwise stand back up slowly
            s[p] = x * rate[k + 1];
            s[p + 1] = z * rate[k + 1];
          }
          energy += Math.abs(s[p]) + Math.abs(s[p + 1]);
          d[p] = 128 + Math.max(-127, Math.min(127, s[p] * 63.5));
          d[p + 1] = 128 + Math.max(-127, Math.min(127, s[p + 1] * 63.5));
        }
      }
    }
    this.alive = energy > 0.01;
    this.texture.needsUpdate = this.trackTex.needsUpdate = true;
  }
}

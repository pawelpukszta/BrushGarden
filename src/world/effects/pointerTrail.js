// Pointer trail: a coarse "lean field" over the island, painted by the cursor like a brush.
// Cells under the cursor are pressed down quickly towards the direction the cursor travels; every
// cell then rises back slowly on its own, so a fading trail follows the pointer. No springs, no
// overshoot. Plants sample the field in the vertex shader (see garden/foliageMaterial.js).
// The same pass keeps a second, slow field for tracks in snow: pressed at once, filled in over many
// seconds, read by the ground shader and by grass (which stays flattened in a track).
// Cost: GRID * GRID cells per frame, independent of how many plants exist; idle when nothing moves.
import * as THREE from 'three';
import { TRAIL, SNOW, WAVE } from '../../config/tuning.js';
import { MASK_HALF } from '../../config/island.js';
import { sharedUniforms } from '../garden/foliageMaterial.js';

const GRID = 128, CELL = (2 * MASK_HALF) / GRID; // cells per side, and the size of one in world units
const TRACK_FADE_SECONDS_WITHOUT_SNOW = 0.5;
const fieldTexture = (/** @type {Uint8Array<ArrayBuffer>} */ data, /** @type {THREE.PixelFormat} */ format) => {
  const texture = new THREE.DataTexture(data, GRID, GRID, format);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
};

export class PointerTrail {
  constructor() {
    // per cell: lean x, lean z for grass, then lean x, lean z for trees and bushes (slower)
    this.lean = new Float32Array(GRID * GRID * 4);
    this.leanBytes = new Uint8Array(GRID * GRID * 4).fill(128); // the same for the shader: RG = grass lean, BA = tree lean, 128 = none
    this.leanTexture = fieldTexture(this.leanBytes, THREE.RGBAFormat);
    sharedUniforms.uField.value = this.leanTexture;
    /** Tracks in snow, per cell: 0 = untouched snow, 1 = fully pressed. */
    this.track = new Float32Array(GRID * GRID);
    this.trackBytes = new Uint8Array(GRID * GRID);
    this.trackTexture = fieldTexture(this.trackBytes, THREE.RedFormat);
    sharedUniforms.uTrack.value = this.trackTexture;
    /** The same press for what floats on water (lean x, lean z per cell): slower in and slower back, by the water's inertia. */
    this.drift = new Float32Array(GRID * GRID * 2);
    this.driftBytes = new Uint8Array(GRID * GRID * 2).fill(128);
    this.driftTexture = fieldTexture(this.driftBytes, THREE.RGFormat);
    sharedUniforms.uDriftField.value = this.driftTexture;
    this.active = false; // false once every cell has come to rest: update() then returns at once
  }

  /**
   * Per frame. pointerOver: the pointer is over the island at (pointerX, pointerZ), moving with velocity
   * (velocityX, velocityZ) in units per second.
   * trackFillScale: multiplies the time tracks in snow take to fill in (below 1 = they vanish sooner).
   * @param {number} dt @param {boolean} pointerOver @param {number} pointerX @param {number} pointerZ @param {number} velocityX @param {number} velocityZ @param {number} [trackFillScale]
   */
  update(dt, pointerOver, pointerX, pointerZ, velocityX, velocityZ, trackFillScale = 1) {
    const lean = this.lean, leanBytes = this.leanBytes, track = this.track, trackBytes = this.trackBytes, drift = this.drift, driftBytes = this.driftBytes;
    const speed = Math.hypot(velocityX, velocityZ);
    const pressure = pointerOver ? TRAIL.idle + TRAIL.speed * Math.min(speed, 12) * 0.12 : 0;
    sharedUniforms.uTrackDepth.value = SNOW.depth;
    sharedUniforms.uSnowLook.value.set(SNOW.caps, SNOW.drifts);
    // tracks are only pressed while snow lies on the ground; without snow old ones vanish in half a second
    const snowOnGround = sharedUniforms.uSnow.value > 0.05, trackRadius = TRAIL.radius * SNOW.width;
    const trackFill = dt / (snowOnGround ? SNOW.fill * trackFillScale : TRACK_FADE_SECONDS_WITHOUT_SNOW);
    if (!pressure && !this.active) return;
    // blend between "fall away from the cursor" and "fall the way it moves"
    const along = speed > 1e-3 ? (TRAIL.along * Math.min(1, speed / 2)) / speed : 0;
    const alongX = velocityX * along, alongZ = velocityZ * along, awayShare = 1 - Math.hypot(alongX, alongZ);
    // frame-rate independent rates: [press, rise] for grass, then for trees, then for floating leaves
    const rates = [1 - Math.exp(-dt * TRAIL.attack), Math.exp(-dt * TRAIL.release), 1 - Math.exp(-dt * TRAIL.treeAttack), Math.exp(-dt * TRAIL.treeRelease),
      1 - Math.exp(-dt * WAVE.driftIn), Math.exp(-dt * WAVE.driftOut)];
    let energy = 0; // how much is still pressed anywhere
    for (let row = 0, offset = 0; row < GRID; row++) {
      const dz = (row + 0.5) * CELL - MASK_HALF - pointerZ;
      for (let column = 0; column < GRID; column++, offset += 4) {
        let targetX = 0, targetZ = 0; // lean the pointer presses this cell towards
        let press = 0;                // how deep the pointer presses the snow in this cell
        if (pressure && Math.abs(dz) < TRAIL.radius) {
          const dx = (column + 0.5) * CELL - MASK_HALF - pointerX, distance = Math.hypot(dx, dz);
          if (distance < TRAIL.radius) {
            let falloff = 1 - distance / TRAIL.radius;
            falloff = falloff * falloff * (3 - 2 * falloff) * pressure;
            const away = awayShare / Math.max(distance, CELL);
            targetX = (dx * away + alongX) * falloff;
            targetZ = (dz * away + alongZ) * falloff;
            if (snowOnGround && distance < trackRadius) { const depth = 1 - distance / trackRadius; press = depth * depth * (3 - 2 * depth); }
          }
        }
        const cell = offset >> 2, pressed = track[cell] = Math.max(track[cell] - trackFill, press, 0);
        trackBytes[cell] = pressed * 255;
        energy += pressed;
        for (let layer = 0; layer < 6; layer += 2) { // 0: grass, 2: trees and bushes, 4: floating leaves (in their own arrays)
          const values = layer < 4 ? lean : drift, bytes = layer < 4 ? leanBytes : driftBytes, p = layer < 4 ? offset + layer : cell * 2;
          const x = values[p], z = values[p + 1];
          if (targetX * targetX + targetZ * targetZ > x * x + z * z) { // pressed harder than it already is: go down fast
            values[p] = x + (targetX - x) * rates[layer];
            values[p + 1] = z + (targetZ - z) * rates[layer];
          } else { // otherwise stand back up slowly
            values[p] = x * rates[layer + 1];
            values[p + 1] = z * rates[layer + 1];
          }
          energy += Math.abs(values[p]) + Math.abs(values[p + 1]);
          bytes[p] = 128 + Math.max(-127, Math.min(127, values[p] * 63.5));
          bytes[p + 1] = 128 + Math.max(-127, Math.min(127, values[p + 1] * 63.5));
        }
      }
    }
    this.active = energy > 0.01;
    this.leanTexture.needsUpdate = this.trackTexture.needsUpdate = this.driftTexture.needsUpdate = true;
  }
}

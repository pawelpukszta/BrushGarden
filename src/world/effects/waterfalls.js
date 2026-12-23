// Waterfalls: where painted water reaches the island rim it spills over the edge.
// One curtain mesh hangs around the whole rim and is cut down to the wet stretches by a
// per-vertex wetness value; one point cloud adds droplets and mist. Both animate on the GPU:
// the CPU only rescans the rim when the water mask changes.
import * as THREE from 'three';
import { FALL, ICE } from '../../config/tuning.js';
import { sharedUniforms } from '../garden/foliageMaterial.js';
import { NOISE, TONE_MAPPING_TAIL } from '../shaderChunks.js';
import { edgeRadius } from '../island/outline.js';

const RIM_SAMPLES = 256, CURTAIN_ROWS = 12, VERTICES_PER_COLUMN = CURTAIN_ROWS + 1;
const DROPLETS = 700;        // droplets + mist puffs shared by all falls
const MASK_INSET = 0.12;     // the mask is read this far inside the rim
export const WET_THRESHOLD = 0.46;  // same threshold as the pond shader
const RESCAN_EVERY_FRAMES = 6;

// Shared by the curtain and the droplets. uFall = (height, reach, speed, breakup), uFall2 = (foam, mist), from FALL.
export const FALL_SHAPE_GLSL = /* glsl */ `
uniform vec4 uFall; uniform vec2 uFall2, uWindDir; uniform float uWind, uTime, uIce;
// Point on a falling sheet: v = 0 at the lip, 1 at the bottom. Out is linear and down is
// quadratic in v, so anything moving through v at constant speed accelerates like falling water.
vec3 fallPos(vec2 lip, float v) {
  // frozen (uIce = 1): ice hangs almost straight down and ignores the wind
  vec2 p = lip + normalize(lip) * (uFall.y * v * (1.0 - 0.75 * uIce)) + uWindDir * (uWind * 0.3 * v * v * (1.0 - uIce));
  return vec3(p.x, 0.03 - uFall.x * v * v, p.y);
}`;

export class Waterfalls {
  /** pointScale: the shared point-size uniform of Particles (device pixels per world unit at distance 1). @param {THREE.Scene} scene @param {import('../island/island.js').Island} island @param {{ value: number }} pointScale */
  constructor(scene, island, pointScale) {
    this.island = island;
    this.width = 0;  // total width of all falls in world units (drives the sound)
    this.count = 0;  // number of separate falls
    this.scannedWaterVersion = -1; // water mask texture version at the last scan
    this.framesUntilRescan = 0;
    const pond = island.waterMaterial.uniforms; // day / night and weather tint come from the pond
    this.flowClock = { value: 0 }; // the falls' own clock: it stops when the water freezes, so the sheet stands still as ice
    this.lastTime = sharedUniforms.uTime.value;
    const uniforms = { uIce: sharedUniforms.uIce, uTime: this.flowClock, uWind: sharedUniforms.uWind, uWindDir: sharedUniforms.uWindDir, uLight: pond.uLight, uSky: pond.uSky,
      uFall: { value: new THREE.Vector4() }, uFall2: { value: new THREE.Vector2() }, uScale: pointScale,
      uIcicle: { value: new THREE.Vector3() } }; // longest icicle and shelf height (both in v), spikes around the rim
    this.uniforms = uniforms;

    // --- curtain: a strip of columns around the rim, shaped in the vertex shader
    const positions = [], uvs = [], indices = [];
    /** The rim samples: where the lip of a fall would be at each one. */
    this.lip = [];
    for (let column = 0; column <= RIM_SAMPLES; column++) {
      const angle = (column / RIM_SAMPLES) * Math.PI * 2, radius = edgeRadius(angle);
      this.lip.push({ x: Math.cos(angle) * radius, z: Math.sin(angle) * radius });
      for (let row = 0; row <= CURTAIN_ROWS; row++) {
        positions.push(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
        uvs.push(column / RIM_SAMPLES, row / CURTAIN_ROWS);
        if (column < RIM_SAMPLES && row < CURTAIN_ROWS) {
          const vertex = column * VERTICES_PER_COLUMN + row, beside = vertex + VERTICES_PER_COLUMN;
          indices.push(vertex, beside, vertex + 1, vertex + 1, beside, beside + 1);
        }
      }
    }
    const curtainGeometry = this.curtainGeometry = new THREE.BufferGeometry(); // shared with the rainbow (effects/rainbow.js)
    /** Per curtain vertex: the water mask value at its rim sample. The shader cuts the curtain down to the wet stretches. */
    this.wetness = new THREE.BufferAttribute(new Float32Array((RIM_SAMPLES + 1) * VERTICES_PER_COLUMN), 1);
    curtainGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    curtainGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    curtainGeometry.setAttribute('aWet', this.wetness);
    curtainGeometry.setIndex(indices);
    const curtain = new THREE.Mesh(curtainGeometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms,
      vertexShader: FALL_SHAPE_GLSL + /* glsl */ `
        attribute float aWet; varying vec2 vUv; varying float vWet;
        void main() {
          vUv = uv; vWet = aWet;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(fallPos(position.xz, uv.y), 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec4 uFall; uniform vec2 uFall2; uniform float uTime, uIce; uniform vec3 uLight, uSky, uIcicle;
        varying vec2 vUv; varying float vWet;${NOISE}
        // value noise that wraps around the rim, so a fall across the seam at angle 0 shows no cut
        float ringNoise(vec2 p, float period) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          float x1 = mod(i.x + 1.0, period);
          return mix(mix(bgHash(i), bgHash(vec2(x1, i.y)), f.x), mix(bgHash(i + vec2(0, 1)), bgHash(vec2(x1, i.y + 1.0)), f.x), f.y);
        }
        // one row of icicles: tapered spikes of random length hanging from the lip (wraps around the rim like ringNoise)
        float icicles(float x, float v, float cells, float maxLen) {
          float f = abs(fract(x * cells) - 0.5) * 2.0; // 0 on the axis of a spike, 1 between two spikes
          float len = maxLen * (0.25 + 0.75 * bgHash(vec2(floor(x * cells), cells)));
          return smoothstep(0.0, 0.15, 1.0 - v / len - f);
        }
        void main() {
          float e = smoothstep(${WET_THRESHOLD}, 0.8, vWet); // 0 at the sides of a fall, 1 in its middle
          if (e <= 0.0) discard;
          float v = vUv.y, t = uTime * uFall.z;
          // streaks: noise stretched along the fall, two layers scrolling down at different speeds
          float n = ringNoise(vec2(vUv.x * 448.0, v * 5.0 - t * 1.6), 448.0) * 0.6
                  + ringNoise(vec2(vUv.x * 1200.0, v * 9.0 - t * 2.6), 1200.0) * 0.4;
          // the sheet thins and tears into strands on the way down, sooner at its sides
          float hole = v * (0.5 + uFall.w) + (1.0 - e) * 0.45;
          float a = smoothstep(hole - 0.15, hole + 0.15, n + 0.35) * smoothstep(0.0, 0.25, e) * smoothstep(1.0, 0.7, v);
          float foam = smoothstep(0.07, 0.0, v) + (1.0 - e) * 0.8 + smoothstep(0.55, 0.9, n) * 0.7 + v * 0.6;
          vec3 c = mix(mix(vec3(0.16, 0.5, 0.46), vec3(0.3, 0.68, 0.6), n), vec3(0.84, 0.96, 0.94), clamp(foam * uFall2.x, 0.0, 1.0));
          // winter: the sheet is replaced by a shelf of ice at the lip with two rows of icicles, shorter towards the sides of the fall
          float ice = max(icicles(vUv.x, v / e, uIcicle.z, uIcicle.x), icicles(vUv.x + 0.0017, v / e, floor(uIcicle.z * 0.57), uIcicle.x * 0.7));
          float iceA = max(ice, smoothstep(uIcicle.y, uIcicle.y * 0.5, v)) * smoothstep(0.0, 0.25, e);
          c = mix(c, mix(vec3(0.6, 0.8, 0.93), vec3(0.95, 0.98, 1.0), n * 0.5 + 0.5 * smoothstep(0.1, 0.7, ice)), uIce);
          a = mix(a, iceA, uIce);
          c = mix(c * uLight, uSky, 0.22);
          gl_FragColor = vec4(c, a * 0.92);
          ${TONE_MAPPING_TAIL}
        }`,
    }));
    curtain.frustumCulled = false;
    curtain.renderOrder = 2;
    scene.add(curtain);

    // --- droplets and mist: static points, re-homed to the wet stretches on every scan.
    // position = (lip x, 1 when in use, lip z); aSeed = three randoms, w: 0 droplet / 1 mist
    const seeds = new Float32Array(DROPLETS * 4);
    for (let i = 0; i < DROPLETS; i++) seeds.set([Math.random(), Math.random(), Math.random(), i % 10 < 3 ? 1 : 0], i * 4);
    const dropletGeometry = new THREE.BufferGeometry();
    this.dropletHomes = new THREE.BufferAttribute(new Float32Array(DROPLETS * 3), 3);
    dropletGeometry.setAttribute('position', this.dropletHomes);
    dropletGeometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    const droplets = new THREE.Points(dropletGeometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms,
      vertexShader: FALL_SHAPE_GLSL + /* glsl */ `
        uniform float uScale; uniform vec3 uLight, uSky; attribute vec4 aSeed; varying vec4 vC;
        void main() {
          float ph = fract(uTime * uFall.z * (0.3 + 0.3 * aSeed.x) + aSeed.y * 7.0); // life of this particle, 0..1
          vec2 lip = position.xz, o = normalize(lip);
          vec3 p; float size, alpha;
          if (aSeed.w > 0.5) { // mist: soft puffs born on the lower sheet, swelling and drifting with the wind
            p = fallPos(lip, 0.45 + 0.55 * aSeed.z);
            p.xz += (o * 0.5 + uWindDir * uWind * 1.4) * ph;
            p.y -= ph * 0.7;
            size = 0.7 + 1.8 * ph;
            alpha = sin(ph * 3.1416) * 0.2 * uFall2.y;
            vC.rgb = mix(vec3(0.9, 0.97, 1.0) * uLight, uSky, 0.35);
          } else { // droplet: rides the sheet, thrown a little further out and sideways
            p = fallPos(lip, ph);
            p.xz += o * ph * (0.1 + 0.5 * aSeed.z) + vec2(-o.y, o.x) * (aSeed.x - 0.5) * 0.5 * ph;
            size = 0.05 + 0.07 * aSeed.z;
            alpha = smoothstep(0.0, 0.08, ph) * smoothstep(1.0, 0.6, ph) * 0.85;
            vC.rgb = mix(vec3(0.9, 1.0, 1.0) * uLight, uSky, 0.2);
          }
          vC.a = alpha * position.y * (1.0 - uIce); // no spray from a frozen fall
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = position.y * size * uScale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec4 vC;
        void main() {
          gl_FragColor = vec4(vC.rgb, vC.a * smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)));
          ${TONE_MAPPING_TAIL}
        }`,
    }));
    droplets.frustumCulled = false;
    droplets.renderOrder = 3;
    scene.add(droplets);
  }

  /** Read the water mask along the rim and rebuild the falls from it. */
  scan() {
    const { island, lip } = this, wetness = new Float32Array(RIM_SAMPLES), wetSamples = [];
    for (let i = 0; i < RIM_SAMPLES; i++) {
      const inset = 1 - MASK_INSET / Math.hypot(lip[i].x, lip[i].z);
      wetness[i] = island.water.sample(lip[i].x * inset, lip[i].z * inset);
      if (wetness[i] > WET_THRESHOLD) wetSamples.push(i);
    }
    for (let column = 0; column <= RIM_SAMPLES; column++) {
      this.wetness.array.fill(wetness[column % RIM_SAMPLES], column * VERTICES_PER_COLUMN, (column + 1) * VERTICES_PER_COLUMN);
    }
    this.wetness.needsUpdate = true;

    // a fall starts wherever a wet sample follows a dry one; water all the way round is one fall
    this.count = wetSamples.filter((i) => wetness[(i + RIM_SAMPLES - 1) % RIM_SAMPLES] <= WET_THRESHOLD).length || +(wetSamples.length > 0);
    this.width = wetSamples.length * (Math.PI * 2 / RIM_SAMPLES) * edgeRadius(0); // shortcut: nominal radius, exact arc length is not needed

    // droplets: more of them for wider falls, each homed at a random spot on a wet stretch of the rim
    const inUse = Math.min(DROPLETS, Math.ceil(this.width * 110)), homes = this.dropletHomes.array;
    for (let i = 0; i < DROPLETS; i++) {
      const sample = wetSamples.length && i < inUse ? wetSamples[(Math.random() * wetSamples.length) | 0] : -1;
      if (sample < 0) { homes[i * 3 + 1] = 0; continue; }
      const from = lip[sample], to = lip[sample + 1], along = Math.random();
      homes.set([from.x + (to.x - from.x) * along, 1, from.z + (to.z - from.z) * along], i * 3);
    }
    this.dropletHomes.needsUpdate = true;

    // part the rim boulders and the grass fringe where water leaves the island
    for (const decoration of island.rim) {
      const dry = wetness[Math.round(decoration.angle / (Math.PI * 2) * RIM_SAMPLES) % RIM_SAMPLES] < 0.6;
      if (dry && !decoration.item.pool) decoration.pool.add(decoration.item, false);
      else if (!dry && decoration.item.pool) decoration.pool.remove(decoration.item);
    }
  }

  /** Per frame: rescans only when the water mask changed, at most every few frames. */
  update() {
    this.flowClock.value += (sharedUniforms.uTime.value - this.lastTime) * (1 - sharedUniforms.uIce.value);
    this.lastTime = sharedUniforms.uTime.value;
    this.uniforms.uFall.value.set(FALL.height, FALL.reach, FALL.speed, FALL.breakup);
    this.uniforms.uFall2.value.set(FALL.foam, FALL.mist);
    // world units -> v, the shader's 0..1 position down the fall (height falls with v squared);
    // a whole number of icicles keeps the pattern seamless around the rim
    const toV = (/** @type {number} */ length) => Math.min(0.95, Math.sqrt(length / FALL.height));
    this.uniforms.uIcicle.value.set(toV(ICE.length), toV(Math.max(ICE.shelf, 0.01)), Math.round(2 * Math.PI * edgeRadius(0) / ICE.thickness));
    this.framesUntilRescan = Math.max(0, this.framesUntilRescan - 1);
    const waterVersion = this.island.water.texture.version;
    if (waterVersion === this.scannedWaterVersion || this.framesUntilRescan) return;
    this.scannedWaterVersion = waterVersion;
    this.framesUntilRescan = RESCAN_EVERY_FRAMES;
    this.scan();
  }
}

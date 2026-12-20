// Waterfalls: where painted water reaches the island rim it spills over the edge.
// One curtain mesh hangs around the whole rim and is cut down to the wet stretches by a
// per-vertex wetness value; one point cloud adds droplets and mist. Both animate on the GPU:
// the CPU only rescans the rim when the water mask changes.
import * as THREE from 'three';
import { FALL, ICE } from '../../config/tuning.js';
import { U } from '../garden/foliageMaterial.js';
import { NOISE, TONE_MAPPING_TAIL as TAIL } from '../shaderChunks.js';
import { edgeR } from '../island/outline.js';

const N = 256, ROWS = 12;   // rim samples, curtain rows
const N_DROPS = 700;        // droplets + mist puffs shared by all falls
const INSET = 0.12;         // the mask is read this far inside the rim
const WET = 0.46;           // same threshold as the pond shader

const HEAD = /* glsl */ `
uniform vec4 uFall; uniform vec2 uFall2, uWindDir; uniform float uWind, uTime, uIce;
// Point on a falling sheet: v = 0 at the lip, 1 at the bottom. Out is linear and down is
// quadratic in v, so anything moving through v at constant speed accelerates like falling water.
vec3 fallPos(vec2 lip, float v) {
  // frozen (uIce = 1): ice hangs almost straight down and ignores the wind
  vec2 p = lip + normalize(lip) * (uFall.y * v * (1.0 - 0.75 * uIce)) + uWindDir * (uWind * 0.3 * v * v * (1.0 - uIce));
  return vec3(p.x, 0.03 - uFall.x * v * v, p.y);
}`;

export class Waterfalls {
  /** scale: the shared point-size uniform of Fx (device pixels per world unit at distance 1). */
  constructor(scene, island, scale) {
    this.island = island;
    this.width = 0;  // total width of all falls in world units (drives the sound)
    this.count = 0;  // number of separate falls
    this.seen = -1;  // water mask texture version at the last scan
    this.cool = 0;
    const wu = island.waterMat.uniforms; // day / night and weather tint come from the pond
    this.flow = { value: 0 }; // the falls' own clock: it stops when the water freezes, so the sheet stands still as ice
    this.last = U.uTime.value;
    const uniforms = { uIce: U.uIce, uTime: this.flow, uWind: U.uWind, uWindDir: U.uWindDir, uLight: wu.uLight, uSky: wu.uSky,
      uFall: { value: new THREE.Vector4() }, uFall2: { value: new THREE.Vector2() }, uScale: scale,
      uIcicle: { value: new THREE.Vector3() } }; // longest icicle and shelf height (both in v), spikes around the rim
    this.uniforms = uniforms;

    // --- curtain: a strip of N columns around the rim, shaped in the vertex shader
    const pos = [], uv = [], idx = [], W = ROWS + 1;
    this.lip = [];
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2, r = edgeR(a);
      this.lip.push({ a, x: Math.cos(a) * r, z: Math.sin(a) * r });
      for (let k = 0; k <= ROWS; k++) {
        pos.push(Math.cos(a) * r, 0, Math.sin(a) * r);
        uv.push(i / N, k / ROWS);
        if (i < N && k < ROWS) { const p = i * W + k; idx.push(p, p + W, p + 1, p + 1, p + W, p + W + 1); }
      }
    }
    const g = new THREE.BufferGeometry();
    this.wet = new THREE.BufferAttribute(new Float32Array((N + 1) * W), 1);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aWet', this.wet);
    g.setIndex(idx);
    const sheet = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms,
      vertexShader: HEAD + /* glsl */ `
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
          float e = smoothstep(${WET}, 0.8, vWet); // 0 at the sides of a fall, 1 in its middle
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
          ${TAIL}
        }`,
    }));
    sheet.frustumCulled = false;
    sheet.renderOrder = 2;
    scene.add(sheet);

    // --- droplets and mist: static points, re-homed to the wet stretches on every scan.
    // position = (lip x, 1 when in use, lip z); aSeed = three randoms, w: 0 droplet / 1 mist
    const seed = new Float32Array(N_DROPS * 4);
    for (let i = 0; i < N_DROPS; i++) seed.set([Math.random(), Math.random(), Math.random(), i % 10 < 3 ? 1 : 0], i * 4);
    const pg = new THREE.BufferGeometry();
    this.home = new THREE.BufferAttribute(new Float32Array(N_DROPS * 3), 3);
    pg.setAttribute('position', this.home);
    pg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    const drops = new THREE.Points(pg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms,
      vertexShader: HEAD + /* glsl */ `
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
          ${TAIL}
        }`,
    }));
    drops.frustumCulled = false;
    drops.renderOrder = 3;
    scene.add(drops);
  }

  /** Read the water mask along the rim and rebuild the falls from it. */
  scan() {
    const { island, lip } = this, W = ROWS + 1, m = new Float32Array(N), wet = [];
    for (let i = 0; i < N; i++) {
      const k = 1 - INSET / Math.hypot(lip[i].x, lip[i].z);
      m[i] = island.water.sample(lip[i].x * k, lip[i].z * k);
      if (m[i] > WET) wet.push(i);
    }
    for (let i = 0; i <= N; i++) this.wet.array.fill(m[i % N], i * W, i * W + W);
    this.wet.needsUpdate = true;

    this.count = wet.filter((i) => m[(i + N - 1) % N] <= WET).length || +(wet.length > 0);
    this.width = wet.length * (Math.PI * 2 / N) * edgeR(0); // shortcut: nominal radius, exact arc length is not needed

    // droplets: more of them for wider falls, each homed at a random wet rim sample
    const on = Math.min(N_DROPS, Math.ceil(this.width * 110)), h = this.home.array;
    for (let i = 0; i < N_DROPS; i++) {
      const j = wet.length && i < on ? wet[(Math.random() * wet.length) | 0] : -1;
      if (j < 0) { h[i * 3 + 1] = 0; continue; }
      const a = lip[j], b = lip[j + 1], t = Math.random();
      h.set([a.x + (b.x - a.x) * t, 1, a.z + (b.z - a.z) * t], i * 3);
    }
    this.home.needsUpdate = true;

    // part the rim boulders and the grass fringe where water leaves the island
    for (const r of island.rim) {
      const dry = m[Math.round(r.a / (Math.PI * 2) * N) % N] < 0.6;
      if (dry && !r.it._pool) r.pool.add(r.it, false);
      else if (!dry && r.it._pool) r.pool.remove(r.it);
    }
  }

  /** Call every frame: rescans only when the water mask changed, at most every 6th frame. */
  update() {
    this.flow.value += (U.uTime.value - this.last) * (1 - U.uIce.value);
    this.last = U.uTime.value;
    this.uniforms.uFall.value.set(FALL.height, FALL.reach, FALL.speed, FALL.breakup);
    this.uniforms.uFall2.value.set(FALL.foam, FALL.mist);
    // world units -> v (height falls with v squared); a whole number of spikes keeps the pattern seamless around the rim
    const toV = (len) => Math.min(0.95, Math.sqrt(len / FALL.height));
    this.uniforms.uIcicle.value.set(toV(ICE.length), toV(Math.max(ICE.shelf, 0.01)), Math.round(2 * Math.PI * edgeR(0) / ICE.thickness));
    this.cool = Math.max(0, this.cool - 1);
    const v = this.island.water.texture.version;
    if (v === this.seen || this.cool) return;
    this.seen = v;
    this.cool = 6;
    this.scan();
  }
}

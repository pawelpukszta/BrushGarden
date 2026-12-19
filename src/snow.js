// Snowdrifts: in winter (uIce) a sheet of snow swells over the island, shaped by one height field.
//  - free drifts: a fixed handful of wide, lumpy mounds on open ground;
//  - blown drifts: one against every tree, bush and rock, short on the windward side with a long tail
//    downwind, deep enough at the obstacle to bury its foot. The tails turn with the wind slider.
// All drifts are summed into a single 128 x 128 height map on the CPU, so neighbours melt into one
// surface with a smooth saddle between their crests instead of intersecting. The map displaces one
// polar grid whose outer ring is the island outline, so the snow ends exactly at the rim.
// Purely visual: painting still hits the flat island top. The map is rebuilt only in winter, when the
// garden or the wind direction changes.
import * as THREE from 'three';
import { MASK_HALF, MODELS } from './config.js';
import { U } from './materials.js';
import { NOISE, edgeR } from './island.js';

const RES = 128, CELL = (2 * MASK_HALF) / RES;
const SEG = 160, RINGS = 56; // grid over the island top
const FREE = 20, MAX = 220;  // shortcut: at most 200 obstacles get a drift, raise MAX if big gardens look bare
const H_MAX = 0.75;          // overlapping drifts saturate softly towards this height
// drift radius and height per unit of item scale
const SIZE = { tree: [0.95, 0.36], rock: [0.7, 0.26], plant: [0.65, 0.22] };

export class Snowdrifts {
  constructor(scene, island, garden) {
    this.garden = garden;
    this.seen = -1; // garden version at the last rebuild
    this.wind = new THREE.Vector2(9, 9); // wind direction at the last rebuild
    this.cool = 0;
    this.warm = 2; // drawn (empty) for the first frames so its shader compiles behind the intro, not on the first winter
    this.sum = new Float32Array(RES * RES);
    this.map = new THREE.DataTexture(new Uint16Array(RES * RES), RES, RES, THREE.RedFormat, THREE.HalfFloatType);
    this.map.magFilter = this.map.minFilter = THREE.LinearFilter;

    const h = (i, k) => Math.abs(Math.sin(i * k) * 43758.5453) % 1; // fixed pseudo-random layout
    this.free = Array.from({ length: FREE }, (_, i) => {
      const a = i * 2.39996, r = edgeR(a) * 0.8 * Math.sqrt(h(i + 1, 9.3));
      return [Math.cos(a) * r, Math.sin(a) * r, 1.3 + 1.1 * h(i + 1, 2.3), 0.16 + 0.14 * h(i + 1, 6.1), 0, h(i + 1, 4.4)];
    });

    // polar grid: ring 0 is the centre, the last ring is the island outline; uv.y = 0..1 from centre to rim
    const pos = [], uv = [], idx = [], W = SEG + 1;
    for (let k = 0; k <= RINGS; k++) {
      for (let i = 0; i <= SEG; i++) {
        const a = (i / SEG) * Math.PI * 2, r = edgeR(a) * (k / RINGS);
        pos.push(Math.cos(a) * r, 0, Math.sin(a) * r);
        uv.push(i / SEG, k / RINGS);
        if (k < RINGS && i < SEG) { const p = k * W + i; idx.push(p, p + W + 1, p + W, p, p + 1, p + W + 1); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();

    const mat = new THREE.MeshLambertMaterial({ transparent: true }); // transparent: thin edges fade out, see below
    mat.color.setRGB(0.89, 0.92, 1.0); // linear, matching the ground's snow cover in island.js so sheet and ground read as one surface
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uDrift: { value: this.map }, uWater: { value: island.water.texture }, uTrack: U.uTrack, uIce: U.uIce, uSnowLook: U.uSnowLook });
      s.vertexShader = /* glsl */ `
        uniform sampler2D uDrift, uWater, uTrack; uniform float uIce; uniform vec2 uSnowLook;
        varying float vDriftH;${NOISE}
        float driftH(vec2 w) { return texture2D(uDrift, w / ${(2 * MASK_HALF).toFixed(1)} + 0.5).r; }
      ` + s.vertexShader.replace('#include <beginnormal_vertex>', /* glsl */ `
        vec2 dW = position.xz, dUv = dW / ${(2 * MASK_HALF).toFixed(1)} + 0.5;
        // grows with winter; no snow sheet on water or ice; the pointer track carves a groove; it thins out
        // to nothing at the rim; a little noise keeps the crests uneven
        float dGrow = uIce * uSnowLook.y * (1.0 - smoothstep(0.2, 0.45, texture2D(uWater, dUv).r)) * (1.0 - 0.7 * texture2D(uTrack, dUv).r)
                    * smoothstep(1.0, 0.9, uv.y) * (0.8 + 0.4 * bgNoise(dW * 1.7));
        vDriftH = driftH(dW) * dGrow;
        vec3 objectNormal = normalize(vec3((driftH(dW - vec2(0.25, 0.0)) - driftH(dW + vec2(0.25, 0.0))) * dGrow, 0.5,
                                           (driftH(dW - vec2(0.0, 0.25)) - driftH(dW + vec2(0.0, 0.25))) * dGrow));`)
        // sunk a hair so the sheet never z-fights with the ground where it is thin
        .replace('#include <begin_vertex>', 'vec3 transformed = vec3(dW.x, vDriftH - 0.01, dW.y);');
      // where there is no drift the sheet is not drawn at all (the ground, with its own snow and tracks, shows),
      // and a thin sheet fades in instead of starting at a hard line: no outline around a drift, and no
      // jagged cut where the pointer track or the eraser has pressed it down
      s.fragmentShader = 'varying float vDriftH;\n' + s.fragmentShader
        .replace('void main() {', 'void main() {\n  if (vDriftH < 0.003) discard;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.a *= smoothstep(0.0, 0.08, vDriftH);');
    };
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** Add one drift to the height sum. kind 1 = blown: stretched along the wind (wx, wz). */
  stamp(x, z, R, H, kind, seed, wx, wz) {
    const reach = R * (kind ? 2.9 : 1.3), sum = this.sum;
    const i0 = Math.max(0, Math.floor((x - reach + MASK_HALF) / CELL)), i1 = Math.min(RES - 1, Math.ceil((x + reach + MASK_HALF) / CELL));
    const j0 = Math.max(0, Math.floor((z - reach + MASK_HALF) / CELL)), j1 = Math.min(RES - 1, Math.ceil((z + reach + MASK_HALF) / CELL));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const px = (i + 0.5) * CELL - MASK_HALF, pz = (j + 0.5) * CELL - MASK_HALF, dx = px - x, dz = pz - z;
        const along = dx * wx + dz * wz, across = dz * wx - dx * wz;
        // blown drifts: short on the windward side of the obstacle, a long tail downwind
        let r = Math.hypot(kind ? along / (along > 0 ? 2.2 : 0.7) : along, across) / R;
        r *= 1 + 0.22 * Math.sin(px * 1.9 + seed * 40) * Math.sin(pz * 1.7 + seed * 17); // wobbly outline
        if (r >= 1) continue;
        const b = 1 - r * r * (3 - 2 * r); // zero slope at the crest and at the foot
        sum[j * RES + i] += H * b * b;
      }
    }
  }

  /** Rebuild the height map: the free drifts plus one blown drift per tree, bush and rock. */
  rebuild() {
    const { x: wx, y: wz } = U.uWindDir.value;
    this.sum.fill(0);
    for (const f of this.free) this.stamp(...f, wx, wz);
    let n = FREE;
    for (const name in this.garden.pools) {
      const def = MODELS[name], size = (def.cat !== 'plant' || def.shadow) && SIZE[def.cat]; // small plants get none
      if (!size) continue;
      for (const it of this.garden.pools[name].items) {
        if (n >= MAX) break;
        n++;
        this.stamp(it.x, it.z, size[0] * it.sx, size[1] * it.sx, 1, Math.abs(it.x * 12.9898 + it.z * 78.233) % 1, wx, wz);
      }
    }
    const d = this.map.image.data;
    for (let i = 0; i < d.length; i++) d[i] = THREE.DataUtils.toHalfFloat(H_MAX * (1 - Math.exp(-this.sum[i] / H_MAX)));
    this.map.needsUpdate = true;
  }

  /** Call every frame: hidden outside winter; rebuilt when the garden or the wind changed, at most every 10th frame. */
  update() {
    this.mesh.visible = U.uIce.value > 0.01 || this.warm-- > 0;
    this.cool = Math.max(0, this.cool - 1);
    const w = U.uWindDir.value;
    if (!this.mesh.visible || this.cool || (this.garden.version === this.seen && this.wind.distanceTo(w) < 0.02)) return;
    this.seen = this.garden.version;
    this.wind.copy(w);
    this.cool = 10;
    this.rebuild();
  }
}

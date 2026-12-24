// Snowdrifts: in winter (uIce) a sheet of snow swells over the island, shaped by one height field.
//  - free drifts: a fixed handful of wide, lumpy mounds on open ground;
//  - blown drifts: one against every tree, bush and rock, short on the windward side with a long tail
//    downwind, deep enough at the obstacle to bury its foot. The tails turn with the wind slider.
// All drifts are summed into a single 128 x 128 height map on the CPU, so neighbours melt into one
// surface with a smooth saddle between their crests instead of intersecting. The map displaces one
// polar grid whose outer ring is the island outline, so the snow ends exactly at the rim.
// Purely visual: painting hits the ground under the snow. The map is rebuilt only in winter, when the
// garden or the wind direction changes.
import * as THREE from 'three';
import { MASK_HALF, ISLAND_SCALE } from '../../config/island.js';
import { MODELS } from '../../config/models.js';
import { sharedUniforms } from '../garden/foliageMaterial.js';
import { NOISE } from '../shaderChunks.js';
import { edgeRadius, polarGrid } from '../island/outline.js';

const GRID = 128, CELL = (2 * MASK_HALF) / GRID; // cells per side of the height map, and the size of one in world units
const OPEN_GROUND_DRIFTS = Math.round(20 * ISLAND_SCALE * ISLAND_SCALE);
const MAX_DRIFTS = OPEN_GROUND_DRIFTS + 200; // shortcut: at most 200 obstacles get a drift, raise this if big gardens look bare
const MAX_HEIGHT = 0.75;          // overlapping drifts saturate softly towards this height
const REBUILD_EVERY_FRAMES = 10;
// radius and height of the drift blown against a model of each category, per unit of the item's scale
/** @type {Partial<Record<import('../../types').ModelCategory, number[]>>} */
const BLOWN_DRIFT_SIZE = { tree: [0.95, 0.36], rock: [0.7, 0.26], plant: [0.65, 0.22] };
/** A fixed pseudo-random number, 0..1, so the open-ground drifts lie in the same places every time. */
const fixedRandom = (/** @type {number} */ index, /** @type {number} */ salt) => Math.abs(Math.sin(index * salt) * 43758.5453) % 1;

export class Snowdrifts {
  /** @param {THREE.Scene} scene @param {import('../island/island.js').Island} island @param {import('../garden/garden.js').Garden} garden */
  constructor(scene, island, garden) {
    this.garden = garden;
    this.builtForGardenVersion = -1;
    this.builtForWind = new THREE.Vector2(9, 9); // wind direction at the last rebuild (9, 9: never yet)
    this.framesUntilRebuild = 0;
    this.warmUpFrames = 2; // drawn (empty) for the first frames so its shader compiles behind the intro, not on the first winter
    this.heightSum = new Float32Array(GRID * GRID); // all drifts added up, before the soft limit
    this.heightMap = new THREE.DataTexture(new Uint16Array(GRID * GRID), GRID, GRID, THREE.RedFormat, THREE.HalfFloatType);
    this.heightMap.magFilter = this.heightMap.minFilter = THREE.LinearFilter;

    /** The drifts on open ground: { x, z, radius, height, seed }. */
    this.openGroundDrifts = Array.from({ length: OPEN_GROUND_DRIFTS }, (_, i) => {
      const angle = i * 2.39996, distance = edgeRadius(angle) * 0.8 * Math.sqrt(fixedRandom(i + 1, 9.3));
      return { x: Math.cos(angle) * distance, z: Math.sin(angle) * distance, radius: 1.3 + 1.1 * fixedRandom(i + 1, 2.3), height: 0.16 + 0.14 * fixedRandom(i + 1, 6.1), seed: fixedRandom(i + 1, 4.4) };
    });

    const geometry = polarGrid(); // the same grid as the ground, so the sheet follows the terrain point for point

    const material = new THREE.MeshLambertMaterial({ transparent: true }); // transparent: thin edges fade out, see below
    material.color.setRGB(0.89, 0.92, 1.0); // linear, matching the ground's snow cover in island/island.js so sheet and ground read as one surface
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uDrift: { value: this.heightMap }, uHeight: { value: island.terrain.heightMap }, uWater: { value: island.water.texture },
        uTrack: sharedUniforms.uTrack, uIce: sharedUniforms.uIce, uSnowLook: sharedUniforms.uSnowLook });
      shader.vertexShader = /* glsl */ `
        uniform sampler2D uDrift, uHeight, uWater, uTrack; uniform float uIce; uniform vec2 uSnowLook;
        varying float vDriftH;${NOISE}
        float driftH(vec2 w) { return texture2D(uDrift, w / ${(2 * MASK_HALF).toFixed(1)} + 0.5).r; }
      ` + shader.vertexShader.replace('#include <beginnormal_vertex>', /* glsl */ `
        vec2 dW = position.xz, dUv = dW / ${(2 * MASK_HALF).toFixed(1)} + 0.5;
        // grows with winter; no snow sheet on water or ice; the pointer track carves a groove; it thins out
        // to nothing at the rim; a little noise keeps the crests uneven
        float dGrow = uIce * uSnowLook.y * (1.0 - smoothstep(0.2, 0.45, texture2D(uWater, dUv).r)) * (1.0 - 0.7 * texture2D(uTrack, dUv).r)
                    * smoothstep(1.0, 0.9, uv.y) * (0.8 + 0.4 * bgNoise(dW * 1.7));
        vDriftH = driftH(dW) * dGrow;
        vec3 objectNormal = normalize(vec3((driftH(dW - vec2(0.25, 0.0)) - driftH(dW + vec2(0.25, 0.0))) * dGrow, 0.5,
                                           (driftH(dW - vec2(0.0, 0.25)) - driftH(dW + vec2(0.0, 0.25))) * dGrow));`)
        // sunk a hair so the sheet never z-fights with the ground where it is thin
        .replace('#include <begin_vertex>', 'vec3 transformed = vec3(dW.x, vDriftH - 0.01 + texture2D(uHeight, dUv).r, dW.y);');
      // where there is no drift the sheet is not drawn at all (the ground, with its own snow and tracks, shows),
      // and a thin sheet fades in instead of starting at a hard line: no outline around a drift, and no
      // jagged cut where the pointer track or the eraser has pressed it down
      shader.fragmentShader = 'varying float vDriftH;\n' + shader.fragmentShader
        .replace('void main() {', 'void main() {\n  if (vDriftH < 0.003) discard;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.a *= smoothstep(0.0, 0.08, vDriftH);');
    };
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** Add one drift to the height sum. blown: stretched along the wind (windX, windZ) instead of round. @param {number} x @param {number} z @param {number} radius @param {number} height @param {boolean} blown @param {number} seed @param {number} windX @param {number} windZ */
  addDrift(x, z, radius, height, blown, seed, windX, windZ) {
    const reach = radius * (blown ? 2.9 : 1.3), heightSum = this.heightSum;
    const firstCell = (/** @type {number} */ centre) => Math.max(0, Math.floor((centre - reach + MASK_HALF) / CELL)), lastCell = (/** @type {number} */ centre) => Math.min(GRID - 1, Math.ceil((centre + reach + MASK_HALF) / CELL));
    for (let row = firstCell(z); row <= lastCell(z); row++) {
      for (let column = firstCell(x); column <= lastCell(x); column++) {
        const cellX = (column + 0.5) * CELL - MASK_HALF, cellZ = (row + 0.5) * CELL - MASK_HALF, dx = cellX - x, dz = cellZ - z;
        const along = dx * windX + dz * windZ, across = dz * windX - dx * windZ;
        // blown drifts: short on the windward side of the obstacle, a long tail downwind
        let distance = Math.hypot(blown ? along / (along > 0 ? 2.2 : 0.7) : along, across) / radius; // 0 at the crest, 1 at the foot
        distance *= 1 + 0.22 * Math.sin(cellX * 1.9 + seed * 40) * Math.sin(cellZ * 1.7 + seed * 17); // wobbly outline
        if (distance >= 1) continue;
        const profile = 1 - distance * distance * (3 - 2 * distance); // zero slope at the crest and at the foot
        heightSum[row * GRID + column] += height * profile * profile;
      }
    }
  }

  /** Rebuild the height map: the open-ground drifts plus one blown drift per tree, bush and rock. */
  rebuild() {
    const { x: windX, y: windZ } = sharedUniforms.uWindDir.value;
    this.heightSum.fill(0);
    for (const drift of this.openGroundDrifts) this.addDrift(drift.x, drift.z, drift.radius, drift.height, false, drift.seed, windX, windZ);
    let driftCount = OPEN_GROUND_DRIFTS;
    for (const modelName in this.garden.pools) {
      const definition = MODELS[modelName];
      const size = (definition.category !== 'plant' || definition.shadow) && BLOWN_DRIFT_SIZE[definition.category]; // small plants get none
      if (!size) continue;
      for (const item of this.garden.pools[modelName].items) {
        if (driftCount >= MAX_DRIFTS) break;
        driftCount++;
        this.addDrift(item.x, item.z, size[0] * item.scale, size[1] * item.scale, true, Math.abs(item.x * 12.9898 + item.z * 78.233) % 1, windX, windZ);
      }
    }
    const texels = /** @type {Uint16Array} */ (this.heightMap.image.data);
    for (let i = 0; i < texels.length; i++) texels[i] = THREE.DataUtils.toHalfFloat(MAX_HEIGHT * (1 - Math.exp(-this.heightSum[i] / MAX_HEIGHT)));
    this.heightMap.needsUpdate = true;
  }

  /** Per frame: hidden outside winter; rebuilt when the garden or the wind changed, at most every few frames. */
  update() {
    this.mesh.visible = sharedUniforms.uIce.value > 0.01 || this.warmUpFrames-- > 0;
    this.framesUntilRebuild = Math.max(0, this.framesUntilRebuild - 1);
    const wind = sharedUniforms.uWindDir.value;
    if (!this.mesh.visible || this.framesUntilRebuild || (this.garden.version === this.builtForGardenVersion && this.builtForWind.distanceTo(wind) < 0.02)) return;
    this.builtForGardenVersion = this.garden.version;
    this.builtForWind.copy(wind);
    this.framesUntilRebuild = REBUILD_EVERY_FRAMES;
    this.rebuild();
  }
}

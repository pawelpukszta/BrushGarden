// Petals in the air: when the wind blows hard in spring, flowers let go of petals that tumble off downwind, and in any
// season flowers in bloom lose a few under the sweeping cursor.
// The third rule of the living island (GDD D28). The petals are the pack's own petal models (the author: flying dots
// and squares do not look like petals), tinted like the flower each one leaves. They fly in the vertex shader; the CPU
// only writes when a petal comes off. Kept light on purpose: the author found fallen petals "too much".
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MODEL_SCALE } from '../../config/island.js';
import { MODELS } from '../../config/models.js';
import { SEASON, WEATHER_TYPE } from '../../config/tools.js';
import { PETAL } from '../../config/tuning.js';
import { environment } from '../../core/state.js';
import { randomBetween } from '../../core/random.js';
import { sharedUniforms, gustAt } from '../garden/foliageMaterial.js';
import { itemColour } from '../garden/instancePool.js';
import { models } from '../garden/modelLoader.js';

const SHAPES = ['Petal_1', 'Petal_3', 'Petal_5']; // three of the pack's five petals: enough that no two neighbours match
const PER_SHAPE = 96;      // a ring buffer per shape: the oldest petal is overwritten
const MAX_PER_UPDATE = 14; // a long frame must not use up the ring buffers in one go; also the most a gust can free at once
const TRIES = 6;           // flowers looked at for each petal before giving up until the next frame
const FULL_WIND = 2;       // the top of the Wind slider: the full amount of petals
const FIRST_SHARE = 0.15;  // share of the full amount at the wind that frees the first petals; it grows evenly from there

export class WindPetals {
  /** @param {THREE.Scene} scene @param {import('../garden/garden.js').Garden} garden */
  constructor(scene, garden) {
    this.garden = garden;
    this.due = 0;     // petals owed to the wind: the same number per second whatever the frame rate
    this.stirDue = 0; // petals owed to the cursor
    this.emitted = 0; // petals let go so far
    this.lastEmit = -Infinity;
    /** The wind's strength at a spot, 0..1. A field so that the smoke test can still the gusts. */
    this.gustAt = gustAt;
    /** One instanced mesh per petal shape; empty until the models have loaded. @type {THREE.InstancedMesh[]} */
    this.meshes = [];
    this.look = { value: new THREE.Vector2() }; // size, gravity
    const loader = new GLTFLoader();
    Promise.all(SHAPES.map((name) => loader.loadAsync(`assets/models/${name}.glb`))).then((files) => {
      for (const file of files) {
        /** @type {THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | undefined} */
        let source;
        file.scene.traverse((node) => { if (/** @type {THREE.Mesh} */ (node).isMesh) source = /** @type {any} */ (node); });
        if (source) this.meshes.push(this.petalMesh(scene, source));
      }
    }).catch((error) => console.warn('Petal models did not load: no petals in the wind', error));
  }

  /** @param {THREE.Scene} scene @param {THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>} source a petal of the pack */
  petalMesh(scene, source) {
    const geometry = source.geometry.center().scale(MODEL_SCALE, MODEL_SCALE, MODEL_SCALE);
    geometry.setAttribute('aStart', new THREE.InstancedBufferAttribute(new Float32Array(PER_SHAPE * 4).fill(-100), 4));  // position, birth time
    geometry.setAttribute('aFlight', new THREE.InstancedBufferAttribute(new Float32Array(PER_SHAPE * 4).fill(1), 4));    // velocity, life
    // the petals share the flowers' texture: use the copy the garden already has on the GPU, if any flower model carries it
    const shared = Object.values(models).flatMap((model) => model.parts).find((part) => part.texture?.name === source.material.map?.name)?.texture;
    const material = new THREE.MeshLambertMaterial({ map: shared ?? source.material.map, alphaTest: 0.5, side: THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uTime: sharedUniforms.uTime, uPetal: this.look });
      shader.vertexShader = /* glsl */ `
        uniform float uTime; uniform vec2 uPetal; attribute vec4 aStart, aFlight;
        vec3 petalTurn(vec3 p, float a, float b) { // tumble: about the x axis, then about the y axis
          p.yz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.yz;
          p.xz = mat2(cos(b), sin(b), -sin(b), cos(b)) * p.xz;
          return p;
        }
        ` + shader.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
        float t = uTime - aStart.w, k = t / aFlight.w, seed = fract(aStart.x * 13.7 + aStart.z * 7.1);
        float shown = t < 0.0 || k >= 1.0 ? 0.0 : smoothstep(0.0, 0.08, k) * smoothstep(1.0, 0.75, k); // grows as it comes off, shrinks away at the end
        vec3 transformed = petalTurn(position * uPetal.x * (0.7 + 0.6 * seed) * shown, t * (2.0 + 3.0 * seed) + seed * 40.0, t * (1.5 + 2.5 * fract(seed * 5.3)))
          + aStart.xyz + aFlight.xyz * t
          + vec3(sin(t * 2.0 + seed * 6.3) * 0.25, -0.5 * uPetal.y * t * t + sin(t * 3.1 + seed * 9.0) * 0.12, cos(t * 1.7 + seed * 4.1) * 0.25);`);
      // the texture gives the petal its shading, the flower it left gives the colour
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>',
        'diffuseColor.rgb = vec3(0.55 + 0.9 * dot(diffuseColor.rgb, vec3(0.333)));\n#include <color_fragment>');
    };
    const mesh = new THREE.InstancedMesh(geometry, material, PER_SHAPE);
    for (let index = 0; index < PER_SHAPE; index++) mesh.setColorAt(index, new THREE.Color(1, 1, 1)); // the matrices stay identity: the shader places the petals
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  }

  /** Petals per second the moment allows: spring, dry, a strong wind, and the more flowers the more petals. @param {import('../sky/sky.js').Sky} sky @param {number} flowers */
  rate(sky, flowers) {
    // the harder it blows, the more petals (the author's rule)
    const windy = environment.wind < PETAL.from ? 0 : THREE.MathUtils.lerp(FIRST_SHARE, 1, Math.min((environment.wind - PETAL.from) / Math.max(FULL_WIND - PETAL.from, 0.01), 1));
    const dry = sky.weather !== WEATHER_TYPE.RAIN && sky.weather !== WEATHER_TYPE.SNOW;
    return +(environment.season === SEASON.SPRING && dry) * windy * Math.min(flowers * PETAL.perFlower, PETAL.most);
  }

  /** One petal leaves a flower and flies off with the given speed along x and z. @param {string} model @param {import('../../types').GardenItem} item @param {number} velocityX @param {number} velocityZ */
  release(model, item, velocityX, velocityZ) {
    const now = sharedUniforms.uTime.value, mesh = this.meshes[this.emitted % SHAPES.length], slot = Math.floor(this.emitted++ / SHAPES.length) % PER_SHAPE;
    this.lastEmit = now;
    if (!mesh) return; // the petal models are still loading
    const start = /** @type {THREE.InstancedBufferAttribute} */ (mesh.geometry.attributes.aStart), flight = /** @type {THREE.InstancedBufferAttribute} */ (mesh.geometry.attributes.aFlight);
    start.setXYZW(slot, item.x + randomBetween(-0.15, 0.15), (item.y || 0) + models[model].height * item.scaleY * randomBetween(0.6, 1), item.z + randomBetween(-0.15, 0.15), now);
    flight.setXYZW(slot, velocityX * randomBetween(0.7, 1.3), PETAL.lift * randomBetween(0.5, 1.5), velocityZ * randomBetween(0.7, 1.3), PETAL.life * randomBetween(0.7, 1.3));
    mesh.setColorAt(slot, itemColour(item, MODELS[model]));
    start.needsUpdate = flight.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  /**
   * The cursor sweeps over the island: flowers in bloom under it lose petals, which drift off gently the way the cursor moves.
   * Any season with flowers, any wind; nothing where no flowers stand. Call once per frame while the cursor is over the island.
   * @param {number} dt @param {number} x @param {number} z where the cursor is @param {number} velocityX @param {number} velocityZ its speed (world units per second)
   */
  stir(dt, x, z, velocityX, velocityZ) {
    this.stirDue = Math.min(this.stirDue + Math.hypot(velocityX, velocityZ) * dt * PETAL.cursor, MAX_PER_UPDATE);
    if (this.stirDue < 1) return;
    /** @type {[model: string, item: import('../../types').GardenItem][]} flowers in bloom within reach (uBloom: x = late bloomers, y = the rest) */
    const inReach = [];
    for (const [model, pool] of Object.entries(this.garden.pools)) {
      if (MODELS[model].category !== 'flower' || sharedUniforms.uBloom.value[MODELS[model].late ? 'x' : 'y'] < 0.5) continue;
      for (const item of /** @type {import('../../types').GardenItem[]} */ (pool.items)) if (Math.hypot(item.x - x, item.z - z) < PETAL.reach) inReach.push([model, item]);
    }
    if (!inReach.length) { this.stirDue = 0; return; } // no flowers here: nothing saved up for the next flower bed
    // A nudge the way the cursor goes, never faster than `push` however fast the cursor flies (at half its speed the
    // petals shot off like from a sling, the author), then the breeze carries them like the leaves of the flurry.
    const nudge = Math.min(0.5, PETAL.push / Math.max(Math.hypot(velocityX, velocityZ), 1e-3)), wind = sharedUniforms.uWindDir.value, breeze = environment.wind * 0.4;
    for (; this.stirDue >= 1; this.stirDue--) this.release(...inReach[Math.floor(Math.random() * inReach.length)], velocityX * nudge + wind.x * breeze, velocityZ * nudge + wind.y * breeze);
  }

  /** Per frame. @param {number} dt @param {import('../sky/sky.js').Sky} sky */
  update(dt, sky) {
    const now = sharedUniforms.uTime.value;
    this.look.value.set(PETAL.size, PETAL.gravity);
    for (const mesh of this.meshes) mesh.visible = now - this.lastEmit < PETAL.life * 1.3; // nothing in the air: nothing drawn
    const pools = Object.entries(this.garden.pools).filter(([model, pool]) => MODELS[model].category === 'flower' && pool.items.length);
    const flowers = pools.reduce((sum, [, pool]) => sum + pool.items.length, 0), rate = this.rate(sky, flowers);
    if (!rate) { this.due = 0; return; }
    const wind = sharedUniforms.uWindDir.value, speed = environment.wind * PETAL.speed;
    for (this.due = Math.min(this.due + dt * rate, MAX_PER_UPDATE); this.due >= 1; this.due--) {
      // Petals come off in waves, where a gust front is passing (the same gusts that roll through the grass), not all
      // over the island: look at a few flowers, any of the garden with the same chance, and take the first one in a gust.
      // No flower in a gust: the petal stays owed, so the next gust that reaches flowers frees a small flurry.
      let model = '', item = /** @type {import('../../types').GardenItem | null} */ (null);
      for (let tries = 0; tries < TRIES && !item; tries++) {
        let pick = Math.floor(Math.random() * flowers), poolIndex = 0;
        while (pick >= pools[poolIndex][1].items.length) pick -= pools[poolIndex++][1].items.length;
        const candidate = /** @type {import('../../types').GardenItem} */ (pools[poolIndex][1].items[pick]);
        if (this.gustAt(candidate.x, candidate.z) >= PETAL.gusts) { item = candidate; model = pools[poolIndex][0]; }
      }
      if (!item) break;
      this.release(model, item, wind.x * speed, wind.y * speed);
    }
  }
}

// Mist over water: on a calm, cool morning (spring or autumn) a veil lies on ponds, streams and their banks, with soft
// puffs hanging over it. The veil is drawn by every surface itself (mistChunk in shaderChunks.js); this file owns the puffs.
// The second rule of the living island (GDD D28): nothing to paint, the garden and the atmosphere bring it.
// Puffs drift and breathe in the vertex shader; the CPU only writes when it looks at the water again.
import * as THREE from 'three';
import { MIST } from '../../config/tuning.js';
import { SEASON, WEATHER_TYPE } from '../../config/tools.js';
import { environment } from '../../core/state.js';
import { TONE_MAPPING_TAIL } from '../shaderChunks.js';
import { sharedUniforms } from '../garden/foliageMaterial.js';

const MAX_PUFFS = 400;       // large see-through sprites cost pixels: above this they thin out evenly
const SETTLE_SECONDS = 5;    // how often the mist looks at the water while it is forming or showing
const FORM_PER_SECOND = 0.4; // mist forms and lifts over a few seconds
const WHITE = new THREE.Color(1, 1, 1);

export class PondMist {
  /** pointScale: the shared point-size uniform of Particles. @param {THREE.Scene} scene @param {import('../island/island.js').Island} island @param {{ value: number }} pointScale */
  constructor(scene, island, pointScale) {
    this.island = island;
    /** 0 = no mist, 1 = full: eased towards what the hour, the season, the wind and the weather allow. */
    this.amount = 0;
    this.sinceSettled = Infinity;
    sharedUniforms.uMistMask.value = island.water.texture;
    this.positions = new THREE.BufferAttribute(new Float32Array(MAX_PUFFS * 3), 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.positions);
    geometry.setDrawRange(0, 0);
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: sharedUniforms.uTime, uScale: pointScale, uCol: { value: new THREE.Color(1, 1, 1) }, uLook: { value: new THREE.Vector4() }, uFlat: { value: 0.3 } },
      vertexShader: /* glsl */ `
        uniform float uTime, uScale, uFlat; uniform vec4 uLook; varying float vA, vThick; // uLook: size, opacity, height, drift
        void main() {
          float seed = fract(position.x * 3.7 + position.z * 9.1), t = uTime * (0.05 + 0.05 * seed) + seed * 40.0;
          vec3 p = position + vec3(sin(t * 1.3) * uLook.w, uLook.z * (0.5 + fract(seed * 7.3)) + sin(t * 2.1) * 0.05, cos(t) * uLook.w);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = uLook.x * (0.7 + 0.6 * fract(seed * 3.1)) * uScale / -mv.z;
          vA = uLook.y * (0.7 + 0.3 * sin(t * 3.0 + seed * 6.0));
          // a puff is a low, wide patch: round from above, a thin band on the water when the camera looks along the ground
          vThick = mix(uFlat, 1.0, abs(normalize(cameraPosition - p).y));
          vA *= sqrt(vThick); // seen from the side the puffs pile up behind one another: thinner each, the same mist
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uCol; varying float vA, vThick;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          gl_FragColor = vec4(uCol, smoothstep(0.5, 0.0, length(vec2(q.x, q.y / vThick))) * vA);
          ${TONE_MAPPING_TAIL}
        }`,
    });
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 1;
    this.points.visible = false;
    scene.add(this.points);
  }

  /** How much mist the moment allows, 0..1: a cool morning hour, still air, dry weather. */
  wanted(/** @type {import('../sky/sky.js').Sky} */ sky) {
    const cool = environment.season === SEASON.SPRING || environment.season === SEASON.AUTUMN;
    const morning = environment.time >= MIST.from && environment.time < MIST.until;
    const still = 1 - THREE.MathUtils.smoothstep(environment.wind, MIST.calm, MIST.calm + 0.3);
    return +(cool && morning && sky.weather !== WEATHER_TYPE.RAIN && sky.weather !== WEATHER_TYPE.SNOW) * still;
  }

  /** Put the puffs over the water as it is now. update() does it while mist shows; call it to see the answer at once. */
  settle() {
    this.sinceSettled = 0;
    const squares = this.island.water.paintedSquares(Math.max(MIST.spacing, 0.2)), keepEvery = Math.ceil(squares.length / MAX_PUFFS);
    let count = 0;
    for (let index = 0; index < squares.length; index += keepEvery) this.positions.setXYZ(count++, squares[index].x, 0, squares[index].z);
    this.positions.needsUpdate = true;
    this.points.geometry.setDrawRange(0, count);
  }

  /** Per frame. @param {number} dt @param {import('../sky/sky.js').Sky} sky */
  update(dt, sky) {
    const wanted = this.wanted(sky);
    this.amount += (wanted - this.amount) * (1 - Math.exp(-dt * FORM_PER_SECOND));
    this.points.visible = this.amount > 0.004;
    // the veil on the surfaces themselves (shaderChunks.js); the puffs above it are the part that hangs in the air
    sharedUniforms.uMist.value.set(this.points.visible ? MIST.surface * this.amount : 0, MIST.top, MIST.patch, MIST.reach);
    if (!this.points.visible && !wanted) return;
    if ((this.sinceSettled += dt) >= SETTLE_SECONDS) this.settle();
    this.material.uniforms.uLook.value.set(MIST.size, MIST.opacity * this.amount, MIST.height, MIST.drift);
    this.material.uniforms.uFlat.value = MIST.flat;
    this.material.uniforms.uCol.value.copy(sky.skyBottomColour).lerp(WHITE, 0.4); // close to the fog's colour: pure white glowed at dawn
    sharedUniforms.uMistCol.value.copy(this.material.uniforms.uCol.value);
  }
}

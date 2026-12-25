// The small lights of the island: the glow lights the player places and the fireflies the island grows by itself (wildFireflies.js).
// Fireflies and the orbs of glow lights are additive sprites in one point cloud; each glow light also gets one of a
// fixed pool of real point lights. The pool never changes size, so placing or erasing a light never recompiles shaders.
import * as THREE from 'three';
import { MAX_GLOW_LIGHTS, MAX_FIREFLIES } from '../../config/island.js';
import { GLOW, FIREFLY } from '../../config/tuning.js';
import { sharedUniforms } from '../garden/foliageMaterial.js';
import { wildFireflies } from './wildFireflies.js';

const ORB_HEIGHT = 0.55; // a glow light floats this far above the ground

/** A soft round dot: the texture of every firefly and orb. */
function glowSprite() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d')), gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

export class PlacedLights {
  /** @param {THREE.Scene} scene @param {THREE.WebGLRenderer} renderer @param {import('../island/island.js').Island} island @param {import('../garden/garden.js').Garden} garden */
  constructor(scene, renderer, island, garden) {
    this.island = island;
    this.garden = garden;
    this.sinceFireflies = Infinity; // seconds since the fireflies were last settled: the first frame settles them
    /** Fireflies: { x, y: height above the ground, z, size, brightness }. Never saved: settleFireflies() derives them from the garden. */
    /** @type {import('../../types').Firefly[]} */
    this.fireflies = [];
    /** Glow lights, oldest first: { x, z, size, brightness, colour }. */
    /** @type {import('../../types').GlowLight[]} */
    this.glows = [];
    /** The glow light under the cursor that the next click would place (same shape as a glow), or null. */
    /** @type {import('../../types').GlowLight | null} */
    this.preview = null;

    // --- sprites: the fireflies first, then one orb per pooled light
    const spriteCount = MAX_FIREFLIES + MAX_GLOW_LIGHTS;
    this.spritePositions = new THREE.BufferAttribute(new Float32Array(spriteCount * 3), 3);
    this.spriteData = new THREE.BufferAttribute(new Float32Array(spriteCount * 4), 4); // size, brightness, seed, 0 for a firefly or 2 + packed colour for an orb
    this.firstOrbIndex = 0;     // where the orbs start in the sprite buffers (right after the fireflies)
    this.orbsNeedUpload = false;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.spritePositions);
    geometry.setAttribute('aData', this.spriteData);
    geometry.setDrawRange(0, 0);
    this.spriteMaterial = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: sharedUniforms.uTime, uMap: { value: glowSprite() }, uGlow: { value: 1 }, uScale: { value: 500 }, uFly: sharedUniforms.uFly },
      vertexShader: /* glsl */ `
        uniform float uTime, uScale; uniform vec2 uFly; attribute vec4 aData; varying float vB; varying vec3 vC;
        void main() {
          vec3 p = position; float t = uTime * (0.5 + aData.z) + aData.z * 60.0;
          float orb = step(1.5, aData.w); // glow orbs stay put, fireflies wander
          p += (1.0 - orb) * vec3(sin(t) * 0.45, sin(t * 1.7) * 0.25, cos(t * 0.9) * 0.45);
          vB = aData.y * mix((0.55 + 0.45 * sin(t * 2.3)) * uFly.y, 0.9 + 0.1 * sin(t * 5.0), orb); // fireflies hide out of season and in bad weather
          vC = orb > 0.5 ? vec3(fract(aData.w), fract(aData.w * 16.0), fract(aData.w * 256.0)) * 1.07 : vec3(1.0, 0.86, 0.42);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = aData.x * uScale * 0.32 / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; uniform float uGlow; varying float vB; varying vec3 vC;
        void main() {
          float a = texture2D(uMap, gl_PointCoord).a;
          gl_FragColor = vec4(mix(vC, vec3(1.0), a * a * 0.7) * a * vB * uGlow * 1.8, 1.0); // > 1 so bloom picks it up
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.sprites = new THREE.Points(geometry, this.spriteMaterial);
    this.sprites.frustumCulled = false;
    this.sprites.renderOrder = 2;
    scene.add(this.sprites);

    /**
     * The pooled point lights. userData of each: assigned = the glow it should show, shown = the glow it shows now,
     * fade = 0..1, brightness and size = those of the glow shown (kept so the light can fade out after its glow is gone).
     */
    this.pointLights = Array.from({ length: MAX_GLOW_LIGHTS }, () => {
      const light = new THREE.PointLight(0xffffff, 0, 6, 1.6);
      Object.assign(light.userData, { assigned: null, shown: null, fade: 0, brightness: 0, size: 0 });
      scene.add(light);
      return light;
    });
    this.resize(renderer);
  }

  /** @param {THREE.WebGLRenderer} renderer */
  resize(renderer) {
    this.spriteMaterial.uniforms.uScale.value = renderer.domElement.height * 0.5; // point sprites are sized in device pixels
  }

  /** Let the fireflies follow the garden. update() does it every FIREFLY.every seconds; call it to see the answer at once. */
  settleFireflies() {
    this.sinceFireflies = 0;
    this.fireflies = wildFireflies(this.garden, this.island);
    this.sync();
  }

  /** Call after fireflies, glows or the preview changed, or the ground moved: re-uploads the fireflies and re-assigns the pooled lights. */
  sync() {
    let index = 0;
    for (const firefly of this.fireflies) {
      this.spritePositions.setXYZ(index, firefly.x, firefly.y + this.island.terrain.surface(firefly.x, firefly.z), firefly.z);
      this.spriteData.setXYZW(index++, firefly.size, firefly.brightness, (Math.abs(firefly.x * 3.7 + firefly.z * 9.1) % 1), 0);
    }
    // The preview borrows a free pooled light, or the oldest one: the one a click would recycle anyway.
    const wanted = this.glows.slice(-MAX_GLOW_LIGHTS);
    if (this.preview) wanted[wanted.length < MAX_GLOW_LIGHTS ? wanted.length : 0] = this.preview;
    // A light keeps its glow while others come and go; only a light handed to another glow fades (update()).
    const free = this.pointLights.filter((light) => !wanted.includes(light.userData.assigned));
    for (const light of free) light.userData.assigned = null;
    for (const glow of wanted) if (!this.pointLights.some((light) => light.userData.assigned === glow)) /** @type {THREE.PointLight} */ (free.shift()).userData.assigned = glow; // free cannot run out: wanted holds at most as many glows as there are lights
    this.firstOrbIndex = index;
    this.orbsNeedUpload = true;
    this.spritePositions.needsUpdate = this.spriteData.needsUpdate = true;
    this.sprites.geometry.setDrawRange(0, index + MAX_GLOW_LIGHTS);
  }

  /** Per frame. night: 0 by day, 1 at night (fireflies and glows come alive at dusk). @param {number} dt @param {number} night */
  update(dt, night) {
    if ((this.sinceFireflies += dt) >= FIREFLY.every) this.settleFireflies();
    const duskGlow = 0.25 + 0.75 * night;
    this.spriteMaterial.uniforms.uGlow.value = duskGlow;
    let upload = this.orbsNeedUpload;
    this.orbsNeedUpload = false;
    this.pointLights.forEach((light, slot) => {
      // a light handed to another glow fades out where it is, then moves and fades in
      const state = light.userData, fadeBefore = state.fade, settled = state.shown === state.assigned;
      state.fade = THREE.MathUtils.clamp(state.fade + (settled && state.assigned ? dt : -dt) / Math.max(GLOW.fade, 1e-3), 0, 1);
      if (!settled && state.fade === 0) state.shown = state.assigned;
      const glow = state.shown === state.assigned && state.assigned; // read every frame: the preview follows the cursor and the sliders
      if (glow) {
        light.position.set(glow.x, ORB_HEIGHT + this.island.terrain.surface(glow.x, glow.z), glow.z);
        light.color.set(glow.colour);
        light.distance = 3 + glow.size * 3.5;
        state.brightness = glow.brightness;
        state.size = glow.size;
      }
      light.intensity = state.brightness * state.fade * 7 * duskGlow * (1 + 0.06 * Math.sin(sharedUniforms.uTime.value * 6 + light.position.x));
      if (!(upload || state.fade !== fadeBefore || (glow && glow === this.preview))) return;
      upload = true;
      // colour packed as 4 bits per channel into the fraction; +2 marks "orb"
      const packedColour = (Math.round(light.color.r * 15) * 256 + Math.round(light.color.g * 15) * 16 + Math.round(light.color.b * 15)) / 4096;
      this.spritePositions.setXYZ(this.firstOrbIndex + slot, light.position.x, light.position.y, light.position.z);
      this.spriteData.setXYZW(this.firstOrbIndex + slot, 1.6 + state.size * 1.6, state.brightness * state.fade, slot * 0.37 % 1, 2 + packedColour);
    });
    if (upload) this.spritePositions.needsUpdate = this.spriteData.needsUpdate = true;
  }
}

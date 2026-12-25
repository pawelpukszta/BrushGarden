// Rainbow over a waterfall: for a while after rain, with the sun out, the spray of a fall carries a rainbow.
// The fourth rule of the living island (GDD D28). It is a real bow: the colours sit at a fixed angle around the point
// opposite the sun as the camera sees it, so it shows with the sun behind the viewer and moves as the camera does.
// One see-through sheet hanging in front of the falls (the curtain's own shape, reaching a little past each fall's
// sides) is all there is to draw on; the shader colours whatever part of it the bow crosses. The CPU remembers the
// rain and looks at the falls again when the water changes.
import * as THREE from 'three';
import { WEATHER_TYPE } from '../../config/tools.js';
import { RAINBOW } from '../../config/tuning.js';
import { NOISE, TONE_MAPPING_TAIL } from '../shaderChunks.js';
import { sharedUniforms } from '../garden/foliageMaterial.js';
import { FALL_SHAPE_GLSL, WET_THRESHOLD } from './waterfalls.js';

const FORM_PER_SECOND = 0.5; // the bow comes and goes over a couple of seconds

export class Rainbow {
  /** @param {THREE.Scene} scene @param {import('./waterfalls.js').Waterfalls} waterfalls */
  constructor(scene, waterfalls) {
    this.waterfalls = waterfalls;
    /** The memory of rain, 0..1: rises while it rains, runs out over RAINBOW.lasts seconds afterwards. */
    this.wet = 0;
    /** 0 = no rainbow, 1 = full: eased towards wanted(). */
    this.amount = 0;
    this.bow = { value: new THREE.Vector4() }; // angle and width in degrees, brightness, how far the spray hangs in front of the fall
    this.sprayKey = ''; // the water and the slider the spray was last worked out for
    const curtain = waterfalls.curtainGeometry, geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', curtain.attributes.position);
    geometry.setAttribute('uv', curtain.attributes.uv);
    geometry.setIndex(curtain.index);
    /** Per curtain vertex: how much spray hangs there, 1 in front of a fall, thinning out to its sides. */
    this.spray = new THREE.BufferAttribute(new Float32Array(curtain.attributes.position.count), 1);
    geometry.setAttribute('aWet', this.spray);
    this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { ...waterfalls.uniforms, uBow: this.bow, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() } },
      vertexShader: FALL_SHAPE_GLSL + /* glsl */ `
        uniform vec4 uBow; attribute float aWet; varying vec2 vUv; varying float vWet; varying vec3 vPos;
        void main() {
          vUv = uv; vWet = aWet;
          vPos = fallPos(position.xz, uv.y);
          vPos.xz += normalize(position.xz) * uBow.w * (0.3 + uv.y); // spray drifts out from the sheet, further on the way down
          gl_Position = projectionMatrix * modelViewMatrix * vec4(vPos, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec4 uBow; uniform vec3 uSun, uSunCol; uniform float uTime;
        varying vec2 vUv; varying float vWet; varying vec3 vPos;${NOISE}
        void main() {
          // degrees between this line of sight and the point opposite the sun: the bow is the ring at uBow.x
          float away = degrees(acos(clamp(dot(normalize(vPos - cameraPosition), -uSun), -1.0, 1.0)));
          float band = (uBow.x - away) / uBow.y; // 0 = outer edge (red), 1 = inner edge (violet)
          if (band <= 0.0 || band >= 1.0) discard;
          vec3 colour = clamp(abs(mod(band * 4.5 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); // hue from red to violet
          float spray = vWet * vWet * smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.7, vUv.y)
            * (0.55 + 0.45 * bgNoise(vPos.xy * 0.6 + vec2(0.0, uTime * 0.5))); // thicker and thinner as the spray drifts down
          gl_FragColor = vec4(colour * uSunCol, sin(band * 3.1416) * spray * uBow.z);
          ${TONE_MAPPING_TAIL}
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3; // over the falling sheet
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** How much rainbow the moment allows, 0..1: rain not long ago, dry now, the sun up, a fall that flows. @param {import('../sky/sky.js').Sky} sky */
  wanted(sky) {
    const sunny = +(sky.weather === WEATHER_TYPE.CLEAR) * THREE.MathUtils.smoothstep(sky.lightDirection.y, 0.05, 0.25) * (1 - sky.night);
    return THREE.MathUtils.smoothstep(this.wet, 0, 0.3) * sunny * +(this.waterfalls.count > 0) * (1 - sharedUniforms.uIce.value); // it fades over the last third of its time
  }

  /** Spread the spray along the rim: full in front of every fall, thinning out over RAINBOW.sides to both sides. */
  settle() {
    const wetness = this.waterfalls.wetness.array, columns = this.waterfalls.lip.length, perColumn = wetness.length / columns;
    const reach = Math.max(1, Math.round(RAINBOW.sides / (Math.hypot(this.waterfalls.lip[0].x, this.waterfalls.lip[0].z) * 2 * Math.PI / (columns - 1))));
    this.spray.array.fill(0);
    for (let column = 0; column < columns - 1; column++) {
      const core = THREE.MathUtils.smoothstep(wetness[column * perColumn], WET_THRESHOLD, 0.8);
      if (!core) continue;
      for (let offset = -reach; offset <= reach; offset++) {
        const at = ((column + offset + columns - 1) % (columns - 1)) * perColumn;
        this.spray.array[at] = Math.max(this.spray.array[at], core * (1 - Math.abs(offset) / (reach + 1)));
      }
    }
    for (let column = 0; column < columns; column++) this.spray.array.fill(this.spray.array[(column % (columns - 1)) * perColumn], column * perColumn, (column + 1) * perColumn);
    this.spray.needsUpdate = true;
  }

  /** Per frame. @param {number} dt @param {import('../sky/sky.js').Sky} sky */
  update(dt, sky) {
    const rain = sky.weather === WEATHER_TYPE.RAIN ? sky.weatherStrength : 0;
    this.wet = THREE.MathUtils.clamp(this.wet + dt * (rain ? rain / RAINBOW.soak : -1 / RAINBOW.lasts), 0, 1);
    this.amount += (this.wanted(sky) - this.amount) * (1 - Math.exp(-dt * FORM_PER_SECOND));
    this.mesh.visible = this.amount > 0.004;
    if (!this.mesh.visible) return;
    const sprayKey = `${this.waterfalls.scannedWaterVersion} ${RAINBOW.sides}`;
    if (sprayKey !== this.sprayKey) { this.sprayKey = sprayKey; this.settle(); }
    const uniforms = this.mesh.material.uniforms;
    this.bow.value.set(RAINBOW.angle, RAINBOW.width, RAINBOW.strength * this.amount, RAINBOW.spread);
    uniforms.uSun.value.copy(sky.lightDirection);
    uniforms.uSunCol.value.copy(sky.sun.color); // a low sun gives a warmer bow
  }
}

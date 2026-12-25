// Small atmospheric effects: a sea of clouds below the island, bursts of particles (planting sparkle, falling
// leaves), wind streaks, butterflies by day and moths around glow lights at night.
// Everything animates in its vertex shader; the CPU only writes when a burst is emitted.
import * as THREE from 'three';
import { MAX_GLOW_LIGHTS, ISLAND_SCALE } from '../../config/island.js';
import { STREAK } from '../../config/tuning.js';
import { TONE_MAPPING_TAIL } from '../shaderChunks.js';
import { sharedUniforms } from '../garden/foliageMaterial.js';

const ISLAND_SCALE_GLSL = ISLAND_SCALE.toFixed(3); // clouds, butterflies and wind streaks spread with the island
const CLOUD_PUFFS = 72, CLOUD_CLUSTERS = 8;
const BURST_PARTICLES = 1024; // a ring buffer: the oldest particles are overwritten
const BUTTERFLIES = 6, MOTHS = 10;
const STREAK_RIBBONS = 12, STREAK_SEGMENTS = 24;
const WHITE = new THREE.Color(1, 1, 1);

export class Particles {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    /** Uniform shared with every point-sprite shader: device pixels per world unit at distance 1 (set in resize). */
    this.pointScale = { value: 500 };

    // --- clouds: clusters of big soft puffs slowly circling below the island top
    const puffs = new Float32Array(CLOUD_PUFFS * 4); // per puff: angle around the island, distance, height, size
    for (let i = 0; i < CLOUD_PUFFS; i++) {
      const cluster = i % CLOUD_CLUSTERS, angle = cluster * 0.785 + Math.sin(cluster * 7.1) * 0.3 + (Math.random() - 0.5) * 0.35;
      puffs.set([angle, (14 + 9 * Math.abs(Math.sin(cluster * 3.3))) * ISLAND_SCALE + Math.random() * 2.5, -3 - 5 * Math.abs(Math.sin(cluster * 5.7)) - Math.random() * 1.2, 3 + Math.random() * 3.5], i * 4);
    }
    const cloudGeometry = new THREE.BufferGeometry();
    cloudGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CLOUD_PUFFS * 3), 3));
    cloudGeometry.setAttribute('aCloud', new THREE.BufferAttribute(puffs, 4));
    this.cloudMaterial = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: sharedUniforms.uTime, uWind: sharedUniforms.uWind, uScale: this.pointScale, uCol: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: /* glsl */ `
        uniform float uTime, uWind, uScale; attribute vec4 aCloud;
        void main() {
          float a = aCloud.x + uTime * (0.006 + 0.012 * uWind);
          vec4 mv = modelViewMatrix * vec4(cos(a) * aCloud.y, aCloud.z, sin(a) * aCloud.y, 1.0);
          gl_PointSize = aCloud.w * uScale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uCol;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          gl_FragColor = vec4(uCol, smoothstep(0.5, 0.05, d) * 0.4);
          ${TONE_MAPPING_TAIL}
        }`,
    });
    this.addPoints(scene, cloudGeometry, this.cloudMaterial, 0);

    // --- bursts: ring buffer of short-lived particles
    this.nextBurstSlot = 0;
    const vec3Attribute = () => new THREE.BufferAttribute(new Float32Array(BURST_PARTICLES * 3), 3);
    this.burstPositions = vec3Attribute();
    this.burstVelocities = vec3Attribute();
    this.burstColours = vec3Attribute();
    this.burstEndColours = vec3Attribute(); // colour at the end of life
    this.burstInfo = new THREE.BufferAttribute(new Float32Array(BURST_PARTICLES * 4).fill(-100), 4); // birth time, life, gravity, size (negative = leaf)
    const burstGeometry = new THREE.BufferGeometry();
    burstGeometry.setAttribute('position', this.burstPositions).setAttribute('aVel', this.burstVelocities).setAttribute('aCol', this.burstColours)
      .setAttribute('aCol2', this.burstEndColours).setAttribute('aInfo', this.burstInfo);
    this.addPoints(scene, burstGeometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: sharedUniforms.uTime, uScale: this.pointScale },
      vertexShader: /* glsl */ `
        uniform float uTime, uScale; attribute vec3 aVel, aCol, aCol2; attribute vec4 aInfo; varying vec4 vC; varying vec2 vLeaf;
        void main() {
          float t = uTime - aInfo.x, k = t / aInfo.y;
          vec3 p = position + aVel * t + vec3(sin(t * 5.0 + aInfo.x * 40.0) * 0.15 * aInfo.y, -0.5 * aInfo.z * t * t, 0.0);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vC = vec4(mix(aCol, aCol2, clamp(k, 0.0, 1.0)), k < 1.0 ? smoothstep(1.0, 0.6, k) : 0.0);
          // level of detail: a particle never shrinks below 2 px (it would flicker); it fades out instead
          // leaves (negative size) are tumbling squares that start large and shrink as they fly off
          float leaf = step(aInfo.w, 0.0);
          vLeaf = vec2(leaf, t * (3.0 + 4.0 * fract(position.x * 13.7 + position.z * 7.1)) + position.x * 40.0);
          float px = abs(aInfo.w) * mix(1.0, mix(6.0, 0.5, clamp(k, 0.0, 1.0)), leaf) * 0.12 * uScale / -mv.z;
          vC.a *= clamp(px / 2.0, 0.35, 1.0);
          gl_PointSize = k < 1.0 ? max(px, 2.0) : 0.0;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec4 vC; varying vec2 vLeaf; // vLeaf = (1 for a leaf, spin angle)
        void main() {
          vec2 q = gl_PointCoord - 0.5, r = vec2(cos(vLeaf.y) * q.x - sin(vLeaf.y) * q.y, sin(vLeaf.y) * q.x + cos(vLeaf.y) * q.y);
          float shape = mix(smoothstep(0.5, 0.3, length(q)), smoothstep(0.36, 0.3, max(abs(r.x), abs(r.y))), vLeaf.x);
          gl_FragColor = vec4(vC.rgb, vC.a * shape);
          ${TONE_MAPPING_TAIL}
        }`,
    }), 3);

    // --- wind streaks: a pool of ribbons, each riding its own curved lane along the wind.
    // Stateless: a ribbon's lane and timing come from its seed and the cycle it is in, so the CPU writes nothing.
    const ribbonVertices = [], ribbonIndices = []; // per vertex: distance behind the ribbon's head (0..1), side (-1 or 1), seed
    for (let ribbon = 0; ribbon < STREAK_RIBBONS; ribbon++) {
      const seed = (ribbon + 0.5) / STREAK_RIBBONS;
      for (let segment = 0; segment <= STREAK_SEGMENTS; segment++) ribbonVertices.push(segment / STREAK_SEGMENTS, -1, seed, segment / STREAK_SEGMENTS, 1, seed);
      for (let segment = 0, vertex = ribbon * (STREAK_SEGMENTS + 1) * 2; segment < STREAK_SEGMENTS; segment++, vertex += 2) {
        ribbonIndices.push(vertex, vertex + 1, vertex + 2, vertex + 1, vertex + 3, vertex + 2);
      }
    }
    const streakGeometry = new THREE.BufferGeometry();
    streakGeometry.setAttribute('position', new THREE.Float32BufferAttribute(ribbonVertices, 3));
    streakGeometry.setIndex(ribbonIndices);
    this.streaks = new THREE.Mesh(streakGeometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: sharedUniforms.uTime, uWind: sharedUniforms.uWind, uWindDir: sharedUniforms.uWindDir, uCol: { value: new THREE.Color(1, 1, 1) },
        uStreak: { value: new THREE.Vector4() }, uStreak2: { value: new THREE.Vector3() } },
      vertexShader: /* glsl */ `
        uniform float uTime, uWind; uniform vec2 uWindDir; uniform vec4 uStreak; uniform vec3 uStreak2; varying vec2 vA;
        float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
        vec3 lane(float d, vec3 r) { // d = distance travelled along the wind, 0 above the island centre
          vec2 xz = uWindDir * d + vec2(-uWindDir.y, uWindDir.x) * ((r.x - 0.5) * 20.0 * ${ISLAND_SCALE_GLSL} + sin(d * 0.3 + r.y * 6.283) * 1.3);
          return vec3(xz.x, 0.5 + r.z * uStreak2.z + sin(d * 0.45 + r.x * 6.283) * 0.35, xz.y);
        }
        void main() {
          float seed = position.z, period = 3.0 + 4.0 * seed;
          float c = uTime / period + seed * 17.0, cyc = floor(c), k = fract(c);
          vec3 r = vec3(h1(cyc + seed * 91.0), h1(cyc * 1.7 + seed * 37.0), h1(cyc * 2.3 + seed * 53.0));
          float d = (k - 0.5) * uStreak.y * period - position.x * uStreak.x;
          vec4 a = modelViewMatrix * vec4(lane(d, r), 1.0), b = modelViewMatrix * vec4(lane(d + 0.1, r), 1.0);
          vec2 t = normalize(b.xy - a.xy + 1e-5); // widen across the ribbon's direction on screen, so it always faces the camera
          float taper = sin(3.14159 * position.x);
          a.xy += vec2(-t.y, t.x) * position.y * uStreak.z * taper;
          vA = vec2(position.y, taper * smoothstep(0.0, 0.2, k) * smoothstep(1.0, 0.8, k) * uStreak.w
            * smoothstep(uStreak2.x, uStreak2.x + 0.3, uWind) * step(h1(cyc * 3.1 + seed * 11.0), uStreak2.y));
          gl_Position = projectionMatrix * a;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uCol; varying vec2 vA; // vA = (side, alpha)
        void main() {
          gl_FragColor = vec4(uCol, vA.y * (1.0 - vA.x * vA.x));
          ${TONE_MAPPING_TAIL}
        }`,
    }));
    this.streaks.frustumCulled = false;
    this.streaks.renderOrder = 3;
    scene.add(this.streaks);

    // --- butterflies (day) and moths (night, circling the glow lights)
    const insectCount = BUTTERFLIES + MOTHS, insectSeeds = new Float32Array(insectCount * 4); // 3 randoms, then 0 = butterfly, else moth id
    for (let i = 0; i < insectCount; i++) insectSeeds.set([Math.random(), Math.random(), Math.random(), i < BUTTERFLIES ? 0 : 1 + i], i * 4);
    const insectGeometry = new THREE.BufferGeometry();
    insectGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(insectCount * 3), 3));
    insectGeometry.setAttribute('aSeed', new THREE.BufferAttribute(insectSeeds, 4));
    this.insectMaterial = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: sharedUniforms.uTime, uScale: this.pointScale, uFly: sharedUniforms.uFly, uDay: { value: 1 }, uGlowCount: { value: 0 },
        uGlows: { value: Array.from({ length: MAX_GLOW_LIGHTS }, () => new THREE.Vector3()) } },
      vertexShader: /* glsl */ `
        uniform float uTime, uScale, uDay; uniform vec2 uFly; uniform int uGlowCount; uniform vec3 uGlows[${MAX_GLOW_LIGHTS}];
        attribute vec4 aSeed; varying vec3 vC; varying float vFlap, vA;
        void main() {
          float t = uTime * (0.25 + 0.2 * aSeed.x) + aSeed.y * 50.0;
          vec3 p;
          if (aSeed.w < 0.5) { // butterfly: lazy loops over the meadow with little hops
            p = vec3(sin(t * 0.9 + aSeed.z * 6.0) * (2.0 + 4.5 * aSeed.x) * ${ISLAND_SCALE_GLSL}, 0.7 + 0.5 * sin(t * 3.1) + 0.25 * sin(t * 11.0),
                     cos(t * 0.7 + aSeed.x * 9.0) * (2.0 + 4.5 * aSeed.y) * ${ISLAND_SCALE_GLSL});
            vA = uDay * uFly.x;
            vC = aSeed.z < 0.33 ? vec3(1.0, 0.95, 0.8) : aSeed.z < 0.66 ? vec3(1.0, 0.75, 0.2) : vec3(0.55, 0.7, 1.0);
          } else { // moth: tight, jittery orbit around one glow light
            vec3 g = uGlows[int(mod(aSeed.w, float(max(uGlowCount, 1))))];
            float r = 0.3 + 0.5 * aSeed.x;
            p = g + vec3(sin(t * 7.0) * r, 0.25 * sin(t * 9.0 + aSeed.z * 6.0), cos(t * 6.0 + aSeed.y) * r);
            vA = uGlowCount > 0 ? (1.0 - uDay) * uFly.x : 0.0;
            vC = vec3(0.9, 0.85, 0.7);
          }
          vFlap = abs(sin(uTime * (14.0 + 8.0 * aSeed.y) + aSeed.x * 6.0));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = (aSeed.w < 0.5 ? 0.2 : 0.16) * uScale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC; varying float vFlap, vA;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          q.x /= 0.2 + 0.8 * vFlap; // wings fold by squeezing the sprite sideways
          float wings = smoothstep(0.24, 0.2, length(vec2(abs(q.x) - 0.24, q.y * 1.2 + 0.06)));
          if (wings * vA < 0.05) discard;
          gl_FragColor = vec4(vC * (0.7 + 0.5 * smoothstep(0.0, 0.3, abs(q.x))), wings * vA);
          ${TONE_MAPPING_TAIL}
        }`,
    });
    this.addPoints(scene, insectGeometry, this.insectMaterial, 3);
  }

  /** @param {THREE.Scene} scene @param {THREE.BufferGeometry} geometry @param {THREE.Material} material @param {number} renderOrder */
  addPoints(scene, geometry, material, renderOrder) {
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = renderOrder;
    scene.add(points);
  }

  /** @param {THREE.WebGLRenderer} renderer @param {THREE.PerspectiveCamera} camera */
  resize(renderer, camera) {
    // world size -> device pixels for gl_PointSize (divided by view depth in the shaders)
    this.pointScale.value = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  }

  /**
   * Emit `count` short-lived particles at (x, y, z).
   * look: { colour, endColour?: colour to fade to, leaf?: a tumbling square that shrinks, speed: sideways, lift: upward speed,
   *         life: seconds, gravity, size, drift?: { x, y } extra velocity along x and z (the wind) }
   * @param {import('../../types').BurstLook} look
   * @param {number} x @param {number} y @param {number} z @param {number} count
   */
  burst(x, y, z, count, look) {
    const colour = new THREE.Color(look.colour), endColour = new THREE.Color(look.endColour ?? look.colour), now = sharedUniforms.uTime.value;
    for (let n = 0; n < count; n++) {
      const slot = this.nextBurstSlot = (this.nextBurstSlot + 1) % BURST_PARTICLES, angle = Math.random() * 6.283, speed = look.speed * (0.4 + Math.random());
      this.burstPositions.setXYZ(slot, x, y, z);
      this.burstVelocities.setXYZ(slot, Math.cos(angle) * speed + (look.drift?.x || 0), look.lift * (0.5 + Math.random()), Math.sin(angle) * speed + (look.drift?.y || 0));
      this.burstColours.setXYZ(slot, colour.r, colour.g, colour.b);
      this.burstEndColours.setXYZ(slot, endColour.r, endColour.g, endColour.b);
      this.burstInfo.setXYZW(slot, now, look.life * (0.7 + 0.6 * Math.random()), look.gravity, (look.leaf ? -1 : 1) * look.size * (0.6 + 0.8 * Math.random()));
    }
    this.burstPositions.needsUpdate = this.burstVelocities.needsUpdate = this.burstColours.needsUpdate = this.burstEndColours.needsUpdate = this.burstInfo.needsUpdate = true;
  }

  /** Per frame: tint and tune the effects. sky: Sky, lights: PlacedLights (moths circle the glow lights). @param {import('../sky/sky.js').Sky} sky @param {import('../sky/lights.js').PlacedLights} lights */
  update(sky, lights) {
    this.cloudMaterial.uniforms.uCol.value.copy(sky.skyBottomColour).lerp(WHITE, 0.55 - 0.45 * sky.night);
    const streak = this.streaks.material.uniforms;
    this.streaks.visible = sharedUniforms.uWind.value > STREAK.threshold && STREAK.opacity > 0; // costs nothing in calm weather
    streak.uStreak.value.set(STREAK.length, STREAK.speed, STREAK.width, STREAK.opacity);
    streak.uStreak2.value.set(STREAK.threshold, STREAK.amount, STREAK.height);
    streak.uCol.value.setScalar(1 - 0.6 * sky.night);
    const insects = this.insectMaterial.uniforms;
    insects.uDay.value = 1 - sky.night;
    insects.uGlowCount.value = lights.glows.length;
    lights.glows.forEach((glow, i) => insects.uGlows.value[i].set(glow.x, 0.55 + lights.island.terrain.surface(glow.x, glow.z), glow.z));
  }
}

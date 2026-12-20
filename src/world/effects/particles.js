// Small atmospheric effects: a sea of clouds below the island, planting bursts,
// wind-blown leaves and wind streaks, butterflies by day and moths around glow lights at night.
// Everything is a point sprite animated in its vertex shader; the CPU only writes on emit.
import * as THREE from 'three';
import { MAX_GLOWS, ISLAND_K } from '../../config/island.js';
import { STREAK } from '../../config/tuning.js';

const K = ISLAND_K.toFixed(3); // clouds, butterflies and wind streaks spread with the island
import { TONE_MAPPING_TAIL as TAIL } from '../shaderChunks.js';
import { U } from '../garden/foliageMaterial.js';

const N_CLOUD = 72, N_BURST = 1024, N_BUTTERFLY = 6, N_MOTH = 10, N_STREAK = 12, STREAK_SEG = 24;

export class Fx {
  constructor(scene) {
    this.scale = { value: 500 }; // device pixels per world unit at distance 1, set in resize()

    // --- clouds: clusters of big soft puffs slowly circling below the island top
    const cp = new Float32Array(N_CLOUD * 4);
    for (let i = 0; i < N_CLOUD; i++) {
      const cluster = i % 8, a = cluster * 0.785 + Math.sin(cluster * 7.1) * 0.3 + (Math.random() - 0.5) * 0.35;
      cp.set([a, (14 + 9 * Math.abs(Math.sin(cluster * 3.3))) * ISLAND_K + Math.random() * 2.5, -3 - 5 * Math.abs(Math.sin(cluster * 5.7)) - Math.random() * 1.2, 3 + Math.random() * 3.5], i * 4);
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N_CLOUD * 3), 3));
    cg.setAttribute('aCloud', new THREE.BufferAttribute(cp, 4)); // angle, radius, height, size
    this.cloudMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: U.uTime, uWind: U.uWind, uScale: this.scale, uCol: { value: new THREE.Color(1, 1, 1) } },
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
          ${TAIL}
        }`,
    });
    this.add(scene, cg, this.cloudMat, 0);

    // --- bursts: ring buffer of short-lived particles
    this.head = 0;
    const bg = new THREE.BufferGeometry();
    this.bPos = new THREE.BufferAttribute(new Float32Array(N_BURST * 3), 3);
    this.bVel = new THREE.BufferAttribute(new Float32Array(N_BURST * 3), 3);
    this.bCol = new THREE.BufferAttribute(new Float32Array(N_BURST * 3), 3);
    this.bCol2 = new THREE.BufferAttribute(new Float32Array(N_BURST * 3), 3); // colour at the end of life
    this.bInfo = new THREE.BufferAttribute(new Float32Array(N_BURST * 4).fill(-100), 4); // born, life, gravity, size (negative = leaf)
    bg.setAttribute('position', this.bPos).setAttribute('aVel', this.bVel).setAttribute('aCol', this.bCol).setAttribute('aCol2', this.bCol2).setAttribute('aInfo', this.bInfo);
    this.add(scene, bg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: U.uTime, uScale: this.scale },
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
          ${TAIL}
        }`,
    }), 3);

    // --- wind streaks: a pool of ribbons, each riding its own curved lane along the wind.
    // Stateless: a ribbon's lane and timing come from its seed and the cycle it is in, so the CPU writes nothing.
    const sp = [], si = [];
    for (let r = 0; r < N_STREAK; r++) {
      for (let j = 0; j <= STREAK_SEG; j++) sp.push(j / STREAK_SEG, -1, (r + 0.5) / N_STREAK, j / STREAK_SEG, 1, (r + 0.5) / N_STREAK);
      for (let j = 0, o = r * (STREAK_SEG + 1) * 2; j < STREAK_SEG; j++, o += 2) si.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); // distance behind the head (0..1), side (-1 or 1), seed
    sg.setIndex(si);
    this.streaks = new THREE.Mesh(sg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: U.uTime, uWind: U.uWind, uWindDir: U.uWindDir, uCol: { value: new THREE.Color(1, 1, 1) },
        uStreak: { value: new THREE.Vector4() }, uStreak2: { value: new THREE.Vector3() } },
      vertexShader: /* glsl */ `
        uniform float uTime, uWind; uniform vec2 uWindDir; uniform vec4 uStreak; uniform vec3 uStreak2; varying vec2 vA;
        float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
        vec3 lane(float d, vec3 r) { // d = distance travelled along the wind, 0 above the island centre
          vec2 xz = uWindDir * d + vec2(-uWindDir.y, uWindDir.x) * ((r.x - 0.5) * 20.0 * ${K} + sin(d * 0.3 + r.y * 6.283) * 1.3);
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
          ${TAIL}
        }`,
    }));
    this.streaks.frustumCulled = false;
    this.streaks.renderOrder = 3;
    scene.add(this.streaks);

    // --- butterflies (day) and moths (night, circling the glow lights)
    const n = N_BUTTERFLY + N_MOTH, seed = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) seed.set([Math.random(), Math.random(), Math.random(), i < N_BUTTERFLY ? 0 : 1 + i], i * 4);
    const kg = new THREE.BufferGeometry();
    kg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    kg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4)); // 3 randoms, w: 0 = butterfly, else moth id
    this.critterMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: U.uTime, uScale: this.scale, uFly: U.uFly, uDay: { value: 1 }, uGlowCount: { value: 0 },
        uGlows: { value: Array.from({ length: MAX_GLOWS }, () => new THREE.Vector3()) } },
      vertexShader: /* glsl */ `
        uniform float uTime, uScale, uDay; uniform vec2 uFly; uniform int uGlowCount; uniform vec3 uGlows[${MAX_GLOWS}];
        attribute vec4 aSeed; varying vec3 vC; varying float vFlap, vA;
        void main() {
          float t = uTime * (0.25 + 0.2 * aSeed.x) + aSeed.y * 50.0;
          vec3 p;
          if (aSeed.w < 0.5) { // butterfly: lazy loops over the meadow with little hops
            p = vec3(sin(t * 0.9 + aSeed.z * 6.0) * (2.0 + 4.5 * aSeed.x) * ${K}, 0.7 + 0.5 * sin(t * 3.1) + 0.25 * sin(t * 11.0),
                     cos(t * 0.7 + aSeed.x * 9.0) * (2.0 + 4.5 * aSeed.y) * ${K});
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
          ${TAIL}
        }`,
    });
    this.add(scene, kg, this.critterMat, 3);
  }

  add(scene, geo, mat, order) {
    const p = new THREE.Points(geo, mat);
    p.frustumCulled = false;
    p.renderOrder = order;
    scene.add(p);
  }

  resize(renderer, camera) {
    // world size -> device pixels for gl_PointSize (divided by view depth in the shaders)
    this.scale.value = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  }

  /** Emit n particles at (x, y, z). o: { col, col2 (colour to fade to, default col), leaf (tumbling square that shrinks), speed, up, life, grav, size, drift: Vector2 } */
  burst(x, y, z, n, o) {
    const c = new THREE.Color(o.col), c2 = new THREE.Color(o.col2 ?? o.col), now = U.uTime.value;
    for (let k = 0; k < n; k++) {
      const i = this.head = (this.head + 1) % N_BURST, a = Math.random() * 6.283, s = o.speed * (0.4 + Math.random());
      this.bPos.setXYZ(i, x, y, z);
      this.bVel.setXYZ(i, Math.cos(a) * s + (o.drift?.x || 0), o.up * (0.5 + Math.random()), Math.sin(a) * s + (o.drift?.y || 0));
      this.bCol.setXYZ(i, c.r, c.g, c.b);
      this.bCol2.setXYZ(i, c2.r, c2.g, c2.b);
      this.bInfo.setXYZW(i, now, o.life * (0.7 + 0.6 * Math.random()), o.grav, (o.leaf ? -1 : 1) * o.size * (0.6 + 0.8 * Math.random()));
    }
    this.bPos.needsUpdate = this.bVel.needsUpdate = this.bCol.needsUpdate = this.bCol2.needsUpdate = this.bInfo.needsUpdate = true;
  }

  update(sky) {
    this.cloudMat.uniforms.uCol.value.copy(sky.dome.material.uniforms.uBot.value).lerp(WHITE, 0.55 - 0.45 * sky.night);
    const su = this.streaks.material.uniforms;
    this.streaks.visible = U.uWind.value > STREAK.threshold && STREAK.opacity > 0; // costs nothing in calm weather
    su.uStreak.value.set(STREAK.length, STREAK.speed, STREAK.width, STREAK.opacity);
    su.uStreak2.value.set(STREAK.threshold, STREAK.amount, STREAK.height);
    su.uCol.value.setScalar(1 - 0.6 * sky.night);
    const u = this.critterMat.uniforms;
    u.uDay.value = 1 - sky.night;
    u.uGlowCount.value = sky.glows.length;
    sky.glows.forEach((g, i) => u.uGlows.value[i].set(g.x, 0.55 + sky.island.terrain.height(g.x, g.z), g.z));
  }
}
const WHITE = new THREE.Color(1, 1, 1);

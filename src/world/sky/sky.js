// Atmosphere: time of day, seasons, weather particles, fireflies and pooled glow lights.
// `env` is the single source of truth and is what gets saved.
import * as THREE from 'three';
import { MAX_GLOWS, MAX_FIREFLIES, ISLAND_R, MASK_HALF } from '../../config/island.js';
import { WEATHER, STORM, GLOW } from '../../config/tuning.js';

const BOX = 2 * MASK_HALF + 4; // rain and snow fall in a box this wide, a little wider than the island
import { U } from '../garden/foliageMaterial.js';

const C = (h) => new THREE.Color(h);
// Keyframes over 24 h. top/bot: sky gradient, sun: key light, hs/hg: hemisphere sky/ground.
const KEYS = [
  { t: 0, top: C(0x1d1a40), bot: C(0x33295e), sun: C(0x9aa8ff), si: 0.9, hs: C(0x6a60b4), hg: C(0x261d45), hi: 1.2 },
  { t: 4.5, top: C(0x1d1a40), bot: C(0x33295e), sun: C(0x9aa8ff), si: 0.9, hs: C(0x6a60b4), hg: C(0x261d45), hi: 1.2 },
  { t: 6.5, top: C(0x6f6aa8), bot: C(0xf2b79a), sun: C(0xffb98a), si: 1.6, hs: C(0xa99ad0), hg: C(0x5a4a5a), hi: 1.7 },
  { t: 9, top: C(0x7f8cd0), bot: C(0xb4b6e0), sun: C(0xfff0d0), si: 2.8, hs: C(0xc4d4ff), hg: C(0x8f8ab8), hi: 1.3 },
  { t: 16, top: C(0x7f8cd0), bot: C(0xb4b6e0), sun: C(0xfff0d0), si: 2.8, hs: C(0xc4d4ff), hg: C(0x8f8ab8), hi: 1.3 },
  { t: 18.5, top: C(0x5a4f9a), bot: C(0xf09a7a), sun: C(0xff9060), si: 1.7, hs: C(0xa890c8), hg: C(0x5a4050), hi: 1.7 },
  { t: 20.5, top: C(0x1d1a40), bot: C(0x33295e), sun: C(0x9aa8ff), si: 0.9, hs: C(0x6a60b4), hg: C(0x261d45), hi: 1.2 },
  { t: 24, top: C(0x1d1a40), bot: C(0x33295e), sun: C(0x9aa8ff), si: 0.9, hs: C(0x6a60b4), hg: C(0x261d45), hi: 1.2 },
];

// spring, summer, autumn, winter
const SEASONS = [
  // grow: height of grass and small plants; drop: share of deciduous leaf clumps missing
  { grass: C(0xf0ffd0), ground: C(0x5f9a3a), autumn: 0, drop: 0.15, snow: 0, grow: 0.6, fall: { n: 90, col: C(0xffc4dc) } },
  { grass: C(0xffffff), ground: C(0x4f8f34), autumn: 0, drop: 0, snow: 0, grow: 1, fall: { n: 0, col: C(0xffffff) } },
  { grass: C(0xffd890), ground: C(0x8f6f38), autumn: 1, drop: 0.22, snow: 0, grow: 0.95, fall: { n: 110, col: C(0xf09030) } },
  { grass: C(0xc8dce8), ground: C(0x7f9a8a), autumn: 0.4, drop: 1, snow: 0.8, grow: 0.8, fall: { n: 60, col: C(0xffffff) } },
];

const glowSprite = () => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
};

export class Sky {
  constructor(scene, renderer, island, env) {
    this.env = env;
    this.island = island;
    this.scene = scene;
    this.night = 0;
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.fireflies = []; // { x, y, z, s, b }
    this.glows = [];     // { x, z, s, b, c }
    this.preview = null; // glow under the cursor, not placed yet (same shape as a glow)
    this.orb0 = 0;       // index of the first glow orb in the sprite buffers (after the fireflies)
    this.stormT = 4; // seconds until the next lightning flash, counted down in heavy rain only
    this.flashAt = -100; // uTime of the last flash
    // lightning: a directional light that is always in the scene (dark between strikes), so a strike never recompiles shaders
    this.bolt = new THREE.DirectionalLight(0xdfe6ff, 0);
    scene.add(this.bolt);
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches; // no flashing light for those who asked for none
    this.wxT = Math.random() * 1000; // living weather clock: a random start, so sessions do not all open with the same weather
    this.cur = { ...SEASONS[env.season], grass: SEASONS[env.season].grass.clone(), ground: SEASONS[env.season].ground.clone() };

    scene.fog = new THREE.FogExp2(0x8c8db8, 0.006);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sh = ISLAND_R + 3; // the shadow map covers the island and what overhangs its rim
    Object.assign(this.sun.shadow.camera, { left: -sh, right: sh, top: sh, bottom: -sh, near: 1, far: 70 });
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    scene.add(this.hemi, this.sun, this.sun.target);

    // --- sky dome: gradient + sun/moon glow + stars
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(90, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uTop: { value: C(0) }, uBot: { value: C(0) }, uSun: { value: this.sunDir }, uSunCol: { value: C(0) },
        uNight: { value: 0 }, uMoon: { value: 0 }, uTime: U.uTime },
      vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform vec3 uTop, uBot, uSun, uSunCol; uniform float uNight, uMoon, uTime; varying vec3 vDir;
        float h(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        void main() {
          vec3 d = normalize(vDir);
          vec3 c = mix(uBot, uTop, smoothstep(-0.35, 0.6, d.y));
          float s = max(dot(d, normalize(uSun)), 0.0);
          c += uSunCol * (pow(s, 600.0) * 2.0 + pow(s, 12.0) * 0.18 + uMoon * smoothstep(0.9988, 0.9992, s) * 1.5);
          vec3 g = floor(d * 110.0);
          float star = step(0.9965, h(g)) * (0.6 + 0.4 * sin(uTime * 2.0 + h(g + 1.0) * 40.0));
          c += star * uNight * smoothstep(-0.2, 0.3, d.y);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.dome.renderOrder = -1;
    scene.add(this.dome);

    // --- precipitation / drifting petals & leaves: one Points cloud animated in the vertex shader
    const N = 3500, pp = new Float32Array(N * 3), ps = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pp.set([(Math.random() - 0.5) * BOX, Math.random() * 16, (Math.random() - 0.5) * BOX], i * 3);
      ps[i] = Math.random();
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
    pg.setAttribute('aSeed', new THREE.BufferAttribute(ps, 1));
    this.fallMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: U.uTime, uWind: U.uWind, uWindDir: U.uWindDir, uFall: { value: 1 }, uSize: { value: 1 },
        uStreak: { value: 0 }, uCol: { value: C(0xffffff) }, uAlpha: { value: 0.8 }, uScale: { value: 500 } },
      vertexShader: /* glsl */ `
        uniform float uTime, uWind, uFall, uSize, uScale, uStreak; uniform vec2 uWindDir; attribute float aSeed; varying float vS;
        void main() {
          vec3 p = position; vS = aSeed;
          float fallen = uTime * uFall * (0.7 + 0.6 * aSeed);
          p.y = mod(p.y - fallen, 16.0) - 4.0;
          float lean = uStreak > 0.5 ? 0.25 : 1.0;
          p.xz += uWindDir * uWind * lean * (12.0 - p.y) * 0.35
                + (1.0 - uStreak) * vec2(sin(uTime * 0.9 + aSeed * 40.0), cos(uTime * 0.7 + aSeed * 23.0)) * 0.5;
          p.xz = mod(p.xz + ${(BOX / 2).toFixed(1)}, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)};
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = uSize * (0.6 + 0.8 * aSeed) * uScale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uStreak, uAlpha; uniform vec3 uCol; varying float vS;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          float a = uStreak > 0.5 ? smoothstep(0.06, 0.0, abs(q.x)) * smoothstep(0.5, 0.2, abs(q.y))
                                  : smoothstep(0.5, 0.15, length(q));
          gl_FragColor = vec4(uCol * (0.85 + 0.3 * vS), a * uAlpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.fall = new THREE.Points(pg, this.fallMat);
    this.fall.frustumCulled = false;
    this.fall.renderOrder = 3;
    scene.add(this.fall);

    // --- fireflies + glow orbs: additive sprites, wobble computed on the GPU
    const fg = new THREE.BufferGeometry();
    this.ffPos = new THREE.BufferAttribute(new Float32Array((MAX_FIREFLIES + MAX_GLOWS) * 3), 3);
    this.ffData = new THREE.BufferAttribute(new Float32Array((MAX_FIREFLIES + MAX_GLOWS) * 4), 4); // size, brightness, seed, colour(packed)
    fg.setAttribute('position', this.ffPos);
    fg.setAttribute('aData', this.ffData);
    fg.setDrawRange(0, 0);
    this.ffMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: U.uTime, uMap: { value: glowSprite() }, uGlow: { value: 1 }, uScale: { value: 500 }, uFly: U.uFly },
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
    this.ff = new THREE.Points(fg, this.ffMat);
    this.ff.frustumCulled = false;
    this.ff.renderOrder = 2;
    scene.add(this.ff);

    this.lights = Array.from({ length: MAX_GLOWS }, () => {
      const l = new THREE.PointLight(0xffffff, 0, 6, 1.6);
      Object.assign(l.userData, { key: null, shown: null, f: 0, b: 0, s: 0 }); // glow wanted, glow shown, fade level
      scene.add(l);
      return l;
    });
    this.resize(renderer);
    this.update(0, true);
  }

  resize(renderer) {
    // point sprites are sized in device pixels
    const s = renderer.domElement.height * 0.5;
    this.fallMat.uniforms.uScale.value = s * 0.2;
    this.ffMat.uniforms.uScale.value = s;
  }

  /** Re-upload firefly + glow buffers and re-assign the pooled point lights. */
  syncLights() {
    let i = 0;
    for (const f of this.fireflies) {
      this.ffPos.setXYZ(i, f.x, f.y + this.island.terrain.height(f.x, f.z), f.z); // f.y is the height above the ground
      this.ffData.setXYZW(i++, f.s, f.b, (Math.abs(f.x * 3.7 + f.z * 9.1) % 1), 0);
    }
    // The preview borrows a free pooled light, or the oldest one: the one a click would recycle anyway.
    const want = this.glows.slice(-MAX_GLOWS);
    if (this.preview) want[want.length < MAX_GLOWS ? want.length : 0] = this.preview;
    // A light keeps its glow while others come and go; only a light handed to another glow fades (update()).
    const free = this.lights.filter((l) => !want.includes(l.userData.key));
    for (const l of free) l.userData.key = null;
    for (const g of want) if (!this.lights.some((l) => l.userData.key === g)) free.shift().userData.key = g;
    this.orb0 = i;
    this.orbDirty = true;
    this.ffPos.needsUpdate = this.ffData.needsUpdate = true;
    this.ff.geometry.setDrawRange(0, i + MAX_GLOWS);
  }

  update(dt, snap = false) {
    const e = this.env;
    if (e.auto) e.time = (e.time + dt * 24 / 240) % 24; // one full day every 4 minutes
    // interpolate keyframes
    let k = 0;
    while (KEYS[k + 1].t < e.time) k++;
    const a = KEYS[k], b = KEYS[k + 1], f = (e.time - a.t) / (b.t - a.t);
    const u = this.dome.material.uniforms;
    u.uTop.value.lerpColors(a.top, b.top, f);
    u.uBot.value.lerpColors(a.bot, b.bot, f);
    this.sun.color.lerpColors(a.sun, b.sun, f);
    this.hemi.color.lerpColors(a.hs, b.hs, f);
    this.hemi.groundColor.lerpColors(a.hg, b.hg, f);

    // sun path: rises at 6, sets at 18, tilted so noon light is never straight down
    const ang = (e.time - 6) / 12 * Math.PI, az = e.sunAz * Math.PI / 180;
    this.sunDir.set(Math.cos(ang) * Math.cos(az) - 0.35 * Math.sin(az), Math.sin(ang), Math.cos(ang) * Math.sin(az) + 0.35 * Math.cos(az)).normalize();
    const y = this.sunDir.y;
    this.night = THREE.MathUtils.smoothstep(-y, -0.1, 0.2);
    const key = y >= 0 ? this.sunDir : this.sunDir.clone().negate(); // below the horizon the moon takes over
    this.sun.position.copy(key).multiplyScalar(35);

    // weather: 0 clear, 1 rain, 2 snow, 3 mist, 4 changing (living weather picks one of the others)
    let w = e.weather, wi = w ? e.intensity : 0;
    if (w === 4) {
      // one slowly drifting "humidity" value: high = rain (snow in winter), low = mist, in between = clear.
      // Each spell ramps up from zero, so nothing pops; the Intensity slider caps how rough it gets.
      const t = this.wxT += dt * WEATHER.pace, clamp = THREE.MathUtils.clamp;
      const h = 0.5 + 0.5 * (0.5 * Math.sin(t / 31) + 0.3 * Math.sin(t / 17 + 1.3) + 0.2 * Math.sin(t / 7.3 + 4));
      const wet = clamp((h - 1 + WEATHER.wet) / 0.2, 0, 1), mist = clamp((WEATHER.mist - h) / 0.1, 0, 1);
      w = wet ? (e.season === 3 ? 2 : 1) : mist ? 3 : 0;
      wi = (wet || mist) * e.intensity;
    }
    this.w = w; this.wi = wi; // the weather in effect right now
    const onset = Math.min(1, wi * 10); // living weather starts a spell near zero: thin the first drops and flakes
    const dim = w === 1 ? 1 - 0.6 * wi : w ? 1 - 0.35 * wi : 1;
    const grey = this._grey ??= C(0x7d8296);
    if (w) { u.uTop.value.lerp(grey, 0.55 * wi * (1 - 0.6 * this.night)); u.uBot.value.lerp(grey, 0.65 * wi * (1 - 0.6 * this.night)); }
    this.sun.intensity = THREE.MathUtils.lerp(a.si, b.si, f) * THREE.MathUtils.smoothstep(Math.abs(y), 0, 0.12) * dim;
    this.hemi.intensity = THREE.MathUtils.lerp(a.hi, b.hi, f) * (0.6 + 0.4 * dim);
    // thunderstorm: in heavy rain lightning strikes from a random side (two soft pulses with an 80 ms rise, no hard flicker) and thunder follows
    if (w === 1 && wi >= STORM.from && (this.stormT -= dt) <= 0) {
      this.stormT = STORM.gap * (0.4 + 1.2 * Math.random());
      this.flashAt = U.uTime.value;
      const az = Math.random() * 6.283; // every strike comes from its own side and lights that side of the island
      this.bolt.position.set(Math.cos(az) * 20, 3 + 7 * Math.random(), Math.sin(az) * 20); // low in the sky, so the lit side stands out
      const delay = 1 + 3 * Math.random(); // a longer wait = a more distant, quieter strike
      this.onThunder?.(delay, STORM.thunder * 2 / (1 + delay));
    }
    const ft = U.uTime.value - this.flashAt, pulse = (x) => (x > 0 ? Math.min(1, x / 0.08) * Math.exp(-x * 7) : 0);
    const flash = this.calm ? 0 : STORM.flash * (pulse(ft) + 0.7 * pulse(ft - 0.25));
    this.bolt.intensity = flash * 9;
    if (flash > 0.001) {
      const white = this._flash ??= C(0xdfe6ff);
      u.uTop.value.lerp(white, Math.min(0.6, flash * 0.5)); u.uBot.value.lerp(white, Math.min(0.6, flash * 0.6));
      this.hemi.intensity += flash * 0.3; // a little fill light; the bolt does the rest
    }
    u.uSunCol.value.copy(this.sun.color).multiplyScalar(dim * dim);
    u.uSun.value = key;
    u.uMoon.value = y < 0 ? 1 : 0;
    u.uNight.value = this.night * (w ? 1 - wi : 1);
    this.scene.fog.color.copy(u.uBot.value);
    this.scene.fog.density = 0.006 + (w === 3 ? 0.06 : w ? 0.015 : 0) * wi;
    const wu = this.island.waterMat.uniforms;
    wu.uSky.value.copy(u.uTop.value);
    wu.uRain.value = w === 1 ? wi : 0;
    wu.uLight.value.copy(this.hemi.color).multiplyScalar(0.45 * this.hemi.intensity).addScalar(0.12 + 0.3 * (1 - this.night) * dim);

    // seasons ease towards their target so switching feels like a slow dissolve
    const s = SEASONS[e.season], t = snap ? 1 : 1 - Math.exp(-dt * 1.8);
    const c = this.cur, L = THREE.MathUtils.lerp;
    c.grass.lerp(s.grass, t); c.ground.lerp(s.ground, t);
    c.autumn = L(c.autumn, s.autumn, t); c.drop = L(c.drop, s.drop, t);
    c.snow = L(c.snow, Math.max(s.snow, w === 2 ? 0.75 * wi : 0), t * 0.5);
    U.uGrassTint.value.copy(c.grass);
    this.island.groundColor.copy(c.ground);
    U.uAutumn.value = c.autumn; U.uLeafDrop.value = c.drop; U.uSnow.value = c.snow;
    U.uGrow.value = c.grow = L(c.grow, s.grow, t);
    // living things: flowers bloom in spring and summer (a few kinds last through autumn), none in winter;
    // butterflies and moths are out in spring and summer, fireflies in summer only; none fly in rain, snow or wind
    const fair = +(w !== 1 && w !== 2) * (1 - THREE.MathUtils.smoothstep(e.wind, 0.8, 1.2));
    const fly = +(e.season < 2) * fair, fireflies = +(e.season === 1) * fair;
    c.late = L(c.late ?? +(e.season < 3), +(e.season < 3), t);
    c.bloom = L(c.bloom ?? +(e.season < 2), +(e.season < 2), t);
    U.uBloom.value.set(c.late, c.bloom);
    U.uFly.value.set(c.fly = L(c.fly ?? fly, fly, t), c.ff = L(c.ff ?? fireflies, fireflies, t));
    // water freezes in winter only: snowfall in other seasons whitens the ground but leaves ponds open
    U.uIce.value = c.ice = L(c.ice ?? +(e.season === 3), +(e.season === 3), t * 0.5);

    // wind
    const wd = e.windDir * Math.PI / 180;
    U.uWind.value = e.wind * (w === 1 ? 1 + 0.5 * wi : 1);
    U.uWindDir.value.set(Math.cos(wd), Math.sin(wd));

    // falling particles: rain / snow, or the season's petals and leaves when the sky is clear
    const fu = this.fallMat.uniforms;
    let n = s.fall.n;
    if (w === 1) { n = (600 + 2900 * wi) * onset; fu.uFall.value = 16; fu.uSize.value = 5; fu.uStreak.value = 1; fu.uCol.value.set(0xb8c8ff); fu.uAlpha.value = 0.4; }
    else if (w === 2) { n = (400 + 3000 * wi) * onset; fu.uFall.value = 1.3; fu.uSize.value = 1.5; fu.uStreak.value = 0; fu.uCol.value.set(0xffffff); fu.uAlpha.value = 0.85; }
    else { fu.uFall.value = 0.8; fu.uSize.value = 1.7; fu.uStreak.value = 0; fu.uCol.value.copy(s.fall.col); fu.uAlpha.value = 0.8; if (w === 3) n *= 0.5; }
    this.fall.geometry.setDrawRange(0, n | 0);

    // fireflies and glows come alive at dusk
    const glow = 0.25 + 0.75 * this.night;
    this.ffMat.uniforms.uGlow.value = glow;
    let dirty = this.orbDirty;
    this.orbDirty = false;
    this.lights.forEach((l, k) => {
      // a light handed to another glow fades out where it is, then moves and fades in
      const d = l.userData, f0 = d.f, same = d.shown === d.key;
      d.f = THREE.MathUtils.clamp(d.f + (same && d.key ? dt : -dt) / Math.max(GLOW.fade, 1e-3), 0, 1);
      if (!same && d.f === 0) d.shown = d.key;
      const g = d.shown === d.key && d.key; // read every frame: the preview follows the cursor and the sliders
      if (g) {
        l.position.set(g.x, 0.55 + this.island.terrain.height(g.x, g.z), g.z);
        l.color.set(g.c);
        l.distance = 3 + g.s * 3.5;
        d.b = g.b; d.s = g.s;
      }
      l.intensity = d.b * d.f * 7 * glow * (1 + 0.06 * Math.sin(U.uTime.value * 6 + l.position.x));
      if (!(dirty || d.f !== f0 || (g && g === this.preview))) return;
      dirty = true;
      // colour packed as 4 bits per channel into the fraction; +2 marks "orb"
      const c = l.color, pack = (Math.round(c.r * 15) * 256 + Math.round(c.g * 15) * 16 + Math.round(c.b * 15)) / 4096;
      this.ffPos.setXYZ(this.orb0 + k, l.position.x, l.position.y, l.position.z);
      this.ffData.setXYZW(this.orb0 + k, 1.6 + d.s * 1.6, d.b * d.f, k * 0.37 % 1, 2 + pack);
    });
    if (dirty) this.ffPos.needsUpdate = this.ffData.needsUpdate = true;
  }
}

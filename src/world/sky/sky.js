// Atmosphere: time of day, seasons, weather (living weather and thunderstorms included) and wind.
// It reads the player's settings from `environment` (core/state.js) and turns them into light, sky colours, fog,
// falling particles and the shader uniforms every plant reads.
import * as THREE from 'three';
import { ISLAND_RADIUS, MASK_HALF } from '../../config/island.js';
import { SEASON, WEATHER_TYPE } from '../../config/tools.js';
import { COLOURS, WEATHER, STORM, FIREFLY } from '../../config/tuning.js';
import { camera } from '../../core/renderer.js';
import { sharedUniforms } from '../garden/foliageMaterial.js';

const PRECIPITATION_BOX = 2 * MASK_HALF + 4; // rain and snow fall in a box this wide, a little wider than the island
const PRECIPITATION_PARTICLES = 3500;
const DAY_CYCLE_SECONDS = 240; // the automatic day cycle: one full day every 4 minutes
const SEASON_EASE = 1.8;       // per second: a season change dissolves in over a couple of seconds

const colour = (/** @type {number} */ hex) => new THREE.Color(hex);
const OVERCAST = colour(0x7d8296), LIGHTNING_WHITE = colour(0xdfe6ff);
const { lerp, clamp, smoothstep } = THREE.MathUtils;

// The look of the sky and the light at fixed hours; update() blends between the two nearest.
const NIGHT = { skyTop: colour(0x1d1a40), skyBottom: colour(0x33295e), sun: colour(0x9aa8ff), sunIntensity: 0.9, hemisphereSky: colour(0x6a60b4), hemisphereGround: colour(0x261d45), hemisphereIntensity: 1.2 };
const DAWN = { skyTop: colour(0x6f6aa8), skyBottom: colour(0xf2b79a), sun: colour(0xffb98a), sunIntensity: 1.6, hemisphereSky: colour(0xa99ad0), hemisphereGround: colour(0x5a4a5a), hemisphereIntensity: 1.7 };
const DAY = { skyTop: colour(0x7f8cd0), skyBottom: colour(0xb4b6e0), sun: colour(0xfff0d0), sunIntensity: 2.8, hemisphereSky: colour(0xc4d4ff), hemisphereGround: colour(0x8f8ab8), hemisphereIntensity: 1.3 };
const DUSK = { skyTop: colour(0x5a4f9a), skyBottom: colour(0xf09a7a), sun: colour(0xff9060), sunIntensity: 1.7, hemisphereSky: colour(0xa890c8), hemisphereGround: colour(0x5a4050), hemisphereIntensity: 1.7 };
const KEYFRAMES = [
  { hour: 0, ...NIGHT }, { hour: 4.5, ...NIGHT }, { hour: 6.5, ...DAWN }, { hour: 9, ...DAY },
  { hour: 16, ...DAY }, { hour: 18.5, ...DUSK }, { hour: 20.5, ...NIGHT }, { hour: 24, ...NIGHT },
];

// What each season looks like, indexed by SEASON. growth: height of grass and small plants; leafDrop: share of
// deciduous leaf clumps missing; drifting: the petals, leaves or flakes in the air under a clear sky.
export const SEASONS = [
  { grassTint: colour(0xf0ffd0), groundColour: colour(COLOURS.groundSpringColour), autumn: 0, leafDrop: 0.15, snow: 0, growth: 0.6, drifting: { count: 90, colour: colour(0xffc4dc) } },
  { grassTint: colour(0xffffff), groundColour: colour(COLOURS.groundSummerColour), autumn: 0, leafDrop: 0, snow: 0, growth: 1, drifting: { count: 0, colour: colour(0xffffff) } },
  { grassTint: colour(0xffd890), groundColour: colour(COLOURS.groundAutumnColour), autumn: 1, leafDrop: 0.22, snow: 0, growth: 0.95, drifting: { count: 110, colour: colour(0xf09030) } },
  { grassTint: colour(0xc8dce8), groundColour: colour(COLOURS.groundWinterColour), autumn: 0.4, leafDrop: 1, snow: 0.8, growth: 0.8, drifting: { count: 60, colour: colour(0xffffff) } },
];

/** One soft pulse of a lightning flash: an 80 ms rise, then a quick decay. */
const flashPulse = (/** @type {number} */ seconds) => (seconds > 0 ? Math.min(1, seconds / 0.08) * Math.exp(-seconds * 7) : 0);

export class Sky {
  /** @param {THREE.Scene} scene @param {THREE.WebGLRenderer} renderer @param {import('../island/island.js').Island} island @param {import('../../types').Environment} environment */
  constructor(scene, renderer, island, environment) {
    this.environment = environment;
    this.island = island;
    this.night = 0; // 0 by day, 1 at night
    this.sunDirection = new THREE.Vector3(0, 1, 0);
    /** The weather in effect right now (a WEATHER_TYPE, never CHANGING) and how strong it is, 0..1. */
    this.weather = WEATHER_TYPE.CLEAR;
    this.weatherStrength = 0;
    this.secondsToLightning = 4; // counted down in heavy rain only
    this.lastFlashTime = -100;   // uTime of the last lightning flash
    /** Called when lightning strikes: onThunder(delaySeconds, volume). Set by world.js. */
    /** @type {((delaySeconds: number, volume: number) => void) | null} */
    this.onThunder = null;
    // lightning: a directional light that is always in the scene (dark between strikes), so a strike never recompiles shaders
    this.lightning = new THREE.DirectionalLight(0xdfe6ff, 0);
    scene.add(this.lightning);
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches; // no flashing light for those who asked for none
    this.weatherClock = Math.random() * 1000; // living weather: a random start, so sessions do not all open with the same weather
    // the season as shown: every value eases towards the chosen season (update), so switching feels like a slow dissolve
    const start = SEASONS[environment.season];
    this.season = {
      grassTint: start.grassTint.clone(), groundColour: start.groundColour.clone(),
      autumn: start.autumn, leafDrop: start.leafDrop, snow: start.snow, growth: start.growth,
      lateFlowers: 0, flowers: 0, butterflies: 0, fireflies: 0, // 0..1: how much of each is out (set by the first update)
      ice: +(environment.season === SEASON.WINTER),
    };

    this.fog = new THREE.FogExp2(0x8c8db8, 0.006);
    scene.fog = this.fog;
    this.hemisphere = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 2); // below the horizon the same light is the moon
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const shadowReach = ISLAND_RADIUS + 3; // the shadow map covers the island and what overhangs its rim
    Object.assign(this.sun.shadow.camera, { left: -shadowReach, right: shadowReach, top: shadowReach, bottom: -shadowReach, near: 1, far: 70 });
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    scene.add(this.hemisphere, this.sun, this.sun.target);

    // --- sky dome: gradient + sun/moon glow + stars
    this.skyTopColour = colour(0);
    this.skyBottomColour = colour(0); // also the colour of the fog and of the clouds below the island
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(90, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uTop: { value: this.skyTopColour }, uBot: { value: this.skyBottomColour }, uSun: { value: this.sunDirection }, uSunCol: { value: colour(0) },
        uNight: { value: 0 }, uMoon: { value: 0 }, uTime: sharedUniforms.uTime },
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

    // --- precipitation, or drifting petals and leaves: one point cloud animated in the vertex shader
    const positions = new Float32Array(PRECIPITATION_PARTICLES * 3), seeds = new Float32Array(PRECIPITATION_PARTICLES);
    for (let i = 0; i < PRECIPITATION_PARTICLES; i++) {
      positions.set([(Math.random() - 0.5) * PRECIPITATION_BOX, Math.random() * 16, (Math.random() - 0.5) * PRECIPITATION_BOX], i * 3);
      seeds[i] = Math.random();
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    this.precipitationMaterial = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: sharedUniforms.uTime, uWind: sharedUniforms.uWind, uWindDir: sharedUniforms.uWindDir, uFall: { value: 1 }, uSize: { value: 1 },
        uStreak: { value: 0 }, uSpread: { value: 1 }, uCol: { value: colour(0xffffff) }, uAlpha: { value: 0.8 }, uScale: { value: 500 } },
      vertexShader: /* glsl */ `
        uniform float uTime, uWind, uFall, uSize, uScale, uStreak, uSpread; uniform vec2 uWindDir; attribute float aSeed; varying float vS;
        void main() {
          vec3 p = position; vS = aSeed;
          float fallen = uTime * uFall * (0.7 + 0.6 * aSeed);
          p.y = mod(p.y - fallen, 16.0) - 4.0;
          float lean = uStreak > 0.5 ? 0.25 : 1.0;
          p.xz += uWindDir * uWind * lean * (12.0 - p.y) * 0.35
                + (1.0 - uStreak) * vec2(sin(uTime * 0.9 + aSeed * 40.0), cos(uTime * 0.7 + aSeed * 23.0)) * 0.5;
          p.xz = mod(p.xz + ${(PRECIPITATION_BOX / 2).toFixed(1)}, ${PRECIPITATION_BOX.toFixed(1)}) - ${(PRECIPITATION_BOX / 2).toFixed(1)};
          p = vec3(p.x, p.y - 4.0, p.z) * uSpread + vec3(0.0, 4.0, 0.0); // the box grows with the camera's distance, so from afar it rains in the whole sky, not in a box
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = uSize * uSpread * (0.6 + 0.8 * aSeed) * uScale / -mv.z;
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
    this.precipitation = new THREE.Points(geometry, this.precipitationMaterial);
    this.precipitation.frustumCulled = false;
    this.precipitation.renderOrder = 3;
    scene.add(this.precipitation);

    this.resize(renderer);
    this.update(0, true);
  }

  /** @param {THREE.WebGLRenderer} renderer */
  resize(renderer) {
    // point sprites are sized in device pixels
    this.precipitationMaterial.uniforms.uScale.value = renderer.domElement.height * 0.5 * 0.2;
  }

  /** Per frame. snap: jump to the chosen season instead of easing towards it. @param {number} dt @param {boolean} [snap] */
  update(dt, snap = false) {
    const environment = this.environment, dome = this.dome.material.uniforms;
    if (environment.dayCycle) environment.time = (environment.time + dt * 24 / DAY_CYCLE_SECONDS) % 24;

    // --- time of day: blend the two nearest keyframes
    let index = 0;
    while (KEYFRAMES[index + 1].hour < environment.time) index++;
    const from = KEYFRAMES[index], to = KEYFRAMES[index + 1], blend = (environment.time - from.hour) / (to.hour - from.hour);
    this.skyTopColour.lerpColors(from.skyTop, to.skyTop, blend);
    this.skyBottomColour.lerpColors(from.skyBottom, to.skyBottom, blend);
    this.sun.color.lerpColors(from.sun, to.sun, blend);
    this.hemisphere.color.lerpColors(from.hemisphereSky, to.hemisphereSky, blend);
    this.hemisphere.groundColor.lerpColors(from.hemisphereGround, to.hemisphereGround, blend);

    // sun path: rises at 6, sets at 18, tilted so noon light is never straight down
    const elevation = (environment.time - 6) / 12 * Math.PI, azimuth = environment.sunAzimuth * Math.PI / 180;
    this.sunDirection.set(Math.cos(elevation) * Math.cos(azimuth) - 0.35 * Math.sin(azimuth), Math.sin(elevation), Math.cos(elevation) * Math.sin(azimuth) + 0.35 * Math.cos(azimuth)).normalize();
    const sunHeight = this.sunDirection.y;
    this.night = smoothstep(-sunHeight, -0.1, 0.2);
    const lightDirection = sunHeight >= 0 ? this.sunDirection : this.sunDirection.clone().negate(); // below the horizon the moon takes over
    this.sun.position.copy(lightDirection).multiplyScalar(35);

    // --- weather
    this.updateWeatherInEffect(dt, snap);
    const weather = this.weather, strength = this.weatherStrength;
    const raining = weather === WEATHER_TYPE.RAIN, snowing = weather === WEATHER_TYPE.SNOW;
    const daylight = raining ? 1 - 0.6 * strength : weather ? 1 - 0.35 * strength : 1; // clouds dim the light
    if (weather) {
      this.skyTopColour.lerp(OVERCAST, 0.55 * strength * (1 - 0.6 * this.night));
      this.skyBottomColour.lerp(OVERCAST, 0.65 * strength * (1 - 0.6 * this.night));
    }
    this.sun.intensity = lerp(from.sunIntensity, to.sunIntensity, blend) * smoothstep(Math.abs(sunHeight), 0, 0.12) * daylight;
    this.hemisphere.intensity = lerp(from.hemisphereIntensity, to.hemisphereIntensity, blend) * (0.6 + 0.4 * daylight);
    this.updateLightning(dt);

    dome.uSunCol.value.copy(this.sun.color).multiplyScalar(daylight * daylight);
    dome.uSun.value = lightDirection;
    dome.uMoon.value = sunHeight < 0 ? 1 : 0;
    dome.uNight.value = this.night * (weather ? 1 - strength : 1); // stars
    this.fog.color.copy(this.skyBottomColour);
    this.fog.density = 0.006 + (weather === WEATHER_TYPE.MIST ? 0.06 : weather ? 0.015 : 0) * strength;
    const water = this.island.waterMaterial.uniforms;
    water.uSky.value.copy(this.skyTopColour);
    water.uRain.value = raining ? strength : 0;
    water.uLight.value.copy(this.hemisphere.color).multiplyScalar(0.45 * this.hemisphere.intensity).addScalar(0.12 + 0.3 * (1 - this.night) * daylight);

    // --- season: every value eases towards its target
    const target = SEASONS[environment.season], ease = snap ? 1 : 1 - Math.exp(-dt * SEASON_EASE);
    const season = this.season;
    season.grassTint.lerp(target.grassTint, ease);
    season.groundColour.lerp(target.groundColour, ease);
    season.autumn = lerp(season.autumn, target.autumn, ease);
    season.leafDrop = lerp(season.leafDrop, target.leafDrop, ease);
    season.snow = lerp(season.snow, Math.max(target.snow, snowing ? 0.75 * strength : 0), ease * 0.5); // snowfall whitens any season
    season.growth = lerp(season.growth, target.growth, ease);
    // living things: flowers bloom in spring and summer (a few kinds last through autumn), none in winter;
    // butterflies and moths are out in spring and summer, fireflies in summer only, from evening to early morning; none fly in rain, snow or wind
    const fairWeather = +(!raining && !snowing) * (1 - smoothstep(environment.wind, 0.8, 1.2));
    season.lateFlowers = lerp(season.lateFlowers, +(environment.season < SEASON.WINTER), ease);
    season.flowers = lerp(season.flowers, +(environment.season < SEASON.AUTUMN), ease);
    season.butterflies = lerp(season.butterflies, +(environment.season < SEASON.AUTUMN) * fairWeather, ease);
    const fireflyHours = +(environment.time >= FIREFLY.from || environment.time < FIREFLY.until); // evening to early morning (the author's rule)
    season.fireflies = lerp(season.fireflies, +(environment.season === SEASON.SUMMER) * fairWeather * fireflyHours, ease);
    // water freezes in winter only: snowfall in other seasons whitens the ground but leaves ponds open
    season.ice = lerp(season.ice, +(environment.season === SEASON.WINTER), ease * 0.5);
    sharedUniforms.uGrassTint.value.copy(season.grassTint);
    this.island.groundColour.copy(season.groundColour);
    sharedUniforms.uAutumn.value = season.autumn;
    sharedUniforms.uLeafDrop.value = season.leafDrop;
    sharedUniforms.uSnow.value = season.snow;
    sharedUniforms.uGrow.value = season.growth;
    sharedUniforms.uBloom.value.set(season.lateFlowers, season.flowers);
    sharedUniforms.uFly.value.set(season.butterflies, season.fireflies);
    sharedUniforms.uIce.value = season.ice;

    // --- wind: rain makes it gustier
    const windAngle = environment.windDirection * Math.PI / 180;
    sharedUniforms.uWind.value = environment.wind * (raining ? 1 + 0.5 * strength : 1);
    sharedUniforms.uWindDir.value.set(Math.cos(windAngle), Math.sin(windAngle));

    // --- falling particles: rain or snow, or the season's petals and leaves when the sky is clear
    const falling = this.precipitationMaterial.uniforms;
    const onset = Math.min(1, strength * 10); // living weather starts a spell near zero: thin the first drops and flakes
    let count = target.drifting.count;
    if (raining) {
      count = (600 + 2900 * strength) * onset;
      falling.uFall.value = 16; falling.uSize.value = 5; falling.uStreak.value = 1; falling.uCol.value.set(0xb8c8ff); falling.uAlpha.value = 0.4;
    } else if (snowing) {
      count = (400 + 3000 * strength) * onset;
      falling.uFall.value = 1.3; falling.uSize.value = 1.5; falling.uStreak.value = 0; falling.uCol.value.set(0xffffff); falling.uAlpha.value = 0.85;
    } else {
      falling.uFall.value = 0.8; falling.uSize.value = 1.7; falling.uStreak.value = 0; falling.uCol.value.copy(target.drifting.colour); falling.uAlpha.value = 0.8;
      if (weather === WEATHER_TYPE.MIST) count *= 0.5;
    }
    this.precipitation.geometry.setDrawRange(0, count | 0);
    falling.uSpread.value = 1 + WEATHER.far * Math.max(0, camera.position.length() / (PRECIPITATION_BOX * 0.6) - 1); // at 0.6 of its width away the box still fills the view
  }

  /**
   * Work out the weather in effect: the player's choice, or what the living weather has arrived at. It never jumps
   * (the author: real weather does not): what is there dies down first, then the next kind builds up.
   * @param {number} dt @param {boolean} snap jump to the wanted weather at once
   */
  updateWeatherInEffect(dt, snap) {
    const environment = this.environment;
    let wanted = environment.weather, strength = environment.weather ? environment.intensity : 0;
    if (environment.weather === WEATHER_TYPE.CHANGING) {
      // one slowly drifting "humidity" value: high = rain (snow in winter), low = mist, in between = clear.
      // Each spell ramps up from zero; the Intensity slider caps how rough it gets.
      const clock = this.weatherClock += dt * WEATHER.pace;
      const humidity = 0.5 + 0.5 * (0.5 * Math.sin(clock / 31) + 0.3 * Math.sin(clock / 17 + 1.3) + 0.2 * Math.sin(clock / 7.3 + 4));
      const wet = clamp((humidity - 1 + WEATHER.wet) / 0.2, 0, 1), misty = clamp((WEATHER.mist - humidity) / 0.1, 0, 1);
      wanted = wet ? (environment.season === SEASON.WINTER ? WEATHER_TYPE.SNOW : WEATHER_TYPE.RAIN) : misty ? WEATHER_TYPE.MIST : WEATHER_TYPE.CLEAR;
      strength = (wet || misty) * environment.intensity;
    }
    if (snap || this.weatherStrength <= 0) this.weather = wanted;
    const goal = this.weather === wanted ? strength : 0, step = snap ? 1 : dt / Math.max(WEATHER.change, 0.01);
    this.weatherStrength += clamp(goal - this.weatherStrength, -step, step);
  }

  /** Thunderstorm: in heavy rain lightning strikes from a random side (two soft pulses, no hard flicker) and thunder follows. @param {number} dt */
  updateLightning(dt) {
    const now = sharedUniforms.uTime.value;
    if (this.weather === WEATHER_TYPE.RAIN && this.weatherStrength >= STORM.from && (this.secondsToLightning -= dt) <= 0) {
      this.secondsToLightning = STORM.gap * (0.4 + 1.2 * Math.random());
      this.lastFlashTime = now;
      const side = Math.random() * 6.283; // every strike comes from its own side and lights that side of the island
      this.lightning.position.set(Math.cos(side) * 20, 3 + 7 * Math.random(), Math.sin(side) * 20); // low in the sky, so the lit side stands out
      const delay = 1 + 3 * Math.random(); // a longer wait = a more distant, quieter strike
      this.onThunder?.(delay, STORM.thunder * 2 / (1 + delay));
    }
    const sinceFlash = now - this.lastFlashTime;
    const flash = this.reducedMotion ? 0 : STORM.flash * (flashPulse(sinceFlash) + 0.7 * flashPulse(sinceFlash - 0.25));
    this.lightning.intensity = flash * 9;
    if (flash > 0.001) {
      this.skyTopColour.lerp(LIGHTNING_WHITE, Math.min(0.6, flash * 0.5));
      this.skyBottomColour.lerp(LIGHTNING_WHITE, Math.min(0.6, flash * 0.6));
      this.hemisphere.intensity += flash * 0.3; // a little fill light; the lightning light does the rest
    }
  }
}

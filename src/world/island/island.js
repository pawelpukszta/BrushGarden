// The floating island: ground, water surface, cliff, rim boulders and grass fringe.
import * as THREE from 'three';
import { ISLAND_K, MASK_HALF } from '../../config/island.js';
import { U } from '../garden/foliageMaterial.js';
import { Pool } from '../garden/instancePool.js';
import { NOISE } from '../shaderChunks.js';
import { edgeR, outlineFan, polarGrid } from './outline.js';
import { Mask } from './paintMask.js';
import { Terrain } from './terrain.js';

export class Island {
  constructor(scene) {
    this.dirt = new Mask();
    this.water = new Mask();
    this.groundColor = new THREE.Color(0x4f8f34);
    const maskUniforms = { uDirt: { value: this.dirt.texture }, uWater: { value: this.water.texture } };

    // --- ground: grass / soil blend driven by the masks
    const ground = new THREE.MeshLambertMaterial();
    ground.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, maskUniforms, { uSnow: U.uSnow, uTrack: U.uTrack, uTrackDepth: U.uTrackDepth, uGround: { value: this.groundColor } });
      s.vertexShader = 'varying vec2 vXZ;\n' + s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nvXZ = position.xz;');
      s.fragmentShader = `uniform sampler2D uDirt, uWater, uTrack; uniform float uSnow, uTrackDepth; uniform vec3 uGround; varying vec2 vXZ;${NOISE}\n`
        + s.fragmentShader.replace('#include <color_fragment>', /* glsl */ `
        vec2 muv = vXZ / ${(2 * MASK_HALF).toFixed(1)} + 0.5;
        float n = bgNoise(vXZ * 1.6) * 0.6 + bgNoise(vXZ * 6.0) * 0.4;
        vec3 soil = vec3(0.56, 0.34, 0.19) * (0.85 + 0.3 * n);
        vec3 c = uGround * (0.85 + 0.3 * n);
        // tracks in snow: pressed snow is packed and shadowed, with a paler ridge pushed up along its edge
        float tr = texture2D(uTrack, muv).r * uTrackDepth;
        // an almost even snow cover in the same colour as the drift sheet (effects/snowdrifts.js): stronger mottling read as
        // stains wherever erased plants uncovered the ground
        vec3 cover = mix(vec3(0.87, 0.905, 0.99), vec3(0.9, 0.93, 1.0), bgNoise(vXZ * 0.8 + 11.0));
        vec3 snow = mix(cover, vec3(0.58, 0.66, 0.86), tr) + vec3(0.07, 0.06, 0.0) * smoothstep(0.05, 0.2, tr) * smoothstep(0.5, 0.2, tr);
        c = mix(c, snow, min(uSnow * 1.3, 1.0) * (1.0 - 0.25 * tr)); // winter (0.8) covers the ground completely: no tint showing through
        c = mix(c, soil, smoothstep(0.3, 0.6, texture2D(uDirt, muv).r + (n - 0.5) * 0.25));
        float wet = texture2D(uWater, muv).r;
        c = mix(c, vec3(0.5, 0.42, 0.27), smoothstep(0.1, 0.3, wet) * 0.75); // sandy shore
        c = mix(c, vec3(0.2, 0.3, 0.28), smoothstep(0.3, 0.5, wet)); // pond bed
        diffuseColor.rgb = c;`);
    };
    this.top = new THREE.Mesh(polarGrid(), ground);
    this.top.receiveShadow = true;
    scene.add(this.top);
    this.terrain = new Terrain(this.water, this.top.geometry);

    // --- water surface: only drawn where the water mask is set
    this.waterMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { ...maskUniforms, uTime: U.uTime, uLight: { value: new THREE.Color(1, 1, 1) },
        uSky: { value: new THREE.Color(1, 1, 1) }, uRain: { value: 0 }, uIce: U.uIce },
      vertexShader: 'varying vec2 vXZ; void main() { vXZ = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D uWater; uniform float uTime, uRain, uIce; uniform vec3 uLight, uSky; varying vec2 vXZ;${NOISE}
        float rings(vec2 p) { // raindrop circles: one expanding ring per grid cell
          vec2 cell = floor(p), f = fract(p) - 0.5 + (vec2(bgHash(cell + 3.1), bgHash(cell + 7.7)) - 0.5) * 0.5;
          float ph = fract(uTime * 0.9 + bgHash(cell));
          return smoothstep(0.05, 0.0, abs(length(f) - ph * 0.45)) * (1.0 - ph);
        }
        void main() {
          float m = texture2D(uWater, vXZ / ${(2 * MASK_HALF).toFixed(1)} + 0.5).r;
          if (m < 0.46) discard;
          float n = bgNoise(vXZ * 2.2 + uTime * 0.15);
          // painterly ripple bands drifting across the pond
          float rip = smoothstep(0.82, 1.0, sin((vXZ.x * 0.8 + vXZ.y) * 7.0 + n * 6.0 + uTime * 1.2));
          // a few bands that follow the shoreline and lap towards it (the mask value is a distance to shore)
          rip += smoothstep(0.75, 1.0, sin(m * 38.0 + uTime * 1.4)) * smoothstep(0.95, 0.6, m) * 0.6;
          vec3 c = mix(vec3(0.16, 0.5, 0.46), vec3(0.3, 0.68, 0.6), n);
          c += rip * 0.16;
          c = mix(c, vec3(0.8, 0.95, 0.92), smoothstep(0.6, 0.5, m) * 0.55); // shore foam
          c = mix(c * uLight, uSky, 0.28); // the pond mirrors a little of the sky
          c += (rings(vXZ * 1.6) + rings(vXZ * 2.3 + 5.0)) * uRain * 0.3;
          // winter: a still sheet of ice with frosted patches, thin dark cracks and snow blown in from the shore
          float frost = bgNoise(vXZ * 1.3) * 0.6 + bgNoise(vXZ * 5.0) * 0.4;
          float crack = smoothstep(0.035, 0.0, abs(bgNoise(vXZ * 0.9 + 7.0) - 0.5)) * 0.6 + smoothstep(0.02, 0.0, abs(bgNoise(vXZ * 2.1 + 3.0) - 0.5)) * 0.35;
          vec3 ice = mix(vec3(0.6, 0.79, 0.9), vec3(0.9, 0.95, 1.0), smoothstep(0.35, 0.8, frost));
          ice = mix(ice, vec3(0.36, 0.56, 0.74), crack);
          ice = mix(ice, vec3(0.92, 0.95, 1.0), smoothstep(0.66, 0.5, m));
          c = mix(c, mix(ice * uLight, uSky, 0.3), uIce);
          gl_FragColor = vec4(c, smoothstep(0.46, 0.54, m) * mix(0.9, 0.98, uIce));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const water = new THREE.Mesh(outlineFan(0.03), this.waterMat);
    water.renderOrder = 1;
    scene.add(water);

    // --- cliff: rings shrinking downwards, soil band on top, lavender rock below
    const RINGS = 7, SEG = 56, pos = [], colr = [], idx = [];
    const soil = new THREE.Color(0x9a6a45), rock = new THREE.Color(0x8d83cf), deep = new THREE.Color(0x4b437f), c = new THREE.Color();
    for (let k = 0; k <= RINGS; k++) {
      const t = k / RINGS, shrink = 1 - Math.pow(t, 2.4) * 0.93;
      for (let i = 0; i < SEG; i++) {
        const a = (i / SEG) * Math.PI * 2;
        const jitter = k === 0 ? 1 : 0.9 + 0.2 * Math.abs(Math.sin(i * 12.3 + k * 4.1));
        const r = edgeR(a) * shrink * jitter;
        pos.push(Math.cos(a) * r, -t * 6.5 * ISLAND_K - (k ? 0.2 * Math.sin(i * 7.7 + k) : 0), Math.sin(a) * r);
        c.copy(k === 0 ? soil : rock).lerp(deep, Math.max(0, t - 0.25));
        colr.push(c.r, c.g, c.b);
        if (k < RINGS) {
          const p = k * SEG + i, q = k * SEG + ((i + 1) % SEG);
          idx.push(p, q, p + SEG, q, q + SEG, p + SEG);
        }
      }
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    cg.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
    cg.setIndex(idx);
    scene.add(new THREE.Mesh(cg, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })));

    // --- rim boulders (static instances of the pack's rocks)
    this.rim = []; // { it, pool, a }: rim decoration that waterfalls remove where water leaves the island
    const pools = [1, 2, 3].map((i) => new Pool(`Rock_Medium_${i}`, scene));
    const boulders = 2 * Math.round(48 * ISLAND_K); // as many as the rim is long, in two rows
    for (let i = 0; i < boulders; i++) {
      const row = i % 2, a = (i / boulders) * Math.PI * 2;
      const s = 1.5 + 1.1 * Math.abs(Math.sin(i * 5.3)), r = edgeR(a) * (row ? 0.94 : 1) - 0.12 * s;
      const it = { x: Math.cos(a) * r, z: Math.sin(a) * r, y: -0.36 * s - 0.08 - row * 0.8, r: i * 2.4, sx: s, sy: s };
      pools[i % 3].add(it, false);
      if (!row) this.rim.push({ it, pool: pools[i % 3], a });
    }

    // --- grass fringe hanging over the rim, so the island edge is never a hard line
    const fringe = ['Grass_Common_Tall', 'Grass_Common_Short'].map((n) => new Pool(n, scene));
    const tufts = Math.round(170 * ISLAND_K);
    for (let i = 0; i < tufts; i++) {
      const a = (i / tufts) * Math.PI * 2, r = edgeR(a) * (0.97 + 0.025 * Math.sin(i * 9.1));
      const it = { x: Math.cos(a) * r, z: Math.sin(a) * r, r: i * 1.7, sx: 1.5 + 0.5 * Math.sin(i * 3.7), sy: 0.6 + 0.3 * Math.abs(Math.sin(i * 2.3)) };
      fringe[i % 2].add(it, false);
      this.rim.push({ it, pool: fringe[i % 2], a });
    }
  }
}

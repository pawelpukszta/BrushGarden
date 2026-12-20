// The floating island: ground, water surface, cliff, rim boulders and grass fringe.
import * as THREE from 'three';
import { ISLAND_SCALE, MASK_HALF } from '../../config/island.js';
import { sharedUniforms } from '../garden/foliageMaterial.js';
import { Pool } from '../garden/instancePool.js';
import { NOISE } from '../shaderChunks.js';
import { edgeRadius, outlineFan, polarGrid } from './outline.js';
import { Mask } from './paintMask.js';
import { Terrain } from './terrain.js';

export class Island {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    this.dirt = new Mask();
    this.water = new Mask();
    this.groundColour = new THREE.Color(0x4f8f34);
    const maskUniforms = { uDirt: { value: this.dirt.texture }, uWater: { value: this.water.texture } };

    // --- ground: grass / soil blend driven by the masks
    const groundMaterial = new THREE.MeshLambertMaterial();
    groundMaterial.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, maskUniforms, { uSnow: sharedUniforms.uSnow, uTrack: sharedUniforms.uTrack, uTrackDepth: sharedUniforms.uTrackDepth, uGround: { value: this.groundColour } });
      shader.vertexShader = 'varying vec2 vXZ;\n' + shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nvXZ = position.xz;');
      shader.fragmentShader = `uniform sampler2D uDirt, uWater, uTrack; uniform float uSnow, uTrackDepth; uniform vec3 uGround; varying vec2 vXZ;${NOISE}\n`
        + shader.fragmentShader.replace('#include <color_fragment>', /* glsl */ `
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
    this.ground = new THREE.Mesh(polarGrid(), groundMaterial);
    this.ground.receiveShadow = true;
    scene.add(this.ground);
    this.terrain = new Terrain(this.water, this.ground.geometry);

    // --- water surface: only drawn where the water mask is set
    this.waterMaterial = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { ...maskUniforms, uTime: sharedUniforms.uTime, uLight: { value: new THREE.Color(1, 1, 1) },
        uSky: { value: new THREE.Color(1, 1, 1) }, uRain: { value: 0 }, uIce: sharedUniforms.uIce },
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
    const waterSurface = new THREE.Mesh(outlineFan(0.03), this.waterMaterial);
    waterSurface.renderOrder = 1;
    scene.add(waterSurface);

    // --- cliff: rings shrinking downwards, soil band on top, lavender rock below
    const RINGS = 7, SEGMENTS = 56, CLIFF_DEPTH = 6.5 * ISLAND_SCALE, positions = [], colours = [], indices = [];
    const soil = new THREE.Color(0x9a6a45), rock = new THREE.Color(0x8d83cf), deepRock = new THREE.Color(0x4b437f), colour = new THREE.Color();
    for (let ring = 0; ring <= RINGS; ring++) {
      const depth = ring / RINGS, shrink = 1 - Math.pow(depth, 2.4) * 0.93;
      for (let i = 0; i < SEGMENTS; i++) {
        const angle = (i / SEGMENTS) * Math.PI * 2;
        const jitter = ring === 0 ? 1 : 0.9 + 0.2 * Math.abs(Math.sin(i * 12.3 + ring * 4.1));
        const radius = edgeRadius(angle) * shrink * jitter;
        positions.push(Math.cos(angle) * radius, -depth * CLIFF_DEPTH - (ring ? 0.2 * Math.sin(i * 7.7 + ring) : 0), Math.sin(angle) * radius);
        colour.copy(ring === 0 ? soil : rock).lerp(deepRock, Math.max(0, depth - 0.25));
        colours.push(colour.r, colour.g, colour.b);
        if (ring < RINGS) {
          const here = ring * SEGMENTS + i, next = ring * SEGMENTS + ((i + 1) % SEGMENTS);
          indices.push(here, next, here + SEGMENTS, next, next + SEGMENTS, here + SEGMENTS);
        }
      }
    }
    const cliffGeometry = new THREE.BufferGeometry();
    cliffGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    cliffGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    cliffGeometry.setIndex(indices);
    scene.add(new THREE.Mesh(cliffGeometry, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })));

    // --- rim boulders (static instances of the pack's rocks)
    /** Rim decoration ({ item, pool, angle }) that the waterfalls take away where water leaves the island. */
    /** @type {{ item: import('../../types').PoolItem, pool: Pool, angle: number }[]} */
    this.rim = [];
    const boulderPools = [1, 2, 3].map((variant) => new Pool(`Rock_Medium_${variant}`, scene));
    const boulderCount = 2 * Math.round(48 * ISLAND_SCALE); // as many as the rim is long, in two rows
    for (let i = 0; i < boulderCount; i++) {
      const lowerRow = i % 2, angle = (i / boulderCount) * Math.PI * 2;
      const scale = 1.5 + 1.1 * Math.abs(Math.sin(i * 5.3)), radius = edgeRadius(angle) * (lowerRow ? 0.94 : 1) - 0.12 * scale;
      const item = { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius, y: -0.36 * scale - 0.08 - lowerRow * 0.8, rotation: i * 2.4, scale, scaleY: scale };
      boulderPools[i % 3].add(item, false);
      if (!lowerRow) this.rim.push({ item, pool: boulderPools[i % 3], angle });
    }

    // --- grass fringe hanging over the rim, so the island edge is never a hard line
    const fringePools = ['Grass_Common_Tall', 'Grass_Common_Short'].map((modelName) => new Pool(modelName, scene));
    const tuftCount = Math.round(170 * ISLAND_SCALE);
    for (let i = 0; i < tuftCount; i++) {
      const angle = (i / tuftCount) * Math.PI * 2, radius = edgeRadius(angle) * (0.97 + 0.025 * Math.sin(i * 9.1));
      const item = { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius, rotation: i * 1.7, scale: 1.5 + 0.5 * Math.sin(i * 3.7), scaleY: 0.6 + 0.3 * Math.abs(Math.sin(i * 2.3)) };
      fringePools[i % 2].add(item, false);
      this.rim.push({ item, pool: fringePools[i % 2], angle });
    }
  }
}

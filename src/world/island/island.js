// The floating island: ground, water surface, cliff, rim boulders and grass fringe.
import * as THREE from 'three';
import { ISLAND_SCALE, MASK_HALF } from '../../config/island.js';
import { COLOURS, WATER, WAVE } from '../../config/tuning.js';
import { sharedUniforms } from '../garden/foliageMaterial.js';
import { Pool } from '../garden/instancePool.js';
import { NOISE, mistChunk, MIST_WORLD_POSITION } from '../shaderChunks.js';
import { cliffGeometry } from './cliff.js';
import { edgeRadius, outlineFan, polarGrid } from './outline.js';
import { Mask } from './paintMask.js';
import { Terrain, WATER_EDGE } from './terrain.js';

export class Island {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    this.dirt = new Mask();
    this.water = new Mask();
    this.groundColour = new THREE.Color(COLOURS.groundSummerColour);
    const maskUniforms = { uDirt: { value: this.dirt.texture }, uWater: { value: this.water.texture } };
    const { uMist, uMistCol, uMistMask, uMistTime } = sharedUniforms, mistUniforms = { uMist, uMistCol, uMistMask, uMistTime };
    const MIST = mistChunk(2 * MASK_HALF);

    // --- ground: grass / soil blend driven by the masks
    const groundMaterial = new THREE.MeshLambertMaterial();
    groundMaterial.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, maskUniforms, mistUniforms, { uSnow: sharedUniforms.uSnow, uTrack: sharedUniforms.uTrack, uTrackDepth: sharedUniforms.uTrackDepth, uGround: { value: this.groundColour } });
      shader.vertexShader = 'varying vec2 vXZ; varying vec3 vMistPos;\n' + shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nvXZ = position.xz;').replace('#include <fog_vertex>', `#include <fog_vertex>\n${MIST_WORLD_POSITION}`);
      shader.fragmentShader = `uniform sampler2D uDirt, uWater, uTrack; uniform float uSnow, uTrackDepth; uniform vec3 uGround; varying vec2 vXZ; varying vec3 vMistPos;${NOISE}${MIST}\n`
        + shader.fragmentShader.replace('#include <fog_fragment>', 'gl_FragColor.rgb = bgMist(gl_FragColor.rgb, vMistPos);\n#include <fog_fragment>').replace('#include <color_fragment>', /* glsl */ `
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
        c = mix(c, vec3(0.62, 0.55, 0.38) * (0.9 + 0.2 * n), smoothstep(0.3, 0.5, wet)); // the bed: pale sand, seen through the water
        diffuseColor.rgb = c;`);
    };
    this.ground = new THREE.Mesh(polarGrid(), groundMaterial);
    this.ground.receiveShadow = true;
    // The ground is one sheet: it has to stop the light from both sides, or light from below would reach the garden
    // and light from above the rock under it.
    this.ground.castShadow = true;
    groundMaterial.shadowSide = THREE.DoubleSide;
    scene.add(this.ground);
    this.terrain = new Terrain(this.water, this.ground.geometry);

    // --- water surface: only drawn where the water mask is set
    this.waterMaterial = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { ...maskUniforms, ...mistUniforms, uTime: sharedUniforms.uTime, uLight: { value: new THREE.Color(1, 1, 1) },
        uHeight: { value: this.terrain.heightMap }, uShallow: { value: new THREE.Color() }, uDeep: { value: new THREE.Color() }, uDepthLook: { value: new THREE.Vector3() }, // uDepthLook: clear, deepAt, mirror
        uSky: { value: new THREE.Color(1, 1, 1) }, uRain: { value: 0 }, uIce: sharedUniforms.uIce,
        // waves: the wind's own uniforms (so the crests travel with the gusts in the grass) and the pointer trail's field
        uWind: sharedUniforms.uWind, uWindDir: sharedUniforms.uWindDir, uGustPos: sharedUniforms.uGustPos, uGust: sharedUniforms.uGust, uGustMap: sharedUniforms.uGustMap,
        uField: sharedUniforms.uField, uWave: { value: new THREE.Vector4() }, // uWave: wind, calm, length, cursor
        uStand: { value: null }, uContact: { value: new THREE.Vector4() }, uFoamEdge: { value: 0.9 } }, // what stands in the water, and its foam, rings, speed, count: effects/waterContact.js
      vertexShader: 'varying vec2 vXZ; void main() { vXZ = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D uWater, uHeight, uStand, uGustMap, uField; uniform vec4 uContact, uWave, uGust; uniform vec2 uWindDir, uGustPos; uniform float uWind; uniform float uFoamEdge, uTime, uRain, uIce; uniform vec3 uLight, uSky, uShallow, uDeep; uniform vec3 uDepthLook; varying vec2 vXZ;${NOISE}${MIST}
        float rings(vec2 p) { // raindrop circles: one expanding ring per grid cell
          vec2 cell = floor(p), f = fract(p) - 0.5 + (vec2(bgHash(cell + 3.1), bgHash(cell + 7.7)) - 0.5) * 0.5;
          float ph = fract(uTime * 0.9 + bgHash(cell));
          return smoothstep(0.05, 0.0, abs(length(f) - ph * 0.45)) * (1.0 - ph);
        }
        void main() {
          vec2 muv = vXZ / ${(2 * MASK_HALF).toFixed(1)} + 0.5;
          float m = texture2D(uWater, muv).r;
          if (m < ${WATER_EDGE}) discard;
          float deep = smoothstep(0.0, uDepthLook.y, -texture2D(uHeight, muv).r); // 0 at the bank, 1 where the bed is out of sight
          float n = bgNoise(vXZ * 2.2 + uTime * 0.15);
          // crests across the wind that travel with it: few and faint on a calm pond, many in a strong wind, and stronger
          // where a gust passes (the gust map and its travel are the grass's own, so water and meadow show one wind)
          vec2 downwind = vXZ - uGustPos, across = vec2(-uWindDir.y, uWindDir.x);
          float gust = texture2D(uGustMap, vec2(dot(downwind, uWindDir), dot(downwind, across) / uGust.z) / (uGust.y * 64.0)).r;
          float windy = smoothstep(0.0, 1.6, uWind);
          float crest = sin(dot(downwind, uWindDir) * 6.283 / uWave.z + n * 5.0 + sin(dot(vXZ, across) * 1.7) * 1.4 + uTime * 0.4);
          float rip = smoothstep(mix(0.9, 0.55, windy), 1.0, crest) * mix(uWave.y, 1.0, windy * (0.5 + 0.5 * gust)) * uWave.x;
          // the cursor sweeping over water leaves ripples: contour lines of the pointer trail's field, which fades by itself
          float swept = length(texture2D(uField, muv).rg * 255.0 - 128.0) / 63.5;
          rip += smoothstep(0.55, 1.0, sin(swept * 16.0 - uTime * 5.0)) * smoothstep(0.03, 0.25, swept) * uWave.w * (1.0 - uIce);
          // a few bands that follow the shoreline and lap towards it (the mask value is a distance to shore)
          rip += smoothstep(0.75, 1.0, sin(m * 38.0 + uTime * 1.4)) * smoothstep(0.95, 0.6, m) * 0.1;
          vec3 c = mix(uShallow, uDeep, deep) * (0.85 + 0.3 * n);
          c += rip;
          c = mix(c, vec3(0.8, 0.95, 0.92), smoothstep(0.6, 0.5, m) * 0.55); // shore foam
          // what stands in the water: broken foam hugging it, and rings that travel away and fade (stand: 1 at the thing, 0 out of its reach)
          float stand = texture2D(uStand, muv).r;
          float foam = smoothstep(uFoamEdge, mix(uFoamEdge, 1.0, 0.35), stand + (bgNoise(vXZ * 9.0 + uTime * 0.3) - 0.5) * (1.0 - uFoamEdge)) * uContact.x * (1.0 - uIce);
          float ripple = smoothstep(0.7, 1.0, sin(stand * uContact.w * 6.283 + uTime * uContact.z)) * smoothstep(0.02, 0.25, stand) * stand * uContact.y * (1.0 - uIce);
          c = mix(c, vec3(0.92, 0.98, 0.96), min(ripple, 1.0));
          c = mix(c * uLight, uSky, uDepthLook.z); // the pond mirrors a little of the sky
          c = mix(c, min(uLight * 1.5, vec3(0.97)), foam); // foam is white: it takes the light, not the water's or the sky's colour
          c += (rings(vXZ * 1.6) + rings(vXZ * 2.3 + 5.0)) * uRain * 0.3;
          // winter: a still sheet of ice with frosted patches, thin dark cracks and snow blown in from the shore
          float frost = bgNoise(vXZ * 1.3) * 0.6 + bgNoise(vXZ * 5.0) * 0.4;
          float crack = smoothstep(0.035, 0.0, abs(bgNoise(vXZ * 0.9 + 7.0) - 0.5)) * 0.6 + smoothstep(0.02, 0.0, abs(bgNoise(vXZ * 2.1 + 3.0) - 0.5)) * 0.35;
          vec3 ice = mix(vec3(0.6, 0.79, 0.9), vec3(0.9, 0.95, 1.0), smoothstep(0.35, 0.8, frost));
          ice = mix(ice, vec3(0.36, 0.56, 0.74), crack);
          ice = mix(ice, vec3(0.92, 0.95, 1.0), smoothstep(0.66, 0.5, m));
          c = mix(c, mix(ice * uLight, uSky, 0.3), uIce);
          gl_FragColor = vec4(bgMist(c, vec3(vXZ.x, 0.0, vXZ.y)), smoothstep(${WATER_EDGE}, 0.54, m) * mix(max(mix(1.0 - uDepthLook.x, 0.95, deep), max(foam, ripple)), 0.98, uIce));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const waterSurface = new THREE.Mesh(outlineFan(0.03), this.waterMaterial);
    waterSurface.renderOrder = 1;
    scene.add(waterSurface);

    // --- cliff (world/island/cliff.js): flat shaded, coloured per face
    this.cliff = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    /** Brightness of the rock under the island, 0..1: the sky lowers it when the sun is low or down (CLIFF.lowSun). */
    this.cliffShade = sharedUniforms.uCliffShade; // the rim boulders read it too
    this.cliff.castShadow = this.cliff.receiveShadow = true;
    this.cliff.material.shadowSide = THREE.DoubleSide;
    this.cliff.material.onBeforeCompile = (shader) => {
      shader.uniforms.uCliffShade = this.cliffShade;
      shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying float vCliffY;\nvoid main() {\n  vCliffY = position.y;');
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'uniform float uCliffShade; varying float vCliffY;\nvoid main() {')
        // the placed lights have no shadows, and the ground between them and the rock would stop their light: the rock ignores them
        .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replaceAll('NUM_POINT_LIGHTS', '0'))
        // the shade dims the light of the sky only: a light put under the island lights the rock in full.
        // The lip stays as bright as the ground it borders; the shade sets in over the first 1.5 units below it
        .replace('vec3 outgoingLight =', 'reflectedLight.indirectDiffuse *= mix(uCliffShade, 1.0, smoothstep(-1.5, 0.0, vCliffY));\nvec3 outgoingLight =');
    };
    this.rebuildCliff();
    scene.add(this.cliff);

    // --- rim boulders (static instances of the pack's rocks)
    /** Rim decoration ({ item, pool, angle }) that the waterfalls take away where water leaves the island. */
    /** @type {{ item: import('../../types').PoolItem, pool: Pool, angle: number }[]} */
    this.rim = [];
    const boulderPools = [1, 2, 3].map((variant) => new Pool(`Rock_Medium_${variant}`, scene));
    // Sunk half-way into the wall at different heights, so they read as rock growing out of the island, not as stones laid on a shelf.
    const boulderCount = Math.round(84 * ISLAND_SCALE);
    for (let i = 0; i < boulderCount; i++) {
      const angle = ((i + 0.4 * Math.sin(i * 3.1)) / boulderCount) * Math.PI * 2;
      const drop = Math.pow(Math.abs(Math.sin(i * 7.9)), 3); // most sit right under the rim, a few lower down the wall
      const scale = (1.5 + 1.8 * Math.abs(Math.sin(i * 5.3))) * (1 - 0.3 * drop);
      const radius = edgeRadius(angle) - (0.34 + 0.5 * drop) * scale * ISLAND_SCALE;
      const item = { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius, y: -0.42 * scale - 0.05 - drop * 1.5 * ISLAND_SCALE,
        rotation: i * 2.4, scale, scaleY: scale * (0.8 + 0.6 * Math.abs(Math.sin(i * 1.3))), under: true };
      boulderPools[i % 3].add(item, false);
      this.rim.push({ item, pool: boulderPools[i % 3], angle });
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

  /** Put the WATER colours and depth look into the water shader (sky.js calls it every frame with the other water values). */
  showWaterLook() {
    const uniforms = this.waterMaterial.uniforms;
    uniforms.uShallow.value.set(WATER.shallowColour);
    uniforms.uDeep.value.set(WATER.deepColour);
    uniforms.uDepthLook.value.set(WATER.clear, WATER.deepAt, WATER.mirror);
    uniforms.uWave.value.set(WAVE.wind, WAVE.calm, WAVE.length, WAVE.cursor);
    sharedUniforms.uFloatDrift.value = WAVE.drift;
  }

  /** Build the cliff again from the CLIFF values (the developer panel calls this after a slider moves). */
  rebuildCliff() {
    this.cliff.geometry.dispose();
    this.cliff.geometry = cliffGeometry();
  }
}

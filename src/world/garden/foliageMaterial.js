// The shader uniforms shared across the scene, and the one shader patch applied to every painted model.
// All animation (wind sway, pop-in, leaf thinning, season tint) runs on the GPU:
// the CPU only writes instance buffers when something is painted or erased.
import * as THREE from 'three';
import { MASK_HALF } from '../../config/island.js';
import { NOISE, mistChunk, MIST_WORLD_POSITION } from '../shaderChunks.js';

// Gust map: 64 x 64 random bytes, repeated and linearly filtered = cheap tileable value noise.
const gustMap = new THREE.DataTexture(Uint8Array.from({ length: 64 * 64 * 4 }, () => Math.random() * 256), 64, 64);
gustMap.wrapS = gustMap.wrapT = THREE.RepeatWrapping;
gustMap.magFilter = gustMap.minFilter = THREE.LinearFilter;
gustMap.needsUpdate = true;

/** Uniforms shared by every material in the scene: one object per value, so setting it once reaches all shaders. */
const time = { value: 0 };
export const sharedUniforms = {
  uTime: time,
  uCliffShade: { value: 1 }, // brightness of what hangs under the island; the sky lowers it when the sun is low or down
  // mist near water (effects/pondMist.js, shaderChunks.js): uMist = (density, top, patch scale, reach); uMistTime is uTime under a name free in every shader
  uMist: { value: new THREE.Vector4(0, 1, 1, 0) },
  uMistCol: { value: new THREE.Color(1, 1, 1) },
  uMistMask: { value: /** @type {THREE.Texture | null} */ (null) },
  uMistTime: time,
  uWind: { value: 0.5 },
  uWindDir: { value: new THREE.Vector2(1, 0) },
  uSnow: { value: 0 },
  // living things follow the season and the weather (eased in sky/sky.js):
  uBloom: { value: new THREE.Vector2(1, 1) }, // flowers shown: x = late bloomers (gone in winter), y = the rest (gone from autumn)
  uFly: { value: new THREE.Vector2(1, 1) },   // x = butterflies and moths (spring, summer), y = fireflies (summer); 0 in rain, snow or wind
  uGrow: { value: 1 },                        // height of grass and small plants: young in spring, full in summer
  uIce: { value: 0 }, // 0 = open water, 1 = ponds and waterfalls frozen (winter only; eased in sky/sky.js)
  uAutumn: { value: 0 },
  uLeafDrop: { value: 0 },
  uGrassTint: { value: new THREE.Color(1, 1, 1) },
  // pointer trail (effects/pointerTrail.js): lean field texture; uBreeze = (jitter, strength, bend, flutter)
  uField: { value: /** @type {THREE.Texture | null} */ (null) },
  uBreeze: { value: new THREE.Vector4(0, 2, 1, 0.2) },
  uDriftField: { value: /** @type {THREE.Texture | null} */ (null) }, // the pointer trail's slow field for what floats (effects/pointerTrail.js)
  uFloatDrift: { value: 0.5 }, // how far floating leaves move aside under the cursor (WAVE.drift; island.js sets it)
  // tracks in snow (effects/pointerTrail.js): how deep each spot is pressed, and how strongly that shows
  uTrack: { value: /** @type {THREE.Texture | null} */ (null) },
  uTrackDepth: { value: 0.8 },
  uSnowLook: { value: new THREE.Vector2(1, 1) }, // (caps, drifts) from SNOW
  // travelling wind: uGust = (gust, size, stretch, sway) from WIND; uGustPos = how far the gusts have travelled
  uGustMap: { value: gustMap },
  uGust: { value: new THREE.Vector4() },
  uGustPos: { value: new THREE.Vector2() },
};

/** The gust map read as the GPU reads it (repeating, linearly filtered). @param {number} u @param {number} v @param {number} channel 0 = red, 1 = green */
function gustTexel(u, v, channel) {
  const data = /** @type {Uint8Array} */ (gustMap.image.data), x = u * 64 - 0.5, y = v * 64 - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const texel = (/** @type {number} */ column, /** @type {number} */ row) => data[((row & 63) * 64 + (column & 63)) * 4 + channel] / 255;
  return (texel(x0, y0) * (1 - fx) + texel(x0 + 1, y0) * fx) * (1 - fy) + (texel(x0, y0 + 1) * (1 - fx) + texel(x0 + 1, y0 + 1) * fx) * fy;
}

/**
 * How strong the travelling wind is at a spot right now, 0 (a calm patch) to 1 (a gust front): the same value the
 * plants there lean by (bgGust in the vertex shader below; keep the two in step).
 * @param {number} x @param {number} z
 */
export function gustAt(x, z) {
  const direction = sharedUniforms.uWindDir.value, gust = sharedUniforms.uGust.value;
  const fromX = x - sharedUniforms.uGustPos.value.x, fromZ = z - sharedUniforms.uGustPos.value.y, span = gust.y * 64;
  const u = (fromX * direction.x + fromZ * direction.y) / span, v = (fromZ * direction.x - fromX * direction.y) / gust.z / span;
  return THREE.MathUtils.smoothstep(gustTexel(u, v, 0) * 0.7 + gustTexel(u * 2.3 + 0.37, v * 2.3 + 0.37, 1) * 0.3, 0.3, 0.75);
}

const VERT_HEAD = /* glsl */ `
#define FIELD_SPAN ${(2 * MASK_HALF).toFixed(1)}
uniform float uTime, uWind, uLeafDrop, uWindH, uFlex;
uniform vec2 uWindDir, uGustPos;
uniform sampler2D uField, uGustMap, uTrack, uDriftField;
uniform vec4 uBreeze, uGust;
uniform float uTrackDepth, uGrow;
uniform vec2 uBloom; uniform float uIce, uFloatDrift;
attribute vec4 aInst; // x: birth time, y: fullness, z: random seed, w: 1 = hangs under the island
attribute vec3 aTint;
#if defined(BG_GRADW) || defined(BG_GRAD)
attribute vec4 color; // pack stores a base->tip gradient in vertex colour
#endif
#ifdef BG_LEAF
attribute float aCluster;
#endif
varying vec3 vTint;
varying float vGrad, vSeed, vTrack, vHead, vUnder;
varying vec3 vMistPos;
vec2 bgWind = vec2(0.0);
vec2 bgDrift = vec2(0.0); // floating leaves moved aside by the cursor
float bgHeight = 1.0;
`;

const VERT_BEGIN = /* glsl */ `
#include <begin_vertex>
// pop-in: easeOutBack over 0.45 s after the instance was painted
float bgQ = clamp((uTime - aInst.x) / 0.45, 0.0, 1.0) - 1.0;
float bgPop = 1.0 + 2.70158 * bgQ * bgQ * bgQ + 1.70158 * bgQ * bgQ;
transformed *= bgPop;
#ifdef BG_GRADW
  transformed.y *= uGrow; // grass and small plants are still short in spring
#endif
#ifdef BG_FLOATING
  // floating leaves part under the sweeping cursor and float back as the pointer trail's slow field fades: the whole leaf
  // moves along the pressed direction, turned by an angle of its own (taken from its spot, so a blossom stays on its pad)
  vec2 bgPush = (texture2D(uDriftField, instanceMatrix[3].xz / FIELD_SPAN + 0.5).rg * 255.0 - 128.0) / 63.5;
  float bgAside = (fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 2.4;
  bgDrift = mat2(cos(bgAside), sin(bgAside), -sin(bgAside), cos(bgAside)) * bgPush * smoothstep(0.02, 0.3, length(bgPush)) * uFloatDrift * (1.0 - uIce);
#endif
#ifdef BG_THIN
  transformed *= 1.0 - uIce * step(BG_THIN, aInst.z); // in winter only this share of the items is left (duckweed)
#endif
#ifdef BG_BLOOM
  transformed *= BG_BLOOM; // flowers out of season shrink away to nothing
#endif
vTint = aTint; vSeed = aInst.z; vUnder = aInst.w; vGrad = 1.0; vTrack = 0.0; vHead = 0.0;
#ifdef BG_GRAD
  vGrad = color.r;
#endif
#ifdef BG_HEAD
  vHead = 1.0 - color.a; // our own grass models mark cattails and ears with alpha 0
#endif
#ifdef BG_LEAF
  vGrad = aCluster;
  // crown fullness: whole leaf clusters collapse to a point (free on the GPU)
  if (aCluster > aInst.y * (1.0 - uLeafDrop * BG_DECID * BG_SHED)) transformed = vec3(0.0);
#endif
#ifndef BG_NOWIND
  #ifdef BG_GRADW
    float bgW = color.r;
  #else
    float bgW = clamp(position.y / uWindH, 0.0, 1.0); bgW *= bgW;
  #endif
  vec3 bgIp = instanceMatrix[3].xyz;
  #ifdef BG_GRADW
    // tracks in snow: grass and small plants stay trampled, and lose their snow, until the track fills in
    vTrack = texture2D(uTrack, bgIp.xz / FIELD_SPAN + 0.5).r * uTrackDepth;
    transformed.y *= 1.0 - 0.5 * vTrack;
  #endif
  float bgPh = dot(bgIp.xz, vec2(0.37, 0.29)) + aInst.z * 6.283;
  // travelling wind: the plant's root reads a noise map that scrolls downwind, in a frame aligned
  // with the wind and squeezed across it, so gusts arrive as wave fronts rolling over the grass
  vec2 bgQ2 = bgIp.xz - uGustPos;
  vec2 bgUv = vec2(dot(bgQ2, uWindDir), dot(bgQ2, vec2(-uWindDir.y, uWindDir.x)) / uGust.z) / (uGust.y * 64.0);
  float bgGust = smoothstep(0.3, 0.75, texture2D(uGustMap, bgUv).r * 0.7 + texture2D(uGustMap, bgUv * 2.3 + 0.37).g * 0.3);
  float bgSway = sin(uTime * 1.7 + bgPh) + 0.4 * sin(uTime * 3.3 + bgPh * 1.7 + position.y * 3.0);
  bgWind = (uWindDir * (mix(0.48, 0.12 + 1.2 * bgGust, uGust.x) + 0.4 * bgSway * uGust.w * (0.5 + bgGust))
          + vec2(-uWindDir.y, uWindDir.x) * 0.25 * uGust.w * sin(uTime * 1.1 + bgPh))
          * uWind * uFlex * bgW * uWindH * length(instanceMatrix[1].xyz) * bgPop;
  bgHeight = uWindH * length(instanceMatrix[1].xyz);
  // pointer trail: sample the lean field at the plant's root. Grass reads the fast channel (rg),
  // trees and bushes the slow one (ba). Each plant turns the fall direction by its own random
  // angle so a pressed patch looks tousled, not combed.
  vec4 bgField = (texture2D(uField, bgIp.xz / FIELD_SPAN + 0.5) * 255.0 - 128.0) / 63.5;
  #ifdef BG_GRADW
    vec2 bgLean = bgField.rg;
  #else
    vec2 bgLean = bgField.ba;
  #endif
  float bgTurn = (aInst.z - 0.5) * uBreeze.x, bgAmt = length(bgLean);
  bgLean = mat2(cos(bgTurn), sin(bgTurn), -sin(bgTurn), cos(bgTurn)) * bgLean * smoothstep(0.02, 0.5, bgAmt);
  bgWind += bgLean * uBreeze.y * (1.0 + uBreeze.w * min(1.0, bgAmt * 3.0) * sin(uTime * 11.0 + bgPh * 3.0))
          * uFlex * bgW * bgW * bgHeight * bgPop;
#endif
`;

// Wind is applied after the instance transform so every plant leans the same world direction.
const VERT_PROJECT = /* glsl */ `
vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
// Bend, don't slide: a point at height h that leans sideways by d ends at height sqrt(h*h - d*d),
// so a blade keeps its length and can lie almost flat without stretching.
float bgH = max(transformed.y, 0.0) * length(instanceMatrix[1].xyz);
float bgLen = length(bgWind);
if (bgLen > bgH * 0.97) bgWind *= bgH * 0.97 / max(bgLen, 1e-5);
mvPosition.xz += bgWind + bgDrift;
mvPosition.y -= uBreeze.z * (bgH - sqrt(max(bgH * bgH - dot(bgWind, bgWind), 0.0)));
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;
`;

const FRAG_HEAD = /* glsl */ `
varying float vUnder; uniform float uCliffShade;
// 1 on the part of a rim boulder that is below ground level: the ground would stop the placed lights there
#define bgUnder (vUnder * (1.0 - smoothstep(-0.25, 0.05, vMistPos.y)))
varying vec3 vMistPos;${NOISE}${mistChunk(2 * MASK_HALF)}
uniform float uSnow, uAutumn, uIce;
uniform vec3 uGrassTint;
uniform vec2 uSnowLook;
// autumn palette: late green -> amber (#FFC107, the widest band: the author asked for more warm yellow) -> orange ->
// copper -> brown -> red -> burgundy. Red and burgundy are the last 18 percent and for leaves only: grass and stems
// pass t * 0.82. Linear values: the sun multiplies them, so brown has to be this dark to still read as brown.
vec3 bgAutumn(float t) {
  #define BG_STEP(col, from, to) c = mix(c, col, clamp((t - from) / (to - from), 0.0, 1.0));
  vec3 c = vec3(0.3, 0.4, 0.03);
  BG_STEP(vec3(0.92, 0.5, 0.01), 0.0, 0.12)
  BG_STEP(vec3(0.79, 0.22, 0.013), 0.42, 0.56)
  BG_STEP(vec3(0.48, 0.107, 0.021), 0.56, 0.68)
  BG_STEP(vec3(0.26, 0.1, 0.024), 0.68, 0.82)
  BG_STEP(vec3(0.58, 0.032, 0.017), 0.82, 0.92)
  BG_STEP(vec3(0.22, 0.013, 0.026), 0.92, 1.0)
  return c;
}
varying vec3 vTint;
varying float vGrad, vSeed, vTrack, vHead;
uniform vec3 uHead;
`;

const FRAG_COLOR = /* glsl */ `
#include <color_fragment>
#ifdef BG_LEAF
  vec3 bgAu = bgAutumn(fract(vSeed * 7.3 + vGrad * 0.5));
  diffuseColor.rgb = mix(vTint, bgAu, uAutumn * BG_DECID) * (0.78 + 0.44 * vGrad);
  #ifdef BG_EVERGREEN
    // conifers keep their needles in winter, each in its own green, only darker (the author: darker, not greyer, and the
    // leaf colours must stay apart: an earlier version pulled them all to one hue)
    diffuseColor.rgb *= 1.0 - 0.4 * uIce;
  #endif
#endif
#ifdef BG_STONE
  // the pack paints the sides and undersides of path stones almost black: lift them, so the gaps between stones read
  // as soft shade instead of black outlines on the ground
  diffuseColor.rgb = mix(vec3(0.12, 0.125, 0.15), diffuseColor.rgb, 0.4 + 0.6 * smoothstep(0.0, 0.16, dot(diffuseColor.rgb, vec3(0.333))));
#endif
#ifdef BG_FLOATING
  // leaves frozen into the ice lose their colour (the author): washed out towards the model's winter colour
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), BG_FLOATING, 0.8), 0.85 * uIce);
#endif
#ifdef BG_FLOWER
  diffuseColor.rgb = mix(diffuseColor.rgb, vTint * (0.45 + dot(diffuseColor.rgb, vec3(0.45))), 0.85);
#endif
#if defined(BG_GRAD) && !defined(BG_GRASS)
  diffuseColor.rgb *= mix(0.5, 1.1, vGrad);
  // bushes, ferns and stems turn with the season too
  diffuseColor.rgb = mix(diffuseColor.rgb, bgAutumn(fract(vSeed * 3.7 + 0.2) * 0.82) * mix(0.4, 1.0, vGrad), uAutumn * 0.7);
#endif
#ifdef BG_GRASS
  // the pack's grass atlas mixes autumn colours; paint our own base->tip gradient instead
  diffuseColor.rgb = vTint * mix(0.22, 1.15, vGrad) * (0.85 + 0.3 * vSeed) * uGrassTint;
  // autumn: every clump dries to its own straw yellow, orange or brown
  diffuseColor.rgb = mix(diffuseColor.rgb, bgAutumn(fract(vSeed * 5.1) * 0.82) * mix(0.3, 1.05, vGrad), uAutumn * 0.8);
  #ifdef BG_HEAD
    diffuseColor.rgb = mix(diffuseColor.rgb, uHead * (0.85 + 0.3 * vSeed), step(0.5, vHead)); // cattails and ears keep their colour all year
  #endif
#endif
// snow settles on whatever faces the sky: caps on rocks and branches, clumps on leaves, more towards the tips of grass
float bgUp = dot(normalize(vNormal), normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
float bgSnow = BG_SNOW * (1.0 + uSnowLook.x * BG_CAP * (1.6 * smoothstep(0.15, 0.85, bgUp) - 0.4)) * (0.6 + 0.4 * vGrad);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 1.0), uSnow * clamp(bgSnow, 0.0, 0.92) * (1.0 - 0.7 * vTrack));
`;

// Foliage cards are double sided; without this the back faces flip their normal and go dark.
const FRAG_SOFT_NORMAL = /* glsl */ `
float faceDirection = 1.0;
vec3 normal = normalize(vNormal);
vec3 nonPerturbedNormal = normal;
`;

/**
 * Add wind, pop-in, tint, season and snow code to a built-in three.js material. Returns the material.
 * options: {
 *   kind: 'leaf' (tree crowns and bushes) | 'flower' | 'grad' (grass, stems: shaded from base to tip) | 'solid' (trunks, rocks),
 *   wind: 'grad' | 'height' | 'none', windHeight: height of the model, flex: how far it bends,
 *   grass, stone, tinted, evergreen, bush: flags, bloom: 0 none | 1 late bloomer | 2 ordinary flower }
 * @template {THREE.Material} MaterialType
 * @param {MaterialType} material
 * @param {import('../../types').FoliageShaderOptions} options
 * @returns {MaterialType}
 */
export function applyFoliageShader(material, options) {
  const defines = [];
  if (options.wind === 'none') defines.push('BG_NOWIND');
  if (options.wind === 'grad') defines.push('BG_GRADW');
  if (options.kind === 'leaf') defines.push('BG_LEAF', `BG_DECID ${options.evergreen ? '0.12' : '1.0'}`);
  if (options.kind === 'leaf' && options.evergreen) defines.push('BG_EVERGREEN');
  // bushes are leaf clumps with no branches underneath: each keeps its own share of leaves, so none vanishes in winter
  if (options.kind === 'leaf') defines.push(`BG_SHED ${options.bush ? '(0.2 + 0.4 * aInst.z)' : '1.0'}`);
  if (options.kind === 'flower' && options.tinted) defines.push('BG_FLOWER');
  if (options.kind === 'grad') defines.push('BG_GRAD');
  if (options.grass) defines.push('BG_GRASS');
  if (options.stone) defines.push('BG_STONE');
  if (options.frozen !== undefined) defines.push(`BG_FLOATING vec3(${new THREE.Color(options.frozen).toArray().map((channel) => channel.toFixed(3))})`);
  if (options.thins) defines.push(`BG_THIN ${options.thins.toFixed(2)}`);
  if (options.head !== undefined) defines.push('BG_HEAD');
  material.userData.head = { value: new THREE.Color(options.head) }; // world/colours.js repaints it
  if (options.bloom) defines.push(`BG_BLOOM uBloom.${options.bloom === 1 ? 'x' : 'y'}`);
  const softNormals = options.kind !== 'solid';
  // conifers carry less snow than other leaves, so their green stays strong in winter (the author's request)
  // leaves frozen into the ice carry almost no snow: it would hide their washed-out colour
  defines.push(`BG_SNOW ${options.frozen !== undefined ? 0.06 : options.evergreen ? 0.22 : { leaf: 0.55, flower: 0.25, grad: 0.6, solid: 0.3 }[options.kind]}`);
  defines.push(`BG_CAP ${{ leaf: '0.4', flower: '0.4', grad: '0.5', solid: '2.2' }[options.kind]}`); // how much the snow prefers upward faces
  const defineLines = defines.map((define) => `#define ${define}\n`).join('');

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedUniforms, { uWindH: { value: options.windHeight }, uFlex: { value: options.flex }, uHead: material.userData.head });
    shader.vertexShader = defineLines + VERT_HEAD + shader.vertexShader
      .replace('#include <begin_vertex>', VERT_BEGIN)
      .replace('#include <project_vertex>', VERT_PROJECT)
      .replace('#include <fog_vertex>', `#include <fog_vertex>\n${MIST_WORLD_POSITION}`);
    if (softNormals) {
      shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\nobjectNormal = normalize(objectNormal + vec3(0.0, 1.2, 0.0));');
    }
    shader.fragmentShader = defineLines + FRAG_HEAD + shader.fragmentShader.replace('#include <color_fragment>', FRAG_COLOR)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getPointLightInfo( pointLight, geometryPosition, directLight );',
        'getPointLightInfo( pointLight, geometryPosition, directLight );\ndirectLight.color *= 1.0 - bgUnder;'))
      .replace('vec3 outgoingLight =', 'reflectedLight.indirectDiffuse *= mix(1.0, uCliffShade, bgUnder);\nvec3 outgoingLight =') // as the cliff: the light of the sky only
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb = bgMist(gl_FragColor.rgb, vMistPos);\n#include <fog_fragment>');
    if (softNormals) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', FRAG_SOFT_NORMAL);
  };
  // Materials with identical defines share one compiled program.
  material.customProgramCacheKey = () => defineLines;
  return material;
}

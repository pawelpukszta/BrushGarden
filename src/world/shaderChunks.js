// GLSL snippets shared by several materials.

/** Value noise: bgNoise(vec2). */
export const NOISE = /* glsl */ `
float bgHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bgNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(bgHash(i), bgHash(i + vec2(1, 0)), f.x), mix(bgHash(i + vec2(0, 1)), bgHash(i + vec2(1, 1)), f.x), f.y);
}`;

/**
 * Mist lying on whatever is low and near water (effects/pondMist.js): bgMist(colour, world position). Needs NOISE before it.
 * No fog geometry: every surface veils itself, so the mist covers the water from any camera angle and costs no overdraw.
 * uMist = (density, top height, patch scale, reach as a mip level of the water mask); uMistWorld = vec3 world from view.
 * @param {number} span width of the area the water mask covers (world units)
 */
export const mistChunk = (span) => /* glsl */ `
uniform sampler2D uMistMask; uniform vec4 uMist; uniform vec3 uMistCol; uniform float uMistTime;
vec3 bgMist(vec3 colour, vec3 p) {
  if (uMist.x <= 0.0) return colour;
  float nearWater = smoothstep(0.04, 0.4, texture2D(uMistMask, p.xz / ${span.toFixed(1)} + 0.5, uMist.w).r);
  float low = clamp(1.0 - p.y / uMist.y, 0.0, 1.0);
  float patchy = 0.3 + 0.7 * bgNoise(p.xz * uMist.z + uMistTime * vec2(0.07, 0.04));
  return mix(colour, uMistCol, clamp(uMist.x * nearWater * low * low * patchy, 0.0, 1.0));
}`;
/** Vertex side of mistChunk for built-in materials: put after <project_vertex>; declares nothing (add "varying vec3 vMistPos;"). */
export const MIST_WORLD_POSITION = 'vMistPos = transpose(mat3(viewMatrix)) * mvPosition.xyz + cameraPosition;';

/** Every custom fragment shader must end with this, or it skips tone mapping and the output colour space. */
export const TONE_MAPPING_TAIL = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';

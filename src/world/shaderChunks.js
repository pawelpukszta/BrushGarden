// GLSL snippets shared by several materials.

/** Value noise: bgNoise(vec2). */
export const NOISE = /* glsl */ `
float bgHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bgNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(bgHash(i), bgHash(i + vec2(1, 0)), f.x), mix(bgHash(i + vec2(0, 1)), bgHash(i + vec2(1, 1)), f.x), f.y);
}`;

/** Every custom fragment shader must end with this, or it skips tone mapping and the output colour space. */
export const TONE_MAPPING_TAIL = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';

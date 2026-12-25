// Screen-space effects after the scene is drawn: bloom, light shafts and tilt-shift.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { SHAFT, TILT } from '../config/tuning.js';
import { renderer, scene, camera } from './renderer.js';

/** Effects that adaptive quality (core/quality.js) may switch off for good. */
export const effects = { bloom: true, lightShafts: true };

const FULL_SCREEN_VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

// Bloom: the scene renders into an HDR target (no multisampling: FXAA below does the antialiasing); only values above 1 (fireflies,
// glow orbs, sun and moon) bleed light. Tone mapping then happens once, in the output pass.
export const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 0 }));
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.6, 0.55, 1.0));

// Light shafts at dawn and dusk: one pass that smears the bright sky around the low sun along rays from it, so trees
// and cliffs in front of the sun cut dark gaps into the glow. 24 taps; the pass is skipped at any other time of day.
export const lightShafts = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uSun: { value: new THREE.Vector2() }, uShaft: { value: new THREE.Vector4() } },
  vertexShader: FULL_SCREEN_VERTEX,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec2 uSun; uniform vec4 uShaft; varying vec2 vUv; // uShaft = strength, length, threshold, decay
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = (uSun - vUv) * uShaft.y / 24.0;
      vec2 p = vUv + d * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); // dither hides the steps
      vec3 acc = vec3(0.0);
      float w = 1.0;
      for (int i = 0; i < 24; i++) {
        acc += max(texture2D(tDiffuse, p).rgb - uShaft.z, 0.0) * w;
        p += d;
        w *= uShaft.w;
      }
      gl_FragColor = vec4(c.rgb + acc * uShaft.x / 24.0, c.a);
    }`,
});
lightShafts.enabled = false;
composer.addPass(lightShafts);

// Tilt-shift: one pass that blurs towards the top and bottom of the screen (miniature look).
// 16 taps on a golden-angle spiral; pixels inside the sharp band exit early and cost one read.
export const tiltShift = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTilt: { value: new THREE.Vector4() }, uAspect: { value: 1 } },
  vertexShader: FULL_SCREEN_VERTEX,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec4 uTilt; uniform float uAspect; varying vec2 vUv; // uTilt = blur, focus, band, falloff
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float r = smoothstep(uTilt.z, uTilt.z + uTilt.w, abs(vUv.y - uTilt.y)) * uTilt.x * 0.01;
      if (r > 0.0004) {
        for (int i = 0; i < 16; i++) {
          float a = float(i) * 2.39996, d = sqrt((float(i) + 0.5) / 16.0) * r;
          c += texture2D(tDiffuse, vUv + vec2(cos(a) / uAspect, sin(a)) * d);
        }
        c /= 17.0;
      }
      gl_FragColor = c;
    }`,
});
composer.addPass(tiltShift);
composer.addPass(new OutputPass());
// FXAA: antialiasing as one cheap pass over the finished picture (after the output pass, as in three.js's own example),
// instead of 4x multisampling the scene, which made every grass pixel cost several samples: on the author's machine a
// densely planted large island ran at 40 to 60 fps with it and at 60 with FXAA (GDD D23)
export const fxaa = new ShaderPass(FXAAShader);
composer.addPass(fxaa);

const sunOnScreen = new THREE.Vector3();

/** Per frame: feed the tuning values to the passes and decide whether light shafts show. @param {import('../world/sky/sky.js').Sky} sky */
export function updatePostprocessing(sky) {
  tiltShift.uniforms.uTilt.value.set(TILT.blur, TILT.focus, TILT.band, TILT.falloff);
  // light shafts: only while the sun is low, in front of the camera and not far off screen; weaker in rain, snow and mist
  const sunHeight = sky.lightDirection.y, smooth = THREE.MathUtils.smoothstep;
  const sun = sunOnScreen.copy(sky.lightDirection).multiplyScalar(80).add(camera.position).project(camera);
  const strength = !effects.lightShafts || sun.z > 1 ? 0 : SHAFT.strength * smooth(sunHeight, -0.02, 0.08) * (1 - smooth(sunHeight, 0.3, 0.5))
    * (1 - smooth(Math.max(Math.abs(sun.x), Math.abs(sun.y)), 1, 2)) * (1 - 0.8 * sky.weatherStrength);
  lightShafts.enabled = strength > 0.01;
  lightShafts.uniforms.uSun.value.set(sun.x * 0.5 + 0.5, sun.y * 0.5 + 0.5);
  lightShafts.uniforms.uShaft.value.set(strength, SHAFT.length, SHAFT.threshold, SHAFT.decay);
}

/** Draw the frame. Without bloom the composer is skipped altogether, and tilt-shift and light shafts with it. */
export const renderFrame = () => (effects.bloom ? composer.render() : renderer.render(scene, camera));

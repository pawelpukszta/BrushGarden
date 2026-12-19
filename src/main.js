// Entry point: renderer, input, brushes, undo, autosave and the frame loop.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { BREEZE, TILT, SHAFT, WIND, TOOLS, MODELS, TRI_BUDGET, MAX_GLOWS, MAX_FIREFLIES, SAVE_KEY, SIZE_KEY, ISLAND_SIZE, ISLAND_K, LEAF_COLOURS, FLOWER_COLOURS, GLOW_COLOURS } from './config.js';
import { U } from './materials.js';
import { loadModels, models, Garden } from './garden.js';
import { Island, inside, H_UP, H_DOWN } from './island.js';
import { Sky } from './sky.js';
import { Fx } from './fx.js';
import { Waterfalls } from './waterfall.js';
import { Snowdrifts } from './snow.js';
import { Breeze } from './breeze.js';
import { GardenAudio } from './audio.js';
import { buildUI } from './ui.js';
import { createDevPanel } from './devpanel.js';

// ---- state --------------------------------------------------------------------
const params = {}; // brush settings per tool
const env = {};    // atmosphere + audio settings
for (const t of TOOLS) for (const p of t.params || []) if ('v' in p) (t.env ? env : (params[t.id] ??= {}))[p.k] = p.v;

let saved = null;
try { saved = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { /* corrupt or blocked storage: start fresh */ }
if (saved?.v === 1) {
  Object.assign(env, saved.env);
  for (const id in saved.params) if (params[id]) Object.assign(params[id], saved.params[id]);
} else saved = null;

// ---- renderer -----------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
let pixelRatio = Math.min(devicePixelRatio, 2);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false; // refreshed every other frame in the loop
renderer.toneMapping = THREE.NeutralToneMapping; // keeps the pastel sky and UI-matching hues that ACES washes out
renderer.toneMappingExposure = 1.0;
document.body.prepend(renderer.domElement);
const canvas = renderer.domElement;
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 250);
camera.position.set(0, 12.5 * ISLAND_K, 20 * ISLAND_K);
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.07, minDistance: 7, maxDistance: 38 * ISLAND_K, maxPolarAngle: Math.PI * 0.49 });
controls.target.set(0, 0.3, 0);
controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE };
controls.touches = { ONE: null, TWO: THREE.TOUCH.DOLLY_ROTATE };

// Bloom: the scene renders into an HDR, multisampled target; only values above 1 (fireflies,
// glow orbs, sun and moon) bleed light. Tone mapping then happens once, in the output pass.
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.6, 0.55, 1.0));
// Light shafts at dawn and dusk: one pass that smears the bright sky around the low sun along rays from it, so trees
// and cliffs in front of the sun cut dark gaps into the glow. 24 taps; the pass is skipped at any other time of day.
const shafts = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uSun: { value: new THREE.Vector2() }, uShaft: { value: new THREE.Vector4() } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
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
shafts.enabled = false;
composer.addPass(shafts);
let shaftsOk = true; // adaptive quality may switch them off for good
const sunOnScreen = new THREE.Vector3();
// Tilt-shift: one pass that blurs towards the top and bottom of the screen (miniature look).
// 16 taps on a golden-angle spiral; pixels inside the sharp band exit early and cost one read.
const tilt = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTilt: { value: new THREE.Vector4() }, uAspect: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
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
composer.addPass(tilt);
composer.addPass(new OutputPass());
let bloom = true;
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(innerWidth, innerHeight);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(innerWidth, innerHeight);
  tilt.uniforms.uAspect.value = camera.aspect;
  sky?.resize(renderer);
  fx?.resize(renderer, camera);
}
const render = () => (bloom ? composer.render() : renderer.render(scene, camera));

const audio = new GardenAudio();
const breeze = new Breeze();
let island, garden, sky, fx, falls, drifts, ui, dev;
const newIsland = document.getElementById('newIsland');

// ---- brush helpers --------------------------------------------------------------
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const seq = (base, n) => `${base}_${1 + ((Math.random() * n) | 0)}`;
const SOFT = ['grass', 'flower', 'plant'];

let action = null; // undo record of the stroke in progress
const undoStack = [];

function place(m, x, z, s = 1, extra) {
  if (garden.tris > TRI_BUDGET) return ui.toast('The garden is full. Erase something to plant more.');
  const it = garden.add({ m, x, z, y: island.height(x, z), r: rnd(0, 6.283), sx: s, sy: s, ...extra });
  if (!action) return; // starter garden / restore: no undo record, no sparkle
  action.add.push(it);
  const b = BURSTS[MODELS[m].cat];
  if (b) fx.burst(x, 0.2 + it.y, z, b[0], { col: b[1] ?? it.c ?? 0x9fd06a, speed: 1.1, up: 1.9, life: 0.7, grav: 6, size: b[2] });
}
// particles per placed item, colour (default: the item's tint), size
const BURSTS = { tree: [14, null, 1], plant: [7, 0x9fd06a, 0.8], rock: [5, 0xd8d0f0, 0.8], flower: [2, null, 0.6] };
const canGrow = (x, z) => inside(x, z, 0.25) && island.water.sample(x, z) < 0.4;
function scatter(p, radius, n, fn) {
  for (let i = 0; i < n; i++) {
    const a = rnd(0, 6.283), r = radius * Math.sqrt(Math.random());
    const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
    if (canGrow(x, z)) fn(x, z);
  }
}
/** The terrain changed (a dab can reshape slopes well beyond the brush): whatever stands on it follows the ground. */
function reseat() {
  for (const it of garden.all()) {
    const y = island.height(it.x, it.z);
    if (y === it.y) continue;
    it.y = y;
    it._pool.lift(it);
  }
  sky.syncLights(); // fireflies and glow orbs ride on the ground height too
}
/** Water was painted: on a hilly island the ground under it drops to the water level, with gentle banks around. */
function levelWater() {
  if (!island.hilly) return;
  island.settle();
  reseat();
}
function removeNear(x, z, r, cats) {
  for (const it of garden.query(x, z, r, cats && ((c) => cats.includes(c)))) {
    garden.remove(it);
    action?.rem.push(it);
  }
}

function tryPond(stroke) {
  if (stroke.length < 8 || stroke[0].distanceTo(stroke.at(-1)) > 1.4) return false;
  let area = 0;
  stroke.forEach((p, i) => { const q = stroke[(i + 1) % stroke.length]; area += p.x * q.z - q.x * p.z; });
  if (Math.abs(area) / 2 < 1.2) return false;
  island.water.fillPolygon(stroke);
  levelWater();
  const inPoly = (it) => { // even-odd rule
    let hit = false;
    for (let i = 0, j = stroke.length - 1; i < stroke.length; j = i++) {
      const a = stroke[i], b = stroke[j];
      if ((a.z > it.z) !== (b.z > it.z) && it.x < ((b.x - a.x) * (it.z - a.z)) / (b.z - a.z) + a.x) hit = !hit;
    }
    return hit;
  };
  for (const it of garden.all()) {
    if (SOFT.includes(MODELS[it.m].cat) && inPoly(it)) { garden.remove(it); action?.rem.push(it); }
  }
  audio.chime();
  return true;
}

// ---- brush preview ----------------------------------------------------------------
// Single-placement brushes roll their next model in advance so a ghost of it can follow the cursor.
let next = null;
function roll(id, P) {
  const m = id === 'tree' ? seq(['CommonTree', 'Pine', 'TwistedTree', 'DeadTree'][P.kind], 5)
    : ['Bush_Common', 'Bush_Common_Flowers', 'Fern_1', null, pick(['Plant_1', 'Plant_1_Big', 'Plant_7', 'Plant_7_Big']), null][P.kind];
  return m && { key: id + P.kind, m, r: rnd(0, 6.283), k: rnd(0.9, 1.1) };
}
function takeNext(id, P) {
  const n = next?.key === id + P.kind ? next : roll(id, P);
  next = null;
  return n;
}

const ghost = new THREE.Group();
ghost.visible = false;
scene.add(ghost);
const WHITE_TEX = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
WHITE_TEX.needsUpdate = true;
function buildGhost(m) {
  ghost.clear();
  ghost.userData.m = m;
  for (const p of models[m].parts) {
    const mesh = new THREE.Mesh(p.geo, new THREE.ShaderMaterial({ // flat silhouette cut out by the texture's alpha
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { map: { value: p.map || WHITE_TEX } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main() { if (texture2D(map, vUv).a < 0.2) discard; gl_FragColor = vec4(0.9, 0.9, 0.9, 0.1); }',
    }));
    mesh.renderOrder = 9;
    ghost.add(mesh);
  }
}
function updateGhost() {
  const P = params[tool.id], previewable = tool.id === 'tree' || tool.id === 'plant';
  if (previewable && next?.key !== tool.id + P.kind) next = roll(tool.id, P);
  ghost.visible = !!(previewable && next && ring.visible && !painting);
  // Glow light preview: the light the next click would place rides the cursor.
  // Hidden right on top of the newest light, so a fresh click does not look twice as bright.
  const x = ring.position.x, z = ring.position.z, last = sky.glows.at(-1);
  const was = sky.preview; // one object for as long as the preview lasts: its light follows it without fading
  sky.preview = tool.id === 'glow' && ring.visible && !painting && !(last && Math.hypot(last.x - x, last.z - z) < 0.5)
    ? Object.assign(was || {}, { x, z, s: P.gsize, b: P.bright, c: GLOW_COLOURS[P.col] }) : null;
  if (sky.preview !== was) sky.syncLights();
  if (!ghost.visible) return;
  if (ghost.userData.m !== next.m) buildGhost(next.m);
  ghost.position.copy(ring.position).setY(island.height(ring.position.x, ring.position.z));
  ghost.rotation.y = next.r;
  ghost.scale.setScalar((tool.id === 'tree' ? P.tsize : P.psize) * next.k);
}

// ---- brushes --------------------------------------------------------------------
// gap: minimum pointer travel between two steps. masks: what the stroke may change (for undo).
const BRUSH = {
  grass: {
    gap: (P) => P.size * 0.45,
    step(p, P) {
      const m = (P.kind ? 'Grass_Wispy_' : 'Grass_Common_') + (P.len > 0.5 ? 'Tall' : 'Short'), sy = 0.45 + 0.75 * P.len;
      // grass well under the height being painted would be hidden by it and only cost triangles: take it out
      // (the author's idea; it goes into the stroke's undo record like everything a brush removes)
      for (const it of garden.query(p.x, p.z, P.size * 0.85, (c) => c === 'grass')) {
        if (models[it.m].height * it.sy < models[m].height * sy * 0.6) { garden.remove(it); action?.rem.push(it); }
      }
      scatter(p, P.size, Math.ceil(P.size * P.size * 9), (x, z) =>
        place(m, x, z, rnd(1.2, 1.8), { sy: sy * rnd(0.8, 1.2), c: P.kind ? 0x5fb878 : undefined }));
      audio.pluck(4, 0.35, 0.04);
    },
  },
  flower: {
    gap: (P) => P.size * 0.6,
    step(p, P) {
      // out of season a flower would stay invisible until spring, so the brush refuses and says why
      if (env.season === 3) return ui.toast('Flowers do not grow in winter. Change the season to plant them.');
      const kinds = env.season === 2 ? [3] : [3, 4]; // autumn: late bloomers only
      scatter(p, P.size, Math.ceil(P.size * P.size * 4), (x, z) =>
        place(`Flower_${pick(kinds)}_${Math.random() < 0.25 ? 'Group' : 'Single'}`, x, z,
          P.fsize * rnd(0.8, 1.15), { c: FLOWER_COLOURS[P.col] }));
      audio.pluck(7, 0.4, 0.04);
    },
  },
  plant: {
    gap: (P) => 0.45 + 0.5 * P.psize,
    step(p, P) {
      if (!canGrow(p.x, p.z)) return;
      const n = takeNext('plant', P), s = P.psize * (n ? n.k : rnd(0.85, 1.15));
      const one = () => place(n.m, p.x, p.z, s, { r: n.r });
      [one, one, one,
        () => scatter(p, 0.4 * P.psize, 4, (x, z) => place(seq('Clover', 2), x, z, s)),
        one,
        () => (Math.random() < 0.3 ? place('Mushroom_Laetiporus', p.x, p.z, s)
          : scatter(p, 0.3 * P.psize, 3, (x, z) => place('Mushroom_Common', x, z, s * rnd(0.7, 1.2)))),
      ][P.kind]();
      audio.pluck(-2, 0.5, 0.05);
    },
  },
  tree: {
    gap: (P) => 1.2 + P.tsize,
    step(p, P) {
      if (!canGrow(p.x, p.z)) return;
      const c = new THREE.Color(LEAF_COLOURS[P.leaf]).multiplyScalar(P.kind === 1 ? 0.7 : 1).getHex();
      const n = takeNext('tree', P);
      place(n.m, p.x, p.z, P.tsize * n.k, { c, f: P.full, r: n.r });
      audio.pluck(-5, 0.8, 0.07);
    },
  },
  rock: {
    gap: (P) => 0.22 + 0.28 * P.rsize, masks: ['water', 'height'],
    step(p, P) {
      place(seq('Rock_Medium', 3), p.x, p.z, P.rsize * rnd(0.7, 1.15), { sy: P.rsize * rnd(0.75, 1.1) });
      if (Math.random() < 0.5) { // a tuft of grass settles against the rock
        const a = rnd(0, 6.283), x = p.x + Math.cos(a) * 0.4 * P.rsize, z = p.z + Math.sin(a) * 0.4 * P.rsize;
        if (canGrow(x, z)) place('Grass_Common_Short', x, z, rnd(0.9, 1.3), { sy: rnd(0.4, 0.7) });
      }
      audio.pluck(-7, 0.4, 0.07);
    },
    end(stroke) { if (!tryPond(stroke)) action.water = null; }, // no pond: nothing to undo on the mask
  },
  path: {
    gap: (P) => P.size * (P.kind ? 0.95 : 0.35), masks: ['dirt'],
    step(p, P) {
      if (P.kind) {
        removeNear(p.x, p.z, P.size * 0.6, ['grass', 'flower']);
        // a wide path gets the pack's larger stone groups (twice the footprint) instead of ever bigger single stones
        const shape = P.kind === 1 ? 'Round' : 'Square', wide = P.size > 0.8;
        place(wide ? `RockPath_${shape}_${pick(['Wide', 'Wide', 'Thin'])}` : seq(`RockPath_${shape}_Small`, 3),
          p.x + rnd(-0.1, 0.1), p.z + rnd(-0.1, 0.1), (P.size / (wide ? 1.2 : 0.6)) * rnd(0.8, 1.05));
      } else {
        island.dirt.stamp(p.x, p.z, P.size);
        removeNear(p.x, p.z, P.size * 0.8, SOFT);
        if (Math.random() < 0.18) {
          const a = rnd(0, 6.283), x = p.x + Math.cos(a) * P.size * 0.8, z = p.z + Math.sin(a) * P.size * 0.8;
          if (inside(x, z, 0.2)) place(Math.random() < 0.5 ? seq('Pebble_Round', 5) : seq('Pebble_Square', 6), x, z, rnd(0.8, 1.4));
        }
      }
      audio.pluck(-12, 0.25, 0.04);
    },
  },
  water: {
    gap: (P) => P.size * 0.35, masks: ['water', 'height'],
    step(p, P) {
      island.water.stamp(p.x, p.z, P.size);
      levelWater();
      removeNear(p.x, p.z, P.size * 0.8, SOFT);
      audio.pluck(0, 0.5, 0.035);
    },
  },
  terrain: {
    gap: (P) => P.size * 0.2, masks: ['height'],
    step(p, P) {
      island.sculpt(p.x, p.z, P.size, 0.03 + 0.12 * P.str, P.mode);
      reseat();
      audio.pluck(P.mode === 1 ? -9 : -4, 0.3, 0.03);
    },
  },
  eraser: {
    gap: (P) => P.size * 0.3, masks: ['dirt', 'water', 'lights'],
    step(p, P) {
      removeNear(p.x, p.z, P.size);
      island.dirt.stamp(p.x, p.z, P.size, false);
      island.water.stamp(p.x, p.z, P.size, false);
      const far = (o) => Math.hypot(o.x - p.x, o.z - p.z) > P.size;
      sky.fireflies = sky.fireflies.filter(far);
      sky.glows = sky.glows.filter(far);
      sky.syncLights();
    },
  },
  glow: {
    gap: () => Infinity, masks: ['lights'], // one light per click
    step(p, P) {
      // the preview itself becomes the light, so it stays lit through the click
      sky.glows.push(Object.assign(sky.preview || {}, { x: p.x, z: p.z, s: P.gsize, b: P.bright, c: GLOW_COLOURS[P.col] }));
      sky.preview = null;
      if (sky.glows.length > MAX_GLOWS) sky.glows.shift(); // the oldest light makes room
      sky.syncLights();
      audio.pluck(12, 0.9, 0.08);
    },
  },
  fireflies: {
    gap: (P) => P.size * 0.5, masks: ['lights'],
    step(p, P) {
      for (let i = 0; i < 3 && sky.fireflies.length < MAX_FIREFLIES; i++) {
        const a = rnd(0, 6.283), r = P.size * Math.sqrt(Math.random());
        sky.fireflies.push({ x: p.x + Math.cos(a) * r, y: rnd(0.3, 2.4), z: p.z + Math.sin(a) * r, s: P.fsize * rnd(0.7, 1.3), b: P.bright });
      }
      sky.syncLights();
      audio.pluck(9, 0.5, 0.03);
    },
  },
};

// ---- strokes + undo -------------------------------------------------------------
let tool = TOOLS[0], painting = false, lastPos = null, stroke = [];

function beginStroke() {
  const masks = BRUSH[tool.id].masks || [];
  action = { add: [], rem: [] };
  if (masks.includes('dirt')) action.dirt = island.dirt.snapshot();
  if (masks.includes('water')) action.water = island.water.snapshot();
  if (masks.includes('height')) action.height = island.h.slice();
  if (masks.includes('lights')) action.lights = [sky.fireflies.slice(), sky.glows.slice()];
  stroke = [];
  lastPos = null;
}

function strokeTo(p) {
  const P = params[tool.id];
  if (lastPos && p.distanceTo(lastPos) < BRUSH[tool.id].gap(P)) return;
  lastPos = p.clone();
  stroke.push(lastPos);
  BRUSH[tool.id].step(p, P);
}

function endStroke() {
  BRUSH[tool.id].end?.(stroke);
  if (stroke.length) {
    undoStack.push(action);
    if (undoStack.length > 25) undoStack.shift();
    save();
  }
  action = null;
}

function undo() {
  const a = undoStack.pop();
  if (!a) return;
  for (const it of a.add) garden.remove(it);
  for (const it of a.rem) garden.add(it);
  if (a.dirt) island.dirt.restore(a.dirt);
  if (a.water) island.water.restore(a.water);
  if (a.height) { island.setHeights(a.height); reseat(); }
  if (a.lights) { [sky.fireflies, sky.glows] = a.lights; sky.syncLights(); }
  audio.whoosh();
  save();
}

// ---- persistence ------------------------------------------------------------------
const r3 = (v) => Math.round(v * 1000) / 1000;
let saveTimer = 0;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const items = {};
    for (const it of garden.all()) (items[it.m] ??= []).push([r3(it.x), r3(it.z), r3(it.r), r3(it.sx), r3(it.sy), it.c ?? -1, r3(it.f ?? 1)]);
    const height = island.hilly ? Array.from(island.h, (v) => Math.round(v * 500)) : undefined; // 2 mm steps
    const data = { v: 1, items, dirt: island.dirt.toURL(), water: island.water.toURL(), height, ff: sky.fireflies, glows: sky.glows, env, params };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { console.warn('Autosave failed', e); }
  }, 1200);
}

function restore(d) {
  if (d.height) island.setHeights(d.height.map((v) => v / 500));
  for (const m in d.items) {
    if (!MODELS[m]) continue; // model removed from the game since this save
    for (const a of d.items[m]) garden.add({ m, x: a[0], z: a[1], y: island.height(a[0], a[1]), r: a[2], sx: a[3], sy: a[4], c: a[5] < 0 ? undefined : a[5], f: a[6] }, false);
  }
  if (d.dirt) island.dirt.fromURL(d.dirt); // a new island of another size starts from a save without masks
  if (d.water) island.water.fromURL(d.water);
  sky.fireflies = d.ff || [];
  sky.glows = d.glows || [];
  sky.syncLights();
}

/** First visit: a small ready-made garden so the island never starts empty. */
function starter() {
  const V = (x, z) => new THREE.Vector3(x * ISLAND_K, 0, z * ISLAND_K); // laid out for the medium island
  const pond = Array.from({ length: 16 }, (_, i) => V(-1.6 + Math.cos(i * 0.3927) * 2.1, 1.4 + Math.sin(i * 0.3927) * 1.3));
  island.water.fillPolygon(pond);
  pond.forEach((p, i) => { if (i > 6) BRUSH.rock.step(p, { rsize: 1 }); });
  for (let i = 0; i < 120 * ISLAND_K * ISLAND_K; i++) {
    const a = rnd(0, 6.283), r = rnd(0, 8);
    BRUSH.grass.step(V(Math.cos(a) * r, Math.sin(a) * r), { size: 1.3, len: Math.random(), kind: +(Math.random() < 0.3) });
  }
  BRUSH.tree.step(V(0.9, -2.3), { tsize: 1.3, kind: 1, leaf: 2, full: 0.9 });
  BRUSH.tree.step(V(-3.9, -2.6), { tsize: 1.0, kind: 0, leaf: 1, full: 0.85 });
  for (const [x, z] of [[-3.2, 3.2], [0.6, 2.9], [-0.4, 3.3]]) BRUSH.flower.step(V(x, z), { size: 0.7, fsize: 1, col: 0 });
  for (const [x, z] of [[4.5, 1.5], [5.2, -2], [-5.5, 0.5]]) BRUSH.plant.step(V(x, z), { psize: 1.1, kind: 0 });
  BRUSH.flower.step(V(3.5, 3), { size: 1, fsize: 0.9, col: 2 });
  for (let i = 0; i < 12; i++) BRUSH.fireflies.step(V(rnd(-5, 5), rnd(-4, 4)), { size: 1.5, fsize: 1, bright: 1 });
}

// ---- pointer input ------------------------------------------------------------------
const ring = new THREE.Mesh(
  new THREE.RingGeometry(0.95, 1, 64).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false, fog: false }));
ring.renderOrder = 10;
ring.visible = false;
scene.add(ring);

const hitV = new THREE.Vector3();
/** Where the pointer ray first meets the ground, or null when it misses the island. The result has y = 0: brushes work in x and z. */
function islandHit(e) {
  const c = camera.position;
  hitV.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1, 0.5).unproject(camera).sub(c);
  if (hitV.y >= 0) return null;
  let t = -c.y / hitV.y; // flat island: the plane y = 0
  if (island.hilly) {
    // walk down the ray from the height of the tallest hill to the depth of the deepest hollow until it goes
    // underground, then halve that last step a few times: the first ground the ray meets, whatever the slope
    const above = (s) => c.y + hitV.y * s > island.height(c.x + hitV.x * s, c.z + hitV.z * s);
    let a = Math.max(0, (H_UP - c.y) / hitV.y);
    const ds = ((-H_DOWN - c.y) / hitV.y - a) / 48;
    for (let i = 0; i < 48 && above(a + ds); i++) a += ds;
    let b = a + ds;
    for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (above(m)) a = m; else b = m; }
    t = b;
  }
  hitV.multiplyScalar(t).add(c).setY(0);
  return inside(hitV.x, hitV.z) ? hitV : null;
}

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  ui.close();
  const hit = islandHit(e);
  if (hit) {
    painting = true;
    controls.enabled = false;
    beginStroke();
    strokeTo(hit);
    document.getElementById('hint').classList.add('gone');
  } else { // dragging the sky orbits the camera
    controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
    controls.touches.ONE = THREE.TOUCH.ROTATE;
  }
}, { capture: true }); // before OrbitControls' own listener on the canvas: it reads these settings on the same event
addEventListener('pointermove', (e) => {
  const hit = e.target === canvas && islandHit(e);
  ring.visible = !!hit;
  if (!hit) return;
  ring.position.set(hit.x, 0.06 + island.height(hit.x, hit.z), hit.z);
  if (painting) strokeTo(hit);
});
addEventListener('pointerup', () => {
  if (painting) endStroke();
  painting = false;
  controls.enabled = true;
  controls.mouseButtons.LEFT = null;
  controls.touches.ONE = null;
});

// ---- day / night toggle -----------------------------------------------------------------
let timeTween = null;
function toggleDayNight() {
  env.auto = false;
  const to = sky.night > 0.5 ? 13 : 23;
  timeTween = { from: env.time, span: (to - env.time + 24) % 24, t: 0 }; // always move forward in time
}

addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); undo(); }
  else if (k === 'd') toggleDayNight();
  else if (k === '[' || k === ']') { // resize the brush from the keyboard
    const p = tool.params[0], P = params[tool.id];
    P[p.k] = THREE.MathUtils.clamp(P[p.k] + (k === ']' ? 0.08 : -0.08) * (p.max - p.min), p.min, p.max);
    ui.refresh();
  }
});

addEventListener('resize', resize);

// ---- UI wiring -----------------------------------------------------------------------------
function initUI() {
  ui = buildUI({
    tools: TOOLS, params, env,
    onTool: (t) => { tool = t; },
    onAction: (id) => (id === 'undo' ? undo() : toggleDayNight()),
    onParam(t, k, v) {
      (t.env ? env : params[t.id])[k] = v;
      if (k === 'music' || k === 'sfx') audio.setVolume(k, v);
      if (k === 'time') { timeTween = null; env.auto = false; }
      save();
    },
    onButton(k) {
      if (k === 'photo') {
        ring.visible = false;
        updateGhost(); // hides the ghost and the glow preview
        render(); // the drawing buffer is only readable right after a render
        Object.assign(document.createElement('a'), { href: canvas.toDataURL('image/png'), download: 'brush-garden.png' }).click();
      } else { // new island: the dialog asks for a size, or leaves everything as it is
        newIsland.returnValue = '';
        for (const b of newIsland.querySelectorAll('[value]')) b.classList.toggle('on', b.value === String(ISLAND_SIZE));
        newIsland.showModal();
      }
    },
  });
  newIsland.addEventListener('close', () => {
    if (newIsland.returnValue === '') return; // Escape or "Keep my garden"
    if (+newIsland.returnValue === ISLAND_SIZE) {
      garden.clear();
      island.dirt.clear();
      island.water.clear();
      island.setHeights(null);
      sky.fireflies = [];
      sky.glows = [];
      sky.syncLights();
      undoStack.length = 0;
      return save();
    }
    // another size: the island is built at load (config.js), so store the size with an empty garden and load again
    clearTimeout(saveTimer);
    try {
      localStorage.setItem(SIZE_KEY, newIsland.returnValue);
      localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, items: {}, env, params }));
      location.reload();
    } catch (e) { ui.toast('Could not save the new island size in this browser.'); }
  });
  ui.select('grass');
  audio.setVolume('music', env.music);
  audio.setVolume('sfx', env.sfx);
}

// ---- frame loop ---------------------------------------------------------------------------------
let last = performance.now(), frameNo = 0, slow = 0, wasNight = null;

/** 60 fps guard: when frames stay slow, lower the resolution, then drop light shafts (if showing), tilt-shift, bloom and shadows. */
function adaptQuality(dt) {
  slow = dt > 1 / 48 ? slow + dt : Math.max(0, slow - dt * 0.5);
  if (slow < 2.5) return;
  slow = 0;
  if (pixelRatio > 0.8) {
    pixelRatio = Math.max(0.8, pixelRatio * 0.8);
    resize();
  } else if (shafts.enabled) shaftsOk = false;
  else if (tilt.enabled) tilt.enabled = false;
  else if (bloom) bloom = false; // shortcut: without bloom the composer is skipped, so tilt-shift needs bloom's render path
  else sky.sun.castShadow = false;
}

/** Pointer trail: feed the lean field (breeze.js) with the cursor position and its smoothed speed. */
const cursor = { x: 0, z: 0, vx: 0, vz: 0, on: false };
function updateBreeze(dt) {
  const x = ring.position.x, z = ring.position.z, on = ring.visible && dt > 0;
  if (on && cursor.on) {
    cursor.vx += ((x - cursor.x) / dt - cursor.vx) * 0.25;
    cursor.vz += ((z - cursor.z) / dt - cursor.vz) * 0.25;
  } else cursor.vx = cursor.vz = 0; // pointer just arrived or left: no phantom fling
  Object.assign(cursor, { x, z, on });
  // the eraser sweeps large areas, so while it is selected tracks in snow fill in 5 times faster (about 4 s)
  breeze.update(dt, on, x, z, cursor.vx, cursor.vz, tool.id === 'eraser' ? 0.2 : 1);
  U.uBreeze.value.set(BREEZE.jitter, BREEZE.strength, BREEZE.bend, BREEZE.flutter);
}

const AUTUMN_LEAVES = [0xd97a2b, 0x8f5a2a, 0xb8442c]; // orange, brown, red

/** One leaf comes off a tree or bush and sails away downwind in autumn colours. */
function shedLeaf(it) {
  const w = U.uWindDir.value, v = Math.max(U.uWind.value, 0.6) * 1.6; // even on a calm day a falling leaf drifts
  fx.burst(it.x + rnd(-0.6, 0.6), (it.y || 0) + models[it.m].height * it.sy * rnd(0.45, 0.9), it.z + rnd(-0.6, 0.6), 1, {
    col: pick(AUTUMN_LEAVES), col2: pick(AUTUMN_LEAVES), leaf: true, speed: 0.3, up: 0.2, life: 3.2, grav: 0.5, size: 0.3, drift: { x: w.x * v, y: w.y * v } });
}

/**
 * Leaves fall only when the season turns: into autumn from spring or summer, and into winter from any season.
 * Deciduous trees and bushes then drop them in one short flurry, the same one every time (the author's rule;
 * the single large leaves that used to come off in strong wind looked artificial and are gone).
 */
let lastSeason = null, flurry = 0, flurryDue = 0;
function looseLeaves(dt) {
  if (lastSeason !== null && env.season > 1 && env.season > lastSeason) flurry = 1.6; // seconds: about as long as the crowns take to thin out
  lastSeason = env.season;
  if (!flurry) return;
  flurry = Math.max(0, flurry - dt);
  const leafy = Object.keys(garden.pools).filter((n) => MODELS[n].tint && !MODELS[n].evergreen && garden.pools[n].items.length
    && (MODELS[n].cat === 'tree' || n.startsWith('Bush')));
  if (!leafy.length) return;
  // 500 leaves per second whatever the frame rate (800 in all, the burst pool holds 1024)
  for (flurryDue = Math.min(flurryDue + dt * 500, 14); flurryDue >= 1; flurryDue--) shedLeaf(pick(garden.pools[pick(leafy)].items));
}

function frame(now) {
  const raw = (now - last) / 1000, dt = Math.min(raw, 0.1);
  last = now;
  dev.begin();
  U.uTime.value += dt;

  if (timeTween) {
    timeTween.t = Math.min(1, timeTween.t + dt / 1.8);
    env.time = (timeTween.from + timeTween.span * THREE.MathUtils.smoothstep(timeTween.t, 0, 1)) % 24;
    if (timeTween.t === 1) { timeTween = null; save(); }
  }
  controls.update();
  sky.update(dt);
  U.uGust.value.set(WIND.gust, WIND.size, WIND.stretch, WIND.sway);
  U.uGustPos.value.addScaledVector(U.uWindDir.value, U.uWind.value * WIND.speed * dt); // accumulated, so changing the wind never makes the gusts jump
  fx.update(sky);
  falls.update();
  drifts.update();
  looseLeaves(dt);
  updateGhost();
  audio.update(env, sky.night, falls.width * (1 - U.uIce.value), sky.w === 1 ? sky.wi : 0); // a frozen fall is silent
  if (sky.night > 0.5 !== wasNight) ui.setNight((wasNight = sky.night > 0.5));
  if (env.auto || timeTween) ui.refresh();

  updateBreeze(dt);
  const target = tool.radius ? tool.radius(params[tool.id]) : 0.5;
  ring.scale.setScalar(THREE.MathUtils.lerp(ring.scale.x, target * (painting ? 0.94 : 1), 0.25));

  tilt.uniforms.uTilt.value.set(TILT.blur, TILT.focus, TILT.band, TILT.falloff);
  // light shafts: only while the sun is low, in front of the camera and not far off screen; weaker in rain, snow and mist
  const sy = sky.sunDir.y, S = THREE.MathUtils.smoothstep;
  const sv = sunOnScreen.copy(sky.sunDir).multiplyScalar(80).add(camera.position).project(camera);
  const shaft = !shaftsOk || sv.z > 1 ? 0 : SHAFT.strength * S(sy, -0.02, 0.08) * (1 - S(sy, 0.3, 0.5))
    * (1 - S(Math.max(Math.abs(sv.x), Math.abs(sv.y)), 1, 2)) * (1 - 0.8 * (sky.w ? sky.wi : 0));
  shafts.enabled = shaft > 0.01;
  shafts.uniforms.uSun.value.set(sv.x * 0.5 + 0.5, sv.y * 0.5 + 0.5);
  shafts.uniforms.uShaft.value.set(shaft, SHAFT.length, SHAFT.threshold, SHAFT.decay);
  renderer.shadowMap.needsUpdate = frameNo++ % 2 === 0;
  render();
  dev.end(raw);
  if (raw < 0.1 && !document.hidden) adaptQuality(raw);
}

// ---- boot -------------------------------------------------------------------------------------------
const startBtn = document.getElementById('start');
const paused = new URLSearchParams(location.search).has('paused'); // test hook: drive frames by hand

loadModels((f) => { document.getElementById('progress').style.width = `${f * 100}%`; }).then(() => {
  island = new Island(scene);
  garden = new Garden(scene);
  sky = new Sky(scene, renderer, island, env);
  sky.onThunder = (delay, vol) => audio.thunder(delay, vol);
  fx = new Fx(scene);
  falls = new Waterfalls(scene, island, fx.scale);
  drifts = new Snowdrifts(scene, island, garden);
  resize();
  initUI();
  dev = createDevPanel({ renderer, garden, sky, falls, state: () => ({ pixelRatio, bloom, tilt: tilt.enabled && bloom, shafts: shafts.enabled && bloom }) });
  if (saved) restore(saved); else starter();
  startBtn.disabled = false;
  startBtn.textContent = 'Enter the garden';
  window.brushGarden = { frame, garden, island, sky, fx, falls, drifts, tilt, shafts, controls, breeze, env, renderer, BRUSH, undo }; // console / test access
  if (!paused) renderer.setAnimationLoop(frame);
}).catch((e) => {
  console.error(e);
  startBtn.textContent = 'Could not load the garden. Serve this folder over http and reload.';
});

startBtn.onclick = () => {
  audio.start();
  document.getElementById('intro').classList.add('gone');
};

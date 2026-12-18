// Entry point: renderer, input, brushes, undo, autosave and the frame loop.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TOOLS, MODELS, TRI_BUDGET, MAX_GLOWS, MAX_FIREFLIES, SAVE_KEY, LEAF_COLOURS, FLOWER_COLOURS, GLOW_COLOURS } from './config.js';
import { U } from './materials.js';
import { loadModels, Garden } from './garden.js';
import { Island, inside } from './island.js';
import { Sky } from './sky.js';
import { GardenAudio } from './audio.js';
import { buildUI } from './ui.js';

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
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.prepend(renderer.domElement);
const canvas = renderer.domElement;
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 250);
camera.position.set(0, 12.5, 20);
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.07, minDistance: 7, maxDistance: 38, maxPolarAngle: Math.PI * 0.49 });
controls.target.set(0, 0.3, 0);
controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE };
controls.touches = { ONE: null, TWO: THREE.TOUCH.DOLLY_ROTATE };

const audio = new GardenAudio();
let island, garden, sky, ui;

// ---- brush helpers --------------------------------------------------------------
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const seq = (base, n) => `${base}_${1 + ((Math.random() * n) | 0)}`;
const SOFT = ['grass', 'flower', 'plant'];

let action = null; // undo record of the stroke in progress
const undoStack = [];

function place(m, x, z, s = 1, extra) {
  if (garden.tris > TRI_BUDGET) return ui.toast('The garden is full. Erase something to plant more.');
  const it = garden.add({ m, x, z, r: rnd(0, 6.283), sx: s, sy: s, ...extra });
  action?.add.push(it);
}
const canGrow = (x, z) => inside(x, z, 0.25) && island.water.sample(x, z) < 0.4;
function scatter(p, radius, n, fn) {
  for (let i = 0; i < n; i++) {
    const a = rnd(0, 6.283), r = radius * Math.sqrt(Math.random());
    const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
    if (canGrow(x, z)) fn(x, z);
  }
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

// ---- brushes --------------------------------------------------------------------
// gap: minimum pointer travel between two steps. masks: what the stroke may change (for undo).
const BRUSH = {
  grass: {
    gap: (P) => P.size * 0.45,
    step(p, P) {
      const m = (P.kind ? 'Grass_Wispy_' : 'Grass_Common_') + (P.len > 0.5 ? 'Tall' : 'Short');
      scatter(p, P.size, Math.ceil(P.size * P.size * 9), (x, z) =>
        place(m, x, z, rnd(1.2, 1.8), { sy: (0.45 + 0.75 * P.len) * rnd(0.8, 1.2), c: P.kind ? 0x5fb878 : undefined }));
      audio.pluck(4, 0.35, 0.04);
    },
  },
  flower: {
    gap: (P) => P.size * 0.6,
    step(p, P) {
      scatter(p, P.size, Math.ceil(P.size * P.size * 4), (x, z) =>
        place(`Flower_${pick([3, 4])}_${Math.random() < 0.25 ? 'Group' : 'Single'}`, x, z,
          P.fsize * rnd(0.8, 1.15), { c: FLOWER_COLOURS[P.col] }));
      audio.pluck(7, 0.4, 0.04);
    },
  },
  plant: {
    gap: (P) => 0.45 + 0.5 * P.psize,
    step(p, P) {
      if (!canGrow(p.x, p.z)) return;
      const s = P.psize * rnd(0.85, 1.15), one = (m) => place(m, p.x, p.z, s);
      [() => one('Bush_Common'), () => one('Bush_Common_Flowers'), () => one('Fern_1'),
        () => scatter(p, 0.4 * P.psize, 4, (x, z) => place(seq('Clover', 2), x, z, s)),
        () => one(pick(['Plant_1', 'Plant_1_Big', 'Plant_7_Big'])),
        () => (Math.random() < 0.3 ? one('Mushroom_Laetiporus')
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
      place(seq(['CommonTree', 'Pine', 'TwistedTree', 'DeadTree'][P.kind], 5), p.x, p.z, P.tsize * rnd(0.9, 1.1), { c, f: P.full });
      audio.pluck(-5, 0.8, 0.07);
    },
  },
  rock: {
    gap: (P) => 0.22 + 0.28 * P.rsize, masks: ['water'],
    step(p, P) {
      place(seq('Rock_Medium', 3), p.x, p.z, P.rsize * rnd(0.7, 1.15), { sy: P.rsize * rnd(0.75, 1.1) });
      audio.pluck(-7, 0.4, 0.07);
    },
    end(stroke) { if (!tryPond(stroke)) action.water = null; }, // no pond: nothing to undo on the mask
  },
  path: {
    gap: (P) => P.size * (P.kind ? 0.95 : 0.35), masks: ['dirt'],
    step(p, P) {
      if (P.kind) {
        removeNear(p.x, p.z, P.size * 0.6, ['grass', 'flower']);
        place(seq(`RockPath_${P.kind === 1 ? 'Round' : 'Square'}_Small`, 3), p.x + rnd(-0.1, 0.1), p.z + rnd(-0.1, 0.1), (P.size / 0.6) * rnd(0.8, 1.05));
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
    gap: (P) => P.size * 0.35, masks: ['water'],
    step(p, P) {
      island.water.stamp(p.x, p.z, P.size);
      removeNear(p.x, p.z, P.size * 0.8, SOFT);
      audio.pluck(0, 0.5, 0.035);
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
      sky.glows.push({ x: p.x, z: p.z, s: P.gsize, b: P.bright, c: GLOW_COLOURS[P.col] });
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
    const data = { v: 1, items, dirt: island.dirt.toURL(), water: island.water.toURL(), ff: sky.fireflies, glows: sky.glows, env, params };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { console.warn('Autosave failed', e); }
  }, 1200);
}

function restore(d) {
  for (const m in d.items) {
    if (!MODELS[m]) continue; // model removed from the game since this save
    for (const a of d.items[m]) garden.add({ m, x: a[0], z: a[1], r: a[2], sx: a[3], sy: a[4], c: a[5] < 0 ? undefined : a[5], f: a[6] }, false);
  }
  island.dirt.fromURL(d.dirt);
  island.water.fromURL(d.water);
  sky.fireflies = d.ff || [];
  sky.glows = d.glows || [];
  sky.syncLights();
}

/** First visit: a small ready-made garden so the island never starts empty. */
function starter() {
  const V = (x, z) => new THREE.Vector3(x, 0, z);
  const pond = Array.from({ length: 16 }, (_, i) => V(-1.6 + Math.cos(i * 0.3927) * 2.1, 1.4 + Math.sin(i * 0.3927) * 1.3));
  island.water.fillPolygon(pond);
  pond.forEach((p, i) => { if (i > 6) BRUSH.rock.step(p, { rsize: 1 }); });
  for (let i = 0; i < 120; i++) {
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
/** Where the pointer ray meets the island top (y = 0), or null when it misses the island. */
function islandHit(e) {
  hitV.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1, 0.5).unproject(camera).sub(camera.position);
  if (hitV.y >= 0) return null;
  hitV.multiplyScalar(-camera.position.y / hitV.y).add(camera.position);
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
});
addEventListener('pointermove', (e) => {
  const hit = e.target === canvas && islandHit(e);
  ring.visible = !!hit;
  if (!hit) return;
  ring.position.set(hit.x, 0.06, hit.z);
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

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  sky.resize(renderer);
});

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
        renderer.render(scene, camera); // the drawing buffer is only readable right after a render
        Object.assign(document.createElement('a'), { href: canvas.toDataURL('image/png'), download: 'brush-garden.png' }).click();
      } else if (confirm('Start a new, empty island? Your current garden will be lost.')) {
        garden.clear();
        island.dirt.clear();
        island.water.clear();
        sky.fireflies = [];
        sky.glows = [];
        sky.syncLights();
        undoStack.length = 0;
        save();
      }
    },
  });
  ui.select('grass');
  audio.setVolume('music', env.music);
  audio.setVolume('sfx', env.sfx);
}

// ---- frame loop ---------------------------------------------------------------------------------
let last = performance.now(), frameNo = 0, slow = 0, wasNight = null;

/** 60 fps guard: when frames stay slow, first lower the resolution, then drop shadows. */
function adaptQuality(dt) {
  slow = dt > 1 / 48 ? slow + dt : Math.max(0, slow - dt * 0.5);
  if (slow < 2.5) return;
  slow = 0;
  if (pixelRatio > 0.8) {
    pixelRatio = Math.max(0.8, pixelRatio * 0.8);
    renderer.setPixelRatio(pixelRatio);
    sky.resize(renderer);
  } else sky.sun.castShadow = false;
}

function frame(now) {
  const raw = (now - last) / 1000, dt = Math.min(raw, 0.1);
  last = now;
  U.uTime.value += dt;

  if (timeTween) {
    timeTween.t = Math.min(1, timeTween.t + dt / 1.8);
    env.time = (timeTween.from + timeTween.span * THREE.MathUtils.smoothstep(timeTween.t, 0, 1)) % 24;
    if (timeTween.t === 1) { timeTween = null; save(); }
  }
  controls.update();
  sky.update(dt);
  audio.update(env, sky.night);
  if (sky.night > 0.5 !== wasNight) ui.setNight((wasNight = sky.night > 0.5));
  if (env.auto || timeTween) ui.refresh();

  const target = tool.radius ? tool.radius(params[tool.id]) : 0.5;
  ring.scale.setScalar(THREE.MathUtils.lerp(ring.scale.x, target * (painting ? 0.94 : 1), 0.25));

  renderer.shadowMap.needsUpdate = frameNo++ % 2 === 0;
  renderer.render(scene, camera);
  if (raw < 0.1 && !document.hidden) adaptQuality(raw);
}

// ---- boot -------------------------------------------------------------------------------------------
const startBtn = document.getElementById('start');
const paused = new URLSearchParams(location.search).has('paused'); // test hook: drive frames by hand

loadModels((f) => { document.getElementById('progress').style.width = `${f * 100}%`; }).then(() => {
  island = new Island(scene);
  garden = new Garden(scene);
  sky = new Sky(scene, renderer, island, env);
  initUI();
  if (saved) restore(saved); else starter();
  startBtn.disabled = false;
  startBtn.textContent = 'Enter the garden';
  window.brushGarden = { frame, garden, island, sky, env, renderer, BRUSH, undo }; // console / test access
  if (!paused) renderer.setAnimationLoop(frame);
}).catch((e) => {
  console.error(e);
  startBtn.textContent = 'Could not load the garden. Serve this folder over http and reload.';
});

startBtn.onclick = () => {
  audio.start();
  document.getElementById('intro').classList.add('gone');
};

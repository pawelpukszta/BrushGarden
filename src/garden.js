// Model loading and instanced storage for everything the brushes place.
// One Pool per model = one draw call per model part, no matter how many copies exist.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MODELS, MODEL_SCALE } from './config.js';
import { U, patch } from './materials.js';

export const models = {}; // name -> { def, parts: [{ geo, mat, depth }], tris, height }

THREE.Cache.enabled = true; // every model references the same few textures: fetch and decode each once

const textures = {}; // one THREE.Texture per image file, shared by all models
const matKind = (n) => (/^Leaves_(NormalTree|TwistedTree|Pine)$/.test(n) ? 'leaf'
  : n === 'Flowers' ? 'flower' : n === 'Grass' || n === 'Leaves' ? 'grad' : 'solid');

// Random id per connected group of triangles (= one leaf card / leaf clump).
// The vertex shader hides clusters above the tree's "fullness".
function clusterAttribute(geo) {
  const idx = geo.index.array, n = geo.attributes.position.count;
  const parent = new Int32Array(n).map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  for (let i = 0; i < idx.length; i += 3) {
    const a = find(idx[i]);
    parent[find(idx[i + 1])] = a;
    parent[find(idx[i + 2])] = a;
  }
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = Math.abs(Math.sin(find(i) * 12.9898) * 43758.5453) % 1;
  return new THREE.BufferAttribute(out, 1);
}

export async function loadModels(onProgress) {
  const loader = new GLTFLoader();
  const names = Object.keys(MODELS);
  let done = 0;
  await Promise.all(names.map(async (name) => {
    const gltf = await loader.loadAsync(`assets/models/${name}.glb`);
    const def = MODELS[name];
    const k = MODEL_SCALE * def.s;
    const parts = [];
    let tris = 0, height = 0;
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const geo = o.geometry;
      geo.applyMatrix4(o.matrixWorld).scale(k, k, k);
      geo.computeBoundingBox();
      height = Math.max(height, geo.boundingBox.max.y);
      tris += geo.index.count / 3;
      const src = o.material, kind = matKind(src.name);
      const map = src.map && (textures[src.map.name] ??= src.map);
      if (kind === 'leaf') geo.setAttribute('aCluster', clusterAttribute(geo));
      parts.push({ geo, kind, map, alphaTest: src.alphaTest });
    });
    for (const p of parts) {
      const o = { kind: p.kind, wind: def.wind, windH: height, flex: def.flex,
        grass: def.cat === 'grass', stone: def.cat === 'stone', tinted: def.cat === 'flower', evergreen: def.evergreen, bush: def.cat === 'plant',
        // whole flower plants follow the bloom calendar; on other plants (flowering bush) only the blossoms do
        bloom: def.cat === 'flower' ? (def.late ? 1 : 2) : p.kind === 'flower' ? 2 : 0 };
      const tex = p.map ? { map: p.map, alphaTest: p.alphaTest } : {};
      p.mat = patch(new THREE.MeshLambertMaterial({
        ...tex, side: THREE.DoubleSide, vertexColors: p.kind === 'solid' && !!p.geo.attributes.color,
      }), o);
      if (def.cat === 'rock') p.mat.color.setRGB(2.1, 1.9, 2.9); // lavender boulders
      p.depth = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, ...tex }), o);
    }
    models[name] = { def, parts, tris, height };
    onProgress(++done / names.length);
  }));
}

const dummy = new THREE.Object3D();
const col = new THREE.Color();

export class Pool {
  constructor(name, scene) {
    this.model = models[name];
    this.scene = scene;
    this.items = [];
    this.meshes = [];
    this.geos = [];
    this.grow(16);
  }

  grow(cap) {
    const copy = (old, size) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * size), size);
      if (old) a.array.set(old.array);
      return a;
    };
    this.cap = cap;
    this.matrix = copy(this.matrix, 16);
    this.inst = copy(this.inst, 4);
    this.tint = copy(this.tint, 3);
    for (const m of this.meshes) this.scene.remove(m);
    for (const g of this.geos) g.dispose();
    this.geos = [];
    this.meshes = this.model.parts.map((p) => {
      // shallow copy: vertex buffers stay shared, only the per-instance attributes are ours
      const g = new THREE.BufferGeometry();
      g.index = p.geo.index;
      for (const key in p.geo.attributes) g.setAttribute(key, p.geo.attributes[key]);
      g.setAttribute('aInst', this.inst).setAttribute('aTint', this.tint);
      this.geos.push(g);
      const mesh = new THREE.InstancedMesh(g, p.mat, cap);
      mesh.instanceMatrix = this.matrix;
      mesh.count = this.items.length;
      mesh.frustumCulled = false; // the whole island is always on screen
      mesh.castShadow = !!this.model.def.shadow;
      mesh.receiveShadow = true;
      mesh.customDepthMaterial = p.depth;
      this.scene.add(mesh);
      return mesh;
    });
  }

  write(i, it, birth) {
    dummy.position.set(it.x, it.y || 0, it.z);
    dummy.rotation.set(0, it.r, 0);
    dummy.scale.set(it.sx, it.sy, it.sx);
    dummy.updateMatrix();
    dummy.matrix.toArray(this.matrix.array, i * 16);
    this.inst.array.set([birth, it.f ?? 1, Math.abs(it.x * 12.9898 + it.z * 78.233) % 1, 0], i * 4);
    col.set(it.c ?? this.model.def.tint ?? 0xffffff).toArray(this.tint.array, i * 3);
  }

  /** The ground under an item moved (terrain brush): only its height changes. */
  lift(it) {
    this.matrix.array[it._i * 16 + 13] = it.y;
    this.matrix.needsUpdate = true;
  }

  sync() {
    this.matrix.needsUpdate = this.inst.needsUpdate = this.tint.needsUpdate = true;
    for (const m of this.meshes) m.count = this.items.length;
  }

  add(it, pop) {
    if (this.items.length === this.cap) this.grow(this.cap * 2);
    it._i = this.items.length;
    it._pool = this;
    this.items.push(it);
    this.write(it._i, it, pop ? U.uTime.value : -10);
    this.sync();
  }

  remove(it) {
    const i = it._i, last = this.items.pop();
    if (last !== it) { // swap the last instance into the hole
      this.items[i] = last;
      last._i = i;
      const n = this.items.length;
      this.matrix.array.copyWithin(i * 16, n * 16, n * 16 + 16);
      this.inst.array.copyWithin(i * 4, n * 4, n * 4 + 4);
      this.tint.array.copyWithin(i * 3, n * 3, n * 3 + 3);
    }
    it._pool = null;
    this.sync();
  }
}

// ---- the garden: every user-placed item -------------------------------------
export class Garden {
  constructor(scene) {
    this.scene = scene;
    this.pools = {};
    this.tris = 0;
    this.version = 0; // bumped on every add / remove, so observers (snowdrifts) know when to rebuild
  }

  /** it: { m: model name, x, z, r, sx, sy, c?: tint, f?: fullness, y? } */
  add(it, pop = true) {
    (this.pools[it.m] ??= new Pool(it.m, this.scene)).add(it, pop);
    this.tris += models[it.m].tris;
    this.version++;
    return it;
  }

  remove(it) {
    if (!it._pool) return false; // already gone (e.g. erased, then undone twice)
    it._pool.remove(it);
    this.tris -= models[it.m].tris;
    this.version++;
    return true;
  }

  /** Items within `r` of (x, z) whose category passes `test`. */
  query(x, z, r, test) {
    const out = [], r2 = r * r;
    for (const name in this.pools) {
      if (test && !test(MODELS[name].cat)) continue;
      for (const it of this.pools[name].items) {
        const dx = it.x - x, dz = it.z - z;
        if (dx * dx + dz * dz < r2) out.push(it);
      }
    }
    return out;
  }

  all() { return Object.values(this.pools).flatMap((p) => p.items); }

  clear() { for (const it of this.all()) this.remove(it); }
}

// One pool per model: all copies of a model are drawn as one InstancedMesh per model part.
import * as THREE from 'three';
import { U } from './foliageMaterial.js';
import { models } from './modelLoader.js';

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

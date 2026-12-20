// One pool per model: all copies of a model are drawn as one InstancedMesh per model part.
import * as THREE from 'three';
import { sharedUniforms } from './foliageMaterial.js';
import { models } from './modelLoader.js';

const INITIAL_CAPACITY = 16;
const NO_POP_IN = -10; // a birth time far in the past: the instance appears at full size at once
const placement = new THREE.Object3D(); // scratch object for composing an instance matrix
const colour = new THREE.Color();

export class Pool {
  constructor(modelName, scene) {
    this.model = models[modelName];
    this.scene = scene;
    /** @type {import('../../types').PoolItem[]} */
    this.items = [];
    /** @type {THREE.InstancedMesh[]} */
    this.meshes = [];
    /** @type {THREE.BufferGeometry[]} */
    this.geometries = [];
    this.capacity = 0;
    // per-instance buffers, shared by the meshes of all parts
    /** @type {THREE.InstancedBufferAttribute} 4 x 4 transform */
    this.matrices = null;
    /** @type {THREE.InstancedBufferAttribute} aInst: birth time, fullness, random seed, unused */
    this.instanceData = null;
    /** @type {THREE.InstancedBufferAttribute} aTint: rgb */
    this.tints = null;
    this.resize(INITIAL_CAPACITY);
  }

  /** Make room for `capacity` instances: larger buffers, and new meshes that use them. */
  resize(capacity) {
    const enlarged = (old, itemSize) => {
      const attribute = new THREE.InstancedBufferAttribute(new Float32Array(capacity * itemSize), itemSize);
      if (old) attribute.array.set(old.array);
      return attribute;
    };
    this.capacity = capacity;
    this.matrices = enlarged(this.matrices, 16);
    this.instanceData = enlarged(this.instanceData, 4);
    this.tints = enlarged(this.tints, 3);
    for (const mesh of this.meshes) this.scene.remove(mesh);
    for (const geometry of this.geometries) geometry.dispose();
    this.geometries = [];
    this.meshes = this.model.parts.map((part) => {
      // shallow copy: vertex buffers stay shared, only the per-instance attributes are ours
      const geometry = new THREE.BufferGeometry();
      geometry.index = part.geometry.index;
      for (const name in part.geometry.attributes) geometry.setAttribute(name, part.geometry.attributes[name]);
      geometry.setAttribute('aInst', this.instanceData).setAttribute('aTint', this.tints);
      this.geometries.push(geometry);
      const mesh = new THREE.InstancedMesh(geometry, part.material, capacity);
      mesh.instanceMatrix = this.matrices;
      mesh.count = this.items.length;
      mesh.frustumCulled = false; // the whole island is always on screen
      mesh.castShadow = !!this.model.definition.shadow;
      mesh.receiveShadow = true;
      mesh.customDepthMaterial = part.depthMaterial;
      this.scene.add(mesh);
      return mesh;
    });
  }

  /** Write an item into slot `index` of the buffers. birthTime starts its pop-in animation. @param {import('../../types').PoolItem} item */
  write(index, item, birthTime) {
    placement.position.set(item.x, item.y || 0, item.z);
    placement.rotation.set(0, item.rotation, 0);
    placement.scale.set(item.scale, item.scaleY, item.scale);
    placement.updateMatrix();
    placement.matrix.toArray(this.matrices.array, index * 16);
    this.instanceData.array.set([birthTime, item.fullness ?? 1, Math.abs(item.x * 12.9898 + item.z * 78.233) % 1, 0], index * 4);
    colour.set(item.tint ?? this.model.definition.tint ?? 0xffffff).toArray(this.tints.array, index * 3);
  }

  /** The ground under an item moved (terrain brush): only its height changes. */
  lift(item) {
    this.matrices.array[item.index * 16 + 13] = item.y;
    this.matrices.needsUpdate = true;
  }

  /** Tell the GPU the buffers and the instance count have changed. */
  upload() {
    this.matrices.needsUpdate = this.instanceData.needsUpdate = this.tints.needsUpdate = true;
    for (const mesh of this.meshes) mesh.count = this.items.length;
  }

  /** popIn: play the pop-in animation (false for items restored from a save). Sets item.pool and item.index. @param {import('../../types').PoolItem} item */
  add(item, popIn) {
    if (this.items.length === this.capacity) this.resize(this.capacity * 2);
    item.index = this.items.length;
    item.pool = this;
    this.items.push(item);
    this.write(item.index, item, popIn ? sharedUniforms.uTime.value : NO_POP_IN);
    this.upload();
  }

  /** @param {import('../../types').PoolItem} item */
  remove(item) {
    const index = item.index, last = this.items.pop();
    if (last !== item) { // move the last instance into the hole
      this.items[index] = last;
      last.index = index;
      const from = this.items.length;
      this.matrices.array.copyWithin(index * 16, from * 16, from * 16 + 16);
      this.instanceData.array.copyWithin(index * 4, from * 4, from * 4 + 4);
      this.tints.array.copyWithin(index * 3, from * 3, from * 3 + 3);
    }
    item.pool = null;
    this.upload();
  }
}

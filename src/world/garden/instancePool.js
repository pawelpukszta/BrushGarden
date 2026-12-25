// One pool per model: all copies of a model are drawn as one InstancedMesh per model part.
import * as THREE from 'three';
import { FLOWER_COLOURS, LEAF_COLOURS } from '../../config/tools.js';
import { sharedUniforms } from './foliageMaterial.js';
import { models } from './modelLoader.js';

const INITIAL_CAPACITY = 16;
const NO_POP_IN = -10; // a birth time far in the past: the instance appears at full size at once
const placement = new THREE.Object3D(); // scratch object for composing an instance matrix
const colour = new THREE.Color();

/** A per-instance buffer for `capacity` instances, starting with the contents of `old` if given. @param {number} capacity @param {number} itemSize @param {THREE.InstancedBufferAttribute} [old] */
function instanceAttribute(capacity, itemSize, old) {
  const attribute = new THREE.InstancedBufferAttribute(new Float32Array(capacity * itemSize), itemSize);
  if (old) attribute.array.set(old.array);
  return attribute;
}

/**
 * The colour of an item's leaves, blades or petals: a tree's or flower's own swatch, otherwise the tint of its model.
 * Returns a scratch colour: copy it to keep it.
 * @param {import('../../types').PoolItem} item @param {import('../../types').ModelDefinition} definition
 */
export function itemColour(item, definition) {
  const swatches = definition.category === 'tree' ? LEAF_COLOURS : definition.category === 'flower' ? FLOWER_COLOURS : null;
  colour.set((swatches && swatches[item.tint ?? -1]) ?? definition.tint ?? 0xffffff);
  return swatches && definition.evergreen ? colour.multiplyScalar(0.7) : colour; // needles: every swatch a little darker
}

export class Pool {
  /** @param {string} modelName a key of MODELS @param {THREE.Scene} scene */
  constructor(modelName, scene) {
    this.model = models[modelName];
    this.scene = scene;
    /** @type {import('../../types').PoolItem[]} */
    this.items = [];
    /** @type {THREE.InstancedMesh[]} */
    this.meshes = [];
    /** @type {THREE.BufferGeometry[]} */
    this.geometries = [];
    this.capacity = INITIAL_CAPACITY;
    // per-instance buffers, shared by the meshes of all parts
    this.matrices = instanceAttribute(this.capacity, 16);    // 4 x 4 transform
    this.instanceData = instanceAttribute(this.capacity, 4); // aInst: birth time, fullness, random seed, 1 = hangs under the island
    this.tints = instanceAttribute(this.capacity, 3);        // aTint: rgb
    this.buildMeshes();
  }

  /** Make room for `capacity` instances: larger buffers, and new meshes that use them. @param {number} capacity */
  resize(capacity) {
    this.capacity = capacity;
    this.matrices = instanceAttribute(capacity, 16, this.matrices);
    this.instanceData = instanceAttribute(capacity, 4, this.instanceData);
    this.tints = instanceAttribute(capacity, 3, this.tints);
    this.buildMeshes();
  }

  /** One InstancedMesh per model part, all reading the per-instance buffers. Replaces the meshes built before. */
  buildMeshes() {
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
      const mesh = new THREE.InstancedMesh(geometry, part.material, this.capacity);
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

  /** Write an item into slot `index` of the buffers. @param {number} index @param {import('../../types').PoolItem} item @param {number} birthTime starts its pop-in animation */
  write(index, item, birthTime) {
    placement.position.set(item.x, item.y || 0, item.z);
    placement.rotation.set(0, item.rotation, 0);
    placement.scale.set(item.scale, item.scaleY, item.scale);
    placement.updateMatrix();
    placement.matrix.toArray(this.matrices.array, index * 16);
    this.instanceData.array.set([birthTime, item.fullness ?? 1, Math.abs(item.x * 12.9898 + item.z * 78.233) % 1, item.under ? 1 : 0], index * 4);
    itemColour(item, this.model.definition).toArray(this.tints.array, index * 3);
  }

  /** The ground under an item moved (terrain brush): only its height changes. @param {import('../../types').PoolItem} item */
  lift(item) {
    this.matrices.array[/** @type {number} */ (item.index) * 16 + 13] = item.y ?? 0;
    this.matrices.needsUpdate = true;
  }

  /** Colour every item again, after a swatch or a model's tint changed (world/colours.js). */
  retint() {
    this.items.forEach((item, index) => itemColour(item, this.model.definition).toArray(this.tints.array, index * 3));
    this.tints.needsUpdate = true;
  }

  /** Tell the GPU the buffers and the instance count have changed. */
  upload() {
    this.matrices.needsUpdate = this.instanceData.needsUpdate = this.tints.needsUpdate = true;
    for (const mesh of this.meshes) mesh.count = this.items.length;
  }

  /** popIn: play the pop-in animation (false for items restored from a save). Sets item.pool and item.index. @param {import('../../types').PoolItem} item @param {boolean} popIn */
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
    const index = /** @type {number} */ (item.index), last = /** @type {import('../../types').PoolItem} */ (this.items.pop());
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

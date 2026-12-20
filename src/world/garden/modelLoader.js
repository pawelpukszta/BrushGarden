// Loads the models listed in config/models.js and prepares their geometry and materials for instancing.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MODEL_SCALE } from '../../config/island.js';
import { MODELS } from '../../config/models.js';
import { applyFoliageShader } from './foliageMaterial.js';

/**
 * Loaded models by name: { definition (its MODELS entry), parts: [{ geometry, material, depthMaterial, texture }],
 * triangles, height }. A part is one mesh of the model (trunk, leaves, ...), drawn with its own material.
 * @type {Record<string, { definition: import('../../types').ModelDefinition, parts: any[], triangles: number, height: number }>}
 */
export const models = {};

THREE.Cache.enabled = true; // every model references the same few textures: fetch and decode each once

const textures = {}; // one THREE.Texture per image file, shared by all models

/** How a part is shaded, from the name of its material in the pack (see applyFoliageShader). */
const shadingKind = (materialName) => (/^Leaves_(NormalTree|TwistedTree|Pine)$/.test(materialName) ? 'leaf'
  : materialName === 'Flowers' ? 'flower' : materialName === 'Grass' || materialName === 'Leaves' ? 'grad' : 'solid');

// Random id per connected group of triangles (= one leaf card / leaf clump).
// The vertex shader hides clusters above the tree's "fullness".
function clusterAttribute(geometry) {
  const indices = geometry.index.array, vertexCount = geometry.attributes.position.count;
  const parent = new Int32Array(vertexCount).map((_, i) => i); // union-find over vertices joined by a triangle
  const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  for (let i = 0; i < indices.length; i += 3) {
    const root = find(indices[i]);
    parent[find(indices[i + 1])] = root;
    parent[find(indices[i + 2])] = root;
  }
  const clusterIds = new Float32Array(vertexCount);
  for (let i = 0; i < vertexCount; i++) clusterIds[i] = Math.abs(Math.sin(find(i) * 12.9898) * 43758.5453) % 1;
  return new THREE.BufferAttribute(clusterIds, 1);
}

/** Load every model; onProgress(fraction) is called as each one arrives. */
export async function loadModels(onProgress) {
  const loader = new GLTFLoader();
  const names = Object.keys(MODELS);
  let loaded = 0;
  await Promise.all(names.map(async (name) => {
    const gltf = await loader.loadAsync(`assets/models/${name}.glb`);
    const definition = MODELS[name];
    const scale = MODEL_SCALE * definition.scale;
    const parts = [];
    let triangles = 0, height = 0;
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((node) => {
      const object = /** @type {THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>} */ (node);
      if (!object.isMesh) return;
      const geometry = object.geometry;
      geometry.applyMatrix4(object.matrixWorld).scale(scale, scale, scale);
      geometry.computeBoundingBox();
      height = Math.max(height, geometry.boundingBox.max.y);
      triangles += geometry.index.count / 3;
      const source = object.material, kind = shadingKind(source.name);
      const texture = source.map && (textures[source.map.name] ??= source.map);
      if (kind === 'leaf') geometry.setAttribute('aCluster', clusterAttribute(geometry));
      parts.push({ geometry, kind, texture, alphaTest: source.alphaTest });
    });
    for (const part of parts) {
      const shaderOptions = { kind: part.kind, wind: definition.wind, windHeight: height, flex: definition.flex,
        grass: definition.category === 'grass', stone: definition.category === 'stone', tinted: definition.category === 'flower',
        evergreen: definition.evergreen, bush: definition.category === 'plant',
        // whole flower plants follow the bloom calendar; on other plants (flowering bush) only the blossoms do
        bloom: definition.category === 'flower' ? (definition.late ? 1 : 2) : part.kind === 'flower' ? 2 : 0 };
      const textureOptions = part.texture ? { map: part.texture, alphaTest: part.alphaTest } : {};
      part.material = applyFoliageShader(new THREE.MeshLambertMaterial({
        ...textureOptions, side: THREE.DoubleSide, vertexColors: part.kind === 'solid' && !!part.geometry.attributes.color,
      }), shaderOptions);
      if (definition.category === 'rock') part.material.color.setRGB(2.1, 1.9, 2.9); // lavender boulders
      part.depthMaterial = applyFoliageShader(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, ...textureOptions }), shaderOptions);
    }
    models[name] = { definition, parts, triangles, height };
    onProgress(++loaded / names.length);
  }));
}

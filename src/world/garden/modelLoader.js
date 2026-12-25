// Loads the models listed in config/models.js and prepares their geometry and materials for instancing.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MODEL_SCALE } from '../../config/island.js';
import { MODELS } from '../../config/models.js';
import { COLOURS } from '../../config/tuning.js';
import { applyFoliageShader } from './foliageMaterial.js';

/**
 * Loaded models by name: { definition (its MODELS entry), parts: [{ geometry, material, depthMaterial, texture }],
 * triangles, height }. A part is one mesh of the model (trunk, leaves, ...), drawn with its own material.
 * @type {Record<string, import('../../types').LoadedModel>}
 */
export const models = {};

/** The pack's rock texture is dark grey: boulders are drawn this many times brighter, in COLOURS.boulderColour. */
export const BOULDER_LIGHT = 12;
/**
 * The same for the bark of the bare and the twisted tree, near black beside the other trunks (the author): drawn
 * brighter, in a colour of COLOURS. By the start of the model's name: [colour, how many times brighter].
 * @type {Record<string, ['bareTreeColour' | 'twistedTreeColour', number]>}
 */
const DARK_BARK = { DeadTree: ['bareTreeColour', 6], TwistedTree: ['twistedTreeColour', 4] };

/** Give a dark trunk its lighter colour (at load, and again when the developer panel changes it). Leaves and other models are left alone. @param {string} name @param {{ kind: import('../../types').ShadingKind, material: THREE.Material }} part */
export function lightenBark(name, part) {
  const bark = DARK_BARK[name.split('_')[0]];
  if (bark && part.kind === 'solid') /** @type {THREE.MeshLambertMaterial} */ (part.material).color.set(COLOURS[bark[0]]).multiplyScalar(bark[1]);
}

THREE.Cache.enabled = true; // every model references the same few textures: fetch and decode each once

/** @type {Record<string, THREE.Texture>} */
const textures = {}; // one THREE.Texture per image file, shared by all models

/** How a part is shaded, from the name of its material in the pack (see applyFoliageShader). */
/** @param {string} materialName @returns {import('../../types').ShadingKind} */
const shadingKind = (materialName) => (/^Leaves_(NormalTree|TwistedTree|Pine)$/.test(materialName) ? 'leaf'
  : materialName === 'Flowers' ? 'flower' : materialName === 'Grass' || materialName === 'Leaves' ? 'grad' : 'solid');

// Random id per connected group of triangles (= one leaf card / leaf clump).
// The vertex shader hides clusters above the tree's "fullness".
/** The triangle index of a model's geometry: every model in the pack has one. @param {THREE.BufferGeometry} geometry */
const indexOf = (geometry) => /** @type {THREE.BufferAttribute} */ (geometry.index);

/** @param {THREE.BufferGeometry} geometry */
function clusterAttribute(geometry) {
  const indices = indexOf(geometry).array, vertexCount = geometry.attributes.position.count;
  const parent = new Int32Array(vertexCount).map((_, i) => i); // union-find over vertices joined by a triangle
  const find = (/** @type {number} */ i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  for (let i = 0; i < indices.length; i += 3) {
    const root = find(indices[i]);
    parent[find(indices[i + 1])] = root;
    parent[find(indices[i + 2])] = root;
  }
  const clusterIds = new Float32Array(vertexCount);
  for (let i = 0; i < vertexCount; i++) clusterIds[i] = Math.abs(Math.sin(find(i) * 12.9898) * 43758.5453) % 1;
  return new THREE.BufferAttribute(clusterIds, 1);
}

/** Load every model. @param {(fraction: number) => void} onProgress called as each one arrives */
export async function loadModels(onProgress) {
  const loader = new GLTFLoader();
  const names = Object.keys(MODELS);
  let loaded = 0;
  await Promise.all(names.map(async (name) => {
    const gltf = await loader.loadAsync(`assets/models/${name}.glb`);
    const definition = MODELS[name];
    const scale = MODEL_SCALE * definition.scale;
    /** @type {{ geometry: THREE.BufferGeometry, kind: import('../../types').ShadingKind, texture: THREE.Texture | null, alphaTest: number }[]} */
    const meshes = [];
    let triangles = 0, height = 0;
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((node) => {
      const object = /** @type {THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>} */ (node);
      if (!object.isMesh) return;
      const geometry = object.geometry;
      geometry.applyMatrix4(object.matrixWorld).scale(scale, scale, scale);
      geometry.computeBoundingBox();
      height = Math.max(height, geometry.boundingBox?.max.y ?? 0);
      triangles += indexOf(geometry).count / 3;
      const source = object.material, kind = shadingKind(source.name);
      const texture = source.map && (textures[source.map.name] ??= source.map);
      if (kind === 'leaf') geometry.setAttribute('aCluster', clusterAttribute(geometry));
      meshes.push({ geometry, kind, texture, alphaTest: source.alphaTest });
    });
    // the materials need the height of the whole model, so they are made once every mesh has been measured
    const parts = meshes.map(({ geometry, kind, texture, alphaTest }) => {
      /** @type {import('../../types').FoliageShaderOptions} */
      const shaderOptions = { kind, wind: definition.wind, windHeight: height, flex: definition.flex,
        grass: definition.category === 'grass', stone: definition.category === 'stone', frozen: definition.frozen, thins: definition.thins, tinted: definition.category === 'flower',
        evergreen: definition.evergreen, head: definition.head, bush: definition.category === 'plant',
        // whole flower plants follow the bloom calendar; on other plants (flowering bush) only the blossoms do
        bloom: definition.category === 'flower' ? (definition.late ? 1 : 2) : kind === 'flower' || definition.blooms ? 2 : 0 };
      const textureOptions = texture ? { map: texture, alphaTest } : {};
      const material = applyFoliageShader(new THREE.MeshLambertMaterial({
        ...textureOptions, side: THREE.DoubleSide, vertexColors: kind === 'solid' && !!geometry.attributes.color,
      }), shaderOptions);
      if (definition.category === 'rock') material.color.set(COLOURS.boulderColour).multiplyScalar(BOULDER_LIGHT);
      lightenBark(name, { kind, material });
      const depthMaterial = applyFoliageShader(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, ...textureOptions }), shaderOptions);
      return { geometry, kind, texture, material, depthMaterial };
    });
    models[name] = { definition, parts, triangles, height };
    onProgress(++loaded / names.length);
  }));
}

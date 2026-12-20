// Loads the models listed in config/models.js and prepares their geometry and materials for instancing.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MODEL_SCALE } from '../../config/island.js';
import { MODELS } from '../../config/models.js';
import { patch } from './foliageMaterial.js';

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

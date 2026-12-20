// Previews under the cursor: a ghost of the tree or plant the next click will place, and a live glow light.
import * as THREE from 'three';
import { GLOW_COLOURS } from '../config/tools.js';
import { scene } from '../core/renderer.js';
import { brushSettingsOf, editing } from '../core/state.js';
import { randomBetween, pickOne, randomVariant } from '../core/random.js';
import { world } from '../world/world.js';
import { models } from '../world/garden/modelLoader.js';
import { brushCursor } from '../editing/brushCursor.js';

// Single-placement brushes roll their next model in advance so a ghost of it can follow the cursor.
/** @typedef {{ key: string, model: string, rotation: number, sizeFactor: number }} NextPlacement key: the tool and kind it was rolled for */
/** @type {NextPlacement | null} */
let next = null;

/** @param {'tree' | 'plant'} toolId @param {{ kind: number }} settings @returns {NextPlacement | null} null for kinds that are scattered, not placed singly */
function roll(toolId, settings) {
  const model = toolId === 'tree' ? randomVariant(['CommonTree', 'Pine', 'TwistedTree', 'DeadTree'][settings.kind], 5)
    : ['Bush_Common', 'Bush_Common_Flowers', 'Fern_1', null, pickOne(['Plant_1', 'Plant_1_Big', 'Plant_7', 'Plant_7_Big']), null][settings.kind];
  return model ? { key: toolId + settings.kind, model, rotation: randomBetween(0, 6.283), sizeFactor: randomBetween(0.9, 1.1) } : null;
}

/** The model the ghost has been showing (or a fresh roll); the brush places exactly that one. Null for kinds without a ghost. @param {'tree' | 'plant'} toolId @param {{ kind: number }} settings */
export function takeNext(toolId, settings) {
  const taken = next?.key === toolId + settings.kind ? next : roll(toolId, settings);
  next = null;
  return taken;
}

const ghost = new THREE.Group();
ghost.visible = false;
scene.add(ghost);
/** @type {string | null} */
let ghostModel = null;
const WHITE_TEXTURE = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
WHITE_TEXTURE.needsUpdate = true;

/** @param {string} model a key of MODELS */
function buildGhost(model) {
  ghost.clear();
  ghostModel = model;
  for (const part of models[model].parts) {
    const mesh = new THREE.Mesh(part.geometry, new THREE.ShaderMaterial({ // flat silhouette cut out by the texture's alpha
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { map: { value: part.texture || WHITE_TEXTURE } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main() { if (texture2D(map, vUv).a < 0.2) discard; gl_FragColor = vec4(0.9, 0.9, 0.9, 0.1); }',
    }));
    mesh.renderOrder = 9;
    ghost.add(mesh);
  }
}

/** Per frame: move the ghost and the glow preview with the cursor, or hide them. */
export function updatePreview() {
  const { island, lights } = world, { tool, painting } = editing;
  const settings = brushSettingsOf(tool.id), ghostTool = tool.id === 'tree' || tool.id === 'plant' ? tool.id : null;
  if (ghostTool && next?.key !== ghostTool + settings.kind) next = roll(ghostTool, /** @type {{ kind: number }} */ (settings));
  ghost.visible = !!(ghostTool && next && brushCursor.visible && !painting);
  // Glow light preview: the light the next click would place rides the cursor.
  // Hidden right on top of the newest light, so a fresh click does not look twice as bright.
  const x = brushCursor.position.x, z = brushCursor.position.z, newest = lights.glows.at(-1);
  const previous = lights.preview; // one object for as long as the preview lasts: its light follows it without fading
  lights.preview = tool.id === 'glow' && brushCursor.visible && !painting && !(newest && Math.hypot(newest.x - x, newest.z - z) < 0.5)
    ? Object.assign(previous || {}, { x, z, size: settings.size, brightness: settings.brightness, colour: GLOW_COLOURS[settings.colour] }) : null;
  if (lights.preview !== previous) lights.sync();
  if (!ghost.visible || !next) return;
  if (ghostModel !== next.model) buildGhost(next.model);
  ghost.position.copy(brushCursor.position).setY(island.terrain.height(x, z));
  ghost.rotation.y = next.rotation;
  ghost.scale.setScalar(settings.size * next.sizeFactor);
}

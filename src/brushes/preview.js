// Previews under the cursor: a ghost of the tree or plant the next click will place, and a live glow light.
import * as THREE from 'three';
import { GLOW_COLOURS } from '../config/tools.js';
import { scene } from '../core/renderer.js';
import { brushSettings, editing } from '../core/state.js';
import { randomBetween, pickOne, randomVariant } from '../core/random.js';
import { world } from '../world/world.js';
import { models } from '../world/garden/modelLoader.js';
import { brushCursor } from '../editing/brushCursor.js';

// Single-placement brushes roll their next model in advance so a ghost of it can follow the cursor.
let next = null; // { key: tool and kind it was rolled for, model, rotation, sizeFactor }

function roll(toolId, settings) {
  const model = toolId === 'tree' ? randomVariant(['CommonTree', 'Pine', 'TwistedTree', 'DeadTree'][settings.kind], 5)
    : ['Bush_Common', 'Bush_Common_Flowers', 'Fern_1', null, pickOne(['Plant_1', 'Plant_1_Big', 'Plant_7', 'Plant_7_Big']), null][settings.kind];
  return model && { key: toolId + settings.kind, model, rotation: randomBetween(0, 6.283), sizeFactor: randomBetween(0.9, 1.1) };
}

/** The model the ghost has been showing (or a fresh roll); the brush places exactly that one. Null for kinds without a ghost. */
export function takeNext(toolId, settings) {
  const taken = next?.key === toolId + settings.kind ? next : roll(toolId, settings);
  next = null;
  return taken;
}

const ghost = new THREE.Group();
ghost.visible = false;
scene.add(ghost);
let ghostModel = null;
const WHITE_TEXTURE = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
WHITE_TEXTURE.needsUpdate = true;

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
  const settings = brushSettings[tool.id], hasGhost = tool.id === 'tree' || tool.id === 'plant';
  if (hasGhost && next?.key !== tool.id + settings.kind) next = roll(tool.id, settings);
  ghost.visible = !!(hasGhost && next && brushCursor.visible && !painting);
  // Glow light preview: the light the next click would place rides the cursor.
  // Hidden right on top of the newest light, so a fresh click does not look twice as bright.
  const x = brushCursor.position.x, z = brushCursor.position.z, newest = lights.glows.at(-1);
  const previous = lights.preview; // one object for as long as the preview lasts: its light follows it without fading
  lights.preview = tool.id === 'glow' && brushCursor.visible && !painting && !(newest && Math.hypot(newest.x - x, newest.z - z) < 0.5)
    ? Object.assign(previous || {}, { x, z, size: settings.size, brightness: settings.brightness, colour: GLOW_COLOURS[settings.colour] }) : null;
  if (lights.preview !== previous) lights.sync();
  if (!ghost.visible) return;
  if (ghostModel !== next.model) buildGhost(next.model);
  ghost.position.copy(brushCursor.position).setY(island.terrain.height(x, z));
  ghost.rotation.y = next.rotation;
  ghost.scale.setScalar(settings.size * next.sizeFactor);
}

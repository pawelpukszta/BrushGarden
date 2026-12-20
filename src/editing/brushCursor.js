// The ring on the ground that shows where the brush is and how wide it paints.
import * as THREE from 'three';
import { scene } from '../core/renderer.js';
import { brushSettingsOf, editing } from '../core/state.js';

export const brushCursor = new THREE.Mesh(
  new THREE.RingGeometry(0.95, 1, 64).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false, fog: false }));
brushCursor.renderOrder = 10;
brushCursor.visible = false;
scene.add(brushCursor);

/** Per frame: ease the ring to the radius of the tool in hand; it tightens a little while painting. */
export function updateBrushCursor() {
  const { tool, painting } = editing;
  const radius = tool.radius ? tool.radius(brushSettingsOf(tool.id)) : 0.5;
  brushCursor.scale.setScalar(THREE.MathUtils.lerp(brushCursor.scale.x, radius * (painting ? 0.94 : 1), 0.25));
}

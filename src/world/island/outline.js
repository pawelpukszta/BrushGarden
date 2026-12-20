// The island outline and the meshes built from it.
import * as THREE from 'three';
import { ISLAND_RADIUS } from '../../config/island.js';

/** Distance from the centre to the island edge at a polar angle: a wobbly, hand-drawn looking outline. @param {number} angle radians */
export const edgeRadius = (angle) => ISLAND_RADIUS * (0.88 + 0.09 * Math.sin(2 * angle + 1.3) + 0.05 * Math.sin(3 * angle + 0.5) + 0.03 * Math.sin(5 * angle + 2));

/** Whether (x, z) is on the island, at least `margin` in from the edge. @param {number} x @param {number} z @param {number} [margin] */
export const inside = (x, z, margin = 0) => Math.hypot(x, z) < edgeRadius(Math.atan2(z, x)) - margin;

/** @param {number[]} positions @param {number[]} indices @param {number[]} [uvs] */
function indexedGeometry(positions, indices, uvs) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (uvs) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Flat fan from the centre to the outline at height y (the water surface). @param {number} y */
export function outlineFan(y) {
  const SEGMENTS = 128, positions = [0, y, 0], /** @type {number[]} */ indices = [];
  for (let i = 0; i < SEGMENTS; i++) {
    const angle = (i / SEGMENTS) * Math.PI * 2, radius = edgeRadius(angle);
    positions.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    indices.push(0, 1 + ((i + 1) % SEGMENTS), 1 + i);
  }
  return indexedGeometry(positions, indices);
}

/** Polar grid over the island top: ring 0 is the centre, the last ring is the outline; uv.y = 0..1 from centre to rim.
 *  The ground and the snow sheet (effects/snowdrifts.js) share it, so both sample the terrain at the same points. */
export function polarGrid() {
  const SEGMENTS = 160, RINGS = 56, /** @type {number[]} */ positions = [], /** @type {number[]} */ uvs = [], /** @type {number[]} */ indices = [];
  for (let ring = 0; ring <= RINGS; ring++) {
    for (let i = 0; i < SEGMENTS; i++) { // the columns wrap around, so normals are smooth across the seam
      const angle = (i / SEGMENTS) * Math.PI * 2, radius = edgeRadius(angle) * (ring / RINGS);
      positions.push(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      uvs.push(i / SEGMENTS, ring / RINGS);
      if (ring < RINGS) {
        const here = ring * SEGMENTS + i, next = ring * SEGMENTS + (i + 1) % SEGMENTS;
        indices.push(here, next + SEGMENTS, here + SEGMENTS, here, next, next + SEGMENTS);
      }
    }
  }
  return indexedGeometry(positions, indices, uvs);
}

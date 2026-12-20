// The island outline and the meshes built from it.
import * as THREE from 'three';
import { ISLAND_R } from '../../config/island.js';

/** Island edge radius for a polar angle: a wobbly, hand-drawn looking outline. */
export const edgeR = (a) => ISLAND_R * (0.88 + 0.09 * Math.sin(2 * a + 1.3) + 0.05 * Math.sin(3 * a + 0.5) + 0.03 * Math.sin(5 * a + 2));
export const inside = (x, z, margin = 0) => Math.hypot(x, z) < edgeR(Math.atan2(z, x)) - margin;

/** Flat fan from the centre to the outline at height y (the water surface). */
export function outlineFan(y) {
  const N = 128, pos = [0, y, 0], idx = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, r = edgeR(a);
    pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
    idx.push(0, 1 + ((i + 1) % N), 1 + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Polar grid over the island top: ring 0 is the centre, the last ring is the outline; uv.y = 0..1 from centre to rim.
 *  The ground and the snow sheet (effects/snowdrifts.js) share it, so both sample the terrain at the same points. */
export function polarGrid() {
  const SEG = 160, RINGS = 56, pos = [], uv = [], idx = [];
  for (let k = 0; k <= RINGS; k++) {
    for (let i = 0; i < SEG; i++) { // the columns wrap around, so normals are smooth across the seam
      const a = (i / SEG) * Math.PI * 2, r = edgeR(a) * (k / RINGS);
      pos.push(Math.cos(a) * r, 0, Math.sin(a) * r);
      uv.push(i / SEG, k / RINGS);
      if (k < RINGS) { const p = k * SEG + i, q = k * SEG + (i + 1) % SEG; idx.push(p, q + SEG, p + SEG, p, q, q + SEG); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

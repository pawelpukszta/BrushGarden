// The rock under the island: a grass lip, a band of soil, a pale ledge and rock hanging down in several peaks.
// Shape and colours follow the floating islands of the Sky Realms pack by Harmashyn (the look only; no asset of the pack is used).
import * as THREE from 'three';
import { ISLAND_SCALE } from '../../config/island.js';
import { CLIFF } from '../../config/tuning.js';
import { edgeRadius } from './outline.js';

/** A repeatable random number in 0..1 for (a, b) and the Seed slider. @param {number} a @param {number} b */
const hash = (a, b) => { const value = Math.sin(a * 12.9898 + b * 78.233 + CLIFF.seed * 37.719) * 43758.5453; return value - Math.floor(value); };

/** The cliff mesh geometry, built from the CLIFF values: call again after one of them changes. Flat-shaded, coloured per face. */
export function cliffGeometry() {
  const segments = Math.round(CLIFF.facets), rings = Math.max(3, Math.round(segments / 5));
  const lip = CLIFF.lip * ISLAND_SCALE, soil = CLIFF.soil * ISLAND_SCALE, fullDepth = CLIFF.depth * ISLAND_SCALE;
  // the peaks: cones hanging under the island, the first one the deepest
  const peaks = Array.from({ length: Math.round(CLIFF.peaks) }, (_, i) => {
    const angle = hash(i, 1) * Math.PI * 2, distance = i ? CLIFF.spread * (0.6 + 0.4 * hash(i, 2)) * edgeRadius(angle) : CLIFF.spread * 0.3 * edgeRadius(angle);
    return { x: Math.cos(angle) * distance, z: Math.sin(angle) * distance, depth: i ? 1 - CLIFF.uneven * (0.3 + 0.7 * hash(i, 3)) : 1, radius: edgeRadius(angle) * (0.35 + 0.2 * hash(i, 4)) };
  });
  /** Depth of the rock under (x, z), as a share of the full depth: a shallow slab everywhere plus the peaks. @param {number} x @param {number} z */
  const rockDepth = (x, z) => CLIFF.body + (1 - CLIFF.body) * Math.max(...peaks.map((peak) => peak.depth * Math.max(0, 1 - Math.hypot(x - peak.x, z - peak.z) / peak.radius)));

  // Rows of vertices from the rim down to the centre of the underside; band = what the faces below a row are made of.
  /** @type {number[]} */ const positions = [];
  /** @type {('lip' | 'soil' | 'rock')[]} */ const bands = [];
  /** @param {'lip' | 'soil' | 'rock'} band @param {(angle: number, i: number) => [radius: number, y: number]} place */
  const row = (band, place) => {
    bands.push(band);
    for (let i = 0; i < segments; i++) {
      const angle = (i / segments) * Math.PI * 2, [radius, y] = place(angle, i);
      positions.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    }
  };
  const soilBottom = (/** @type {number} */ i) => -lip - soil * (0.5 + hash(i, 5)); // a zigzag lower edge, as if the soil crumbled
  const ledge = (/** @type {number} */ i) => CLIFF.ledge * ISLAND_SCALE * (0.2 + 0.8 * hash(i, 6));
  row('lip', (angle) => [edgeRadius(angle) + 0.02, 0]);
  row('lip', (angle) => [edgeRadius(angle) + 0.06 * ISLAND_SCALE, -lip]);
  row('soil', (angle) => [edgeRadius(angle) - 0.12 * ISLAND_SCALE, -lip]);
  row('rock', (angle, i) => [edgeRadius(angle) - 0.16 * ISLAND_SCALE, soilBottom(i)]);
  row('rock', (angle, i) => [edgeRadius(angle) - 0.16 * ISLAND_SCALE + ledge(i), soilBottom(i) - 0.05]); // the ledge: pale rock stepping out from under the soil
  for (let ring = 1; ring <= rings; ring++) {
    const inward = Math.pow(ring / rings, 1.5); // more rows near the rim, where the wall is steepest
    const wall = 1 - Math.pow(1 - inward, CLIFF.steep); // 0 at the rim, 1 under the centre
    row('rock', (angle, i) => {
      const jitter = ring < rings ? CLIFF.rough : 0; // the centre row is one point
      const radius = (edgeRadius(angle) - 0.16 * ISLAND_SCALE + ledge(i) * (1 - inward)) * (1 - inward) * (1 + jitter * 0.5 * (hash(i, ring + 10) - 0.5) / rings * 4);
      const x = Math.cos(angle) * radius, z = Math.sin(angle) * radius;
      let depth = wall * rockDepth(x, z) * fullDepth * (1 + jitter * 0.35 * (hash(i, ring + 40) - 0.5));
      const step = fullDepth / 6; // strata: depths pulled towards steps, so the rock reads as layers
      depth += (Math.round(depth / step) * step - depth) * CLIFF.strata;
      return [radius, soilBottom(i) - 0.05 - depth];
    });
  }

  // One flat-coloured triangle pair per cell.
  /** @type {number[]} */ const vertices = [], /** @type {number[]} */ colours = [];
  const colour = new THREE.Color(), warmth = new THREE.Color(), deepRock = new THREE.Color(CLIFF.deepRockColour), deepest = Math.min(...positions.filter((_, i) => i % 3 === 1));
  const corner = (/** @type {number} */ r, /** @type {number} */ i) => positions.slice((r * segments + i % segments) * 3, (r * segments + i % segments) * 3 + 3);
  for (let r = 0; r < bands.length - 1; r++) {
    for (let i = 0; i < segments; i++) {
      const cell = [corner(r, i), corner(r, i + 1), corner(r + 1, i), corner(r + 1, i + 1)];
      [[0, 1, 2], [1, 3, 2]].forEach((triangle, half) => {
        const [a, b, c] = triangle.map((index) => new THREE.Vector3(...cell[index]));
        const y = (a.y + b.y + c.y) / 3, up = Math.max(0, b.sub(a).cross(c.sub(a)).normalize().y); // 1 = the face looks straight up
        if (bands[r] === 'lip') colour.set(CLIFF.lipColour);
        else if (bands[r] === 'soil') colour.set(CLIFF.soilColour);
        // the square root keeps the pale rock to the top quarter, as in the pack: most of the cliff is close to the deep colour
        else colour.set(CLIFF.rockColour).lerp(deepRock, Math.sqrt(THREE.MathUtils.clamp((y + lip + soil) / (deepest + lip + soil), 0, 1)));
        // the sky lights faces that look down or sideways only dimly and in lilac: brighten and warm them; faces the sun reaches stay as they are
        const light = 1 + (CLIFF.light - 1) * (1 - up);
        colour.multiply(warmth.setRGB(light * (1 + CLIFF.warm), light, light * (1 - CLIFF.warm)));
        colour.multiplyScalar(1 + CLIFF.shade * (hash(r * 97 + i, half + 7) - 0.5) * 2); // every face its own shade
        for (const index of triangle) { vertices.push(...cell[index]); colours.push(colour.r, colour.g, colour.b); }
      });
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  return geometry;
}

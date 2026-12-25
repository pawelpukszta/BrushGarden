// Terrain: the height of the island top.
// Gentle hills and hollows as one height value per cell of a square grid. The rim always stays at zero (cliff, rim
// boulders and waterfalls rely on it). Water lies flat at zero and has a bed: the ground under it is at least
// WATER.shallow below it and at most MAX_HOLLOW_DEPTH, and dry ground beside it is held at zero (a dry dip below the
// water level would look like a leak). No slope is steeper than MAX_SLOPE: no walls, and no wells.
import * as THREE from 'three';
import { MASK_HALF, MASK_RES } from '../../config/island.js';
import { WATER } from '../../config/tuning.js';
import { edgeRadius } from './outline.js';

const GRID = 128, CELL_COUNT = GRID * GRID, CELL = (2 * MASK_HALF) / GRID; // cells per side, in all, and the size of one
export const MAX_HILL_HEIGHT = 1.5, MAX_HOLLOW_DEPTH = 1;
const MAX_SLOPE = 0.6; // rise over run, about 31 degrees
export const WATER_EDGE = 0.46; // water mask value from which the water surface is drawn
export const TERRAIN_MODE = { RAISE: 0, LOWER: 1, SMOOTH: 2 }; // the values of the Terrain brush's Mode control
// scratch buffers for settle(): the terrain split into what stands above zero and what lies below
const hills = new Float32Array(CELL_COUNT), hollows = new Float32Array(CELL_COUNT);

/**
 * Limit the slope of a height field, in place.
 * direction 1: cut down whatever stands too high above a neighbour; -1: lift whatever lies too far below one.
 * Two sweeps over the grid, forward and backward, each cell looking at the neighbours already visited
 * (a chamfer distance transform), reach every cell.
 * @param {Float32Array} heights @param {1 | -1} direction
 */
function limitSlope(heights, direction) {
  const step = MAX_SLOPE * CELL * direction, diagonalStep = step * Math.SQRT2; // the most a neighbour may differ
  const limit = direction > 0 ? Math.min : Math.max;
  for (const sweep of [1, -1]) {
    for (let n = 0; n < CELL_COUNT; n++) {
      const cell = sweep > 0 ? n : CELL_COUNT - 1 - n, column = cell % GRID;
      const previousRow = cell - sweep * GRID; // the cell beside this one in the row swept just before
      let height = heights[cell];
      if (column - sweep >= 0 && column - sweep < GRID) height = limit(height, heights[cell - sweep] + step);
      if (previousRow >= 0 && previousRow < CELL_COUNT) {
        height = limit(height, heights[previousRow] + step);
        if (column > 0) height = limit(height, heights[previousRow - 1] + diagonalStep);
        if (column < GRID - 1) height = limit(height, heights[previousRow + 1] + diagonalStep);
      }
      heights[cell] = height;
    }
  }
}

export class Terrain {
  /**
   * @param {import('./paintMask.js').Mask} waterMask the ground is pressed flat under water
   * @param {THREE.BufferGeometry} groundGeometry the polar grid whose vertices follow the heights
   */
  constructor(waterMask, groundGeometry) {
    this.water = waterMask;
    this.ground = groundGeometry;
    this.heights = new Float32Array(CELL_COUNT); // one per cell, row by row along z
    this.heightLimits = new Float32Array(CELL_COUNT); // per cell, 0..1: how far dry ground may leave zero (see updateHeightLimits)
    this.beds = new Float32Array(CELL_COUNT); // per cell, 0..1: how much of a water bed it is (0 = dry, less than 1 at the bank and near the rim)
    this.limitsForWaterVersion = -1;
    this.hilly = false; // false while the top is still perfectly flat: lets callers skip terrain work
    /** The heights as a texture, for the snow sheet's shader. */
    this.heightMap = new THREE.DataTexture(new Uint16Array(CELL_COUNT), GRID, GRID, THREE.RedFormat, THREE.HalfFloatType);
    this.heightMap.magFilter = this.heightMap.minFilter = THREE.LinearFilter;
    this.heightMap.needsUpdate = true;
  }

  /** Ground height at (x, z): bilinear, with the same texel centres the GPU uses for heightMap. @param {number} x @param {number} z */
  height(x, z) {
    if (!this.hilly) return 0;
    const toGrid = (/** @type {number} */ coordinate) => Math.min(Math.max((coordinate + MASK_HALF) / CELL - 0.5, 0), GRID - 1.001);
    const gridX = toGrid(x), gridZ = toGrid(z), column = gridX | 0, row = gridZ | 0, blendX = gridX - column, blendZ = gridZ - row;
    const heights = this.heights, cell = row * GRID + column;
    return (heights[cell] * (1 - blendX) + heights[cell + 1] * blendX) * (1 - blendZ)
      + (heights[cell + GRID] * (1 - blendX) + heights[cell + GRID + 1] * blendX) * blendZ;
  }

  /** Where things that float or hover stand: the ground, or the water surface over a bed. @param {number} x @param {number} z */
  surface(x, z) {
    const ground = this.height(x, z);
    return ground < 0 && this.water.sample(x, z) > WATER_EDGE ? 0 : ground;
  }

  /**
   * Visit the cells within `radius` of (x, z), or every cell when radius is undefined.
   * @param {number} x @param {number} z @param {number | undefined} radius
   * @param {(cell: number, cellX: number, cellZ: number) => void} visit cell: index into heights; cellX, cellZ: its centre
   */
  forEachCell(x, z, radius, visit) {
    const first = (/** @type {number} */ centre) => (radius === undefined ? 0 : Math.max(0, Math.floor((centre - radius + MASK_HALF) / CELL)));
    const last = (/** @type {number} */ centre) => (radius === undefined ? GRID - 1 : Math.min(GRID - 1, Math.ceil((centre + radius + MASK_HALF) / CELL)));
    for (let row = first(z); row <= last(z); row++) {
      for (let column = first(x); column <= last(x); column++) visit(row * GRID + column, (column + 0.5) * CELL - MASK_HALF, (row + 0.5) * CELL - MASK_HALF);
    }
  }

  /** One dab of the terrain brush at (x, z). amount: height added or removed at the centre; mode: a TERRAIN_MODE. @param {number} x @param {number} z @param {number} radius @param {number} amount @param {number} mode */
  sculpt(x, z, radius, amount, mode) {
    const heights = this.heights;
    this.hilly = true;
    this.forEachCell(x, z, radius, (cell, cellX, cellZ) => {
      const distance = Math.hypot(cellX - x, cellZ - z) / radius;
      if (distance >= 1) return;
      const falloff = (1 - distance * distance) * (1 - distance * distance); // soft dome: zero slope at the centre and at the edge
      if (mode === TERRAIN_MODE.SMOOTH) {
        const neighbourAverage = (heights[cell - 1] + heights[cell + 1] + heights[cell - GRID] + heights[cell + GRID]) / 4;
        heights[cell] += (neighbourAverage - heights[cell]) * Math.min(1, amount * 8 * falloff) || 0; // || 0: no neighbours at the map border
      } else heights[cell] += (mode === TERRAIN_MODE.LOWER ? -amount : amount) * falloff;
    });
    this.settle(mode);
  }

  /**
   * Enforce the limits on the whole terrain, then show the result. Hills and hollows are handled apart, so the cells
   * held at zero (rim, banks) pull hills down and hollows up around them. Call it after the water mask changed too.
   * @param {number} [mode] the brush mode that just changed the terrain, if any: a raised peak lifts the ground around
   * it and a dug hole deepens it, like piling or scooping sand, instead of being cut off by the slope limit.
   */
  settle(mode) {
    const heights = this.heights, limits = this.updateHeightLimits(), beds = this.beds; // first: it fills beds whose water is gone
    for (let cell = 0; cell < CELL_COUNT; cell++) { hills[cell] = Math.max(heights[cell], 0); hollows[cell] = Math.min(heights[cell], 0); }
    if (mode === TERRAIN_MODE.RAISE) limitSlope(hills, -1);
    if (mode === TERRAIN_MODE.LOWER) limitSlope(hollows, 1);
    for (let cell = 0; cell < CELL_COUNT; cell++) {
      hills[cell] = Math.min(hills[cell], MAX_HILL_HEIGHT * limits[cell]);
      hollows[cell] = Math.min(Math.max(hollows[cell], -MAX_HOLLOW_DEPTH * Math.max(limits[cell], beds[cell])), -WATER.shallow * beds[cell]);
    }
    limitSlope(hills, 1);
    limitSlope(hollows, -1);
    for (let cell = 0; cell < CELL_COUNT; cell++) heights[cell] = hills[cell] + hollows[cell];
    this.hilly = heights.some((height) => height !== 0);
    this.refresh();
  }

  /** How far each dry cell may leave zero, 0..1 (0 at the rim and at water), and `beds`. Rebuilt only when the water mask has changed. */
  updateHeightLimits() {
    if (this.limitsForWaterVersion === this.water.texture.version) return this.heightLimits;
    this.limitsForWaterVersion = this.water.texture.version;
    const limits = this.heightLimits, beds = this.beds;
    const maskPixelsPerCell = MASK_RES / GRID, reach = 1.5 * maskPixelsPerCell | 0, waterPixels = this.water.snapshot().data;
    const clampToMask = (/** @type {number} */ pixel) => Math.min(Math.max(pixel, 0), MASK_RES - 1);
    const waterAt = (/** @type {number} */ pixelX, /** @type {number} */ pixelY) => waterPixels[(clampToMask(pixelY) * MASK_RES + clampToMask(pixelX)) * 4] / 255;
    this.forEachCell(0, 0, undefined, (cell, cellX, cellZ) => {
      // water is a flat sheet at zero: no hill under it or a little around it (1.5 cells, so no bank pokes through), and no dry hollow there
      const pixelX = (cell % GRID + 0.5) * maskPixelsPerCell | 0, pixelY = (Math.floor(cell / GRID) + 0.5) * maskPixelsPerCell | 0;
      let wetness = 0; // the wettest of nine samples around the cell
      for (let offsetY = -reach; offsetY <= reach; offsetY += reach) {
        for (let offsetX = -reach; offsetX <= reach; offsetX += reach) wetness = Math.max(wetness, waterAt(pixelX + offsetX, pixelY + offsetY));
      }
      // nothing rises or sinks at the rim, and the allowed height grows over the first two units inland
      const distanceFromRim = edgeRadius(Math.atan2(cellZ, cellX)) - Math.hypot(cellX, cellZ);
      const inland = THREE.MathUtils.smoothstep(distanceFromRim, 0.3, 2.3);
      limits[cell] = inland * (1 - THREE.MathUtils.smoothstep(wetness, 0.02, 0.3));
      const bed = inland * THREE.MathUtils.smoothstep(waterAt(pixelX, pixelY), WATER_EDGE, 0.7);
      // water taken away (eraser) takes its bed along: a dry pit below the water level beside what is left would read as a hole in the water
      if (bed < beds[cell]) this.heights[cell] = Math.min(this.heights[cell], 0) * bed / beds[cell] + Math.max(this.heights[cell], 0);
      beds[cell] = bed;
    });
    return limits;
  }

  /** Push the height values to the ground mesh and to the texture the snow sheet reads. */
  refresh() {
    const texels = /** @type {Uint16Array} */ (this.heightMap.image.data), positions = this.ground.attributes.position;
    for (let cell = 0; cell < texels.length; cell++) texels[cell] = THREE.DataUtils.toHalfFloat(this.heights[cell]);
    this.heightMap.needsUpdate = true;
    for (let vertex = 0; vertex < positions.count; vertex++) positions.setY(vertex, this.height(positions.getX(vertex), positions.getZ(vertex)));
    positions.needsUpdate = true;
    this.ground.computeVertexNormals();
    // the first ring of the polar grid is one point (the centre) repeated: give all its copies the average normal of the next ring
    const normals = this.ground.attributes.normal;
    let ringSize = 0, sumX = 0, sumY = 0, sumZ = 0;
    while (positions.getX(ringSize) === 0 && positions.getZ(ringSize) === 0) ringSize++;
    for (let vertex = ringSize; vertex < 2 * ringSize; vertex++) { sumX += normals.getX(vertex); sumY += normals.getY(vertex); sumZ += normals.getZ(vertex); }
    const length = Math.hypot(sumX, sumY, sumZ);
    for (let vertex = 0; vertex < ringSize; vertex++) normals.setXYZ(vertex, sumX / length, sumY / length, sumZ / length);
  }

  /** Replace the whole terrain (undo, load, new island). @param {ArrayLike<number> | null} values heights per cell, or null for flat */
  setHeights(values) {
    if (values) this.heights.set(values); else this.heights.fill(0);
    this.hilly = this.heights.some((height) => height !== 0);
    this.refresh();
  }
}

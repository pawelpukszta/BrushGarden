// Foam and rings where things stand in water: a map of what stands there, for the water shader.
// A soft dot per rock, stone, tree trunk and reed that is in or at water, drawn into a canvas like the paint masks:
// 1 at the thing (less at a reed), falling to 0 over CONTACT.reach. The water shader (island.js) turns the map's very
// top into a thin band of foam hugging the thing and the rest into rings that travel away from it.
import { CONTACT } from '../../config/tuning.js';
import { MASK_RES } from '../../config/island.js';
import { MODELS } from '../../config/models.js';
import { Mask } from '../island/paintMask.js';

// radius of what stands in the water, per unit of the item's scale
/** @type {Partial<Record<import('../../types').ModelCategory, number>>} */
const FOOT = { rock: 0.19, stone: 0.11, tree: 0.1, grass: 0.05 }; // on the small side on purpose: too large shows as a collar of foam on open water
const REED_MARK = '#999'; // under the foam's range: a bed of reeds would otherwise be one sheet of foam (the author)
const WAIT_FRAMES = 6; // a stroke changes the garden many times in a row: redraw at most this often

export class WaterContact {
  /** @param {import('../island/island.js').Island} island @param {import('../garden/garden.js').Garden} garden */
  constructor(island, garden) {
    this.island = island;
    this.garden = garden;
    this.map = new Mask();
    this.drawnFor = ''; // garden version, water mask version and reach at the last drawing
    this.framesUntilRedraw = 0;
    island.waterMaterial.uniforms.uStand.value = this.map.texture;
  }

  /** Per frame: hands the look to the water shader and draws the map again after the garden or the water changed. */
  update() {
    const uniforms = this.island.waterMaterial.uniforms;
    uniforms.uContact.value.set(CONTACT.foam, CONTACT.rings, CONTACT.speed, CONTACT.count);
    uniforms.uFoamEdge.value = 1 - Math.min(CONTACT.width / CONTACT.reach, 0.9); // map value where the foam ends
    if (this.framesUntilRedraw) { this.framesUntilRedraw--; return; }
    const state = `${this.garden.version} ${this.island.water.texture.version} ${CONTACT.reach}`;
    if (state === this.drawnFor) return;
    this.drawnFor = state;
    this.framesUntilRedraw = WAIT_FRAMES;
    this.draw();
  }

  draw() {
    const { map, island } = this, context = map.context, water = island.water.snapshot().data;
    map.clear();
    context.globalCompositeOperation = 'lighten'; // where two things stand close, the nearer one counts
    const perUnit = map.toPixel(1) - map.toPixel(0);
    for (const item of this.garden.all()) {
      const definition = MODELS[item.model], foot = FOOT[definition.category];
      if (!foot || (definition.category === 'grass' && item.model !== 'Grass_Reed')) continue;
      const x = map.toPixel(item.x), y = map.toPixel(item.z), inner = foot * item.scale * perUnit, outer = inner + CONTACT.reach * perUnit;
      if (!wetWithin(water, x, y, outer)) continue;
      const gradient = context.createRadialGradient(x, y, inner, x, y, outer);
      gradient.addColorStop(0, definition.category === 'grass' ? REED_MARK : '#fff');
      gradient.addColorStop(1, '#000');
      context.fillStyle = gradient;
      context.fillRect(x - outer, y - outer, outer * 2, outer * 2);
    }
    context.globalCompositeOperation = 'source-over';
    map.texture.needsUpdate = true;
  }
}

/** Is there water at the spot or at one of four points `reach` pixels around it? @param {Uint8ClampedArray} water @param {number} x @param {number} y @param {number} reach */
function wetWithin(water, x, y, reach) {
  return [[0, 0], [reach, 0], [-reach, 0], [0, reach], [0, -reach]].some(([dx, dy]) => {
    const pixelX = Math.round(x + dx), pixelY = Math.round(y + dy);
    return pixelX >= 0 && pixelY >= 0 && pixelX < MASK_RES && pixelY < MASK_RES && water[(pixelY * MASK_RES + pixelX) * 4] > 100;
  });
}

// Paint masks: the dirt and water layers the brushes draw into.
import * as THREE from 'three';
import { MASK_HALF, MASK_RES } from '../../config/island.js';

// A mask is a small canvas the brushes draw soft dots into; shaders threshold it,
// which gives smooth blobby outlines for free and makes undo a plain pixel copy.
export class Mask {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = MASK_RES;
    this.context = /** @type {CanvasRenderingContext2D} */ (this.canvas.getContext('2d', { willReadFrequently: true }));
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.flipY = false;
    this.clear();
  }
  /** World coordinate (x or z) to mask pixel. @param {number} coordinate */
  toPixel(coordinate) { return (coordinate + MASK_HALF) / (2 * MASK_HALF) * MASK_RES; }
  clear() {
    this.context.fillStyle = '#000';
    this.context.fillRect(0, 0, MASK_RES, MASK_RES);
    this.texture.needsUpdate = true;
  }
  /** Soft dot; on = paint, off = erase. @param {number} x @param {number} z @param {number} radius @param {boolean} [on] */
  stamp(x, z, radius, on = true) {
    const centreX = this.toPixel(x), centreY = this.toPixel(z), radiusPixels = radius / (2 * MASK_HALF) * MASK_RES;
    const grey = on ? 255 : 0, gradient = this.context.createRadialGradient(centreX, centreY, radiusPixels * 0.45, centreX, centreY, radiusPixels);
    gradient.addColorStop(0, `rgba(${grey},${grey},${grey},1)`);
    gradient.addColorStop(1, `rgba(${grey},${grey},${grey},0)`);
    this.context.fillStyle = gradient;
    this.context.fillRect(centreX - radiusPixels, centreY - radiusPixels, 2 * radiusPixels, 2 * radiusPixels);
    this.texture.needsUpdate = true;
  }
  /** Fill the polygon through `points`, with a soft edge. @param {import('../../types').GroundPoint[]} points */
  fillPolygon(points) {
    const context = this.context;
    context.save();
    context.fillStyle = context.shadowColor = '#fff';
    context.shadowBlur = 10;
    context.beginPath();
    points.forEach((point, i) => context[i ? 'lineTo' : 'moveTo'](this.toPixel(point.x), this.toPixel(point.z)));
    context.fill();
    context.restore();
    this.texture.needsUpdate = true;
  }
  /** The mask value at (x, z), 0..1. @param {number} x @param {number} z */
  sample(x, z) { return this.context.getImageData(this.toPixel(x) | 0, this.toPixel(z) | 0, 1, 1).data[0] / 255; }
  /** The painted part of the mask cut into squares `step` wide: the centre of each, nudged off-centre by a repeatable amount. @param {number} step @returns {{ x: number, z: number }[]} */
  paintedSquares(step) {
    const pixels = this.snapshot().data, squares = [];
    /** @param {number} x @param {number} z @param {number} n */
    const nudge = (x, z, n) => (Math.abs(Math.sin(x * 12.9898 + z * 78.233 + n * 37.719) * 43758.5453) % 1 - 0.5) * step;
    for (let z = -MASK_HALF + step / 2; z < MASK_HALF; z += step) for (let x = -MASK_HALF + step / 2; x < MASK_HALF; x += step) {
      if (pixels[4 * ((this.toPixel(z) | 0) * MASK_RES + (this.toPixel(x) | 0))] >= 128) squares.push({ x: x + nudge(x, z, 1), z: z + nudge(x, z, 2) });
    }
    return squares;
  }
  snapshot() { return this.context.getImageData(0, 0, MASK_RES, MASK_RES); }
  /** @param {ImageData} snapshot */
  restore(snapshot) { this.context.putImageData(snapshot, 0, 0); this.texture.needsUpdate = true; }
  toURL() { return this.canvas.toDataURL('image/png'); }
  /** @param {string} url @param {() => void} [whenDrawn] */
  fromURL(url, whenDrawn) {
    const image = new Image();
    image.onload = () => { this.context.drawImage(image, 0, 0); this.texture.needsUpdate = true; whenDrawn?.(); };
    image.src = url;
  }
}

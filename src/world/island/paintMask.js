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
  snapshot() { return this.context.getImageData(0, 0, MASK_RES, MASK_RES); }
  /** @param {ImageData} snapshot */
  restore(snapshot) { this.context.putImageData(snapshot, 0, 0); this.texture.needsUpdate = true; }
  toURL() { return this.canvas.toDataURL('image/png'); }
  /** @param {string} url */
  fromURL(url) {
    const image = new Image();
    image.onload = () => { this.context.drawImage(image, 0, 0); this.texture.needsUpdate = true; };
    image.src = url;
  }
}

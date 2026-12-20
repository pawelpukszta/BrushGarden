// Paint masks: the dirt and water layers the brushes draw into.
import * as THREE from 'three';
import { MASK_HALF, MASK_RES } from '../../config/island.js';

// A mask is a small canvas the brushes draw soft dots into; shaders threshold it,
// which gives smooth blobby outlines for free and makes undo a plain pixel copy.
export class Mask {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = MASK_RES;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.flipY = false;
    this.clear();
  }
  px(v) { return (v + MASK_HALF) / (2 * MASK_HALF) * MASK_RES; }
  clear() {
    this.ctx.fillStyle = '#000';
    this.ctx.fillRect(0, 0, MASK_RES, MASK_RES);
    this.texture.needsUpdate = true;
  }
  /** Soft dot; on = paint, off = erase. */
  stamp(x, z, radius, on = true) {
    const cx = this.px(x), cy = this.px(z), r = radius / (2 * MASK_HALF) * MASK_RES;
    const v = on ? 255 : 0, g = this.ctx.createRadialGradient(cx, cy, r * 0.45, cx, cy, r);
    g.addColorStop(0, `rgba(${v},${v},${v},1)`);
    g.addColorStop(1, `rgba(${v},${v},${v},0)`);
    this.ctx.fillStyle = g;
    this.ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    this.texture.needsUpdate = true;
  }
  fillPolygon(points) {
    const c = this.ctx;
    c.save();
    c.fillStyle = c.shadowColor = '#fff';
    c.shadowBlur = 10;
    c.beginPath();
    points.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](this.px(p.x), this.px(p.z)));
    c.fill();
    c.restore();
    this.texture.needsUpdate = true;
  }
  sample(x, z) { return this.ctx.getImageData(this.px(x) | 0, this.px(z) | 0, 1, 1).data[0] / 255; }
  snapshot() { return this.ctx.getImageData(0, 0, MASK_RES, MASK_RES); }
  restore(img) { this.ctx.putImageData(img, 0, 0); this.texture.needsUpdate = true; }
  toURL() { return this.canvas.toDataURL('image/png'); }
  fromURL(url) {
    const img = new Image();
    img.onload = () => { this.ctx.drawImage(img, 0, 0); this.texture.needsUpdate = true; };
    img.src = url;
  }
}

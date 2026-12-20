// "Take a photo": saves the current view as a PNG, without the brush cursor and previews.
import { canvas } from '../core/renderer.js';
import { renderFrame } from '../core/postprocessing.js';
import { brushCursor } from '../editing/brushCursor.js';
import { updatePreview } from '../brushes/preview.js';

export function takePhoto() {
  brushCursor.visible = false;
  updatePreview(); // hides the ghost and the glow preview
  renderFrame(); // the drawing buffer is only readable right after a render
  Object.assign(document.createElement('a'), { href: canvas.toDataURL('image/png'), download: 'brush-garden.png' }).click();
}

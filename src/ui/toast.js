// A short message that fades in at the top of the screen and goes away by itself.

import { elementById } from '../core/dom.js';

const TOAST_MS = 2600;
let hideTimer = 0;

/** @param {string} message */
export function showToast(message) {
  const toast = elementById('toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => toast.classList.remove('show'), TOAST_MS);
}

// A short message that fades in at the top of the screen and goes away by itself.

const TOAST_MS = 2600;
let hideTimer = 0;

export function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => toast.classList.remove('show'), TOAST_MS);
}

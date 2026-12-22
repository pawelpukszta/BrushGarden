// "New island": asks for a size (small, medium, large) or leaves the garden alone.
import { ISLAND_SIZE } from '../config/island.js';
import { world } from '../world/world.js';
import { history } from '../editing/undo.js';
import { scheduleSave, saveEmptyIslandOfSize } from '../persistence/save.js';
import { showToast } from './toast.js';
import { text } from '../i18n/language.js';
import { setPageText } from './pageText.js';

const dialog = /** @type {HTMLDialogElement} */ (document.getElementById('newIsland'));

/** @param {boolean} [firstIsland] a player who has never played: no garden to lose, so the dialog only asks for a size */
export function openNewIslandDialog(firstIsland = false) {
  setPageText(/** @type {HTMLElement} */ (dialog.querySelector('p')), firstIsland ? 'page.firstIslandQuestion' : 'page.newIslandQuestion');
  setPageText(/** @type {HTMLElement} */ (dialog.querySelector('[value=""]')), firstIsland ? 'page.back' : 'page.keepGarden');
  dialog.returnValue = '';
  for (const button of /** @type {NodeListOf<HTMLButtonElement>} */ (dialog.querySelectorAll('[value]'))) button.classList.toggle('on', button.value === String(ISLAND_SIZE));
  dialog.showModal();
}

function clearIsland() {
  const { garden, island, lights } = world;
  garden.clear();
  island.dirt.clear();
  island.water.clear();
  island.terrain.setHeights(null);
  lights.fireflies = [];
  lights.glows = [];
  lights.sync();
  history.stack.length = 0;
  scheduleSave();
}

dialog.addEventListener('close', () => {
  if (dialog.returnValue === '') return; // Escape, "Keep my garden" or "Back"
  if (+dialog.returnValue === ISLAND_SIZE) return clearIsland();
  // another size: the island is built at load (config/island.js), so store the size with an empty garden and load again
  try {
    saveEmptyIslandOfSize(dialog.returnValue);
    location.reload();
  } catch (e) { showToast(text().messages.sizeNotSaved); }
});

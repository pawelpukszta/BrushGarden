// The start screen: the game's name, Continue or New island, and the choice of language, over the live island.
// A modal <dialog>: the browser makes the game behind it inert, keeps focus inside and closes it on Escape, which
// counts as Continue. It opens at once, while the game still loads (Continue fills up as the loading bar), and again
// from the main menu button. Behind it the game runs in economy mode (half resolution, 30 fps, blurred) and the camera
// circles the island slowly; under reduced motion it stands still.
// A player who has never played sees the starter garden behind a strong blur and can only start a new island: the
// starter garden is a picture of what the game can do, never their garden. Everyone else sees their own island.
import { controls } from '../core/renderer.js';
import { setEconomy } from '../core/quality.js';
import { savedGarden } from '../core/state.js';
import { elementById } from '../core/dom.js';
import { audio } from '../audio/gardenAudio.js';
import { onLanguageChange } from '../i18n/language.js';
import { languageTiles } from './languageTiles.js';
import { openNewIslandDialog } from './newIslandDialog.js';
import { setPageText } from './pageText.js';

const ORBIT_SPEED = 0.5; // OrbitControls units: one turn in 60 / ORBIT_SPEED seconds, so 2 minutes
const startScreen = /** @type {HTMLDialogElement} */ (elementById('startScreen'));
const startButton = /** @type {HTMLButtonElement} */ (elementById('start'));
const newIslandButton = /** @type {HTMLButtonElement} */ (elementById('newIslandButton'));
const languages = elementById('startLanguages');
const newIsland = /** @type {HTMLDialogElement} */ (elementById('newIsland'));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let loaded = false;
/** false until a player who has never played has made an island: until then the garden on screen is the starter garden */
let ownGarden = !!savedGarden;
/** Where the browser put focus on opening: while Continue is still disabled that is the first language tile. @type {Element | null} */
let initialFocus = null;

/** Show the start screen: at start-up, before the game has loaded, and again from the main menu button. */
export function openStartScreen() {
  setPageText(startButton, loaded ? 'page.continue' : 'page.loading');
  languages.replaceChildren(languageTiles());
  controls.autoRotate = !reducedMotion.matches;
  controls.autoRotateSpeed = ORBIT_SPEED;
  setEconomy(true);
  startScreen.dataset.background = ownGarden ? 'own' : 'reference'; // styles/interface.css blurs the starter garden more
  startScreen.showModal();
  initialFocus = document.activeElement;
}

/** @param {number} fraction of the models loaded, 0..1 */
export function showLoadProgress(fraction) { startButton.style.setProperty('--progress', `${fraction * 100}%`); }

/** The game has loaded: the island behind the start screen is ready and the buttons can be pressed. */
export function startScreenReady() {
  loaded = true;
  startButton.disabled = newIslandButton.disabled = false;
  setPageText(startButton, 'page.continue');
  /** @type {HTMLFormElement} */ (startButton.form).hidden = !ownGarden; // nothing to continue yet: New island is the way in
  const first = ownGarden ? startButton : newIslandButton;
  if (document.activeElement === initialFocus || !startScreen.contains(document.activeElement)) first.focus(); // unless the player has moved on
}

newIslandButton.onclick = () => openNewIslandDialog(!ownGarden);
// a new island of the same size is cleared in place, so go straight into it (another size loads the page again)
newIsland.addEventListener('close', () => {
  if (newIsland.returnValue === '' || !startScreen.open) return;
  ownGarden = true;
  startScreen.close();
});
startScreen.addEventListener('close', () => {
  if (!loaded || !ownGarden) return startScreen.showModal(); // Escape with nothing to continue to (still loading, or a first visit)
  controls.autoRotate = false;
  setEconomy(false);
  audio.start();
});
// Escape gives no user activation, so sound may not start on closing: the first press in the game starts it then
addEventListener('pointerdown', () => audio.start(), { once: true });

// The tiles are rebuilt in the new language, so focus goes back to the chosen one.
onLanguageChange(() => {
  if (!startScreen.open) return;
  const hadFocus = languages.contains(document.activeElement);
  languages.replaceChildren(languageTiles());
  if (hadFocus) /** @type {HTMLElement | null} */ (languages.querySelector('[aria-pressed=true]'))?.focus();
});

// The top bar: day / night, photo, a shortcut to the island settings, and the way back to the main menu.
import { elementById } from '../core/dom.js';
import { world } from '../world/world.js';
import { text, onLanguageChange } from '../i18n/language.js';
import { ICONS } from './icons.js';

const dayNightButton = elementById('dayNightButton');
/** @type {boolean | null} what the day / night button shows; null until the first frame */
let shownNight = null;

/** @param {{ onDayNight: () => void, onPhoto: () => void, onSettings: () => void, onMainMenu: () => void }} handlers */
export function initTopBar(handlers) {
  dayNightButton.onclick = handlers.onDayNight;
  /** @type {[id: string, icon: string, onClick: () => void][]} */
  const buttons = [['photoButton', ICONS.camera, handlers.onPhoto], ['settingsButton', ICONS.settings, handlers.onSettings], ['homeButton', ICONS.home, handlers.onMainMenu]];
  for (const [id, icon, onClick] of buttons) {
    const button = elementById(id);
    button.innerHTML = icon;
    button.onclick = onClick;
  }
}

onLanguageChange(() => { shownNight = null; }); // the next frame writes the button again

/** Per frame: the day / night button shows whether it is day or night, also while the day passes by itself. */
export function updateTopBar() {
  const isNight = world.sky.night > 0.5;
  if (isNight === shownNight) return;
  shownNight = isNight;
  dayNightButton.innerHTML = `${isNight ? ICONS.night : ICONS.day}<span>${isNight ? text().page.night : text().page.day}</span>`;
  dayNightButton.setAttribute('aria-pressed', String(isNight)); // the button is labelled "Night": pressed means it is night
}

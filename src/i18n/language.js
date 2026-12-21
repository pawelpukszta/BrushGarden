// The language of the interface: the five languages, the one chosen and its texts. The choice is remembered in this
// browser and never guessed from system settings (English until the player picks another). Modules that show text
// read text() when they draw, and draw again on onLanguageChange.
import { EN } from './en.js';
import { PL } from './pl.js';
import { DE } from './de.js';
import { ES } from './es.js';
import { FR } from './fr.js';

/** In the order of the choice in the Settings panel. `name` is written in the language itself. */
export const LANGUAGES = [
  { code: 'en', name: 'English', text: EN },
  { code: 'pl', name: 'Polski', text: PL },
  { code: 'de', name: 'Deutsch', text: DE },
  { code: 'es', name: 'Español', text: ES },
  { code: 'fr', name: 'Français', text: FR },
];
const STORAGE_KEY = 'brush-garden-language';

let current = LANGUAGES[0];
try { current = LANGUAGES.find((language) => language.code === localStorage.getItem(STORAGE_KEY)) ?? current; } catch { /* blocked storage: English */ }
/** @type {(() => void)[]} */
const listeners = [];

/** The texts of the chosen language. Read it when drawing, not once at start-up, or a language change misses it. */
export const text = () => current.text;
/** The chosen language as a BCP 47 code ("pl"): for the page's `lang` and for number formats. */
export const languageCode = () => current.code;

/** @param {string} code one of LANGUAGES */
export function setLanguage(code) {
  const language = LANGUAGES.find((candidate) => candidate.code === code);
  if (!language || language === current) return;
  current = language;
  try { localStorage.setItem(STORAGE_KEY, code); } catch { /* blocked storage: the choice lasts until the page closes */ }
  for (const listener of listeners) listener();
}

/** @param {() => void} listener called after the language has changed */
export function onLanguageChange(listener) { listeners.push(listener); }

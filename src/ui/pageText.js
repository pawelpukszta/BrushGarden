// The texts written into index.html (top bar, controls box, dialog, loading screen). An element names its text as a
// path into the language files ("page.paint"): data-text for the text it shows, data-label for its aria-label,
// data-title for its tooltip. Parts of the interface built in JavaScript take their texts from text() themselves.
import { text, languageCode, onLanguageChange } from '../i18n/language.js';

/** @type {[attribute: string, apply: (element: Element, value: string) => void][]} */
const TEXT_ATTRIBUTES = [
  ['data-text', (element, value) => { element.textContent = value; }],
  ['data-label', (element, value) => element.setAttribute('aria-label', value)],
  ['data-title', (element, value) => element.setAttribute('title', value)],
];

/** @param {string} path "section.key" in the language files */
function lookUp(path) {
  const [section, key] = path.split('.');
  const value = /** @type {Record<string, Record<string, string> | undefined>} */ (text())[section]?.[key];
  if (value === undefined) throw new Error(`No text "${path}" in the language files`);
  return value;
}

/** Write every text of the page in the chosen language, and tell screen readers which language it is. */
export function translatePage() {
  document.documentElement.lang = languageCode();
  for (const [attribute, apply] of TEXT_ATTRIBUTES) {
    for (const element of document.querySelectorAll(`[${attribute}]`)) apply(element, lookUp(element.getAttribute(attribute) ?? ''));
  }
}

/** Give an element a text that follows the language from now on. @param {HTMLElement} element @param {string} path */
export function setPageText(element, path) {
  element.dataset.text = path;
  element.textContent = lookUp(path);
}

onLanguageChange(translatePage);

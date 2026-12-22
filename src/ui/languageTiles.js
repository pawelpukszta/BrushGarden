// The choice of language as a row of word tiles: shared by the Settings panel and the start screen.
import { LANGUAGES, languageCode, setLanguage } from '../i18n/language.js';

/** A fresh row of tiles, the chosen language pressed. Callers draw it again on onLanguageChange. */
export function languageTiles() {
  const tiles = document.createElement('div');
  tiles.className = 'tiles';
  for (const language of LANGUAGES) {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'tile word';
    tile.lang = language.code; // each name is read out in its own language
    tile.textContent = language.name;
    tile.setAttribute('aria-pressed', String(language.code === languageCode()));
    tile.onclick = () => setLanguage(language.code);
    tiles.append(tile);
  }
  return tiles;
}

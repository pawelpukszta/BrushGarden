// The panel with the controls of the tool in hand (sliders, tiles, toggles, buttons), built from config/tools.js.
import { elementById } from '../core/dom.js';
import { ICONS, toolIconUrl } from './icons.js';
import { settingsEditedBy } from '../core/state.js';
import { LANGUAGES, text, languageCode, setLanguage, onLanguageChange } from '../i18n/language.js';

/** @typedef {import('../types').Tool} Tool */
/** @typedef {import('../types').Control} Control */
/** @typedef {{ onSettingChanged: (tool: Tool, key: string, value: number | boolean) => void, onButton: (key: string) => void, onClose: () => void }} PanelHandlers */

const panel = elementById('panel');
/** @type {Tool | null} */
let shownTool = null;
/** @type {PanelHandlers} */
let handlers = { onSettingChanged() {}, onButton() {}, onClose() {} };

/** @param {PanelHandlers} panelHandlers */
export function initToolPanel(panelHandlers) { handlers = panelHandlers; }

/** The current value of the setting a control edits. @param {Tool} tool @param {Exclude<Control, { type: 'language' }>} control */
const valueOf = (tool, control) => settingsEditedBy(tool)[control.key];

/** How a slider's value reads next to its label. @param {Extract<Control, { type: 'slider' }>} control @param {number} value */
function displayValue(control, value) {
  if (control.display === 'clock') return `${String(Math.floor(value) % 24).padStart(2, '0')}:${String(Math.floor((value % 1) * 60)).padStart(2, '0')}`;
  if (control.display === 'degrees') return `${Math.round(value)}°`;
  return new Intl.NumberFormat(languageCode(), { style: 'percent', maximumFractionDigits: 0 }).format(fillPercent(control, value) / 100); // "29 %" in French and German
}

/** Where the knob is along a slider, 0..100. @param {{ min: number, max: number }} control @param {number} value */
const fillPercent = (control, value) => ((value - control.min) / (control.max - control.min)) * 100;

/** Put a value on a slider: knob, filled track and the readout beside the label. @param {HTMLInputElement} slider @param {Extract<Control, { type: 'slider' }>} control @param {number} value */
function showSliderValue(slider, control, value) {
  slider.value = String(value);
  slider.style.setProperty('--fill', `${fillPercent(control, value)}%`);
  slider.setAttribute('aria-valuetext', displayValue(control, value));
  const readout = slider.parentElement?.querySelector('output');
  if (readout) readout.textContent = displayValue(control, value);
}

/** Show the controls of `tool`. @param {Tool} tool */
export function showToolPanel(tool) {
  shownTool = tool;
  const { tools, controls, choices, hints, page } = text();
  panel.innerHTML = `<img class="icon" src="${toolIconUrl(tool.id)}" alt=""><button type="button" class="close" aria-label="${page.close}">×</button><h2>${tools[tool.id]}</h2>`;
  /** @type {HTMLButtonElement} */ (panel.querySelector('.close')).onclick = () => handlers.onClose();
  for (const control of tool.controls ?? []) {
    const row = document.createElement('div');
    row.className = 'row';
    if (control.type === 'slider') {
      const sliderId = `setting-${control.key}`;
      row.innerHTML = `<label for="${sliderId}"><span>${controls[control.label]}</span><output for="${sliderId}"></output></label>`;
      const slider = document.createElement('input');
      Object.assign(slider, { type: 'range', id: sliderId, min: control.min, max: control.max, step: 'any' });
      slider.dataset.key = control.key;
      slider.oninput = () => { handlers.onSettingChanged(tool, control.key, +slider.value); showSliderValue(slider, control, +slider.value); };
      row.append(slider);
      showSliderValue(slider, control, valueOf(tool, control));
    } else if (control.type === 'dots') {
      row.innerHTML = `<div class="label">${controls[control.label]}</div>`;
      const tiles = document.createElement('div');
      tiles.className = 'tiles';
      control.options.forEach((option, index) => {
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = 'tile';
        tile.innerHTML = '<span></span>';
        tile.style.setProperty('--tile-colour', option.colour);
        const name = option.name && choices[option.name];
        tile.title = name || '';
        tile.setAttribute('aria-label', name || `${controls[control.label]} ${index + 1}`);
        tile.setAttribute('aria-pressed', String(valueOf(tool, control) === index));
        tile.onclick = () => { handlers.onSettingChanged(tool, control.key, index); showToolPanel(tool); };
        tiles.append(tile);
      });
      row.append(tiles);
    } else if (control.type === 'toggle') {
      row.classList.add('inline');
      row.innerHTML = `<span>${controls[control.label]}</span>`;
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'toggle';
      toggle.setAttribute('aria-label', controls[control.label]);
      toggle.setAttribute('aria-pressed', String(!!valueOf(tool, control)));
      toggle.onclick = () => { handlers.onSettingChanged(tool, control.key, !valueOf(tool, control)); showToolPanel(tool); };
      row.append(toggle);
    } else if (control.type === 'language') {
      row.innerHTML = `<div class="label">${controls[control.label]}</div>`;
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
      row.append(tiles);
    } else {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'wide';
      button.textContent = controls[control.label];
      button.onclick = () => handlers.onButton(control.key);
      row.append(button);
    }
    panel.append(row);
  }
  if (tool.hint) panel.insertAdjacentHTML('beforeend', `<p class="tip">${ICONS.tip}<span>${hints[tool.hint]}</span></p>`);
  panel.hidden = false;
}

// Redraw the open panel in the new language. The language tiles are rebuilt by it, so focus goes back to the chosen one.
onLanguageChange(() => {
  if (!shownTool) return;
  const hadFocus = panel.contains(document.activeElement);
  showToolPanel(shownTool);
  if (hadFocus) /** @type {HTMLElement | null} */ (panel.querySelector('.word[aria-pressed=true]'))?.focus();
});

export function hideToolPanel() {
  panel.hidden = true;
  shownTool = null;
}

/** Keep the open sliders in step with values changed elsewhere (keyboard, day cycle). */
export function refreshToolPanel() {
  if (!shownTool) return;
  for (const slider of panel.querySelectorAll('input')) {
    const control = shownTool.controls?.find((candidate) => 'key' in candidate && candidate.key === slider.dataset.key);
    if (control?.type === 'slider' && document.activeElement !== slider) showSliderValue(slider, control, valueOf(shownTool, control));
  }
}

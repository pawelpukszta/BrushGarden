// The small floating panel with a tool's controls (sliders, colour dots, toggles, buttons), built from config/tools.js.
import { elementById } from '../core/dom.js';
import { settingsEditedBy } from '../core/state.js';

/** @typedef {import('../types').Tool} Tool */
/** @typedef {import('../types').Control} Control */
/** @typedef {{ onSettingChanged: (tool: Tool, key: string, value: number | boolean) => void, onButton: (key: string) => void }} PanelHandlers */

const panel = elementById('panel');
/** @type {Tool | null} */
let shownTool = null;
/** @type {PanelHandlers} */
let handlers = { onSettingChanged() {}, onButton() {} };

/** @param {PanelHandlers} panelHandlers */
export function initToolPanel(panelHandlers) { handlers = panelHandlers; }

/** The current value of the setting a control edits. @param {Tool} tool @param {Control} control */
const valueOf = (tool, control) => settingsEditedBy(tool)[control.key];

/** Show the controls of `tool`, centred above `anchor` (its toolbar button). @param {Tool} tool @param {HTMLElement} anchor */
export function showToolPanel(tool, anchor) {
  shownTool = tool;
  panel.innerHTML = '';
  for (const control of tool.controls ?? []) {
    const row = document.createElement('div');
    row.className = 'row';
    row.innerHTML = `<span>${control.label}</span>`;
    if (control.type === 'slider') {
      const slider = document.createElement('input');
      Object.assign(slider, { type: 'range', min: control.min, max: control.max, step: 'any', value: valueOf(tool, control) });
      slider.setAttribute('aria-label', control.label);
      slider.dataset.key = control.key;
      slider.oninput = () => handlers.onSettingChanged(tool, control.key, +slider.value);
      row.append(slider);
    } else if (control.type === 'dots') {
      const dots = document.createElement('div');
      dots.className = 'dots';
      control.options.forEach((option, index) => {
        const dot = document.createElement('button');
        dot.style.background = option.colour;
        dot.title = option.title || '';
        dot.setAttribute('aria-label', option.title || `${control.label} ${index + 1}`);
        dot.classList.toggle('on', valueOf(tool, control) === index);
        dot.onclick = () => { handlers.onSettingChanged(tool, control.key, index); showToolPanel(tool, anchor); };
        dots.append(dot);
      });
      row.append(dots);
    } else if (control.type === 'toggle') {
      const toggle = document.createElement('button');
      toggle.className = 'toggle' + (valueOf(tool, control) ? ' on' : '');
      toggle.setAttribute('aria-label', control.label);
      toggle.setAttribute('aria-pressed', String(!!valueOf(tool, control)));
      toggle.onclick = () => { handlers.onSettingChanged(tool, control.key, !valueOf(tool, control)); showToolPanel(tool, anchor); };
      row.append(toggle);
    } else {
      row.innerHTML = '';
      const button = document.createElement('button');
      button.className = 'wide';
      button.textContent = control.label;
      button.onclick = () => handlers.onButton(control.key);
      row.append(button);
    }
    panel.append(row);
  }
  panel.hidden = false;
  // centre the panel above its button, clamped to the viewport
  const box = anchor.getBoundingClientRect(), width = panel.offsetWidth;
  panel.style.left = Math.max(8, Math.min(innerWidth - width - 8, box.left + box.width / 2 - width / 2)) + 'px';
}

export function hideToolPanel() {
  panel.hidden = true;
  shownTool = null;
}

/** Keep the open sliders in step with values changed elsewhere (keyboard, day cycle). */
export function refreshToolPanel() {
  if (!shownTool) return;
  for (const slider of panel.querySelectorAll('input')) {
    const control = shownTool.controls?.find((candidate) => candidate.key === slider.dataset.key);
    if (control && document.activeElement !== slider) slider.value = valueOf(shownTool, control);
  }
}

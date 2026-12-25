// The panel with the controls of the tool in hand (sliders, tiles, toggles, buttons), built from config/tools.js.
import { elementById } from '../core/dom.js';
import { ICONS, toolIconUrl } from './icons.js';
import { settingsEditedBy } from '../core/state.js';
import { camera } from '../core/renderer.js';
import { world } from '../world/world.js';
import { text, languageCode, onLanguageChange } from '../i18n/language.js';
import { languageTiles } from './languageTiles.js';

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
  if (control.display === 'dial') return text().controls[moonIsUp() ? 'moon' : 'sun'];
  return new Intl.NumberFormat(languageCode(), { style: 'percent', maximumFractionDigits: 0 }).format(fillPercent(control, value) / 100); // "29 %" in French and German
}

/** By night the light on the island is the moon. */
const moonIsUp = () => world.sky.night > 0.5;

/** The camera's axes in the world: to the viewer's right, up on the screen, and towards the viewer. */
function viewAxes() {
  const m = camera.matrixWorld.elements;
  return { right: [m[0], m[1], m[2]], up: [m[4], m[5], m[6]], towards: [m[8], m[9], m[10]] };
}

/** @param {number[]} a @param {number[]} b */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * The light ball is the island's sky in small, seen as the camera sees the island: the marker stands on the ball where
 * the light stands around the island (top = from above, bottom = from below, faint = behind the island). The island in
 * its middle is the game's own picture of it: it says at a glance what the light moves around.
 * @param {HTMLElement} ball
 */
function showBall(ball) {
  const light = world.sky.lightDirection.toArray(), { right, up, towards } = viewAxes();
  ball.style.setProperty('--x', String(dot(light, right)));
  ball.style.setProperty('--y', String(dot(light, up)));
  ball.dataset.side = dot(light, towards) >= 0 ? 'front' : 'back';
  ball.dataset.light = moonIsUp() ? 'moon' : 'sun';
}

/** Where the knob is along a slider, 0..100. @param {{ min: number, max: number }} control @param {number} value */
const fillPercent = (control, value) => ((value - control.min) / (control.max - control.min)) * 100;

/** Put a value on a slider: knob, filled track and the readout beside the label. @param {HTMLInputElement} slider @param {Extract<Control, { type: 'slider' }>} control @param {number} value */
function showSliderValue(slider, control, value) {
  slider.value = String(value);
  slider.style.setProperty('--fill', `${fillPercent(control, value)}%`);
  slider.setAttribute('aria-valuetext', displayValue(control, value));
  const row = slider.closest('.row'), readout = row?.querySelector('output'), dial = /** @type {HTMLElement | null} */ (row?.querySelector('.dial'));
  if (readout && readout.textContent !== displayValue(control, value)) readout.textContent = displayValue(control, value);
  if (dial) showBall(dial);
}

/** One row of the panel growing out of nothing; played backwards, it folds away. The panel's own height follows. @param {HTMLElement} row */
const unfold = (row) => {
  const closed = { blockSize: '0px', marginTop: '0px', opacity: 0, overflow: 'clip' };
  return [closed, { blockSize: `${row.offsetHeight}px`, marginTop: getComputedStyle(row).marginTop, opacity: 1, overflow: 'clip' }];
};
/** A tile popping up; played backwards, it shrinks away. */
const POP = [{ opacity: 0, scale: 0.5 }, { opacity: 1, scale: 1 }];

/**
 * Show the controls of `tool`. When the panel is already open, what the new controls no longer hold folds away and
 * what is new unfolds, so the panel glides to its new height (the author: nothing should just vanish or jump).
 * The panel is redrawn whole as before; the parts that leave are put back for the length of their animation.
 * @param {Tool} tool
 */
export function showToolPanel(tool) {
  const parts = () => [.../** @type {NodeListOf<HTMLElement>} */ (panel.querySelectorAll('[data-part]'))];
  const before = panel.hidden ? [] : parts();
  drawPanel(tool);
  if (!before.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  /** @type {Map<string | undefined, HTMLElement>} */
  const now = new Map(parts().map((part) => [part.dataset.part, part]));
  const stayed = new Set(before.map((part) => part.dataset.part));
  const timing = { duration: parseFloat(getComputedStyle(panel).getPropertyValue('--motion-panel')) * 1000, easing: 'ease-out' };
  for (const [name, part] of now) if (!stayed.has(name) && (!part.closest('.row') || part.matches('.row') || stayed.has(/** @type {HTMLElement} */ (part.closest('.row')).dataset.part))) part.animate(part.matches('.tile') ? POP : unfold(part), timing);
  before.forEach((part, index) => {
    const oldRow = /** @type {HTMLElement | null} */ (part.matches('.tile') ? part.closest('.row') : null);
    if (now.has(part.dataset.part) || (oldRow && !now.has(oldRow.dataset.part))) return; // it stays, or it leaves inside its row
    // back into the new panel, where it stood: before whatever followed it and is still there
    const home = oldRow ? /** @type {HTMLElement} */ (now.get(oldRow.dataset.part)).querySelector('.tiles') : panel.querySelector('.rows');
    const next = before.slice(index + 1).map((later) => now.get(later.dataset.part)).find((later) => later?.parentElement === home);
    home?.insertBefore(part, next ?? (oldRow ? null : panel.querySelector('.tip')));
    part.removeAttribute('data-part'); // no longer a part of the panel: only a picture of one, on its way out
    part.inert = true;
    // played backwards, so ease-in is mirrored: it starts fast and settles slowly, like the parts that arrive
    part.animate(oldRow ? POP : unfold(part), { ...timing, easing: 'ease-in', direction: 'reverse', fill: 'forwards' }).finished.then(() => part.remove(), () => {});
  });
}

/** Draw the panel for `tool`, at once. @param {Tool} tool */
function drawPanel(tool) {
  shownTool = tool;
  const { tools, controls, choices, hints, page } = text();
  panel.innerHTML = `<img class="icon" src="${toolIconUrl(tool.id)}" alt=""><button type="button" class="close" aria-label="${page.close}">×</button><h2>${tools[tool.id]}</h2>`;
  /** @type {HTMLButtonElement} */ (panel.querySelector('.close')).onclick = () => handlers.onClose();
  const rows = document.createElement('div'); // the part of the panel that scrolls when there is more than fits; the picture, the name and the close button stay put
  rows.className = 'rows';
  for (const control of tool.controls ?? []) {
    const row = document.createElement('div');
    row.className = 'row';
    row.dataset.part = `row-${'key' in control ? control.key : control.type}`; // what showToolPanel() matches between the old panel and the new
    if (control.type === 'slider') {
      if (control.shown && !control.shown(settingsEditedBy(tool))) continue;
      const sliderId = `setting-${control.key}`;
      row.innerHTML = `<label for="${sliderId}"><span>${controls[control.label]}</span><output for="${sliderId}"></output></label>`;
      const slider = document.createElement('input');
      Object.assign(slider, { type: 'range', id: sliderId, min: control.min, max: control.max, step: 'any' });
      slider.dataset.key = control.key;
      slider.oninput = () => { handlers.onSettingChanged(tool, control.key, +slider.value); showSliderValue(slider, control, +slider.value); };
      if (control.display === 'dial') {
        // The range input stays the control (keyboard, screen readers); the dial around it is its picture and takes the pointer.
        const dial = document.createElement('div');
        dial.className = 'dial';
        dial.innerHTML = '<img class="island" src="./assets/favicon.png" alt="" draggable="false"><span class="marker"></span>';
        dial.append(slider);
        /** Put the light in a direction: both settings, then the picture. @param {number[]} light a unit vector towards the light */
        const place = (light) => {
          handlers.onSettingChanged(tool, control.key, ((Math.atan2(light[2], light[0]) * 180 / Math.PI) + 360) % 360);
          handlers.onSettingChanged(tool, 'lightHeight', Math.asin(Math.max(-1, Math.min(1, light[1]))) * 180 / Math.PI);
        };
        // The light stands under the pointer, on the side of the ball that faces the viewer. Past the edge it stays on the
        // edge, in the pointer's direction: nothing wraps around, so a drag that leaves the ball stays predictable.
        // (A trackball was tried first: the marker ran ahead of the pointer and round the back.) Light from behind the
        // island: turn the camera, the ball turns with it.
        const placeUnder = (/** @type {PointerEvent} */ event) => {
          const box = dial.getBoundingClientRect(), reach = (box.width - /** @type {HTMLElement} */ (dial.querySelector('.marker')).offsetWidth) / 2;
          let x = (event.clientX - (box.left + box.width / 2)) / reach, y = ((box.top + box.height / 2) - event.clientY) / reach;
          const beyond = Math.hypot(x, y);
          if (beyond > 1) { x /= beyond; y /= beyond; }
          const z = Math.sqrt(Math.max(0, 1 - x * x - y * y)), { right, up, towards } = viewAxes();
          place(right.map((value, i) => value * x + up[i] * y + towards[i] * z));
        };
        dial.onpointerdown = (event) => { dial.setPointerCapture(event.pointerId); slider.focus(); placeUnder(event); event.preventDefault(); };
        dial.onpointermove = (event) => { if (dial.hasPointerCapture(event.pointerId)) placeUnder(event); };
        // Left and right turn the light around the island (the range input does that by itself); up and down raise and lower it.
        slider.onkeydown = (event) => {
          const step = { ArrowUp: 5, ArrowDown: -5 }[event.key];
          if (!step) return;
          event.preventDefault();
          handlers.onSettingChanged(tool, 'lightHeight', Math.max(-90, Math.min(90, settingsEditedBy(tool).lightHeight + step)));
        };
        row.append(dial);
      } else row.append(slider);
      showSliderValue(slider, control, valueOf(tool, control));
    } else if (control.type === 'dots') {
      row.innerHTML = `<div class="label">${controls[control.label]}</div>`;
      const tiles = document.createElement('div');
      tiles.className = 'tiles';
      const allowed = (/** @type {number} */ index) => !control.allowed || control.allowed(settingsEditedBy(tool), index);
      const firstAllowed = control.options.findIndex((_, index) => allowed(index));
      if (firstAllowed < 0) continue; // nothing to choose from (leaf colours for a bare tree): no row at all
      // the choice in hand is no longer offered (the kind changed under it): fall back to the first that is
      if (!allowed(valueOf(tool, control))) handlers.onSettingChanged(tool, control.key, firstAllowed);
      control.options.forEach((option, index) => {
        if (!allowed(index)) return;
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = 'tile';
        tile.innerHTML = '<span></span>';
        tile.style.setProperty('--tile-colour', option.colour);
        const name = option.name && choices[option.name];
        tile.title = name || '';
        tile.setAttribute('aria-label', name || `${controls[control.label]} ${index + 1}`);
        tile.setAttribute('aria-pressed', String(valueOf(tool, control) === index));
        tile.dataset.part = `tile-${control.key}-${index}`;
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
      toggle.onclick = () => { handlers.onSettingChanged(tool, control.key, !valueOf(tool, control)); drawPanel(tool); };
      row.append(toggle);
    } else if (control.type === 'language') {
      row.innerHTML = `<div class="label">${controls[control.label]}</div>`;
      row.append(languageTiles());
    } else {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'wide';
      button.textContent = controls[control.label];
      button.onclick = () => handlers.onButton(control.key);
      row.append(button);
    }
    rows.append(row);
  }
  if (tool.hint) rows.insertAdjacentHTML('beforeend', `<p class="tip">${ICONS.tip}<span>${hints[tool.hint]}</span></p>`);
  panel.append(rows);
  panel.hidden = false;
}

// Redraw the open panel in the new language. The language tiles are rebuilt by it, so focus goes back to the chosen one.
onLanguageChange(() => {
  if (!shownTool) return;
  const hadFocus = panel.contains(document.activeElement);
  drawPanel(shownTool);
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
    if (control?.type === 'slider' && (document.activeElement !== slider || control.display === 'dial')) showSliderValue(slider, control, valueOf(shownTool, control));
  }
}

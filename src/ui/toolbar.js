// The toolbar: one button per tool in config/tools.js. Brushes stay selected; settings tools only open their panel.
import { TOOLS } from '../config/tools.js';
import { ICONS } from './icons.js';
import { showToolPanel, hideToolPanel } from './toolPanel.js';

const buttons = {}; // by tool id
let openTool = null; // the tool whose panel is showing
let handlers = { onBrushSelected: (tool) => {}, onAction: (toolId) => {} };

/** handlers: onBrushSelected(tool) and onAction(toolId) for one-click tools (undo, day / night). */
export function buildToolbar(toolbarHandlers) {
  handlers = toolbarHandlers;
  const bar = document.getElementById('toolbar'), tip = document.getElementById('tip');
  for (const tool of TOOLS) {
    const button = document.createElement('button');
    button.className = 'tool';
    button.style.setProperty('--hue', tool.buttonColour);
    button.innerHTML = ICONS[tool.id] || ICONS.day;
    button.setAttribute('aria-label', tool.label);
    button.onmouseenter = () => { tip.textContent = tool.label; tip.hidden = false; };
    button.onmouseleave = () => { tip.hidden = true; };
    button.onclick = () => {
      if (tool.action) return handlers.onAction(tool.id);
      if (openTool === tool && tool.editsEnvironment) return closeSettingsPanel(); // second click on a settings button closes it
      selectTool(tool.id);
    };
    buttons[tool.id] = button;
    bar.append(button);
  }
}

export function selectTool(toolId) {
  const tool = TOOLS.find((candidate) => candidate.id === toolId);
  openTool = tool;
  if (!tool.editsEnvironment) { // settings panels keep the current brush selected
    for (const other of TOOLS) if (!other.editsEnvironment) buttons[other.id].classList.toggle('active', other === tool);
    handlers.onBrushSelected(tool);
  }
  for (const other of TOOLS) if (other.editsEnvironment) buttons[other.id].classList.toggle('active', other === tool);
  showToolPanel(tool, buttons[tool.id]);
}

/** Close the panel of a settings tool (a brush panel stays with its brush). */
export function closeSettingsPanel() {
  if (!openTool?.editsEnvironment) return;
  buttons[openTool.id].classList.remove('active');
  hideToolPanel();
  openTool = null;
}

/** The day / night button shows what a click switches to. */
export function showNightIcon(isNight) { buttons.daynight.innerHTML = isNight ? ICONS.night : ICONS.day; }

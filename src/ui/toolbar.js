// The toolbar: one button per tool in config/tools.js. Brushes stay selected; settings tools only open their panel.
import { TOOLS, TOOLBAR_GROUPS } from '../config/tools.js';
import { elementById } from '../core/dom.js';
import { editing } from '../core/state.js';
import { text, onLanguageChange } from '../i18n/language.js';
import { toolIconUrl } from './icons.js';
import { showToolPanel, hideToolPanel } from './toolPanel.js';

/** @typedef {import('../types').Tool} Tool */
/** @typedef {{ onBrushSelected: (tool: Tool) => void, onAction: (toolId: string) => void }} ToolbarHandlers onAction: for one-click tools (undo) */

/** @type {Record<string, HTMLButtonElement>} by tool id */
const buttons = {};
/** @type {HTMLElement[]} in the order of TOOLBAR_GROUPS */
const groupElements = [];
/** @type {Tool | null} the tool whose panel is showing */
let openTool = null;
/** @type {ToolbarHandlers} */
let handlers = { onBrushSelected() {}, onAction() {} };

/** @param {ToolbarHandlers} toolbarHandlers */
export function buildToolbar(toolbarHandlers) {
  handlers = toolbarHandlers;
  const bar = elementById('toolbar');
  TOOLBAR_GROUPS.forEach((group, groupIndex) => {
    if (groupIndex) bar.insertAdjacentHTML('beforeend', '<span role="separator" aria-orientation="vertical"></span>');
    const groupElement = document.createElement('div');
    groupElement.setAttribute('role', 'group');
    groupElements.push(groupElement);
    for (const toolId of group.toolIds) {
      const tool = toolById(toolId);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tool';
      button.style.setProperty('--tool-colour', tool.buttonColour);
      button.innerHTML = `<img src="${toolIconUrl(tool.id)}" alt="">`;
      if (!tool.action) button.setAttribute('aria-pressed', 'false'); // one-click tools have no on / off state
      button.onclick = () => {
        if (tool.action) return handlers.onAction(tool.id);
        if (tool.editsEnvironment) toggleSettingsTool(tool.id); // second click on a settings button closes it
        else selectTool(tool.id);
      };
      buttons[tool.id] = button;
      groupElement.append(button);
    }
    bar.append(groupElement);
  });
  nameButtons();
  onLanguageChange(nameButtons);
  if (!('focusGroup' in HTMLElement.prototype)) addArrowKeyNavigation(bar, Object.values(buttons));
}

/**
 * One tab stop for the whole toolbar, arrow keys to move inside it. Browsers that know the `focusgroup` attribute
 * (set on the toolbar in index.html) do this themselves; this is the same behaviour for the others.
 * @param {HTMLElement} bar @param {HTMLButtonElement[]} items in toolbar order
 */
function addArrowKeyNavigation(bar, items) {
  items.forEach((item, index) => { item.tabIndex = index ? -1 : 0; });
  bar.addEventListener('focusin', (event) => {
    if (items.includes(/** @type {HTMLButtonElement} */ (event.target))) items.forEach((item) => { item.tabIndex = item === event.target ? 0 : -1; });
  });
  bar.addEventListener('keydown', (event) => {
    const current = items.indexOf(/** @type {HTMLButtonElement} */ (event.target));
    const next = { ArrowRight: current + 1, ArrowLeft: current - 1, Home: 0, End: items.length - 1 }[event.key];
    if (current < 0 || next === undefined) return;
    event.preventDefault();
    items[(next + items.length) % items.length].focus();
  });
}

/** Names of the buttons and groups, in the chosen language: read out by screen readers and shown on hover. */
function nameButtons() {
  const { tools, toolGroups } = text();
  for (const [toolId, button] of Object.entries(buttons)) {
    const name = tools[/** @type {import('../types').ToolId} */ (toolId)];
    button.setAttribute('aria-label', name);
    button.title = name;
  }
  TOOLBAR_GROUPS.forEach((group, index) => groupElements[index].setAttribute('aria-label', toolGroups[group.name]));
}

/** @param {string} toolId */
const toolById = (toolId) => {
  const tool = TOOLS.find((candidate) => candidate.id === toolId);
  if (!tool) throw new Error(`No tool with id "${toolId}"`);
  return tool;
};

/**
 * Exactly one toolbar button is pressed: the tool whose settings the panel shows, or with no settings panel open the
 * brush in hand. @param {Tool | null} tool a tool without a toolbar button (Settings) leaves none pressed
 */
function showPressed(tool) {
  for (const [toolId, button] of Object.entries(buttons)) if (button.hasAttribute('aria-pressed')) button.setAttribute('aria-pressed', String(toolId === tool?.id));
}

/** @param {string} toolId */
export function selectTool(toolId) {
  const tool = toolById(toolId);
  openTool = tool;
  if (!tool.editsEnvironment) handlers.onBrushSelected(tool); // settings panels leave the brush in hand
  showPressed(tool);
  showToolPanel(tool);
}

/** Open a tool's panel, or close it when it is the one showing. @param {string} toolId */
export function toggleSettingsTool(toolId) {
  if (openTool?.id === toolId) closeSettingsPanel();
  else selectTool(toolId);
}

/** Close the panel of a settings tool; the brush in hand is the pressed button again. */
export function closeSettingsPanel() {
  if (!openTool?.editsEnvironment) return;
  hideToolPanel();
  openTool = null;
  showPressed(editing.tool);
}

/** The close button of the panel: closes whichever panel is open. Clicking the tool again brings it back. */
export function closePanel() {
  if (openTool?.editsEnvironment) return closeSettingsPanel();
  hideToolPanel();
  openTool = null;
}

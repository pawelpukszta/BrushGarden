// Connects the interface to the game: what happens when a tool is picked, a control moves or a button is pressed.
import { settingsEditedBy, environment, editing } from '../core/state.js';
import { elementById } from '../core/dom.js';
import { audio } from '../audio/gardenAudio.js';
import { undo } from '../editing/undo.js';
import { scheduleSave } from '../persistence/save.js';
import { toggleDayNight, cancelTimeGlide } from '../world/sky/timeOfDay.js';
import { buildToolbar, selectTool, toggleSettingsTool, closePanel } from './toolbar.js';
import { initTopBar } from './topBar.js';
import { initToolPanel } from './toolPanel.js';
import { openNewIslandDialog } from './newIslandDialog.js';
import { takePhoto } from './photo.js';
import { initShortcuts } from './shortcuts.js';

export function initInterface() {
  initToolPanel({
    onSettingChanged(tool, key, value) {
      settingsEditedBy(tool)[key] = value;
      if (key === 'music' || key === 'sfx') audio.setVolume(key, /** @type {number} */ (value));
      if (key === 'time') { cancelTimeGlide(); environment.dayCycle = false; }
      scheduleSave();
    },
    onButton: (key) => (key === 'photo' ? takePhoto() : openNewIslandDialog()),
    onClose: closePanel,
  });
  buildToolbar({
    onBrushSelected: (tool) => { editing.tool = tool; },
    onAction: undo, // the only one-click tool
  });
  initTopBar({
    onDayNight: toggleDayNight,
    onPhoto: takePhoto,
    onSettings: () => toggleSettingsTool('menu'),
    onMainMenu: () => elementById('intro').classList.remove('gone'), // shortcut: the loading screen doubles as the main menu until the start screen is built
  });
  initShortcuts();
  selectTool('grass');
  audio.setVolume('music', environment.music);
  audio.setVolume('sfx', environment.sfx);
}

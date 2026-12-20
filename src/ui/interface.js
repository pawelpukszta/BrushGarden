// Connects the interface to the game: what happens when a tool is picked, a control moves or a button is pressed.
import { brushSettings, environment, editing } from '../core/state.js';
import { audio } from '../audio/gardenAudio.js';
import { undo } from '../editing/undo.js';
import { scheduleSave } from '../persistence/save.js';
import { toggleDayNight, cancelTimeGlide } from '../world/sky/timeOfDay.js';
import { buildToolbar, selectTool } from './toolbar.js';
import { initToolPanel } from './toolPanel.js';
import { openNewIslandDialog } from './newIslandDialog.js';
import { takePhoto } from './photo.js';
import { initShortcuts } from './shortcuts.js';

export function initInterface() {
  initToolPanel({
    onSettingChanged(tool, key, value) {
      (tool.editsEnvironment ? environment : brushSettings[tool.id])[key] = value;
      if (key === 'music' || key === 'sfx') audio.setVolume(key, value);
      if (key === 'time') { cancelTimeGlide(); environment.dayCycle = false; }
      scheduleSave();
    },
    onButton: (key) => (key === 'photo' ? takePhoto() : openNewIslandDialog()),
  });
  buildToolbar({
    onBrushSelected: (tool) => { editing.tool = tool; },
    onAction: (toolId) => (toolId === 'undo' ? undo() : toggleDayNight()),
  });
  initShortcuts();
  selectTool('grass');
  audio.setVolume('music', environment.music);
  audio.setVolume('sfx', environment.sfx);
}

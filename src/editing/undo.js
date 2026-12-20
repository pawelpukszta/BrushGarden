// Undo: every stroke records what it added, removed and overwrote; undoing a stroke puts all of that back.
import { world, settleOnTerrain } from '../world/world.js';
import { audio } from '../audio/gardenAudio.js';
import { scheduleSave } from '../persistence/save.js';

const MAX_UNDO_STEPS = 25;

/**
 * current: the record of the stroke in progress, or null between strokes (the starter garden and a restored save are
 * planted without a record). stack: finished strokes, newest last.
 * A record: { added: items placed, removed: items taken out, dirt?, water?: mask snapshots, height?: terrain heights,
 * lights?: [fireflies, glows] } - the optional parts hold the state before the stroke.
 */
/** @type {{ current: import('../types').UndoRecord | null, stack: import('../types').UndoRecord[] }} */
export const history = { current: null, stack: [] };

/** Start a record. @param {import('../types').UndoLayer[]} layers what the brush may overwrite, saved up front */
export function beginRecord(layers) {
  const { island, lights } = world;
  /** @type {import('../types').UndoRecord} */
  const record = { added: [], removed: [] };
  if (layers.includes('dirt')) record.dirt = island.dirt.snapshot();
  if (layers.includes('water')) record.water = island.water.snapshot();
  if (layers.includes('height')) record.height = island.terrain.heights.slice();
  if (layers.includes('lights')) record.lights = [lights.fireflies.slice(), lights.glows.slice()];
  history.current = record;
}

/** Close the record; keep: false drops it (the stroke never touched the island). @param {boolean} keep */
export function endRecord(keep) {
  if (keep && history.current) {
    history.stack.push(history.current);
    if (history.stack.length > MAX_UNDO_STEPS) history.stack.shift();
  }
  history.current = null;
}

export function undo() {
  const { garden, island, lights } = world;
  const record = history.stack.pop();
  if (!record) return;
  for (const item of record.added) garden.remove(item);
  for (const item of record.removed) garden.add(item);
  if (record.dirt) island.dirt.restore(record.dirt);
  if (record.water) island.water.restore(record.water);
  if (record.height) { island.terrain.setHeights(record.height); settleOnTerrain(); }
  if (record.lights) { [lights.fireflies, lights.glows] = record.lights; lights.sync(); }
  audio.whoosh();
  scheduleSave();
}

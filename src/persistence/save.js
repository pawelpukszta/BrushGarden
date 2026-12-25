// Autosave: the garden is written to localStorage shortly after every change and read back at start-up.
import { SAVE_KEY, SIZE_KEY } from '../config/island.js';
import { MODELS } from '../config/models.js';
import { environment, brushSettings } from '../core/state.js';
import { world, levelWater, seatHeight } from '../world/world.js';
import { SAVE_VERSION } from './saveMigration.js';

const SAVE_DELAY_MS = 1200;
const HEIGHT_STEPS_PER_UNIT = 500; // terrain heights are stored as whole numbers of 2 mm
/** @param {number} value */
const round3 = (value) => Math.round(value * 1000) / 1000;
let saveTimer = 0;

/**
 * Save format, version 2:
 * { v, items: { model: [[x, z, rotation, scale, scaleY, swatch index or -1, fullness], ...] },
 *   dirt, water: PNG data URLs of the paint masks, height?: terrain grid,
 *   glows: [{ x, z, size, brightness, colour }],
 *   environment, brushSettings }.
 * When the format changes: raise SAVE_VERSION and teach upgradeSave() in saveMigration.js to convert the old one.
 */
export function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const { garden, island, lights } = world;
    /** @type {Record<string, number[][]>} */
    const items = {};
    for (const item of garden.all()) {
      (items[item.model] ??= []).push([round3(item.x), round3(item.z), round3(item.rotation), round3(item.scale), round3(item.scaleY), item.tint ?? -1, round3(item.fullness ?? 1)]);
    }
    const height = island.terrain.hilly ? Array.from(island.terrain.heights, (h) => Math.round(h * HEIGHT_STEPS_PER_UNIT)) : undefined;
    const data = { v: SAVE_VERSION, items, dirt: island.dirt.toURL(), water: island.water.toURL(), height, glows: lights.glows, environment, brushSettings };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { console.warn('Autosave failed', e); }
  }, SAVE_DELAY_MS);
}

/** Rebuild the garden from a save (core/state.js has already applied its settings). @param {import('../types').SavedGarden} saved */
export function restoreGarden(saved) {
  const { garden, island, lights } = world;
  if (saved.height) island.terrain.setHeights(saved.height.map((steps) => steps / HEIGHT_STEPS_PER_UNIT));
  for (const model in saved.items) {
    if (!MODELS[model]) continue; // model removed from the game since this save
    for (const [x, z, rotation, scale, scaleY, tint, fullness] of saved.items[model]) {
      garden.add({ model, x, z, y: seatHeight(model, x, z), rotation, scale, scaleY, tint: tint < 0 ? undefined : tint, fullness }, false);
    }
  }
  if (saved.dirt) island.dirt.fromURL(saved.dirt); // a new island of another size starts from a save without masks
  if (saved.water) island.water.fromURL(saved.water, levelWater); // ponds of saves made before water had depth get their bed here
  lights.glows = saved.glows || [];
  lights.sinceFireflies = Infinity; // the fireflies follow on the next frame (the masks may still be decoding)
  lights.sync();
}

/**
 * Store an island size together with an empty garden. The island is built at load (config/island.js), so the caller
 * reloads the page afterwards. Throws when the browser refuses to store.
 * @param {string} size an index into ISLAND_SIZES, as text
 */
export function saveEmptyIslandOfSize(size) {
  clearTimeout(saveTimer);
  localStorage.setItem(SIZE_KEY, size);
  localStorage.setItem(SAVE_KEY, JSON.stringify({ v: SAVE_VERSION, items: {}, environment, brushSettings }));
}

// Autosave: the garden is written to localStorage shortly after every change and read back at start-up.
import { SAVE_KEY, SIZE_KEY } from '../config/island.js';
import { MODELS } from '../config/models.js';
import { environment, brushSettings } from '../core/state.js';
import { world } from '../world/world.js';

const SAVE_DELAY_MS = 1200;
const HEIGHT_STEPS_PER_UNIT = 500; // terrain heights are stored as whole numbers of 2 mm
const round3 = (value) => Math.round(value * 1000) / 1000;
let saveTimer = 0;

/**
 * Save format, version 1: { v, items: { model: [[x, z, rotation, scaleXZ, scaleY, tint or -1, fullness], ...] },
 * dirt, water: PNG data URLs of the paint masks, height?: terrain grid, ff: fireflies, glows, env, params }.
 */
export function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const { garden, island, sky } = world;
    const items = {};
    for (const item of garden.all()) (items[item.m] ??= []).push([round3(item.x), round3(item.z), round3(item.r), round3(item.sx), round3(item.sy), item.c ?? -1, round3(item.f ?? 1)]);
    const height = island.terrain.hilly ? Array.from(island.terrain.h, (h) => Math.round(h * HEIGHT_STEPS_PER_UNIT)) : undefined;
    const data = { v: 1, items, dirt: island.dirt.toURL(), water: island.water.toURL(), height, ff: sky.fireflies, glows: sky.glows, env: environment, params: brushSettings };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { console.warn('Autosave failed', e); }
  }, SAVE_DELAY_MS);
}

/** Rebuild the garden from a save (core/state.js has already applied its settings). */
export function restoreGarden(saved) {
  const { garden, island, sky } = world;
  if (saved.height) island.terrain.setHeights(saved.height.map((steps) => steps / HEIGHT_STEPS_PER_UNIT));
  for (const model in saved.items) {
    if (!MODELS[model]) continue; // model removed from the game since this save
    for (const a of saved.items[model]) garden.add({ m: model, x: a[0], z: a[1], y: island.terrain.height(a[0], a[1]), r: a[2], sx: a[3], sy: a[4], c: a[5] < 0 ? undefined : a[5], f: a[6] }, false);
  }
  if (saved.dirt) island.dirt.fromURL(saved.dirt); // a new island of another size starts from a save without masks
  if (saved.water) island.water.fromURL(saved.water);
  sky.fireflies = saved.ff || [];
  sky.glows = saved.glows || [];
  sky.syncLights();
}

/**
 * Store an island size together with an empty garden. The island is built at load (config/island.js), so the caller
 * reloads the page afterwards. Throws when the browser refuses to store.
 */
export function saveEmptyIslandOfSize(size) {
  clearTimeout(saveTimer);
  localStorage.setItem(SIZE_KEY, size);
  localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, items: {}, env: environment, params: brushSettings }));
}

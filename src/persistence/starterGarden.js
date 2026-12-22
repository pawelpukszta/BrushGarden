// The starter garden: what a player who has never played sees, blurred, behind the start screen (ui/startScreen.js).
// It is only a picture of what the game can do; the player's own first island starts empty. It is a garden the author
// painted in the game and exported (assets/starter-garden.json, see docs/STRUCTURE.md), so replacing it needs no code.
import { ISLAND_SIZES, MASK_HALF, MASK_MARGIN, MASK_RES } from '../config/island.js';
import { inside } from '../world/island/outline.js';
import { world } from '../world/world.js';
import { upgradeSave } from './saveMigration.js';
import { restoreGarden } from './save.js';

const FILE = './assets/starter-garden.json';
/** The garden without its paint masks, positions already fitted to this island. @type {import('../types').SavedGarden | null} */
let starter = null;
/** The masks decoded up front: drawing a PNG data URL waits for the image, which would make planting asynchronous. */
const masks = { dirt: /** @type {ImageData | null} */ (null), water: /** @type {ImageData | null} */ (null) };

/** Fetch and prepare the starter garden. Call once, while the models load. */
export async function loadStarterGarden() {
  /** @type {{ size: number, garden: any }} the island size it was painted on (an index into ISLAND_SIZES) and the save */
  const file = await (await fetch(FILE)).json();
  const saved = upgradeSave(file.garden);
  if (!saved) throw new Error(`${FILE}: not a save this version of the game can read`);
  // Painted on an island of another size: the masks and the terrain grid stretch with the island by themselves (they
  // span the whole mask area), so positions are scaled by the same ratio, and whatever lands past the rim is left out.
  const scale = MASK_HALF / (ISLAND_SIZES[file.size] + MASK_MARGIN);
  /** @template {{ x: number, z: number }} T @param {T[] | undefined} points */
  const fit = (points) => (points ?? []).map((point) => ({ ...point, x: point.x * scale, z: point.z * scale })).filter((point) => inside(point.x, point.z));
  const items = Object.fromEntries(Object.entries(saved.items).map(([model, rows]) => [model,
    rows.map(([x, z, ...rest]) => [x * scale, z * scale, ...rest]).filter(([x, z]) => inside(x, z))]));
  [masks.dirt, masks.water] = await Promise.all([saved.dirt, saved.water].map((url) => (url ? decode(url) : null)));
  starter = { ...saved, items, fireflies: fit(saved.fireflies), glows: fit(saved.glows), dirt: undefined, water: undefined };
}

/** @param {string} url a PNG data URL of a paint mask */
async function decode(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const context = /** @type {CanvasRenderingContext2D} */ (Object.assign(document.createElement('canvas'), { width: MASK_RES, height: MASK_RES }).getContext('2d'));
  context.drawImage(image, 0, 0, MASK_RES, MASK_RES);
  return context.getImageData(0, 0, MASK_RES, MASK_RES);
}

/** Plant the starter garden on the island, at once. Not saved and not in the undo history. */
export function plantStarterGarden() {
  if (!starter) return;
  restoreGarden(structuredClone(starter)); // a copy: the lights' arrays become the player's own and must not change the original
  if (masks.dirt) world.island.dirt.restore(masks.dirt);
  if (masks.water) world.island.water.restore(masks.water);
}

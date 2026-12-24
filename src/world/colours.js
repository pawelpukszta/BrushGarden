// Applies the colours of COLOURS (config/tuning.js) to the running game, after the developer panel changed one.
import { MODELS } from '../config/models.js';
import { FLOWER_COLOURS, LEAF_COLOURS, swatchColours } from '../config/tools.js';
import { COLOURS } from '../config/tuning.js';
import { BOULDER_LIGHT, lightenBark, models } from './garden/modelLoader.js';
import { SEASONS } from './sky/sky.js';
import { world } from './world.js';

/** Grass models with a tint of their own; the others take the meadow's. @type {Record<string, () => number>} */
const GRASS_COLOURS = {
  Grass_Wispy_Short: () => COLOURS.wispyGrassColour, Grass_Wispy_Tall: () => COLOURS.wispyGrassColour,
  Grass_Reed: () => COLOURS.reedColour, Grass_Ears: () => COLOURS.earsColour,
};

export function applyColours() {
  LEAF_COLOURS.splice(0, Infinity, ...swatchColours('leaf'));
  FLOWER_COLOURS.splice(0, Infinity, ...swatchColours('flower'));
  [COLOURS.groundSpringColour, COLOURS.groundSummerColour, COLOURS.groundAutumnColour, COLOURS.groundWinterColour]
    .forEach((colour, season) => SEASONS[season].groundColour.set(colour)); // the sky eases the ground towards its season's colour every frame
  for (const [name, definition] of Object.entries(MODELS)) {
    if (definition.category === 'grass') definition.tint = GRASS_COLOURS[name]?.() ?? COLOURS.grassColour;
    if (definition.head !== undefined) {
      definition.head = name === 'Grass_Reed' ? COLOURS.reedHeadColour : COLOURS.earsHeadColour;
      for (const part of models[name].parts) part.material.userData.head.value.set(definition.head);
    }
    if (name.startsWith('Bush')) definition.tint = COLOURS.bushColour;
    for (const part of models[name].parts) lightenBark(name, part);
    if (definition.category === 'rock') for (const part of models[name].parts) /** @type {import('three').MeshLambertMaterial} */ (part.material).color.set(COLOURS.boulderColour).multiplyScalar(BOULDER_LIGHT);
  }
  // everything already planted, and the island's own grass fringe
  for (const pool of new Set([...Object.values(world.garden.pools), ...world.island.rim.map((decoration) => decoration.pool)])) pool.retint();
}

// Applies the colours of COLOURS (config/tuning.js) to the running game, after the developer panel changed one.
import { MODELS } from '../config/models.js';
import { FLOWER_COLOURS, LEAF_COLOURS } from '../config/tools.js';
import { COLOURS } from '../config/tuning.js';
import { BOULDER_LIGHT, models } from './garden/modelLoader.js';
import { SEASONS } from './sky/sky.js';
import { world } from './world.js';

export function applyColours() {
  LEAF_COLOURS.splice(0, 4, COLOURS.leaf1Colour, COLOURS.leaf2Colour, COLOURS.leaf3Colour, COLOURS.leaf4Colour);
  FLOWER_COLOURS.splice(0, 5, COLOURS.flower1Colour, COLOURS.flower2Colour, COLOURS.flower3Colour, COLOURS.flower4Colour, COLOURS.flower5Colour);
  [COLOURS.groundSpringColour, COLOURS.groundSummerColour, COLOURS.groundAutumnColour, COLOURS.groundWinterColour]
    .forEach((colour, season) => SEASONS[season].groundColour.set(colour)); // the sky eases the ground towards its season's colour every frame
  for (const [name, definition] of Object.entries(MODELS)) {
    if (definition.category === 'grass') definition.tint = name.includes('Wispy') ? COLOURS.wispyGrassColour : COLOURS.grassColour;
    if (name.startsWith('Bush')) definition.tint = COLOURS.bushColour;
    if (definition.category === 'rock') for (const part of models[name].parts) /** @type {import('three').MeshLambertMaterial} */ (part.material).color.set(COLOURS.boulderColour).multiplyScalar(BOULDER_LIGHT);
  }
  // everything already planted, and the island's own grass fringe
  for (const pool of new Set([...Object.values(world.garden.pools), ...world.island.rim.map((decoration) => decoration.pool)])) pool.retint();
}

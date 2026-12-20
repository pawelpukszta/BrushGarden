// The brushes, by tool id (config/tools.js). A brush is an object with:
//   gap(settings)            how far the pointer must travel between two steps (settings: that tool's entry in brushSettings)
//   step(position, settings) one dab at a point on the island (position.y is always 0)
//   masks                    optional: the layers a stroke may overwrite, saved for undo ('dirt', 'water', 'height', 'lights')
//   end(stroke)              optional: called once with every step position when the stroke ends
import { grassBrush } from './grass.js';
import { flowerBrush } from './flowers.js';
import { plantBrush } from './plants.js';
import { treeBrush } from './trees.js';
import { rockBrush } from './rocks.js';
import { pathBrush } from './path.js';
import { waterBrush } from './water.js';
import { terrainBrush } from './terrain.js';
import { eraserBrush } from './eraser.js';
import { glowLightBrush } from './glowLight.js';
import { firefliesBrush } from './fireflies.js';

/** @type {Record<string, import('../types').Brush<any>>} */
export const BRUSHES = {
  grass: grassBrush,
  flower: flowerBrush,
  plant: plantBrush,
  tree: treeBrush,
  rock: rockBrush,
  path: pathBrush,
  water: waterBrush,
  terrain: terrainBrush,
  eraser: eraserBrush,
  glow: glowLightBrush,
  fireflies: firefliesBrush,
};

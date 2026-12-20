// Tree brush: one tree per click, the one its ghost has been showing.
import * as THREE from 'three';
import { LEAF_COLOURS } from '../config/tools.js';
import { audio } from '../audio/gardenAudio.js';
import { place, canGrow } from './placement.js';
import { takeNext } from './preview.js';

const PINE = 1;

/** @type {import('../types').Brush<import('../types').BrushSettings['tree']>} */
export const treeBrush = {
  gap: (settings) => 1.2 + settings.size,
  step(position, settings) {
    if (!canGrow(position.x, position.z)) return;
    const leafColour = new THREE.Color(LEAF_COLOURS[settings.leafColour]).multiplyScalar(settings.kind === PINE ? 0.7 : 1).getHex();
    const next = takeNext('tree', settings);
    if (!next) return; // every tree kind has a model: this only satisfies the type checker
    place(next.model, position.x, position.z, settings.size * next.sizeFactor, { tint: leafColour, fullness: settings.fullness, rotation: next.rotation });
    audio.pluck(-5, 0.8, 0.07);
  },
};

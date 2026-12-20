// Tree brush: one tree per click, the one its ghost has been showing.
import * as THREE from 'three';
import { LEAF_COLOURS } from '../config/tools.js';
import { audio } from '../audio/gardenAudio.js';
import { place, canGrow } from './placement.js';
import { takeNext } from './preview.js';

const PINE = 1;

export const treeBrush = {
  gap: (settings) => 1.2 + settings.tsize,
  step(position, settings) {
    if (!canGrow(position.x, position.z)) return;
    const leafColour = new THREE.Color(LEAF_COLOURS[settings.leaf]).multiplyScalar(settings.kind === PINE ? 0.7 : 1).getHex();
    const next = takeNext('tree', settings);
    place(next.m, position.x, position.z, settings.tsize * next.k, { c: leafColour, f: settings.full, r: next.r });
    audio.pluck(-5, 0.8, 0.07);
  },
};

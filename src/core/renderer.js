// The WebGL renderer, the scene, the camera and the orbit controls.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ISLAND_SCALE } from '../config/island.js';

/** Render resolution as a multiple of CSS pixels; adaptive quality lowers it (core/quality.js). */
export const view = { pixelRatio: Math.min(devicePixelRatio, 2) };

// No multisampled canvas: FXAA in the composer antialiases. With bloom off adaptive quality skips the composer,
// and a multisampled canvas would then cost more than everything it had just switched off (GDD D23).
export const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(view.pixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false; // refreshed every other frame in the loop
renderer.toneMapping = THREE.NeutralToneMapping; // keeps the pastel sky and UI-matching hues that ACES washes out
renderer.toneMappingExposure = 1.0;
document.body.prepend(renderer.domElement);

export const canvas = renderer.domElement;
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 250);
camera.position.set(0, 12.5 * ISLAND_SCALE, 20 * ISLAND_SCALE);

export const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.07, minDistance: 7, maxDistance: 38 * ISLAND_SCALE, maxPolarAngle: Math.PI * 0.49 });
controls.target.set(0, 0.3, 0);
// the left button paints; editing/strokes.js lends it to the camera for a drag that starts on the sky
controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE };
controls.touches = { ONE: null, TWO: THREE.TOUCH.DOLLY_ROTATE };

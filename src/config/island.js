// World sizes, hard limits and storage keys.

// Island size: small, medium or large, chosen with "New island". It is read once, here: everything that depends on the
// radius is built at load, so a new size takes effect through a page reload (ui/newIslandDialog.js), not by rebuilding the world in place.
export const SIZE_KEY = 'brush-garden-size', ISLAND_SIZES = [7, 9, 12];
let size = null;
try { size = localStorage.getItem(SIZE_KEY); } catch { /* blocked storage: medium */ }
export const ISLAND_SIZE = size !== null && ISLAND_SIZES[+size] ? +size : 1;
export const ISLAND_RADIUS = ISLAND_SIZES[ISLAND_SIZE]; // nominal island radius in world units
export const ISLAND_SCALE = ISLAND_RADIUS / 9;              // scale for anything laid out for the medium island
export const MASK_MARGIN = 2;                          // how far the paint masks and the terrain grid reach past the nominal radius
export const MASK_HALF = ISLAND_RADIUS + MASK_MARGIN;  // paint masks cover [-MASK_HALF, MASK_HALF] on X and Z
export const MASK_RES = 512;
export const MODEL_SCALE = 0.3;    // raw pack is in metres; the island is a miniature
export const TRIANGLE_BUDGET = 2_500_000; // hard cap on painted triangles (60 fps guard)
export const MAX_GLOW_LIGHTS = 6;        // pooled point lights; never changes at runtime (no shader recompiles)
export const MAX_FIREFLIES = 1500;
export const SAVE_KEY = 'brush-garden-v1';

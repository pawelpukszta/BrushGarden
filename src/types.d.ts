// The shapes of the data that travels between modules. Types only: the browser never loads this file.
// JavaScript files refer to these with JSDoc, e.g. /** @type {import('../types').GardenItem} */.
// When the code moves to TypeScript this file is where the shared types already live.
import type { BufferGeometry, Material, Texture, Vector3 } from 'three';
import type { Pool } from './world/garden/instancePool.js';

// ---- models -------------------------------------------------------------------------------------------------------

/** What kind of thing a model is. Brushes decide by category what they may remove. */
export type ModelCategory = 'grass' | 'flower' | 'plant' | 'tree' | 'rock' | 'stone' | 'floating';

/** One entry of MODELS (config/models.js). */
export interface ModelDefinition {
  category: ModelCategory;
  /** Size on top of MODEL_SCALE. */
  scale: number;
  /** How it sways: 'grad' follows the base-to-tip gradient painted into the model, 'height' grows with height. */
  wind: 'grad' | 'height' | 'none';
  /** How far it bends in the wind. */
  flex: number;
  /** Casts a shadow. */
  shadow?: boolean;
  /** Keeps its leaves in winter. */
  evergreen?: boolean;
  /** Default colour of its leaves, blades or petals. */
  tint?: number;
  /** A flower that still blooms in autumn. */
  late?: boolean;
  /** Floating leaves: the colour they are washed out towards in winter, frozen into the ice. */
  frozen?: number;
  /** Share of the items that is left in winter; all of them when not given. */
  thins?: number;
  /** Not a flower by category, but shown only while flowers bloom (spring and summer): a water lily's blossom. */
  blooms?: boolean;
  /** Grass with cattails or ears: their colour. */
  head?: number;
}

/** How a model part is shaded: tree crowns and bushes, flowers, grass and stems (shaded from base to tip), or trunks and rocks. */
export type ShadingKind = 'leaf' | 'flower' | 'grad' | 'solid';

/** What applyFoliageShader() needs to know about a model part (world/garden/foliageMaterial.js). */
export interface FoliageShaderOptions {
  kind: ShadingKind;
  wind: ModelDefinition['wind'];
  /** Height of the whole model: sway grows towards the top. */
  windHeight: number;
  flex: number;
  grass: boolean;
  stone: boolean;
  /** A floating leaf: the colour (0xRRGGBB) it is washed out towards in winter. */
  frozen?: number;
  /** Share of the items left in winter (duckweed). */
  thins?: number;
  /** A flower whose petals take the item's tint. */
  tinted: boolean;
  evergreen?: boolean;
  /** Colour of the triangles the model marks as heads (cattails, ears), if it has any. */
  head?: number;
  /** Leaf clumps without branches: thins out in winter but never goes bare. */
  bush: boolean;
  /** 0: not a flower, 1: late bloomer, 2: ordinary flower. */
  bloom: 0 | 1 | 2;
}

/** One mesh of a loaded model (trunk, leaves, ...), drawn with its own material. */
export interface ModelPart {
  geometry: BufferGeometry;
  kind: ShadingKind;
  texture: Texture | null;
  material: Material;
  /** Draws the part into the shadow map with the same wind and leaf thinning. */
  depthMaterial: Material;
}

/** A model ready for instancing (world/garden/modelLoader.js). */
export interface LoadedModel {
  definition: ModelDefinition;
  parts: ModelPart[];
  triangles: number;
  height: number;
}

// ---- the garden ---------------------------------------------------------------------------------------------------

/** A position on the island. Brushes work in x and z; the ground height is looked up where needed. */
export interface GroundPoint { x: number; z: number }

/** One instance in a Pool. */
export interface PoolItem extends GroundPoint {
  /** Height of the ground under it. */
  y?: number;
  /** Hangs under the island's surface (the rim boulders): what is below ground level takes no light from placed lights and is shaded like the cliff. */
  under?: boolean;
  /** Radians around the vertical axis. */
  rotation: number;
  /** Width and depth. */
  scale: number;
  /** Height. */
  scaleY: number;
  /** Trees and flowers: index of the item's swatch (LEAF_COLOURS, FLOWER_COLOURS). Other models have none and take the model's tint. */
  tint?: number;
  /** Share of leaf clumps shown, 0..1; default 1. */
  fullness?: number;
  /** Set while the item is in a pool: the pool, and the item's slot in its buffers. */
  pool?: Pool | null;
  index?: number;
}

/** Something the player has placed: a pool item that knows its model (a key of MODELS). */
export interface GardenItem extends PoolItem { model: string }

export interface Firefly extends GroundPoint {
  /** Height above the ground. */
  y: number;
  size: number;
  brightness: number;
}

export interface GlowLight extends GroundPoint { size: number; brightness: number; colour: number }

/** The look of a burst of particles (Particles.burst). */
export interface BurstLook {
  colour: number;
  /** Colour to fade to; default: colour. */
  endColour?: number;
  /** A tumbling square that shrinks, instead of a round dot. */
  leaf?: boolean;
  /** Sideways speed. */
  speed: number;
  /** Upward speed. */
  lift: number;
  /** Seconds. */
  life: number;
  gravity: number;
  size: number;
  /** Extra velocity along x and z (the wind). */
  drift?: { x: number; y: number };
}

// ---- settings -----------------------------------------------------------------------------------------------------

/** Atmosphere and audio settings (core/state.js). The Wind, Sky, Season and Island panels edit these. */
export interface Environment {
  /** Wind strength, 0..2. */
  wind: number;
  /** Degrees. */
  windDirection: number;
  /** Hour of the day, 0..24. */
  time: number;
  /** Which side the light on the island comes from, degrees around the island. With lightHeight it is the whole direction: the hour does not move the light. */
  sunAzimuth: number;
  /** How high the light stands, degrees: 90 = straight above, 0 = level, -90 = straight below the island. */
  lightHeight: number;
  /** The day passes by itself. */
  dayCycle: boolean;
  /** A SEASON value. */
  season: number;
  /** A WEATHER_TYPE value. */
  weather: number;
  /** Strength of the weather, 0..1. */
  intensity: number;
  /** Volumes, 0..1. */
  music: number;
  sfx: number;
}

/** The settings of every brush, by tool id (core/state.js). `kind`, `colour`, `leafColour` and `mode` are the index of the chosen dot. */
export interface BrushSettings {
  grass: { size: number; length: number; /** Clumps per dab, as a multiple of the usual number. */ density: number; kind: number };
  flower: { size: number; flowerSize: number; colour: number };
  plant: { size: number; kind: number };
  tree: { size: number; kind: number; leafColour: number; fullness: number };
  rock: { size: number };
  path: { size: number; kind: number };
  water: { size: number; /** 0 water, 1 reeds, 2 water lilies, 3 duckweed */ kind: number; /** of the water plants */ density: number; /** of the reeds */ length: number };
  terrain: { size: number; strength: number; mode: number };
  eraser: { size: number };
  glow: { size: number; brightness: number; colour: number };
}

// ---- tools and brushes --------------------------------------------------------------------------------------------

/** Every text of the interface, in one language (i18n/en.js is the reference; the other languages must match it). */
export type Text = typeof import('./i18n/en.js').EN;
export type ToolId = keyof Text['tools'];
export type ControlLabel = keyof Text['controls'];
export type ChoiceName = keyof Text['choices'];
export type HintName = keyof Text['hints'];
export type ToolGroupName = keyof Text['toolGroups'];

/**
 * One row of a tool's panel (config/tools.js). `key` names the setting it edits; `value` is that setting's starting value.
 * Labels and tile names are keys into the language files, not texts. `language` is the choice of language: it edits no
 * setting of the game (i18n/language.js keeps it).
 */
export type Control =
  | { type: 'slider'; key: string; label: ControlLabel; min: number; max: number; value: number; /** Leaves the slider out when it makes no sense with the tool's other settings (the crown of a bare tree). Default: shown. */ shown?: (settings: Record<string, number>) => boolean; /** How the value is shown next to the label; default: percent of the slider's range. 'dial': the sun's direction as a compass dial (ui/toolPanel.js). */ display?: 'clock' | 'degrees' | 'dial' }
  | { type: 'dots'; key: string; label: ControlLabel; options: { colour: string; name?: ChoiceName }[]; value: number;
      /** Leaves out the tiles that make no sense with the tool's other settings (a pine in blossom pink). Default: all. */
      allowed?: (settings: Record<string, number>, index: number) => boolean }
  | { type: 'toggle'; key: string; label: ControlLabel; value: boolean }
  | { type: 'button'; key: string; label: ControlLabel }
  | { type: 'language'; label: ControlLabel };

/** One button of the toolbar (config/tools.js). */
export interface Tool {
  /** Also the key of its name in the language files (`tools`) and the name of its icon file. */
  id: ToolId;
  /** A tip shown at the bottom of the tool's panel (key in the language files). */
  hint?: HintName;
  /** CSS colour of its button. */
  buttonColour: string;
  /** Brushes: radius of the brush cursor for the given settings. */
  radius?: (settings: any) => number;
  controls?: Control[];
  /** Edits the shared environment instead of a brush's own settings, and does not replace the brush in hand. */
  editsEnvironment?: boolean;
  /** Does one thing when clicked and has no panel (undo, day / night). */
  action?: boolean;
}

/** What a stroke may overwrite besides garden items; saved up front so undo can put it back. */
export type UndoLayer = 'dirt' | 'water' | 'height' | 'lights';

/** What a tool does to the world (brushes/). Settings: that tool's entry in BrushSettings. */
export interface Brush<Settings> {
  /** How far the pointer must travel between two steps. */
  gap(settings: Settings): number;
  /** One dab at a point on the island (position.y is always 0). */
  step(position: GroundPoint, settings: Settings): void;
  masks?: UndoLayer[];
  /** Called ten times a second while the button is held, with the last step's position: for a brush that keeps working on the spot. */
  hold?(position: GroundPoint, settings: Settings): void;
  /** Called once when the stroke ends, with every step position. */
  end?(stroke: Vector3[]): void;
}

/** What one stroke changed (editing/undo.js). The optional parts hold the state before the stroke. */
export interface UndoRecord {
  added: GardenItem[];
  removed: GardenItem[];
  dirt?: ImageData;
  water?: ImageData | null;
  height?: Float32Array;
  glows?: GlowLight[];
}

// ---- persistence --------------------------------------------------------------------------------------------------

/** The autosave, format version 2 (persistence/save.js). */
export interface SavedGarden {
  v: number;
  /** By model name: [x, z, rotation, scale, scaleY, swatch index or -1, fullness] per item. */
  items: Record<string, number[][]>;
  /** The paint masks as PNG data URLs. */
  dirt?: string;
  water?: string;
  /** Terrain heights in steps of 2 mm, when the island is not flat. */
  height?: number[];
  glows?: GlowLight[];
  environment: Partial<Environment>;
  brushSettings: Partial<BrushSettings>;
}

// ---- globals ------------------------------------------------------------------------------------------------------

declare global {
  interface Window {
    /** The world, the settings and the brushes, published by main.js for the browser console and the smoke test. */
    brushGarden: any;
  }
}

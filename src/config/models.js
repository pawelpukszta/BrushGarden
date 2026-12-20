// Catalogue of the 3D models the brushes can place.

// name -> { cat, s (extra scale), wind: 'grad' | 'height' | 'none', flex, shadow, evergreen, tint, late }
// cat drives what the eraser / path / water brushes are allowed to remove.
export const MODELS = {};
const def = (names, o) => names.forEach((n) => (MODELS[n] = { s: 1, wind: 'none', flex: 0, ...o }));
const seq = (base, n) => Array.from({ length: n }, (_, i) => `${base}_${i + 1}`);

def(['Grass_Common_Short', 'Grass_Common_Tall', 'Grass_Wispy_Short', 'Grass_Wispy_Tall'],
  { cat: 'grass', wind: 'grad', flex: 0.2, s: 1.3, tint: 0x7cc436 });
def(['Flower_3_Single', 'Flower_3_Group'], { cat: 'flower', wind: 'grad', flex: 0.12, s: 1.0, tint: 0xffffff, late: true }); // still in bloom in autumn
def(['Flower_4_Single', 'Flower_4_Group'], { cat: 'flower', wind: 'grad', flex: 0.12, s: 1.0, tint: 0xffffff });
def(['Clover_1', 'Clover_2', 'Plant_1', 'Plant_7', 'Plant_7_Big'], { cat: 'plant', wind: 'grad', flex: 0.1 });
def(['Plant_1_Big'], { cat: 'plant', wind: 'grad', flex: 0.08, s: 0.5, shadow: true });
def(['Fern_1'], { cat: 'plant', wind: 'grad', flex: 0.06, s: 0.4, shadow: true });
def(['Bush_Common', 'Bush_Common_Flowers'],
  { cat: 'plant', wind: 'height', flex: 0.035, s: 1.5, shadow: true, tint: 0x4f8f3a });
def(['Mushroom_Common'], { cat: 'plant', s: 1.6 });
def(['Mushroom_Laetiporus'], { cat: 'plant', s: 0.9 });
def(seq('CommonTree', 5), { cat: 'tree', wind: 'height', flex: 0.03, s: 1.7, shadow: true, tint: 0x5c9a2e });
def(seq('Pine', 5), { cat: 'tree', wind: 'height', flex: 0.025, s: 1.7, shadow: true, evergreen: true, tint: 0x3f7f45 });
def(seq('TwistedTree', 5), { cat: 'tree', wind: 'height', flex: 0.02, s: 0.85, shadow: true, tint: 0x5c9a2e });
def(seq('DeadTree', 5), { cat: 'tree', wind: 'height', flex: 0.012, s: 0.95, shadow: true });
def(seq('Rock_Medium', 3), { cat: 'rock', s: 0.55, shadow: true });
def([...seq('Pebble_Round', 5), ...seq('Pebble_Square', 6)], { cat: 'stone', s: 1.2 });
def([...seq('RockPath_Round_Small', 3), ...seq('RockPath_Square_Small', 3),
  'RockPath_Round_Thin', 'RockPath_Round_Wide', 'RockPath_Square_Thin', 'RockPath_Square_Wide'], { cat: 'stone', s: 1.5 });

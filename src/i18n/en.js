// English: the default language, and the shape every other language file must match (the type check compares them).
// Keys are grouped by where the text appears. The game's name, "Brush Garden: Floating Island", is never translated.

export const EN = {
  /** Toolbar buttons and panel titles, by tool id (config/tools.js). */
  tools: {
    grass: 'Grass', flower: 'Flowers', plant: 'Bushes & plants', tree: 'Trees', rock: 'Rocks', path: 'Path', water: 'Water',
    terrain: 'Terrain', eraser: 'Eraser', undo: 'Undo (Ctrl+Z)', glow: 'Glow light', wind: 'Wind',
    sky: 'Sky & light', season: 'Season & weather', menu: 'Settings',
  },
  /** The groups of the toolbar, read out by screen readers. */
  toolGroups: { brushes: 'Brushes', editing: 'Editing', lights: 'Lights', atmosphere: 'Atmosphere' },
  /** The labels of sliders, tiles, toggles and buttons in a tool's panel. */
  controls: {
    brush: 'Brush', size: 'Size', width: 'Width', length: 'Length', density: 'Density', kind: 'Kind', colour: 'Colour',
    flowerSize: 'Flower size', leaves: 'Leaves', fullness: 'Fullness', strength: 'Strength', brushStrength: 'Strength', mode: 'Mode',
    brightness: 'Brightness', direction: 'Direction', timeOfDay: 'Time of day', lightPosition: 'Light position', sun: 'Sun', moon: 'Moon',
    dayCycle: 'Day cycle', season: 'Season', weather: 'Weather', intensity: 'Intensity', music: 'Music', sounds: 'Sounds',
    language: 'Language', takePhoto: 'Take a photo', newIsland: 'New island',
  },
  /** The names of the tiles: kinds, modes, seasons, weathers. */
  choices: {
    openWater: 'Water', waterLilies: 'Water lilies', duckweed: 'Duckweed',
    meadow: 'Meadow', wispy: 'Wispy', lawn: 'Lawn', ears: 'Ears', reeds: 'Reeds', bush: 'Bush', floweringBush: 'Flowering bush', fern: 'Fern', clover: 'Clover',
    leafyPlant: 'Leafy plant', leafyTree: 'Leafy tree', pine: 'Pine', twistedTree: 'Twisted tree',
    bareTree: 'Bare tree', dirt: 'Dirt', roundStones: 'Round stones', squareStones: 'Square stones', raise: 'Raise',
    lower: 'Lower', smooth: 'Smooth', spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter',
    clear: 'Clear', rain: 'Rain', snow: 'Snow', mist: 'Mist', changing: 'Changing',
  },
  /** Tips at the bottom of a tool's panel. */
  hints: { pond: 'Close a loop of rocks to make a pond.', light: 'Click or drag on the ball to place the light.' },
  /** Everything else on screen: top bar, controls box, dialog, loading screen. */
  page: {
    day: 'Day', night: 'Night', mainMenu: 'Main menu', close: 'Close', toolbar: 'Brushes and settings',
    paint: 'Paint', turnCamera: 'Turn the camera (or drag the sky)', zoom: 'Zoom in and out',
    newIslandQuestion: 'Start a new, empty island? Your current garden will be lost. Pick a size:',
    continue: 'Continue',
    smallInfo: 'A cosy corner: quick to fill, and the lightest for an older computer.',
    mediumInfo: 'The classic island, with room for a pond, a little wood and paths.',
    largeInfo: 'Room for a whole landscape. Planted densely, it needs a stronger computer.',
    small: 'Small', medium: 'Medium', large: 'Large', keepGarden: 'Keep my garden',
    loading: 'Growing the garden…', firstIslandQuestion: 'Welcome! Pick the size of your island:',
    back: 'Back',
    loadFailed: 'Could not load the garden. Serve this folder over http and reload.',
  },
  /** Short messages at the top of the screen. */
  messages: {
    noFlowersInWinter: 'Flowers do not grow in winter. Change the season to plant them.',
    gardenFull: 'The garden is full. Erase something to plant more.',
    sizeNotSaved: 'Could not save the new island size in this browser.',
  },
};

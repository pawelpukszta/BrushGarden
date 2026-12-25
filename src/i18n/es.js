// Spanish. Same keys as en.js (the type check makes sure). Not yet read by a native speaker.

/** @type {import('../types').Text} */
export const ES = {
  tools: {
    grass: 'Hierba', flower: 'Flores', plant: 'Arbustos y plantas', tree: 'Árboles', rock: 'Rocas', path: 'Camino', water: 'Agua',
    terrain: 'Terreno', eraser: 'Goma', undo: 'Deshacer (Ctrl+Z)', glow: 'Lucecita', wind: 'Viento',
    sky: 'Cielo y luz', season: 'Estación y tiempo', menu: 'Ajustes',
  },
  toolGroups: { brushes: 'Pinceles', editing: 'Edición', lights: 'Luces', atmosphere: 'Ambiente' },
  controls: {
    brush: 'Pincel', size: 'Tamaño', width: 'Ancho', length: 'Altura', density: 'Densidad', kind: 'Tipo', colour: 'Color',
    flowerSize: 'Tamaño de las flores', leaves: 'Hojas', fullness: 'Frondosidad', strength: 'Fuerza', brushStrength: 'Fuerza', mode: 'Modo',
    brightness: 'Brillo', direction: 'Dirección', timeOfDay: 'Hora del día', lightPosition: 'Posición de la luz', sun: 'Sol', moon: 'Luna',
    dayCycle: 'Ciclo del día', season: 'Estación', weather: 'Tiempo', intensity: 'Intensidad', music: 'Música', sounds: 'Sonidos',
    language: 'Idioma', takePhoto: 'Hacer una foto', newIsland: 'Isla nueva',
  },
  choices: {
    openWater: 'Agua', waterLilies: 'Nenúfares', duckweed: 'Lentejas de agua',
    meadow: 'Pradera', wispy: 'Fina', lawn: 'Césped', ears: 'Espigas', reeds: 'Juncos', bush: 'Arbusto', floweringBush: 'Arbusto en flor', fern: 'Helecho', clover: 'Trébol',
    leafyPlant: 'Planta frondosa', leafyTree: 'Árbol frondoso', pine: 'Pino', twistedTree: 'Árbol retorcido',
    bareTree: 'Árbol desnudo', dirt: 'Tierra', roundStones: 'Piedras redondas', squareStones: 'Piedras cuadradas', raise: 'Elevar',
    lower: 'Hundir', smooth: 'Suavizar', spring: 'Primavera', summer: 'Verano', autumn: 'Otoño', winter: 'Invierno',
    clear: 'Despejado', rain: 'Lluvia', snow: 'Nieve', mist: 'Niebla', changing: 'Variable',
  },
  hints: { pond: 'Cierra un anillo de rocas y dentro aparecerá un estanque.', light: 'Haz clic o arrastra sobre la bola para colocar la luz.' },
  page: {
    day: 'Día', night: 'Noche', mainMenu: 'Menú principal', close: 'Cerrar', toolbar: 'Pinceles y ajustes',
    paint: 'Pintar', turnCamera: 'Girar la cámara (o arrastrar el cielo)', zoom: 'Acercar y alejar',
    newIslandQuestion: '¿Empezar una isla nueva y vacía? Perderás tu jardín actual. Elige un tamaño:',
    continue: 'Continuar',
    smallInfo: 'Un rincón acogedor: se llena rápido y es la más ligera para un ordenador antiguo.',
    mediumInfo: 'La isla clásica, con sitio para un estanque, un bosquecillo y caminos.',
    largeInfo: 'Sitio para todo un paisaje. Muy plantada, necesita un ordenador más potente.',
    small: 'Pequeña', medium: 'Mediana', large: 'Grande', keepGarden: 'Conservar mi jardín',
    loading: 'El jardín está creciendo…', firstIslandQuestion: '¡Bienvenido! Elige el tamaño de tu isla:',
    back: 'Volver',
    loadFailed: 'No se pudo cargar el jardín. Sirve esta carpeta por http y vuelve a cargar la página.',
  },
  messages: {
    noFlowersInWinter: 'Las flores no crecen en invierno. Cambia de estación para plantarlas.',
    gardenFull: 'El jardín está lleno. Borra algo para plantar más.',
    sizeNotSaved: 'No se pudo guardar el tamaño de la isla nueva en este navegador.',
  },
};

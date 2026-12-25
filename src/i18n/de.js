// German. Same keys as en.js (the type check makes sure). Not yet read by a native speaker.

/** @type {import('../types').Text} */
export const DE = {
  tools: {
    grass: 'Gras', flower: 'Blumen', plant: 'Büsche & Pflanzen', tree: 'Bäume', rock: 'Steine', path: 'Weg', water: 'Wasser',
    terrain: 'Gelände', eraser: 'Radierer', undo: 'Rückgängig (Strg+Z)', glow: 'Leuchte', wind: 'Wind',
    sky: 'Himmel & Licht', season: 'Jahreszeit & Wetter', menu: 'Einstellungen',
  },
  toolGroups: { brushes: 'Pinsel', editing: 'Bearbeiten', lights: 'Lichter', atmosphere: 'Atmosphäre' },
  controls: {
    brush: 'Pinsel', size: 'Größe', width: 'Breite', length: 'Länge', density: 'Dichte', kind: 'Art', colour: 'Farbe',
    flowerSize: 'Blütengröße', leaves: 'Blätter', fullness: 'Fülle', strength: 'Stärke', brushStrength: 'Stärke', mode: 'Modus',
    brightness: 'Helligkeit', direction: 'Richtung', timeOfDay: 'Tageszeit', lightPosition: 'Lichtposition', sun: 'Sonne', moon: 'Mond',
    dayCycle: 'Tageslauf', season: 'Jahreszeit', weather: 'Wetter', intensity: 'Intensität', music: 'Musik', sounds: 'Geräusche',
    language: 'Sprache', takePhoto: 'Foto aufnehmen', newIsland: 'Neue Insel',
  },
  choices: {
    openWater: 'Wasser', waterLilies: 'Seerosen', duckweed: 'Wasserlinsen',
    meadow: 'Wiese', wispy: 'Zart', lawn: 'Rasen', ears: 'Ähren', reeds: 'Schilf', bush: 'Busch', floweringBush: 'Blühender Busch', fern: 'Farn', clover: 'Klee',
    leafyPlant: 'Blattpflanze', leafyTree: 'Laubbaum', pine: 'Kiefer', twistedTree: 'Knorriger Baum',
    bareTree: 'Kahler Baum', dirt: 'Erde', roundStones: 'Runde Steine', squareStones: 'Eckige Steine', raise: 'Anheben',
    lower: 'Absenken', smooth: 'Glätten', spring: 'Frühling', summer: 'Sommer', autumn: 'Herbst', winter: 'Winter',
    clear: 'Klar', rain: 'Regen', snow: 'Schnee', mist: 'Nebel', changing: 'Wechselhaft',
  },
  hints: { pond: 'Schließe einen Ring aus Steinen, dann entsteht darin ein Teich.', light: 'Klicke oder ziehe auf der Kugel, um das Licht zu setzen.' },
  page: {
    day: 'Tag', night: 'Nacht', mainMenu: 'Hauptmenü', close: 'Schließen', toolbar: 'Pinsel und Einstellungen',
    paint: 'Malen', turnCamera: 'Kamera drehen (oder den Himmel ziehen)', zoom: 'Hinein- und herauszoomen',
    newIslandQuestion: 'Eine neue, leere Insel beginnen? Dein jetziger Garten geht verloren. Wähle eine Größe:',
    continue: 'Weiter',
    smallInfo: 'Eine gemütliche Ecke: schnell gefüllt und am leichtesten für einen älteren Computer.',
    mediumInfo: 'Die klassische Insel, mit Platz für einen Teich, ein Wäldchen und Wege.',
    largeInfo: 'Platz für eine ganze Landschaft. Dicht bepflanzt braucht sie einen stärkeren Computer.',
    small: 'Klein', medium: 'Mittel', large: 'Groß', keepGarden: 'Meinen Garten behalten',
    loading: 'Der Garten wächst…', firstIslandQuestion: 'Willkommen! Wähle die Größe deiner Insel:',
    back: 'Zurück',
    loadFailed: 'Der Garten konnte nicht geladen werden. Stelle diesen Ordner über http bereit und lade die Seite neu.',
  },
  messages: {
    noFlowersInWinter: 'Im Winter wachsen keine Blumen. Wechsle die Jahreszeit, um welche zu pflanzen.',
    gardenFull: 'Der Garten ist voll. Radiere etwas aus, um mehr zu pflanzen.',
    sizeNotSaved: 'Die neue Inselgröße konnte in diesem Browser nicht gespeichert werden.',
  },
};

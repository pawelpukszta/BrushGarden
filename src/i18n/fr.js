// French. Same keys as en.js (the type check makes sure). Not yet read by a native speaker.
// French puts a narrow no-break space (\u202f) before "?" and ":", so the sign never starts a new line.

/** @type {import('../types').Text} */
export const FR = {
  tools: {
    grass: 'Herbe', flower: 'Fleurs', plant: 'Buissons et plantes', tree: 'Arbres', rock: 'Rochers', path: 'Chemin', water: 'Eau',
    terrain: 'Terrain', eraser: 'Gomme', undo: 'Annuler (Ctrl+Z)', glow: 'Lueur', wind: 'Vent',
    sky: 'Ciel et lumière', season: 'Saison et météo', menu: 'Paramètres',
  },
  toolGroups: { brushes: 'Pinceaux', editing: 'Édition', lights: 'Lumières', atmosphere: 'Ambiance' },
  controls: {
    brush: 'Pinceau', size: 'Taille', width: 'Largeur', length: 'Longueur', density: 'Densité', kind: 'Type', colour: 'Couleur',
    flowerSize: 'Taille des fleurs', leaves: 'Feuilles', fullness: 'Feuillage', strength: 'Force', brushStrength: 'Force', mode: 'Mode',
    brightness: 'Luminosité', direction: 'Direction', timeOfDay: 'Heure', lightPosition: 'Position de la lumière', sun: 'Soleil', moon: 'Lune',
    dayCycle: 'Cycle du jour', season: 'Saison', weather: 'Météo', intensity: 'Intensité', music: 'Musique', sounds: 'Sons',
    language: 'Langue', takePhoto: 'Prendre une photo', newIsland: 'Nouvelle île',
  },
  choices: {
    openWater: 'Eau', waterLilies: 'Nénuphars', duckweed: "Lentilles d'eau",
    meadow: 'Prairie', wispy: 'Fine', lawn: 'Pelouse', ears: 'Épis', reeds: 'Roseaux', bush: 'Buisson', floweringBush: 'Buisson fleuri', fern: 'Fougère', clover: 'Trèfle',
    leafyPlant: 'Plante feuillue', leafyTree: 'Arbre feuillu', pine: 'Pin', twistedTree: 'Arbre tordu',
    bareTree: 'Arbre nu', dirt: 'Terre', roundStones: 'Pierres rondes', squareStones: 'Pierres carrées', raise: 'Élever',
    lower: 'Creuser', smooth: 'Lisser', spring: 'Printemps', summer: 'Été', autumn: 'Automne', winter: 'Hiver',
    clear: 'Dégagé', rain: 'Pluie', snow: 'Neige', mist: 'Brume', changing: 'Changeant',
  },
  hints: { pond: 'Ferme un cercle de rochers et une mare apparaîtra au milieu.', light: 'Clique ou fais glisser sur la boule pour placer la lumière.' },
  page: {
    day: 'Jour', night: 'Nuit', mainMenu: 'Menu principal', close: 'Fermer', toolbar: 'Pinceaux et paramètres',
    paint: 'Peindre', turnCamera: 'Tourner la caméra (ou faire glisser le ciel)', zoom: 'Zoomer et dézoomer',
    newIslandQuestion: 'Commencer une nouvelle île vide\u202f? Ton jardin actuel sera perdu. Choisis une taille\u202f:',
    continue: 'Continuer',
    smallInfo: 'Un coin douillet\u202f: vite rempli, et le plus léger pour un ordinateur ancien.',
    mediumInfo: 'L’île classique, avec de la place pour un étang, un petit bois et des chemins.',
    largeInfo: 'De la place pour tout un paysage. Plantée densément, elle demande un ordinateur plus puissant.',
    small: 'Petite', medium: 'Moyenne', large: 'Grande', keepGarden: 'Garder mon jardin',
    loading: 'Le jardin pousse…', firstIslandQuestion: 'Bienvenue\u202f! Choisis la taille de ton île\u202f:',
    back: 'Retour',
    loadFailed: 'Impossible de charger le jardin. Sers ce dossier en http et recharge la page.',
  },
  messages: {
    noFlowersInWinter: 'Les fleurs ne poussent pas en hiver. Change de saison pour en planter.',
    gardenFull: 'Le jardin est plein. Efface quelque chose pour planter davantage.',
    sizeNotSaved: 'Impossible d’enregistrer la taille de la nouvelle île dans ce navigateur.',
  },
};

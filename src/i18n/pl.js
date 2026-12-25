// Polish. Same keys as en.js (the type check makes sure).

/** @type {import('../types').Text} */
export const PL = {
  tools: {
    grass: 'Trawa', flower: 'Kwiaty', plant: 'Krzewy i rośliny', tree: 'Drzewa', rock: 'Kamienie', path: 'Ścieżka', water: 'Woda',
    terrain: 'Teren', eraser: 'Gumka', undo: 'Cofnij (Ctrl+Z)', glow: 'Światełko', wind: 'Wiatr',
    sky: 'Niebo i światło', season: 'Pora roku i pogoda', menu: 'Ustawienia',
  },
  toolGroups: { brushes: 'Pędzle', editing: 'Edycja', lights: 'Światła', atmosphere: 'Atmosfera' },
  controls: {
    brush: 'Rozmiar pędzla', size: 'Rozmiar', width: 'Szerokość', length: 'Długość', density: 'Gęstość', kind: 'Rodzaj', colour: 'Kolor',
    flowerSize: 'Wysokość kwiatów', leaves: 'Kolor liści', fullness: 'Bujność', strength: 'Siła', brushStrength: 'Siła pędzla', mode: 'Tryb',
    brightness: 'Jasność', direction: 'Kierunek', timeOfDay: 'Pora dnia', lightPosition: 'Pozycja światła', sun: 'Słońce', moon: 'Księżyc',
    dayCycle: 'Upływ dnia', season: 'Pora roku', weather: 'Pogoda', intensity: 'Natężenie', music: 'Muzyka', sounds: 'Dźwięki',
    language: 'Język', takePhoto: 'Zrób zdjęcie', newIsland: 'Nowa wyspa',
  },
  choices: {
    openWater: 'Woda', waterLilies: 'Lilie wodne', duckweed: 'Rzęsa',
    meadow: 'Łąka', wispy: 'Wiotka', lawn: 'Trawnik', ears: 'Kłosy', reeds: 'Trzciny', bush: 'Krzew', floweringBush: 'Krzew kwitnący', fern: 'Paproć', clover: 'Koniczyna',
    leafyPlant: 'Roślina liściasta', leafyTree: 'Drzewo liściaste', pine: 'Sosna', twistedTree: 'Powykręcane drzewo',
    bareTree: 'Bezlistne drzewo', dirt: 'Ziemia', roundStones: 'Okrągłe kamienie', squareStones: 'Kwadratowe kamienie', raise: 'Podnieś',
    lower: 'Obniż', smooth: 'Wygładź', spring: 'Wiosna', summer: 'Lato', autumn: 'Jesień', winter: 'Zima',
    clear: 'Pogodnie', rain: 'Deszcz', snow: 'Śnieg', mist: 'Mgła', changing: 'Zmienna',
  },
  hints: { pond: 'Zamknij pętlę z kamieni, a w środku powstanie staw.', light: 'Kliknij lub przeciągnij po kuli, aby ustawić światło.' },
  page: {
    day: 'Dzień', night: 'Noc', mainMenu: 'Menu główne', close: 'Zamknij', toolbar: 'Pędzle i ustawienia',
    paint: 'Maluj', turnCamera: 'Obracaj kamerę (albo przeciągnij niebo)', zoom: 'Przybliżaj i oddalaj',
    newIslandQuestion: 'Zacząć nową, pustą wyspę? Obecny ogród przepadnie. Wybierz rozmiar:',
    continue: 'Kontynuuj',
    smallInfo: 'Przytulny zakątek: szybko się zapełnia i najmniej obciąża starszy komputer.',
    mediumInfo: 'Klasyczna wyspa, z miejscem na staw, mały las i ścieżki.',
    largeInfo: 'Miejsce na cały krajobraz. Gęsto obsadzona potrzebuje mocniejszego komputera.',
    small: 'Mała', medium: 'Średnia', large: 'Duża', keepGarden: 'Zostaw mój ogród',
    loading: 'Ogród rośnie…', firstIslandQuestion: 'Witaj! Wybierz rozmiar swojej wyspy:',
    back: 'Wróć',
    loadFailed: 'Nie udało się wczytać ogrodu. Udostępnij ten folder przez http i odśwież stronę.',
  },
  messages: {
    noFlowersInWinter: 'Zimą kwiaty nie rosną. Zmień porę roku, żeby je posadzić.',
    gardenFull: 'Ogród jest pełny. Usuń coś, żeby posadzić więcej.',
    sizeNotSaved: 'Nie udało się zapisać rozmiaru nowej wyspy w tej przeglądarce.',
  },
};

// Procedural audio: generative ambient music, weather ambience and brush sounds.
// Everything is synthesized with Web Audio, so the game ships no audio files.

const PENTATONIC_SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99]; // Hz, C major pentatonic from middle C
// Cmaj7, Am7, Fmaj7, G6 as [root Hz, ...frequency ratios of the chord notes]
const CHORDS = [[130.81, 1, 1.26, 1.5, 1.89], [110, 1, 1.2, 1.5, 1.8], [87.31, 1, 1.26, 1.5, 1.89], [98, 1, 1.26, 1.5, 1.68]];
const SLOT_SECONDS = 0.5, SLOTS_PER_CHORD = 16; // the music moves in half-second slots; a chord lasts 8 seconds
const SCHEDULE_AHEAD_SECONDS = 0.5, SCHEDULE_EVERY_MS = 200;
const MIN_SECONDS_BETWEEN_PLUCKS = 0.06; // a fast stroke must not turn into a buzz
const SILENCE = 0.0001; // exponential ramps cannot reach zero

/**
 * The audio graph, built once the player has clicked (browsers refuse to make sound before that).
 * @typedef {object} AudioGraph
 * @property {AudioContext} context
 * @property {GainNode} musicBus
 * @property {GainNode} sfxBus
 * @property {DelayNode} echo feedback delay the bells ring into
 * @property {BiquadFilterNode} padFilter low-pass filter the pad chords play through
 * @property {AudioBuffer} noiseBuffer two seconds of white noise: wind, rain, waterfall and thunder are filtered copies of it
 * @property {NoiseSource} wind
 * @property {NoiseSource} rain
 * @property {NoiseSource} waterfall
 */
/** @typedef {{ filter: BiquadFilterNode, gain: GainNode }} NoiseSource a looping noise behind a filter; its gain fades it in and out */

/** @param {{ music: number, sfx: number }} volumes @returns {AudioGraph} */
function buildAudioGraph(volumes) {
  const context = new (window.AudioContext || /** @type {any} */ (window).webkitAudioContext)();
  const gainInto = (/** @type {number} */ level, /** @type {AudioNode} */ destination) => {
    const gain = context.createGain(); gain.gain.value = level; gain.connect(destination); return gain;
  };
  const musicBus = gainInto(volumes.music, context.destination), sfxBus = gainInto(volumes.sfx, context.destination);

  // feedback delay = cheap sense of space for the bells
  const echo = context.createDelay(1);
  echo.delayTime.value = 0.42;
  echo.connect(gainInto(0.42, echo));
  echo.connect(musicBus);
  const padFilter = context.createBiquadFilter();
  padFilter.type = 'lowpass';
  padFilter.frequency.value = 900;
  padFilter.connect(musicBus);

  // looping noise feeds wind, rain and the waterfall
  const noiseBuffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const samples = noiseBuffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  /** A silent noise source; update() fades it in. */
  const noiseSource = (/** @type {BiquadFilterType} */ filterType, /** @type {number} */ frequency) => {
    const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = gainInto(0, sfxBus);
    source.buffer = noiseBuffer; source.loop = true;
    filter.type = filterType; filter.frequency.value = frequency; filter.Q.value = 0.6;
    source.connect(filter); filter.connect(gain); source.start();
    return { filter, gain };
  };
  return { context, musicBus, sfxBus, echo, padFilter, noiseBuffer,
    wind: noiseSource('bandpass', 420), rain: noiseSource('highpass', 2200), waterfall: noiseSource('lowpass', 1100) };
}

/**
 * One note: an oscillator that fades in over `attack` seconds and out by the end of `duration`.
 * @param {AudioContext} context @param {number} frequency Hz @param {number} startTime on the audio clock
 * @param {number} duration seconds @param {number} volume @param {OscillatorType} waveform @param {AudioNode} destination @param {number} [attack]
 */
function playTone(context, frequency, startTime, duration, volume, waveform, destination, attack = 0.012) {
  const oscillator = context.createOscillator(), envelope = context.createGain();
  oscillator.type = waveform;
  oscillator.frequency.value = frequency;
  envelope.gain.setValueAtTime(SILENCE, startTime);
  envelope.gain.linearRampToValueAtTime(volume, startTime + attack);
  envelope.gain.exponentialRampToValueAtTime(SILENCE, startTime + duration);
  oscillator.connect(envelope); envelope.connect(destination);
  oscillator.start(startTime); oscillator.stop(startTime + duration + 0.05);
}

export class GardenAudio {
  constructor() {
    /** @type {AudioGraph | null} null until start(): every method is silent until then */
    this.graph = null;
    /** Volume of the two buses, 0..1: the music, and everything else ('sfx': ambience and brush sounds). */
    this.volumes = { music: 0.5, sfx: 0.6 };
    this.night = 0;
    this.lastPluckTime = 0;
    // the music scheduler
    this.nextSlotTime = 0; // audio-clock time of the next slot to schedule
    this.slotIndex = 0;
    this.noteIndex = 4;    // where the bell melody is on the scale
  }

  /** Must be called from a user gesture (browser autoplay policy). */
  start() {
    if (this.graph) return this.graph.context.resume();
    const graph = this.graph = buildAudioGraph(this.volumes);
    this.nextSlotTime = graph.context.currentTime + 0.3;
    // shortcut: setInterval scheduler pauses in background tabs, which is what we want for a toy
    setInterval(() => this.scheduleMusic(graph), SCHEDULE_EVERY_MS);
  }

  /** @param {'music' | 'sfx'} bus @param {number} volume 0..1 */
  setVolume(bus, volume) {
    this.volumes[bus] = volume;
    if (this.graph) (bus === 'music' ? this.graph.musicBus : this.graph.sfxBus).gain.setTargetAtTime(volume, this.graph.context.currentTime, 0.1);
  }

  /**
   * Per frame: the ambience follows the weather.
   * @param {{ wind: number }} environment
   * @param {number} night 0 by day, 1 at night
   * @param {number} waterfallWidth total width of the waterfalls
   * @param {number} rainStrength rain in effect, 0 = none
   */
  update(environment, night, waterfallWidth = 0, rainStrength = 0) {
    if (!this.graph) return;
    this.night = night;
    const { context, wind, rain, waterfall } = this.graph, now = context.currentTime;
    wind.gain.gain.setTargetAtTime(0.012 + environment.wind * 0.05, now, 0.5);
    wind.filter.frequency.setTargetAtTime(320 + environment.wind * 380, now, 0.5);
    rain.gain.gain.setTargetAtTime((0.03 + 0.09 * rainStrength) * Math.min(1, rainStrength * 10), now, 0.8);
    waterfall.gain.gain.setTargetAtTime(Math.min(0.08, waterfallWidth * 0.02), now, 0.6);
  }

  /** Queue the music for the next half second: pad chords, a sparse bell melody, crickets at night. @param {AudioGraph} graph */
  scheduleMusic(graph) {
    const { context, musicBus, sfxBus, echo, padFilter } = graph;
    if (context.state !== 'running') return;
    if (this.nextSlotTime < context.currentTime) this.nextSlotTime = context.currentTime + 0.1; // tab was asleep
    while (this.nextSlotTime < context.currentTime + SCHEDULE_AHEAD_SECONDS) {
      const time = this.nextSlotTime, slot = this.slotIndex++, isNight = this.night > 0.5;
      if (slot % SLOTS_PER_CHORD === 0) { // slow pad chord, overlapping the previous one
        const [root, ...ratios] = CHORDS[(slot / SLOTS_PER_CHORD) % CHORDS.length];
        for (const ratio of ratios) {
          playTone(context, root * ratio, time, 11, 0.03, 'sine', padFilter, 3.5);
          playTone(context, root * ratio * 2.005, time, 11, 0.008, 'triangle', padFilter, 4); // slightly detuned octave: shimmer
        }
      }
      if (Math.random() < (isNight ? 0.16 : 0.3)) { // sparse bell melody, a random walk on the scale; an octave lower at night
        this.noteIndex = Math.max(0, Math.min(PENTATONIC_SCALE.length - 1, this.noteIndex + ((Math.random() * 5) | 0) - 2));
        const frequency = PENTATONIC_SCALE[this.noteIndex] * (isNight ? 0.5 : 1);
        playTone(context, frequency, time, 2.6, 0.045, 'sine', musicBus);
        playTone(context, frequency, time, 2.6, 0.03, 'sine', echo);
        playTone(context, frequency * 2, time, 1.2, 0.008, 'sine', echo);
      }
      if (this.night > 0.6 && Math.random() < 0.2) { // crickets
        for (let chirp = 0; chirp < 3; chirp++) playTone(context, 4300 + Math.random() * 300, time + chirp * 0.07, 0.05, 0.006, 'sine', sfxBus, 0.005);
      }
      this.nextSlotTime += SLOT_SECONDS;
    }
  }

  /** A roll of thunder `delay` seconds from now: low-passed noise with a first clap, a second roll and a long tail. @param {number} delay @param {number} volume */
  thunder(delay, volume) {
    if (!this.graph || volume <= 0) return;
    const { context, noiseBuffer, sfxBus } = this.graph, start = context.currentTime + delay;
    const source = context.createBufferSource(), filter = context.createBiquadFilter(), envelope = context.createGain();
    source.buffer = noiseBuffer; source.loop = true; source.playbackRate.value = 0.4;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(260, start);
    filter.frequency.exponentialRampToValueAtTime(70, start + 3);
    envelope.gain.setValueAtTime(SILENCE, start);
    envelope.gain.linearRampToValueAtTime(volume, start + 0.08);
    envelope.gain.exponentialRampToValueAtTime(volume * 0.35, start + 0.5);
    envelope.gain.linearRampToValueAtTime(volume * 0.6, start + 0.9);
    envelope.gain.exponentialRampToValueAtTime(SILENCE, start + 4);
    source.connect(filter); filter.connect(envelope); envelope.connect(sfxBus);
    source.start(start, Math.random()); source.stop(start + 4.1);
  }

  // ---- brush sounds ---------------------------------------------------------

  /** A soft note for one brush step: a random note of the scale, shifted by `semitones`. */
  pluck(semitones = 0, duration = 0.4, volume = 0.06) {
    if (!this.graph) return;
    const { context, sfxBus } = this.graph, now = context.currentTime;
    if (now - this.lastPluckTime < MIN_SECONDS_BETWEEN_PLUCKS) return;
    this.lastPluckTime = now;
    const frequency = PENTATONIC_SCALE[(Math.random() * PENTATONIC_SCALE.length) | 0] * Math.pow(2, semitones / 12);
    playTone(context, frequency, now, duration, volume, 'sine', sfxBus);
  }

  /** A rising major chord: a pond has formed. */
  chime() {
    if (!this.graph) return;
    const { context, sfxBus } = this.graph;
    [0, 4, 7, 12].forEach((semitones, i) => playTone(context, 523.25 * Math.pow(2, semitones / 12), context.currentTime + i * 0.08, 1.4, 0.07, 'sine', sfxBus));
  }

  /** A short falling sweep: undo. */
  whoosh() {
    if (!this.graph) return;
    const { context, sfxBus } = this.graph, now = context.currentTime, oscillator = context.createOscillator(), envelope = context.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(300, now);
    oscillator.frequency.exponentialRampToValueAtTime(135, now + 0.18);
    envelope.gain.setValueAtTime(0.06, now);
    envelope.gain.exponentialRampToValueAtTime(SILENCE, now + 0.18);
    oscillator.connect(envelope); envelope.connect(sfxBus);
    oscillator.start(now); oscillator.stop(now + 0.2);
  }
}

/** The game's one audio engine. */
export const audio = new GardenAudio();

// Procedural audio: generative ambient music, weather ambience and brush sounds.
// Everything is synthesized with Web Audio, so the game ships no audio files.

const PENTATONIC_SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99]; // Hz, C major pentatonic from middle C
// Cmaj7, Am7, Fmaj7, G6 as [root Hz, ...frequency ratios of the chord notes]
const CHORDS = [[130.81, 1, 1.26, 1.5, 1.89], [110, 1, 1.2, 1.5, 1.8], [87.31, 1, 1.26, 1.5, 1.89], [98, 1, 1.26, 1.5, 1.68]];
const SLOT_SECONDS = 0.5, SLOTS_PER_CHORD = 16; // the music moves in half-second slots; a chord lasts 8 seconds
const SCHEDULE_AHEAD_SECONDS = 0.5, SCHEDULE_EVERY_MS = 200;
const MIN_SECONDS_BETWEEN_PLUCKS = 0.06; // a fast stroke must not turn into a buzz
const SILENCE = 0.0001; // exponential ramps cannot reach zero

export class GardenAudio {
  constructor() {
    /** @type {AudioContext | null} null until start() */
    this.context = null;
    /** Volume of the two buses, 0..1: the music, and everything else ('sfx': ambience and brush sounds). */
    this.volumes = { music: 0.5, sfx: 0.6 };
    this.night = 0;
    this.lastPluckTime = 0;
    // the audio graph, built in start()
    /** @type {GainNode} */ this.musicBus = null;
    /** @type {GainNode} */ this.sfxBus = null;
    /** @type {DelayNode} feedback delay the bells ring into */ this.echo = null;
    /** @type {BiquadFilterNode} low-pass filter the pad chords play through */ this.padFilter = null;
    /** @type {AudioBuffer} two seconds of white noise: wind, rain, waterfall and thunder are filtered copies of it */ this.noiseBuffer = null;
    /** @type {{ filter: BiquadFilterNode, gain: GainNode }} */ this.wind = null;
    /** @type {{ filter: BiquadFilterNode, gain: GainNode }} */ this.rain = null;
    /** @type {{ filter: BiquadFilterNode, gain: GainNode }} */ this.waterfall = null;
    // the music scheduler
    this.nextSlotTime = 0; // audio-clock time of the next slot to schedule
    this.slotIndex = 0;
    this.noteIndex = 4;    // where the bell melody is on the scale
  }

  /** Must be called from a user gesture (browser autoplay policy). */
  start() {
    if (this.context) return this.context.resume();
    const context = (this.context = new (window.AudioContext || /** @type {any} */ (window).webkitAudioContext)());
    const gainInto = (level, destination) => { const gain = context.createGain(); gain.gain.value = level; gain.connect(destination); return gain; };
    this.musicBus = gainInto(this.volumes.music, context.destination);
    this.sfxBus = gainInto(this.volumes.sfx, context.destination);

    // feedback delay = cheap sense of space for the bells
    this.echo = context.createDelay(1);
    this.echo.delayTime.value = 0.42;
    this.echo.connect(gainInto(0.42, this.echo));
    this.echo.connect(this.musicBus);
    this.padFilter = context.createBiquadFilter();
    this.padFilter.type = 'lowpass';
    this.padFilter.frequency.value = 900;
    this.padFilter.connect(this.musicBus);

    // looping noise feeds wind, rain and the waterfall
    this.noiseBuffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const samples = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    /** A silent, looping noise source behind a filter; update() fades it in. */
    const noiseSource = (/** @type {BiquadFilterType} */ filterType, frequency) => {
      const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = gainInto(0, this.sfxBus);
      source.buffer = this.noiseBuffer; source.loop = true;
      filter.type = filterType; filter.frequency.value = frequency; filter.Q.value = 0.6;
      source.connect(filter); filter.connect(gain); source.start();
      return { filter, gain };
    };
    this.wind = noiseSource('bandpass', 420);
    this.rain = noiseSource('highpass', 2200);
    this.waterfall = noiseSource('lowpass', 1100);

    this.nextSlotTime = context.currentTime + 0.3;
    // shortcut: setInterval scheduler pauses in background tabs, which is what we want for a toy
    setInterval(() => this.scheduleMusic(), SCHEDULE_EVERY_MS);
  }

  /** @param {'music' | 'sfx'} bus @param {number} volume 0..1 */
  setVolume(bus, volume) {
    this.volumes[bus] = volume;
    if (this.context) (bus === 'music' ? this.musicBus : this.sfxBus).gain.setTargetAtTime(volume, this.context.currentTime, 0.1);
  }

  /**
   * Per frame: the ambience follows the weather.
   * @param {{ wind: number }} environment
   * @param {number} night 0 by day, 1 at night
   * @param {number} waterfallWidth total width of the waterfalls
   * @param {number} rainStrength rain in effect, 0 = none
   */
  update(environment, night, waterfallWidth = 0, rainStrength = 0) {
    if (!this.context) return;
    this.night = night;
    const now = this.context.currentTime;
    this.wind.gain.gain.setTargetAtTime(0.012 + environment.wind * 0.05, now, 0.5);
    this.wind.filter.frequency.setTargetAtTime(320 + environment.wind * 380, now, 0.5);
    this.rain.gain.gain.setTargetAtTime((0.03 + 0.09 * rainStrength) * Math.min(1, rainStrength * 10), now, 0.8);
    this.waterfall.gain.gain.setTargetAtTime(Math.min(0.08, waterfallWidth * 0.02), now, 0.6);
  }

  /**
   * One note: an oscillator that fades in over `attack` seconds and out by the end of `duration`.
   * @param {number} frequency Hz @param {number} startTime on the audio clock @param {number} duration seconds
   * @param {number} volume @param {OscillatorType} waveform @param {AudioNode} destination @param {number} [attack]
   */
  playTone(frequency, startTime, duration, volume, waveform, destination, attack = 0.012) {
    const oscillator = this.context.createOscillator(), envelope = this.context.createGain();
    oscillator.type = waveform;
    oscillator.frequency.value = frequency;
    envelope.gain.setValueAtTime(SILENCE, startTime);
    envelope.gain.linearRampToValueAtTime(volume, startTime + attack);
    envelope.gain.exponentialRampToValueAtTime(SILENCE, startTime + duration);
    oscillator.connect(envelope); envelope.connect(destination);
    oscillator.start(startTime); oscillator.stop(startTime + duration + 0.05);
  }

  /** Queue the music for the next half second: pad chords, a sparse bell melody, crickets at night. */
  scheduleMusic() {
    const context = this.context;
    if (context.state !== 'running') return;
    if (this.nextSlotTime < context.currentTime) this.nextSlotTime = context.currentTime + 0.1; // tab was asleep
    while (this.nextSlotTime < context.currentTime + SCHEDULE_AHEAD_SECONDS) {
      const time = this.nextSlotTime, slot = this.slotIndex++, isNight = this.night > 0.5;
      if (slot % SLOTS_PER_CHORD === 0) { // slow pad chord, overlapping the previous one
        const [root, ...ratios] = CHORDS[(slot / SLOTS_PER_CHORD) % CHORDS.length];
        for (const ratio of ratios) {
          this.playTone(root * ratio, time, 11, 0.03, 'sine', this.padFilter, 3.5);
          this.playTone(root * ratio * 2.005, time, 11, 0.008, 'triangle', this.padFilter, 4); // slightly detuned octave: shimmer
        }
      }
      if (Math.random() < (isNight ? 0.16 : 0.3)) { // sparse bell melody, a random walk on the scale; an octave lower at night
        this.noteIndex = Math.max(0, Math.min(PENTATONIC_SCALE.length - 1, this.noteIndex + ((Math.random() * 5) | 0) - 2));
        const frequency = PENTATONIC_SCALE[this.noteIndex] * (isNight ? 0.5 : 1);
        this.playTone(frequency, time, 2.6, 0.045, 'sine', this.musicBus);
        this.playTone(frequency, time, 2.6, 0.03, 'sine', this.echo);
        this.playTone(frequency * 2, time, 1.2, 0.008, 'sine', this.echo);
      }
      if (this.night > 0.6 && Math.random() < 0.2) { // crickets
        for (let chirp = 0; chirp < 3; chirp++) this.playTone(4300 + Math.random() * 300, time + chirp * 0.07, 0.05, 0.006, 'sine', this.sfxBus, 0.005);
      }
      this.nextSlotTime += SLOT_SECONDS;
    }
  }

  /** A roll of thunder `delay` seconds from now: low-passed noise with a first clap, a second roll and a long tail. */
  thunder(delay, volume) {
    if (!this.context || volume <= 0) return;
    const context = this.context, start = context.currentTime + delay;
    const source = context.createBufferSource(), filter = context.createBiquadFilter(), envelope = context.createGain();
    source.buffer = this.noiseBuffer; source.loop = true; source.playbackRate.value = 0.4;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(260, start);
    filter.frequency.exponentialRampToValueAtTime(70, start + 3);
    envelope.gain.setValueAtTime(SILENCE, start);
    envelope.gain.linearRampToValueAtTime(volume, start + 0.08);
    envelope.gain.exponentialRampToValueAtTime(volume * 0.35, start + 0.5);
    envelope.gain.linearRampToValueAtTime(volume * 0.6, start + 0.9);
    envelope.gain.exponentialRampToValueAtTime(SILENCE, start + 4);
    source.connect(filter); filter.connect(envelope); envelope.connect(this.sfxBus);
    source.start(start, Math.random()); source.stop(start + 4.1);
  }

  // ---- brush sounds ---------------------------------------------------------

  /** A soft note for one brush step: a random note of the scale, shifted by `semitones`. */
  pluck(semitones = 0, duration = 0.4, volume = 0.06) {
    if (!this.context) return;
    const now = this.context.currentTime;
    if (now - this.lastPluckTime < MIN_SECONDS_BETWEEN_PLUCKS) return;
    this.lastPluckTime = now;
    const frequency = PENTATONIC_SCALE[(Math.random() * PENTATONIC_SCALE.length) | 0] * Math.pow(2, semitones / 12);
    this.playTone(frequency, now, duration, volume, 'sine', this.sfxBus);
  }

  /** A rising major chord: a pond has formed. */
  chime() {
    if (!this.context) return;
    [0, 4, 7, 12].forEach((semitones, i) => this.playTone(523.25 * Math.pow(2, semitones / 12), this.context.currentTime + i * 0.08, 1.4, 0.07, 'sine', this.sfxBus));
  }

  /** A short falling sweep: undo. */
  whoosh() {
    if (!this.context) return;
    const now = this.context.currentTime, oscillator = this.context.createOscillator(), envelope = this.context.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(300, now);
    oscillator.frequency.exponentialRampToValueAtTime(135, now + 0.18);
    envelope.gain.setValueAtTime(0.06, now);
    envelope.gain.exponentialRampToValueAtTime(SILENCE, now + 0.18);
    oscillator.connect(envelope); envelope.connect(this.sfxBus);
    oscillator.start(now); oscillator.stop(now + 0.2);
  }
}

/** The game's one audio engine. */
export const audio = new GardenAudio();

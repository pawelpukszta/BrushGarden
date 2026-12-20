// Procedural audio: generative ambient music, weather ambience and brush sounds.
// Everything is synthesized with Web Audio, so the game ships no audio files.

const PENTA = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
// Cmaj7, Am7, Fmaj7, G6 as [root Hz, ...ratios]
const CHORDS = [[130.81, 1, 1.26, 1.5, 1.89], [110, 1, 1.2, 1.5, 1.8], [87.31, 1, 1.26, 1.5, 1.89], [98, 1, 1.26, 1.5, 1.68]];
const SLOT = 0.5, SLOTS_PER_CHORD = 16;

export class GardenAudio {
  constructor() {
    this.ctx = null;
    this.vol = { music: 0.5, sfx: 0.6 };
    this.night = 0;
    this.lastPluck = 0;
  }

  /** Must be called from a user gesture (browser autoplay policy). */
  start() {
    if (this.ctx) return this.ctx.resume();
    const ctx = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    this.musicBus = gain(this.vol.music, ctx.destination);
    this.sfxBus = gain(this.vol.sfx, ctx.destination);

    // feedback delay = cheap sense of space for the bells
    this.echo = ctx.createDelay(1);
    this.echo.delayTime.value = 0.42;
    const fb = gain(0.42, this.echo);
    this.echo.connect(fb);
    this.echo.connect(this.musicBus);
    this.pad = ctx.createBiquadFilter();
    this.pad.type = 'lowpass';
    this.pad.frequency.value = 900;
    this.pad.connect(this.musicBus);

    // looping noise feeds wind and rain
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    const noise = (type, freq) => {
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = gain(0, this.sfxBus);
      src.buffer = buf; src.loop = true;
      f.type = type; f.frequency.value = freq; f.Q.value = 0.6;
      src.connect(f); f.connect(g); src.start();
      return { f, g };
    };
    this.wind = noise('bandpass', 420);
    this.rain = noise('highpass', 2200);
    this.fall = noise('lowpass', 1100);

    this.next = ctx.currentTime + 0.3;
    this.slot = 0;
    this.note = 4;
    // shortcut: setInterval scheduler pauses in background tabs, which is what we want for a toy
    setInterval(() => this.schedule(), 200);
  }

  setVolume(kind, v) {
    this.vol[kind] = v;
    if (this.ctx) (kind === 'music' ? this.musicBus : this.sfxBus).gain.setTargetAtTime(v, this.ctx.currentTime, 0.1);
  }

  /** Called every frame with the environment so ambience follows the weather. fallWidth: total waterfall width; rain: rain intensity in effect (0 = none). */
  update(env, night, fallWidth = 0, rain = 0) {
    if (!this.ctx) return;
    this.night = night;
    const t = this.ctx.currentTime;
    this.wind.g.gain.setTargetAtTime(0.012 + env.wind * 0.05, t, 0.5);
    this.wind.f.frequency.setTargetAtTime(320 + env.wind * 380, t, 0.5);
    this.rain.g.gain.setTargetAtTime((0.03 + 0.09 * rain) * Math.min(1, rain * 10), t, 0.8);
    this.fall.g.gain.setTargetAtTime(Math.min(0.08, fallWidth * 0.02), t, 0.6);
  }

  tone(freq, t, dur, vol, type, dest, attack = 0.012) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + 0.05);
  }

  schedule() {
    const ctx = this.ctx;
    if (ctx.state !== 'running') return;
    if (this.next < ctx.currentTime) this.next = ctx.currentTime + 0.1; // tab was asleep
    while (this.next < ctx.currentTime + 0.5) {
      const t = this.next, s = this.slot++;
      if (s % SLOTS_PER_CHORD === 0) { // slow pad chord, overlapping the previous one
        const [root, ...ratios] = CHORDS[(s / SLOTS_PER_CHORD) % CHORDS.length];
        for (const r of ratios) {
          this.tone(root * r, t, 11, 0.03, 'sine', this.pad, 3.5);
          this.tone(root * r * 2.005, t, 11, 0.008, 'triangle', this.pad, 4);
        }
      }
      if (Math.random() < (this.night > 0.5 ? 0.16 : 0.3)) { // sparse bell melody, random walk on the scale
        this.note = Math.max(0, Math.min(PENTA.length - 1, this.note + ((Math.random() * 5) | 0) - 2));
        const f = PENTA[this.note] * (this.night > 0.5 ? 0.5 : 1);
        this.tone(f, t, 2.6, 0.045, 'sine', this.musicBus);
        this.tone(f, t, 2.6, 0.03, 'sine', this.echo);
        this.tone(f * 2, t, 1.2, 0.008, 'sine', this.echo);
      }
      if (this.night > 0.6 && Math.random() < 0.2) { // crickets
        for (let i = 0; i < 3; i++) this.tone(4300 + Math.random() * 300, t + i * 0.07, 0.05, 0.006, 'sine', this.sfxBus, 0.005);
      }
      this.next += SLOT;
    }
  }

  /** A roll of thunder `delay` seconds from now: low-passed noise with a first clap, a second roll and a long tail. */
  thunder(delay, vol) {
    if (!this.ctx || vol <= 0) return;
    const ctx = this.ctx, t = ctx.currentTime + delay, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noiseBuf; src.loop = true; src.playbackRate.value = 0.4;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(260, t);
    f.frequency.exponentialRampToValueAtTime(70, t + 3);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.08);
    g.gain.exponentialRampToValueAtTime(vol * 0.35, t + 0.5);
    g.gain.linearRampToValueAtTime(vol * 0.6, t + 0.9);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 4);
    src.connect(f); f.connect(g); g.connect(this.sfxBus);
    src.start(t, Math.random()); src.stop(t + 4.1);
  }

  // ---- brush sounds ---------------------------------------------------------
  pluck(semitones = 0, dur = 0.4, vol = 0.06) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastPluck < 0.06) return;
    this.lastPluck = now;
    const f = PENTA[(Math.random() * PENTA.length) | 0] * Math.pow(2, semitones / 12);
    this.tone(f, now, dur, vol, 'sine', this.sfxBus);
  }
  chime() {
    if (!this.ctx) return;
    [0, 4, 7, 12].forEach((st, i) => this.tone(523.25 * Math.pow(2, st / 12), this.ctx.currentTime + i * 0.08, 1.4, 0.07, 'sine', this.sfxBus));
  }
  whoosh() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(300, now);
    o.frequency.exponentialRampToValueAtTime(135, now + 0.18);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    o.connect(g); g.connect(this.sfxBus);
    o.start(now); o.stop(now + 0.2);
  }
}

/** The game's one audio engine. */
export const audio = new GardenAudio();

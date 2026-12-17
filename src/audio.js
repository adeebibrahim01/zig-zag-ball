// All sound is synthesised with Web Audio. There are no audio files.

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

// Four-bar loop. Each entry: root note and the third above it.
const BARS = [
  { root: 50, third: 3 },
  { root: 46, third: 4 },
  { root: 53, third: 4 },
  { root: 48, third: 4 },
];
const ARP = [0, 7, 12, -1, 19, 12, -1, 7]; // -1 means "the third, one octave up"

export class Sound {
  constructor() {
    this.ctx = null;
    this.sfxOn = true;
    this.musicOn = true;
    this.hostEnabled = true; // YouTube's own audio switch
    this.paused = false;
    this.timer = 0;
    this.step = 0;
    this.nextTime = 0;
    this.zone = 0;
  }

  // Must be called from a user gesture.
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch (e) {
        return;
      }
      const c = this.ctx;
      this.master = c.createGain();
      this.master.connect(c.destination);
      this.sfxBus = c.createGain();
      this.sfxBus.connect(this.master);
      this.musicBus = c.createGain();
      this.musicBus.connect(this.master);
      const len = Math.floor(c.sampleRate * 0.08);
      this.noise = c.createBuffer(1, len, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.applyGains();
    }
    if (!this.paused && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    this.startMusic();
  }

  applyGains() {
    if (!this.ctx) return;
    this.master.gain.value = this.hostEnabled ? 1 : 0;
    this.sfxBus.gain.value = this.sfxOn ? 0.5 : 0;
    this.musicBus.gain.value = this.musicOn ? 0.22 : 0;
  }

  setHostEnabled(on) {
    this.hostEnabled = !!on;
    this.applyGains();
  }

  setSfx(on) {
    this.sfxOn = !!on;
    this.applyGains();
  }

  setMusic(on) {
    this.musicOn = !!on;
    this.applyGains();
    if (on) this.startMusic();
    else this.stopMusic();
  }

  setZone(z) {
    this.zone = z;
  }

  pause() {
    this.paused = true;
    this.stopMusic();
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }

  resume() {
    this.paused = false;
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    this.startMusic();
  }

  tone(bus, freq, dur, type, vol, slideTo, when) {
    const c = this.ctx;
    const t0 = when !== undefined ? when : c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(bus);
    o.start(t0);
    o.stop(t0 + dur + 0.03);
  }

  hat(when, vol) {
    const c = this.ctx;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 6500;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
    s.connect(f);
    f.connect(g);
    g.connect(this.musicBus);
    s.start(when);
  }

  sfxReady() {
    return this.ctx && this.sfxOn && this.hostEnabled && !this.paused;
  }

  turn() {
    if (!this.sfxReady()) return;
    this.tone(this.sfxBus, 520, 0.07, 'triangle', 0.5, 680);
  }

  perfect(streak) {
    if (!this.sfxReady()) return;
    const n = 76 + Math.min(streak, 8) * 2;
    const t = this.ctx.currentTime;
    this.tone(this.sfxBus, midi(n), 0.14, 'sine', 0.55, 0, t);
    this.tone(this.sfxBus, midi(n + 7), 0.2, 'sine', 0.4, 0, t + 0.06);
  }

  gem() {
    if (!this.sfxReady()) return;
    const t = this.ctx.currentTime;
    this.tone(this.sfxBus, 1320, 0.09, 'square', 0.16, 0, t);
    this.tone(this.sfxBus, 1980, 0.16, 'square', 0.14, 0, t + 0.06);
  }

  hop() {
    if (!this.sfxReady()) return;
    this.tone(this.sfxBus, 260, 0.26, 'sine', 0.55, 780);
  }

  fall() {
    if (!this.sfxReady()) return;
    this.tone(this.sfxBus, 420, 0.7, 'sawtooth', 0.3, 55);
  }

  zoneUp() {
    if (!this.sfxReady()) return;
    const t = this.ctx.currentTime;
    [72, 76, 79, 84].forEach((n, i) => this.tone(this.sfxBus, midi(n), 0.22, 'triangle', 0.4, 0, t + i * 0.09));
  }

  click() {
    if (!this.sfxReady()) return;
    this.tone(this.sfxBus, 700, 0.05, 'triangle', 0.35, 500);
  }

  unlockJingle() {
    if (!this.sfxReady()) return;
    const t = this.ctx.currentTime;
    [79, 84, 88, 91].forEach((n, i) => this.tone(this.sfxBus, midi(n), 0.25, 'sine', 0.45, 0, t + i * 0.08));
  }

  deny() {
    if (!this.sfxReady()) return;
    this.tone(this.sfxBus, 180, 0.14, 'square', 0.2, 140);
  }

  startMusic() {
    if (!this.ctx || this.timer || !this.musicOn || this.paused) return;
    this.nextTime = this.ctx.currentTime + 0.08;
    this.timer = window.setInterval(() => this.schedule(), 110);
  }

  stopMusic() {
    if (this.timer) {
      window.clearInterval(this.timer);
      this.timer = 0;
    }
  }

  schedule() {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    if (this.nextTime < c.currentTime) this.nextTime = c.currentTime + 0.05;
    const stepDur = 0.27 - this.zone * 0.02;
    while (this.nextTime < c.currentTime + 0.35) {
      const s = this.step % 8;
      const bar = BARS[Math.floor(this.step / 8) % BARS.length];
      const t = this.nextTime;
      const a = ARP[s];
      const note = bar.root + 12 + (a < 0 ? bar.third + 12 : a);
      this.tone(this.musicBus, midi(note), stepDur * 1.6, 'triangle', 0.32, 0, t);
      if (s === 0 || s === 3 || s === 6) {
        this.tone(this.musicBus, midi(bar.root - 12), stepDur * 2.2, 'sine', 0.8, 0, t);
      }
      if (s % 2 === 1 && this.zone > 0) this.hat(t, 0.12);
      if (s === 0) this.tone(this.musicBus, midi(bar.root + 24 + 7), stepDur * 6, 'sine', 0.1, 0, t);
      this.nextTime += stepDur;
      this.step++;
    }
  }
}

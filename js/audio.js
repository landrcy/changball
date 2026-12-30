// Procedural Web Audio Synthesizer for Changball — zero external files, instant iOS unlock
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone(freq, endFreq, dur, type = 'triangle', vol = 0.16, delay = 0) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  _noise(dur, vol = 0.12, highpass = 800, delay = 0) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = highpass;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filt);
    filt.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
  }

  flipper() {
    this._tone(160, 75, 0.06, 'triangle', 0.18);
    this._noise(0.035, 0.1, 1400);
  }

  plungerLaunch(power = 1) {
    this._tone(140, 420 + power * 200, 0.16, 'sawtooth', 0.12);
    this._noise(0.09, 0.09, 1200);
  }

  bumper(combo = 1) {
    const scale = [330, 392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    const base = scale[Math.min(scale.length - 1, Math.max(0, combo - 1))];
    this._tone(base, base * 1.45, 0.13, 'triangle', 0.22);
    this._tone(base * 2, base * 1.5, 0.08, 'sine', 0.1);
  }

  slingshot() {
    this._tone(240, 520, 0.09, 'square', 0.1);
    this._tone(180, 90, 0.08, 'triangle', 0.16);
  }

  spinner(speed = 1) {
    const f = 700 + Math.min(900, speed * 55);
    this._tone(f, f * 1.15, 0.035, 'triangle', 0.09);
  }

  ramp() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this._tone(n, n * 1.04, 0.14, 'triangle', 0.16, i * 0.055));
  }

  kickoutCatch() {
    this._tone(320, 180, 0.12, 'sine', 0.16);
    this._tone(420, 580, 0.14, 'triangle', 0.12, 0.12);
  }

  kickoutFire() {
    this._tone(220, 880, 0.18, 'sawtooth', 0.15);
    this._noise(0.11, 0.14, 900);
  }

  bomb() {
    this._tone(130, 34, 0.3, 'sawtooth', 0.24);
    this._noise(0.24, 0.22, 420);
  }

  zap() {
    this._tone(1280, 460, 0.09, 'sawtooth', 0.12);
    this._tone(880, 1640, 0.07, 'square', 0.08, 0.03);
  }

  split() {
    this._tone(440, 880, 0.1, 'triangle', 0.16);
    this._tone(587, 1174, 0.12, 'triangle', 0.14, 0.05);
  }

  ballSave() {
    this._tone(392, 523.25, 0.12, 'triangle', 0.18);
    this._tone(523.25, 783.99, 0.18, 'triangle', 0.18, 0.08);
  }

  levelUp() {
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    chord.forEach((n, i) => this._tone(n, n, 0.24, 'triangle', 0.18, i * 0.065));
  }

  drain() {
    this._tone(320, 95, 0.34, 'triangle', 0.18);
  }

  click() {
    this._tone(580, 740, 0.05, 'triangle', 0.12);
  }
}

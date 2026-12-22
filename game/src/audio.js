// Tiny WebAudio synth: engine hum, pickups, boosts, spins, countdown beeps.
// No audio files, no network. Created lazily on the first user gesture.
export class SoundBank {
  constructor() { this.ctx = null; this.muted = false; this.engine = null; }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
      osc.type = 'sawtooth'; osc.frequency.value = 60; gain.gain.value = 0;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 520;
      osc.connect(filter).connect(gain).connect(this.ctx.destination);
      osc.start();
      this.engine = { osc, gain };
    } catch { this.ctx = null; }
  }
  setEngine(speedRatio, racing) {
    if (!this.engine) return;
    const t = this.ctx.currentTime;
    this.engine.osc.frequency.setTargetAtTime(55 + speedRatio * 165, t, 0.06);
    this.engine.gain.gain.setTargetAtTime(this.muted || !racing ? 0 : 0.028 + speedRatio * 0.03, t, 0.09);
  }
  tone(freq, dur = 0.14, type = 'square', vol = 0.07, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }
  beep(final) { this.tone(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.09); }
  pickup() { this.tone(660, 0.1, 'square', 0.06); this.tone(990, 0.14, 'square', 0.06, null, 0.08); }
  boost() { this.tone(220, 0.45, 'sawtooth', 0.07, 920); }
  spin() { this.tone(720, 0.55, 'triangle', 0.09, 130); }
  thud() { this.tone(95, 0.16, 'sine', 0.12, 45); }
  shield() { this.tone(520, 0.3, 'sine', 0.08, 1040); }
  zap() { this.tone(1400, 0.3, 'sawtooth', 0.06, 180); }
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.34, 'square', 0.07, null, i * 0.15)); }
  toggleMute() { this.muted = !this.muted; return this.muted; }
}

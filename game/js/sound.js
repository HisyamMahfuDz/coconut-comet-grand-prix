'use strict';
/* Tiny WebAudio synth: every noise in the game is an oscillator or a
   filtered noise burst built here — no audio files, no network. */
(function () {
  let ctx = null, master = null, engineOsc = null, engineGain = null;
  let muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth';
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    engineOsc.connect(lp); lp.connect(engineGain); engineGain.connect(master);
    engineOsc.start();
    return true;
  }
  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!ctx) return;
    const t0 = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol || 0.16, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function noise(dur, vol, freq, delay) {
    if (!ctx) return;
    const t0 = ctx.currentTime + (delay || 0);
    const len = Math.max(1, (ctx.sampleRate * dur) | 0);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 1200;
    const g = ctx.createGain(); g.gain.value = vol || 0.2;
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0);
  }

  window.SFX = {
    ensure,
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    engine(speed01, on) {
      if (!ctx || !engineOsc) return;
      engineOsc.frequency.value = 70 + speed01 * 240;
      engineGain.gain.value = on ? 0.035 + speed01 * 0.05 : 0;
    },
    count(final) { tone(final ? 880 : 440, final ? 0.5 : 0.22, 'square', 0.2); },
    pickup() { tone(660, 0.09, 'square', 0.14); tone(990, 0.14, 'square', 0.14, null, 0.08); },
    boost() { noise(0.45, 0.3, 700); tone(220, 0.45, 'sawtooth', 0.12, 880); },
    drift() { noise(0.3, 0.16, 2400); },
    spin() { tone(900, 0.7, 'triangle', 0.2, 180); },
    zap() { tone(1600, 0.25, 'sawtooth', 0.16, 200); noise(0.2, 0.22, 3400); },
    shield() { tone(520, 0.3, 'sine', 0.2, 1040); },
    banana() { tone(300, 0.18, 'square', 0.14, 520); },
    bump() { noise(0.12, 0.25, 300); },
    lap(final) {
      const notes = final ? [659, 784, 988, 1319] : [659, 988];
      notes.forEach((n, i) => tone(n, 0.22, 'square', 0.16, null, i * 0.13));
    },
    fanfare() {
      [523, 659, 784, 1047, 784, 1047].forEach((n, i) =>
        tone(n, 0.34, 'square', 0.17, null, i * 0.16));
    },
  };
})();

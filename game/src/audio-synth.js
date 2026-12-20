// Monsoon Atlas — synthesized audio: engine, wind, rain, radio beeps,
// success chords and a gentle marimba-ish menu motif. No audio files.
'use strict';

const AtlasAudio = {
  ctx: null, engineOsc: null, engineGain: null, windGain: null, muted: false, motifTimer: 0,

  ensureStarted: function () {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
    this.engineOsc.connect(engineFilter).connect(this.engineGain).connect(ctx.destination);
    this.engineOsc.start();
    // Wind: looped filtered noise buffer.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer; noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 700; windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    noise.connect(windFilter).connect(this.windGain).connect(ctx.destination);
    noise.start();
  },

  updateFlight: function (plane, weather, dt) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = 42 + plane.throttle * 130 + plane.speed * 0.35;
    this.engineOsc.frequency.setTargetAtTime(plane.frame.kind === 'jet' ? rpm * 2.6 : rpm, t, 0.08);
    this.engineGain.gain.setTargetAtTime(this.muted ? 0 : 0.015 + plane.throttle * 0.05, t, 0.1);
    this.windGain.gain.setTargetAtTime(this.muted ? 0 : clamp(plane.speed / 900 + weather.rain * 0.03 + weather.storm * 0.05, 0, 0.16), t, 0.15);
    this.motifTimer -= dt;
  },

  blip: function (freq, dur, type, vol) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type || 'sine'; osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol || 0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.18));
    osc.connect(gain).connect(ctx.destination);
    osc.start(t); osc.stop(t + (dur || 0.18) + 0.02);
  },

  radioBeep: function () { this.blip(1180, 0.09, 'square', 0.03); },
  objectiveChime: function () { const s = this; [660, 880, 1320].forEach(function (f, i) { setTimeout(function () { s.blip(f, 0.22, 'sine', 0.07); }, i * 90); }); },
  warningBuzz: function () { this.blip(196, 0.28, 'square', 0.05); },
  touchdownThump: function () { this.blip(74, 0.3, 'sine', 0.16); },
  crashNoise: function () { this.blip(52, 0.7, 'sawtooth', 0.18); this.blip(38, 0.9, 'square', 0.12); },
  shutterClick: function () { this.blip(2400, 0.05, 'square', 0.06); },
  crateWhistle: function () {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1500, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.55);
    gain.gain.setValueAtTime(0.045, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t); osc.stop(t + 0.65);
  },
  menuMotif: function () {
    if (!this.ctx || this.muted || this.motifTimer > 0) return;
    this.motifTimer = 7;
    const s = this, notes = [392, 494, 587, 494, 659, 587];
    notes.forEach(function (f, i) { setTimeout(function () { s.blip(f, 0.5, 'triangle', 0.035); }, i * 340); });
  },
  toggleMute: function () { this.muted = !this.muted; return this.muted; },
};

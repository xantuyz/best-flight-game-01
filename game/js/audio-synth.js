'use strict';
/* Audio synth: engine drone, wind rush, ring chime, landing thud and stall
   alarm, all generated with WebAudio — no sound files, no network. */
window.SW = window.SW || {};

SW.AudioSynth = class AudioSynth {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
    this.alarmTimer = 0;
  }
  /* Browsers require a user gesture before audio may start. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(ctx.destination);

    // Engine: two detuned oscillators through a low-pass filter.
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 62;
    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineOsc2.frequency.value = 31;
    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.55;
    this.engineOsc.connect(this.engineFilter);
    this.engineOsc2.connect(osc2Gain);
    osc2Gain.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    this.engineOsc2.start();

    // Wind: looping filtered noise whose volume follows airspeed.
    const noiseLength = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, noiseLength, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < noiseLength; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;
      data[i] = last * 1.8;
    }
    this.noiseBuffer = buffer;
    const windSource = ctx.createBufferSource();
    windSource.buffer = buffer;
    windSource.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 760;
    windFilter.Q.value = 0.55;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    windSource.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    windSource.start();
  }
  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.55;
    return this.muted;
  }
  toggleMute() { return this.setMuted(!this.muted); }
  /* Continuous engine and wind levels from the flight state. */
  update(state, dt) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = state.engineOn ? 0.22 + state.throttle * 0.78 : 0;
    this.engineOsc.frequency.setTargetAtTime(52 + rpm * 118, t, 0.08);
    this.engineOsc2.frequency.setTargetAtTime(26 + rpm * 59, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(300 + rpm * 950, t, 0.1);
    this.engineGain.gain.setTargetAtTime(state.engineOn ? 0.045 + rpm * 0.11 : 0, t, 0.12);
    const wind = SW.clamp((state.speed - 16) / 76, 0, 1) * 0.16 +
      (state.stalled ? 0.05 : 0);
    this.windGain.gain.setTargetAtTime(wind, t, 0.15);
    this.alarmTimer -= dt;
    if (state.stalled && this.alarmTimer <= 0) {
      this.alarmTimer = 0.85;
      this.blip(880, 0.16, 0.10, 'square');
    }
  }
  blip(frequency, seconds, volume, type, delay) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }
  ringChime() {
    this.blip(1046, 0.22, 0.14, 'sine');
    this.blip(1568, 0.34, 0.12, 'sine', 0.09);
  }
  depotChime() {
    this.blip(659, 0.18, 0.12, 'triangle');
    this.blip(988, 0.28, 0.12, 'triangle', 0.11);
  }
  touchdownThud(hard) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = hard ? 240 : 380;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(hard ? 0.4 : 0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start();
    source.stop(ctx.currentTime + 0.4);
  }
  crashNoise() {
    this.touchdownThud(true);
    this.blip(74, 0.7, 0.25, 'sawtooth');
  }
  click() { this.blip(720, 0.07, 0.07, 'triangle'); }
};

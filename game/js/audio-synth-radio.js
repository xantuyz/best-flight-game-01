'use strict';
/* Synthesised audio: engine + wind + rain noise, ring chime, stall alarm, radio blip, landing thud. No audio files. */
SW.createAudioSynthRadio = function createAudioEngineWindRainChime() {
  let ctx = null, master = null, engineOsc = null, engineGain = null, windGain = null, rainGain = null;
  const audio = { muted: false, started: false };
  function noiseBuffer() {
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }
  audio.start = function startAudioOnFirstGesture() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = audio.muted ? 0 : 0.5; master.connect(ctx.destination);
      engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 55;
      const engineFilter = ctx.createBiquadFilter(); engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420;
      engineGain = ctx.createGain(); engineGain.gain.value = 0.0;
      engineOsc.connect(engineFilter); engineFilter.connect(engineGain); engineGain.connect(master);
      engineOsc.start();
      const mkNoise = (freq, type) => {
        const src = ctx.createBufferSource(); src.buffer = noiseBuffer(); src.loop = true;
        const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
        const g = ctx.createGain(); g.gain.value = 0;
        src.connect(f); f.connect(g); g.connect(master); src.start();
        return g;
      };
      windGain = mkNoise(900, 'bandpass');
      rainGain = mkNoise(3200, 'highpass');
      audio.started = true;
    } catch (err) { ctx = null; }
  };
  audio.update = function updateEngineWindRain(s, theme) {
    if (!ctx) return;
    const t = ctx.currentTime;
    engineOsc.frequency.setTargetAtTime(48 + s.rpm * 95, t, 0.08);
    engineGain.gain.setTargetAtTime(0.015 + s.rpm * 0.075, t, 0.1);
    windGain.gain.setTargetAtTime(Math.min(0.16, s.speed / 620), t, 0.15);
    rainGain.gain.setTargetAtTime(theme.rain ? 0.085 : 0, t, 0.3);
  };
  function tone(freq, dur, type, vol, when) {
    if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + (when || 0);
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  audio.ringChime = () => { tone(880, 0.22, 'sine', 0.18); tone(1318, 0.34, 'sine', 0.16, 0.09); };
  audio.radioBlip = () => { tone(1240, 0.07, 'square', 0.05); tone(930, 0.07, 'square', 0.05, 0.09); };
  audio.stallAlarm = () => tone(1560, 0.16, 'square', 0.07);
  audio.thud = hard => tone(hard ? 62 : 88, 0.32, 'sine', 0.30);
  audio.splash = () => { tone(240, 0.4, 'triangle', 0.14); tone(160, 0.5, 'triangle', 0.12, 0.1); };
  audio.fanfare = () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, 'triangle', 0.17, i * 0.13));
  audio.toggleMute = function toggleMute() {
    audio.muted = !audio.muted;
    if (master) master.gain.value = audio.muted ? 0 : 0.5;
    return audio.muted;
  };
  return audio;
};

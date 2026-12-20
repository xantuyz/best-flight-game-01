'use strict';
/* Weather and light: dawn/day/golden/storm rain + lightning/aurora night/sunset palettes, fog, sun. */
SW.weatherThemesStormAuroraSunset = {
  dawn:   { skyTop: [0.20, 0.42, 0.72], skyMid: [0.98, 0.62, 0.42], skyLow: [1.0, 0.82, 0.58],
            fog: [0.96, 0.72, 0.55], fogNear: 900, fogFar: 5200, sun: [0.55, 0.28, -0.79],
            sunCol: [1.0, 0.72, 0.45], sea: [0.05, 0.42, 0.50], ambient: 0.52, aurora: 0, rain: 0, night: 0 },
  day:    { skyTop: [0.16, 0.45, 0.85], skyMid: [0.45, 0.72, 0.95], skyLow: [0.82, 0.92, 0.98],
            fog: [0.72, 0.85, 0.94], fogNear: 1100, fogFar: 6000, sun: [0.45, 0.75, -0.48],
            sunCol: [1.0, 0.97, 0.90], sea: [0.04, 0.45, 0.55], ambient: 0.62, aurora: 0, rain: 0, night: 0 },
  golden: { skyTop: [0.16, 0.34, 0.68], skyMid: [0.96, 0.55, 0.34], skyLow: [1.0, 0.78, 0.50],
            fog: [0.94, 0.66, 0.48], fogNear: 850, fogFar: 5000, sun: [-0.72, 0.24, -0.65],
            sunCol: [1.0, 0.66, 0.38], sea: [0.04, 0.40, 0.50], ambient: 0.50, aurora: 0, rain: 0, night: 0 },
  storm:  { skyTop: [0.08, 0.12, 0.20], skyMid: [0.20, 0.27, 0.38], skyLow: [0.38, 0.45, 0.52],
            fog: [0.34, 0.42, 0.50], fogNear: 350, fogFar: 3000, sun: [0.3, 0.6, -0.4],
            sunCol: [0.75, 0.82, 0.90], sea: [0.05, 0.28, 0.36], ambient: 0.55, aurora: 0, rain: 1, night: 0.25 },
  aurora: { skyTop: [0.015, 0.03, 0.10], skyMid: [0.03, 0.10, 0.22], skyLow: [0.10, 0.22, 0.34],
            fog: [0.05, 0.12, 0.22], fogNear: 700, fogFar: 4600, sun: [-0.4, 0.55, -0.72],
            sunCol: [0.65, 0.78, 1.0], sea: [0.02, 0.14, 0.24], ambient: 0.42, aurora: 1, rain: 0, night: 1 },
  sunset: { skyTop: [0.24, 0.22, 0.55], skyMid: [0.98, 0.42, 0.30], skyLow: [1.0, 0.66, 0.36],
            fog: [0.92, 0.55, 0.42], fogNear: 800, fogFar: 4800, sun: [-0.85, 0.10, -0.35],
            sunCol: [1.0, 0.55, 0.30], sea: [0.06, 0.32, 0.46], ambient: 0.48, aurora: 0, rain: 0, night: 0.1 }
};
SW.lightningFlashStorm = function lightningFlashAt(time) {
  const cycle = time % 7.3;
  return cycle < 0.09 || (cycle > 0.16 && cycle < 0.22) ? 0.85 : 0;
};
SW.windReadoutCrosswindGust = function windReadoutKnots(s) {
  const spd = Math.round(Math.sqrt(s.windX * s.windX + s.windZ * s.windZ) * 1.94);
  const dir = Math.round((SW.deg(Math.atan2(s.windX, -s.windZ)) + 360) % 360);
  return { spd, dir };
};

// Monsoon Atlas — archipelago generation: island heightfield, volcano,
// canyon, harbour towns, trees, storm cells, thermals and fire sites.
// Terrain is an analytic function, so physics and rendering always agree.
'use strict';

// Island seeds: centre, radius, peak height. Strips sit on these shoulders.
const ISLAND_SEEDS = [
  [-3600,-3200,1500,120],[-1500,-4300,1100,70],[300,-3600,1500,430],
  [2600,-4200,1300,110],[4600,-2600,1200,150],[-4900,-1200,1400,130],
  [-2600,-1400,1000,60],[-300,-1500,1700,240],[1900,-1700,1300,170],
  [4200,-500,1000,150],[-4100,900,1600,110],[-1700,600,1050,55],
  [600,300,1500,260],[5000,1900,1200,90],[-3300,3300,1400,100],
  [-600,2900,1500,300],[2400,3600,1400,120],[800,4700,1100,80],
  [-5200,2600,1000,90],[5200,-4300,1000,100],
];

function islandHeight(x, z) {
  let h = -26; // sea floor
  for (let i = 0; i < ISLAND_SEEDS.length; i++) {
    const s = ISLAND_SEEDS[i];
    const dx = x - s[0], dz = z - s[1];
    const d2 = (dx * dx + dz * dz) / (s[2] * s[2]);
    if (d2 < 4) h += s[3] * Math.exp(-d2 * 1.65);
  }
  // Rolling detail so slopes are not billiard-smooth.
  h += 14 * Math.sin(x * 0.0016 + z * 0.0009) * Math.cos(z * 0.0013 - x * 0.0007);
  h += 6 * Math.sin(x * 0.006 + 1.7) * Math.sin(z * 0.005 - 0.6);
  // Canyon carved through the central massif: a winding low corridor.
  const canyonCentre = -300 + 520 * Math.sin(z * 0.00085);
  const canyonDist = Math.abs(x - canyonCentre);
  if (z > -2600 && z < 900 && canyonDist < 980) {
    // Raised shoulders either side make the corridor read as a canyon.
    const shoulder = Math.exp(-Math.pow((canyonDist - 560) / 300, 2));
    h += shoulder * 130;
    if (canyonDist < 380) {
      const carve = Math.cos(canyonDist / 380 * Math.PI * 0.5);
      h = lerp(h, 30 + 10 * Math.sin(z * 0.004), carve * carve * 0.94);
    }
  }
  // Volcano crater dip near Volcano Rim.
  const vdx = x - 300, vdz = z + 3850;
  const vd = Math.hypot(vdx, vdz);
  if (vd < 520) h -= 95 * Math.cos(vd / 520 * Math.PI * 0.5);
  return h;
}

// Ground height used by physics: island field flattened near every strip
// (and the carrier deck raised out of the sea), so landings are fair.
function groundHeight(x, z) {
  let h = islandHeight(x, z);
  for (let i = 0; i < AIRSTRIPS.length; i++) {
    const s = AIRSTRIPS[i];
    const d = Math.hypot(x - s.x, z - s.z);
    const flatR = s.len * 0.85 + 130;
    if (d < flatR) {
      const t = clamp((d - s.len * 0.55) / (flatR - s.len * 0.55), 0, 1);
      h = lerp(s.elev, h, t * t * (3 - 2 * t));
    }
  }
  return h;
}

function isOverWater(x, z) { return groundHeight(x, z) < 1.5; }

// Nearest strip within radius, for landing grading and radio calls.
function nearestStrip(x, z, maxDist) {
  let best = null, bestD = maxDist;
  for (let i = 0; i < AIRSTRIPS.length; i++) {
    const s = AIRSTRIPS[i];
    const d = Math.hypot(x - s.x, z - s.z);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best ? { strip: best, dist: bestD } : null;
}

// Runway frame: centre, unit along-track and across-track vectors.
function runwayFrame(strip) {
  const a = strip.hdg * Math.PI / 180;
  return {
    cx: strip.x, cz: strip.z, elev: strip.elev,
    alongX: Math.sin(a), alongZ: -Math.cos(a),
    acrossX: Math.cos(a), acrossZ: Math.sin(a),
    halfLen: strip.len / 2, halfWid: strip.kind === 'deck' ? 17 : 21,
  };
}
function runwayLocal(strip, x, z) {
  const f = runwayFrame(strip);
  const dx = x - f.cx, dz = z - f.cz;
  return {
    along: dx * f.alongX + dz * f.alongZ,
    across: dx * f.acrossX + dz * f.acrossZ,
    frame: f,
  };
}
function onRunway(strip, x, z, slack) {
  const l = runwayLocal(strip, x, z);
  return Math.abs(l.along) <= l.frame.halfLen + (slack || 0) &&
         Math.abs(l.across) <= l.frame.halfWid + (slack || 0);
}

// Deterministic scatter: towns, trees, rocks, lighthouse and harbour cranes
// are placed once from a seed, never from Math.random, so every run and
// every screenshot of a pose shows the same archipelago.
function buildScatter(seed) {
  const items = [];
  let state = seed >>> 0;
  function rnd() { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; }
  for (let i = 0; i < 2600; i++) {
    const x = (rnd() - 0.5) * WORLD_SIZE;
    const z = (rnd() - 0.5) * WORLD_SIZE;
    const h = groundHeight(x, z);
    if (h < 4 || h > 240) continue;
    if (nearestStrip(x, z, 300)) continue;
    items.push({ kind: rnd() < 0.82 ? 'tree' : 'rock', x, z, y: h, s: 7 + rnd() * 13, hue: rnd() });
  }
  for (let i = 0; i < AIRSTRIPS.length; i++) {
    const s = AIRSTRIPS[i];
    if (!s.town) continue;
    for (let b = 0; b < 46; b++) {
      const ang = rnd() * Math.PI * 2;
      const rad = 190 + rnd() * 520;
      const x = s.x + Math.cos(ang) * rad;
      const z = s.z + Math.sin(ang) * rad;
      const h = groundHeight(x, z);
      if (h < 3) continue;
      items.push({ kind: 'house', x, z, y: h, s: 12 + rnd() * 16, tall: 10 + rnd() * 34, hue: rnd() });
    }
    items.push({ kind: 'tower', x: s.x + 90, z: s.z + 70, y: s.elev, s: 16, tall: 42, hue: 0.5 });
    items.push({ kind: 'crane', x: s.x - 260, z: s.z + 180, y: Math.max(4, groundHeight(s.x - 260, s.z + 180)), s: 30, tall: 46, hue: 0.2 });
  }
  items.push({ kind: 'lighthouse', x: -2050, z: -2050, y: Math.max(6, groundHeight(-2050, -2050)), s: 14, tall: 58, hue: 0 });
  items.push({ kind: 'lighthouse', x: 3650, z: 2650, y: Math.max(6, groundHeight(3650, 2650)), s: 14, tall: 52, hue: 0 });
  return items;
}

// Thermals: rising-air columns over sunlit ridges, marked by cumulus.
const THERMALS = [
  { x:-600, z:2500, r:340, lift:7.5 }, { x:600, z:-200, r:380, lift:8.5 },
  { x:1900, z:-2100, r:320, lift:7 }, { x:-2600, z:300, r:300, lift:6.5 },
  { x:4200, z:-900, r:300, lift:6 }, { x:-4100, z:300, r:340, lift:7 },
  { x:2400, z:3100, r:330, lift:7.2 }, { x:-900, z:-3200, r:310, lift:6.8 },
];
function thermalLiftAt(x, y, z) {
  let lift = 0;
  for (let i = 0; i < THERMALS.length; i++) {
    const t = THERMALS[i];
    const d = Math.hypot(x - t.x, z - t.z);
    if (d < t.r && y < 1500) lift = Math.max(lift, t.lift * (1 - d / t.r));
  }
  return lift;
}

// A storm cell drifts across the map; inside it, turbulence and rain.
function makeStormCell(seed) {
  return { x: -4200 + (seed % 5) * 900, z: -2600 + (seed % 3) * 1400, r: 1150, vx: 7.5, vz: 4.2, spin: 0 };
}
function stepStormCell(cell, dt) {
  cell.x += cell.vx * dt; cell.z += cell.vz * dt; cell.spin += dt * 0.25;
  if (cell.x > 5600) cell.vx = -Math.abs(cell.vx);
  if (cell.x < -5600) cell.vx = Math.abs(cell.vx);
  if (cell.z > 5200) cell.vz = -Math.abs(cell.vz);
  if (cell.z < -5200) cell.vz = Math.abs(cell.vz);
}
function stormFactorAt(cell, x, z) {
  const d = Math.hypot(x - cell.x, z - cell.z);
  return clamp(1 - d / cell.r, 0, 1);
}

// Fire sites for firefighting contracts, on forested slopes.
const FIRE_SITES = [
  { x: 1500, z: -2300 }, { x: -3400, z: 1700 }, { x: 900, z: 1100 }, { x: 4700, z: -1900 },
];

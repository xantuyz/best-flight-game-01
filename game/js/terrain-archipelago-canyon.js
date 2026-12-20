'use strict';
/* Volcanic archipelago heightfield: 3 island runways, canyon slalom channel, harbour isles, collision height. */
window.SW = window.SW || {};
SW.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
SW.lerp = (a, b, t) => a + (b - a) * t;
SW.smooth = t => { t = SW.clamp(t, 0, 1); return t * t * (3 - 2 * t); };
SW.wrapAngle = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
SW.deg = r => r * 180 / Math.PI;
SW.runwaysThreeIslandStrips = [
  { name: 'Port Sable', x: 0, z: 1100, elev: 14, heading: 0, length: 560, width: 38 },
  { name: 'Eastfield', x: 1650, z: -250, elev: 20, heading: Math.PI / 2, length: 500, width: 38 },
  { name: 'Northlight', x: -1500, z: -1250, elev: 26, heading: 0.35, length: 480, width: 36 }
];
SW.islandsVolcanoHarbourCanyon = [
  { x: 0, z: 1150, r: 780, amp: 58 }, { x: -750, z: -650, r: 1050, amp: 82 },
  { x: 1650, z: -250, r: 720, amp: 62 }, { x: -1500, z: -1250, r: 680, amp: 70 },
  { x: 850, z: 650, r: 520, amp: 48 }, { x: -1150, z: 450, r: 560, amp: 54 },
  { x: 350, z: -1550, r: 760, amp: 64 }, { x: 2100, z: 900, r: 600, amp: 46 },
  { x: -2100, z: -350, r: 640, amp: 54 }, { x: 650, z: -1050, r: 1250, amp: 78 }
];
function hashNoiseArchipelago(ix, iz) {
  let n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
function valueNoiseTerrain(x, z, scale) {
  const gx = x / scale, gz = z / scale, ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = SW.smooth(gx - ix), fz = SW.smooth(gz - iz);
  return SW.lerp(SW.lerp(hashNoiseArchipelago(ix, iz), hashNoiseArchipelago(ix + 1, iz), fx),
    SW.lerp(hashNoiseArchipelago(ix, iz + 1), hashNoiseArchipelago(ix + 1, iz + 1), fx), fz);
}
SW.canyonCentreZ = x => -1050 + 210 * Math.sin(x / 520) + 70 * Math.sin(x / 173);
SW.terrainHeightCollision = function terrainHeightVolcanoCanyonRunways(x, z) {
  let h = -24;
  for (const isle of SW.islandsVolcanoHarbourCanyon) {
    const dx = x - isle.x, dz = z - isle.z;
    h += isle.amp * Math.exp(-(dx * dx + dz * dz) / (isle.r * isle.r));
  }
  const dvx = x + 750, dvz = z + 650, dv = Math.sqrt(dvx * dvx + dvz * dvz);
  if (dv < 820) h += 305 * Math.pow(1 - dv / 820, 1.35);
  if (dv < 130) h -= 55 * (1 - dv / 130); /* crater bowl */
  /* Canyon: raised mesa with a carved winding slalom channel. */
  if (x > -350 && x < 1650) {
    const edge = SW.smooth((x + 350) / 260) * SW.smooth((1650 - x) / 260);
    const dzc = Math.abs(z - SW.canyonCentreZ(x));
    h += edge * 94 * Math.exp(-Math.pow((z + 1050) / 560, 2));
    h -= edge * 94 * Math.exp(-Math.pow(dzc / 105, 2));
  }
  const rough = (valueNoiseTerrain(x, z, 260) - 0.5) * 30 + (valueNoiseTerrain(x, z, 74) - 0.5) * 10;
  h += rough * SW.clamp((h + 10) / 90, 0, 1);
  for (const rw of SW.runwaysThreeIslandStrips) {
    const dx = x - rw.x, dz = z - rw.z;
    const along = dx * Math.sin(rw.heading) - dz * Math.cos(rw.heading);
    const side = dx * Math.cos(rw.heading) + dz * Math.sin(rw.heading);
    const da = Math.max(0, Math.abs(along) - rw.length / 2), ds = Math.max(0, Math.abs(side) - rw.width / 2);
    const d = Math.sqrt(da * da + ds * ds);
    if (d < 190) h = SW.lerp(rw.elev, h, SW.smooth(d / 190));
  }
  return h;
};
SW.terrainColourByHeightSlope = function terrainColourSandGrassForestRockSnow(x, z, h) {
  const e = 14, slope = Math.min(1, Math.abs(SW.terrainHeightCollision(x + e, z) - h) / 22 +
    Math.abs(SW.terrainHeightCollision(x, z + e) - h) / 22);
  const n = valueNoiseTerrain(x, z, 90);
  let c;
  if (h < 2) c = [0.76, 0.68, 0.45];
  else if (h < 26) c = [0.32, 0.58, 0.30];
  else if (h < 120) c = [0.16 + n * 0.10, 0.44 + n * 0.12, 0.24];
  else if (h < 250) c = [0.38, 0.42, 0.30];
  else if (h < 360) c = [0.45, 0.38, 0.34];
  else c = [0.92, 0.90, 0.86];
  if (slope > 0.45 && h > 8) c = SW.lerp3(c, [0.55, 0.36, 0.26], Math.min(1, (slope - 0.45) * 1.7));
  const canyonWarm = Math.exp(-Math.pow((z - SW.canyonCentreZ(x)) / 260, 2));
  if (x > -350 && x < 1650 && h > 25) c = SW.lerp3(c, [0.78, 0.42, 0.24], canyonWarm * 0.55);
  return c;
};
SW.lerp3 = (a, b, t) => [SW.lerp(a[0], b[0], t), SW.lerp(a[1], b[1], t), SW.lerp(a[2], b[2], t)];
SW.nearestRunwayLandingCheck = function nearestRunwayCentrelineAlignment(x, z) {
  let best = null;
  for (const rw of SW.runwaysThreeIslandStrips) {
    const dx = x - rw.x, dz = z - rw.z;
    const along = dx * Math.sin(rw.heading) - dz * Math.cos(rw.heading);
    const side = dx * Math.cos(rw.heading) + dz * Math.sin(rw.heading);
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (!best || dist < best.dist) best = { rw, along, side, dist,
      onStrip: Math.abs(along) <= rw.length / 2 && Math.abs(side) <= rw.width / 2 + 4 };
  }
  return best;
};

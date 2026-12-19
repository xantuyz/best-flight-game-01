'use strict';
/* World props: lighthouse, harbour houses, windmills, boats, lit runways
   with PAPI lights, fuel depots, trees and golden-hour clouds. */
window.SW = window.SW || {};

SW.FUEL_DEPOTS = [
  { name: 'River Depot', x: 250, z: -250 },
  { name: 'North Depot', x: -250, z: -1180 },
];
SW.WINDMILLS = [
  { x: -620, z: 980 }, { x: 1420, z: -260 }, { x: 90, z: 1020 },
];

function hash01(n) {
  let x = Math.imul(n | 0, 2654435761);
  x ^= x >>> 15;
  return ((x >>> 0) % 10000) / 10000;
}

function addRunwayStrip(m, runway) {
  const y = runway.elevation + 0.35;
  const yaw = -runway.heading;
  m.box(runway.x, y, runway.z, runway.width, 0.7, runway.length, [0.16, 0.17, 0.20], { yaw });
  m.box(runway.x, y + 0.42, runway.z, runway.width + 7, 0.25, runway.length + 16,
    [0.55, 0.50, 0.42], { yaw }); // gravel apron edge under the strip
  const h = SW.rad(runway.heading);
  const fx = Math.sin(h), fz = -Math.cos(h);
  const rx = Math.cos(h), rz = Math.sin(h);
  // Centreline dashes and threshold piano keys.
  for (let d = -runway.length / 2 + 34; d < runway.length / 2 - 20; d += 44) {
    m.box(runway.x + fx * d, y + 0.45, runway.z + fz * d, 1.6, 0.18, 20,
      [0.98, 0.96, 0.90], { yaw, emissive: 0.25 });
  }
  for (const end of [-1, 1]) {
    for (let i = -2; i <= 2; i++) {
      const along = end * (runway.length / 2 - 14);
      m.box(runway.x + fx * along + rx * i * 7.5, y + 0.45,
        runway.z + fz * along + rz * i * 7.5, 3.4, 0.18, 22,
        [0.98, 0.96, 0.90], { yaw, emissive: 0.25 });
    }
  }
  // Edge lights: warm lamps down both sides, green threshold, red far end.
  for (let d = -runway.length / 2; d <= runway.length / 2; d += 52) {
    for (const side of [-1, 1]) {
      m.box(runway.x + fx * d + rx * side * (runway.width / 2 + 2.4), y + 1.1,
        runway.z + fz * d + rz * side * (runway.width / 2 + 2.4), 1.1, 1.6, 1.1,
        [1.0, 0.82, 0.45], { emissive: 1 });
    }
  }
  // PAPI glidepath lights beside the near threshold: two white, two red.
  const papiAlong = -runway.length / 2 + 95;
  const papiColours = [[1, 1, 1], [1, 1, 1], [1, 0.12, 0.08], [1, 0.12, 0.08]];
  papiColours.forEach((colour, i) => {
    m.box(runway.x + fx * papiAlong + rx * (-runway.width / 2 - 9 - i * 4.5), y + 1.5,
      runway.z + fz * papiAlong + rz * (-runway.width / 2 - 9 - i * 4.5), 2.2, 2.0, 2.2,
      colour, { emissive: 1 });
  });
  // Small terminal hut and windsock pole at midfield.
  const hutX = runway.x + rx * (runway.width / 2 + 26), hutZ = runway.z + rz * (runway.width / 2 + 26);
  const hutY = SW.terrainHeight(hutX, hutZ);
  m.box(hutX, hutY + 4, hutZ, 20, 8, 13, SW.PALETTE.CREAM, { yaw });
  m.box(hutX, hutY + 9.4, hutZ, 22, 3.2, 15, SW.PALETTE.CORAL, { yaw });
  m.box(hutX, hutY + 4.6, hutZ, 20.4, 2.2, 13.4, SW.PALETTE.GLASS, { yaw, emissive: 0.35 });
}

function addLighthouse(m) {
  const x = 320, z = 1180;
  const base = SW.terrainHeight(x, z);
  const stripes = [[0.97, 0.95, 0.90], SW.PALETTE.CORAL, [0.97, 0.95, 0.90],
    SW.PALETTE.CORAL, [0.97, 0.95, 0.90]];
  stripes.forEach((colour, i) => {
    m.cylinder(x, base + 7 + i * 13, z, 8.5 - i * 0.9, 13, colour, { sides: 14 });
  });
  m.cylinder(x, base + 74, z, 5.6, 7, SW.PALETTE.DARK, { sides: 12 });
  m.box(x, base + 74, z, 6.4, 4.6, 6.4, [1.0, 0.88, 0.45], { emissive: 1 });
  m.cone(x, base + 82, z, 7.2, 8, SW.PALETTE.CORAL, { sides: 12 });
  m.box(x + 24, base + 4, z + 10, 18, 8, 13, SW.PALETTE.CREAM, { yaw: 24 });
  m.box(x + 24, base + 9.4, z + 10, 20, 3.4, 15, SW.PALETTE.TEAL, { yaw: 24 });
}

function addHarbour(m, centreX, centreZ, count, seed) {
  for (let i = 0; i < count; i++) {
    const angle = hash01(seed + i * 17) * Math.PI * 2;
    const dist = 130 + hash01(seed + i * 31) * 330;
    const x = centreX + Math.cos(angle) * dist;
    const z = centreZ + Math.sin(angle) * dist;
    const ground = SW.terrainHeight(x, z);
    if (ground < 4 || ground > 70) continue;
    if (SW.RUNWAYS.some((r) => SW.runwayFrame(r, x, z).dist < 95)) continue;
    const w = 13 + hash01(seed + i * 7) * 12;
    const hgt = 8 + hash01(seed + i * 11) * 9;
    const walls = [[0.98, 0.93, 0.82], [0.96, 0.85, 0.68], [0.82, 0.92, 0.90]][i % 3];
    const roof = [SW.PALETTE.CORAL, SW.PALETTE.TEAL, [0.85, 0.45, 0.30]][i % 3];
    const yaw = hash01(seed + i * 13) * 180;
    m.box(x, ground + hgt / 2 - 1.2, z, w, hgt, w * 0.8, walls, { yaw });
    m.box(x, ground + hgt + 0.9, z, w + 1.6, 3.6, w * 0.8 + 1.6, roof, { yaw });
    m.box(x, ground + hgt * 0.52, z, w + 0.35, 1.5, w * 0.8 + 0.35,
      [1.0, 0.85, 0.5], { yaw, emissive: 0.45 }); // lit windows band
  }
}

function addTrees(m) {
  let planted = 0;
  for (let i = 0; i < 2600 && planted < 720; i++) {
    const x = (hash01(i * 3 + 101) * 2 - 1) * 3000;
    const z = (hash01(i * 5 + 707) * 2 - 1) * 3000;
    const ground = SW.terrainHeight(x, z);
    if (ground < 6 || ground > 105) continue;
    if (SW.RUNWAYS.some((r) => SW.runwayFrame(r, x, z).dist < 80)) continue;
    const size = 7 + hash01(i * 7) * 8;
    m.box(x, ground + size * 0.22, z, 1.1, size * 0.45, 1.1, [0.42, 0.30, 0.20]);
    const green = [0.14 + hash01(i) * 0.1, 0.46 + hash01(i * 2) * 0.16, 0.26];
    m.cone(x, ground + size * 0.72, z, size * 0.42, size * 1.15, green, { sides: 7 });
    planted++;
  }
}

function addBoats(m) {
  const boats = [[-420, 1080, 30], [620, 760, -50], [1500, 180, 75],
    [-1250, -240, 10], [420, -980, 140], [-300, 1750, -25]];
  for (const [x, z, yaw] of boats) {
    m.box(x, 1.6, z, 7, 3.2, 26, SW.PALETTE.CORAL, { yaw });
    m.box(x, 4.6, z, 5.4, 3.4, 10, SW.PALETTE.CREAM, { yaw });
    m.box(x, 11, z, 0.5, 15, 0.5, SW.PALETTE.DARK, { yaw });
    m.box(x + 2.6, 11.5, z, 0.3, 12, 8.5, [0.99, 0.97, 0.92], { yaw, emissive: 0.12 });
  }
}

function addFuelDepot(m, depot) {
  const ground = Math.max(SW.terrainHeight(depot.x, depot.z), 3);
  depot.y = ground;
  m.cylinder(depot.x, ground + 6, depot.z, 11, 12, [0.95, 0.62, 0.22], { sides: 16 });
  m.cylinder(depot.x, ground + 13, depot.z, 11.6, 2, SW.PALETTE.CORAL, { sides: 16 });
  m.box(depot.x, ground + 19, depot.z, 15, 5, 1.2, [1.0, 0.82, 0.35], { emissive: 0.7 });
  m.box(depot.x - 7, ground + 8, depot.z, 1.2, 16, 1.2, SW.PALETTE.DARK);
  m.box(depot.x + 7, ground + 8, depot.z, 1.2, 16, 1.2, SW.PALETTE.DARK);
}

function addWindmillTowers(m) {
  for (const mill of SW.WINDMILLS) {
    const ground = SW.terrainHeight(mill.x, mill.z);
    mill.y = ground;
    m.cylinder(mill.x, ground + 17, mill.z, 4.6, 34, SW.PALETTE.CREAM,
      { sides: 10, rTop: 2.6 });
    m.cone(mill.x, ground + 38, mill.z, 5.4, 8, SW.PALETTE.CORAL, { sides: 10 });
  }
}

/* One static mesh for every prop that never moves. */
SW.buildWorldProps = function buildWorldProps() {
  const m = new SW.MeshBuilder();
  for (const runway of SW.RUNWAYS) addRunwayStrip(m, runway);
  addLighthouse(m);
  addHarbour(m, -950, 650, 42, 1234);
  addHarbour(m, 1150, -520, 30, 9876);
  addHarbour(m, 980, 1350, 20, 5555);
  addTrees(m);
  addBoats(m);
  for (const depot of SW.FUEL_DEPOTS) addFuelDepot(m, depot);
  addWindmillTowers(m);
  // Volcano summit glow: a small emissive crater cap.
  const craterY = SW.terrainHeight(-1420, 180);
  m.cylinder(-1420, craterY + 2, 180, 42, 5, [1.0, 0.45, 0.16],
    { sides: 18, emissive: 0.9 });
  return m.build();
};

/* Windmill rotor: four sails, spun slowly by the main loop. */
SW.buildWindmillRotor = function buildWindmillRotor() {
  const m = new SW.MeshBuilder();
  for (let i = 0; i < 4; i++) {
    const angle = i * 90 + 18;
    const rad = SW.rad(angle);
    m.box(Math.cos(rad) * 10.5, Math.sin(rad) * 10.5, 0, 3.6, 19, 0.5,
      [0.99, 0.96, 0.90], { roll: angle - 90, emissive: 0.08 });
  }
  m.cylinder(0, 0, 0, 2.2, 2.4, SW.PALETTE.CORAL, { sides: 10 });
  return m.build();
};

/* Flat-bottomed golden clouds, drawn translucent. */
SW.buildClouds = function buildClouds() {
  const m = new SW.MeshBuilder();
  for (let i = 0; i < 42; i++) {
    const x = (hash01(i * 19 + 3) * 2 - 1) * 3200;
    const z = (hash01(i * 23 + 9) * 2 - 1) * 3200;
    const y = 300 + hash01(i * 29) * 190;
    const puffs = 5 + Math.floor(hash01(i * 31) * 4);
    for (let p = 0; p < puffs; p++) {
      const w = 70 + hash01(i * 37 + p) * 120;
      m.box(x + (p - puffs / 2) * 52, y + hash01(i + p * 7) * 30, z + (hash01(i * 41 + p) - 0.5) * 80,
        w, 20 + hash01(i * 43 + p) * 26, w * 0.62, [1.0, 0.90, 0.82], { emissive: 0.28 });
    }
  }
  return m.build();
};

/* Volcano smoke column: soft puffs rebuilt each frame with rising offsets. */
SW.buildSmoke = function buildSmoke(time) {
  const m = new SW.MeshBuilder();
  const craterY = SW.terrainHeight(-1420, 180);
  for (let i = 0; i < 9; i++) {
    const phase = (time * 0.045 + i / 9) % 1;
    const size = 26 + phase * 95;
    m.box(-1420 + phase * 190, craterY + 26 + phase * 230, 180 - phase * 60,
      size, size * 0.55, size * 0.8, [0.92, 0.88, 0.86], { emissive: 0.1 });
  }
  return m.build();
};

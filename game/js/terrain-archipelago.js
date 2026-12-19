'use strict';
/* Terrain archipelago: seeded heightfield islands, volcano, runways and the
   collision height every other system trusts (one source of truth). */
window.SW = window.SW || {};

SW.WORLD_HALF = 3400;              // metres from origin to the edge of the chart
SW.SEA_LEVEL = 0;

const ISLANDS = [
  { name: 'Sable Port', x: -950, z: 650, radius: 980, height: 95 },
  { name: 'Volcano', x: -1420, z: 180, radius: 560, height: 300, volcano: true },
  { name: 'Eastfield', x: 1150, z: -520, radius: 720, height: 62 },
  { name: 'Lighthouse Isle', x: 320, z: 1180, radius: 430, height: 78 },
  { name: 'North Ridge', x: -250, z: -1350, radius: 820, height: 150 },
  { name: 'South Cay', x: 980, z: 1350, radius: 520, height: 66 },
  { name: 'West Holm', x: -1850, z: -700, radius: 620, height: 115 },
  { name: 'River Isle', x: 250, z: -250, radius: 560, height: 88 },
];

/* Runways are flat graded strips; heading is degrees clockwise from north. */
SW.RUNWAYS = [
  { name: 'Sable Port', x: -950, z: 650, heading: 90, length: 600, width: 48, elevation: 24 },
  { name: 'Eastfield', x: 1150, z: -520, heading: 90, length: 560, width: 46, elevation: 20 },
  { name: 'South Cay', x: 980, z: 1350, heading: 35, length: 430, width: 40, elevation: 16 },
];

function seededHash(ix, iz) {
  let n = (ix * 374761393 + iz * 668265263) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function valueNoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = seededHash(ix, iz), b = seededHash(ix + 1, iz);
  const c = seededHash(ix, iz + 1), d = seededHash(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}
function fbm(x, z) {
  return valueNoise(x, z) * 0.55 + valueNoise(x * 2.13 + 7, z * 2.13 + 3) * 0.3 +
    valueNoise(x * 4.7 + 13, z * 4.7 + 9) * 0.15;
}
function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}
SW.smoothstep = smoothstep;
SW.clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
SW.lerp = (a, b, t) => a + (b - a) * t;
SW.deg = (rad) => rad * 180 / Math.PI;
SW.rad = (deg) => deg * Math.PI / 180;

/* Distance from a point to a runway centreline segment, plus along-track offset. */
SW.runwayFrame = function runwayFrame(runway, x, z) {
  const h = SW.rad(runway.heading);
  const fx = Math.sin(h), fz = -Math.cos(h);       // along runway
  const rx = Math.cos(h), rz = Math.sin(h);        // right of runway
  const dx = x - runway.x, dz = z - runway.z;
  const along = dx * fx + dz * fz;
  const lateral = dx * rx + dz * rz;
  const clampedAlong = SW.clamp(along, -runway.length / 2, runway.length / 2);
  const dist = Math.hypot(along - clampedAlong, lateral);
  return { along, lateral, dist };
};

function islandHeight(x, z) {
  let height = -26; // seabed
  for (const island of ISLANDS) {
    const dx = x - island.x, dz = z - island.z;
    const d = Math.hypot(dx, dz) / island.radius;
    if (d > 1.6) continue;
    let shape;
    if (island.volcano) {
      shape = Math.pow(Math.max(0, 1 - d), 1.35);
      const crater = Math.exp(-Math.pow(d / 0.16, 2)) * 0.32; // dipped summit
      shape = Math.max(0, shape - crater);
    } else {
      shape = Math.pow(Math.max(0, 1 - d * d), 1.25);
    }
    const rugged = 0.72 + fbm(x * 0.0016 + island.x * 0.01, z * 0.0016) * 0.62;
    height = Math.max(height, -14 + island.height * shape * rugged);
  }
  // River valley carved through River Isle so sortie 2 has a low road home.
  const riverDist = Math.abs(z - (-250 + Math.sin(x * 0.0022) * 130));
  const riverMask = smoothstep(700, 150, Math.hypot(x - 250, z + 250)) *
    smoothstep(150, 40, riverDist);
  if (height > 4) height = SW.lerp(height, 5, riverMask * 0.85);
  return height;
}

/* The one height function: rendering, collision and landing all read this. */
SW.terrainHeight = function terrainHeight(x, z) {
  let height = islandHeight(x, z);
  for (const runway of SW.RUNWAYS) {
    const frame = SW.runwayFrame(runway, x, z);
    const blend = smoothstep(runway.width * 2.6, runway.width * 0.62, frame.dist);
    if (blend > 0) height = SW.lerp(height, runway.elevation, blend);
  }
  return height;
};

SW.isOverWater = function isOverWater(x, z) {
  return SW.terrainHeight(x, z) < 1.2;
};

/* Vertex colour by height and slope: sand, grass, dry scrub, forest, rock, summit. */
function terrainColour(x, z, height, slope) {
  const patch = fbm(x * 0.0035 + 31, z * 0.0035 + 17);
  const jitter = 0.80 + patch * 0.42;
  let rgb;
  if (height < 1.5) rgb = [0.93, 0.80, 0.55];                    // pale sand
  else if (height < 14) rgb = [0.45, 0.72, 0.34];                // shore grass
  else if (height < 55) rgb = patch > 0.58 ? [0.52, 0.66, 0.28] : [0.28, 0.60, 0.30]; // fields and meadow
  else if (height < 110) rgb = [0.22, 0.50, 0.30];               // forest
  else if (height < 185) rgb = [0.48, 0.44, 0.38];               // volcanic rock
  else rgb = [0.62, 0.58, 0.55];                                 // ash summit
  if (slope > 0.85 && height > 8) rgb = [0.52, 0.47, 0.42];      // steep cliff face
  const riverDist = Math.abs(z - (-250 + Math.sin(x * 0.0022) * 130));
  if (height > 2 && height < 12 && riverDist < 55 &&
      Math.hypot(x - 250, z + 250) < 650) rgb = [0.16, 0.62, 0.66]; // river ribbon
  return [rgb[0] * jitter, rgb[1] * jitter, rgb[2] * jitter];
}

/* Build the static terrain mesh once: positions, colours, triangle indices. */
SW.buildTerrainMesh = function buildTerrainMesh(segments) {
  const size = SW.WORLD_HALF * 2;
  const step = size / segments;
  const positions = [], colours = [], indices = [];
  for (let j = 0; j <= segments; j++) {
    for (let i = 0; i <= segments; i++) {
      const x = -SW.WORLD_HALF + i * step;
      const z = -SW.WORLD_HALF + j * step;
      const h = SW.terrainHeight(x, z);
      const slope = Math.abs(SW.terrainHeight(x + step, z) - h) / step +
        Math.abs(SW.terrainHeight(x, z + step) - h) / step;
      const shade = SW.clamp(1.06 - slope * 0.35, 0.62, 1.08);
      const c = terrainColour(x, z, h, slope);
      positions.push(x, h, z);
      colours.push(c[0] * shade, c[1] * shade, c[2] * shade, 0);
    }
  }
  for (let j = 0; j < segments; j++) {
    for (let i = 0; i < segments; i++) {
      const a = j * (segments + 1) + i, b = a + 1;
      const c = a + segments + 1, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  return { positions, colours, indices };
};

/* Sea mesh with a gentle two-tone swell baked into vertex colours. */
SW.buildSeaMesh = function buildSeaMesh(segments) {
  const size = 15000, step = size / segments;
  const positions = [], colours = [], indices = [];
  for (let j = 0; j <= segments; j++) {
    for (let i = 0; i <= segments; i++) {
      const x = -size / 2 + i * step, z = -size / 2 + j * step;
      const sparkle = fbm(x * 0.004, z * 0.004);
      positions.push(x, SW.SEA_LEVEL, z);
      colours.push(0.03 + sparkle * 0.10, 0.42 + sparkle * 0.22, 0.52 + sparkle * 0.20, 0);
    }
  }
  for (let j = 0; j < segments; j++) {
    for (let i = 0; i < segments; i++) {
      const a = j * (segments + 1) + i, b = a + 1;
      const c = a + segments + 1, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  return { positions, colours, indices };
};

SW.ISLANDS = ISLANDS;

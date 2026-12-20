'use strict';
/* World props: 3 lit runways with PAPI, striped lighthouses, windmills, harbour houses, boats, pine forest, clouds. */
SW.windmillPositionsSpinningBlades = [
  { x: 420, z: 820 }, { x: -520, z: 760 }, { x: 1280, z: 120 }, { x: -1180, z: -820 }, { x: 900, z: -1380 }
];
SW.buildRunwayLightsPapiThreshold = function buildRunwayPapiEdgeLights(b, rw) {
  const basis = SW.basisFromHeadingPitchRoll(rw.heading, 0, 0);
  const C = [rw.x, rw.elev + 0.35, rw.z];
  const at = (x, y, z) => b.xform(C, basis, [x, y, z]);
  b.box(C, [rw.width, 0.7, rw.length], [0.16, 0.17, 0.20], basis, 0.02);
  b.box(at(0, 0.42, 0), [rw.width - 3, 0.12, rw.length - 8], [0.23, 0.24, 0.27], basis, 0.02);
  for (let d = -rw.length / 2 + 34; d < rw.length / 2 - 20; d += 46)
    b.box(at(0, 0.55, d), [1.5, 0.14, 20], [0.96, 0.95, 0.88], basis, 0.35);
  for (const end of [-1, 1]) for (let i = -2; i <= 2; i++)
    b.box(at(i * 6.2, 0.55, end * (rw.length / 2 - 18)), [3.2, 0.14, 26], [0.96, 0.95, 0.88], basis, 0.35);
  for (let d = -rw.length / 2; d <= rw.length / 2; d += 68) for (const side of [-1, 1])
    b.sphereGlow(at(side * (rw.width / 2 + 2.5), 1.1, d), 0.85, [1.0, 0.82, 0.40], 1.35);
  for (let i = 0; i < 4; i++) {
    const col = i < 2 ? [1, 1, 1] : [1, 0.14, 0.10];
    b.box(at(-rw.width / 2 - 9 - i * 4.4, 1.5, -rw.length / 2 + 95), [3.4, 2.2, 1.2], col, basis, 1.5);
  }
  b.box(at(rw.width / 2 + 26, 7, 40), [26, 14, 18], [0.92, 0.86, 0.74], basis, 0.05);
  b.cone(at(rw.width / 2 + 26, 17.5, 40), 17, 8, [1.0, 0.38, 0.26], 4, 0.08);
  b.box(at(rw.width / 2 + 26, 20, 40), [1.2, 7, 1.2], [0.2, 0.2, 0.24], basis, 0);
  b.sphereGlow(at(rw.width / 2 + 26, 24, 40), 1.1, [0.2, 1, 0.45], 1.4);
};
SW.buildLighthouseStripedBeam = function buildLighthouseRedWhiteStripes(b, x, z) {
  const ground = Math.max(4, SW.terrainHeightCollision(x, z));
  for (let i = 0; i < 5; i++)
    b.cylinder([x, ground + 7 + i * 13, z], 7.5 - i * 0.8, 13,
      i % 2 ? [0.96, 0.94, 0.90] : [0.92, 0.24, 0.18], 14, 0.10);
  b.cylinder([x, ground + 76, z], 5.2, 8, [0.12, 0.16, 0.22], 12, 0.1);
  b.sphereGlow([x, ground + 76, z], 3.6, [1.0, 0.88, 0.45], 1.8);
  b.cone([x, ground + 86, z], 6.5, 9, [0.85, 0.20, 0.16], 12, 0.1);
  return ground + 76;
};
SW.buildHarbourHousesBoatsPines = function buildHarbourCoralRoofsBoatsForest(b) {
  const clusters = [{ x: 190, z: 1010, n: 16 }, { x: -980, z: 560, n: 12 },
    { x: 1420, z: -60, n: 12 }, { x: -1320, z: -1080, n: 10 }, { x: 760, z: 760, n: 9 }];
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const cl of clusters) for (let i = 0; i < cl.n; i++) {
    const x = cl.x + (rnd() - 0.5) * 300, z = cl.z + (rnd() - 0.5) * 300;
    const h = SW.terrainHeightCollision(x, z);
    if (h < 3 || h > 90) continue;
    const w = 16 + rnd() * 16, d = 14 + rnd() * 14, ht = 10 + rnd() * 9;
    const wall = [[0.96, 0.90, 0.78], [0.85, 0.88, 0.90], [0.98, 0.82, 0.66]][i % 3];
    const basis = SW.basisFromHeadingPitchRoll(rnd() * Math.PI, 0, 0);
    b.box([x, h + ht / 2, z], [w, ht, d], wall, basis, 0.04);
    b.cone([x, h + ht + 5, z], Math.max(w, d) * 0.72, 10, [1.0, 0.38, 0.26], 4, 0.07);
    b.box([x, h + ht * 0.55, z], [w * 0.5, ht * 0.4, d + 0.6], [1.0, 0.80, 0.38], basis, 0.55);
  }
  const boats = [[300, 1420], [-420, 1500], [1180, -620], [-1720, -820], [520, -1780]];
  for (const [x, z] of boats) {
    const basis = SW.basisFromHeadingPitchRoll(x * 0.01, 0, 0);
    b.taperedBox([x, 2.5, z], [4, 3], [7, 3.4], 34, [0.92, 0.88, 0.80], basis, 0.05);
    b.box([x, 8, z], [9, 7, 12], [0.05, 0.55, 0.58], basis, 0.06);
    b.box([x, 17, z], [0.8, 18, 0.8], [0.35, 0.25, 0.18], basis, 0);
    b.box([x + 4, 16, z], [0.4, 15, 9], [0.98, 0.96, 0.90], basis, 0.12);
  }
  for (let i = 0; i < 270; i++) {
    const x = (rnd() - 0.5) * 6200, z = (rnd() - 0.5) * 6200;
    const h = SW.terrainHeightCollision(x, z);
    if (h < 6 || h > 150) continue;
    if (SW.nearestRunwayLandingCheck(x, z).dist < 260) continue;
    const s = 0.8 + rnd() * 0.9;
    b.cylinder([x, h + 4 * s, z], 1.1 * s, 8 * s, [0.36, 0.24, 0.16], 6, 0);
    b.cone([x, h + 15 * s, z], 7 * s, 22 * s, [0.08, 0.38, 0.22], 8, 0.02);
    b.cone([x, h + 24 * s, z], 4.6 * s, 16 * s, [0.12, 0.48, 0.26], 8, 0.02);
  }
  for (const wm of SW.windmillPositionsSpinningBlades) {
    const h = Math.max(6, SW.terrainHeightCollision(wm.x, wm.z));
    wm.y = h + 52;
    b.cylinder([wm.x, h + 26, wm.z], 3.2, 52, [0.94, 0.92, 0.88], 10, 0.05);
    b.box([wm.x, h + 54, wm.z], [9, 8, 12], [1.0, 0.38, 0.26], null, 0.08);
  }
};
SW.buildCloudsVolcanoSmoke = function buildCloudPuffsSmokePlume(b, time, night) {
  const cacheKey = (night > 0.5 ? 'n' : 'd') + Math.floor(time / 3);
  if (!SW._cloudCache || SW._cloudCache.key !== cacheKey) {
    const cb = new SW.MeshBuilderVertexColour();
    const col = night > 0.5 ? [0.13, 0.22, 0.38] : [1.0, 0.94, 0.88];
    const clouds = [[-900, 560, -1400], [600, 620, -900], [1500, 540, 500], [-1600, 600, 300],
      [100, 660, 1700], [2200, 580, -1200], [-2300, 620, -1100], [900, 700, 1500]];
    clouds.forEach(([x, y, z], i) => {
      const drift = ((time * 6 + i * 173) % 700) - 350;
      for (let k = 0; k < 4; k++)
        cb.sphereGlow([x + drift + (k - 1.5) * 62, y + Math.sin(k * 2.1) * 9, z + (k % 2) * 36],
          54 - Math.abs(k - 1.5) * 10, col, night > 0.5 ? 0.20 : 0.22);
    });
    SW._cloudCache = { key: cacheKey, data: cb.data };
  }
  for (const v of SW._cloudCache.data) b.data.push(v);
  for (let i = 0; i < 7; i++) {
    const t = (time * 0.05 + i / 7) % 1;
    b.sphereGlow([-750 + t * 190, 455 + t * 150, -650 - t * 60], 22 + t * 46,
      [0.82, 0.80, 0.80], 0.06);
  }
};
SW.buildWorldPropsStatic = function buildWorldPropsRunwaysLighthousesHarbour(b) {
  for (const rw of SW.runwaysThreeIslandStrips) SW.buildRunwayLightsPapiThreshold(b, rw);
  SW.lighthouseTops = [SW.buildLighthouseStripedBeam(b, 560, 1420),
    SW.buildLighthouseStripedBeam(b, -1960, -980), SW.buildLighthouseStripedBeam(b, 2050, 260)];
  SW.lighthouseXZ = [[560, 1420], [-1960, -980], [2050, 260]];
  SW.buildHarbourHousesBoatsPines(b);
};
SW.buildDynamicWorldGlows = function buildDynamicWindmillBladesBeamsDepots(b, game, time) {
  for (const wm of SW.windmillPositionsSpinningBlades) {
    for (let i = 0; i < 3; i++) {
      const a = time * 1.4 + i * Math.PI * 2 / 3;
      const basis = SW.basisFromHeadingPitchRoll(0.6, 0, a);
      b.box(b.xform([wm.x, wm.y, wm.z], basis, [0, 17, -8]), [3.2, 34, 0.7],
        [0.97, 0.95, 0.90], basis, 0.10);
    }
    b.sphereGlow([wm.x, wm.y, wm.z - 8], 2.4, [1.0, 0.38, 0.26], 0.3);
  }
  if (SW.lighthouseXZ) SW.lighthouseXZ.forEach(([x, z], i) => {
    const a = time * 0.45 + i * 2.1, top = SW.lighthouseTops[i];
    const tip = [x + Math.sin(a) * 330, top - 26, z - Math.cos(a) * 330];
    b.tri([x, top, z], tip, [tip[0], tip[1] - 16, tip[2]], [1.0, 0.88, 0.45], 0.55);
  });
  const m = game.mission;
  if (m.depots) for (const d of m.depots) {
    b.ringGlow([d.x, d.y, d.z], game.state.heading, 26, [0.1, 0.95, 0.85], 0.9);
    b.sphereGlow([d.x, d.y, d.z], 3, [0.1, 0.95, 0.85], 1.4);
  }
  if (m.cargoTarget && !game.cargoDropped) {
    const t = m.cargoTarget, gy = Math.max(2, SW.terrainHeightCollision(t.x, t.z));
    for (const r of [18, 38, 62]) {
      const seg = 36;
      for (let i = 0; i < seg; i++) {
        const a1 = i / seg * Math.PI * 2, a2 = (i + 1) / seg * Math.PI * 2;
        b.quad([t.x + Math.cos(a1) * r, gy + 2, t.z + Math.sin(a1) * r],
          [t.x + Math.cos(a2) * r, gy + 2, t.z + Math.sin(a2) * r],
          [t.x + Math.cos(a2) * (r + 5), gy + 2, t.z + Math.sin(a2) * (r + 5)],
          [t.x + Math.cos(a1) * (r + 5), gy + 2, t.z + Math.sin(a1) * (r + 5)],
          [1.0, 0.38, 0.26], 0.8);
      }
    }
    b.cylinder([t.x, gy + 26, t.z], 1.2, 52, [1.0, 0.85, 0.4], 8, 0.9);
  }
};

'use strict';
/* Sablewing amphibian aircraft: cream/teal/coral airframe, spinning prop, floats, flap + gear, nav lights, goose escort. */
SW.buildAircraftSablewingAmphibian = function buildAircraftPropFlapGearLights(b, s, time) {
  const basis = SW.basisFromHeadingPitchRoll(s.heading, s.pitch, s.roll);
  const C = [s.x, s.y, s.z];
  const at = (x, y, z) => b.xform(C, basis, [x, y, z]);
  const cream = [0.98, 0.90, 0.74], teal = [0.05, 0.55, 0.58], coral = [1.0, 0.38, 0.26],
    dark = [0.10, 0.16, 0.22], glass = [0.08, 0.25, 0.38];
  b.taperedBox(at(0, 0, 0), [1.15, 1.25], [0.42, 0.55], 13.5, cream, basis, 0.06);
  b.taperedBox(at(0, 0.55, -4.6), [0.95, 0.75], [1.05, 0.95], 3.6, glass, basis, 0.25);
  b.box(at(0, -0.55, -1.2), [2.5, 0.55, 6.5], teal, basis, 0.05); /* cheatline belly */
  b.box(at(0, 1.55, -0.6), [19.5, 0.38, 3.1], cream, basis, 0.06); /* high wing, readable silhouette */
  b.box(at(-8.6, 1.55, -0.6), [2.6, 0.44, 3.2], coral, basis, 0.18);
  b.box(at(8.6, 1.55, -0.6), [2.6, 0.44, 3.2], coral, basis, 0.18);
  const flapDrop = s.flap * 0.55;
  b.box(at(-4.4, 1.35 - flapDrop, 1.35), [7.6, 0.22, 1.15], teal, basis, 0.05);
  b.box(at(4.4, 1.35 - flapDrop, 1.35), [7.6, 0.22, 1.15], teal, basis, 0.05);
  b.box(at(-3.4, 0.75, -0.6), [0.35, 1.7, 0.35], dark, basis, 0);
  b.box(at(3.4, 0.75, -0.6), [0.35, 1.7, 0.35], dark, basis, 0);
  b.box(at(0, 0.85, 6.1), [7.4, 0.32, 2.1], teal, basis, 0.06); /* tailplane */
  b.box(at(0, 2.0, 6.0), [0.34, 3.3, 2.5], coral, basis, 0.16); /* coral fin */
  b.box(at(0, 2.9, 6.4), [0.4, 1.2, 1.5], cream, basis, 0.08);
  for (const side of [-1, 1]) {
    b.taperedBox(at(side * 3.1, -2.15, -0.4), [0.62, 0.62], [0.4, 0.45], 9.5, teal, basis, 0.05);
    b.box(at(side * 3.1, -1.45, -2.2), [0.28, 1.3, 0.28], dark, basis, 0);
    b.box(at(side * 3.1, -1.45, 1.8), [0.28, 1.3, 0.28], dark, basis, 0);
    if (s.gear > 0.4) {
      b.box(at(side * 1.7, -2.5, 0.6), [0.85, 1.15, 0.85], dark, basis, 0);
      b.box(at(side * 1.7, -1.8, 0.6), [0.24, 0.9, 0.24], cream, basis, 0);
    }
  }
  const propAngle = time * (6 + s.rpm * 55);
  const pb = SW.basisFromHeadingPitchRoll(s.heading, s.pitch, s.roll + propAngle);
  b.box(at(0, 0, -7.15), [0.55, 6.4, 0.18], dark, pb, 0.02);
  b.box(at(0, 0, -7.15), [6.4, 0.55, 0.18], dark,
    SW.basisFromHeadingPitchRoll(s.heading, s.pitch, s.roll + propAngle), 0.02);
  b.sphereGlow(at(0, 0, -7.3), 0.62, coral, 0.35);
  const blink = (time % 1.1) < 0.14 ? 1.6 : 0.25;
  b.sphereGlow(at(-9.8, 1.55, -0.6), 0.34, [1, 0.12, 0.08], blink);
  b.sphereGlow(at(9.8, 1.55, -0.6), 0.34, [0.15, 1, 0.35], blink);
  b.sphereGlow(at(0, 3.7, 6.0), 0.30, [1, 1, 1], blink);
  b.box(at(0, -0.2, 3.4), [2.42, 1.5, 0.3], coral, basis, 0.12); /* mail band */
};
SW.buildGooseEscortFormation = function buildGooseEscortFlappingWings(b, s, time) {
  const basis = SW.basisFromHeadingPitchRoll(s.heading, s.pitch * 0.7, s.roll * 0.6);
  const offsets = [[-20, 3, -8], [20, 3, -8], [-34, 6, 6], [34, 6, 6], [-13, 8, -22]];
  offsets.forEach((off, i) => {
    const c = b.xform([s.x, s.y, s.z], basis,
      [off[0], off[1] + Math.sin(time * 2 + i) * 0.8, off[2]]);
    const flap = Math.sin(time * 7 + i * 1.3) * 0.65;
    const body = [0.92, 0.90, 0.86], wing = [0.72, 0.74, 0.78], beak = [1.0, 0.55, 0.15];
    b.taperedBox(c, [0.55, 0.55], [0.3, 0.35], 4.6, body, basis, 0.10);
    const neck = b.xform(c, basis, [0, 0.55, -2.7]);
    b.box(neck, [0.42, 1.15, 1.5], body, basis, 0.10);
    b.sphereGlow(b.xform(c, basis, [0, 1.15, -3.5]), 0.42, body, 0.12);
    b.cone(b.xform(c, basis, [0, 1.05, -4.2]), 0.30, 0.8, beak, 6, 0.2);
    for (const side of [-1, 1]) {
      const wb = SW.basisFromHeadingPitchRoll(s.heading, 0, side * flap);
      b.box(b.xform(c, basis, [side * 3.4, 0.45 + Math.abs(flap) * side * side, 0]),
        [6.4, 0.16, 1.7], wing, wb, 0.08);
    }
  });
};
SW.buildCargoCrateParachute = function buildCargoCrateFalling(b, cargo, time) {
  const basis = SW.basisFromHeadingPitchRoll(cargo.spin, 0.2, 0.15);
  b.box([cargo.x, cargo.y, cargo.z], [2.2, 2.2, 2.2], [0.72, 0.48, 0.24], basis, 0.05);
  b.box([cargo.x, cargo.y, cargo.z], [2.35, 0.5, 2.35], [1.0, 0.38, 0.26], basis, 0.15);
  if (!cargo.landed) b.cone([cargo.x, cargo.y + 4.2, cargo.z], 3.6, 2.2, [1.0, 0.85, 0.45], 10, 0.18);
};

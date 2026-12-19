'use strict';
/* Aircraft Sablewing: cream-and-teal amphibian mail plane built from shaped
   boxes, with spinning propeller, flaps, gear and coral tail feathers. */
window.SW = window.SW || {};

const CREAM = [0.98, 0.93, 0.82], TEAL = [0.05, 0.55, 0.58], CORAL = [1.0, 0.42, 0.36];
const DARK = [0.10, 0.16, 0.22], GLASS = [0.10, 0.32, 0.48], METAL = [0.55, 0.60, 0.64];
SW.PALETTE = { CREAM, TEAL, CORAL, DARK, GLASS, METAL };

/* Tiny mesh builder shared by aircraft and world props. Local axes:
   x right, y up, z aft. Colours carry an emissive amount in the 4th channel. */
SW.MeshBuilder = class MeshBuilder {
  constructor() { this.positions = []; this.colours = []; this.indices = []; }
  vertex(x, y, z, colour, emissive, shade) {
    this.positions.push(x, y, z);
    this.colours.push(colour[0] * shade, colour[1] * shade, colour[2] * shade, emissive || 0);
    return this.positions.length / 3 - 1;
  }
  quad(a, b, c, d, colour, emissive) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    // Golden-hour sun from the west-northwest, baked into face shading.
    const sun = Math.max(0, nx * -0.55 + ny * 0.72 + nz * -0.42);
    const shade = 0.58 + sun * 0.52;
    const i0 = this.vertex(a[0], a[1], a[2], colour, emissive, shade);
    const i1 = this.vertex(b[0], b[1], b[2], colour, emissive, shade);
    const i2 = this.vertex(c[0], c[1], c[2], colour, emissive, shade);
    const i3 = this.vertex(d[0], d[1], d[2], colour, emissive, shade);
    this.indices.push(i0, i1, i2, i0, i2, i3);
  }
  /* Axis-aligned or yaw/pitch/roll-rotated box centred at c with size s. */
  box(cx, cy, cz, sx, sy, sz, colour, opts) {
    const o = opts || {};
    const yaw = SW.rad(o.yaw || 0), pitch = SW.rad(o.pitch || 0), roll = SW.rad(o.roll || 0);
    const cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const cr = Math.cos(roll), sr = Math.sin(roll);
    const corner = (x, y, z) => {
      let px = x * sx / 2, py = y * sy / 2, pz = z * sz / 2;
      let t = py * cp - pz * sp; pz = py * sp + pz * cp; py = t;      // pitch
      t = px * cr - py * sr; py = px * sr + py * cr; px = t;          // roll
      t = px * cyaw + pz * syaw; pz = -px * syaw + pz * cyaw; px = t;  // yaw
      return [cx + px, cy + py, cz + pz];
    };
    const p = [];
    for (const z of [-1, 1]) for (const y of [-1, 1]) for (const x of [-1, 1]) p.push(corner(x, y, z));
    // p index bits: x fastest, then y, then z.
    const faces = [
      [0, 1, 3, 2], [5, 4, 6, 7], [4, 0, 2, 6],
      [1, 5, 7, 3], [2, 3, 7, 6], [4, 5, 1, 0],
    ];
    for (const f of faces) this.quad(p[f[0]], p[f[1]], p[f[2]], p[f[3]], colour, o.emissive);
  }
  /* Tapered box (frustum) along z: front size at zFront, back size at zBack. */
  tapered(cx, cy, zFront, zBack, wFront, hFront, wBack, hBack, colour, emissive) {
    const f = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) =>
      [cx + x * wFront / 2, cy + y * hFront / 2, zFront]);
    const b = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) =>
      [cx + x * wBack / 2, cy + y * hBack / 2, zBack]);
    for (let i = 0; i < 4; i++) {
      const n = (i + 1) % 4;
      this.quad(f[i], b[i], b[n], f[n], colour, emissive);
    }
    this.quad(f[3], f[2], f[1], f[0], colour, emissive);
    this.quad(b[0], b[1], b[2], b[3], colour, emissive);
  }
  cylinder(cx, cy, cz, radius, height, colour, opts) {
    const o = opts || {};
    const sides = o.sides || 12;
    const rTop = o.rTop !== undefined ? o.rTop : radius;
    for (let i = 0; i < sides; i++) {
      const a0 = i / sides * Math.PI * 2, a1 = (i + 1) / sides * Math.PI * 2;
      const p = (a, r, y) => [cx + Math.cos(a) * r, cy + y, cz + Math.sin(a) * r];
      this.quad(p(a0, radius, -height / 2), p(a1, radius, -height / 2),
        p(a1, rTop, height / 2), p(a0, rTop, height / 2), colour, o.emissive);
    }
    if (o.cap !== false) {
      const centre = [cx, cy + height / 2, cz];
      for (let i = 0; i < sides; i++) {
        const a0 = i / sides * Math.PI * 2, a1 = (i + 1) / sides * Math.PI * 2;
        this.quad(centre, [cx + Math.cos(a0) * rTop, cy + height / 2, cz + Math.sin(a0) * rTop],
          [cx + Math.cos(a1) * rTop, cy + height / 2, cz + Math.sin(a1) * rTop], centre,
          colour, o.emissive);
      }
    }
  }
  cone(cx, cy, cz, radius, height, colour, opts) {
    this.cylinder(cx, cy, cz, radius, height, colour,
      Object.assign({}, opts, { rTop: 0.01 }));
  }
  build() {
    return { positions: this.positions, colours: this.colours, indices: this.indices };
  }
};

/* Fuselage, wing and tail. Nose points to local -z, wingspan about 17 m. */
SW.buildAircraftBody = function buildAircraftBody() {
  const m = new SW.MeshBuilder();
  m.tapered(0, 0, -6.4, -3.4, 1.5, 1.7, 2.3, 2.5, TEAL);            // engine cowling
  m.tapered(0, 0.1, -3.4, 1.6, 2.3, 2.5, 2.1, 2.3, CREAM);         // cabin
  m.tapered(0, 0.25, 1.6, 6.6, 2.1, 2.3, 0.7, 1.1, CREAM);         // tail cone
  m.box(0, -0.55, -0.6, 2.36, 0.5, 8.6, TEAL);                      // cheatline stripe
  m.box(0, 1.05, -1.7, 1.9, 0.95, 2.7, GLASS, { emissive: 0.25 });  // canopy glass
  m.box(0, 1.62, 0.4, 17.2, 0.34, 2.6, CREAM);                      // high wing
  m.box(-7.6, 1.62, 0.4, 2.0, 0.38, 2.6, CORAL);                    // coral wingtips
  m.box(7.6, 1.62, 0.4, 2.0, 0.38, 2.6, CORAL);
  m.box(-2.4, 0.75, 0.4, 0.22, 1.7, 0.5, METAL, { roll: 24 });      // wing struts
  m.box(2.4, 0.75, 0.4, 0.22, 1.7, 0.5, METAL, { roll: -24 });
  m.box(0, 1.15, 6.1, 0.3, 2.6, 1.9, CORAL);                        // vertical fin
  m.box(0, 0.55, 6.3, 6.4, 0.26, 1.7, TEAL);                        // tailplane
  m.box(-3.0, 0.55, 6.3, 0.9, 0.3, 1.7, CORAL);
  m.box(3.0, 0.55, 6.3, 0.9, 0.3, 1.7, CORAL);
  m.box(0, -1.15, 0.2, 1.5, 0.7, 6.4, TEAL);                        // hull step (amphibian)
  for (const side of [-1, 1]) {                                     // wing pontoons
    m.tapered(side * 4.6, -1.5, -2.4, 2.2, 0.75, 0.8, 0.5, 0.55, CORAL);
    m.box(side * 4.6, -0.45, -0.2, 0.18, 1.5, 0.4, METAL);
    m.box(side * 1.25, 0.35, -0.4, 0.14, 0.8, 1.5, GLASS, { emissive: 0.2 }); // cabin windows
  }
  m.box(-8.55, 1.62, 0.4, 0.3, 0.3, 0.9, [1, 0.15, 0.1], { emissive: 1 });  // nav lights
  m.box(8.55, 1.62, 0.4, 0.3, 0.3, 0.9, [0.1, 1, 0.35], { emissive: 1 });
  m.box(0, 2.55, 6.1, 0.34, 0.34, 0.34, [1, 1, 1], { emissive: 1 });       // tail beacon
  return m.build();
};

/* Nose and cowling only, seen from the cockpit seat. */
SW.buildAircraftNose = function buildAircraftNose() {
  const m = new SW.MeshBuilder();
  m.tapered(0, -0.95, -6.6, -2.6, 1.3, 1.3, 1.9, 1.6, TEAL);
  m.box(0, -0.08, -3.4, 1.7, 0.24, 3.4, CREAM);
  m.box(0, -0.2, -6.65, 0.5, 0.5, 0.3, CORAL);
  return m.build();
};

/* Two-blade propeller, spun by the flight model each frame. */
SW.buildPropeller = function buildPropeller() {
  const m = new SW.MeshBuilder();
  m.box(0, 0, 0, 0.42, 5.6, 0.14, DARK);
  m.box(0, 2.55, 0, 0.46, 0.6, 0.16, CORAL);
  m.box(0, -2.55, 0, 0.46, 0.6, 0.16, CORAL);
  m.cylinder(0, 0, 0, 0.34, 0.5, METAL, { sides: 10 });
  return m.build();
};

/* Translucent prop disc shown at high rpm (drawn with alpha). */
SW.buildPropDisc = function buildPropDisc() {
  const m = new SW.MeshBuilder();
  const sides = 28;
  for (let i = 0; i < sides; i++) {
    const a0 = i / sides * Math.PI * 2, a1 = (i + 1) / sides * Math.PI * 2;
    m.quad([0, 0, 0], [Math.cos(a0) * 2.85, Math.sin(a0) * 2.85, 0],
      [Math.cos(a1) * 2.85, Math.sin(a1) * 2.85, 0], [0, 0, 0], [0.85, 0.9, 0.95], 0.1);
  }
  return m.build();
};

/* Landing gear legs and wheels, hidden when retracted. */
SW.buildLandingGear = function buildLandingGear() {
  const m = new SW.MeshBuilder();
  for (const side of [-1, 1]) {
    m.box(side * 1.5, -1.9, 0.1, 0.24, 1.7, 0.3, METAL, { roll: side * 10 });
    m.cylinder(side * 1.72, -2.85, 0.1, 0.52, 0.42, DARK, { sides: 12 });
    m.cylinder(side * 1.72, -2.85, 0.1, 0.24, 0.46, CREAM, { sides: 10 });
  }
  m.box(0, -1.8, -4.4, 0.2, 1.4, 0.26, METAL);
  m.cylinder(0, -2.6, -4.4, 0.38, 0.34, DARK, { sides: 12 });
  return m.build();
};

/* Flap surfaces hinged behind the wing, deflected by flap stage. */
SW.buildFlaps = function buildFlaps() {
  const m = new SW.MeshBuilder();
  m.box(-3.4, 0, 0.55, 5.6, 0.16, 1.1, TEAL);
  m.box(3.4, 0, 0.55, 5.6, 0.16, 1.1, TEAL);
  return m.build();
};

/* Coral route ring: torus tube with a glowing core, radius in metres. */
SW.buildRouteRing = function buildRouteRing(radius, colour, emissive) {
  const m = new SW.MeshBuilder();
  const around = 36, tube = 8, tubeRadius = 0.85;
  const point = (a, b) => {
    const ringR = radius + Math.cos(b) * tubeRadius;
    return [Math.cos(a) * ringR, Math.sin(a) * ringR, Math.sin(b) * tubeRadius];
  };
  for (let i = 0; i < around; i++) {
    const a0 = i / around * Math.PI * 2, a1 = (i + 1) / around * Math.PI * 2;
    for (let j = 0; j < tube; j++) {
      const b0 = j / tube * Math.PI * 2, b1 = (j + 1) / tube * Math.PI * 2;
      m.quad(point(a0, b0), point(a1, b0), point(a1, b1), point(a0, b1), colour, emissive);
    }
  }
  return m.build();
};

'use strict';
/* Missions and sorties: three mail routes with rings, crosswind, fuel depots,
   landing grades and medals, plus seeded free-flight rings. */
window.SW = window.SW || {};

function ring(x, y, z, heading) { return { x, y, z, heading, radius: 27, passed: false }; }

SW.SORTIES = [
  {
    id: 'dawn-rings', name: 'Sortie 1 · Dawn Rings', dusk: 0.18,
    briefing: 'Take off east, thread 8 coral rings around the bay, land back at Sable Port.',
    start: { x: -1210, y: 26.1, z: 650, heading: 90, speed: 0, fuel: 250, onGround: true },
    wind: [1.5, 0.5], gust: 0.6, targetRunway: 'Sable Port',
    rings: [
      ring(-180, 118, 650, 90), ring(430, 152, 830, 115), ring(770, 178, 1290, 150),
      ring(330, 196, 1640, 205), ring(-270, 180, 1520, 255), ring(-770, 165, 1190, 285),
      ring(-1260, 228, 770, 320), ring(-1280, 218, 190, 15),
    ],
    medals: { bronze: 2400, silver: 3400, gold: 4300 },
    parTime: 300,
  },
  {
    id: 'crosswind-cargo', name: 'Sortie 2 · Crosswind Cargo', dusk: 0.38,
    briefing: '10 rings through the river valley and north pass. Gusting crosswind, ' +
      'tight fuel: low passes over a depot refill the tank.',
    start: { x: -1210, y: 26.1, z: 650, heading: 90, speed: 0, fuel: 158, onGround: true },
    wind: [-4.5, 6.5], gust: 3.4, targetRunway: 'Sable Port',
    rings: [
      ring(-180, 132, 520, 80), ring(250, 92, 170, 55), ring(660, 112, -130, 45),
      ring(1060, 152, -430, 20), ring(720, 215, -860, 330), ring(260, 248, -1060, 285),
      ring(-250, 272, -1190, 265), ring(-770, 228, -920, 225),
      ring(-1170, 185, -460, 185), ring(-1010, 140, 140, 160),
    ],
    medals: { bronze: 3200, silver: 4400, gold: 5500 },
    parTime: 420,
  },
  {
    id: 'sunset-landing', name: 'Sortie 3 · Sunset Landing', dusk: 0.72,
    briefing: 'The engine has coughed out at altitude. Glide, relight, fly the lit ' +
      'approach gates and grease it onto Eastfield.',
    start: { x: -420, y: 330, z: -520, heading: 90, speed: 47, fuel: 210,
      onGround: false, engineOn: false, gearDown: true },
    wind: [2.0, -3.5], gust: 1.4, targetRunway: 'Eastfield',
    rings: [
      ring(60, 252, -520, 90), ring(430, 186, -520, 90),
      ring(730, 126, -520, 90), ring(955, 74, -520, 90),
    ],
    medals: { bronze: 1500, silver: 2200, gold: 2900 },
    parTime: 210,
  },
  {
    id: 'free-flight', name: 'Free Flight', dusk: 0.3,
    briefing: 'No timer, no fail state. Seeded rings keep appearing; land anywhere.',
    start: { x: -500, y: 190, z: 900, heading: 70, speed: 52, fuel: 900, onGround: false },
    wind: [1.0, 1.0], gust: 0.8, targetRunway: null,
    rings: [], medals: null, parTime: 0, free: true,
  },
];

SW.Mission = class Mission {
  constructor(sortieIndex) {
    this.sortie = SW.SORTIES[sortieIndex];
    this.index = sortieIndex;
    this.rings = this.sortie.rings.map((r) => ({ ...r, passed: false }));
    this.nextRing = 0;
    this.ringsPassed = 0;
    this.score = 0;
    this.time = 0;
    this.finished = false;
    this.outcome = null;          // 'delivered' | 'crashed' | 'ditched' | 'failed'
    this.landingGrade = null;
    this.depotCooldown = 0;
    this.engineRelit = this.sortie.start.engineOn !== false;
    this.freeSeed = 12345;
    if (this.sortie.free) this.spawnFreeRings(6);
  }
  spawnFreeRings(count) {
    for (let i = 0; i < count; i++) {
      this.freeSeed = (Math.imul(this.freeSeed, 1103515245) + 12345) & 0x7fffffff;
      const a = this.freeSeed / 0x7fffffff;
      this.freeSeed = (Math.imul(this.freeSeed, 1103515245) + 12345) & 0x7fffffff;
      const b = this.freeSeed / 0x7fffffff;
      const x = (a * 2 - 1) * 2100, z = (b * 2 - 1) * 2100;
      const y = Math.max(SW.terrainHeight(x, z), 0) + 95 + (i % 3) * 45;
      this.rings.push(ring(x, y, z, Math.floor(a * 360)));
    }
  }
  currentRing() {
    return this.rings[this.nextRing] || null;
  }
  /* Advance mission logic; flightEvents come from the flight model step. */
  update(state, flightEvents, dt) {
    const notes = [];
    if (this.finished) return notes;
    this.time += dt;
    this.depotCooldown = Math.max(0, this.depotCooldown - dt);

    if (!this.engineRelit && this.time > 7) {
      this.engineRelit = true;
      if (state.fuel > 0) {
        state.engineOn = true;
        notes.push({ type: 'toast', text: 'Engine relit — throttle up gently' });
      }
    }

    const target = this.currentRing();
    if (target && !state.onGround) {
      const dist = Math.hypot(state.x - target.x, state.y - target.y, state.z - target.z);
      if (dist < target.radius) {
        target.passed = true;
        this.nextRing++;
        this.ringsPassed++;
        const centreBonus = Math.round(Math.max(0, 180 - dist * 8));
        this.score += 300 + centreBonus;
        notes.push({ type: 'ring', passed: this.ringsPassed,
          total: this.sortie.free ? null : this.rings.length, centreBonus });
        if (this.sortie.free) this.spawnFreeRings(1);
      }
    }

    // Low pass over a fuel depot tops up the tank (sortie 2 route decision).
    if (!state.onGround && this.depotCooldown <= 0) {
      for (const depot of SW.FUEL_DEPOTS) {
        const dist = Math.hypot(state.x - depot.x, state.z - depot.z);
        const heightAbove = state.y - (depot.y || 0);
        if (dist < 95 && heightAbove > 8 && heightAbove < 85 && state.fuel < state.fuelMax - 8) {
          state.fuel = Math.min(state.fuelMax, state.fuel + 95);
          this.depotCooldown = 20;
          notes.push({ type: 'depot', name: depot.name });
        }
      }
    }

    for (const event of flightEvents) {
      if (event.type === 'touchdown') {
        this.landingGrade = event.grade;
        const ringsDone = this.sortie.free || this.nextRing >= this.rings.length;
        if (ringsDone && (!this.sortie.targetRunway ||
            event.runway === this.sortie.targetRunway)) {
          this.finish(state, 'delivered');
          notes.push({ type: 'finished', outcome: 'delivered' });
        } else if (!this.sortie.free) {
          notes.push({ type: 'toast',
            text: ringsDone ? 'Wrong strip — the mail goes to ' + this.sortie.targetRunway
              : 'Touchdown! Take off again and finish the rings' });
        }
      }
      if (event.type === 'crash') {
        this.finish(state, 'crashed');
        notes.push({ type: 'finished', outcome: 'crashed' });
      }
      if (event.type === 'ditched') {
        this.finish(state, 'ditched');
        notes.push({ type: 'finished', outcome: 'ditched' });
      }
      if (event.type === 'rough-landing' && !this.sortie.free) {
        notes.push({ type: 'toast', text: 'Rough field! Hull damaged — take off if you can' });
      }
    }
    if (state.hull <= 0 && !this.finished) {
      this.finish(state, 'crashed');
      notes.push({ type: 'finished', outcome: 'crashed' });
    }
    if (!this.sortie.free && state.fuel <= 0 && state.onGround && !state.crashed &&
        this.nextRing < this.rings.length) {
      this.finish(state, 'failed');
      notes.push({ type: 'finished', outcome: 'failed' });
    }
    return notes;
  }
  finish(state, outcome) {
    this.finished = true;
    this.outcome = outcome;
    if (outcome === 'delivered') {
      if (this.landingGrade) this.score += this.landingGrade.total;
      const timeBonus = Math.max(0, Math.round((this.sortie.parTime - this.time) * 4));
      const fuelBonus = Math.round(state.fuel * 1.6);
      const hullBonus = Math.round(state.hull * 4);
      this.breakdown = { timeBonus, fuelBonus, hullBonus };
      this.score += timeBonus + fuelBonus + hullBonus;
    } else {
      this.breakdown = { timeBonus: 0, fuelBonus: 0, hullBonus: 0 };
    }
  }
  medal() {
    if (!this.sortie.medals || this.outcome !== 'delivered') return null;
    if (this.score >= this.sortie.medals.gold) return 'Gold medal';
    if (this.score >= this.sortie.medals.silver) return 'Silver medal';
    if (this.score >= this.sortie.medals.bronze) return 'Bronze medal';
    return 'Delivered, no medal';
  }
};

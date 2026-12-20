// Monsoon Atlas — mission engine: builds a different objective chain for
// each of the 14 mission kinds, tracks completion, medals and payout.
'use strict';

// Objective kinds the engine can check: ring, gate, drop, hover, photo,
// scoop, douse, thermal, escort, pickup, land. Each carries a world point,
// a radius and a label the HUD and radio use.
function objective(kind, x, y, z, radius, label) {
  return { kind, x, y, z, radius, label, done: false, hold: 0 };
}

function pointBetween(a, b, t, lift) {
  return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), y: Math.max(groundHeight(lerp(a.x, b.x, t), lerp(a.z, b.z, t)), 0) + lift };
}

function buildMission(contract) {
  const home = contract.home, away = contract.away, kind = contract.kind.id;
  const list = [];
  const route = [0.22, 0.42, 0.62, 0.82].map(function (t) { return pointBetween(home, away, t, 190); });
  if (kind === 'rings' || kind === 'aurora') {
    route.concat([pointBetween(home, away, 0.93, 150)]).forEach(function (p, i) {
      list.push(objective('ring', p.x, p.y + (i % 2) * 60, p.z, 46, 'Ring ' + (i + 1) + ' of 5'));
    });
    list.push(objective('land', away.x, away.elev, away.z, 420, 'Land at ' + away.name));
  } else if (kind === 'cargo') {
    route.slice(0, 3).forEach(function (p, i) {
      list.push(objective('drop', p.x, groundHeight(p.x, p.z), p.z, 130, 'Drop crate ' + (i + 1) + ' of 3 — press X'));
    });
    list.push(objective('land', away.x, away.elev, away.z, 420, 'Land at ' + away.name));
  } else if (kind === 'rescue') {
    const sos = pointBetween(home, away, 0.55, 0);
    list.push(objective('hover', sos.x, Math.max(18, groundHeight(sos.x, sos.z) + 16), sos.z, 95, 'Hover low & slow over the SOS raft'));
    list.push(objective('land', home.x, home.elev, home.z, 420, 'Return and land at ' + home.name));
  } else if (kind === 'photo') {
    route.forEach(function (p, i) {
      list.push(objective('photo', p.x, p.y + 40, p.z, 260, 'Photograph landmark ' + (i + 1) + ' of 4 — press C'));
    });
    list.push(objective('land', away.x, away.elev, away.z, 420, 'Land at ' + away.name));
  } else if (kind === 'fire') {
    const fire = FIRE_SITES[contract.index % FIRE_SITES.length];
    list.push(objective('scoop', home.x + 700, 14, home.z + 500, 240, 'Skim the sea low to scoop water'));
    list.push(objective('douse', fire.x, groundHeight(fire.x, fire.z) + 30, fire.z, 170, 'Douse the fire — press X overhead'));
    list.push(objective('scoop', fire.x + 900, 14, fire.z + 700, 240, 'Scoop again'));
    list.push(objective('douse', fire.x, groundHeight(fire.x, fire.z) + 30, fire.z, 170, 'Second pass on the fire — X'));
    list.push(objective('land', away.x, away.elev, away.z, 420, 'Land at ' + away.name));
  } else if (kind === 'ils') {
    const f = runwayFrame(away);
    list.push(objective('gate', f.cx - f.alongX * 2600, away.elev + 300, f.cz - f.alongZ * 2600, 300, 'Intercept the ILS beam'));
    list.push(objective('land', away.x, away.elev, away.z, 460, 'ILS landing at ' + away.name + ' — watch PAPI'));
  } else if (kind === 'canyon') {
    for (let i = 0; i < 6; i++) {
      const z = -2300 + i * 560;
      const x = -300 + 520 * Math.sin(z * 0.00085);
      const gate = objective('gate', x, 120 + (i % 2) * 45, z, 85, 'Canyon gate ' + (i + 1) + ' of 6');
      gate.heading = Math.atan2(520 * 0.00085 * Math.cos(z * 0.00085), -1);
      list.push(gate);
    }
    list.push(objective('land', away.x, away.elev, away.z, 420, 'Land at ' + away.name));
  } else if (kind === 'storm') {
    list.push(objective('gate', (home.x + away.x) / 2, 320, (home.z + away.z) / 2, 420, 'Thread past the storm cell'));
    list.push(objective('land', away.x, away.elev, away.z, 460, 'Beat the cell to ' + away.name));
  } else if (kind === 'thermal') {
    THERMALS.slice(0, 3).forEach(function (t, i) {
      list.push(objective('thermal', t.x, 520 + i * 160, t.z, t.r, 'Climb in thermal ' + (i + 1) + ' to ' + (520 + i * 160) + ' m'));
    });
    list.push(objective('land', away.x, away.elev, away.z, 420, 'Glide in and land at ' + away.name));
  } else if (kind === 'carrier') {
    const deck = AIRSTRIPS[13];
    const f = runwayFrame(deck);
    list.push(objective('gate', f.cx - f.alongX * 1800, 190, f.cz - f.alongZ * 1800, 280, 'Join the carrier circuit'));
    list.push(objective('land', deck.x, deck.elev, deck.z, 300, 'Trap the wire on Iron Barge CV-9'));
  } else if (kind === 'escort') {
    route.forEach(function (p, i) {
      list.push(objective('escort', p.x, p.y + 30, p.z, 190, 'Hold formation — checkpoint ' + (i + 1) + ' of 4'));
    });
    list.push(objective('land', away.x, away.elev, away.z, 420, 'Land at ' + away.name));
  } else if (kind === 'medevac') {
    list.push(objective('pickup', away.x, away.elev + 4, away.z, 240, 'Land at ' + away.name + ' and pick up the patient'));
    list.push(objective('land', home.x, home.elev, home.z, 460, 'Deliver to ' + home.name + ' hospital strip'));
  } else { // survey grid
    const cx = (home.x + away.x) / 2, cz = (home.z + away.z) / 2;
    [[-700,-700],[700,-700],[700,0],[-700,0],[-700,700],[700,700]].forEach(function (o, i) {
      list.push(objective('gate', cx + o[0], 300, cz + o[1], 170, 'Survey point ' + (i + 1) + ' of 6'));
    });
    list.push(objective('land', away.x, away.elev, away.z, 420, 'Land at ' + away.name));
  }
  return { contract, objectives: list, current: 0, startedAt: 0, finished: false, failed: false, score: 0 };
}

function currentObjective(mission) {
  return mission && mission.current < mission.objectives.length ? mission.objectives[mission.current] : null;
}

// Advance the mission. actions: {dropPressed, photoPressed}; event: a flight
// event from stepFlight this tick (landing/crash) or null. Returns a radio
// message string when something noteworthy happens, else null.
function stepMission(mission, plane, actions, event, dt, stats) {
  if (!mission || mission.finished || mission.failed) return null;
  const obj = currentObjective(mission);
  if (!obj) return null;
  const dist = Math.hypot(plane.x - obj.x, plane.z - obj.z);
  const dist3 = Math.hypot(plane.x - obj.x, plane.y - obj.y, plane.z - obj.z);
  let message = null;

  function complete(note) {
    obj.done = true;
    mission.current++;
    mission.score += 250;
    message = note;
    if (mission.current >= mission.objectives.length) mission.finished = true;
  }

  if (event && event.type === 'crash') { mission.failed = true; return 'Mayday — ' + event.reason; }

  if (obj.kind === 'ring' || obj.kind === 'gate') {
    if (dist3 < obj.radius) { stats.rings++; complete('Clean through — ' + obj.label + ' done.'); }
  } else if (obj.kind === 'drop') {
    if (actions.dropPressed && plane.crates > 0) {
      plane.crates--;
      if (dist < obj.radius + plane.y * 0.35) { stats.crates++; complete('Crate away — bullseye on the pad.'); }
      else message = 'Crate away — wide of the pad. Circle back, you have spares.';
    }
  } else if (obj.kind === 'hover') {
    const lowSlow = plane.y < obj.y + 55 && plane.speed < 26;
    if (dist < obj.radius && lowSlow) {
      obj.hold += dt;
      if (obj.hold > 3.2) { stats.rescues++; complete('Survivor winched aboard. Beautiful hover.'); }
    } else obj.hold = Math.max(0, obj.hold - dt);
  } else if (obj.kind === 'photo') {
    if (actions.photoPressed && dist3 < obj.radius) { stats.photos++; complete('Shutter click — landmark framed.'); }
    else if (actions.photoPressed) message = 'Too far for a sharp frame — close in and press C.';
  } else if (obj.kind === 'scoop') {
    if (dist < obj.radius && plane.y < 42 && plane.speed > 24) {
      plane.water = 100; complete('Tanks full — 100% water aboard.');
    }
  } else if (obj.kind === 'douse') {
    if (actions.dropPressed && plane.water > 0) {
      plane.water = 0; stats.fires++;
      if (dist < obj.radius + plane.y * 0.3) complete('Water away — steam and cheers below.');
      else message = 'Water away — mostly on the trees. Scoop and retry.';
    }
  } else if (obj.kind === 'thermal') {
    if (dist < obj.radius && plane.y >= obj.y) complete('Topped the thermal at ' + Math.round(plane.y) + ' m.');
  } else if (obj.kind === 'escort') {
    if (dist3 < obj.radius) complete('Formation held — lead waggles wings.');
  } else if (obj.kind === 'pickup') {
    if (event && event.type === 'landing' && dist < obj.radius) {
      complete('Patient aboard — gentle hands, quick wings.');
    }
  } else if (obj.kind === 'land') {
    if (event && event.type === 'landing' && dist < obj.radius) {
      mission.score += event.grade === 'S' ? 500 : event.grade === 'A' ? 350 : event.grade === 'B' ? 200 : 90;
      complete(event.note + ' — grade ' + event.grade + '.');
    }
  }
  return message;
}

// End-of-contract medal from score, time, hull and fuel remaining.
function missionMedal(mission, plane, elapsedSec) {
  if (mission.failed) return { medal: '—', label: 'Contract failed' };
  const par = 240 + mission.contract.distanceKm * 26;
  let points = mission.score + plane.hull * 2 + plane.fuel;
  if (elapsedSec < par) points += 300;
  const medal = points >= 1900 ? 'Gold' : points >= 1400 ? 'Silver' : 'Bronze';
  return { medal, points: Math.round(points), par: Math.round(par) };
}

// Fresh lifetime stats; feats and progression read from this shape.
function freshStats() {
  return {
    takeoffs: 0, landings: 0, rings: 0, crates: 0, rescues: 0, photos: 0, fires: 0,
    contracts: 0, credits: 600, xp: 0, stripsLanded: {}, framesFlown: {},
    kindsDone: {}, refitsOwned: {}, featsEarned: {}, thermalClimb: 0,
    maxAlt: 0, maxSpeed: 0, stallRecoveries: 0, nightLanding: false, crosswindLanding: 0,
  };
}

function pilotRank(stats) {
  const idx = clamp(Math.floor(stats.xp / 900), 0, PILOT_RANKS.length - 1);
  return PILOT_RANKS[idx];
}

// Evaluate feats; returns names newly earned this call.
function checkFeats(stats) {
  const earned = [];
  function give(id) {
    if (!stats.featsEarned[id]) {
      stats.featsEarned[id] = true;
      const def = FEAT_DEFS.find(function (f) { return f.id === id; });
      if (def) earned.push(def.name);
    }
  }
  if (stats.takeoffs >= 1) give('first-flight');
  if (stats.landings >= 1) give('first-landing');
  if (stats.bestGrade === 'S') give('greased');
  if (stats.rings >= 10) give('rings-10');
  if (stats.rings >= 50) give('rings-50');
  if (stats.crates >= 5) give('cargo-5');
  if (stats.rescues >= 1) give('rescue-1');
  if (stats.photos >= 8) give('photo-8');
  if (stats.fires >= 1) give('fire-1');
  const kindFeat = { ils:'ils-1', canyon:'canyon-1', storm:'storm-1', aurora:'aurora-1',
    thermal:'thermal-1', carrier:'carrier-1', escort:'escort-1', medevac:'medevac-1', survey:'survey-1' };
  Object.keys(kindFeat).forEach(function (k) { if (stats.kindsDone[k]) give(kindFeat[k]); });
  if (Object.keys(stats.stripsLanded).length >= 6) give('strips-6');
  if (Object.keys(stats.stripsLanded).length >= 18) give('strips-18');
  if (Object.keys(stats.framesFlown).length >= 6) give('frames-6');
  if (Object.keys(stats.framesFlown).length >= 12) give('frames-12');
  if (stats.contracts >= 10) give('contracts-10');
  if (stats.contracts >= 50) give('contracts-50');
  if (stats.maxAlt >= 1500) give('alt-1500');
  if (stats.maxSpeed >= 110) give('speed-110');
  if (stats.stallRecoveries >= 3) give('stall-recover');
  if (stats.crosswindLanding >= 10) give('crosswind');
  if (stats.nightLanding) give('night-landing');
  if (Object.keys(stats.refitsOwned).length >= 6) give('refit-6');
  if (stats.thermalClimb >= 300) give('thermal-1');
  return earned;
}

// Aggregate refit multipliers actually applied to the aircraft.
function refitBoosts(stats) {
  const boost = {};
  REFITS.forEach(function (r) {
    if (stats.refitsOwned[r.id]) {
      const key = r.bay.toLowerCase();
      boost[key] = Math.max(boost[key] || 1, r.boost);
    }
  });
  return boost;
}

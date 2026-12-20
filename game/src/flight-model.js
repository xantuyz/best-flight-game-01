// Monsoon Atlas — flight model: energy, stall and buffet, throttle, flap
// and gear drag, fuel burn, hull damage, wind, gusts, crosswind, thermals,
// ground roll, take-off, landing grading and crashes.
'use strict';

function makeAircraft(frame, refitBoost) {
  return {
    frame, boost: refitBoost || {},
    x: 0, y: 20, z: 0, heading: 0, pitch: 0, roll: 0,
    speed: 0, vspeed: 0, throttle: 0, flap: 0, gear: 1,
    fuel: frame.tank, hull: frame.hull, water: 0, crates: 0,
    airborne: false, stalled: false, stallTime: 0, buffet: 0,
    grounded: true, crashed: false, splashed: false,
    odometer: 0, airTime: 0, maxAlt: 0, maxSpeed: 0, stallRecoveries: 0,
    lastTouchdown: null, propAngle: 0,
  };
}

// Place the aircraft on a strip threshold, lined up for departure.
function placeOnStrip(plane, strip) {
  const f = runwayFrame(strip);
  plane.x = f.cx - f.alongX * (f.halfLen - 60);
  plane.z = f.cz - f.alongZ * (f.halfLen - 60);
  plane.y = strip.elev + 2.2;
  plane.heading = strip.hdg * Math.PI / 180;
  plane.pitch = 0; plane.roll = 0; plane.speed = 0; plane.vspeed = 0;
  plane.throttle = 0; plane.flap = 0; plane.gear = 1;
  plane.airborne = false; plane.grounded = true; plane.crashed = false;
  plane.fuel = plane.frame.tank * (plane.boost.tank || 1);
  plane.hull = plane.frame.hull * (plane.boost.hull || 1);
  plane.water = 0;
}

// Place the aircraft already flying (demo, screenshots, escort lead).
function placeAirborne(plane, x, y, z, headingDegValue, speed) {
  plane.x = x; plane.y = y; plane.z = z;
  plane.heading = headingDegValue * Math.PI / 180;
  plane.pitch = 0.02; plane.roll = 0; plane.speed = speed;
  plane.vspeed = 0; plane.throttle = 0.72; plane.gear = 0; plane.flap = 0;
  plane.airborne = true; plane.grounded = false; plane.crashed = false;
}

// controls: {pitch -1..1, roll -1..1, yaw -1..1, throttleDelta, brake}
function stepFlight(plane, controls, weather, dt) {
  const fr = plane.frame;
  const engineBoost = plane.boost.engine || 1;
  const wingBoost = plane.boost.wing || 1;
  plane.propAngle += dt * (4 + plane.throttle * 46);
  if (plane.crashed) { plane.speed = Math.max(0, plane.speed - 18 * dt); return null; }

  plane.throttle = clamp(plane.throttle + controls.throttleDelta * dt, 0, 1);
  if (plane.fuel <= 0) plane.throttle = 0;
  plane.fuel = Math.max(0, plane.fuel - plane.throttle * dt * (fr.kind === 'jet' ? 0.34 : 0.16));

  const stallSpeed = fr.stall / wingBoost * (1 - plane.flap * 0.16);
  const wasStalled = plane.stalled;
  plane.stalled = plane.airborne && plane.speed < stallSpeed && fr.kind !== 'heli' && fr.kind !== 'tilt';
  if (plane.stalled) {
    plane.stallTime += dt;
    plane.buffet = Math.min(1, plane.buffet + dt * 3);
    plane.pitch -= dt * 0.55; // nose drops: the classic stall break
    plane.roll += Math.sin(plane.airTime * 13) * dt * 0.35;
  } else {
    plane.buffet = Math.max(0, plane.buffet - dt * 2.4);
    if (wasStalled && plane.airborne) plane.stallRecoveries++;
  }

  // Attitude: authority grows with airspeed, fades in the stall.
  const authority = clamp(plane.speed / (stallSpeed * 1.7), 0.12, 1) * fr.agility;
  plane.roll += (controls.roll * 0.95 - plane.roll) * Math.min(1, dt * 3.2 * authority + dt * 0.6);
  plane.pitch += controls.pitch * dt * 0.62 * authority;
  plane.pitch -= plane.pitch * dt * 0.22; // gentle pitch stability
  plane.pitch = clamp(plane.pitch, -0.62, 0.58);
  const turnRate = Math.tan(clamp(plane.roll, -1.1, 1.1)) * 9.81 / Math.max(18, plane.speed);
  if (plane.airborne) plane.heading += (turnRate + controls.yaw * 0.14) * dt;
  else plane.heading += controls.yaw * dt * clamp(plane.speed / 14, 0, 1) * 0.55;
  plane.heading = wrapAngle(plane.heading);

  // Energy: thrust - drag - gravity along the flight path.
  const maxSpeed = fr.cruise * 1.55 * engineBoost;
  const thrust = plane.throttle * fr.climb * engineBoost * 11.5;
  const drag = 0.0038 * plane.speed * plane.speed * (1 + plane.flap * 0.55 + plane.gear * 0.30)
             + (plane.stalled ? 3.2 : 0);
  let accel = thrust - drag - Math.sin(plane.pitch) * 9.81;
  if (!plane.airborne) accel -= controls.brake ? 7.5 : 0.55; // rolling friction / brakes
  plane.speed = clamp(plane.speed + accel * dt, 0, maxSpeed + 40);
  if (plane.speed > plane.maxSpeed) plane.maxSpeed = plane.speed;

  // Wind: steady flow plus gusts and storm turbulence.
  const gust = Math.sin(plane.airTime * 0.9 + plane.x * 0.001) * weather.gust
             + weather.storm * Math.sin(plane.airTime * 7.3) * 6;
  const windX = Math.sin(weather.windFrom) * (weather.wind + gust * 0.4);
  const windZ = -Math.cos(weather.windFrom) * (weather.wind + gust * 0.4);
  if (weather.storm > 0.25 && plane.airborne) {
    plane.roll += Math.sin(plane.airTime * 9.1) * weather.storm * dt * 0.8;
    plane.pitch += Math.cos(plane.airTime * 7.7) * weather.storm * dt * 0.35;
  }

  const lift = thermalLiftAt(plane.x, plane.y, plane.z);
  let vspeed = Math.sin(plane.pitch) * plane.speed + lift;
  if (fr.kind === 'heli' || fr.kind === 'tilt') {
    vspeed += (plane.throttle - 0.46) * 15 * clamp(1 - plane.speed / 70, 0.25, 1);
  }
  if (plane.stalled) vspeed -= (stallSpeed - plane.speed) * 0.55;
  plane.vspeed = vspeed;

  const vx = Math.sin(plane.heading) * Math.cos(plane.pitch) * plane.speed + windX * (plane.airborne ? 1 : 0.15);
  const vz = -Math.cos(plane.heading) * Math.cos(plane.pitch) * plane.speed + windZ * (plane.airborne ? 1 : 0.15);
  plane.x += vx * dt;
  plane.z += vz * dt;
  plane.y += vspeed * dt;
  plane.odometer += plane.speed * dt;
  if (plane.airborne) plane.airTime += dt;
  if (plane.y > plane.maxAlt) plane.maxAlt = plane.y;
  plane.x = clamp(plane.x, -WORLD_SIZE * 0.62, WORLD_SIZE * 0.62);
  plane.z = clamp(plane.z, -WORLD_SIZE * 0.62, WORLD_SIZE * 0.62);
  plane.y = Math.min(plane.y, 2600);

  // Ground contact: take-off, touchdown grading, water, terrain strike.
  const ground = groundHeight(plane.x, plane.z);
  const gearHeight = 2.2;
  let event = null;
  if (!plane.airborne) {
    plane.y = ground + gearHeight;
    plane.vspeed = 0;
    const rotateSpeed = stallSpeed * 1.12;
    if (plane.speed > rotateSpeed && plane.pitch > 0.045) {
      plane.airborne = true; plane.grounded = false;
      event = { type: 'takeoff' };
    } else if (ground < 1.5 && plane.frame.kind !== 'float') {
      plane.crashed = true; plane.splashed = true;
      event = { type: 'crash', reason: 'Ditched in the sea' };
    }
  } else if (plane.y <= ground + gearHeight) {
    plane.y = ground + gearHeight;
    event = gradeTouchdown(plane, weather);
    plane.airborne = false; plane.grounded = true;
    if (event.type === 'crash') plane.crashed = true;
  }
  return event;
}

// Landing grade S/A/B/C or a crash, from sink, speed, bank, surface and
// crosswind. A floatplane may land on water; a heli/tilt may land anywhere
// flat-ish; everyone else needs a runway (or a very forgiving meadow).
function gradeTouchdown(plane, weather) {
  const sink = -plane.vspeed;
  const near = nearestStrip(plane.x, plane.z, 700);
  const onStrip = near && onRunway(near.strip, plane.x, plane.z, 6);
  const water = groundHeight(plane.x, plane.z) < 1.5;
  const crosswind = Math.abs(Math.sin(weather.windFrom - plane.heading)) * weather.wind;
  plane.lastTouchdown = { sink, speed: plane.speed, strip: near ? near.strip : null, crosswind, water };

  if (water && plane.frame.kind !== 'float') {
    plane.splashed = true;
    return { type: 'crash', reason: 'Ditched in the sea — only the Petrel floats' };
  }
  if (sink > 7.5 || Math.abs(plane.roll) > 0.85 || plane.pitch < -0.34) {
    plane.hull = Math.max(0, plane.hull - 70);
    return { type: 'crash', reason: 'Hard impact: sink ' + sink.toFixed(1) + ' m/s' };
  }
  if (!onStrip && !water && plane.frame.kind !== 'heli' && plane.frame.kind !== 'tilt') {
    if (plane.speed > 34 || sink > 4.2) {
      plane.hull = Math.max(0, plane.hull - 55);
      return { type: 'crash', reason: 'Off-strip arrival too fast for the terrain' };
    }
    plane.hull = Math.max(0, plane.hull - 18);
    return { type: 'landing', grade: 'C', strip: null, crosswind, note: 'Rough-field landing, hull dented' };
  }
  let score = 100 - sink * 11 - Math.abs(plane.roll) * 42 - crosswind * 1.6;
  if (plane.gear === 0 && plane.frame.kind !== 'float') score -= 46;
  if (plane.speed > plane.frame.cruise * 0.95) score -= 14;
  const grade = score >= 86 ? 'S' : score >= 70 ? 'A' : score >= 52 ? 'B' : 'C';
  if (plane.gear === 0 && plane.frame.kind !== 'float') {
    plane.hull = Math.max(0, plane.hull - 30);
    return { type: 'landing', grade: 'C', strip: near.strip, crosswind, note: 'Belly landing — gear was up!' };
  }
  return { type: 'landing', grade, strip: near ? near.strip : null, crosswind,
           note: 'Touchdown ' + grade + ' at ' + (near ? near.strip.name : 'the lagoon') };
}

// PAPI + ILS guidance for a target strip: glidepath and localiser error.
function approachGuidance(plane, strip) {
  const f = runwayFrame(strip);
  const thresholdX = f.cx - f.alongX * f.halfLen;
  const thresholdZ = f.cz - f.alongZ * f.halfLen;
  const dx = plane.x - thresholdX, dz = plane.z - thresholdZ;
  const alongBack = -(dx * f.alongX + dz * f.alongZ); // metres before threshold
  const lateral = dx * f.acrossX + dz * f.acrossZ;
  const idealAlt = strip.elev + Math.max(0, alongBack) * Math.tan(3 * Math.PI / 180);
  const glideError = plane.y - idealAlt;
  const papi = glideError > 26 ? '4 white — high' : glideError > 7 ? '3W 1R — slightly high'
    : glideError > -7 ? '2W 2R — on glidepath' : glideError > -26 ? '1W 3R — slightly low' : '4 red — low!';
  return { alongBack, lateral, glideError, papi, onBeam: Math.abs(lateral) < 45 && Math.abs(glideError) < 22 && alongBack > 0 };
}

'use strict';
/* Flight model: stall, lift, throttle discipline, fuel burn, hull damage,
   crosswind drift and landing grades for the Sablewing amphibian. */
window.SW = window.SW || {};

SW.STALL_SPEED = 25;        // m/s clean; flaps lower it
SW.MAX_SPEED = 92;          // m/s, about 179 knots
SW.GEAR_HEIGHT = 2.1;       // metres from belly reference to wheel contact

SW.newFlightState = function newFlightState(start) {
  return {
    x: start.x, y: start.y, z: start.z,
    heading: start.heading || 90,       // degrees, 0 north, 90 east
    pitch: 0, roll: 0,                  // degrees; roll right is positive
    speed: start.speed || 0,            // m/s through the air
    verticalSpeed: 0,
    throttle: start.throttle || 0,      // 0..1
    fuel: start.fuel, fuelMax: start.fuel,
    hull: 100,
    flaps: 0,                           // 0, 1 or 2 stages
    gearDown: start.gearDown !== false,
    engineOn: start.engineOn !== false,
    onGround: !!start.onGround,
    stalled: false, stallTime: 0,
    propAngle: 0, distanceFlown: 0,
    touchdown: null, crashed: false, ditched: false,
    scrapeCooldown: 0,
  };
};

SW.forwardVector = function forwardVector(state) {
  const h = SW.rad(state.heading), p = SW.rad(state.pitch);
  return [Math.sin(h) * Math.cos(p), Math.sin(p), -Math.cos(h) * Math.cos(p)];
};
SW.rightVector = function rightVector(state) {
  const h = SW.rad(state.heading), r = SW.rad(state.roll);
  const flat = [Math.cos(h), 0, Math.sin(h)];
  const up = SW.upVector(state);
  return [
    flat[0] * Math.cos(r) + up[0] * Math.sin(r) * 0, // refined below by basis builder
    Math.sin(r),
    flat[2] * Math.cos(r),
  ];
};
SW.upVector = function upVector(state) {
  const h = SW.rad(state.heading), p = SW.rad(state.pitch), r = SW.rad(state.roll);
  // Start with pitch-only up, then roll it around the forward axis.
  const f = SW.forwardVector(state);
  const baseUp = [-Math.sin(h) * Math.sin(p), Math.cos(p), Math.cos(h) * Math.sin(p)];
  const side = [Math.cos(h), 0, Math.sin(h)];
  const c = Math.cos(r), s = Math.sin(r);
  return [
    baseUp[0] * c - side[0] * s + f[0] * 0,
    baseUp[1] * c,
    baseUp[2] * c - side[2] * s,
  ];
};
/* Orthonormal aircraft basis: right, up, backward (local +z points aft). */
SW.aircraftBasis = function aircraftBasis(state) {
  const f = SW.forwardVector(state);
  const h = SW.rad(state.heading), r = SW.rad(state.roll);
  const flatRight = [Math.cos(h), 0, Math.sin(h)];
  const pitchUp = [-Math.sin(h) * Math.sin(SW.rad(state.pitch)),
    Math.cos(SW.rad(state.pitch)), Math.cos(h) * Math.sin(SW.rad(state.pitch))];
  const right = [
    flatRight[0] * Math.cos(r) - pitchUp[0] * Math.sin(r),
    -Math.sin(r) * Math.cos(SW.rad(state.pitch)),
    flatRight[2] * Math.cos(r) - pitchUp[2] * Math.sin(r),
  ];
  const up = [
    pitchUp[0] * Math.cos(r) + flatRight[0] * Math.sin(r),
    Math.cos(SW.rad(state.pitch)) * Math.cos(r),
    pitchUp[2] * Math.cos(r) + flatRight[2] * Math.sin(r),
  ];
  return { right, up, back: [-f[0], -f[1], -f[2]], forward: f };
};

SW.stallSpeedFor = function stallSpeedFor(state) {
  return SW.STALL_SPEED - state.flaps * 3.2 - (state.gearDown ? 0 : 0.8);
};

/* Grade a touchdown: sink rate, speed, centreline and alignment all count. */
SW.gradeLanding = function gradeLanding(state, runway) {
  const frame = SW.runwayFrame(runway, state.x, state.z);
  let align = Math.abs(((state.heading - runway.heading) % 360 + 540) % 360 - 180);
  align = Math.min(align, Math.abs(align - 180)); // either runway direction is fine
  const sinkFpm = Math.round(-state.verticalSpeed * 196.85);
  const centreBonus = Math.max(0, 220 - Math.abs(frame.lateral) * 14);
  const sinkBonus = Math.max(0, 260 - Math.max(0, sinkFpm - 90) * 0.55);
  const speedBonus = Math.max(0, 180 - Math.max(0, state.speed - 31) * 9);
  const alignBonus = Math.max(0, 140 - align * 9);
  const gearBonus = state.gearDown ? 100 : -260;
  const total = Math.round(centreBonus + sinkBonus + speedBonus + alignBonus + gearBonus);
  let label = 'Firm arrival';
  if (total >= 780) label = 'Silk landing';
  else if (total >= 600) label = 'Smooth landing';
  else if (total >= 400) label = 'Safe landing';
  else if (total >= 180) label = 'Bumpy landing';
  else label = 'Rough arrival';
  return { total, label, sinkFpm, lateral: frame.lateral, alignDeg: align,
    centreBonus: Math.round(centreBonus), gearDown: state.gearDown };
};

function damageHull(state, amount, events, reason) {
  if (amount <= 0) return;
  state.hull = Math.max(0, state.hull - amount);
  events.push({ type: 'damage', amount, reason });
  if (state.hull <= 0) state.crashed = true;
}

/* One fixed simulation step. input: pitch/roll/rudder -1..1, throttleDelta,
   brake bool. env: wind [x,z] m/s. Returns gameplay events for sound/HUD. */
SW.stepFlight = function stepFlight(state, input, env, dt) {
  const events = [];
  if (state.crashed) return events;
  state.scrapeCooldown = Math.max(0, state.scrapeCooldown - dt);

  // Throttle lever moves at a human pace; an empty tank stops the engine.
  state.throttle = SW.clamp(state.throttle + (input.throttleDelta || 0) * dt, 0, 1);
  if (state.fuel <= 0) { state.fuel = 0; state.engineOn = false; }
  const thrust = state.engineOn ? state.throttle : 0;

  // Control authority grows with airflow: mushy when slow, crisp when fast.
  const authority = SW.clamp(state.speed / 46, 0.22, 1.35);
  const stallSpeed = SW.stallSpeedFor(state);
  state.stalled = !state.onGround && state.speed < stallSpeed;
  if (state.stalled) {
    state.stallTime += dt;
    state.pitch -= (10 + (stallSpeed - state.speed) * 1.6) * dt; // nose drops
    if (state.stallTime > 0.4 && Math.floor(state.stallTime * 2) !==
        Math.floor((state.stallTime - dt) * 2)) events.push({ type: 'stall' });
  } else state.stallTime = 0;

  if (!state.onGround) {
    state.roll += (input.roll * 95 * authority - state.roll * 1.9) * dt;
    state.roll = SW.clamp(state.roll, -72, 72);
    const pitchRate = input.pitch * 34 * authority;
    state.pitch = SW.clamp(state.pitch + pitchRate * dt, -42, 38);
    // Bank turns the nose; rudder adds a gentle flat yaw.
    const turnRate = Math.tan(SW.rad(SW.clamp(state.roll, -60, 60))) * 9.81 /
      Math.max(18, state.speed);
    state.heading = (state.heading + SW.deg(turnRate) * dt +
      input.rudder * 7 * authority * dt + 360) % 360;
  } else {
    state.roll += (0 - state.roll) * Math.min(1, dt * 6);
    state.heading = (state.heading + input.rudder * 16 *
      SW.clamp(state.speed / 18, 0, 1) * dt + 360) % 360;
    const canRotate = state.speed > stallSpeed * 0.92;
    const targetPitch = canRotate ? SW.clamp(input.pitch * 15, -2, 15) : 0;
    state.pitch += (targetPitch - state.pitch) * Math.min(1, dt * 3.2);
  }

  // Energy: thrust fights quadratic drag; pitch trades speed for height.
  const flapDrag = state.flaps * 0.16, gearDrag = state.gearDown ? 0.10 : 0;
  const brakeDrag = input.brake ? 1.15 : 0;
  const drag = 0.00042 * state.speed * state.speed * (1 + flapDrag + gearDrag + brakeDrag);
  const gravityAlongPath = 9.81 * Math.sin(SW.rad(state.pitch)) * (state.onGround ? 0 : 1);
  let accel = thrust * 9.3 - drag - gravityAlongPath;
  if (state.onGround) {
    accel -= 0.55 + (input.brake ? 4.6 : 0) + state.flaps * 0.12;
    if (state.speed <= 0 && thrust < 0.12) accel = Math.min(accel, 0);
  }
  state.speed = SW.clamp(state.speed + accel * dt, 0, SW.MAX_SPEED);
  state.propAngle = (state.propAngle + dt * (2 + thrust * 46)) % (Math.PI * 2);

  // Fuel burn rewards a disciplined throttle hand.
  if (state.engineOn) state.fuel = Math.max(0, state.fuel - dt * (0.16 + thrust * thrust * 0.85));

  const groundHere = SW.terrainHeight(state.x, state.z);
  const surfaceY = Math.max(groundHere, SW.SEA_LEVEL) + SW.GEAR_HEIGHT;

  if (state.onGround) {
    const liftReady = state.speed > stallSpeed * 1.04 && state.pitch > 4.5;
    const fastEnough = state.speed > stallSpeed * 1.5;
    if (liftReady || fastEnough) {
      state.onGround = false;
      state.verticalSpeed = 2.2;
      events.push({ type: 'takeoff' });
    } else {
      const f = SW.forwardVector({ heading: state.heading, pitch: 0 });
      state.x += (f[0] * state.speed + env.wind[0] * 0.15) * dt;
      state.z += (f[2] * state.speed + env.wind[1] * 0.15) * dt;
      state.y = surfaceY;
      state.verticalSpeed = 0;
      state.distanceFlown += state.speed * dt;
      return events;
    }
  }

  // Airborne: flight path follows pitch, lift sags below stall speed.
  const liftFactor = SW.clamp((state.speed / stallSpeed) ** 2, 0.25, 1.25);
  const sinkFromStall = state.stalled ? (stallSpeed - state.speed) * 0.55 : 0;
  const targetVertical = Math.sin(SW.rad(state.pitch)) * state.speed * liftFactor -
    sinkFromStall - 1.15 - (state.flaps === 0 && state.speed < 34 ? 0.7 : 0);
  state.verticalSpeed += (targetVertical - state.verticalSpeed) * Math.min(1, dt * 2.6);

  const f = SW.forwardVector(state);
  const horizontal = Math.cos(SW.rad(state.pitch)) * state.speed;
  state.x += (Math.sin(SW.rad(state.heading)) * horizontal + env.wind[0]) * dt;
  state.z += (-Math.cos(SW.rad(state.heading)) * horizontal + env.wind[1]) * dt;
  state.y += state.verticalSpeed * dt;
  state.distanceFlown += state.speed * dt;
  void f;

  // Soft ceiling and chart edge keep the mail route inside the archipelago.
  if (state.y > 620) { state.y = 620; state.verticalSpeed = Math.min(state.verticalSpeed, 0); }
  state.x = SW.clamp(state.x, -SW.WORLD_HALF, SW.WORLD_HALF);
  state.z = SW.clamp(state.z, -SW.WORLD_HALF, SW.WORLD_HALF);

  // Contact with runway, terrain or sea.
  const groundNow = SW.terrainHeight(state.x, state.z);
  const contactY = Math.max(groundNow, SW.SEA_LEVEL) + SW.GEAR_HEIGHT;
  if (state.y <= contactY && state.verticalSpeed <= 1.5) {
    state.y = contactY;
    const runway = SW.RUNWAYS.find((r) => {
      const frame = SW.runwayFrame(r, state.x, state.z);
      return Math.abs(frame.along) <= r.length / 2 && Math.abs(frame.lateral) <= r.width / 2;
    });
    const sink = -state.verticalSpeed;
    if (runway && Math.abs(state.roll) < 24) {
      const grade = SW.gradeLanding(state, runway);
      state.touchdown = { runway: runway.name, grade, atSpeed: state.speed };
      state.onGround = true;
      state.verticalSpeed = 0;
      state.pitch = Math.min(state.pitch, 3);
      if (!state.gearDown) damageHull(state, 22, events, 'belly landing');
      if (sink > 4.2) damageHull(state, (sink - 4.2) * 9, events, 'hard touchdown');
      events.push({ type: 'touchdown', grade, runway: runway.name });
    } else if (groundNow < 1.2) {
      // Ditching on water: survivable when slow and flat, costly otherwise.
      if (state.speed < 43 && sink < 4.4 && Math.abs(state.roll) < 22) {
        state.ditched = true;
        state.onGround = true;
        state.speed *= 0.35;
        damageHull(state, 12, events, 'ditching');
        events.push({ type: 'ditched' });
      } else {
        state.crashed = true;
        damageHull(state, 100, events, 'water impact');
        events.push({ type: 'crash', reason: 'water' });
      }
    } else if (state.speed < 30 && sink < 2.6 && Math.abs(state.roll) < 18 && groundNow < 40) {
      state.onGround = true; // rough field landing on a beach or meadow
      state.verticalSpeed = 0;
      damageHull(state, 14, events, 'rough field');
      state.touchdown = { runway: 'rough field', grade: null, atSpeed: state.speed };
      events.push({ type: 'rough-landing' });
    } else {
      state.crashed = true;
      damageHull(state, 100, events, 'terrain impact');
      events.push({ type: 'crash', reason: 'terrain' });
    }
  } else if (state.y < contactY + 6 && state.scrapeCooldown <= 0 &&
      groundNow > 30 && state.verticalSpeed < -6) {
    state.scrapeCooldown = 1.2;
    damageHull(state, 6, events, 'terrain scrape');
    events.push({ type: 'scrape' });
  }
  return events;
};

/* Crosswind for a sortie: steady vector plus seeded sinusoidal gusts. */
SW.windAt = function windAt(sortie, time) {
  const base = sortie.wind || [0, 0];
  const gust = sortie.gust || 0;
  return [
    base[0] + Math.sin(time * 0.37 + 1.7) * gust + Math.sin(time * 1.13) * gust * 0.35,
    base[1] + Math.cos(time * 0.29 + 0.4) * gust * 0.8,
  ];
};

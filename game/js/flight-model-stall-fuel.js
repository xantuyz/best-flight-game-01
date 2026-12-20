'use strict';
/* Flight model: stall buffet + alarm state, energy pitch-speed exchange, throttle/flap/gear drag, fuel burn, hull. */
SW.newFlightStateStallFuelHull = function newFlightStateOnRunway(x, y, z, heading) {
  return { x, y, z, heading, pitch: 0, roll: 0, speed: 0, vy: 0, throttle: 0, rpm: 0,
    flap: 0, gear: 1, fuel: 100, hull: 100, onGround: true, stalled: false, buffet: 0,
    airbrake: false, engineOut: false, windX: 0, windZ: 0, gForce: 1, aoa: 0 };
};
SW.stepFlightModelStallCrosswindGust = function stepFlightModelEnergyStallFuel(s, input, env, dt) {
  const events = [];
  s.throttle = SW.clamp(s.throttle + input.throttleRate * dt * 0.55, 0, 1);
  const targetRpm = s.engineOut || s.fuel <= 0 ? 0 : 0.07 + s.throttle * 0.93;
  s.rpm += (targetRpm - s.rpm) * Math.min(1, dt * (targetRpm > s.rpm ? 1.6 : 2.4));
  if (!s.engineOut && s.fuel > 0) s.fuel = Math.max(0, s.fuel - dt * (0.10 + s.throttle * 0.34) * (env.fuelBurn || 1));
  const authority = SW.clamp(s.speed / 46, 0.25, 1.25);
  const rollTarget = input.roll * 1.05;
  s.roll += (rollTarget - s.roll) * Math.min(1, dt * 3.2 * authority);
  if (!s.onGround) {
    s.pitch += input.pitch * dt * 0.85 * authority;
    s.pitch -= Math.abs(s.roll) * dt * 0.10; /* banked turn bleeds nose without back-pressure */
  } else {
    s.pitch += input.pitch * dt * 0.7;
    s.pitch = SW.clamp(s.pitch, -0.02, s.speed > 27 ? 0.30 : 0.05);
    s.roll *= Math.max(0, 1 - dt * 6);
  }
  s.aoa = SW.deg(s.pitch) + Math.max(0, 26 - s.speed) * 0.35;
  const stallSpeed = 23 - s.flap * 3.5;
  s.stalled = !s.onGround && s.speed < stallSpeed;
  s.buffet = s.stalled ? Math.min(1, (stallSpeed - s.speed) / 8 + 0.35) : Math.max(0, s.buffet - dt * 2);
  if (s.stalled) { s.pitch -= dt * 0.55; events.push('stall'); }
  s.pitch = SW.clamp(s.pitch, -0.85, 0.75);
  const thrust = s.rpm * 17.5 * Math.max(0.15, 1 - s.speed / 118);
  const drag = 0.00135 * s.speed * s.speed + s.flap * 0.85 + s.gear * 0.55 +
    (s.airbrake ? 2.6 : 0) + Math.abs(s.roll) * 0.35;
  const gravityAlongPath = -9.81 * Math.sin(s.pitch);
  s.speed += (thrust - drag + gravityAlongPath) * dt;
  if (s.onGround) s.speed -= s.speed * dt * 0.13 + (s.throttle < 0.05 ? dt * 2.2 : 0);
  s.speed = SW.clamp(s.speed, 0, 112);
  if (!s.onGround && s.speed > 14) {
    const turnRate = SW.clamp(Math.tan(s.roll) * 9.81 / Math.max(20, s.speed), -0.85, 0.85);
    s.heading += turnRate * dt + input.rudder * dt * 0.22 * authority;
  } else if (s.onGround && s.speed > 3) {
    s.heading += input.rudder * dt * 0.35 + input.roll * dt * 0.18;
  }
  s.gForce = 1 / Math.max(0.35, Math.cos(s.roll)) + Math.max(0, input.pitch) * 0.4;
  const liftSink = s.stalled ? 7.5 : Math.max(0, 30 - s.speed) * 0.10 - s.flap * 0.7;
  s.vy = Math.sin(s.pitch) * s.speed - (s.onGround ? 0 : liftSink);
  const gust = env.turbulence || 0;
  const t = env.time || 0;
  const gustX = Math.sin(t * 1.7 + s.z * 0.004) * gust, gustZ = Math.cos(t * 1.3 + s.x * 0.003) * gust;
  const buffetShake = s.buffet * Math.sin(t * 47) * 0.6;
  s.windX = (env.windX || 0) + gustX; s.windZ = (env.windZ || 0) + gustZ;
  const horiz = Math.cos(s.pitch) * s.speed;
  s.x += (Math.sin(s.heading) * horiz + s.windX * (s.onGround ? 0.12 : 1)) * dt;
  s.z += (-Math.cos(s.heading) * horiz + s.windZ * (s.onGround ? 0.12 : 1)) * dt;
  s.y += (s.vy + buffetShake) * dt;
  if (s.y > 950) { s.y = 950; s.pitch = Math.min(s.pitch, 0); }
  const bound = 3300;
  s.x = SW.clamp(s.x, -bound, bound); s.z = SW.clamp(s.z, -bound, bound);
  return events;
};
SW.landingGradeFpmCentrelineAlignment = function landingGradeSilkFirmHard(s, near) {
  const fpm = Math.round(-s.vy * 196.85);
  const alignDeg = Math.abs(SW.deg(SW.wrapAngle(s.heading - near.rw.heading)));
  const align = Math.min(alignDeg, Math.abs(180 - alignDeg));
  const centre = Math.abs(near.side);
  let points = 900 - Math.max(0, fpm - 90) * 1.1 - centre * 14 - align * 16 -
    Math.max(0, s.speed - 42) * 9 - (s.gear < 0.5 ? 350 : 0);
  points = Math.max(0, Math.round(points));
  const label = fpm <= 170 && centre <= 6 && align <= 6 ? 'SILK LANDING' :
    fpm <= 320 ? 'SMOOTH LANDING' : fpm <= 520 ? 'FIRM LANDING' : 'HARD LANDING';
  return { fpm, centre: Math.round(centre), align: Math.round(align), points, label };
};
SW.medalForScoreGoldSilverBronze = function medalForScore(score, gold, silver, bronze) {
  return score >= gold ? 'GOLD' : score >= silver ? 'SILVER' : score >= bronze ? 'BRONZE' : 'NO MEDAL';
};

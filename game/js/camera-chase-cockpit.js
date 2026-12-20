'use strict';
/* Camera rig: spring chase cam with speed FOV, cockpit cam over lit gauges, partial roll follow. */
SW.newCameraChaseCockpit = function newCameraSpringFov() {
  return { mode: 'chase', pos: [0, 40, 1400], heading: 0, pitch: 0, roll: 0, fov: 1.08, shake: 0 };
};
SW.updateCameraChaseCockpit = function updateCameraSpringLookAhead(cam, s, dt, time) {
  const speedFov = 1.05 + SW.clamp((s.speed - 45) / 220, 0, 0.22);
  cam.fov += (speedFov - cam.fov) * Math.min(1, dt * 2);
  const basis = SW.basisFromHeadingPitchRoll(s.heading, s.pitch, s.roll);
  let eye, fwd, right, up;
  if (cam.mode === 'cockpit') {
    eye = [s.x + basis.fwd[0] * 3.4 + basis.up[0] * 1.9,
      s.y + basis.fwd[1] * 3.4 + basis.up[1] * 1.9,
      s.z + basis.fwd[2] * 3.4 + basis.up[2] * 1.9];
    fwd = basis.fwd; right = basis.right; up = basis.up;
    cam.pos = eye;
  } else {
    const back = 23, lift = 6.5;
    const desired = [s.x - basis.fwd[0] * back + basis.up[0] * lift + basis.right[0] * 4.2,
      s.y - basis.fwd[1] * back + lift, s.z - basis.fwd[2] * back + basis.up[2] * lift + basis.right[2] * 4.2];
    const k = 1 - Math.exp(-dt * 5.5);
    cam.pos = cam.pos.map((v, i) => v + (desired[i] - v) * k);
    const ground = Math.max(0, SW.terrainHeightCollision(cam.pos[0], cam.pos[2])) + 3;
    if (cam.pos[1] < ground) cam.pos[1] = ground;
    const look = [s.x + basis.fwd[0] * 38, s.y + basis.fwd[1] * 38 + 1, s.z + basis.fwd[2] * 38];
    fwd = [look[0] - cam.pos[0], look[1] - cam.pos[1], look[2] - cam.pos[2]];
    const fl = Math.sqrt(fwd[0] ** 2 + fwd[1] ** 2 + fwd[2] ** 2) || 1;
    fwd = fwd.map(v => v / fl);
    const camBasis = SW.basisFromHeadingPitchRoll(s.heading, Math.asin(SW.clamp(fwd[1], -1, 1)), s.roll * 0.45);
    right = camBasis.right; up = camBasis.up;
    /* Re-orthogonalise fwd against rolled right/up for a stable horizon. */
    fwd = [up[1] * right[2] - up[2] * right[1], up[2] * right[0] - up[0] * right[2],
      up[0] * right[1] - up[1] * right[0]];
  }
  const shake = (s.buffet || 0) * 0.35 + cam.shake;
  cam.shake = Math.max(0, cam.shake - dt * 2.2);
  const eyeShaken = [cam.pos[0] + Math.sin(time * 53) * shake,
    cam.pos[1] + Math.cos(time * 61) * shake, cam.pos[2] + Math.sin(time * 47) * shake];
  return { cam: eyeShaken, fwd, right, up, fov: cam.fov };
};
SW.snapCameraBehindAircraft = function snapCameraForSortieStart(cam, s) {
  const basis = SW.basisFromHeadingPitchRoll(s.heading, s.pitch, 0);
  cam.pos = [s.x - basis.fwd[0] * 23, s.y + 6.5, s.z - basis.fwd[2] * 23];
};

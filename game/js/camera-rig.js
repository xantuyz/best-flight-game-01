'use strict';
/* Camera rig: spring-lagged chase view and cockpit view that never fight the
   pilot, with speed-sensitive field of view and gentle stall buffet. */
window.SW = window.SW || {};

SW.CameraRig = class CameraRig {
  constructor() {
    this.mode = 'chase';            // 'chase' or 'cockpit'
    this.eye = [0, 120, 0];
    this.target = [0, 100, -100];
    this.fov = 62;
    this.shake = 0;
  }
  toggle() {
    this.mode = this.mode === 'chase' ? 'cockpit' : 'chase';
    return this.mode;
  }
  /* Advance the camera toward its ideal pose; returns view-projection matrix. */
  update(state, aspect, dt, time) {
    const basis = SW.aircraftBasis(state);
    const pos = [state.x, state.y, state.z];
    let idealEye, idealTarget, upHint;
    const rollRad = SW.rad(state.roll);
    if (this.mode === 'cockpit') {
      idealEye = [
        pos[0] + basis.up[0] * 1.55 - basis.forward[0] * 0.4,
        pos[1] + basis.up[1] * 1.55 - basis.forward[1] * 0.4,
        pos[2] + basis.up[2] * 1.55 - basis.forward[2] * 0.4,
      ];
      idealTarget = [
        idealEye[0] + basis.forward[0] * 220,
        idealEye[1] + basis.forward[1] * 220 - 4,
        idealEye[2] + basis.forward[2] * 220,
      ];
      upHint = basis.up;
      this.eye = idealEye;
      this.target = idealTarget;
    } else {
      const back = 35, height = 10.5;
      const flatHeading = SW.rad(state.heading);
      const behindX = -Math.sin(flatHeading), behindZ = Math.cos(flatHeading);
      idealEye = [
        pos[0] + behindX * back - basis.right[0] * Math.sin(rollRad) * 5,
        pos[1] + height + Math.sin(SW.rad(state.pitch)) * -7,
        pos[2] + behindZ * back - basis.right[2] * Math.sin(rollRad) * 5,
      ];
      // Never sink the chase camera into a hillside.
      const floorY = Math.max(SW.terrainHeight(idealEye[0], idealEye[2]), 0) + 4;
      idealEye[1] = Math.max(idealEye[1], floorY);
      idealTarget = [
        pos[0] + basis.forward[0] * 46,
        pos[1] + 2.5 + basis.forward[1] * 30,
        pos[2] + basis.forward[2] * 46,
      ];
      // Camera rolls only part-way with the aircraft, so the horizon stays kind.
      upHint = [
        -Math.sin(rollRad * 0.42) * Math.cos(flatHeading),
        Math.cos(rollRad * 0.42),
        -Math.sin(rollRad * 0.42) * Math.sin(flatHeading),
      ];
      const lag = 1 - Math.exp(-dt * 4.2);
      for (let i = 0; i < 3; i++) {
        this.eye[i] += (idealEye[i] - this.eye[i]) * lag;
        this.target[i] += (idealTarget[i] - this.target[i]) * Math.min(1, lag * 1.7);
      }
    }
    // Stall buffet and touchdown thump shake the view a little.
    this.shake = Math.max(0, this.shake - dt * 2.4);
    const buffet = state.stalled ? 0.35 : 0;
    const shakeAmp = this.shake + buffet;
    const eye = [
      this.eye[0] + Math.sin(time * 47) * shakeAmp * 0.22,
      this.eye[1] + Math.sin(time * 59 + 1.3) * shakeAmp * 0.30,
      this.eye[2] + Math.cos(time * 53) * shakeAmp * 0.22,
    ];
    const targetFov = 60 + SW.clamp((state.speed - 38) / 54, 0, 1) * 13;
    this.fov += (targetFov - this.fov) * Math.min(1, dt * 2.5);
    const projection = SW.mat4.perspective(this.fov, aspect, 0.6, 16000);
    const view = SW.mat4.lookAt(eye, this.target, upHint);
    this.eyeNow = eye;
    this.upHint = upHint;
    return SW.mat4.multiply(projection, view);
  }
  thump(amount) { this.shake = Math.min(1.6, this.shake + amount); }
  snapTo(state) {
    // Place the camera instantly (sortie start, screenshot poses).
    const flatHeading = SW.rad(state.heading);
    this.eye = [
      state.x - Math.sin(flatHeading) * 35,
      state.y + 10.5,
      state.z + Math.cos(flatHeading) * 35,
    ];
    this.target = [state.x, state.y + 2.5, state.z];
  }
};

/* Project a world point to screen pixels for the ring direction arrow. */
SW.projectToScreen = function projectToScreen(viewProjection, point, width, height) {
  const m = viewProjection;
  const x = m[0] * point[0] + m[4] * point[1] + m[8] * point[2] + m[12];
  const y = m[1] * point[0] + m[5] * point[1] + m[9] * point[2] + m[13];
  const w = m[3] * point[0] + m[7] * point[1] + m[11] * point[2] + m[15];
  if (w <= 0.1) return { x: width / 2, y: height / 2, behind: true, w };
  return {
    x: (x / w * 0.5 + 0.5) * width,
    y: (0.5 - y / w * 0.5) * height,
    behind: false, w,
  };
};

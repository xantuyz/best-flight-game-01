'use strict';
/* Main loop: fixed-timestep simulation, menu/demo/flying/results states,
   autopilot demo flight and the full WebGL scene assembly. */
window.SW = window.SW || {};

const SUN_DIRECTION = [-0.62, 0.34, -0.45]; // golden hour, west-northwest

class SablewingGame {
  constructor() {
    this.worldCanvas = document.getElementById('world-canvas');
    this.hudCanvas = document.getElementById('hud-canvas');
    this.renderer = new SW.Renderer(this.worldCanvas);
    this.hud = new SW.HudInstruments(this.hudCanvas);
    this.camera = new SW.CameraRig();
    this.audio = new SW.AudioSynth();
    this.mode = 'menu';            // menu | flying | paused | results
    this.demo = false;
    this.sortieIndex = 0;
    this.time = 0;
    this.accumulator = 0;
    this.lastFrame = performance.now();
    this.landingPopup = null;
    this.toastUntil = 0;
    this.shotPose = null;
    this.buildScene();
    this.input = new SW.InputControls(this.worldCanvas, {
      onFirstGesture: () => this.audio.unlock(),
      onFlaps: () => this.cycleFlaps(),
      onGear: () => this.toggleGear(),
      onCamera: () => { if (this.mode === 'flying') this.toast('Camera: ' + this.camera.toggle()); },
      onPause: () => this.togglePause(),
      onRestart: () => { if (this.mode === 'flying' || this.mode === 'paused') this.startSortie(this.sortieIndex, this.demo); },
      onMute: () => this.setMuted(this.audio.toggleMute()),
      onConfirm: () => {
        if (this.mode === 'menu') this.startSortie(this.sortieIndex, false);
        else if (this.mode === 'results') this.startSortie(this.sortieIndex, false);
      },
    });
    this.bindMenu();
    this.startDemoBackdrop();
    this.applyUrlPose();
    requestAnimationFrame((t) => this.frame(t));
  }
  buildScene() {
    const r = this.renderer;
    this.meshes = {
      terrain: r.upload(SW.buildTerrainMesh(150)),
      sea: r.upload(SW.buildSeaMesh(48)),
      props: r.upload(SW.buildWorldProps()),
      clouds: r.upload(SW.buildClouds()),
      smoke: r.upload(SW.buildSmoke(0), true),
      body: r.upload(SW.buildAircraftBody()),
      nose: r.upload(SW.buildAircraftNose()),
      prop: r.upload(SW.buildPropeller()),
      propDisc: r.upload(SW.buildPropDisc()),
      gear: r.upload(SW.buildLandingGear()),
      flaps: r.upload(SW.buildFlaps()),
      rotor: r.upload(SW.buildWindmillRotor()),
      ringNext: r.upload(SW.buildRouteRing(21, [1.0, 0.42, 0.34], 0.95)),
      ringFuture: r.upload(SW.buildRouteRing(21, [1.0, 0.75, 0.55], 0.35)),
      ringPassed: r.upload(SW.buildRouteRing(21, [0.25, 0.95, 0.65], 0.55)),
    };
  }
  bindMenu() {
    document.querySelectorAll('.sortie-card').forEach((card) => {
      card.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.click();
        this.startSortie(Number(card.dataset.sortie), false);
      });
    });
    document.getElementById('demo-button').addEventListener('click', () => {
      this.audio.unlock();
      this.startSortie(0, true);
      this.toast('Demo flight — press P for menu options, R to restart');
    });
    document.getElementById('sound-button').addEventListener('click', (event) => {
      this.audio.unlock();
      const muted = this.audio.toggleMute();
      event.target.textContent = 'Sound: ' + (muted ? 'off' : 'on');
    });
    document.getElementById('resume-button').addEventListener('click', () => this.togglePause());
    document.getElementById('restart-button').addEventListener('click', () =>
      this.startSortie(this.sortieIndex, this.demo));
    document.getElementById('quit-button').addEventListener('click', () => this.showMenu());
    document.getElementById('again-button').addEventListener('click', () =>
      this.startSortie(this.sortieIndex, false));
    document.getElementById('next-button').addEventListener('click', () =>
      this.startSortie(Math.min(3, this.sortieIndex + 1), false));
    document.getElementById('menu-button').addEventListener('click', () => this.showMenu());
    this.refreshMedals();
  }
  refreshMedals() {
    for (let i = 0; i < 3; i++) {
      const el = document.getElementById('medal-' + i);
      if (!el) continue;
      try {
        const medal = window.localStorage.getItem('sablewing-medal-' + i);
        el.textContent = medal || 'No medal yet';
      } catch (err) { el.textContent = 'No medal yet'; }
    }
  }
  setMuted(muted) {
    document.getElementById('sound-button').textContent = 'Sound: ' + (muted ? 'off' : 'on');
    this.toast(muted ? 'Sound off' : 'Sound on');
  }
  toast(text) {
    const el = document.getElementById('toast');
    el.textContent = text;
    el.classList.add('show');
    this.toastUntil = this.time + 3.4;
  }
  showMenu() {
    this.mode = 'menu';
    this.demo = false;
    document.getElementById('main-menu').hidden = false;
    document.getElementById('pause-panel').hidden = true;
    document.getElementById('results-panel').hidden = true;
    this.refreshMedals();
    this.startDemoBackdrop();
  }
  startDemoBackdrop() {
    // The menu backdrop is the real game flown by the autopilot.
    this.mission = new SW.Mission(0);
    this.state = SW.newFlightState({ x: -300, y: 150, z: 980, heading: 285,
      speed: 54, fuel: 250, onGround: false });
    this.state.throttle = 0.72;
    this.mission.nextRing = 5;
    this.mission.ringsPassed = 5;
    this.mission.rings.forEach((r, i) => { r.passed = i < 5; });
    this.renderer.dusk = SW.SORTIES[0].dusk;
    this.camera.mode = 'chase';
    this.camera.snapTo(this.state);
  }
  startSortie(index, demo) {
    this.sortieIndex = index;
    this.demo = !!demo;
    this.mission = new SW.Mission(index);
    this.state = SW.newFlightState(this.mission.sortie.start);
    if (this.state.onGround) this.state.y = SW.RUNWAYS[0].elevation + SW.GEAR_HEIGHT;
    this.renderer.dusk = this.mission.sortie.dusk;
    this.camera.mode = 'chase';
    this.camera.snapTo(this.state);
    this.input.centreMouse();
    this.landingPopup = null;
    this.mode = 'flying';
    document.getElementById('main-menu').hidden = true;
    document.getElementById('pause-panel').hidden = true;
    document.getElementById('results-panel').hidden = true;
    this.toast(this.mission.sortie.briefing);
  }
  togglePause() {
    if (this.mode === 'flying') {
      this.mode = 'paused';
      document.getElementById('pause-panel').hidden = false;
    } else if (this.mode === 'paused') {
      this.mode = 'flying';
      document.getElementById('pause-panel').hidden = true;
    }
  }
  cycleFlaps() {
    if (this.mode !== 'flying') return;
    this.state.flaps = (this.state.flaps + 1) % 3;
    this.toast('Flaps ' + this.state.flaps + (this.state.flaps ? ' — more lift, more drag' : ' up'));
  }
  toggleGear() {
    if (this.mode !== 'flying' || this.state.onGround) return;
    this.state.gearDown = !this.state.gearDown;
    this.toast('Gear ' + (this.state.gearDown ? 'down' : 'up'));
  }
  /* Autopilot for the demo flight: steer to the next ring, then land. */
  autopilotInput() {
    const state = this.state;
    const target = this.mission.currentRing();
    let tx, ty, tz, desiredSpeed = 52;
    if (target) { tx = target.x; ty = target.y; tz = target.z; this.finalFrame = null; }
    else {
      const runway = SW.RUNWAYS.find((r) => r.name === this.mission.sortie.targetRunway) ||
        SW.RUNWAYS[0];
      const h = SW.rad(runway.heading);
      const approach = 620;
      tx = runway.x - Math.sin(h) * approach;
      tz = runway.z + Math.cos(h) * approach;
      ty = runway.elevation + 85;
      const frame = SW.runwayFrame(runway, state.x, state.z);
      const aligned = Math.abs(frame.lateral) < 150 && frame.along < 260;
      this.finalFrame = aligned ? frame : null;
      this.finalRunway = runway;
      if (aligned) {
        // Aim past the touchdown zone so heading stays aligned through landing.
        tx = runway.x + Math.sin(h) * 140;
        tz = runway.z - Math.cos(h) * 140;
        ty = runway.elevation + 4;
      } else {
        // Fly to the approach fix first: a proper circuit, not a dive at the strip.
        tx = runway.x - Math.sin(h) * 980;
        tz = runway.z + Math.cos(h) * 980;
        ty = runway.elevation + 155;
        desiredSpeed = 46;
      }
      desiredSpeed = 37;
      state.gearDown = true;
      state.flaps = 2;
    }
    const dx = tx - state.x, dz = tz - state.z, dy = ty - state.y;
    const desiredHeading = (SW.deg(Math.atan2(dx, -dz)) + 360) % 360;
    let headingError = ((desiredHeading - state.heading + 540) % 360) - 180;
    const distToTarget = Math.hypot(dx, dz);
    // Slow down for hard turns so the demo plane can actually make the ring.
    if (Math.abs(headingError) > 55) desiredSpeed = Math.min(desiredSpeed, 35);
    else if (Math.abs(headingError) > 28) desiredSpeed = Math.min(desiredSpeed, 43);
    let desiredPitch = SW.clamp(SW.deg(Math.atan2(dy, distToTarget)),
      target ? -13 : -9, 15);
    if (!target && distToTarget < 300 && state.y < ty + 11) desiredPitch = 4; // flare
    if (!target && this.finalFrame) {
      // Glidepath: altitude should shrink with distance to the threshold.
      const glideAlt = this.finalRunway.elevation + 4 +
        Math.max(0, -this.finalFrame.along) * 0.085;
      desiredPitch = SW.clamp((glideAlt - state.y) / 10, -10, 7);
      if (state.y < this.finalRunway.elevation + 10) desiredPitch = 2; // flare
    }
    if (!target && !this.finalFrame && state.y < ty + 40) {
      desiredPitch = Math.max(desiredPitch, 7); // climb away on a go-around
    }
    if (target && this.mission.nextRing >= this.mission.rings.length - 1) {
      desiredSpeed = Math.min(desiredSpeed, 43); // slow early for the landing
    }
    // Terrain avoidance on the route: climb over a rising flank, not into it.
    // (Skipped on final approach, where descending toward the strip is the job.)
    const aheadX = state.x + Math.sin(SW.rad(state.heading)) * 200;
    const aheadZ = state.z - Math.cos(SW.rad(state.heading)) * 200;
    if (target && !state.onGround &&
        state.y < SW.terrainHeight(aheadX, aheadZ) + 58) {
      desiredPitch = Math.max(desiredPitch, 13);
    }
    let throttleDelta = 0;
    if (state.onGround) {
      throttleDelta = 0.8;
      return { pitch: state.speed > 34 ? 0.75 : 0, roll: 0,
        rudder: SW.clamp(headingError / 30, -1, 1), throttleDelta, brake: false };
    }
    if (state.speed < desiredSpeed - 3) throttleDelta = 0.65;
    else if (state.speed > desiredSpeed + 4) throttleDelta = -0.9;
    return {
      pitch: SW.clamp((desiredPitch - state.pitch) / 8, -1, 1),
      roll: SW.clamp((SW.clamp(headingError * 1.9,
        !target && this.finalFrame ? -19 : -56,
        !target && this.finalFrame ? 19 : 56) - state.roll) / 20, -1, 1),
      rudder: SW.clamp(headingError / 90, -0.5, 0.5), throttleDelta,
      brake: state.speed > desiredSpeed + (target ? 8 : 3),
    };
  }
  stepSimulation(dt) {
    const flying = this.mode === 'flying';
    const menuDemo = this.mode === 'menu';
    if (!flying && !menuDemo) return;
    const input = (this.demo || menuDemo) ? this.autopilotInput() : this.input.sample();
    this.lastInput = input;
    const wind = SW.windAt(this.mission.sortie, this.time);
    const events = SW.stepFlight(this.state, input, { wind }, dt);
    const notes = this.mission.update(this.state, events, dt);
    for (const event of events) {
      if (event.type === 'touchdown') {
        this.audio.touchdownThud(event.grade.sinkFpm > 420);
        this.camera.thump(event.grade.sinkFpm > 420 ? 0.9 : 0.4);
        this.landingPopup = { grade: event.grade, until: this.time + 5 };
      }
      if (event.type === 'crash') { this.audio.crashNoise(); this.camera.thump(1.5); }
      if (event.type === 'damage' && event.amount > 8) this.camera.thump(0.6);
      if (event.type === 'takeoff' && flying && !this.demo) this.toast('Airborne — climb to the first ring');
    }
    for (const note of notes) {
      if (note.type === 'ring') {
        this.audio.ringChime();
        if (flying) this.toast('Ring ' + note.passed +
          (note.total ? ' / ' + note.total : '') + '  +' + (300 + note.centreBonus));
      }
      if (note.type === 'depot') {
        this.audio.depotChime();
        if (flying) this.toast(note.name + ': fuel topped up');
      }
      if (note.type === 'toast' && flying) this.toast(note.text);
      if (note.type === 'finished' && flying && !this.demo) this.showResults();
      if (note.type === 'finished' && (this.demo || menuDemo)) {
        this.startSortie(this.sortieIndex, this.demo);
        if (menuDemo) { this.mode = 'menu'; this.startDemoBackdrop(); }
      }
    }
    this.audio.update(this.state, dt);
  }
  showResults() {
    this.mode = 'results';
    const mission = this.mission;
    const titles = {
      delivered: 'Mail delivered!', crashed: 'The mail went down',
      ditched: 'Ditched safely', failed: 'Out of fuel',
    };
    document.getElementById('results-eyebrow').textContent =
      mission.sortie.name.toUpperCase();
    document.getElementById('results-title').textContent = titles[mission.outcome] || 'Sortie over';
    const grade = mission.landingGrade;
    const lines = [
      'Rings cleared: ' + mission.ringsPassed + ' / ' + mission.rings.length,
      grade ? 'Landing: ' + grade.label + ' (' + grade.sinkFpm + ' fpm, +' + grade.total + ')'
        : 'Landing: none',
      'Fuel left: ' + Math.round(this.state.fuel / this.state.fuelMax * 100) +
        '% · Hull: ' + Math.round(this.state.hull) + '%',
    ];
    if (mission.outcome === 'delivered') {
      lines.push('Time bonus +' + mission.breakdown.timeBonus +
        ' · Fuel bonus +' + mission.breakdown.fuelBonus +
        ' · Hull bonus +' + mission.breakdown.hullBonus);
    }
    const medal = mission.medal();
    document.getElementById('results-lines').innerHTML =
      lines.map((line) => '<div>' + line + '</div>').join('') +
      '<div class="score-total">Score ' + mission.score + '</div>' +
      (medal ? '<div class="medal-line">' + medal + '</div>' : '');
    if (medal && medal !== 'Delivered, no medal') {
      try { window.localStorage.setItem('sablewing-medal-' + this.sortieIndex, medal); }
      catch (err) { /* private mode: medals simply do not persist */ }
    }
    document.getElementById('results-panel').hidden = false;
  }
  /* Screenshot poses are a demo feature: real game state, frozen mid-flight. */
  applyUrlPose() {
    const params = new URLSearchParams(window.location.search);
    const shot = params.get('shot');
    if (!shot) return;
    const poses = {
      1: { sortie: 0, camera: 'chase', ringsPassed: 6, score: 2710, time: 184,
        state: { x: -1192, y: 236, z: 851, heading: 320, pitch: 3, roll: -15,
          speed: 55, throttle: 0.72, fuel: 183 } },
      2: { sortie: 2, camera: 'cockpit', ringsPassed: 4, score: 1450, time: 96,
        state: { x: 600, y: 66, z: -520, heading: 90, pitch: -4, roll: 2,
          speed: 38, throttle: 0.34, fuel: 176, flaps: 2 } },
      3: { sortie: 1, camera: 'chase', ringsPassed: 2, score: 980, time: 88,
        state: { x: 565, y: 120, z: -35, heading: 45, pitch: 2, roll: 29,
          speed: 53, throttle: 0.78, fuel: 121 } },
      4: { sortie: 2, camera: 'chase', ringsPassed: 4, score: 1620, time: 118,
        state: { x: 1035, y: 35, z: -520, heading: 90, pitch: 5, roll: -3,
          speed: 33, throttle: 0.18, fuel: 169, flaps: 2 } },
    };
    const pose = poses[shot];
    if (!pose) return;
    this.startSortie(pose.sortie, false);
    Object.assign(this.state, pose.state);
    this.state.onGround = false;
    this.state.engineOn = true;
    this.state.gearDown = true;
    this.state.verticalSpeed = pose.state.pitch < 0 ? -2.4 : 1.2;
    this.mission.ringsPassed = pose.ringsPassed;
    this.mission.nextRing = pose.ringsPassed;
    this.mission.rings.forEach((r, i) => { r.passed = i < pose.ringsPassed; });
    this.mission.score = pose.score;
    this.mission.time = pose.time;
    this.camera.mode = pose.camera;
    this.camera.snapTo(this.state);
    if (shot === '4') {
      const grade = SW.gradeLanding(
        { ...this.state, verticalSpeed: -1.05 }, SW.RUNWAYS[1]);
      this.landingPopup = { grade, until: Number.POSITIVE_INFINITY };
    }
    document.getElementById('toast').classList.remove('show');
    this.shotPose = shot;
    this.mode = 'flying';
  }
  ringModel(ring, pulse) {
    const h = SW.rad(ring.heading);
    const forward = [Math.sin(h), 0, -Math.cos(h)];
    const right = [Math.cos(h), 0, Math.sin(h)];
    const scale = pulse || 1;
    return SW.mat4.fromBasis(
      [right[0], 0, right[2]], [0, 1, 0], [-forward[0], 0, -forward[2]],
      [ring.x, ring.y, ring.z], scale);
  }
  render() {
    const state = this.state;
    const basis = SW.aircraftBasis(state);
    const viewProjection = this.camera.update(state, this.renderer.aspect,
      this.frameDt || 0.016, this.time);
    // Sun screen position for the sky shader glow.
    const sunPoint = [
      this.camera.eyeNow[0] + SUN_DIRECTION[0] * 9000,
      this.camera.eyeNow[1] + SUN_DIRECTION[1] * 9000,
      this.camera.eyeNow[2] + SUN_DIRECTION[2] * 9000,
    ];
    const sunScreen = SW.projectToScreen(viewProjection, sunPoint, 2, 2);
    const sunClip = [sunScreen.x - 1, 1 - sunScreen.y];
    const r = this.renderer;
    r.beginFrame(this.camera.eyeNow, sunScreen.behind ? [3, 3] : sunClip);
    const identity = SW.mat4.identity();
    r.draw(this.meshes.sea, viewProjection, identity);
    r.draw(this.meshes.terrain, viewProjection, identity);
    r.draw(this.meshes.props, viewProjection, identity);
    // Route rings: passed green, next pulsing coral, future pale.
    this.mission.rings.forEach((ring, i) => {
      const dist = Math.hypot(state.x - ring.x, state.z - ring.z);
      if (dist > 5200) return;
      let mesh = this.meshes.ringFuture;
      let pulse = 1;
      if (ring.passed) mesh = this.meshes.ringPassed;
      else if (i === this.mission.nextRing) {
        mesh = this.meshes.ringNext;
        pulse = 1 + Math.sin(this.time * 3.4) * 0.045;
      }
      r.draw(mesh, viewProjection, this.ringModel(ring, pulse));
    });
    // Fuel depot marker rings hover over the tanks.
    for (const depot of SW.FUEL_DEPOTS) {
      const marker = { x: depot.x, y: (depot.y || 0) + 52, z: depot.z, heading: 0 };
      r.draw(this.meshes.ringFuture, viewProjection,
        this.ringModel(marker, 0.55 + Math.sin(this.time * 2.2) * 0.04));
    }
    for (const mill of SW.WINDMILLS) {
      const rotorModel = SW.mat4.multiply(
        SW.mat4.translate(mill.x, (mill.y || 0) + 33, mill.z - 5.2),
        SW.mat4.rotateZ(SW.deg(this.time * 0.55) % 360));
      r.draw(this.meshes.rotor, viewProjection, rotorModel);
    }
    // Aircraft (or just its nose from the cockpit seat).
    const aircraftModel = SW.mat4.fromBasis(basis.right, basis.up, basis.back,
      [state.x, state.y, state.z], 1);
    if (this.camera.mode === 'cockpit') {
      r.draw(this.meshes.nose, viewProjection, aircraftModel);
    } else {
      r.draw(this.meshes.body, viewProjection, aircraftModel);
      if (state.gearDown) r.draw(this.meshes.gear, viewProjection, aircraftModel);
      if (state.flaps > 0) {
        const flapModel = SW.mat4.multiply(aircraftModel, SW.mat4.multiply(
          SW.mat4.translate(0, 1.55, 1.55), SW.mat4.rotateX(state.flaps * 17)));
        r.draw(this.meshes.flaps, viewProjection, flapModel);
      }
    }
    if (this.camera.mode !== 'cockpit') {
      const propModel = SW.mat4.multiply(aircraftModel, SW.mat4.multiply(
        SW.mat4.translate(0, 0, -6.75), SW.mat4.rotateZ(SW.deg(state.propAngle))));
      r.draw(this.meshes.prop, viewProjection, propModel);
    }
    if (state.engineOn && state.throttle > 0.25) {
      const discModel = SW.mat4.multiply(aircraftModel,
        SW.mat4.translate(0, 0, -6.8));
      r.draw(this.meshes.propDisc, viewProjection, discModel, 0.16);
    }
    r.update(this.meshes.smoke, SW.buildSmoke(this.time));
    r.draw(this.meshes.smoke, viewProjection, identity, 0.34);
    r.draw(this.meshes.clouds, viewProjection, identity, 0.82);
    const input = this.lastInput || { pitch: 0, roll: 0 };
    this.hud.draw(state, this.mission, input, viewProjection, {
      menu: this.mode === 'menu',
      demo: this.demo,
      cameraMode: this.camera.mode,
      landingPopup: this.landingPopup,
      now: this.time,
    });
  }
  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    let frameTime = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    frameTime = Math.min(frameTime, 0.25);
    this.frameDt = frameTime;
    if (!this.shotPose) {
      this.time += frameTime;
      this.accumulator += frameTime;
      const step = 1 / 60;
      let guard = 0;
      while (this.accumulator >= step && guard < 20) {
        this.stepSimulation(step);
        this.accumulator -= step;
        guard++;
      }
      if (this.toastUntil && this.time > this.toastUntil) {
        document.getElementById('toast').classList.remove('show');
        this.toastUntil = 0;
      }
    }
    this.render();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const game = new SablewingGame();
  // Small read-only handle for play-testing and screenshot tooling.
  window.SablewingPost = {
    game,
    state: () => ({ ...game.state }),
    mission: () => ({ sortie: game.mission.sortie.id, score: game.mission.score,
      ringsPassed: game.mission.ringsPassed, finished: game.mission.finished,
      outcome: game.mission.outcome, mode: game.mode }),
    start: (index) => game.startSortie(index, false),
  };
});

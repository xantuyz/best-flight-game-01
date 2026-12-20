'use strict';
/* Main loop: fixed-timestep flight, ring/cargo/depot scoring, landing grade, demo autopilot, screenshot poses. */
(function mainLoopSablewingAuroraPost() {
  const glCanvas = document.getElementById('gl-flight-scene');
  const hudCanvas = document.getElementById('glass-hud-minimap-radio');
  const hud = hudCanvas.getContext('2d');
  const renderer = SW.createRendererSkySeaFog(glCanvas);
  const audio = SW.createAudioSynthRadio();
  const staticCache = {};
  const game = {
    mode: 'menu', menuIndex: 0, mission: SW.sortiesSixMissionsFreeFlight[0],
    state: null, camera: SW.newCameraChaseCockpit(), cameraMode: 'chase',
    score: 0, ringIndex: 0, elapsed: 0, time: 0, radio: [], popup: null, result: null,
    autopilot: true, medals: {}, cargo: null, cargoDropped: false, depotsUsed: new Set(),
    landed: false, finishTimer: 0, shotRing: null, themeOverride: null, stallAlarmAt: 0, airborneFor: 0,
    currentTarget() {
      if (this.shotRing) return this.shotRing;
      if (this.ringIndex < this.mission.rings.length) {
        const r = this.mission.rings[this.ringIndex];
        return { x: r.x, y: r.y, z: r.z, label: 'NEXT RING' };
      }
      if (this.mission.cargoTarget && !this.cargoDropped)
        return { x: this.mission.cargoTarget.x, y: 120, z: this.mission.cargoTarget.z, label: 'DROP TARGET' };
      const near = SW.nearestRunwayLandingCheck(this.state.x, this.state.z);
      return { x: near.rw.x, y: near.rw.elev + 60, z: near.rw.z, label: 'LAND ' + near.rw.name.toUpperCase() };
    }
  };
  function theme() { return SW.weatherThemesStormAuroraSunset[game.themeOverride || game.mission.theme]; }
  let staticKey = null;
  function ensureStaticWorld() {
    const key = game.themeOverride || game.mission.theme;
    if (key === staticKey) return;
    staticKey = key;
    if (!staticCache[key]) {
      const b = SW.buildTerrainSeaMesh(theme().sea);
      SW.buildWorldPropsStatic(b);
      staticCache[key] = b;
    }
    renderer.setStaticWorld(staticCache[key]);
  }
  function say(line) {
    game.radio.push(line);
    if (game.radio.length > 6) game.radio.shift();
    audio.radioBlip();
  }
  function popup(title, sub, seconds) {
    game.popup = { title, sub, until: game.time + (seconds || 3.2) };
  }
  function startSortie(index, autopilot) {
    game.mission = SW.sortiesSixMissionsFreeFlight[index];
    game.menuIndex = index;
    const m = game.mission, st = m.start;
    game.state = SW.newFlightStateStallFuelHull(st.x, st.y + (st.ground ? 1 : 0), st.z, st.heading);
    game.state.speed = st.speed || 0;
    game.state.onGround = !!st.ground;
    game.state.throttle = st.ground ? 0 : 0.72;
    game.state.rpm = st.ground ? 0.07 : 0.75;
    game.state.fuel = m.fuel;
    game.state.engineOut = !!m.engineOut;
    game.state.gear = st.ground ? 1 : 0;
    game.score = 0; game.ringIndex = 0; game.elapsed = 0;
    game.cargo = null; game.cargoDropped = false; game.depotsUsed = new Set();
    game.landed = false; game.finishTimer = 0; game.result = null; game.popup = null;
    game.landRunway = null; game.landPhase = null; game.shotSlow = 0; game.shotGeese = false;
    game.shotRing = null; game.themeOverride = null;
    game.autopilot = !!autopilot;
    game.radio = [];
    say(m.radio[0]);
    const words = ('MIRA: ' + m.brief).split(' ');
    let line = '';
    for (const word of words) {
      if ((line + ' ' + word).length > 44) { say(line); line = word; }
      else line = line ? line + ' ' + word : word;
    }
    if (line) say(line);
    SW.snapCameraBehindAircraft(game.camera, game.state);
    ensureStaticWorld();
  }
  function finishSortie(title, lines, success) {
    if (game.mode === 'menu') { startSortie(0, true); game.mode = 'menu'; return; }
    const m = game.mission;
    if (success && !m.free) {
      const medal = SW.medalForScoreGoldSilverBronze(game.score, m.gold, m.silver, m.bronze);
      game.medals[m.id] = medal;
      lines.push('MEDAL ' + medal + ' · SCORE ' + game.score);
      audio.fanfare();
    }
    lines.push('Fuel ' + Math.round(game.state.fuel) + '% · Hull ' + Math.round(game.state.hull) + '%');
    game.result = { title, lines };
    game.mode = 'results';
    game.autopilot = false;
  }
  function dropCargo() {
    if (!game.mission.cargoTarget || game.cargoDropped || game.state.onGround) return;
    const s = game.state;
    game.cargoDropped = true;
    game.cargo = { x: s.x, y: s.y - 4, z: s.z, vx: Math.sin(s.heading) * s.speed,
      vz: -Math.cos(s.heading) * s.speed, vy: 0, spin: s.heading, landed: false };
    say('MIRA: Crate away! Watch the parachute.');
    popup('CARGO AWAY', 'Parachute deployed — accuracy counts', 2.4);
  }
  function autopilotInput() {
    const s = game.state;
    const input = { pitch: 0, roll: 0, rudder: 0, throttleRate: 0, airbrake: false };
    if (s.onGround) {
      if (game.landed) { input.throttleRate = -1; return input; }
      input.throttleRate = 1;
      if (s.speed > 31) input.pitch = 0.85;
      return input;
    }
    const ringsDone = game.ringIndex >= game.mission.rings.length &&
      (!game.mission.cargoTarget || game.cargoDropped);
    let target = game.currentTarget(), targetSpeed = 60;
    if (ringsDone && !game.shotRing) {
      /* Landing circuit with memory: approach gate -> final glide -> flare. */
      if (!game.landRunway) {
        /* Pick the strip + direction whose approach path clears terrain best. */
        let best = null;
        for (const rw of SW.runwaysThreeIslandStrips) {
          for (const h of [rw.heading, rw.heading + Math.PI]) {
            const gate = { x: rw.x - Math.sin(h) * 800, z: rw.z + Math.cos(h) * 800 };
            let maxTerrain = 0;
            for (let t = 0.15; t < 0.9; t += 0.15) {
              const px = gate.x + (rw.x - gate.x) * t, pz = gate.z + (rw.z - gate.z) * t;
              maxTerrain = Math.max(maxTerrain, SW.terrainHeightCollision(px, pz));
            }
            const cost = Math.hypot(s.x - gate.x, s.z - gate.z) + Math.max(0, maxTerrain - rw.elev - 55) * 9;
            if (!best || cost < best.cost) best = { rw, heading: h, cost };
          }
        }
        game.landRunway = best.rw;
        game.landHeading = best.heading;
        game.landPhase = 'gate';
      }
      const rw = game.landRunway, landHeading = game.landHeading;
      s.gear = 1; s.flap = 0.6;
      const gate = { x: rw.x - Math.sin(landHeading) * 800, z: rw.z + Math.cos(landHeading) * 800 };
      const distGate = Math.hypot(s.x - gate.x, s.z - gate.z);
      if (game.landPhase === 'gate' && distGate < 380) game.landPhase = 'final';
      if (game.landPhase === 'gate') {
        target = { x: gate.x, y: rw.elev + 125, z: gate.z };
        targetSpeed = 50;
      } else {
        const dxr = s.x - rw.x, dzr = s.z - rw.z;
        const along = dxr * Math.sin(landHeading) - dzr * Math.cos(landHeading);
        const side = dxr * Math.cos(landHeading) + dzr * Math.sin(landHeading);
        if (along > 420) { game.landPhase = 'gate'; game.landRunway = null; }
        const glideY = rw.elev + 1 + Math.max(0, -220 - along) * 0.16;
        const desiredHeading = landHeading - Math.atan2(side, 260);
        input.roll = SW.clamp(SW.wrapAngle(desiredHeading - s.heading) * 1.8, -0.8, 0.8);
        const desiredVy = SW.clamp((glideY - s.y) * 0.28, s.y < rw.elev + 20 ? -2.4 : -7.5, 2.2);
        const desiredPitch = SW.clamp(Math.asin(SW.clamp((desiredVy + s.flap * 0.7) / Math.max(30, s.speed), -0.3, 0.3)), -0.22, 0.22);
        input.pitch = SW.clamp((desiredPitch - s.pitch) * 2.6, -1, 1);
        if (s.y < rw.elev + 18 && along > -260) input.throttleRate = -1;
        else input.throttleRate = s.speed < 35 ? 0.8 : s.speed > 41 ? -0.8 : 0;
        return input;
      }
    }
    let dx = target.x - s.x, dz = target.z - s.z;
    let dist = Math.sqrt(dx * dx + dz * dz);
    /* Rejoin gate behind a missed ring instead of orbiting it. */
    if (!ringsDone && dist < 300) {
      const r = game.mission.rings[game.ringIndex];
      if (r) {
        const bearingErr = Math.abs(SW.wrapAngle(Math.atan2(dx, -dz) - s.heading));
        if (bearingErr > 1.15) {
          target = { x: r.x - Math.sin(r.heading) * 520, y: r.y + 25, z: r.z + Math.cos(r.heading) * 520 };
          dx = target.x - s.x; dz = target.z - s.z; dist = Math.sqrt(dx * dx + dz * dz);
        }
      }
    }
    const dy = target.y - s.y;
    const desiredHeading = Math.atan2(dx, -dz);
    const headingErr = SW.wrapAngle(desiredHeading - s.heading);
    input.roll = SW.clamp(headingErr * 1.7, -1, 1);
    if (Math.abs(headingErr) > 0.7) targetSpeed = Math.min(targetSpeed, 47);
    if (game.mission.id === 'canyon') targetSpeed = Math.min(targetSpeed, 52);
    let desiredPitch = SW.clamp(Math.atan2(dy, Math.max(80, dist)), -0.28, 0.30);
    const terrainAhead = SW.terrainHeightCollision(
      s.x + Math.sin(s.heading) * 240, s.z - Math.cos(s.heading) * 240);
    if (!s.onGround && terrainAhead > s.y - 80) desiredPitch = Math.max(desiredPitch, 0.20);
    input.pitch = SW.clamp((desiredPitch - s.pitch) * 2.4, -1, 1);
    if (s.speed < 40 && !ringsDone) input.pitch = Math.min(input.pitch, -0.25);
    if (!input.throttleRate)
      input.throttleRate = s.speed < targetSpeed - 3 ? 0.8 : s.speed > targetSpeed + 6 ? -0.8 : 0;
    if (game.mission.cargoTarget && !game.cargoDropped && game.ringIndex >= 2 &&
      Math.hypot(s.x - game.mission.cargoTarget.x, s.z - game.mission.cargoTarget.z) < 175) dropCargo();
    if (s.engineOut && game.elapsed > 14) { s.engineOut = false; say('MIRA: Engine relit. Welcome back.'); }
    return input;
  }
  function handleContact() {
    const s = game.state;
    const terrain = SW.terrainHeightCollision(s.x, s.z);
    const surface = Math.max(terrain, 0);
    const clearance = 3;
    if (s.y - clearance > surface) {
      if (s.onGround && s.speed > 30) {
        s.onGround = false; game.airborneFor = 0;
        say('MIRA: Airborne. Rings are coral.');
      }
      return;
    }
    const wasAirborne = !s.onGround && game.airborneFor > 2.5;
    const near = SW.nearestRunwayLandingCheck(s.x, s.z);
    if (wasAirborne) {
      const sink = -s.vy;
      if (terrain <= 0.5 && !near.onStrip) {
        if (sink > 9 || s.speed > 62) return crashSortie('CRASHED INTO THE SEA');
        s.hull = Math.max(0, s.hull - 12);
        popup('DITCHED SAFELY', 'Amphibian hull holds · score halved', 4);
        game.score = Math.round(game.score / 2);
        audio.splash();
        return finishSortie('DITCHED', ['Water landing near the shore.', 'The mail is damp but saved.'], false);
      }
      if (!near.onStrip) {
        if (sink > 8 || s.speed > 58 || Math.abs(s.roll) > 0.65)
          return crashSortie('CRASHED ON THE ISLAND');
        s.hull = Math.max(0, s.hull - 22);
        popup('ROUGH-FIELD LANDING', 'Hull ' + Math.round(s.hull) + '% — take off again', 3.6);
        audio.thud(true);
      } else {
        const grade = SW.landingGradeFpmCentrelineAlignment(s, near);
        const ringsDone = game.ringIndex >= game.mission.rings.length &&
          (!game.mission.cargoTarget || game.cargoDropped);
        if (sink > 13) return crashSortie('HARD IMPACT — HULL LOST');
        s.hull = Math.max(0, s.hull - Math.max(0, sink - 3.2) * 6);
        if (ringsDone || game.mission.free) {
          game.score += grade.points + Math.round(s.fuel * 4) + Math.round(s.hull * 3);
          popup(grade.label + ' +' + grade.points,
            'Touchdown ' + grade.fpm + ' fpm · centreline ' + grade.centre + 'm · alignment ' + grade.align + '°', 5);
          game.landed = true;
        } else {
          popup(grade.label + ' — SORTIE INCOMPLETE',
            'Touchdown ' + grade.fpm + ' fpm · finish the rings, then land', 4);
          say('MIRA: Down early. Throttle up and finish the route.');
        }
        audio.thud(sink > 4.5);
        game.camera.shake = Math.min(1.2, sink * 0.14);
      }
    }
    s.y = surface + clearance;
    s.vy = 0;
    s.onGround = true;
    if (s.pitch > 0.16 && s.speed < 34) s.pitch = 0.16;
    if (game.landed && s.speed < 9) {
      game.finishTimer += 1 / 60;
      if (game.finishTimer > 0.7) {
        const m = game.mission;
        finishSortie(m.free ? 'FREE FLIGHT LOGGED' : 'MAIL DELIVERED',
          [m.name + ' complete.', 'Rings ' + game.ringIndex + '/' + m.rings.length +
           ' · time ' + Math.floor(game.elapsed / 60) + ':' + String(Math.floor(game.elapsed % 60)).padStart(2, '0')],
          true);
      }
    }
  }
  function crashSortie(title) {
    game.state.hull = 0;
    audio.thud(true);
    finishSortie(title, ['Sablewing is down. The mail floats.', 'Rings ' + game.ringIndex + '/' + game.mission.rings.length], false);
  }
  function stepGame(dt) {
    const s = game.state, m = game.mission;
    game.time += dt;
    if (game.mode !== 'flying' && game.mode !== 'menu') return;
    if (game.mode === 'flying') game.elapsed += dt;
    const input = game.autopilot || game.mode === 'menu' ? autopilotInput() : humanInput.poll();
    s.airbrake = !!input.airbrake;
    const env = { windX: m.windX, windZ: m.windZ, turbulence: m.turbulence,
      fuelBurn: m.fuelBurn || 1, time: game.time };
    SW.stepFlightModelStallCrosswindGust(s, input, env, dt);
    if (!s.onGround) game.airborneFor += dt;
    handleContact();
    if (game.mode === 'results') return;
    /* Rings */
    if (game.ringIndex < m.rings.length) {
      const r = m.rings[game.ringIndex];
      const d = Math.sqrt((s.x - r.x) ** 2 + (s.y - r.y) ** 2 + (s.z - r.z) ** 2);
      if (d < r.r + 13) {
        const centreBonus = Math.max(0, Math.round(185 - d * 2.3));
        game.score += 250 + centreBonus;
        game.ringIndex++;
        audio.ringChime();
        popup('RING ' + game.ringIndex + '/' + m.rings.length + '  +' + (250 + centreBonus),
          game.ringIndex >= m.rings.length ? 'All rings — land on a lit strip' : 'Centre bonus ' + centreBonus, 2.2);
        if (m.radio[game.ringIndex]) say(m.radio[game.ringIndex]);
        if (m.free && game.ringIndex >= m.rings.length) {
          m.rings.push({ x: s.x + Math.sin(s.heading) * 900, y: 280 + (game.score % 90),
            z: s.z - Math.cos(s.heading) * 900, heading: s.heading, r: 34 });
        }
      }
    }
    /* Fuel depots */
    if (m.depots) m.depots.forEach((d, i) => {
      if (game.depotsUsed.has(i)) return;
      const dist = Math.sqrt((s.x - d.x) ** 2 + (s.y - d.y) ** 2 + (s.z - d.z) ** 2);
      if (dist < 46) {
        game.depotsUsed.add(i);
        s.fuel = Math.min(100, s.fuel + 38);
        popup('FUEL DEPOT +38%', 'Teal gate topped the tanks', 2.6);
        say('MIRA: Fuel aboard. Clever route.');
        audio.ringChime();
      }
    });
    /* Cargo physics */
    if (game.cargo && !game.cargo.landed) {
      const c = game.cargo;
      c.vy = Math.max(-9, c.vy - 16 * dt);
      c.vx *= (1 - dt * 0.55); c.vz *= (1 - dt * 0.55);
      c.x += (c.vx + m.windX * 0.6) * dt; c.z += (c.vz + m.windZ * 0.6) * dt; c.y += c.vy * dt;
      const ground = Math.max(0, SW.terrainHeightCollision(c.x, c.z));
      if (c.y <= ground + 1.5) {
        c.y = ground + 1.5; c.landed = true;
        const t = m.cargoTarget;
        const miss = Math.round(Math.sqrt((c.x - t.x) ** 2 + (c.z - t.z) ** 2));
        const pts = Math.max(0, 700 - miss * 6);
        game.score += pts;
        popup('CARGO ' + miss + 'm FROM TARGET  +' + pts,
          miss < 40 ? 'Bullseye drop, harbour cheers' : 'Crate recovered by boat', 3.6);
        say('MIRA: Drop scored ' + pts + '. Now land her.');
      }
    }
    if (s.stalled && game.time > game.stallAlarmAt) {
      game.stallAlarmAt = game.time + 0.55;
      audio.stallAlarm();
    }
    if (s.hull <= 0 && game.mode === 'flying') crashSortie('HULL LOST');
    audio.update(s, theme());
  }
  function buildDynamic() {
    const b = new SW.MeshBuilderVertexColour();
    const s = game.state, m = game.mission;
    SW.buildCloudsVolcanoSmoke(b, game.time, theme().night);
    SW.buildDynamicWorldGlows(b, game, game.time);
    m.rings.forEach((r, i) => {
      if (i < game.ringIndex) return;
      const current = i === game.ringIndex;
      const pulse = current ? 0.95 + Math.sin(game.time * 5) * 0.45 : 0.35;
      b.ringGlow([r.x, r.y, r.z], r.heading, r.r,
        current ? [0.96, 0.20, 0.10] : [1.0, 0.66, 0.18], pulse);
      if (current) b.sphereGlow([r.x, r.y + r.r + 7, r.z], 2.6, [1, 0.4, 0.25], 1.5);
    });
    if (game.shotRing) b.ringGlow([game.shotRing.x, game.shotRing.y, game.shotRing.z],
      game.shotRing.heading || 0, 36, [0.96, 0.20, 0.10], 1.25);
    if (game.cargo) SW.buildCargoCrateParachute(b, game.cargo, game.time);
    if (m.geese || game.shotGeese) SW.buildGooseEscortFormation(b, s, game.time);
    if (game.cameraMode !== 'cockpit') SW.buildAircraftSablewingAmphibian(b, s, game.time);
    return b;
  }
  function rainLines(camPos) {
    if (!theme().rain) return null;
    const lines = [];
    let seed = Math.floor(game.time * 24);
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 420; i++) {
      const x = camPos[0] + (rnd() - 0.5) * 260, y = camPos[1] + (rnd() - 0.5) * 150,
        z = camPos[2] + (rnd() - 0.5) * 260;
      lines.push(x, y, z, x - 2.5, y - 11, z + 4);
    }
    return lines;
  }
  function resize() {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    glCanvas.width = Math.round(window.innerWidth * dpr * 0.66);
    glCanvas.height = Math.round(window.innerHeight * dpr * 0.66);
    hudCanvas.width = Math.round(window.innerWidth * dpr);
    hudCanvas.height = Math.round(window.innerHeight * dpr);
  }
  window.addEventListener('resize', resize);
  resize();
  const humanInput = SW.createInputMouseKeyboard(code => {
    audio.start();
    const s = game.state;
    if (code === 'MouseDown') return;
    if (game.mode === 'menu') {
      if (code === 'ArrowDown') game.menuIndex = (game.menuIndex + 1) % 7;
      else if (code === 'ArrowUp') game.menuIndex = (game.menuIndex + 6) % 7;
      else if (code === 'Enter') { startSortie(game.menuIndex, false); game.mode = 'flying'; }
      else if (code === 'KeyD') { startSortie(game.menuIndex, true); game.mode = 'flying'; }
      else if (/^Digit[1-7]$/.test(code)) game.menuIndex = Number(code.slice(5)) - 1;
      return;
    }
    if (/^Digit[1-7]$/.test(code)) {
      startSortie(Number(code.slice(5)) - 1, false); game.mode = 'flying'; return;
    }
    switch (code) {
      case 'KeyC':
        game.cameraMode = game.cameraMode === 'chase' ? 'cockpit' : 'chase';
        game.camera.mode = game.cameraMode;
        say('MIRA: ' + (game.cameraMode === 'cockpit' ? 'Cockpit gauges lit.' : 'Chase view.'));
        break;
      case 'KeyP': case 'Escape':
        game.mode = game.mode === 'paused' ? 'flying' : 'paused'; break;
      case 'KeyR': startSortie(game.menuIndex, false); game.mode = 'flying'; break;
      case 'KeyM': popup(audio.toggleMute() ? 'SOUND OFF' : 'SOUND ON', 'M toggles audio', 1.6); break;
      case 'KeyF': s.flap = s.flap >= 0.99 ? 0 : s.flap + 0.5; say('MIRA: Flap ' + Math.round(s.flap * 100) + '%.'); break;
      case 'KeyG': s.gear = s.gear > 0.5 ? 0 : 1; say('MIRA: Gear ' + (s.gear ? 'down, three greens.' : 'up.')); break;
      case 'KeyB': dropCargo(); break;
      case 'KeyE':
        if (s.engineOut) { s.engineOut = false; say('MIRA: Engine relit!'); popup('ENGINE RELIT', 'Throttle answers again', 2.4); }
        break;
      case 'Enter':
        if (game.mode === 'results') {
          startSortie((game.menuIndex + 1) % 7, false); game.mode = 'flying';
        }
        break;
    }
  });
  /* Screenshot poses are a real demo feature: ?shot=1..4 stages the autopilot. */
  function stageShot(n) {
    game.mode = 'flying';
    game.autopilot = true;
    if (n === 1) {
      startSortie(0, true); game.themeOverride = 'golden'; ensureStaticWorld();
      Object.assign(game.state, { x: 330, y: 270, z: 430, heading: -0.80, pitch: 0.05, roll: -0.28,
        speed: 60, throttle: 0.8, rpm: 0.85, gear: 0, flap: 0, onGround: false, fuel: 88, hull: 100 });
      game.shotRing = { x: 122, y: 315, z: 228, heading: -0.80, label: 'NEXT RING' };
      game.ringIndex = 2; game.score = 1240; game.elapsed = 96;
      game.radio = ['MIRA: Dawn patrol. Rings lit coral.',
        'MIRA: Volcano on the nose, mail in the back.', 'MIRA: Thread the coral ring, then home.'];
      popup('RING 3/6  +390', 'Centre bonus 140 · volcano ahead', 30);
    } else if (n === 2) {
      startSortie(3, true);
      Object.assign(game.state, { x: 1160, y: 140, z: -250, heading: Math.PI / 2, pitch: -0.06, roll: 0.04,
        speed: 45, throttle: 0.5, rpm: 0.58, gear: 1, flap: 0.6, onGround: false, fuel: 64, hull: 96 });
      game.cameraMode = 'cockpit'; game.camera.mode = 'cockpit';
      game.ringIndex = 3; game.score = 1510; game.elapsed = 143;
      game.radio = ['MIRA: Storm cell over Eastfield. Gusts to 30.',
        'MIRA: PAPI two white, two red — on glide.', 'MIRA: Rain on the canopy, runway ahead.'];
      popup('STORM APPROACH', 'Gear down · flap 60% · PAPI on glide', 30);
    } else if (n === 3) {
      startSortie(4, true);
      Object.assign(game.state, { x: -560, y: 345, z: -120, heading: 1.85, pitch: 0.03, roll: 0.34,
        speed: 59, throttle: 0.78, rpm: 0.84, gear: 0, flap: 0, onGround: false, fuel: 82, hull: 100 });
      game.shotGeese = true;
      game.ringIndex = 2; game.score = 1320; game.elapsed = 121;
      game.radio = ['MIRA: Aurora dancing. Geese aboard.',
        'MIRA: Night mail, stars for company.', 'MIRA: Runway lights are your harbour.'];
      popup('AURORA NIGHT MAIL', 'Goose escort formed up', 30);
    } else {
      startSortie(2, true);
      const x = 330;
      Object.assign(game.state, { x, y: 190, z: SW.canyonCentreZ(x), heading: Math.PI / 2, pitch: 0.02, roll: 0.58,
        speed: 62, throttle: 0.82, rpm: 0.88, gear: 0, flap: 0, onGround: false, fuel: 79, hull: 100 });
      game.ringIndex = 2; game.score = 980; game.elapsed = 74;
      game.radio = ['MIRA: Canyon walls are close.',
        'MIRA: Roll, breathe, roll again.', 'MIRA: Sun is painting the exit gold.'];
      popup('CANYON SLALOM', 'Bank 33° · next ring in the bend', 30);
    }
    SW.snapCameraBehindAircraft(game.camera, game.state);
    game.shotSlow = 0.14;
    game.mode = 'flying';
  }
  startSortie(0, true);
  game.mode = 'menu';
  const params = new URLSearchParams(window.location.search);
  if (params.has('shot')) stageShot(SW.clamp(Number(params.get('shot')) || 1, 1, 4));
  if (params.has('sortie')) {
    startSortie(SW.clamp(Number(params.get('sortie')) || 1, 1, 7) - 1, params.has('demo'));
    game.mode = 'flying';
  }
  window.__SW_GAME = game;
  window.__SW_START = (i, demo) => { startSortie(i, demo); game.mode = 'flying'; };
  window.__SW_STEP = seconds => { for (let t = 0; t < seconds; t += 1 / 60) stepGame(1 / 60); };
  let last = performance.now(), accumulator = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = Math.min(0.5, (now - last) / 1000);
    last = now;
    accumulator += dt * (game.shotSlow || 1);
    while (accumulator >= 1 / 60) { stepGame(1 / 60); accumulator -= 1 / 60; }
    const cam = SW.updateCameraChaseCockpit(game.camera, game.state, dt, game.time);
    renderer.draw({ cam: cam.cam, fwd: cam.fwd, right: cam.right, up: cam.up, fov: cam.fov,
      theme: theme(), time: game.time, dynamic: buildDynamic(),
      rain: rainLines(cam.cam),
      flash: theme().rain ? SW.lightningFlashStorm(game.time) : 0 });
    hud.clearRect(0, 0, hudCanvas.width, hudCanvas.height);
    SW.drawGlassHudMinimapRadio(hud, hudCanvas.width, hudCanvas.height, game);
    window.__SW_READY = true;
  }
  requestAnimationFrame(frame);
})();

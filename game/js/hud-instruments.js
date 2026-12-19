'use strict';
/* HUD instruments: altitude and speed tapes, heading compass, attitude ball,
   throttle/fuel/hull bars, stall warnings and the next-ring arrow. */
window.SW = window.SW || {};

function panel(ctx, x, y, w, h, radius) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius || 10);
  ctx.fillStyle = 'rgba(6, 34, 44, 0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 201, 120, 0.75)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}
function hudText(ctx, text, x, y, size, colour, align, weight) {
  ctx.font = (weight || 800) + ' ' + size + 'px "Trebuchet MS", system-ui, sans-serif';
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText(text, x + 2, y + 2);
  ctx.fillStyle = colour || '#fff6e6';
  ctx.fillText(text, x, y);
}

SW.HudInstruments = class HudInstruments {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(this.canvas.clientWidth * dpr);
    const h = Math.floor(this.canvas.clientHeight * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    this.dpr = dpr;
  }
  draw(state, mission, input, viewProjection, options) {
    this.resize();
    const ctx = this.ctx;
    const W = this.width, H = this.height;
    const s = H / 720;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (options.menu) return;

    const speedKt = Math.round(state.speed * 1.944);
    const altFt = Math.max(0, Math.round(state.y * 3.281));
    const heading = Math.round(state.heading) % 360;

    this.drawCompass(ctx, W, s, heading);
    this.drawTape(ctx, 26 * s, H * 0.30, 92 * s, H * 0.42, s,
      'SPD', speedKt, 'kt', 12, state.stalled ? '#ff5a4e' : '#7df0d4');
    this.drawTape(ctx, W - 118 * s, H * 0.30, 92 * s, H * 0.42, s,
      'ALT', altFt, 'ft', altFt > 900 ? 200 : 100, '#ffd9a0');
    this.drawMissionBanner(ctx, s, mission, options);
    this.drawAttitude(ctx, W / 2, H - 118 * s, 54 * s, state);
    this.drawBars(ctx, W, H, s, state);
    this.drawStick(ctx, W - 92 * s, H - 118 * s, 42 * s, input);
    if (options.cameraMode === 'cockpit') this.drawCockpitPanel(ctx, W, H, s, state);
    this.drawWarnings(ctx, W, H, s, state, mission);
    this.drawRingArrow(ctx, W, H, s, state, mission, viewProjection);
    if (mission.index === 0 && mission.ringsPassed < 3 && !options.demo) {
      panel(ctx, W / 2 - 330 * s, H - 44 * s, 660 * s, 34 * s, 17 * s);
      hudText(ctx, 'Mouse steers · W/S throttle · F flaps · G gear · C camera',
        W / 2, H - 27 * s, 17 * s, '#e8f3ee');
    }
    if (options.landingPopup && options.landingPopup.until > options.now) {
      const grade = options.landingPopup.grade;
      panel(ctx, W / 2 - 260 * s, H * 0.755, 520 * s, 74 * s, 14 * s);
      hudText(ctx, grade.label.toUpperCase() + '  +' + grade.total,
        W / 2, H * 0.755 + 24 * s, 27 * s, '#ffc978');
      hudText(ctx, 'Touchdown ' + grade.sinkFpm + ' fpm · centreline bonus +' +
        grade.centreBonus, W / 2, H * 0.755 + 53 * s, 17 * s, '#e8f3ee');
    }
  }
  drawCompass(ctx, W, s, heading) {
    const w = 430 * s, x = W / 2 - w / 2, y = 16 * s, h = 52 * s;
    panel(ctx, x, y, w, h, 12 * s);
    hudText(ctx, 'HDG ' + String(heading).padStart(3, '0') + '°',
      W / 2, y + 17 * s, 24 * s, '#fff6e6');
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 8 * s, y + 30 * s, w - 16 * s, 20 * s);
    ctx.clip();
    const snapped = Math.round(heading / 10) * 10;
    for (let d = -60; d <= 60; d += 10) {
      const value = ((snapped + d) % 360 + 360) % 360;
      const px = W / 2 + (snapped + d - heading) * 3.1 * s;
      const label = value === 0 ? 'N' : value === 90 ? 'E' : value === 180 ? 'S'
        : value === 270 ? 'W' : String(value / 10);
      hudText(ctx, label, px, y + 40 * s, 15 * s,
        value % 90 === 0 ? '#ffc978' : '#bfe3da', 'center', 700);
    }
    ctx.restore();
    ctx.fillStyle = '#ff6f61';
    ctx.beginPath();
    ctx.moveTo(W / 2 - 7 * s, y + h - 2 * s);
    ctx.lineTo(W / 2 + 7 * s, y + h - 2 * s);
    ctx.lineTo(W / 2, y + h - 13 * s);
    ctx.closePath();
    ctx.fill();
  }
  drawTape(ctx, x, y, w, h, s, label, value, unit, step, colour) {
    panel(ctx, x, y, w, h, 12 * s);
    hudText(ctx, label, x + w / 2, y + 20 * s, 17 * s, '#ffc978');
    hudText(ctx, String(value), x + w / 2, y + 52 * s, 34 * s, colour);
    hudText(ctx, unit, x + w / 2, y + 78 * s, 15 * s, '#bfe3da', 'center', 700);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 6 * s, y + 92 * s, w - 12 * s, h - 100 * s);
    ctx.clip();
    const centreY = y + 92 * s + (h - 100 * s) / 2;
    for (let d = -3; d <= 3; d++) {
      const tickValue = Math.round((value + d * step) / step) * step;
      if (tickValue < 0) continue;
      const ty = centreY - d * 34 * s;
      ctx.strokeStyle = 'rgba(255,246,230,0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 12 * s, ty);
      ctx.lineTo(x + 30 * s, ty);
      ctx.stroke();
      hudText(ctx, String(tickValue), x + w - 26 * s, ty, 14 * s, '#dcefe9', 'right', 700);
    }
    ctx.restore();
  }
  drawMissionBanner(ctx, s, mission, options) {
    const w = 330 * s, x = 22 * s, y = 16 * s;
    panel(ctx, x, y, w, 96 * s, 12 * s);
    hudText(ctx, mission.sortie.name.toUpperCase(), x + 16 * s, y + 22 * s,
      17 * s, '#ffc978', 'left');
    const ringText = mission.sortie.free
      ? 'RINGS ' + mission.ringsPassed
      : 'RING ' + Math.min(mission.ringsPassed + 1, mission.rings.length) +
        ' / ' + mission.rings.length + '   ·   ' + mission.ringsPassed + ' cleared';
    hudText(ctx, ringText, x + 16 * s, y + 50 * s, 22 * s, '#fff6e6', 'left');
    const mins = Math.floor(mission.time / 60);
    const secs = Math.floor(mission.time % 60);
    hudText(ctx, 'SCORE ' + mission.score + '    ' + mins + ':' +
      String(secs).padStart(2, '0') + (options.demo ? '   ·   DEMO' : ''),
      x + 16 * s, y + 78 * s, 17 * s, '#7df0d4', 'left');
  }
  drawAttitude(ctx, cx, cy, r, state) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(-SW.rad(state.roll));
    const pitchOffset = SW.clamp(state.pitch, -30, 30) * r / 32;
    ctx.fillStyle = '#3d8fc4';
    ctx.fillRect(-r * 1.6, -r * 1.6 + pitchOffset, r * 3.2, r * 1.6);
    ctx.fillStyle = '#8a6a42';
    ctx.fillRect(-r * 1.6, pitchOffset, r * 3.2, r * 1.6);
    ctx.strokeStyle = '#fff6e6';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-r * 1.6, pitchOffset);
    ctx.lineTo(r * 1.6, pitchOffset);
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,201,120,0.9)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    // Fixed aircraft symbol over the ball.
    ctx.strokeStyle = '#ffc978';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.72, cy);
    ctx.lineTo(cx - r * 0.22, cy);
    ctx.lineTo(cx, cy + r * 0.16);
    ctx.lineTo(cx + r * 0.22, cy);
    ctx.lineTo(cx + r * 0.72, cy);
    ctx.stroke();
  }
  drawBars(ctx, W, H, s, state) {
    const x = 26 * s, y = H - 168 * s, w = 196 * s;
    panel(ctx, x, y, w + 22 * s, 142 * s, 12 * s);
    const rows = [
      ['THR', state.engineOn ? state.throttle : 0, '#ffc978',
        state.engineOn ? Math.round(state.throttle * 100) + '%' : 'OFF'],
      ['FUEL', state.fuel / state.fuelMax,
        state.fuel / state.fuelMax < 0.22 ? '#ff5a4e' : '#2ec4b6',
        Math.round(state.fuel / state.fuelMax * 100) + '%'],
      ['HULL', state.hull / 100, state.hull < 35 ? '#ff5a4e' : '#7df0d4',
        Math.round(state.hull) + '%'],
    ];
    rows.forEach(([label, frac, colour, text], i) => {
      const ry = y + 24 * s + i * 38 * s;
      hudText(ctx, label, x + 12 * s, ry, 15 * s, '#ffc978', 'left');
      ctx.fillStyle = 'rgba(255,246,230,0.18)';
      ctx.beginPath();
      ctx.roundRect(x + 62 * s, ry - 8 * s, 96 * s, 16 * s, 8 * s);
      ctx.fill();
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.roundRect(x + 62 * s, ry - 8 * s, Math.max(6 * s, 96 * s * SW.clamp(frac, 0, 1)),
        16 * s, 8 * s);
      ctx.fill();
      hudText(ctx, text, x + w + 8 * s, ry, 15 * s, '#fff6e6', 'right');
    });
    hudText(ctx, 'FLAP ' + state.flaps + '   GEAR ' + (state.gearDown ? 'DOWN' : 'UP'),
      x + 12 * s, y + 130 * s, 15 * s,
      state.gearDown ? '#7df0d4' : '#ffb3a7', 'left');
    void W;
  }
  drawStick(ctx, cx, cy, r, input) {
    ctx.strokeStyle = 'rgba(255,246,230,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r);
    ctx.stroke();
    ctx.fillStyle = '#ff6f61';
    ctx.beginPath();
    ctx.arc(cx + input.roll * r * 0.82, cy - input.pitch * r * 0.82, 7, 0, Math.PI * 2);
    ctx.fill();
    hudText(ctx, 'STICK', cx, cy + r + 16, 13, '#bfe3da', 'center', 700);
  }
  /* Lit cockpit panel: round gauges under the glareshield in cockpit view. */
  drawCockpitPanel(ctx, W, H, s, state) {
    const panelH = 148 * s;
    ctx.fillStyle = 'rgba(16, 24, 30, 0.94)';
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, H - panelH + 34 * s);
    ctx.quadraticCurveTo(W / 2, H - panelH - 30 * s, W, H - panelH + 34 * s);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,201,120,0.8)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    const gauges = [
      ['AIRSPEED', state.speed * 1.944 / 200, Math.round(state.speed * 1.944) + ' kt'],
      ['ALTITUDE', (state.y * 3.281 % 1000) / 1000, Math.round(state.y * 3.281) + ' ft'],
      ['HEADING', state.heading / 360, String(Math.round(state.heading) % 360).padStart(3, '0') + '°'],
      ['FUEL', state.fuel / state.fuelMax, Math.round(state.fuel / state.fuelMax * 100) + '%'],
      ['ENGINE', state.engineOn ? state.throttle : 0,
        state.engineOn ? Math.round(state.throttle * 100) + '%' : 'OFF'],
    ];
    gauges.forEach(([label, frac, text], i) => {
      const cx = W / 2 + (i - 2) * 168 * s;
      const cy = H - 72 * s, r = 52 * s;
      ctx.fillStyle = '#0a2a36';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffc978';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      for (let t = 0; t <= 10; t++) {
        const a = Math.PI * 0.75 + t / 10 * Math.PI * 1.5;
        ctx.strokeStyle = 'rgba(255,246,230,0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78);
        ctx.lineTo(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92);
        ctx.stroke();
      }
      const needle = Math.PI * 0.75 + SW.clamp(frac, 0, 1) * Math.PI * 1.5;
      ctx.strokeStyle = '#ff6f61';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(needle) * r * 0.8, cy + Math.sin(needle) * r * 0.8);
      ctx.stroke();
      hudText(ctx, text, cx, cy + r * 0.48, 17 * s, '#7df0d4');
      hudText(ctx, label, cx, cy + r + 15 * s, 12.5 * s, '#ffc978', 'center', 700);
    });
  }
  drawWarnings(ctx, W, H, s, state, mission) {
    const warnings = [];
    if (state.stalled) warnings.push(['STALL — NOSE DOWN, POWER UP', '#ff5a4e']);
    if (!state.engineOn && !state.onGround) warnings.push(['ENGINE OUT — GLIDE', '#ffb3a7']);
    if (state.fuel / state.fuelMax < 0.18 && state.fuel > 0) {
      warnings.push(['FUEL LOW', '#ffc978']);
    }
    if (state.fuel <= 0) warnings.push(['FUEL EMPTY', '#ff5a4e']);
    if (!state.gearDown && state.y - Math.max(SW.terrainHeight(state.x, state.z), 0) < 55 &&
        !state.onGround) warnings.push(['GEAR UP', '#ffc978']);
    if (state.hull < 35) warnings.push(['HULL CRITICAL', '#ff5a4e']);
    void mission;
    warnings.slice(0, 2).forEach(([text, colour], i) => {
      const y = H * 0.20 + i * 46 * s;
      panel(ctx, W / 2 - 230 * s, y - 21 * s, 460 * s, 42 * s, 12 * s);
      hudText(ctx, text, W / 2, y, 24 * s, colour);
    });
  }
  drawRingArrow(ctx, W, H, s, state, mission, viewProjection) {
    const target = mission.currentRing();
    if (!target) {
      if (!mission.sortie.free && !mission.finished) {
        panel(ctx, W / 2 - 250 * s, 84 * s, 500 * s, 44 * s, 12 * s);
        hudText(ctx, 'RINGS CLEAR — LAND AT ' + mission.sortie.targetRunway.toUpperCase(),
          W / 2, 106 * s, 21 * s, '#7df0d4');
      }
      return;
    }
    const dist = Math.hypot(state.x - target.x, state.y - target.y, state.z - target.z);
    const projected = SW.projectToScreen(viewProjection,
      [target.x, target.y, target.z], W, H);
    const margin = 90 * s;
    let px = SW.clamp(projected.x, margin, W - margin);
    let py = SW.clamp(projected.y, 130 * s, H - 190 * s);
    if (projected.behind) { px = W / 2; py = 150 * s; }
    const onScreen = !projected.behind && projected.x > 0 && projected.x < W &&
      projected.y > 0 && projected.y < H;
    ctx.save();
    ctx.translate(px, py);
    if (!onScreen) {
      const angle = Math.atan2(py - H / 2, px - W / 2);
      ctx.rotate(angle);
      ctx.fillStyle = '#ff6f61';
      ctx.beginPath();
      ctx.moveTo(26 * s, 0);
      ctx.lineTo(-14 * s, -15 * s);
      ctx.lineTo(-6 * s, 0);
      ctx.lineTo(-14 * s, 15 * s);
      ctx.closePath();
      ctx.fill();
      ctx.rotate(-angle);
    } else {
      ctx.strokeStyle = 'rgba(255,111,97,0.95)';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.arc(0, 0, 30 * s, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    hudText(ctx, 'RING ' + Math.round(dist) + ' m', px, py + 48 * s, 17 * s, '#ffd9a0');
  }
};

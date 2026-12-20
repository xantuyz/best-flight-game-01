'use strict';
/* Glass HUD: ALT/SPD/HDG tapes, attitude, island minimap, wind arrow, fuel/hull bars, co-pilot radio log, ring arrow. */
SW.drawGlassHudMinimapRadio = function drawGlassHudTapesMinimapRadio(ctx, W, H, game) {
  const u = W / 1280, s = game.state, m = game.mission;
  ctx.save(); ctx.scale(u, u);
  const w = 1280, h = 720;
  const panel = (x, y, pw, ph, r) => {
    ctx.beginPath(); ctx.roundRect(x, y, pw, ph, r || 12);
    ctx.fillStyle = 'rgba(3,20,32,0.74)'; ctx.fill();
    ctx.strokeStyle = 'rgba(120,230,255,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
  };
  const text = (str, x, y, size, col, align, weight) => {
    ctx.font = (weight || 700) + ' ' + size + 'px Verdana,system-ui,sans-serif';
    ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillText(str, x + 2, y + 2);
    ctx.fillStyle = col || '#ffffff'; ctx.fillText(str, x, y);
  };
  const headingDeg = Math.round((SW.deg(s.heading) + 360) % 360);
  const speedKt = Math.round(s.speed * 1.944);
  const altFt = Math.max(0, Math.round(s.y * 3.281));
  /* Compass tape + heading */
  panel(430, 12, 420, 62, 14);
  for (let d = -60; d <= 60; d += 15) {
    const hd = ((headingDeg + d) % 360 + 360) % 360, x = 640 + d * 3.1;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = hd % 45 === 0 ? 3 : 1.5;
    ctx.beginPath(); ctx.moveTo(x, 22); ctx.lineTo(x, hd % 45 === 0 ? 40 : 33); ctx.stroke();
    if (hd % 45 === 0) text(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][hd / 45], x, 54, 17, '#bdf3ff', 'center');
  }
  ctx.fillStyle = '#ffb03a'; ctx.beginPath();
  ctx.moveTo(640, 16); ctx.lineTo(630, 30); ctx.lineTo(650, 30); ctx.fill();
  text('HDG ' + String(headingDeg).padStart(3, '0') + '°', 640, 90, 30, '#ffffff', 'center', 800);
  /* Speed + altitude tapes */
  const tape = (x, label, value, unit, step, fmt) => {
    panel(x, 190, 118, 300, 14);
    text(label, x + 59, 208, 19, '#7fe7ff', 'center', 800);
    for (let i = -4; i <= 4; i++) {
      const v = value + i * step, y = 352 - i * 28;
      if (v < 0) continue;
      ctx.strokeStyle = i === 0 ? '#ffb03a' : 'rgba(255,255,255,0.55)';
      ctx.lineWidth = i === 0 ? 3 : 1.5;
      ctx.beginPath(); ctx.moveTo(x + 12, y); ctx.lineTo(x + (i === 0 ? 42 : 30), y); ctx.stroke();
      text(fmt(v), x + 108, y, i === 0 ? 21 : 16, i === 0 ? '#ffd27f' : '#d8f4ff', 'right');
    }
    panel(x - 4, 506, 126, 58, 10);
    text(fmt(value), x + 59, 528, 34, '#ffffff', 'center', 800);
    text(unit, x + 59, 553, 14, '#7fe7ff', 'center', 800);
  };
  tape(16, 'SPD', speedKt, 'KNOTS', 20, v => String(Math.round(v)));
  tape(1146, 'ALT', altFt, 'FEET', 200, v => String(Math.round(v)));
  /* Mission + score */
  panel(16, 12, 386, 104, 14);
  text(m.name, 32, 38, 25, '#ffd27f', 'left', 800);
  text('RING ' + Math.min(game.ringIndex + 1, m.rings.length) + '/' + m.rings.length +
    '   SCORE ' + game.score, 32, 72, 24, '#ffffff', 'left', 800);
  const mins = Math.floor(game.elapsed / 60), secs = Math.floor(game.elapsed % 60);
  text('TIME ' + mins + ':' + String(secs).padStart(2, '0') +
    (game.autopilot ? '   DEMO AUTOPILOT' : ''), 32, 100, 17, '#bdf3ff', 'left');
  /* Minimap */
  panel(1052, 12, 212, 168, 14);
  text('ARCHIPELAGO', 1158, 30, 15, '#7fe7ff', 'center', 800);
  const mx = x => 1158 + x / 3600 * 96, mz = z => 108 + z / 3600 * 62;
  ctx.save(); ctx.beginPath(); ctx.roundRect(1060, 42, 196, 130, 10); ctx.clip();
  ctx.fillStyle = 'rgba(6,70,96,0.9)'; ctx.fillRect(1060, 42, 196, 130);
  for (const isle of SW.islandsVolcanoHarbourCanyon) {
    ctx.beginPath(); ctx.ellipse(mx(isle.x), mz(isle.z), isle.r / 3600 * 58, isle.r / 3600 * 38, 0, 0, 7);
    ctx.fillStyle = 'rgba(64,160,84,0.85)'; ctx.fill();
  }
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
  for (const rw of SW.runwaysThreeIslandStrips) {
    ctx.beginPath();
    ctx.moveTo(mx(rw.x - Math.sin(rw.heading) * 260), mz(rw.z + Math.cos(rw.heading) * 260));
    ctx.lineTo(mx(rw.x + Math.sin(rw.heading) * 260), mz(rw.z - Math.cos(rw.heading) * 260));
    ctx.stroke();
  }
  m.rings.forEach((r, i) => {
    ctx.beginPath(); ctx.arc(mx(r.x), mz(r.z), i === game.ringIndex ? 6 : 3.5, 0, 7);
    ctx.fillStyle = i < game.ringIndex ? '#53ff9a' : i === game.ringIndex ? '#ff5a3c' : '#ffd27f'; ctx.fill();
  });
  if (m.cargoTarget) { ctx.strokeStyle = '#ff5a3c'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(mx(m.cargoTarget.x), mz(m.cargoTarget.z), 8, 0, 7); ctx.stroke(); }
  ctx.save(); ctx.translate(mx(s.x), mz(s.z)); ctx.rotate(s.heading);
  ctx.fillStyle = '#ffffff'; ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8); ctx.fill(); ctx.restore();
  ctx.restore();
  const wind = SW.windReadoutCrosswindGust(s);
  text('WIND ' + String(wind.dir).padStart(3, '0') + '° ' + wind.spd + 'KT', 1158, 164, 16, '#ffd27f', 'center', 800);
  /* Attitude + flight path marker */
  ctx.save(); ctx.translate(640, 330); ctx.rotate(-s.roll);
  ctx.beginPath(); ctx.arc(0, 0, 54, 0, 7); ctx.clip();
  ctx.fillStyle = 'rgba(40,130,200,0.55)'; ctx.fillRect(-54, -54 + s.pitch * 90, 108, 108);
  ctx.fillStyle = 'rgba(150,95,50,0.65)'; ctx.fillRect(-54, s.pitch * 90, 108, 60);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(-54, s.pitch * 90); ctx.lineTo(54, s.pitch * 90); ctx.stroke();
  ctx.restore();
  ctx.beginPath(); ctx.arc(640, 330, 54, 0, 7);
  ctx.strokeStyle = 'rgba(160,240,255,0.8)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = '#ffd27f'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(596, 330); ctx.lineTo(626, 330); ctx.moveTo(654, 330); ctx.lineTo(684, 330);
  ctx.moveTo(640, 330); ctx.lineTo(640, 344); ctx.stroke();
  /* Next ring arrow + distance */
  const target = game.currentTarget();
  if (target) {
    const dx = target.x - s.x, dz = target.z - s.z;
    const dist = Math.round(Math.sqrt(dx * dx + dz * dz + (target.y - s.y) ** 2));
    const bearing = Math.atan2(dx, -dz);
    const rel = SW.wrapAngle(bearing - s.heading);
    ctx.save(); ctx.translate(640, 150); ctx.rotate(rel);
    ctx.fillStyle = '#ff5a3c'; ctx.beginPath();
    ctx.moveTo(0, -26); ctx.lineTo(16, 12); ctx.lineTo(0, 4); ctx.lineTo(-16, 12); ctx.fill(); ctx.restore();
    panel(548, 176, 184, 40, 10);
    text((target.label || 'NEXT RING') + ' ' + dist + 'm', 640, 197, 19, '#ffd27f', 'center', 800);
  }
  /* Warnings */
  const warnings = [];
  if (s.stalled) warnings.push(['STALL — NOSE DOWN', '#ff3b30']);
  if (s.fuel < 18) warnings.push(['LOW FUEL', '#ffb03a']);
  if (s.engineOut) warnings.push(['ENGINE OUT — E RELIGHT', '#ffb03a']);
  if (s.hull < 45) warnings.push(['HULL DAMAGE ' + Math.round(s.hull) + '%', '#ff3b30']);
  if (!s.onGround && s.y < 70 && s.vy < -7) warnings.push(['SINK RATE', '#ff3b30']);
  warnings.slice(0, 2).forEach(([msg, col], i) => {
    if (Math.floor(game.time * 2.4) % 2 === 0 || i > 0) {
      panel(470, 118 + i * 46, 340, 40, 10);
      text(msg, 640, 139 + i * 46, 23, col, 'center', 800);
    }
  });
  /* Fuel / hull / throttle bars */
  panel(16, 578, 330, 126, 14);
  const bar = (y, label, frac, col, val) => {
    text(label, 32, y, 17, '#bdf3ff', 'left', 800);
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.roundRect(112, y - 10, 150, 20, 6); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath();
    ctx.roundRect(112, y - 10, Math.max(4, 150 * SW.clamp(frac, 0, 1)), 20, 6); ctx.fill();
    text(val, 336, y, 17, '#ffffff', 'right', 800);
  };
  bar(606, 'FUEL', s.fuel / 100, s.fuel < 18 ? '#ff3b30' : '#ffb03a', Math.round(s.fuel) + '%');
  bar(640, 'HULL', s.hull / 100, s.hull < 45 ? '#ff3b30' : '#53ff9a', Math.round(s.hull) + '%');
  bar(674, 'THR', s.throttle, '#38c8ff', Math.round(s.throttle * 100) + '%');
  text('FLAP ' + Math.round(s.flap * 100) + '%  GEAR ' + (s.gear > 0.5 ? 'DOWN' : 'UP') +
    (s.airbrake ? '  BRAKE' : ''), 181, 698, 15, '#bdf3ff', 'center', 800);
  /* Radio log + objective */
  panel(812, 578, 452, 126, 14);
  text('CO-PILOT RADIO', 830, 600, 15, '#7fe7ff', 'left', 800);
  game.radio.slice(-3).forEach((line, i) =>
    text(line.length > 46 ? line.slice(0, 45) + '…' : line, 830, 626 + i * 24, 16.5, i === game.radio.length % 3 - 1 ? '#ffffff' : '#cfeeff', 'left', 600));
  /* Popup (landing grade / ring / cargo) */
  if (game.popup && game.time < game.popup.until && game.cameraMode !== 'cockpit') {
    panel(460, 566, 360, 66, 14);
    text(game.popup.title, 640, 590, 27, '#ffd27f', 'center', 800);
    text(game.popup.sub, 640, 617, 16, '#ffffff', 'center', 700);
  }
  if (game.mission.theme === 'storm' && !game.themeOverride) {
    ctx.strokeStyle = 'rgba(190,220,245,0.55)'; ctx.lineWidth = 2;
    let seed = Math.floor(game.time * 18) + 11;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    ctx.beginPath();
    for (let i = 0; i < 110; i++) {
      const rx = rnd() * 1280, ry = rnd() * 720;
      ctx.moveTo(rx, ry); ctx.lineTo(rx - 7, ry + 30);
    }
    ctx.stroke();
  }
  if (game.cameraMode === 'cockpit') SW.drawCockpitGaugesLit(ctx, game, speedKt, altFt, headingDeg, text);
  if (game.mode === 'menu') SW.drawSortieMenuSixMissions(ctx, game, text, panel);
  if (game.mode === 'paused') {
    panel(440, 280, 400, 150, 16);
    text('PAUSED', 640, 330, 42, '#ffffff', 'center', 800);
    text('P resume · R restart sortie', 640, 382, 20, '#bdf3ff', 'center');
  }
  if (game.mode === 'results' && game.result) {
    panel(340, 150, 600, 420, 18);
    text(game.result.title, 640, 205, 40, '#ffd27f', 'center', 800);
    game.result.lines.forEach((line, i) =>
      text(line, 640, 262 + i * 38, 24, '#ffffff', 'center', 700));
    text('Enter = next sortie · 1-7 choose · R retry', 640, 532, 19, '#7fe7ff', 'center', 800);
  }
  ctx.restore();
};
SW.drawCockpitGaugesLit = function drawCockpitPanelGauges(ctx, game, speedKt, altFt, headingDeg, text) {
  const s = game.state;
  ctx.beginPath();
  ctx.moveTo(120, 720); ctx.lineTo(210, 545); ctx.lineTo(1070, 545); ctx.lineTo(1160, 720); ctx.closePath();
  ctx.fillStyle = 'rgba(8,18,28,0.96)'; ctx.fill();
  ctx.strokeStyle = 'rgba(120,230,255,0.7)'; ctx.lineWidth = 3; ctx.stroke();
  const gauge = (x, label, value, frac, col) => {
    ctx.beginPath(); ctx.arc(x, 632, 56, 0, 7);
    ctx.fillStyle = '#0a2436'; ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.stroke();
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
      ctx.strokeStyle = '#cfeeff'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * 44, 632 + Math.sin(a) * 44);
      ctx.lineTo(x + Math.cos(a) * 52, 632 + Math.sin(a) * 52); ctx.stroke();
    }
    const a = Math.PI * 0.75 + SW.clamp(frac, 0, 1) * Math.PI * 1.5;
    ctx.strokeStyle = '#ffb03a'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x, 632);
    ctx.lineTo(x + Math.cos(a) * 42, 632 + Math.sin(a) * 42); ctx.stroke();
    text(value, x, 660, 22, '#ffffff', 'center', 800);
    text(label, x, 686, 14, '#7fe7ff', 'center', 800);
  };
  gauge(330, 'KNOTS', String(speedKt), speedKt / 220, '#38c8ff');
  gauge(500, 'ALT FT', String(altFt), altFt / 3000, '#53ff9a');
  gauge(670, 'HEADING', String(headingDeg).padStart(3, '0') + '°', headingDeg / 360, '#ffd27f');
  gauge(840, 'RPM %', String(Math.round(s.rpm * 100)), s.rpm, '#ff8a5c');
  gauge(1000, 'FUEL %', String(Math.round(s.fuel)), s.fuel / 100, '#ffb03a');
  text('SABLEWING · STALL ' + (s.stalled ? 'YES' : '—') + ' · GEAR ' + (s.gear > 0.5 ? 'DOWN' : 'UP'),
    640, 562, 17, s.stalled ? '#ff3b30' : '#bdf3ff', 'center', 800);
};
SW.drawSortieMenuSixMissions = function drawMenuSixSortiesMedals(ctx, game, text, panel) {
  ctx.fillStyle = 'rgba(3,20,32,0.88)'; ctx.beginPath(); ctx.roundRect(250, 92, 780, 536, 20); ctx.fill();
  panel(250, 92, 780, 536, 20);
  text('SABLEWING AURORA POST', 640, 140, 44, '#ffd27f', 'center', 800);
  text('6 sorties · 34 rings & cargo drops · 3 island runways · storm / canyon / aurora-night', 640, 178, 18, '#bdf3ff', 'center', 700);
  SW.sortiesSixMissionsFreeFlight.forEach((m, i) => {
    const y = 222 + i * 46, selected = i === game.menuIndex;
    if (selected) { ctx.fillStyle = 'rgba(255,90,60,0.85)';
      ctx.beginPath(); ctx.roundRect(300, y - 20, 680, 40, 10); ctx.fill(); }
    text((i + 1) + '  ' + m.name + (game.medals[m.id] ? '   ' + game.medals[m.id] : ''),
      330, y, 23, selected ? '#ffffff' : '#d8f4ff', 'left', 800);
    text(m.rings.length + ' rings', 950, y, 19, selected ? '#ffffff' : '#7fe7ff', 'right', 700);
  });
  text('Enter fly · ↑↓ choose · D demo autopilot · mouse = stick', 640, 562, 20, '#ffffff', 'center', 800);
  text(SW.controlsHelpText[1], 640, 594, 16, '#bdf3ff', 'center', 600);
};

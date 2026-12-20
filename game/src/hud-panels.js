// Monsoon Atlas — glass HUD: big ALT / SPD / HDG tapes, compass, attitude
// ball, minimap campaign chart, radio log, warnings, ILS/PAPI needles,
// cockpit dashboard and the pause / help / debrief overlays.
'use strict';

function hudPanel(ctx, x, y, w, h, alpha) {
  ctx.fillStyle = 'rgba(7,22,32,' + (alpha || 0.66) + ')';
  ctx.strokeStyle = 'rgba(140,220,255,0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill(); ctx.stroke();
}

function hudLabel(ctx, text, x, y, size, color, align) {
  ctx.font = '700 ' + size + 'px system-ui, sans-serif';
  ctx.textAlign = align || 'left';
  ctx.fillStyle = color || '#cfeefc';
  ctx.fillText(text, x, y);
}

function drawBigInstruments(ctx, width, height, state) {
  const plane = state.plane;
  const altM = Math.max(0, Math.round(plane.y));
  const spdKmh = Math.round(plane.speed * 3.6);
  const hdg = headingDeg(plane.heading);
  // Left: ALT + SPD stacked, huge and readable when shrunk.
  hudPanel(ctx, 18, 76, 196, 168);
  hudLabel(ctx, 'ALT', 34, 104, 17, '#8fd8f2');
  hudLabel(ctx, String(altM), 34, 150, 52, '#ffffff');
  hudLabel(ctx, 'metres', 150, 150, 15, '#8fd8f2');
  hudLabel(ctx, 'SPD', 34, 184, 17, '#8fd8f2');
  hudLabel(ctx, String(spdKmh), 34, 228, 46, plane.stalled ? '#ff7a6a' : '#ffffff');
  hudLabel(ctx, 'km/h', 158, 228, 15, '#8fd8f2');
  // Right: HDG + vertical speed + wind.
  hudPanel(ctx, width - 214, 76, 196, 168);
  hudLabel(ctx, 'HDG', width - 198, 104, 17, '#8fd8f2');
  hudLabel(ctx, String(hdg).padStart(3, '0') + '°', width - 198, 150, 52, '#ffffff');
  hudLabel(ctx, 'V/S ' + (plane.vspeed >= 0 ? '+' : '') + plane.vspeed.toFixed(1) + ' m/s', width - 198, 188, 20, plane.vspeed < -6 ? '#ff7a6a' : '#cfeefc');
  hudLabel(ctx, 'WIND ' + state.weather.wind.toFixed(0) + ' m/s', width - 198, 218, 18, '#cfeefc');
  // Compass tape across the top centre.
  hudPanel(ctx, width / 2 - 230, 16, 460, 44);
  ctx.save();
  ctx.beginPath(); ctx.rect(width / 2 - 222, 18, 444, 40); ctx.clip();
  for (let raw = Math.floor((hdg - 70) / 10) * 10; raw <= hdg + 70; raw += 10) {
    let deg = raw % 360; if (deg < 0) deg += 360;
    const x = width / 2 + (raw - hdg) * 3.1;
    ctx.strokeStyle = 'rgba(160,220,255,0.7)';
    ctx.beginPath(); ctx.moveTo(x, 44); ctx.lineTo(x, deg % 30 === 0 ? 30 : 37); ctx.stroke();
    if (deg % 30 === 0) {
      const name = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg / 10);
      hudLabel(ctx, name, x, 28, 15, deg === 0 ? '#ffd76a' : '#eaf6ff', 'center');
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.moveTo(width / 2 - 8, 62); ctx.lineTo(width / 2 + 8, 62); ctx.lineTo(width / 2, 50);
  ctx.closePath(); ctx.fill();
  // Attitude ball, bottom-left above the bars.
  const ax = 112, ay = height - 196, ar = 54;
  ctx.save();
  ctx.beginPath(); ctx.arc(ax, ay, ar, 0, Math.PI * 2); ctx.clip();
  ctx.translate(ax, ay); ctx.rotate(-plane.roll);
  const horizonShift = clamp(plane.pitch * 130, -52, 52);
  ctx.fillStyle = '#2e6fb7'; ctx.fillRect(-ar - 10, -ar - 30 + horizonShift, (ar + 10) * 2, ar + 30);
  ctx.fillStyle = '#8a6a48'; ctx.fillRect(-ar - 10, horizonShift, (ar + 10) * 2, ar + 30);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(-ar - 10, horizonShift - 1.5, (ar + 10) * 2, 3);
  ctx.restore();
  ctx.strokeStyle = 'rgba(140,220,255,0.8)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(ax, ay, ar, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(ax - 34, ay); ctx.lineTo(ax - 10, ay); ctx.lineTo(ax, ay + 8); ctx.lineTo(ax + 10, ay); ctx.lineTo(ax + 34, ay);
  ctx.stroke();
}

function drawStatusBars(ctx, width, height, state) {
  const plane = state.plane;
  const x = 18, y = height - 118, w = 300;
  hudPanel(ctx, x, y, w, 100);
  const rows = [
    ['THR', plane.throttle, '#ffd76a'],
    ['FUEL', plane.fuel / (plane.frame.tank * (plane.boost.tank || 1)), plane.fuel < 18 ? '#ff7a6a' : '#7ad88a'],
    ['HULL', plane.hull / (plane.frame.hull * (plane.boost.hull || 1)), plane.hull < 35 ? '#ff7a6a' : '#8fd8f2'],
  ];
  rows.forEach(function (row, i) {
    const ry = y + 24 + i * 27;
    hudLabel(ctx, row[0], x + 14, ry + 5, 15, '#8fd8f2');
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(x + 66, ry - 8, 190, 15);
    ctx.fillStyle = row[2];
    ctx.fillRect(x + 66, ry - 8, 190 * clamp(row[1], 0, 1), 15);
    hudLabel(ctx, Math.round(clamp(row[1], 0, 1) * 100) + '%', x + 264, ry + 5, 14, '#ffffff');
  });
  const extras = [];
  if (plane.crates > 0) extras.push('CRATES ' + plane.crates);
  if (plane.water > 0) extras.push('WATER ' + Math.round(plane.water) + '%');
  extras.push('FLAP ' + Math.round(plane.flap * 100) + '%');
  extras.push(plane.gear > 0.5 ? 'GEAR DOWN' : 'GEAR UP');
  hudLabel(ctx, extras.join('   ·   '), x + 14, y - 10, 15, '#ffe9a8');
}

function drawMinimap(ctx, width, height, state) {
  const size = 208, x = width - size - 18, y = height - size - 18;
  hudPanel(ctx, x, y, size, size, 0.78);
  hudLabel(ctx, 'ATLAS CHART', x + 12, y + 22, 14, '#8fd8f2');
  const scale = (size - 28) / WORLD_SIZE;
  function mapX(wx) { return x + size / 2 + wx * scale; }
  function mapY(wz) { return y + size / 2 + wz * scale; }
  // Island blobs.
  ISLAND_SEEDS.forEach(function (s) {
    ctx.fillStyle = 'rgba(105,168,84,0.75)';
    ctx.beginPath();
    ctx.ellipse(mapX(s[0]), mapY(s[1]), s[2] * scale * 0.82, s[2] * scale * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  // Storm cell.
  ctx.fillStyle = 'rgba(70,84,100,0.75)';
  ctx.beginPath(); ctx.arc(mapX(state.storm.x), mapY(state.storm.z), state.storm.r * scale, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,240,170,0.8)'; ctx.lineWidth = 1.5; ctx.stroke();
  // Strips.
  AIRSTRIPS.forEach(function (s) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(mapX(s.x) - 2.5, mapY(s.z) - 2.5, 5, 5);
  });
  // Objective.
  const obj = currentObjective(state.mission);
  if (obj) {
    ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(mapX(obj.x), mapY(obj.z), 8 + Math.sin(state.time * 4) * 2, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(mapX(state.plane.x), mapY(state.plane.z)); ctx.lineTo(mapX(obj.x), mapY(obj.z)); ctx.stroke();
    ctx.setLineDash([]);
  }
  // Player arrow.
  const px = mapX(state.plane.x), py = mapY(state.plane.z);
  ctx.save(); ctx.translate(px, py); ctx.rotate(state.plane.heading);
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(6, 8); ctx.lineTo(0, 4); ctx.lineTo(-6, 8); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawMissionBanner(ctx, width, height, state) {
  const mission = state.mission;
  hudPanel(ctx, width / 2 - 330, 70, 660, 74, 0.62);
  if (!mission) {
    hudLabel(ctx, ATLAS_TITLE + ' — free flight', width / 2, 102, 24, '#ffffff', 'center');
    hudLabel(ctx, 'Pick a contract with Tab · 216 contracts · 18 airstrips · 12 airframes', width / 2, 128, 16, '#cfeefc', 'center');
    return;
  }
  const obj = currentObjective(mission);
  const title = mission.contract.code + '  ' + mission.contract.title + '  ·  ' + mission.contract.season.name;
  hudLabel(ctx, title, width / 2, 98, 21, '#ffffff', 'center');
  const line = mission.finished ? 'Contract complete — open the board with Tab'
    : mission.failed ? 'Contract failed — Tab for a new contract, R to retry'
    : (obj ? '▸ ' + obj.label + '   (' + (mission.current + 1) + '/' + mission.objectives.length + ')' : '');
  hudLabel(ctx, line, width / 2, 126, 18, '#ffe9a8', 'center');
  // Objective pips.
  mission.objectives.forEach(function (o, i) {
    ctx.fillStyle = o.done ? '#7ad88a' : i === mission.current ? '#ffd76a' : 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(width / 2 - (mission.objectives.length - 1) * 13 + i * 26, 158, 6, 0, Math.PI * 2); ctx.fill();
  });
}

function drawRadioLog(ctx, width, height, state) {
  const lines = state.radio.slice(-4);
  if (!lines.length) return;
  const w = 520, x = width / 2 - w / 2, y = height - 118;
  hudPanel(ctx, x, y, w, 24 + lines.length * 23, 0.58);
  lines.forEach(function (line, i) {
    hudLabel(ctx, '📻 ' + line, x + 16, y + 26 + i * 23, 16, i === lines.length - 1 ? '#ffffff' : '#a8c8d8');
  });
}

function drawWarnings(ctx, width, height, state) {
  const plane = state.plane;
  const warnings = [];
  if (plane.stalled) warnings.push(['STALL — nose down, add power!', '#ff5a4a']);
  if (plane.fuel < 14 && plane.airborne) warnings.push(['LOW FUEL', '#ffb35a']);
  if (plane.hull < 35) warnings.push(['HULL CRITICAL', '#ff5a4a']);
  if (state.weather.storm > 0.45) warnings.push(['INSIDE STORM CELL — turbulence!', '#ffd76a']);
  if (plane.airborne && plane.gear < 0.5 && plane.y - groundHeight(plane.x, plane.z) < 90 && plane.vspeed < -1) {
    warnings.push(['GEAR UP — press G before landing', '#ffb35a']);
  }
  if (state.autopilot) warnings.push(['AUTOPILOT ENGAGED — any stick input takes over', '#8fd8f2']);
  warnings.forEach(function (w, i) {
    const blink = Math.sin(state.time * 6) > -0.4;
    if (!blink && i === 0 && plane.stalled) return;
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(w[0]).width + 36;
    ctx.fillStyle = 'rgba(40,8,6,0.72)';
    ctx.beginPath(); ctx.roundRect(width / 2 - tw / 2, 176 + i * 38, tw, 32, 9); ctx.fill();
    ctx.fillStyle = w[1];
    ctx.fillText(w[0], width / 2, 199 + i * 38);
  });
}

function drawApproachNeedles(ctx, width, height, state) {
  const obj = currentObjective(state.mission);
  if (!obj || (obj.kind !== 'land' && obj.kind !== 'pickup')) return;
  const near = nearestStrip(obj.x, obj.z, 900);
  if (!near) return;
  const guide = approachGuidance(state.plane, near.strip);
  if (guide.alongBack < -200 || guide.alongBack > 4200) return;
  const cx = width / 2, cy = height / 2;
  hudPanel(ctx, cx - 86, cy + 92, 172, 66, 0.6);
  hudLabel(ctx, 'ILS ' + near.strip.code + ' · ' + guide.papi, cx, cy + 114, 14, guide.onBeam ? '#7ad88a' : '#ffe9a8', 'center');
  // Localiser + glide needles.
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(cx - 62, cy + 134); ctx.lineTo(cx + 62, cy + 134); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx, cy + 120); ctx.lineTo(cx, cy + 148); ctx.stroke();
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath(); ctx.arc(cx + clamp(guide.lateral / 6, -58, 58), cy + 134 - clamp(guide.glideError / 4, -13, 13), 5, 0, Math.PI * 2); ctx.fill();
  // Flight-path marker in the centre of the view.
  ctx.strokeStyle = 'rgba(140,255,190,0.9)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(cx, cy, 13, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 30, cy); ctx.lineTo(cx - 13, cy);
  ctx.moveTo(cx + 13, cy); ctx.lineTo(cx + 30, cy);
  ctx.moveTo(cx, cy - 13); ctx.lineTo(cx, cy - 24);
  ctx.stroke();
}

function drawCockpitDashboard(ctx, width, height, state) {
  const plane = state.plane;
  const dashY = height - 168;
  ctx.fillStyle = '#1c262e';
  ctx.beginPath();
  ctx.moveTo(0, height); ctx.lineTo(0, dashY + 46);
  ctx.quadraticCurveTo(width / 2, dashY - 58, width, dashY + 46);
  ctx.lineTo(width, height); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2c3a44';
  ctx.beginPath();
  ctx.moveTo(0, dashY + 52);
  ctx.quadraticCurveTo(width / 2, dashY - 46, width, dashY + 52);
  ctx.lineTo(width, dashY + 74);
  ctx.quadraticCurveTo(width / 2, dashY - 24, 0, dashY + 74);
  ctx.closePath(); ctx.fill();
  // Nose + spinning prop arc ahead of the windscreen.
  ctx.fillStyle = plane.frame.body;
  ctx.beginPath();
  ctx.ellipse(width / 2, dashY + 26, 120, 42, 0, Math.PI, 0);
  ctx.fill();
  if (plane.frame.kind !== 'jet' && plane.frame.kind !== 'glider') {
    ctx.strokeStyle = 'rgba(240,246,250,0.4)'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(width / 2, dashY - 6, 118, 0, Math.PI * 2); ctx.stroke();
  }
  // Round gauges: airspeed, altimeter, heading, fuel.
  const gauges = [
    ['KM/H', Math.round(plane.speed * 3.6), plane.speed / 130],
    ['ALT M', Math.round(plane.y), plane.y / 1600],
    ['HDG', headingDeg(plane.heading), headingDeg(plane.heading) / 360],
    ['FUEL', Math.round(plane.fuel), plane.fuel / plane.frame.tank],
  ];
  gauges.forEach(function (g, i) {
    const gx = width / 2 + (i - 1.5) * 168, gy = height - 82, gr = 56;
    ctx.fillStyle = '#0d161d';
    ctx.beginPath(); ctx.arc(gx, gy, gr, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8fd8f2'; ctx.lineWidth = 2.5; ctx.stroke();
    for (let t = 0; t <= 10; t++) {
      const a = Math.PI * 0.75 + t / 10 * Math.PI * 1.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(gx + Math.cos(a) * (gr - 11), gy + Math.sin(a) * (gr - 11));
      ctx.lineTo(gx + Math.cos(a) * (gr - 4), gy + Math.sin(a) * (gr - 4));
      ctx.stroke();
    }
    const na = Math.PI * 0.75 + clamp(g[2], 0, 1) * Math.PI * 1.5;
    ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + Math.cos(na) * (gr - 14), gy + Math.sin(na) * (gr - 14)); ctx.stroke();
    hudLabel(ctx, String(g[1]), gx, gy + 26, 19, '#ffffff', 'center');
    hudLabel(ctx, g[0], gx, gy + 44, 12, '#8fd8f2', 'center');
  });
  // Windscreen pillars.
  ctx.fillStyle = 'rgba(20,30,38,0.92)';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(120, 0); ctx.lineTo(300, dashY + 30); ctx.lineTo(0, dashY + 60); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(width, 0); ctx.lineTo(width - 120, 0); ctx.lineTo(width - 300, dashY + 30); ctx.lineTo(width, dashY + 60); ctx.closePath(); ctx.fill();
}

function drawHud(ctx, width, height, state) {
  if (state.camMode === 'cockpit') drawCockpitDashboard(ctx, width, height, state);
  drawMissionBanner(ctx, width, height, state);
  drawBigInstruments(ctx, width, height, state);
  drawStatusBars(ctx, width, height, state);
  drawMinimap(ctx, width, height, state);
  drawRadioLog(ctx, width, height, state);
  drawWarnings(ctx, width, height, state);
  drawApproachNeedles(ctx, width, height, state);
  hudLabel(ctx, state.plane.frame.name + ' · ' + state.season.name + ' · cam ' + state.camMode +
           ' · score ' + (state.mission ? state.mission.score : 0),
           18, height - 14, 15, 'rgba(234,246,255,0.92)');
}

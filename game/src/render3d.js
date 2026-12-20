// Monsoon Atlas — software 3D renderer on a 2D canvas: projected island
// heightfield, sea, sky, aurora, storm cell, runways, rings, towns and a
// polygon aircraft model per airframe kind. No libraries, no assets.
'use strict';

function forwardVector(heading, pitch) {
  return [Math.sin(heading) * Math.cos(pitch), Math.sin(pitch), -Math.cos(heading) * Math.cos(pitch)];
}
function rightVector(heading) { return [Math.cos(heading), 0, Math.sin(heading)]; }

function makeCamera(plane, mode, time) {
  const fwd = forwardVector(plane.heading, plane.pitch);
  const buffetShake = plane.buffet * 0.35;
  const shakeX = Math.sin(time * 41) * buffetShake;
  const shakeY = Math.cos(time * 47) * buffetShake;
  if (mode === 'cockpit') {
    return { x: plane.x + fwd[0] * 2.4, y: plane.y + 1.7 + shakeY, z: plane.z + fwd[2] * 2.4,
             heading: plane.heading, pitch: plane.pitch - 0.03, roll: plane.roll, mode };
  }
  if (mode === 'wing') {
    const r = rightVector(plane.heading);
    return { x: plane.x + r[0] * 7.5 - fwd[0] * 3, y: plane.y + 2.6, z: plane.z + r[2] * 7.5 - fwd[2] * 3,
             heading: plane.heading + 0.30, pitch: plane.pitch - 0.05, roll: plane.roll * 0.7, mode };
  }
  if (mode === 'tower') {
    const near = nearestStrip(plane.x, plane.z, 9000);
    const base = near ? near.strip : AIRSTRIPS[0];
    const cx = base.x + 120, cy = base.elev + 46, cz = base.z + 110;
    const dx = plane.x - cx, dy = plane.y - cy, dz = plane.z - cz;
    return { x: cx, y: cy, z: cz,
             heading: Math.atan2(dx, -dz),
             pitch: Math.atan2(dy, Math.hypot(dx, dz)),
             roll: 0, mode };
  }
  // Chase: behind, above and a touch to starboard, so the aircraft reads
  // in three-quarter view, large in the lower centre of frame.
  const side = rightVector(plane.heading);
  return { x: plane.x - fwd[0] * 22 + side[0] * 3.4 + shakeX, y: plane.y + 5.6 - fwd[1] * 22 + shakeY,
           z: plane.z - fwd[2] * 22 + side[2] * 3.4,
           heading: plane.heading + 0.055, pitch: plane.pitch * 0.72 - 0.07, roll: plane.roll * 0.55, mode: 'chase' };
}

function projectPoint(cam, x, y, z, width, height) {
  if (!cam._basis) {
    const f = forwardVector(cam.heading, cam.pitch);
    const r = rightVector(cam.heading);
    cam._basis = { f, r, up: [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]] };
  }
  const f = cam._basis.f, r = cam._basis.r, up = cam._basis.up;
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const depth = dx * f[0] + dy * f[1] + dz * f[2];
  if (depth < 2.5) return null;
  let cx = dx * r[0] + dy * r[1] + dz * r[2];
  let cy = dx * up[0] + dy * up[1] + dz * up[2];
  const cr = Math.cos(cam.roll), sr = Math.sin(cam.roll);
  const rx = cx * cr - cy * sr, ry = cx * sr + cy * cr;
  cx = rx; cy = ry;
  const focal = width * 0.78;
  return { x: width / 2 + cx / depth * focal, y: height / 2 - cy / depth * focal, depth, scale: focal / depth };
}

function shadeColor(hex, factor, fogColor, fogAmount) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  r = clamp(r * factor, 0, 255); g = clamp(g * factor, 0, 255); b = clamp(b * factor, 0, 255);
  if (fogColor && fogAmount > 0) {
    const m = parseInt(fogColor.slice(1), 16);
    r = lerp(r, (m >> 16) & 255, fogAmount);
    g = lerp(g, (m >> 8) & 255, fogAmount);
    b = lerp(b, m & 255, fogAmount);
  }
  return 'rgb(' + Math.round(r) + ',' + Math.round(g) + ',' + Math.round(b) + ')';
}

function skyPalette(season) {
  if (season.id === 'aurora') return { top:'#06121f', mid:'#0d2b3d', horizon:'#1d4a4a', fog:'#16323e', sun:'#e8f2ff' };
  if (season.id === 'ember') return { top:'#2c2a55', mid:'#8c4a5e', horizon:'#f09a56', fog:'#c97e63', sun:'#ffd9a0' };
  if (season.id === 'monsoon') return { top:'#3d5566', mid:'#6d8a96', horizon:'#b8c4bc', fog:'#9db3ac', sun:'#f4ecd8' };
  return { top:'#2e6fb7', mid:'#79b5dd', horizon:'#f6d9a8', fog:'#cfe0e2', sun:'#fff3c4' };
}

function drawSky(ctx, width, height, cam, season, time) {
  const pal = skyPalette(season);
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, pal.top); grad.addColorStop(0.52, pal.mid); grad.addColorStop(0.78, pal.horizon);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, width, height);
  if (season.night) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 170; i++) {
      const sx = hashNoise(i, 7) * width;
      const sy = hashNoise(i, 13) * height * 0.55;
      const tw = 0.5 + 0.5 * Math.sin(time * 2 + i);
      ctx.globalAlpha = 0.35 + tw * 0.6;
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
    // Aurora curtains: layered sine ribbons in green and violet.
    for (let band = 0; band < 3; band++) {
      ctx.beginPath();
      for (let x = 0; x <= width; x += 24) {
        const y = height * (0.10 + band * 0.07) + Math.sin(x * 0.004 + time * 0.35 + band * 1.7) * 34
                + Math.sin(x * 0.011 - time * 0.2) * 14;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      for (let x = width; x >= 0; x -= 24) {
        const y = height * (0.24 + band * 0.07) + Math.sin(x * 0.004 + time * 0.35 + band * 1.7) * 34;
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = band === 1 ? 'rgba(150,90,220,0.13)' : 'rgba(70,240,170,0.16)';
      ctx.fill();
    }
  }
  // Sun or moon disc, placed by season elevation and camera heading.
  const sunHeading = 2.25, sunPitch = season.sun * 0.85 - 0.06;
  const sp = projectPoint(cam, cam.x + Math.sin(sunHeading) * 9000, cam.y + Math.tan(sunPitch) * 9000,
                          cam.z - Math.cos(sunHeading) * 9000, width, height);
  if (sp && sp.x > -120 && sp.x < width + 120 && sp.y > -120 && sp.y < height) {
    const glow = ctx.createRadialGradient(sp.x, sp.y, 4, sp.x, sp.y, 150);
    glow.addColorStop(0, pal.sun); glow.addColorStop(0.25, 'rgba(255,230,170,0.55)'); glow.addColorStop(1, 'rgba(255,230,170,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(sp.x, sp.y, 150, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pal.sun;
    ctx.beginPath(); ctx.arc(sp.x, sp.y, season.night ? 21 : 30, 0, Math.PI * 2); ctx.fill();
  }
  return pal;
}

function terrainColor(h, slope, season) {
  if (season.id === 'aurora') {
    if (h < 1.5) return '#0d3346';
    if (h < 9) return '#46564c';
    if (h < 90) return '#173f30';
    if (h < 210) return '#214a38';
    return '#7d8b96';
  }
  if (h < -12) return '#16618c';
  if (h < 1.5) return '#2a8fb5';
  if (h < 8) return '#ecd9a0';
  if (h < 46) return slope > 0.8 ? '#8a9a58' : '#69a854';
  if (h < 120) return slope > 0.85 ? '#7d8a58' : '#3f7d46';
  if (h < 230) return slope > 0.8 ? '#7a7a5c' : '#4d7a4e';
  if (h < 330) return '#6e6258';
  return '#e8eef2';
}

function drawTerrain(ctx, width, height, cam, season, pal) {
  const step = 215, half = 22, span = half * 2 + 1;
  const cx = Math.round(cam.x / step) * step;
  const cz = Math.round(cam.z / step) * step;
  // Vertex cache: each grid corner's height and projection computed once,
  // shared by its four quads — a quarter of the naive cost.
  const heights = new Float32Array(span * span);
  const projected = new Array(span * span);
  for (let i = 0; i < span; i++) {
    for (let j = 0; j < span; j++) {
      const wx = cx + (i - half) * step, wz = cz + (j - half) * step;
      const h = Math.max(groundHeight(wx, wz), 0);
      heights[i * span + j] = h;
      projected[i * span + j] = projectPoint(cam, wx, h, wz, width, height);
    }
  }
  const quads = [];
  for (let i = 0; i < span - 1; i++) {
    for (let j = 0; j < span - 1; j++) {
      const x0 = cx + (i - half) * step, z0 = cz + (j - half) * step;
      const idx = [i * span + j, (i + 1) * span + j, (i + 1) * span + j + 1, i * span + j + 1];
      const pts = [projected[idx[0]], projected[idx[1]], projected[idx[2]], projected[idx[3]]];
      if (!pts[0] || !pts[1] || !pts[2] || !pts[3]) continue;
      const hs = [heights[idx[0]], heights[idx[1]], heights[idx[2]], heights[idx[3]]];
      const hSum = hs[0] + hs[1] + hs[2] + hs[3];
      const hMin = Math.min(hs[0], hs[1], hs[2], hs[3]);
      const hMax = Math.max(hs[0], hs[1], hs[2], hs[3]);
      const depth = (pts[0].depth + pts[2].depth) / 2;
      if (depth > 5600) continue;
      // Cheap off-screen rejection.
      if (pts.every(function (p) { return p.x < -80 || p.x > width + 80 || p.y < -80 || p.y > height + 80; })) continue;
      quads.push({ pts, h: hSum / 4, slope: (hMax - hMin) / step, depth,
                   checker: (Math.floor(x0 / step) + Math.floor(z0 / step)) % 2 === 0 });
    }
  }
  quads.sort(function (a, b) { return b.depth - a.depth; });
  for (let q = 0; q < quads.length; q++) {
    const quad = quads[q];
    const fog = clamp((quad.depth - 1400) / 4200, 0, 0.82) * (0.45 + season.fog);
    let base = terrainColor(quad.h, quad.slope, season);
    if (!season.night && quad.h >= 1.5 && quad.h < 130 && quad.checker) base = shadeColor(base, 1.045, null, 0);
    ctx.fillStyle = shadeColor(base.startsWith('#') ? base : '#69a854', 1, pal.fog, clamp(fog, 0, 0.88));
    ctx.beginPath();
    ctx.moveTo(quad.pts[0].x, quad.pts[0].y);
    for (let c = 1; c < 4; c++) ctx.lineTo(quad.pts[c].x, quad.pts[c].y);
    ctx.closePath(); ctx.fill();
  }
}

function drawPolygon3D(ctx, cam, points, width, height, fill) {
  const pts = [];
  for (let i = 0; i < points.length; i++) {
    const p = projectPoint(cam, points[i][0], points[i][1], points[i][2], width, height);
    if (!p) return false;
    pts.push(p);
  }
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath(); ctx.fill();
  return true;
}

function drawRunways(ctx, width, height, cam, season, time) {
  const surfaces = { paved:'#3c434a', grass:'#7d9a52', sand:'#e3cf96', deck:'#46525e', ice:'#dcebf2', cliff:'#8a7a68' };
  AIRSTRIPS.forEach(function (strip) {
    const f = runwayFrame(strip);
    const dist = Math.hypot(strip.x - cam.x, strip.z - cam.z);
    if (dist > 5200) return;
    function pt(along, across, lift) {
      return [f.cx + f.alongX * along + f.acrossX * across, strip.elev + (lift || 0.4),
              f.cz + f.alongZ * along + f.acrossZ * across];
    }
    if (strip.kind === 'deck') {
      drawPolygon3D(ctx, cam, [pt(-f.halfLen - 26, -34, -14), pt(f.halfLen + 26, -34, -14),
                                pt(f.halfLen + 26, 34, -14), pt(-f.halfLen - 26, 34, -14)], width, height, '#2c3844');
    }
    drawPolygon3D(ctx, cam, [pt(-f.halfLen, -f.halfWid), pt(f.halfLen, -f.halfWid),
                              pt(f.halfLen, f.halfWid), pt(-f.halfLen, f.halfWid)],
                  width, height, surfaces[strip.kind] || '#3c434a');
    // Threshold piano keys, centreline dashes, edge lights, PAPI boxes.
    ctx.fillStyle = '#f4f6f8';
    for (let k = -2; k <= 2; k++) {
      drawPolygon3D(ctx, cam, [pt(-f.halfLen + 8, k * 7 - 2, 0.7), pt(-f.halfLen + 38, k * 7 - 2, 0.7),
                                pt(-f.halfLen + 38, k * 7 + 2, 0.7), pt(-f.halfLen + 8, k * 7 + 2, 0.7)],
                    width, height, '#f4f6f8');
    }
    for (let d = -f.halfLen + 70; d < f.halfLen - 40; d += 62) {
      drawPolygon3D(ctx, cam, [pt(d, -1.6, 0.7), pt(d + 30, -1.6, 0.7), pt(d + 30, 1.6, 0.7), pt(d, 1.6, 0.7)],
                    width, height, season.night ? '#ffe9a8' : '#ffffff');
    }
    for (let d = -f.halfLen; d <= f.halfLen; d += 74) {
      [-f.halfWid - 3, f.halfWid + 3].forEach(function (side) {
        const p = pt(d, side, 1.2);
        const sp = projectPoint(cam, p[0], p[1], p[2], width, height);
        if (sp && sp.depth < 3200) {
          ctx.fillStyle = season.night ? '#ffd76a' : '#fff6d8';
          ctx.beginPath(); ctx.arc(sp.x, sp.y, clamp(sp.scale * 1.1, 1.2, 4.5), 0, Math.PI * 2); ctx.fill();
        }
      });
    }
    // PAPI: two white, two red beside the touchdown zone.
    for (let k = 0; k < 4; k++) {
      const p = pt(-f.halfLen + 130, -f.halfWid - 12 - k * 7, 2);
      const sp = projectPoint(cam, p[0], p[1], p[2], width, height);
      if (sp && sp.depth < 2600) {
        ctx.fillStyle = k < 2 ? '#ffffff' : '#ff4b3e';
        ctx.beginPath(); ctx.arc(sp.x, sp.y, clamp(sp.scale * 1.5, 1.6, 6), 0, Math.PI * 2); ctx.fill();
      }
    }
    if (dist < 2600) {
      const label = projectPoint(cam, strip.x, strip.elev + 34, strip.z, width, height);
      if (label) {
        ctx.font = '700 ' + clamp(label.scale * 13, 10, 21) + 'px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(8,20,28,0.55)';
        const text = strip.code + ' ' + strip.name;
        const w = ctx.measureText(text).width + 14;
        ctx.fillRect(label.x - w / 2, label.y - 15, w, 22);
        ctx.fillStyle = '#eaf6ff';
        ctx.fillText(text, label.x, label.y);
      }
    }
  });
}

function drawScatter(ctx, width, height, cam, scatter, season) {
  const near = [];
  for (let i = 0; i < scatter.length; i++) {
    const item = scatter[i];
    const d = Math.hypot(item.x - cam.x, item.z - cam.z);
    if (d < 2900) near.push({ item, d });
  }
  near.sort(function (a, b) { return b.d - a.d; });
  const roofs = ['#b5563c', '#7a5a8c', '#3f7d8c', '#c98a3a', '#5a7d4e'];
  near.forEach(function (entry) {
    const item = entry.item;
    const base = projectPoint(cam, item.x, item.y, item.z, width, height);
    if (!base || base.x < -60 || base.x > width + 60 || base.y < -80 || base.y > height + 60) return;
    const s = base.scale;
    if (item.kind === 'tree') {
      ctx.fillStyle = season.night ? '#173d2c' : (item.hue < 0.5 ? '#2e6b3e' : '#3f8a4a');
      ctx.beginPath();
      ctx.moveTo(base.x, base.y - item.s * 1.9 * s);
      ctx.lineTo(base.x - item.s * 0.62 * s, base.y);
      ctx.lineTo(base.x + item.s * 0.62 * s, base.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5a4230';
      ctx.fillRect(base.x - 1.5 * s, base.y - item.s * 0.35 * s, 3 * s, item.s * 0.35 * s);
    } else if (item.kind === 'rock') {
      ctx.fillStyle = season.night ? '#46525e' : '#8a8578';
      ctx.beginPath();
      ctx.moveTo(base.x - item.s * s, base.y);
      ctx.lineTo(base.x - item.s * 0.3 * s, base.y - item.s * 0.8 * s);
      ctx.lineTo(base.x + item.s * 0.7 * s, base.y - item.s * 0.5 * s);
      ctx.lineTo(base.x + item.s * s, base.y);
      ctx.closePath(); ctx.fill();
    } else if (item.kind === 'house') {
      const w = item.s * s, h = item.tall * s;
      ctx.fillStyle = season.night ? '#31404e' : ['#e8dcc4', '#d9c8ae', '#cfe0e2', '#e2c9b8'][Math.floor(item.hue * 4)];
      ctx.fillRect(base.x - w / 2, base.y - h, w, h);
      ctx.fillStyle = roofs[Math.floor(item.hue * roofs.length)];
      ctx.beginPath();
      ctx.moveTo(base.x - w * 0.62, base.y - h);
      ctx.lineTo(base.x, base.y - h - w * 0.42);
      ctx.lineTo(base.x + w * 0.62, base.y - h);
      ctx.closePath(); ctx.fill();
      if (season.night || item.hue > 0.6) {
        ctx.fillStyle = '#ffd76a';
        for (let wy = 0; wy < 3; wy++) for (let wx = 0; wx < 3; wx++) {
          if (hashNoise(item.x + wx, item.z + wy) > 0.45) {
            ctx.fillRect(base.x - w * 0.32 + wx * w * 0.26, base.y - h * 0.82 + wy * h * 0.26, Math.max(1.5, w * 0.11), Math.max(1.5, h * 0.12));
          }
        }
      }
    } else if (item.kind === 'tower') {
      const w = item.s * s, h = item.tall * s;
      ctx.fillStyle = '#dfe6ea'; ctx.fillRect(base.x - w * 0.28, base.y - h, w * 0.56, h);
      ctx.fillStyle = '#274156'; ctx.fillRect(base.x - w * 0.55, base.y - h - w * 0.5, w * 1.1, w * 0.55);
      ctx.fillStyle = '#9fd8ef'; ctx.fillRect(base.x - w * 0.48, base.y - h - w * 0.42, w * 0.96, w * 0.34);
    } else if (item.kind === 'crane') {
      const h = item.tall * s, w = item.s * s;
      ctx.strokeStyle = '#c98a3a'; ctx.lineWidth = Math.max(1.5, 2.4 * s);
      ctx.beginPath();
      ctx.moveTo(base.x, base.y); ctx.lineTo(base.x, base.y - h);
      ctx.lineTo(base.x + w * 1.5, base.y - h); ctx.lineTo(base.x + w * 1.5, base.y - h * 0.55);
      ctx.moveTo(base.x, base.y - h); ctx.lineTo(base.x - w * 0.7, base.y);
      ctx.stroke();
    } else if (item.kind === 'lighthouse') {
      const w = item.s * s, h = item.tall * s;
      for (let band = 0; band < 5; band++) {
        ctx.fillStyle = band % 2 ? '#c8433c' : '#f4f6f8';
        ctx.fillRect(base.x - w * (0.34 - band * 0.03), base.y - h * (band + 1) / 5, w * (0.68 - band * 0.06), h / 5);
      }
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath(); ctx.arc(base.x, base.y - h - 3 * s, Math.max(2, 4 * s), 0, Math.PI * 2); ctx.fill();
    }
  });
}

function drawClouds(ctx, width, height, cam, season, time) {
  for (let i = 0; i < 42; i++) {
    const cx = ((hashNoise(i, 31) - 0.5) * 11000 + time * (6 + i % 5)) % 11000 - 5500;
    const cz = (hashNoise(i, 47) - 0.5) * 11000;
    const cy = 620 + hashNoise(i, 59) * 520;
    const p = projectPoint(cam, cx, cy, cz, width, height);
    if (!p || p.depth > 7000 || p.x < -260 || p.x > width + 260) continue;
    const w = clamp(p.scale * (190 + hashNoise(i, 71) * 260), 30, 420);
    ctx.fillStyle = season.night ? 'rgba(30,48,66,0.55)' : season.id === 'monsoon' ? 'rgba(90,108,118,0.72)' : 'rgba(255,252,246,0.82)';
    for (let puff = 0; puff < 4; puff++) {
      ctx.beginPath();
      ctx.ellipse(p.x + (puff - 1.5) * w * 0.24, p.y + Math.sin(i + puff) * w * 0.05,
                  w * (0.30 - puff * 0.03), w * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Thermal cumulus markers.
  THERMALS.forEach(function (t) {
    const p = projectPoint(cam, t.x, 780, t.z, width, height);
    if (!p || p.depth > 6000) return;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, clamp(p.scale * 150, 16, 150), clamp(p.scale * 42, 6, 42), 0, 0, Math.PI * 2); ctx.fill();
  });
}

function drawStormCell(ctx, width, height, cam, cell, time) {
  const p = projectPoint(cam, cell.x, 420, cell.z, width, height);
  if (!p) return;
  const w = clamp(p.scale * cell.r, 40, 900);
  const grad = ctx.createLinearGradient(0, p.y - w * 0.75, 0, p.y + w * 0.8);
  grad.addColorStop(0, 'rgba(38,48,62,0.92)');
  grad.addColorStop(0.55, 'rgba(58,72,88,0.78)');
  grad.addColorStop(1, 'rgba(90,108,118,0.25)');
  ctx.fillStyle = grad;
  for (let puff = 0; puff < 6; puff++) {
    ctx.beginPath();
    ctx.ellipse(p.x + Math.sin(cell.spin + puff * 1.1) * w * 0.30, p.y - w * 0.42 + puff * w * 0.10,
                w * (0.52 - puff * 0.045), w * 0.20, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(120,140,155,0.30)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + w * 0.42, w * 0.48, w * 0.55, 0, 0, Math.PI * 2); ctx.fill();
  if (Math.sin(time * 2.7) > 0.93) {
    ctx.strokeStyle = '#fff6b8'; ctx.lineWidth = 3;
    ctx.beginPath();
    let lx = p.x, ly = p.y - w * 0.1;
    ctx.moveTo(lx, ly);
    for (let seg = 0; seg < 5; seg++) { lx += (hashNoise(seg, Math.floor(time * 3)) - 0.5) * 46; ly += w * 0.16; ctx.lineTo(lx, ly); }
    ctx.stroke();
  }
}

function drawObjectiveMarkers(ctx, width, height, cam, mission, time) {
  if (!mission) return;
  mission.objectives.forEach(function (obj, idx) {
    if (obj.done) return;
    const active = idx === mission.current;
    const p = projectPoint(cam, obj.x, obj.y, obj.z, width, height);
    if (!p) return;
    const pulse = 1 + Math.sin(time * 4) * 0.08;
    if (obj.kind === 'ring' || obj.kind === 'gate') {
      // Ring drawn as a true circle in the plane facing the route: its
      // sideways axis is perpendicular to home→away, so it reads round
      // from the pilot's seat on any heading.
      const routeHeading = obj.heading !== undefined ? obj.heading
        : Math.atan2(mission.contract.away.x - mission.contract.home.x,
                     -(mission.contract.away.z - mission.contract.home.z));
      const sideX = Math.cos(routeHeading), sideZ = Math.sin(routeHeading);
      const r = obj.radius * 0.58 * pulse;
      ctx.strokeStyle = active ? '#ffd76a' : 'rgba(160,220,255,0.55)';
      ctx.lineWidth = active ? 9 : 5;
      ctx.shadowColor = active ? 'rgba(255,190,60,0.9)' : 'transparent';
      ctx.shadowBlur = active ? 18 : 0;
      ctx.beginPath();
      for (let a = 0; a <= 28; a++) {
        const ang = a / 28 * Math.PI * 2;
        const rp = projectPoint(cam, obj.x + Math.cos(ang) * r * sideX, obj.y + Math.sin(ang) * r,
                                obj.z + Math.cos(ang) * r * sideZ, width, height);
        if (!rp) continue;
        if (a === 0) ctx.moveTo(rp.x, rp.y); else ctx.lineTo(rp.x, rp.y);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = active ? '#fff3c4' : 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2.5; ctx.stroke();
    } else {
      // Beacon column + diamond for drops, hovers, landings and the rest.
      const top = projectPoint(cam, obj.x, obj.y + 260, obj.z, width, height);
      if (top) {
        ctx.strokeStyle = active ? 'rgba(255,215,106,0.85)' : 'rgba(160,220,255,0.4)';
        ctx.lineWidth = active ? 4 : 2;
        ctx.setLineDash([10, 8]);
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(top.x, top.y); ctx.stroke();
        ctx.setLineDash([]);
      }
      const s = clamp(p.scale * 26 * pulse, 8, 44);
      ctx.fillStyle = active ? '#ffd76a' : '#9fd8ef';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - s); ctx.lineTo(p.x + s * 0.62, p.y); ctx.lineTo(p.x, p.y + s); ctx.lineTo(p.x - s * 0.62, p.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#17303e';
      ctx.font = '800 ' + clamp(s * 0.8, 9, 26) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(obj.kind === 'land' || obj.kind === 'pickup' ? '⌂' : obj.kind === 'drop' || obj.kind === 'douse' ? '✦' : '◎', p.x, p.y + 1);
      ctx.textBaseline = 'alphabetic';
    }
    if (active && p.depth < 5200) {
      ctx.font = '700 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      const text = obj.label + ' · ' + Math.round(p.depth) + ' m';
      const w = ctx.measureText(text).width + 18;
      const labelLift = (obj.kind === 'ring' || obj.kind === 'gate') ? clamp(p.scale * obj.radius * 0.58 + 34, 58, 190) : 58;
      ctx.fillStyle = 'rgba(8,20,28,0.62)';
      ctx.fillRect(p.x - w / 2, p.y - labelLift, w, 24);
      ctx.fillStyle = '#ffe9a8';
      ctx.fillText(text, p.x, p.y - labelLift + 17);
    }
  });
}

// Polygon aircraft. Local axes: right, up, forward. Faces are depth-sorted
// so wings, tail and fuselage occlude each other correctly from any camera.
function aircraftFaces(frame) {
  const w = frame.wing / 2;
  const faces = [];
  function quad(a, b, c, d, color) { faces.push({ pts: [a, b, c, d], color }); }
  function box(cx, cy, cz, sx, sy, sz, color, topColor) {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    quad([x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1], topColor || color);
    quad([x0,y0,z1],[x1,y0,z1],[x1,y0,z0],[x0,y0,z0], shadeColor(color, 0.55, null, 0));
    quad([x0,y0,z0],[x0,y1,z0],[x0,y1,z1],[x0,y0,z1], shadeColor(color, 0.8, null, 0));
    quad([x1,y0,z1],[x1,y1,z1],[x1,y1,z0],[x1,y0,z0], shadeColor(color, 0.92, null, 0));
    quad([x0,y0,z1],[x0,y1,z1],[x1,y1,z1],[x1,y0,z1], shadeColor(color, 1.05, null, 0));
    quad([x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[x0,y0,z0], shadeColor(color, 0.7, null, 0));
  }
  const body = frame.body, trim = frame.trim;
  if (frame.kind === 'heli') {
    box(0, 0, 0.6, 2.2, 2.0, 4.6, body);
    box(0, 0.55, 2.2, 1.9, 1.1, 1.7, '#9fd8ef');
    box(0, 0.35, -3.6, 0.55, 0.55, 4.6, trim);
    box(0, 1.05, -5.7, 0.18, 1.7, 1.1, trim);
    box(-1.25, -1.45, 0.6, 0.22, 0.22, 4.4, '#33302a');
    box(1.25, -1.45, 0.6, 0.22, 0.22, 4.4, '#33302a');
    box(0, 1.35, 0.4, 0.5, 0.5, 0.5, '#33302a');
  } else if (frame.kind === 'trike') {
    box(0, -0.7, 0.4, 1.5, 1.1, 3.0, body);
    quad([-w,1.5,-0.4],[0,2.15,1.7],[0,2.0,-1.5],[-w*0.86,1.35,-1.7], trim);
    quad([0,2.15,1.7],[w,1.5,-0.4],[w*0.86,1.35,-1.7],[0,2.0,-1.5], shadeColor(trim, 1.12, null, 0));
    box(-0.75, -1.55, -0.2, 0.45, 0.45, 0.45, '#222222');
    box(0.75, -1.55, -0.2, 0.45, 0.45, 0.45, '#222222');
  } else {
    const long = frame.kind === 'glider' ? 7.6 : frame.kind === 'jet' ? 8.4 : 7.0;
    box(0, 0, long * 0.18, 1.55, 1.5, long * 0.52, body);            // cabin block
    box(0, -0.08, long * 0.52, 1.15, 1.05, long * 0.30, body);       // nose
    box(0, 0.18, -long * 0.30, 0.95, 0.95, long * 0.42, shadeColor(body, 0.94, null, 0)); // tail cone
    box(0, 0.78, long * 0.24, 1.25, 0.62, 2.1, '#9fd8ef', '#cfeefc'); // canopy
    const wingY = frame.kind === 'glider' || frame.kind === 'tilt' ? 0.72 : 0.18;
    box(0, wingY, long * 0.10, frame.wing, 0.20, frame.kind === 'jet' ? 2.5 : 1.75, trim, shadeColor(trim, 1.18, null, 0));
    box(-w + 0.4, wingY + 0.34, long * 0.10, 0.16, 0.85, 1.5, body);
    box(w - 0.4, wingY + 0.34, long * 0.10, 0.16, 0.85, 1.5, body);
    box(0, 0.42, -long * 0.52, frame.wing * 0.42, 0.16, 1.25, trim); // tailplane
    box(0, 0.92, -long * 0.52, 0.18, 1.55, 1.35, body);              // fin in body colour
    if (frame.kind === 'twin') {
      box(-frame.wing * 0.27, wingY - 0.28, long * 0.22, 0.95, 0.95, 2.7, body);
      box(frame.wing * 0.27, wingY - 0.28, long * 0.22, 0.95, 0.95, 2.7, body);
    }
    if (frame.kind === 'float') {
      box(-1.35, -1.75, long * 0.08, 0.62, 0.62, 5.6, trim);
      box(1.35, -1.75, long * 0.08, 0.62, 0.62, 5.6, trim);
    }
    if (frame.kind === 'jet') box(0, -0.15, -long * 0.56, 0.85, 0.85, 0.7, '#22282e');
  }
  return faces;
}

function drawAircraft(ctx, width, height, cam, pos, heading, pitch, roll, frame, propAngle, gearDown) {
  const fwd = forwardVector(heading, pitch);
  let right = rightVector(heading);
  let up = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const rolledRight = [right[0] * cr + up[0] * sr, right[1] * cr + up[1] * sr, right[2] * cr + up[2] * sr];
  const rolledUp = [up[0] * cr - right[0] * sr, up[1] * cr - right[1] * sr, up[2] * cr - right[2] * sr];
  right = rolledRight; up = rolledUp;
  function toWorld(p) {
    return [pos.x + right[0] * p[0] + up[0] * p[1] + fwd[0] * p[2],
            pos.y + right[1] * p[0] + up[1] * p[1] + fwd[1] * p[2],
            pos.z + right[2] * p[0] + up[2] * p[1] + fwd[2] * p[2]];
  }
  const faces = aircraftFaces(frame).map(function (face) {
    const world = face.pts.map(toWorld);
    let depth = 0;
    const screen = world.map(function (p) {
      const sp = projectPoint(cam, p[0], p[1], p[2], width, height);
      if (sp) depth += sp.depth;
      return sp;
    });
    return { screen, color: face.color, depth: depth / face.pts.length };
  }).filter(function (f) { return f.screen.every(Boolean); });
  faces.sort(function (a, b) { return b.depth - a.depth; });
  faces.forEach(function (face) {
    ctx.fillStyle = face.color;
    ctx.strokeStyle = 'rgba(10,24,34,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(face.screen[0].x, face.screen[0].y);
    for (let i = 1; i < face.screen.length; i++) ctx.lineTo(face.screen[i].x, face.screen[i].y);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  });
  // Spinning prop disc / heli rotor, plus navigation lights.
  const nose = toWorld([0, 0, frame.kind === 'heli' ? 0.4 : 4.6]);
  const noseP = projectPoint(cam, nose[0], nose[1], nose[2], width, height);
  if (noseP && frame.kind !== 'jet' && frame.kind !== 'glider') {
    const radius = frame.kind === 'heli' ? frame.wing * 0.5 : 1.55;
    ctx.strokeStyle = 'rgba(240,246,250,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(noseP.x, frame.kind === 'heli' ? noseP.y - noseP.scale * 1.6 : noseP.y,
                radius * noseP.scale, radius * noseP.scale * (frame.kind === 'heli' ? 0.16 : 1), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(30,36,42,0.75)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    const a = propAngle || 0;
    ctx.moveTo(noseP.x - Math.cos(a) * radius * noseP.scale, noseP.y - Math.sin(a) * radius * noseP.scale * (frame.kind === 'heli' ? 0.16 : 1));
    ctx.lineTo(noseP.x + Math.cos(a) * radius * noseP.scale, noseP.y + Math.sin(a) * radius * noseP.scale * (frame.kind === 'heli' ? 0.16 : 1));
    ctx.stroke();
  }
  [[-frame.wing / 2, '#ff4b3e'], [frame.wing / 2, '#3eff7a']].forEach(function (tip) {
    const p3 = toWorld([tip[0], 0.3, 0.7]);
    const sp = projectPoint(cam, p3[0], p3[1], p3[2], width, height);
    if (sp) {
      ctx.fillStyle = tip[1];
      ctx.beginPath(); ctx.arc(sp.x, sp.y, clamp(sp.scale * 0.28, 2, 7), 0, Math.PI * 2); ctx.fill();
    }
  });
  if (gearDown && frame.kind !== 'float' && frame.kind !== 'heli') {
    [[-1.1, 0.9], [1.1, 0.9], [0, 3.1]].forEach(function (leg) {
      const top = toWorld([leg[0], -0.7, leg[1]]);
      const foot = toWorld([leg[0], -2.0, leg[1]]);
      const a = projectPoint(cam, top[0], top[1], top[2], width, height);
      const b = projectPoint(cam, foot[0], foot[1], foot[2], width, height);
      if (a && b) {
        ctx.strokeStyle = '#22282e'; ctx.lineWidth = Math.max(2, a.scale * 0.22);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.fillStyle = '#161a1e';
        ctx.beginPath(); ctx.arc(b.x, b.y, clamp(b.scale * 0.42, 2.5, 11), 0, Math.PI * 2); ctx.fill();
      }
    });
  }
}

function drawRain(ctx, width, height, weather, time) {
  if (weather.rain <= 0.03) return;
  ctx.strokeStyle = 'rgba(200,225,245,' + (0.16 + weather.rain * 0.3) + ')';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  const count = Math.floor(weather.rain * 240);
  for (let i = 0; i < count; i++) {
    const x = (hashNoise(i, 91) * width + time * 130) % width;
    const y = (hashNoise(i, 97) * height + time * 620) % height;
    ctx.moveTo(x, y); ctx.lineTo(x - 7, y + 22);
  }
  ctx.stroke();
}

// Full scene render. state carries everything the renderer may read.
function drawScene(ctx, width, height, state) {
  const cam = makeCamera(state.plane, state.camMode, state.time);
  state.camera = cam;
  const pal = drawSky(ctx, width, height, cam, state.season, state.time);
  drawTerrain(ctx, width, height, cam, state.season, pal);
  drawRunways(ctx, width, height, cam, state.season, state.time);
  drawScatter(ctx, width, height, cam, state.scatter, state.season);
  drawStormCell(ctx, width, height, cam, state.storm, state.time);
  drawClouds(ctx, width, height, cam, state.season, state.time);
  drawObjectiveMarkers(ctx, width, height, cam, state.mission, state.time);
  // Falling crates and water drops.
  state.falling.forEach(function (item) {
    const p = projectPoint(cam, item.x, item.y, item.z, width, height);
    if (!p) return;
    ctx.fillStyle = item.kind === 'water' ? 'rgba(120,200,245,0.85)' : '#b07a3f';
    const s = clamp(p.scale * 1.4, 3, 22);
    ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    if (item.kind === 'crate') {
      ctx.strokeStyle = '#e8dcc4'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y - s * 1.1, s * 0.9, Math.PI, 0); ctx.stroke();
    }
  });
  // Fire site flames when a firefighting objective is live.
  if (state.mission && state.mission.contract.kind.id === 'fire') {
    const fire = FIRE_SITES[state.mission.contract.index % FIRE_SITES.length];
    const p = projectPoint(cam, fire.x, groundHeight(fire.x, fire.z) + 18, fire.z, width, height);
    if (p && p.depth < 5200) {
      for (let i = 0; i < 22; i++) {
        const fx = p.x + (hashNoise(i, Math.floor(state.time * 6)) - 0.5) * p.scale * 90;
        const fy = p.y - hashNoise(i, 3) * p.scale * 55;
        ctx.fillStyle = i % 3 ? 'rgba(240,110,40,0.85)' : 'rgba(255,190,70,0.9)';
        ctx.beginPath(); ctx.arc(fx, fy, clamp(p.scale * (4 + hashNoise(i, 5) * 7), 2, 26), 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = 'rgba(70,70,76,0.5)';
      ctx.beginPath(); ctx.ellipse(p.x + 30, p.y - p.scale * 90, clamp(p.scale * 60, 10, 130), clamp(p.scale * 30, 6, 60), 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Escort lead aircraft flying the route ahead of the player.
  if (state.escort) {
    drawAircraft(ctx, width, height, cam, state.escort, state.escort.heading, 0.02,
                 Math.sin(state.time * 0.7) * 0.18, AIRFRAMES[9], state.time * 30, false);
  }
  if (state.camMode !== 'cockpit') {
    drawAircraft(ctx, width, height, cam, state.plane, state.plane.heading, state.plane.pitch,
                 state.plane.roll, state.plane.frame, state.plane.propAngle, state.plane.gear > 0.5);
  }
  drawRain(ctx, width, height, state.weather, state.time);
  if (state.season.fog > 0.2) {
    ctx.fillStyle = 'rgba(190,205,200,' + (state.season.fog - 0.2) * 0.35 + ')';
    ctx.fillRect(0, 0, width, height);
  }
}

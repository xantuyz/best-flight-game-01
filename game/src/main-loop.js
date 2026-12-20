// Monsoon Atlas — main loop and game state: input, contract board, hangar,
// chart, refits, feats, autopilot demo, escort lead, falling cargo, daily
// seed, debrief payout and the fixed-timestep simulation.
'use strict';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');

function dailySeed() {
  const now = new Date();
  const key = now.getFullYear() * 372 + (now.getMonth() + 1) * 31 + now.getDate();
  return key % 18;
}

const state = {
  time: 0,
  season: SEASONS[0],
  weather: { wind: 3, gust: 2, rain: 0, storm: 0, windFrom: 0.8 },
  scatter: buildScatter(20261220),
  storm: makeStormCell(3),
  board: buildContractBoard(dailySeed()),
  selectedFrame: AIRFRAMES[0],
  plane: null,
  mission: null,
  camMode: 'chase',
  autopilot: true,
  boardOpen: true,
  paused: false,
  helpOpen: false,
  radio: [],
  falling: [],
  escort: null,
  stats: freshStats(),
  contractFilter: 'all',
  payoutDone: false,
  sortieStartedAt: 0,
  demoWaypoint: 0,
  camera: null,
};
state.plane = makeAircraft(state.selectedFrame, {});

try {
  const saved = window.localStorage.getItem('monsoon-atlas-stats');
  if (saved) state.stats = Object.assign(freshStats(), JSON.parse(saved));
} catch (err) { /* storage unavailable: progression stays in memory */ }

function saveStats() {
  try { window.localStorage.setItem('monsoon-atlas-stats', JSON.stringify(state.stats)); }
  catch (err) { /* in-memory only */ }
}

function radioSay(text) {
  state.radio.push(text);
  if (state.radio.length > 7) state.radio.shift();
  AtlasAudio.radioBeep();
}

function applySeason(season) {
  state.season = season;
  state.weather.wind = season.wind;
  state.weather.gust = season.gust;
  state.weather.rain = season.rain;
  state.weather.windFrom = 0.8 + season.wind * 0.05;
}

// Start (or restart) a contract sortie from its home strip.
function startContract(contract, frame) {
  state.selectedFrame = frame || state.selectedFrame;
  state.plane = makeAircraft(state.selectedFrame, refitBoosts(state.stats));
  placeOnStrip(state.plane, contract.home);
  state.plane.crates = contract.kind.id === 'cargo' ? 6 : 0;
  state.mission = buildMission(contract);
  state.mission.startedAt = state.time;
  state.sortieStartedAt = state.time;
  state.payoutDone = false;
  state.falling = [];
  state.escort = contract.kind.id === 'escort' ? { x: contract.home.x, y: 300, z: contract.home.z, heading: 0 } : null;
  applySeason(contract.season);
  state.storm = makeStormCell(contract.index);
  if (contract.kind.id === 'storm') {
    state.storm.x = (contract.home.x + contract.away.x) / 2 + 500;
    state.storm.z = (contract.home.z + contract.away.z) / 2;
  }
  state.autopilot = false;
  radioSay(contract.code + ' ' + contract.title + ' — cleared for take-off at ' + contract.home.name + '.');
  radioSay(contract.kind.verb + '. Reward ' + contract.reward + ' credits.');
}

// Free-flight / attract demo: autopilot tours the archipelago forever.
function startDemo() {
  const contract = state.board.find(function (c) { return c.kind.id === 'rings'; }) || state.board[0];
  startContract(contract, AIRFRAMES[3]);
  const obj = currentObjective(state.mission);
  placeAirborne(state.plane, obj.x - 1500, obj.y + 40, obj.z + 900, 35, 62);
  state.plane.gear = 0;
  state.autopilot = true;
  state.radio = ['Atlas Tower: demo circuit live — pick a contract to take the stick.'];
}

// ---- Contract board UI -------------------------------------------------
const boardEl = document.getElementById('board');

function renderPilotCard() {
  const s = state.stats;
  document.getElementById('pilot-card').innerHTML =
    '<b>' + pilotRank(s) + '</b> · ' + s.xp + ' XP<br>' +
    s.credits + ' credits · ' + s.contracts + ' contracts done<br>' +
    Object.keys(s.featsEarned).length + '/30 feats · ' +
    Object.keys(s.stripsLanded).length + '/18 strips · daily seed #' + dailySeed();
}

function renderContracts() {
  const filters = document.getElementById('contract-filters');
  filters.innerHTML = '';
  const kinds = [{ id: 'all', name: 'All 216' }].concat(MISSION_KINDS);
  kinds.forEach(function (kind) {
    const btn = document.createElement('button');
    btn.textContent = kind.name;
    if (state.contractFilter === kind.id) btn.className = 'active';
    btn.onclick = function () { state.contractFilter = kind.id; renderContracts(); };
    filters.appendChild(btn);
  });
  const list = document.getElementById('contract-list');
  list.innerHTML = '';
  state.board
    .filter(function (c) { return state.contractFilter === 'all' || c.kind.id === state.contractFilter; })
    .forEach(function (contract) {
      const btn = document.createElement('button');
      btn.className = 'contract' + (state.mission && state.mission.contract === contract ? ' current' : '');
      btn.innerHTML = '<b>' + contract.code + ' · ' + contract.title + '</b><br>' +
        '<span class="meta">' + contract.kind.verb + '<br>' +
        contract.home.name + ' → ' + contract.away.name + ' · ' + contract.distanceKm + ' km · ' +
        contract.season.name + ' · suggested ' + contract.suggested.name + '</span><br>' +
        '<span class="pay">' + contract.reward + ' credits · ' + contract.xp + ' XP</span>';
      btn.onclick = function () {
        AtlasAudio.ensureStarted();
        startContract(contract, state.selectedFrame);
        setBoardOpen(false);
      };
      list.appendChild(btn);
    });
}

function statBar(label, value) {
  return '<div>' + label + '<div class="bar"><i style="width:' + Math.round(clamp(value, 0, 1) * 100) + '%"></i></div></div>';
}

function renderHangar() {
  const grid = document.getElementById('hangar-grid');
  grid.innerHTML = '';
  AIRFRAMES.forEach(function (frame) {
    const card = document.createElement('button');
    card.className = 'frame-card' + (state.selectedFrame === frame ? ' selected' : '');
    card.innerHTML = '<h3><span class="swatch" style="background:' + frame.body + '"></span>' + frame.name + '</h3>' +
      '<p class="stats">' + frame.blurb + '<br>Cruise ' + Math.round(frame.cruise * 3.6) + ' km/h · stall ' +
      Math.round(frame.stall * 3.6) + ' km/h · wing ' + frame.wing + ' m · tank ' + frame.tank + ' · hull ' + frame.hull + '</p>' +
      statBar('Speed', frame.cruise / 118) + statBar('Agility', frame.agility / 1.4) +
      statBar('Endurance', frame.tank / 170) + statBar('Toughness', frame.hull / 150);
    card.onclick = function () {
      state.selectedFrame = frame;
      if (state.mission) startContract(state.mission.contract, frame);
      renderHangar();
      radioSay(frame.name + ' rolled out of the hangar.');
    };
    grid.appendChild(card);
  });
}

function renderChart() {
  const chart = document.getElementById('chart-canvas');
  const c = chart.getContext('2d');
  const W = chart.width, H = chart.height;
  const grad = c.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#2a8fb5'); grad.addColorStop(1, '#16618c');
  c.fillStyle = grad; c.fillRect(0, 0, W, H);
  const scale = Math.min(W, H) / (WORLD_SIZE * 1.04);
  function mx(x) { return W / 2 + x * scale; }
  function mz(z) { return H / 2 + z * scale; }
  ISLAND_SEEDS.forEach(function (s) {
    c.fillStyle = s[3] > 300 ? '#8a7a68' : '#69a854';
    c.beginPath(); c.ellipse(mx(s[0]), mz(s[1]), s[2] * scale * 0.85, s[2] * scale * 0.85, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(236,217,160,0.9)';
    c.beginPath(); c.ellipse(mx(s[0]), mz(s[1]), s[2] * scale * 0.88, s[2] * scale * 0.88, 0, 0, Math.PI * 2);
    c.globalAlpha = 0.25; c.fill(); c.globalAlpha = 1;
  });
  // Canyon line + storm cell + thermals.
  c.strokeStyle = 'rgba(90,66,44,0.9)'; c.lineWidth = 5; c.beginPath();
  for (let z = -2600; z <= 900; z += 140) {
    const x = -300 + 520 * Math.sin(z * 0.00085);
    if (z === -2600) c.moveTo(mx(x), mz(z)); else c.lineTo(mx(x), mz(z));
  }
  c.stroke();
  c.fillStyle = 'rgba(58,72,88,0.65)';
  c.beginPath(); c.arc(mx(state.storm.x), mz(state.storm.z), state.storm.r * scale, 0, Math.PI * 2); c.fill();
  THERMALS.forEach(function (t) {
    c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 2;
    c.beginPath(); c.arc(mx(t.x), mz(t.z), t.r * scale, 0, Math.PI * 2); c.stroke();
  });
  AIRSTRIPS.forEach(function (s) {
    c.fillStyle = state.stats.stripsLanded[s.code] ? '#7ad88a' : '#ffd76a';
    c.beginPath(); c.arc(mx(s.x), mz(s.z), 6, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#17303e'; c.lineWidth = 2; c.stroke();
    c.font = '700 13px system-ui, sans-serif'; c.textAlign = 'left';
    c.fillStyle = '#ffffff';
    c.fillText(s.code, mx(s.x) + 9, mz(s.z) + 4);
  });
  c.font = '700 17px system-ui, sans-serif'; c.fillStyle = '#eaf6ff'; c.textAlign = 'left';
  c.fillText('MONSOON ATLAS — 18 airstrips · canyon · storm cell · 8 thermals', 16, 28);
  const list = document.getElementById('chart-list');
  list.innerHTML = AIRSTRIPS.map(function (s) {
    return '<div><b>' + s.code + '</b> ' + s.name + ' — ' + s.kind + ' strip, ' + s.len + ' m, hdg ' +
      String(s.hdg).padStart(3, '0') + '°' + (state.stats.stripsLanded[s.code] ? ' ✓ landed' : '') + '</div>';
  }).join('');
}

function renderRefits() {
  const grid = document.getElementById('refit-grid');
  grid.innerHTML = '';
  REFITS.forEach(function (refit) {
    const owned = !!state.stats.refitsOwned[refit.id];
    const card = document.createElement('button');
    card.className = 'refit-card' + (owned ? ' owned' : '');
    card.innerHTML = '<h3>' + refit.name + (owned ? ' ✓ fitted' : '') + '</h3><p>' +
      refit.bay + ' bay · +' + Math.round((refit.boost - 1) * 100) + '% ' + refit.bay.toLowerCase() +
      ' performance<br>' + (owned ? 'Installed and flying.' : refit.cost + ' credits') + '</p>';
    card.onclick = function () {
      if (owned) return;
      if (state.stats.credits < refit.cost) { radioSay('Not enough credits for ' + refit.name + '.'); return; }
      state.stats.credits -= refit.cost;
      state.stats.refitsOwned[refit.id] = true;
      state.plane.boost = refitBoosts(state.stats);
      announceFeats();
      saveStats(); renderRefits(); renderPilotCard();
      radioSay(refit.name + ' fitted — feel it on the next sortie.');
    };
    grid.appendChild(card);
  });
}

function renderFeats() {
  const grid = document.getElementById('feat-grid');
  grid.innerHTML = '';
  FEAT_DEFS.forEach(function (feat) {
    const earned = !!state.stats.featsEarned[feat.id];
    const card = document.createElement('div');
    card.className = 'feat-card' + (earned ? ' earned' : '');
    card.innerHTML = '<span class="medal">' + (earned ? '🏅' : '☆') + '</span><h3>' + feat.name + '</h3><p>' + feat.hint + '</p>';
    grid.appendChild(card);
  });
}

function renderBoard() {
  renderPilotCard(); renderContracts(); renderHangar(); renderChart(); renderRefits(); renderFeats();
}

function setBoardOpen(open) {
  state.boardOpen = open;
  boardEl.classList.toggle('hidden', !open);
  if (open) { renderBoard(); AtlasAudio.menuMotif(); }
}

document.querySelectorAll('#board-tabs .tab').forEach(function (tab) {
  tab.onclick = function () {
    document.querySelectorAll('#board-tabs .tab').forEach(function (t) { t.classList.remove('active'); });
    tab.classList.add('active');
    ['contracts', 'hangar', 'chart', 'refits', 'feats'].forEach(function (name) {
      document.getElementById('tab-' + name).classList.toggle('hidden', name !== tab.dataset.tab);
    });
    if (tab.dataset.tab === 'chart') renderChart();
  };
});
document.getElementById('board-close').onclick = function () {
  AtlasAudio.ensureStarted();
  if (state.autopilot && state.mission) startContract(state.mission.contract, state.selectedFrame);
  setBoardOpen(false);
};

// ---- Input ---------------------------------------------------------------
const keys = {};
let dropQueued = false, photoQueued = false;
let mouseSteer = null;

window.addEventListener('keydown', function (ev) {
  const key = ev.key.toLowerCase();
  if (['tab', ' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) ev.preventDefault();
  AtlasAudio.ensureStarted();
  if (keys[key]) return;
  keys[key] = true;
  if (key === 'tab') setBoardOpen(!state.boardOpen);
  else if (key === 'h') toggleHelp();
  else if (key === 'escape') togglePause();
  else if (key === 'v') cycleCamera();
  else if (key === 'p') { state.autopilot = !state.autopilot; radioSay(state.autopilot ? 'Autopilot engaged.' : 'You have control.'); }
  else if (key === 'm') radioSay(AtlasAudio.toggleMute() ? 'Audio muted.' : 'Audio on.');
  else if (key === 'f') { state.plane.flap = state.plane.flap > 0.5 ? 0 : 1; radioSay('Flaps ' + (state.plane.flap ? 'down' : 'up') + '.'); }
  else if (key === 'g') { state.plane.gear = state.plane.gear > 0.5 ? 0 : 1; radioSay('Gear ' + (state.plane.gear ? 'down, three greens' : 'up') + '.'); }
  else if (key === 'x') dropQueued = true;
  else if (key === 'c') photoQueued = true;
  else if (key === 'r' && state.mission) { startContract(state.mission.contract, state.selectedFrame); setBoardOpen(false); }
  if (['arrowup','arrowdown','arrowleft','arrowright','w','a','s','d'].includes(key) && state.autopilot && !state.boardOpen) {
    state.autopilot = false;
    radioSay('Autopilot off — you have control.');
  }
});
window.addEventListener('keyup', function (ev) { keys[ev.key.toLowerCase()] = false; });

canvas.addEventListener('pointerdown', function (ev) {
  AtlasAudio.ensureStarted();
  mouseSteer = { x: ev.clientX, y: ev.clientY };
});
window.addEventListener('pointermove', function (ev) {
  if (mouseSteer) { mouseSteer.dx = ev.clientX - mouseSteer.x; mouseSteer.dy = ev.clientY - mouseSteer.y; }
});
window.addEventListener('pointerup', function () { mouseSteer = null; });
canvas.addEventListener('wheel', function (ev) {
  ev.preventDefault();
  state.plane.throttle = clamp(state.plane.throttle - Math.sign(ev.deltaY) * 0.07, 0, 1);
}, { passive: false });

function toggleHelp() {
  state.helpOpen = !state.helpOpen;
  document.getElementById('help').classList.toggle('hidden', !state.helpOpen);
}
function togglePause() {
  state.paused = !state.paused;
  document.getElementById('pause').classList.toggle('hidden', !state.paused);
  if (state.paused && state.mission) {
    document.getElementById('pause-line').textContent =
      state.mission.contract.code + ' ' + state.mission.contract.title + '\n' +
      state.plane.frame.name + ' · ALT ' + Math.round(state.plane.y) + ' m · SPD ' +
      Math.round(state.plane.speed * 3.6) + ' km/h · HDG ' + headingDeg(state.plane.heading) + '°';
  }
}
function cycleCamera() {
  const modes = ['chase', 'cockpit', 'wing', 'tower'];
  state.camMode = modes[(modes.indexOf(state.camMode) + 1) % modes.length];
  radioSay('Camera: ' + state.camMode + '.');
}
document.getElementById('help-close').onclick = toggleHelp;
document.getElementById('pause-resume').onclick = togglePause;
document.getElementById('pause-board').onclick = function () { togglePause(); setBoardOpen(true); };
document.getElementById('debrief-board').onclick = function () {
  document.getElementById('debrief').classList.add('hidden'); setBoardOpen(true);
};
document.getElementById('debrief-fly').onclick = function () {
  document.getElementById('debrief').classList.add('hidden');
};

function readControls() {
  const controls = { pitch: 0, roll: 0, yaw: 0, throttleDelta: 0, brake: false };
  if (keys['arrowdown'] || keys['s']) controls.pitch += 1;   // stick back: nose up
  if (keys['arrowup'] || keys['w']) controls.pitch -= 1;
  if (keys['arrowleft'] || keys['a']) controls.roll -= 1;
  if (keys['arrowright'] || keys['d']) controls.roll += 1;
  if (keys['q']) controls.yaw -= 1;
  if (keys['e']) controls.yaw += 1;
  if (keys['shift']) controls.throttleDelta += 0.55;
  if (keys['control']) controls.throttleDelta -= 0.55;
  if (keys[' ']) controls.brake = true;
  if (mouseSteer && mouseSteer.dx !== undefined) {
    controls.roll += clamp(mouseSteer.dx / 160, -1, 1);
    controls.pitch += clamp(mouseSteer.dy / 160, -1, 1);
  }
  return controls;
}

// ---- Autopilot -------------------------------------------------------------
function autopilotControls() {
  const plane = state.plane;
  const controls = { pitch: 0, roll: 0, yaw: 0, throttleDelta: 0, brake: false };
  let target = currentObjective(state.mission);
  if (!target) {
    const strips = [AIRSTRIPS[0], AIRSTRIPS[10], AIRSTRIPS[15], AIRSTRIPS[17], AIRSTRIPS[3]];
    const wp = strips[state.demoWaypoint % strips.length];
    target = { x: wp.x, y: 420, z: wp.z, kind: 'gate' };
    if (Math.hypot(plane.x - wp.x, plane.z - wp.z) < 700) state.demoWaypoint++;
  }
  if (!plane.airborne) {
    controls.throttleDelta = 0.8;
    if (plane.speed > plane.frame.stall * 1.25) controls.pitch = 0.75;
    return controls;
  }
  let tx = target.x, ty = target.y, tz = target.z;
  let approachSpeed = null;
  let headingOverride = null;
  let pitchOverride = null;
  if (target.kind === 'land' || target.kind === 'pickup') {
    const near = nearestStrip(target.x, target.z, 900);
    if (near) {
      const f = runwayFrame(near.strip);
      const guide = approachGuidance(plane, near.strip);
      plane.gear = 1; plane.flap = guide.alongBack < 1600 ? 1 : 0;
      approachSpeed = Math.max(plane.frame.stall * 1.45, 24);
      if (guide.alongBack > 420) {
        // Aim at a point on the extended centreline, on the 3° glidepath.
        const aimBack = guide.alongBack * 0.45;
        tx = f.cx - f.alongX * (f.halfLen + aimBack);
        tz = f.cz - f.alongZ * (f.halfLen + aimBack);
        ty = near.strip.elev + (f.halfLen + aimBack) * 0.040 + 4;
      } else {
        // Short final: hold runway heading, aim well ahead down the strip
        // and flare — never chase a point that falls behind the nose.
        headingOverride = near.strip.hdg * Math.PI / 180;
        tx = plane.x + f.alongX * 520;
        tz = plane.z + f.alongZ * 520;
        ty = near.strip.elev + 2;
        pitchOverride = plane.y - near.strip.elev > 5 ? -0.09 : -0.02; // descend, then flare
        if (plane.y - near.strip.elev < 30) controls.throttleDelta = -0.55;
      }
    }
  }
  if (target.kind === 'hover') ty = target.y + 18;
  const desiredHeading = headingOverride !== null ? headingOverride
    : Math.atan2(tx - plane.x, -(tz - plane.z));
  const headingError = wrapAngle(desiredHeading - plane.heading);
  controls.roll = clamp(headingError * 1.5, -0.9, 0.9);
  const dist = Math.hypot(tx - plane.x, tz - plane.z);
  const desiredPitch = pitchOverride !== null ? pitchOverride
    : clamp(Math.atan2(ty - plane.y, Math.max(120, dist)), -0.30, 0.30);
  controls.pitch = clamp((desiredPitch - plane.pitch) * 2.6, -1, 1);
  const targetSpeed = approachSpeed || (target.kind === 'hover' ? 16 : plane.frame.cruise * 0.92);
  controls.throttleDelta = clamp((targetSpeed - plane.speed) * 0.05, -0.6, 0.6);
  if (plane.speed < plane.frame.stall * 1.25) { controls.pitch = -0.7; controls.throttleDelta = 0.8; }
  return controls;
}

// ---- Sortie bookkeeping ----------------------------------------------------
function announceFeats() {
  checkFeats(state.stats).forEach(function (name) {
    radioSay('Feat earned: ' + name + ' 🏅');
    AtlasAudio.objectiveChime();
  });
}

function handleFlightEvent(event) {
  if (!event) return;
  const s = state.stats;
  if (event.type === 'takeoff') {
    s.takeoffs++;
    s.framesFlown[state.plane.frame.id] = true;
    radioSay('Airborne from ' + (state.mission ? state.mission.contract.home.name : 'the strip') + '. Gear up with G when ready.');
    announceFeats();
  } else if (event.type === 'landing') {
    s.landings++;
    if (event.strip) s.stripsLanded[event.strip.code] = true;
    if (!s.bestGrade || event.grade < s.bestGrade) s.bestGrade = event.grade;
    if (state.season.night) s.nightLanding = true;
    if (event.crosswind > s.crosswindLanding) s.crosswindLanding = event.crosswind;
    AtlasAudio.touchdownThump();
    radioSay(event.note + ' (crosswind ' + event.crosswind.toFixed(1) + ' m/s)');
    announceFeats();
  } else if (event.type === 'crash') {
    AtlasAudio.crashNoise();
    radioSay('Mayday — ' + event.reason + '. Press R to fly it again.');
  }
  saveStats();
}

function finishSortieIfDone() {
  const mission = state.mission;
  if (!mission || state.payoutDone || (!mission.finished && !mission.failed)) return;
  state.payoutDone = true;
  const elapsed = state.time - state.sortieStartedAt;
  const debrief = document.getElementById('debrief');
  if (mission.finished) {
    const result = missionMedal(mission, state.plane, elapsed);
    const payout = mission.contract.reward + Math.round(mission.score / 10);
    state.stats.credits += payout;
    state.stats.xp += mission.contract.xp;
    state.stats.contracts++;
    state.stats.kindsDone[mission.contract.kind.id] = true;
    document.getElementById('debrief-title').textContent = result.medal + ' — ' + mission.contract.title;
    document.getElementById('debrief-body').textContent =
      'Score ' + mission.score + ' · time ' + Math.round(elapsed) + ' s (par ' + result.par + ' s)\n' +
      'Payout ' + payout + ' credits · +' + mission.contract.xp + ' XP · rank ' + pilotRank(state.stats) + '\n' +
      'Hull ' + Math.round(state.plane.hull) + ' · fuel ' + Math.round(state.plane.fuel) + ' remaining';
    AtlasAudio.objectiveChime();
  } else {
    document.getElementById('debrief-title').textContent = 'Contract failed';
    document.getElementById('debrief-body').textContent =
      mission.contract.title + '\nThe archipelago is patient. Press R to retry, or Tab for another of the 216 contracts.';
  }
  announceFeats();
  saveStats();
  if (!state.boardOpen) {
    state.autopilot = false;
    debrief.classList.remove('hidden');
  }
}

// ---- Simulation step ---------------------------------------------------------
function stepSimulation(dt) {
  state.time += dt;
  stepStormCell(state.storm, dt);
  state.weather.storm = stormFactorAt(state.storm, state.plane.x, state.plane.z);
  state.weather.rain = clamp(state.season.rain + state.weather.storm * 0.55, 0, 1);
  state.weather.wind = state.season.wind + state.weather.storm * 9;

  let controls = (state.autopilot || state.boardOpen) ? autopilotControls() : readControls();
  if (state.mission && (state.mission.finished || state.mission.failed) && !state.boardOpen) {
    // Sortie over: throttle idle and brake to a stop, never take off again.
    controls = { pitch: 0, roll: 0, yaw: 0, throttleDelta: -1, brake: true };
  }
  if (state.mission && state.mission.contract.kind.id === 'thermal') {
    state.plane.throttle = Math.min(state.plane.throttle, 0.35); // motor rationed
  }
  const liftBefore = thermalLiftAt(state.plane.x, state.plane.y, state.plane.z);
  if (liftBefore > 0.5 && state.plane.airborne) state.stats.thermalClimb += liftBefore * dt;

  const actions = { dropPressed: dropQueued, photoPressed: photoQueued };
  if (dropQueued) {
    const obj = currentObjective(state.mission);
    state.falling.push({ kind: obj && obj.kind === 'douse' ? 'water' : 'crate',
      x: state.plane.x, y: state.plane.y - 3, z: state.plane.z,
      vx: Math.sin(state.plane.heading) * state.plane.speed * 0.7,
      vz: -Math.cos(state.plane.heading) * state.plane.speed * 0.7, vy: 0 });
    AtlasAudio.crateWhistle();
  }
  if (photoQueued) AtlasAudio.shutterClick();
  dropQueued = false; photoQueued = false;

  const event = stepFlight(state.plane, controls, state.weather, dt);
  handleFlightEvent(event);
  const message = stepMission(state.mission, state.plane, actions, event, dt, state.stats);
  if (message) {
    radioSay(message);
    if (message.includes('done') || message.includes('bullseye') || message.includes('aboard') ||
        message.includes('framed') || message.includes('grade')) AtlasAudio.objectiveChime();
  }
  if (state.plane.stalled && Math.floor(state.time * 2) !== Math.floor((state.time - dt) * 2)) {
    AtlasAudio.warningBuzz();
  }
  state.stats.maxAlt = Math.max(state.stats.maxAlt, state.plane.maxAlt);
  state.stats.maxSpeed = Math.max(state.stats.maxSpeed, state.plane.maxSpeed);
  state.stats.stallRecoveries = Math.max(state.stats.stallRecoveries, state.plane.stallRecoveries);

  // Falling cargo / water.
  state.falling = state.falling.filter(function (item) {
    item.vy -= 9.81 * dt * (item.kind === 'crate' ? 0.55 : 1);
    item.x += item.vx * dt; item.z += item.vz * dt; item.y += item.vy * dt;
    return item.y > groundHeight(item.x, item.z) + 1;
  });

  // Escort lead holds station ahead of the player toward the objective.
  if (state.escort) {
    const obj = currentObjective(state.mission);
    const tx = obj ? obj.x : state.plane.x, tz = obj ? obj.z : state.plane.z;
    const heading = Math.atan2(tx - state.plane.x, -(tz - state.plane.z));
    state.escort.x = state.plane.x + Math.sin(heading) * 210 + Math.cos(state.time * 0.4) * 30;
    state.escort.z = state.plane.z - Math.cos(heading) * 210;
    state.escort.y = state.plane.y + 14 + Math.sin(state.time * 0.8) * 6;
    state.escort.heading = heading;
  }

  AtlasAudio.updateFlight(state.plane, state.weather, dt);
  finishSortieIfDone();
}

// ---- Poses for screenshots and validation -----------------------------------
function setPose(name) {
  document.getElementById('debrief').classList.add('hidden');
  if (name === 'board') {
    startDemo();
    setBoardOpen(true);
    return;
  }
  setBoardOpen(false);
  if (name === 'cover') {
    // Coastal ring race out of Port Saffron: sea, harbour town, runway and
    // the first ring all in one frame.
    const base = state.board.find(function (c) { return c.kind.id === 'rings'; });
    const contract = Object.assign({}, base, {
      home: AIRSTRIPS[0], away: AIRSTRIPS[15], season: SEASONS[0],
      title: 'Ring Race · PSF→JSP',
    });
    startContract(contract, AIRFRAMES[3]); // Viper racer
    applySeason(SEASONS[0]);
    state.storm.x = 5200; state.storm.z = 5200; // keep the cover sky clear
    // Ring hung over the Port Saffron threshold, runway and harbour ahead.
    const strip = AIRSTRIPS[0];
    const ring = objective('ring', strip.x, strip.elev + 105, strip.z, 52, 'Ring 1 of 5');
    ring.heading = strip.hdg * Math.PI / 180;
    state.mission.objectives[0] = ring;
    const f = runwayFrame(strip);
    placeAirborne(state.plane, f.cx - f.alongX * 1050, strip.elev + 118, f.cz - f.alongZ * 1050,
                  strip.hdg, 64);
    state.plane.gear = 0; state.plane.throttle = 0.86; state.plane.roll = -0.12;
    state.camMode = 'chase'; state.autopilot = false;
    state.radio = ['Atlas Tower: ring one over the threshold, golden calm at Port Saffron.'];
  } else if (name === 'aurora') {
    const found = state.board.find(function (c) { return c.kind.id === 'ils'; }) || state.board[5];
    const contract = Object.assign({}, found, { season: SEASONS[2] });
    startContract(contract, AIRFRAMES[9]); // Swift tourer
    applySeason(SEASONS[2]);
    const strip = AIRSTRIPS[3]; // Aurora Point
    const f = runwayFrame(strip);
    placeAirborne(state.plane, f.cx - f.alongX * 1500, strip.elev + 150, f.cz - f.alongZ * 1500, strip.hdg, 46);
    state.plane.gear = 1; state.plane.flap = 1; state.plane.throttle = 0.44; state.plane.pitch = -0.045;
    // Point the ILS objective at Aurora Point for the needles.
    state.mission.objectives = [
      objective('land', strip.x, strip.elev, strip.z, 460, 'ILS landing at Aurora Point — watch PAPI'),
    ];
    state.mission.current = 0;
    state.camMode = 'cockpit'; state.autopilot = false;
    state.radio = ['Aurora Tower: cleared ILS runway ' + strip.hdg + ', PAPI two white two red.'];
  } else if (name === 'storm') {
    const found = state.board.find(function (c) { return c.kind.id === 'canyon'; }) || state.board[6];
    const contract = Object.assign({}, found, { season: SEASONS[1] });
    startContract(contract, AIRFRAMES[7]); // Mule bushplane
    applySeason(SEASONS[1]);
    state.mission.current = 2;
    const gate = currentObjective(state.mission);
    const heading = Math.atan2(gate.x - (-300), -(gate.z - (-2300)));
    placeAirborne(state.plane, gate.x - Math.sin(heading) * 540, gate.y + 10, gate.z + Math.cos(heading) * 540,
                  heading * 180 / Math.PI, 48);
    state.plane.gear = 0; state.plane.throttle = 0.78; state.plane.roll = 0.22;
    state.storm.x = gate.x + 1500; state.storm.z = gate.z - 900;
    state.camMode = 'chase'; state.autopilot = false;
    state.radio = ['Stormwatch: cell east of the canyon, gates are yours, Mule.'];
  }
}

// ---- Boot + fixed-timestep loop ----------------------------------------------
function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

const params = new URLSearchParams(window.location.search);
const pose = params.get('pose');
if (pose) setPose(pose);
else { startDemo(); setBoardOpen(true); }

let lastMs = performance.now();
let accumulator = 0;
const STEP = 1 / 60;
function frame(nowMs) {
  const elapsed = Math.min((nowMs - lastMs) / 1000, 0.25);
  lastMs = nowMs;
  if (!state.paused && !state.helpOpen) {
    accumulator += elapsed;
    while (accumulator >= STEP) {
      stepSimulation(STEP);
      accumulator -= STEP;
    }
  }
  drawScene(ctx, canvas.width, canvas.height, state);
  if (!state.boardOpen) drawHud(ctx, canvas.width, canvas.height, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Hooks for automated validation (read-only state plus pose/contract entry).
window.__atlas = {
  state, counts: atlasCounts(), setPose, startContract,
  board: state.board, airframes: AIRFRAMES, airstrips: AIRSTRIPS, kinds: MISSION_KINDS,
};

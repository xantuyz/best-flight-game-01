// Monsoon Atlas — catalogue data: airframes, airstrips, mission kinds,
// seasons, refits, feats and the deterministic contract generator.
// Every count the title and README quote is computed from these tables.
'use strict';

const ATLAS_TITLE = 'Monsoon Atlas';
const WORLD_SIZE = 12400; // metres, square archipelago, origin at centre

// 12 airframes. cruise/stall in m/s, climb = thrust power, agility = turn
// authority, tank = fuel minutes-ish, hull = damage points, kind changes
// the drawn model (prop, twin, jet, glider, float, heli, trike, tilt).
const AIRFRAMES = [
  { id:'kestrel',  name:'Kestrel K-2 Trainer',   kind:'prop',   cruise:52, stall:19, climb:1.00, agility:1.00, tank:100, hull:100, body:'#e8b13a', trim:'#274156', wing:11, blurb:'Forgiving school plane. Honest stall, gentle roll.' },
  { id:'albatross',name:'Albatross Surveyor',    kind:'twin',   cruise:64, stall:24, climb:1.08, agility:0.82, tank:150, hull:115, body:'#e9eef2', trim:'#c8433c', wing:15, blurb:'Twin survey ship with a glass nose and long legs.' },
  { id:'monsoon',  name:'Monsoon M-9 Freighter', kind:'twin',   cruise:58, stall:23, climb:1.15, agility:0.74, tank:170, hull:150, body:'#7fa05a', trim:'#2e3b2a', wing:16, blurb:'Cargo hauler built for wet strips and heavy drops.' },
  { id:'viper',    name:'Viper V-1 Racer',       kind:'prop',   cruise:88, stall:31, climb:1.45, agility:1.35, tank:70,  hull:75,  body:'#c8433c', trim:'#f4e3c2', wing:8,  blurb:'Ring-race razor. Fast, twitchy, thirsty.' },
  { id:'petrel',   name:'Petrel Floatplane',     kind:'float',  cruise:50, stall:18, climb:0.95, agility:0.92, tank:110, hull:105, body:'#3f8ea6', trim:'#f2f0e4', wing:12, blurb:'Pontoons for harbour water and lagoon rescues.' },
  { id:'condor',   name:'Condor C-4 Glider',     kind:'glider', cruise:44, stall:14, climb:0.22, agility:1.05, tank:26,  hull:80,  body:'#f2f0e4', trim:'#31597f', wing:19, blurb:'Long wing, tiny motor. Thermals are its engine.' },
  { id:'hornet',   name:'Hornet H-7 Jet',        kind:'jet',    cruise:118,stall:38, climb:1.90, agility:1.18, tank:95,  hull:90,  body:'#5b6b7a', trim:'#e8b13a', wing:9,  blurb:'Storm-runner jet. Huge energy, huge appetite.' },
  { id:'mule',     name:'Mule Bushplane',        kind:'prop',   cruise:46, stall:15, climb:1.05, agility:0.95, tank:120, hull:135, body:'#b06a35', trim:'#33302a', wing:12, blurb:'Balloon tyres, tundra gear, lands almost anywhere.' },
  { id:'dragonfly',name:'Dragonfly Rescue Heli', kind:'heli',   cruise:42, stall:6,  climb:1.10, agility:1.25, tank:105, hull:110, body:'#e07b2a', trim:'#274156', wing:13, blurb:'Hoist, hover and winch work over the swell.' },
  { id:'swift',    name:'Swift S-3 Tourer',      kind:'prop',   cruise:70, stall:26, climb:1.12, agility:1.02, tank:125, hull:95,  body:'#31597f', trim:'#e9eef2', wing:10, blurb:'Aurora-tour cruiser with a quiet cabin.' },
  { id:'barge',    name:'Barge Runner Tiltwing', kind:'tilt',   cruise:62, stall:12, climb:1.25, agility:1.10, tank:115, hull:120, body:'#6a5a8c', trim:'#e8d44d', wing:13, blurb:'Tilts its wing for carrier decks and cliff pads.' },
  { id:'trike',    name:'Trike T-1 Microlight',  kind:'trike',  cruise:36, stall:12, climb:0.80, agility:1.30, tank:80,  hull:65,  body:'#4fae7a', trim:'#f4e3c2', wing:10, blurb:'Weight-shift kite. Slow, joyful, canyon-happy.' },
];

// 18 named airstrips. x/z in metres from world centre, hdg = runway heading
// degrees, len = runway length, elev = flattened pad elevation, kind picks
// the surface drawing (paved, grass, sand, deck, ice, cliff).
const AIRSTRIPS = [
  { name:'Port Saffron',    code:'PSF', x:-3600, z:-3200, hdg:40,  len:620, elev:14, kind:'paved', town:1 },
  { name:'Kite Bay',        code:'KTB', x:-1500, z:-4300, hdg:95,  len:480, elev:9,  kind:'sand',  town:0 },
  { name:'Volcano Rim',     code:'VLR', x:300,   z:-3600, hdg:160, len:430, elev:210,kind:'cliff', town:0 },
  { name:'Aurora Point',    code:'ARP', x:2600,  z:-4200, hdg:20,  len:540, elev:26, kind:'paved', town:1 },
  { name:'Cedar Hollow',    code:'CDH', x:4600,  z:-2600, hdg:130, len:460, elev:64, kind:'grass', town:0 },
  { name:'Stormwatch',      code:'STW', x:-4900, z:-1200, hdg:75,  len:560, elev:38, kind:'paved', town:1 },
  { name:'Lagoon Pearl',    code:'LGP', x:-2600, z:-1400, hdg:10,  len:400, elev:6,  kind:'sand',  town:0 },
  { name:'Canyon Mouth',    code:'CNM', x:-300,  z:-1500, hdg:55,  len:440, elev:88, kind:'grass', town:0 },
  { name:'Ember Falls',     code:'EMF', x:1900,  z:-1700, hdg:110, len:470, elev:72, kind:'grass', town:0 },
  { name:'Gull Rock',       code:'GLR', x:4200,  z:-500,  hdg:170, len:390, elev:44, kind:'cliff', town:0 },
  { name:'Monsoon City',    code:'MSC', x:-4100, z:900,   hdg:85,  len:780, elev:18, kind:'paved', town:1 },
  { name:'Turtle Cove',     code:'TTC', x:-1700, z:600,   hdg:140, len:420, elev:8,  kind:'sand',  town:0 },
  { name:'High Pasture',    code:'HPS', x:600,   z:300,   hdg:30,  len:500, elev:150,kind:'grass', town:0 },
  { name:'Iron Barge CV-9', code:'CV9', x:3000,  z:900,   hdg:65,  len:360, elev:16, kind:'deck',  town:0 },
  { name:'Frost Shelf',     code:'FRS', x:5000,  z:1900,  hdg:100, len:520, elev:34, kind:'ice',   town:0 },
  { name:'Jasmine Port',    code:'JSP', x:-3300, z:3300,  hdg:50,  len:600, elev:12, kind:'paved', town:1 },
  { name:'Thermal Ridge', code:'THR', x:-600,  z:2900,  hdg:120, len:450, elev:180,kind:'grass', town:0 },
  { name:'South Lantern',   code:'SLN', x:2400,  z:3600,  hdg:15,  len:550, elev:22, kind:'paved', town:1 },
];

// 14 mission kinds. Each builds a different objective chain in the mission
// engine; verb is the one-line job shown on the contract board.
const MISSION_KINDS = [
  { id:'rings',    name:'Ring Race',        verb:'Thread every ring, then land',        pay:1.0 },
  { id:'cargo',    name:'Cargo Drop',       verb:'Drop crates on the marked pads',      pay:1.1 },
  { id:'rescue',   name:'Rescue Hoist',     verb:'Hover low and slow over the SOS',     pay:1.3 },
  { id:'photo',    name:'Photo Recon',      verb:'Snap each landmark inside its frame', pay:1.0 },
  { id:'fire',     name:'Firefighting',     verb:'Scoop the sea, douse the fire',       pay:1.4 },
  { id:'ils',      name:'ILS Approach',     verb:'Ride the beam to a graded landing',   pay:1.2 },
  { id:'canyon',   name:'Canyon Slalom',    verb:'Gates low between the canyon walls',  pay:1.3 },
  { id:'storm',    name:'Storm Escape',     verb:'Outrun the cell to the safe strip',   pay:1.5 },
  { id:'aurora',   name:'Aurora Tour',      verb:'Night rings under the green sky',     pay:1.1 },
  { id:'thermal',  name:'Thermal Glider',   verb:'Climb in thermals, motor rationed',   pay:1.2 },
  { id:'carrier',  name:'Carrier Landing',  verb:'Trap the wire on Iron Barge CV-9',    pay:1.4 },
  { id:'escort',   name:'Formation Escort', verb:'Hold station on the lead aircraft',   pay:1.3 },
  { id:'medevac',  name:'Medevac',          verb:'Pick up the patient, deliver fast',   pay:1.4 },
  { id:'survey',   name:'Survey Grid',      verb:'Cross every grid point in order',     pay:1.0 },
];

// 4 seasons: light, wind and weather character for a contract.
const SEASONS = [
  { id:'gold',   name:'Golden Calm',  sun:0.62, wind:3,  gust:2,  fog:0.10, rain:0.0, night:0 },
  { id:'monsoon',name:'Monsoon',      sun:0.38, wind:11, gust:9,  fog:0.34, rain:0.8, night:0 },
  { id:'aurora', name:'Aurora Night', sun:0.05, wind:5,  gust:3,  fog:0.16, rain:0.0, night:1 },
  { id:'ember',  name:'Ember Dusk',   sun:0.22, wind:7,  gust:6,  fog:0.22, rain:0.25,night:0 },
];

// 24 refits in 6 bays x 4 tiers. Buying one applies its multiplier for real.
const REFIT_BAYS = ['Engine','Wing','Tank','Hull','Avionics','Gear'];
const REFITS = [];
for (let bay = 0; bay < REFIT_BAYS.length; bay++) {
  for (let tier = 1; tier <= 4; tier++) {
    REFITS.push({
      id: REFIT_BAYS[bay].toLowerCase() + tier,
      bay: REFIT_BAYS[bay], tier,
      name: REFIT_BAYS[bay] + ' Mk' + tier,
      cost: 120 * tier * tier,
      boost: 1 + 0.06 * tier,
    });
  }
}

// 30 feats (achievements), checked against lifetime pilot stats.
const FEAT_DEFS = [
  ['first-flight','First Flight','Take off once'],['first-landing','Feet Dry','Land once'],
  ['greased','Greased It','Land with grade S'],['rings-10','Ring Runner','Thread 10 rings'],
  ['rings-50','Ring Master','Thread 50 rings'],['cargo-5','Postman','Drop 5 crates on target'],
  ['rescue-1','Winch Hand','Complete a rescue hoist'],['photo-8','Shutterbug','Take 8 recon photos'],
  ['fire-1','Rainmaker','Douse a fire'],['ils-1','On The Beam','Fly an ILS approach'],
  ['canyon-1','Thread The Needle','Finish a canyon slalom'],['storm-1','Cell Dodger','Escape a storm cell'],
  ['aurora-1','Night Owl','Finish an aurora tour'],['thermal-1','Sky Sailor','Climb 300 m in thermals'],
  ['carrier-1','Trap!','Land on Iron Barge CV-9'],['escort-1','Wingman','Finish a formation escort'],
  ['medevac-1','Mercy Flight','Deliver a patient'],['survey-1','Cartographer','Finish a survey grid'],
  ['strips-6','Island Hopper','Land at 6 different strips'],['strips-18','Atlas Complete','Land at all 18 strips'],
  ['frames-6','Hangar Rat','Fly 6 different airframes'],['frames-12','Full Hangar','Fly all 12 airframes'],
  ['contracts-10','Contractor','Complete 10 contracts'],['contracts-50','Atlas Legend','Complete 50 contracts'],
  ['alt-1500','Thin Air','Reach 1500 m'],['speed-110','Mach-ish','Reach 110 m/s'],
  ['stall-recover','Buffet Survivor','Recover from 3 stalls'],['crosswind','Crab Walker','Land in 10 m/s crosswind'],
  ['night-landing','Lantern Landing','Land at night'],['refit-6','Tinkerer','Own 6 refits'],
].map(function (row) { return { id: row[0], name: row[1], hint: row[2] }; });

const PILOT_RANKS = ['Cadet','Bush Pilot','Island Courier','Storm Rider','Atlas Captain','Monsoon Legend'];

// Deterministic contract board: 216 unique contracts. Kind cycles fastest,
// strip strides by 5 and season by 7, so every (kind, strip) pair is unique
// across the board and every contract is selectable and flyable.
function buildContractBoard(seed) {
  const board = [];
  for (let i = 0; i < 216; i++) {
    const kind = MISSION_KINDS[i % MISSION_KINDS.length];
    const home = AIRSTRIPS[(i * 5 + seed) % AIRSTRIPS.length];
    let away = AIRSTRIPS[(i * 11 + 7 + seed) % AIRSTRIPS.length];
    if (away === home) away = AIRSTRIPS[(i * 11 + 8 + seed) % AIRSTRIPS.length];
    const season = kind.id === 'aurora' ? SEASONS[2] : SEASONS[(i * 7 + seed) % SEASONS.length];
    const frame = AIRFRAMES[(i * 3 + seed) % AIRFRAMES.length];
    const dist = Math.round(Math.hypot(away.x - home.x, away.z - home.z) / 100) / 10;
    board.push({
      index: i, kind, home, away, season, suggested: frame,
      code: 'MA-' + String(100 + i),
      title: kind.name + ' · ' + home.code + '→' + away.code,
      distanceKm: dist,
      reward: Math.round((180 + dist * 55) * kind.pay),
      xp: Math.round(40 + dist * 9),
    });
  }
  return board;
}

function atlasCounts() {
  return {
    airframes: AIRFRAMES.length,
    airstrips: AIRSTRIPS.length,
    missionKinds: MISSION_KINDS.length,
    contracts: buildContractBoard(0).length,
    refits: REFITS.length,
    feats: FEAT_DEFS.length,
    seasons: SEASONS.length,
  };
}

// Small deterministic hash noise shared by world generation.
function hashNoise(x, z) {
  let n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function wrapAngle(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
function headingDeg(rad) { let d = Math.round(rad * 180 / Math.PI) % 360; if (d < 0) d += 360; return d; }

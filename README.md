# Monsoon Atlas — 12 airframes, 18 airstrips, 216 contracts, 14 mission types, storm seasons, carrier & canyon, ILS/PAPI, refits & feats

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/xantuyz/best-flight-game-01/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/xantuyz/best-flight-game-01/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A complete archipelago flight game in plain HTML/CSS/JavaScript — no
libraries, no network, no assets. Open `game/index.html` in desktop Chrome
and fly. The world is a software-3D island chain: volcano crater, winding
canyon, harbour towns with cranes and lighthouses, forests, lagoons and an
aircraft carrier barge, rendered from an analytic heightfield so physics
and picture always agree.

## What's in the atlas

- **12 airframes** — trainer, twin surveyor, freighter, ring racer,
  floatplane, glider, jet, bushplane, rescue helicopter, tourer,
  tiltwing and microlight, each with its own cruise/stall speeds, climb,
  agility, tank, hull, wing and drawn model (prop, twin, floats, rotor…).
- **18 named airstrips** — paved, grass, sand, cliff, ice and the Iron
  Barge CV-9 carrier deck, all landable, all on the campaign chart.
- **216 contracts** on the board, generated deterministically from the
  daily seed: mission kind × home strip × destination × season × suggested
  airframe, every one selectable and flyable.
- **14 mission types** — ring race, cargo drop, rescue hoist, photo recon,
  firefighting scoop-and-douse, ILS approach, canyon slalom, storm escape,
  aurora night tour, thermal glider (motor rationed), carrier landing,
  formation escort, medevac pickup-and-deliver, survey grid.
- **4 storm seasons** — Golden Calm, Monsoon rain, Aurora Night with green
  curtains and stars, Ember Dusk — plus a drifting storm cell with
  turbulence and lightning, gusts, crosswind and 8 thermal columns.
- **Flight model** — energy, stall break with buffet shake, throttle,
  flaps, gear drag, fuel burn, hull damage, wind drift, ground roll,
  take-off rotation, S/A/B/C landing grades, belly landings, ditching,
  rough-field arrivals and crashes that read as what happened.
- **Instruments** — huge ALT / SPD / HDG readouts, compass tape, attitude
  ball, throttle/fuel/hull bars, atlas minimap with storm cell and route,
  radio log, stall/fuel/gear warnings, ILS localiser+glide needles and
  PAPI calls, cockpit dashboard with round gauges.
- **Cameras** — chase, cockpit, wing and tower (V). Autopilot demo flies
  the attract circuit behind the contract board and can be engaged any
  time (P); any stick input takes control back.
- **Progression** — credits, XP, six pilot ranks, **24 refits** in six bays
  that really change engine/wing/tank/hull/avionics/gear performance, and
  **30 feats** from First Flight to Atlas Complete (land at all 18 strips).
- **Audio** — fully synthesized WebAudio: engine, wind and rain, radio
  beeps, objective chimes, stall buzzer, crate whistle, shutter click.

## Controls

Arrows/WASD stick and bank · Q/E rudder · Shift/Ctrl throttle · Space
brake · F flaps · G gear · X drop crate/water · C photo · V camera ·
Tab contract board · P autopilot · R restart sortie · Esc pause ·
H help · M mute. Mouse drag steers, wheel trims throttle.

## Layout

`game/src/atlas-data.js` catalogue and contract generator ·
`world-gen.js` archipelago heightfield, strips, thermals, storm ·
`flight-model.js` physics and landing grades ·
`mission-engine.js` objective chains, medals, feats, refits ·
`render3d.js` software 3D renderer and aircraft models ·
`hud-panels.js` glass HUD, minimap, cockpit ·
`audio-synth.js` WebAudio synthesis ·
`main-loop.js` state, input, board UI, autopilot, fixed-timestep loop.
`main.ts` copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` with the vendored make.fun builder.

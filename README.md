# Sablewing Aurora Post — 6 sorties, 34 rings & cargo drops, 3 island runways, storm/canyon/aurora-night, stall+fuel+hull+wind model, glass HUD with minimap & radio log

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/xantuyz/best-flight-game-01/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/xantuyz/best-flight-game-01/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

Pilot the cream-and-teal amphibian mail plane *Sablewing* around a volcanic
archipelago. Six sorties — Dawn Rings, Crosswind Cargo Drop, Canyon Slalom,
Storm Approach, Aurora Night Mail and Sunset Engine-Out — plus free flight.
Thread 34 coral rings, drop the mail crate on the harbour target, sip fuel
from teal depots, ride storm gusts to a PAPI-guided landing, fly with a goose
escort under a living aurora, and grease the flare for a silk-landing grade.

- Flight model: stall with buffet and alarm, energy pitch↔speed exchange,
  throttle/flap/gear/airbrake drag, crosswind + gusts + storm turbulence,
  fuel burn, hull damage, ditching, landing grade by fpm/centreline/alignment.
- Glass HUD: ALT/SPD/HDG tapes, attitude ball, island minimap with rings and
  runways, wind readout, fuel/hull/throttle bars, co-pilot radio log.
- Raw WebGL written from scratch (sky/aurora/storm shader, sparkling sea,
  fog), synthesised WebAudio (engine, wind, rain, chimes, radio blips).
  No libraries, no network, no external assets.

Controls: mouse = stick, arrows/A/D pitch & roll, W/S throttle, F flap,
G gear, Space airbrake, B cargo drop, E relight, C camera, P pause,
R restart, M mute, 1–7 choose sortie, Enter fly, D demo autopilot.

Open `game/index.html` in desktop Chrome, or serve `game/` with any static
server. `node main.ts` copies `game/` + `screenshots/` to
`MAKEFUN_OUTPUT_DIR` (or `/output`) and writes `dossier.json`.

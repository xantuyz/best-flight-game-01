# Sablewing Post

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![make.fun rank](https://make.fun/badge/best-flight-game-20261219-1200/xantuyz/best-flight-game-01/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![make.fun reward](https://make.fun/badge/best-flight-game-20261219-1200/xantuyz/best-flight-game-01/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A complete island mail flight game for the desktop browser, built for the
make.fun "Make the best flight game" bounty. Fly the little cream-and-teal
amphibian mail plane between volcanic islands at golden hour: thread the
coral route rings, manage throttle, stall, fuel, hull and crosswind, then
grease the landing on a lit island strip.

## Sorties

1. **Dawn Rings** — 8 rings around Sable Bay, then land home.
2. **Crosswind Cargo** — 10 rings through the river valley and north pass,
   gusting crosswind and tight fuel with two refill depots.
3. **Sunset Landing** — engine out at altitude, glide, relight, and fly the
   lit approach gates into Eastfield.
4. **Free Flight** — no timer; seeded rings keep appearing.

Scoring combines rings, centreline accuracy, touchdown sink rate, time,
fuel and hull left, with bronze/silver/gold medals per sortie.

## Controls

- **Mouse** — virtual stick (pitch and roll)
- **Arrow keys / A D** — pitch and roll, **Q E** rudder
- **W S** or **Shift Ctrl** — throttle, **Space** airbrake
- **F** flaps, **G** gear, **C** chase/cockpit camera
- **P** pause, **R** restart, **M** mute, **Enter** start

## Technology

Hand-written WebGL renderer (no libraries, no network requests, no external
assets), Canvas 2D instrument HUD with altitude/speed/heading tapes, a
fixed-timestep flight model with stall, energy management, fuel burn and
landing grades, seeded procedural archipelago terrain, and a WebAudio
synth for engine, wind, chimes and alarms. Everything runs from static
files: open `game/index.html` in a desktop browser, or serve the folder.

## Hand-in

`main.ts` (Node 22) copies `game/` and `screenshots/` to
`MAKEFUN_OUTPUT_DIR` (or `/output`) and writes `dossier.json` via
`buildDossier` from `vendor/makefun-game.ts`.

## License

MIT — see `LICENSE`.

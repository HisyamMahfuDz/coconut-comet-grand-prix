# Coconut Comet Grand Prix

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/HisyamMahfuDz/coconut-comet-grand-prix/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/HisyamMahfuDz/coconut-comet-grand-prix/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

Built for the [make.fun best kart racer game bounty](https://make.fun/bounty/best-kart-racer-game-20261222-1600). Referral code: `0a6j83jv`

An original 8-kart arcade racer around the **Palm Cove Circuit** — a
tropical island loop with red-and-white kerbs, a grandstand full of
fans, an infield lake with beach umbrellas, hot-air balloons, fictional
billboards (Mango Motors, Turtle Taxi, Coconut FM…), glowing
cracked-coconut item crates, blue boost pads and a loose dirt
shortcut that cuts the north-east dip. Three laps, seven rubber-band rivals, and a chequered
finish arch you can absolutely cross first.

Static files only — no build step, no network requests. All art is
canvas vector shapes painted in code; all sound is a WebAudio synth.

## How to play

You start 5th on the painted 2x4 grid on the southern straight,
under the FINISH gantry. Grab coco crates, hit the blue boost
pads, drift through corners to charge a mini-boost, and take the dirt
shortcut when you're brave (shorter, but loose). Grass slows you right
down. First kart over the line after lap 3 wins; the results screen
shows the full finishing order of all 8 drivers.

Items (all icons hand-drawn in canvas): Rocket Boost, Banana Peel
(hit one and you spin out), Coco Shield (a bubble that blocks one
spin) and Storm Zap (the rival ahead of you spins out under a
branching lightning bolt).

| Input | Action |
|---|---|
| `W A S D` / arrow keys | drive & steer |
| `Shift` or right-click (hold, while turning) | drift — release for a mini-boost |
| `Space` / click | use item |
| Mouse hold + move | gas + steer |
| `R` / `P` / `M` | restart / pause / mute |

Sequential checkpoints guard every lap, so cutting across the island
never counts — only the marked dirt shortcut is a legal line.

## Run it

```sh
node serve.ts          # then open http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the dossier
```

## Layout

- `game/index.html` — page shell (1280×720 canvas)
- `game/js/world.js` — spline circuit, surface tests, painted island
- `game/js/racers.js` — kart physics, rival AI, items, kart painting
- `game/js/hud.js` — dash, standings, minimap, title/results screens
- `game/js/sound.js` — WebAudio synth effects + engine hum
- `game/js/engine.js` — race director: input, camera, pickups, staging
- `main.ts` — make.fun hand-in (copies `game/` + `screenshots/`, writes dossier)
- `vendor/makefun-game.ts` — kit library, unchanged
- `screenshots/` — 4 real renders of the game (cover, grid, items, finish)

Screenshot staging: open `game/index.html?shot=cover|grid|items|finish`
to arrange the real game state for each shot. `?auto=1` lets the
autopilot drive the player kart (used for acceptance testing).

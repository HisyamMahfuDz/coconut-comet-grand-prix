# Turbo Tumble GP 🏁

An original 8-kart arcade racer around the **Palm Cove Circuit**: red-and-white
kerbs, a grandstand full of bouncing fans, a lake in the infield, hot-air
balloons, item boxes, boost pads and a cheeky dirt shortcut through the
northern hairpin. Three laps, seven rival drivers with rubber-band AI, and a
finish line you can absolutely cross first.

Static files only — no build step, no network requests, all art and sound are
generated in code (canvas vector shapes + WebAudio synth).

## How to play

You start 5th on the grid. Grab glowing **? item boxes**, hit the blue
**boost pads**, drift through corners to charge a mini-boost, and cut the
**dirt shortcut** when you're brave (it's shorter but loose). Grass slows you
right down. First kart across the line after lap 3 wins; the results screen
shows the full finishing order.

Items: 🚀 Rocket Boost · 🍌 Banana Peel (drop it behind you) ·
🫧 Bubble Shield (blocks one hit) · ⚡ Storm Zap (spins every rival ahead).
Drivers further back roll stronger items, so nobody is ever out of the race.

## Controls

| Input | Action |
|---|---|
| `W A S D` / arrow keys | accelerate, steer, brake/reverse |
| `Shift` or hold right mouse (while steering) | drift — release for a mini-boost |
| `Space` or left click | use item |
| Hold left mouse + move mouse | accelerate + steer toward the cursor side |
| `Enter` / click | start the race |
| `R` | restart |
| `P` | pause |
| `M` | mute |

## Run it

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Or open `game/index.html` through any static file server in desktop Chrome.

## Layout

- `game/index.html` — page shell
- `game/src/track.js` — Palm Cove Circuit centerline, shortcut, decoration scatter
- `game/src/karts.js` — race simulation: physics, AI, items, drift, laps, results
- `game/src/render.js` — canvas rendering: track, karts, HUD, minimap, screens
- `game/src/audio.js` — WebAudio synth (engine, pickups, boosts, fanfare)
- `game/src/main.js` — input, camera, game loop, screenshot staging
- `main.ts` — hands the entry in (copies `game/` + `screenshots/`, writes `dossier.json`)
- `screenshots/` — four real renders of the game (cover first)

MIT licensed — see `LICENSE`.

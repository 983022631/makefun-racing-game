# Emberline GP

[![make.fun bounty](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/983022631/makefun-racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/983022631/makefun-racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

An original top-down racing game for the make.fun best-racing-game bounty
(`best-racing-game-20261202-2000`). Three laps of the Emberline Circuit
against three computer drivers — Vesk, Mira and Tolm — in a single static
page that plays offline in a desktop browser.

## Play

Serve `game/` with any static file server and open `index.html`, for example:

```sh
python3 -m http.server 8080 --directory game
```

Controls: arrow keys or WASD drive, Space is the handbrake (hold it through
a corner to drift), Enter starts, P pauses, R restarts.

Brake early for the hairpin at the top of the circuit; running onto the
grass costs speed. The HUD shows lap, race time, position, best lap and a
speedometer, and the results panel ranks the field at the finish.

## Layout

- `game/index.html` — the page; everything it loads lives under `game/`.
- `game/src/track.js` — circuit geometry and road queries.
- `game/src/car.js` — car physics, drifting and the computer drivers.
- `game/src/race.js` — countdown, laps, positions and the finish.
- `game/src/render.js` — canvas drawing, HUD and panels.
- `game/src/input.js` — keyboard controls.
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=cover` etc.).
- `game/src/main.js` — boot and the fixed-step loop.
- `main.ts` — copies `game/` and `screenshots/` to the output directory and
  writes `dossier.json` with the kit library in `vendor/makefun-game.ts`.
- `screenshots/` — four real renders of the game; the first is the cover.

## Licence

MIT. See `LICENSE`.

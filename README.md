[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Sanderbondd/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Sanderbondd/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

# Emberfall Vale — a survival game

Wren, a forager of the vale, must live through three nights. By day she gathers wood,
stone, fibre and berries from a living valley — trees to chop, rocks to crack, bushes
to pick, grass to cut. Before dark she builds a campfire, lights a torch, sharpens a
spear. When night falls the ember wolves come out of the dark, eyes glowing, and only
firelight holds them back. Eat to stay fed, stay fed to heal, and see the dawn of the
fourth day to survive the vale.

An entry for make.fun's "Make the best survival game" bounty.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static server
and open http://localhost:8080). No network, no build step, no libraries — plain canvas
and vanilla JS, with sounds synthesised by WebAudio.

| Action | Input |
| --- | --- |
| Walk | WASD / arrow keys |
| Gather & fight | Click or Space (aim with the mouse) |
| Eat a berry / meat | Q |
| Craft campfire / torch / spear / berry stew | 1 / 2 / 3 / 4 (or click the buttons) |
| Pause | P or Esc |

## The day-night rhythm

A full day lasts 150 seconds: 90 of daylight, then 60 of night. Hunger drains through
the day; an empty belly starves you, a full one heals you. Each night brings one more
ember wolf than the last, up to four. Wolves will not close within a campfire's light,
so where you build it is where you stand. Survive to the dawn of day 4 to win.

## Layout

- `game/index.html` — the page; `game/src/` holds the game, one file per job:
  `config.js` (tunables), `random.js` (seeded vale), `input.js` (keyboard & mouse),
  `daynight.js` (the clock and the dark), `crafting.js` (recipes), `world.js`
  (the simulation), `enemies.js` (the ember wolves), `render.js` (canvas & HUD),
  `audio.js` (synthesised sounds), `shots.js` (deterministic screenshot scenes),
  `main.js` (boot and the game loop).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output`
  and writes `dossier.json` with the vendored make.fun library.
- `shots.json` — the four deterministic screenshot scenes (`?shot=start|day|night|end`).

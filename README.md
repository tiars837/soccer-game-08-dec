# Ember Kickoff — 5-a-side Soccer

A complete, original 2D top-down soccer game that runs offline in a desktop
browser from static files. Ember FC (red) takes on Azure FC (blue) in a
two-minute, five-a-side match — first to three goals wins it early.

## How to play

Open `game/index.html` in desktop Chrome (or serve `game/` with any static
server). No build step, no network requests, no downloads.

- **WASD / arrow keys** — move the player you control (white ring). Control
  auto-switches to the teammate nearest the ball.
- **Space** — pass to the best-placed teammate, or shoot when you are close
  to the opponent's goal.
- **Click** — pass toward the clicked point, or shoot when you click inside
  the goal mouth.
- **Shift** — sprint. Sprinting drains stamina (the bar under your player and
  top right); it recovers when you stop sprinting.
- **Enter / click** — kick off. **P** — pause. **M** — mute. **R** — restart
  after full time.

## What is in the game

- A full match that can end: a two-minute clock, first to three goals, a
  full-time screen with the result and a restart.
- Passing that travels to a teammate running onto the ball, pressing AI that
  tackles and shoots, and AI teammates that make runs into space.
- Shots that rise and arc (the ball has real height and a shadow on the
  grass), a goal flash, a score update, and a crowd that jumps, waves and
  cheers — with a WebAudio whistle, kick thump and goal chime, all
  synthesised in code.
- A marked pitch with penalty areas, a centre circle, two goals with nets,
  readable kits, a scoreboard and a clock.
- Deterministic screenshot scenes: open `game/index.html?shot=start`,
  `?shot=play`, `?shot=goal` or `?shot=end` for a frozen, reproducible
  render of each moment.

## Structure

The source is split into files with one clear job each under `game/src/`:

- `config.js` — pitch, teams, timings and tuning
- `random.js` — seeded randomness, so play and screenshots are reproducible
- `input.js` — keyboard and mouse input
- `audio.js` — WebAudio sounds, generated in code, no audio files
- `pitch.js` — stadium, crowd and pitch rendering
- `ball.js` — ball physics, height, spin and the net
- `players.js` — players, stamina, passing, shooting and the AI
- `match.js` — match phases, scoreboard, clock and goals
- `main.js` — game loop, HUD, screens and screenshot mode

## Badges

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/tiars837/soccer-game-08-dec/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/tiars837/soccer-game-08-dec/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

## License

MIT — see `LICENSE`.

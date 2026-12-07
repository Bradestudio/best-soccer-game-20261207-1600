# EMBER DERBY — Foxes vs Sharks

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/bradestudio/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/bradestudio/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

An original 5-a-side soccer game, built for the
[make.fun bounty "Make the best soccer game"](https://make.fun/bounty/best-soccer-game-20261207-1600).
Under the floodlights, the **Ember Foxes** (you) take on the **Azure
Sharks** in a two-minute derby: kick off, dribble, pass, shoot, beat the
keeper — and hold the lead until the final whistle.

## How to play

- **WASD / Arrow keys** — move the controlled player (white ring + arrow;
  control switches automatically to the Fox nearest the ball)
- **SPACE** — shoot at the Sharks' goal
- **SHIFT / K** — pass to the best-placed teammate
- **Click the pitch** — kick the ball toward that spot
- **P / ESC** — pause · **R** — restart the match · **ENTER** — kick off / play again

The match: kickoff, a 2:00 clock on the scoreboard, goals with a celebration
and confetti, the conceding team kicking off again, and full time with the
result, shots and saves. Goalkeepers parry shots away toward the wings;
defenders tackle; a dribbled ball over the line inside the mouth counts,
so the defence has to stop the carrier before the line.

## Run it

Static files, no build step, no network:

```sh
node serve.ts            # http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
node playtest.mjs        # 22 headless assertions over the match rules
node take-shots.mjs      # re-renders the four screenshots (serve.ts on :8901)
node cdp-playtest.mjs    # drives the real game in headless Chrome over CDP
```

Screenshots are real renders of the game's own `?shot=` states
(cover / play / goal / full-time, seed 1), 1280×480 JPEG, each under 256 KiB.

## Files

| Path | What it is |
| --- | --- |
| `main.ts` | The hand-in program (Node 22, stdlib only): copies `game/` + `screenshots/` to `/output` and writes `dossier.json` with the kit's vendored `vendor/makefun-game.ts` |
| `game/index.html` | The page: full-window canvas, no external files |
| `game/src/config.js` | Tuning numbers, teams, palette |
| `game/src/world.js` | The match: players, ball physics, goals, clock, AI, tackles |
| `game/src/render.js` | Canvas drawing: stadium, pitch, players, scoreboard, screens |
| `game/src/input.js` | Keyboard + pointer input |
| `game/src/audio.js` | Synthesised kicks, whistles and goal cheers (WebAudio, no files) |
| `game/src/shots.js` | Screenshot states (`?shot=...`) |
| `game/src/random.js` | Seeded RNG (mulberry32) |
| `playtest.mjs` | Headless logic tests of the rules |
| `take-shots.mjs` | Headless-Chrome screenshot capture |
| `cdp-playtest.mjs` | Interactive play test over CDP |

## Verification done in this session

- `node playtest.mjs` — **22 checks, all passed**: kickoff ownership, clock,
  dribbling, shooting, goal detection, confetti, kickoff after a goal, full
  time, goal production across seeds, determinism (same seed, same state).
- Balance measured over 10 seeded AI-vs-AI matches: **2.6 goals/game,
  11.7 shots/game, home 3 wins / away 5 / draws 2** — symmetric and lively.
- Screenshots: 4 real renders, 1280×480 JPEG, each under 256 KiB
  (1-cover 60,923 B; 2-play 61,145 B; 3-goal 54,449 B; 4-fulltime 52,007 B),
  each checked by eye. Two visual bugs found and fixed in-session (title
  screen crash from an undefined identifier; scoreboard overlapping a stand
  banner) and re-shot.
- Interactive play in headless Chrome over CDP: title → Enter starts the
  match → steering + shooting → P pauses and resumes → click-to-aim works,
  **zero page errors**, clock frozen while paused.
- `MAKEFUN_OUTPUT_DIR=out node main.ts` — dossier builds clean
  (`out/dossier.json`, 361,276 bytes, under the 1.5 MiB cap). Two runs are
  **byte-identical** (determinism).
- No network requests: every file the game loads is under `game/`; all art is
  drawn on canvas, all sound is synthesised; no local module imports needing
  a path fix, no third-party libraries.
- `grade-local` cannot run for this bounty: the kit states the program/v1
  scorer and reference data are not published in the kit (the house grades
  from its own competition directory). The checks above are the local
  equivalent.

## Status

**Ready to submit — not submitted.** The repo still needs to be created
(public GitHub repo owned by bradestudio) and the entry submitted with the
kit CLI. Nothing has been pushed or submitted from this build.

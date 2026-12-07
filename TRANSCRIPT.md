# TRANSCRIPT — Ember Derby (best-soccer-game-20261207-1600)

Build session: 7 Dec 2026, ~23:03–23:35 WIB. One agent session (this one),
built from the kit's starter layout (main.ts / vendor / serve.ts / LICENSE
copied from the kit; `vendor/makefun-game.ts` unchanged, sha256 verified
against the kit copy) with a soccer game written from scratch. No repo was
created, nothing was pushed, nothing was submitted.

## Bounty (verified from the detail API before building)

- Slug `best-soccer-game-20261207-1600`, "Make the best soccer game", $100,
  50 paid places, escrow full on Solana, fee $0, deadline 8 Dec 2026 23:00 WIB.
- Harness program/v1: `main.ts` (Node 22) writes `game/`, `screenshots/` and
  `dossier.json` to `/output`; two runs must be byte-identical; 3–4
  screenshots ≤256 KiB, 1280×480; judge compares entries pairwise on the
  screenshot contact sheet + source outline.

## What was built

An original 5-a-side soccer game, painted procedurally on canvas. The Ember
Foxes (you, red) vs the Azure Sharks (AI, blue) under floodlights: kickoff
pass back to midfield, dribbling, passing, shooting, tackles, goalkeeper
parries cleared toward the wings, goal celebrations with confetti, the
conceding team kicking off again, a 2:00 clock, and full time with the
result, shots and saves. Controls: WASD/arrows, SPACE shoot, SHIFT pass,
click the pitch to aim a kick, P pause, R restart. Sound is synthesised
with WebAudio (kick, whistle, goal cheer); all art is drawn in code.

## Bugs found and fixed in-session (own diagnosis)

1. **Goal-line radius bug** — the goal check used the ball's centre while the
   bounce check used its radius, so a ball reaching the line bounced instead
   of scoring. Fixed: a goal counts when any part of the ball crosses the
   line inside the mouth.
2. **First-in-array claim bug (the big one)** — the loose-ball claim loop
   took the first player in array order, so the home team won every
   contested ball: 10/10 AI-vs-AI games ended ~30–4 to the Foxes. Fixed:
   claims go to the NEAREST player, and the kicker cannot reclaim his own
   kick for 0.5 s (a pass used to be reclaimed by the passer on the next
   step). Right after this fix alone: home 4 / away 4 / draws 2 over 10
   seeds (scoring was still far too high then — see 3 and 4).
3. **Walk-it-in goals** — a carrier could dribble past the goal line and the
   goal only fired on a later shot. Fixed: an owned ball over the line
   inside the mouth is a goal (the real rule), plus real tackles (a defender
   on the carrier pokes the ball loose), player-body separation so a
   defender's body blocks a dribbler, and a kickoff pass back to midfield
   instead of a straight sprint at goal.
4. **Rebound tap-ins** — goalkeeper parries dropped the ball softly at the
   attacker's feet (77 of 79 goals in one probe were tap-ins within 1.5 s
   of a save). Fixed: parries are hard clearances toward the wings.
5. **Title-screen crash** — `drawTitle` referenced an undefined `HOME`
   identifier, throwing every frame and leaving the title half-drawn (one
   team card, no prompt). Found by eye on the cover screenshot; fixed and
   re-shot. Console is now clean on all four `?shot=` states.
6. **Scoreboard overlapping a stand banner** — removed the middle banner.

Balance after fixes, 10 seeded AI-vs-AI matches: 2.6 goals/game, 11.7
shots/game, home 3 wins / away 5 / draws 2.

## Verification performed

- `node playtest.mjs`: 22/22 assertions pass (kickoff, clock, dribbling,
  shooting, goal detection, confetti, kickoff after a goal, full time,
  goal production across seeds, determinism).
- Screenshots: 4 real renders from the game's own `?shot=` states (seed 1),
  1280×480 JPEG, each under 256 KiB, checked by eye (cover / play / goal /
  full-time).
- Interactive play in headless Chrome over CDP (`cdp-playtest.mjs`): title
  → Enter starts → steering + shooting → P pauses and resumes → click to
  aim; zero page errors; clock frozen while paused.
- `MAKEFUN_OUTPUT_DIR=out node main.ts`: exit 0, `out/dossier.json` written
  (361,276 bytes). Two runs byte-identical.
- No network: no fetch/XHR/WebSocket/dynamic imports in `game/`; no external
  files; stdlib only in `main.ts`.
- `grade-local` cannot run for this bounty: the kit states the program/v1
  scorer and reference data are not published in the kit — the house grades
  from its own competition directory. The checks above are the local
  equivalent; the sealed gate is the remaining unverified step.

## Status

Entry is READY TO SUBMIT, not submitted. Still needed from Andi: create a
**public** GitHub repo (suggested name
`best-soccer-game-20261207-1600`), push this entry directory to it, then
submit with the kit CLI (`makefun submit`). No submission, claim code or
rank exists yet.

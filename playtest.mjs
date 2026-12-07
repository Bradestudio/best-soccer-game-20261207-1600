// playtest.mjs — headless logic test of the match rules (no browser):
// kickoff, dribbling, shooting, goals, saves, the clock and full time.
// Run: node playtest.mjs   (from the entry directory)
import { createRandom } from './game/src/random.js';
import { createWorld, EVENT_GOAL, EVENT_OVER } from './game/src/world.js';
import { MATCH_SECONDS, PITCH, STEP } from './game/src/config.js';

let failures = 0;
function assert(cond, label) {
  if (!cond) {
    console.error(`FAIL: ${label}`);
    failures += 1;
  } else {
    console.log(`ok: ${label}`);
  }
}
function stepN(world, seconds, control) {
  let events = 0;
  for (let t = 0; t < seconds; t += STEP) events |= world.step(STEP, control ?? null);
  return events;
}
const idle = { dir: { x: 0, y: 0 }, shoot: false, pass: false, click: null };

const world = createWorld(createRandom(7));
const s = world.state;

// 1. Kickoff: Foxes striker owns the ball at the centre spot.
assert(s.phase === 'play' || s.phase === 'kickoff', 'match starts at kickoff');
assert(s.ball.owner !== null && s.ball.owner.team === 'home', 'home striker owns the ball at kickoff');
assert(Math.abs(s.ball.x - (PITCH.x + PITCH.width / 2)) < 1, 'ball starts on the centre spot');
assert(s.scoreHome === 0 && s.scoreAway === 0, 'score starts 0-0');
assert(s.clock === MATCH_SECONDS, 'clock starts at 2:00');

// 2. The clock runs and the match can end.
stepN(world, 5, idle);
assert(s.clock < MATCH_SECONDS, 'clock counts down during play');
assert(s.phase === 'play', 'still playing after 5s');

// 3. A human-driven striker can dribble: from a fresh kickoff, steer the
// controlled player right and the ball must travel upfield with him.
world.reset();
const before = { x: s.ball.x, y: s.ball.y };
stepN(world, 1.5, { dir: { x: 1, y: 0 }, shoot: false, pass: false, click: null });
assert(s.ball.x > before.x + 30, 'dribbling right moves the ball upfield');

// 4. Shooting works: teleport the ball carrier near the Sharks goal and shoot.
world.reset();
{
  const striker = s.players.find((p) => p.team === 'home' && p.role === 'fw');
  striker.x = PITCH.x + PITCH.width - 200;
  striker.y = PITCH.y + PITCH.height / 2;
  s.ball.owner = striker;
  s.ball.x = striker.x + 26;
  s.ball.y = striker.y;
  const shotsBefore = s.shotsHome;
  stepN(world, 0.1, { dir: { x: 0, y: 0 }, shoot: true, pass: false, click: null });
  assert(s.shotsHome === shotsBefore + 1, 'shooting registers a shot');
  assert(s.ball.owner === null, 'ball is loose after a shot');
}

// 5. A goal is scored when the ball crosses the line inside the mouth.
world.reset();
{
  const striker = s.players.find((p) => p.team === 'home' && p.role === 'fw');
  s.ball.owner = null;
  s.ball.x = PITCH.x + PITCH.width - 12;
  // Near the post, away from the goalkeeper holding the centre.
  s.ball.y = PITCH.y + (PITCH.height - 190) / 2 + 12;
  s.ball.vx = 700;
  s.ball.vy = 0;
  s.ball.lastTouch = striker;
  const events = stepN(world, 0.5, idle);
  assert(events & EVENT_GOAL, 'crossing the goal line scores');
  assert(s.scoreHome === 1, 'Foxes lead 1-0 after the goal');
  assert(s.phase === 'goal', 'goal celebration phase starts');
  assert(s.confetti.length > 0, 'confetti spawns on a goal');
}

// 6. After the celebration the Sharks kick off: play resumes, the kickoff
// pass is laid back, and the first owner after it is an away player.
{
  let resumed = false;
  for (let t = 0; t < 5 && !resumed; t += STEP) {
    world.step(STEP, idle);
    if (s.phase === 'play') resumed = true;
  }
  assert(resumed, 'play resumes after the goal celebration');
  let ownerTeam = null;
  for (let t = 0; t < 1.5 && ownerTeam === null; t += STEP) {
    world.step(STEP, idle);
    if (s.ball.owner) ownerTeam = s.ball.owner.team;
  }
  assert(ownerTeam === 'away', 'conceding team keeps the ball from its kickoff');
}

// 7. A full AI-vs-AI match ends at 0:00 with a result.
world.reset();
{
  let events = 0;
  for (let t = 0; t < 400; t += STEP) {
    events |= world.step(STEP, null);
    if (s.phase === 'over') break;
  }
  assert(s.phase === 'over', 'match reaches full time');
  assert(s.clock === 0, 'clock reads 0:00 at full time');
  assert(events & EVENT_OVER, 'full-time event fires');
  assert(typeof s.scoreHome === 'number' && typeof s.scoreAway === 'number', 'final score is recorded');
  console.log(`   (AI-vs-AI full-time score: FOX ${s.scoreHome} - ${s.scoreAway} SHK, shots ${s.shotsHome}-${s.shotsAway})`);
}

// 8. A match produces goals sometimes: 5 seeded AI matches, at least one goal.
{
  let totalGoals = 0;
  for (let seed = 1; seed <= 5; seed += 1) {
    const w = createWorld(createRandom(seed));
    for (let t = 0; t < 400; t += STEP) {
      w.step(STEP, null);
      if (w.state.phase === 'over') break;
    }
    totalGoals += w.state.scoreHome + w.state.scoreAway;
    console.log(`   (seed ${seed}: FOX ${w.state.scoreHome} - ${w.state.scoreAway} SHK)`);
  }
  assert(totalGoals >= 1, 'seeded AI matches produce at least one goal in five games');
}

// 9. Determinism: the same seed stages the same play scene twice.
{
  const a = createWorld(createRandom(42));
  const b = createWorld(createRandom(42));
  for (let t = 0; t < 38; t += STEP) {
    a.step(STEP, null);
    b.step(STEP, null);
  }
  assert(
    a.state.scoreHome === b.state.scoreHome && a.state.scoreAway === b.state.scoreAway
      && Math.abs(a.state.ball.x - b.state.ball.x) < 0.001,
    'same seed gives the same match state',
  );
}

if (failures > 0) {
  console.error(`${failures} check(s) failed`);
  process.exit(1);
}
console.log('all playtest checks passed');

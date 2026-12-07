// Ember Derby — the match itself, with no drawing and no browser in it:
// players, the ball, goals, the clock, kickoffs and the AI for both sides.
// step() advances one fixed step and returns what happened as bit flags, so
// the caller can react without the world knowing about screens or sound.
// Nothing here allocates after createWorld returns.
import { BALL, FIELD, GOAL, GOAL_PAUSE, MATCH_SECONDS, PITCH, PLAYER, STEP } from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_OVER = 2;
export const EVENT_KICK = 4;
export const EVENT_SAVE = 8;
export const EVENT_WHISTLE = 16;

const HOME = 'home';
const AWAY = 'away';

// Formation spots as fractions of the pitch: GK, two defenders, a
// midfielder and a striker. Away mirrors home and attacks the other way.
const SPOTS = [
  { role: 'gk', x: 0.05, y: 0.5, num: 1 },
  { role: 'df', x: 0.24, y: 0.28, num: 2 },
  { role: 'df', x: 0.24, y: 0.72, num: 3 },
  { role: 'mf', x: 0.45, y: 0.5, num: 4 },
  { role: 'fw', x: 0.62, y: 0.5, num: 5 },
];

const NAMES = {
  home: ['Raka', 'Bimo', 'Dimas', 'Fajar', 'Gilang'],
  away: ['Orca', 'Mako', 'Reef', 'Tide', 'Finn'],
};

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
function dist(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

export function createWorld(random) {
  const players = [];
  for (const team of [HOME, AWAY]) {
    for (let i = 0; i < SPOTS.length; i += 1) {
      const spot = SPOTS[i];
      players.push({
        team,
        role: spot.role,
        num: spot.num,
        name: NAMES[team][i],
        x: 0, y: 0, vx: 0, vy: 0,
        fx: team === HOME ? 1 : -1, fy: 0,
        homeX: 0, homeY: 0,
        press: 0,
        controlled: false,
        kickCooldown: 0,
      });
    }
  }
  const ball = { x: 0, y: 0, vx: 0, vy: 0, owner: null, lastTouch: null, spin: 0, kicker: null, kickAt: -10 };
  const confetti = [];
  const state = {
    players,
    ball,
    confetti,
    scoreHome: 0,
    scoreAway: 0,
    clock: MATCH_SECONDS,
    phase: 'kickoff',
    goalTimer: 0,
    goalTeam: null,
    goalScorer: null,
    kickoffTeam: HOME,
    shotsHome: 0,
    shotsAway: 0,
    savesHome: 0,
    savesAway: 0,
    message: '',
    controlledIndex: 4,
    // True right after a kickoff until the kicker's first touch is spent:
    // the AI kicker lays the ball back to midfield instead of sprinting.
    freshKickoff: false,
    // Match time, for the kicker's no-reclaim window after a kick.
    time: 0,
  };

  function pitchX(frac) {
    return PITCH.x + frac * PITCH.width;
  }
  function pitchY(frac) {
    return PITCH.y + frac * PITCH.height;
  }

  function placeTeams(kickoffTeam) {
    for (const p of players) {
      const spot = SPOTS[p.num - 1];
      const fx = p.team === HOME ? spot.x : 1 - spot.x;
      p.homeX = pitchX(fx);
      p.homeY = pitchY(spot.y);
      p.x = p.homeX;
      p.y = p.homeY;
      p.vx = 0;
      p.vy = 0;
      p.fx = p.team === HOME ? 1 : -1;
      p.fy = 0;
      p.press = 0;
      p.kickCooldown = 0;
    }
    // The kickoff striker stands on the ball; the other striker waits on his
    // own half.
    const kicker = players.find((p) => p.team === kickoffTeam && p.role === 'fw');
    kicker.x = PITCH.x + PITCH.width / 2 - (kickoffTeam === HOME ? 26 : -26);
    kicker.y = PITCH.y + PITCH.height / 2;
    ball.x = PITCH.x + PITCH.width / 2;
    ball.y = PITCH.y + PITCH.height / 2;
    ball.vx = 0;
    ball.vy = 0;
    ball.owner = kicker;
    ball.lastTouch = kicker;
    ball.spin = 0;
    state.freshKickoff = true;
  }

  function reset() {
    state.scoreHome = 0;
    state.scoreAway = 0;
    state.clock = MATCH_SECONDS;
    state.phase = 'kickoff';
    state.goalTimer = 0;
    state.goalTeam = null;
    state.goalScorer = null;
    state.kickoffTeam = HOME;
    state.shotsHome = 0;
    state.shotsAway = 0;
    state.savesHome = 0;
    state.savesAway = 0;
    state.message = '';
    state.time = 0;
    state.confetti.length = 0;
    placeTeams(HOME);
    state.controlledIndex = players.indexOf(players.find((p) => p.team === HOME && p.role === 'fw'));
  }

  function goalLineY() {
    return { top: PITCH.y + (PITCH.height - GOAL.mouth) / 2, bottom: PITCH.y + (PITCH.height + GOAL.mouth) / 2 };
  }

  function movePlayer(p, tx, ty, dt, speed) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 2) {
      p.vx *= 0.8;
      p.vy *= 0.8;
    } else {
      const want = Math.min(speed, d * 6);
      p.vx += ((dx / d) * want - p.vx) * Math.min(1, 12 * dt);
      p.vy += ((dy / d) * want - p.vy) * Math.min(1, 12 * dt);
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.x = clamp(p.x, PITCH.x - GOAL.depth - 4, PITCH.x + PITCH.width + GOAL.depth + 4);
    p.y = clamp(p.y, PITCH.y + 4, PITCH.y + PITCH.height - 4);
    if (Math.abs(p.vx) + Math.abs(p.vy) > 20) {
      const m = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
      p.fx = p.vx / m;
      p.fy = p.vy / m;
    }
  }

  function attackGoalX(team) {
    return team === HOME ? PITCH.x + PITCH.width : PITCH.x;
  }

  function shoot(p, targetX, targetY, speed) {
    const dx = targetX - ball.x;
    const dy = targetY - ball.y;
    const d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
    ball.vx = (dx / d) * speed;
    ball.vy = (dy / d) * speed;
    ball.owner = null;
    ball.lastTouch = p;
    // The kicker cannot take the ball straight back for half a second:
    // a pass has to leave his feet before anyone can claim it.
    ball.kicker = p;
    ball.kickAt = state.time;
    p.kickCooldown = 0.45;
    return EVENT_KICK;
  }

  function shootAtGoal(p) {
    if (p.team === HOME) state.shotsHome += 1;
    else state.shotsAway += 1;
    const gx = attackGoalX(p.team);
    const { top, bottom } = goalLineY();
    const spread = (random() - 0.5) * (GOAL.mouth * 0.6);
    const gy = (top + bottom) / 2 + spread;
    return shoot(p, gx, gy, BALL.kickSpeed);
  }

  function bestPassTarget(p) {
    let best = null;
    let bestScore = -Infinity;
    for (const mate of players) {
      if (mate.team !== p.team || mate === p || mate.role === 'gk') continue;
      const forward = (mate.x - p.x) * (p.team === HOME ? 1 : -1);
      const d = dist(p.x, p.y, mate.x, mate.y);
      let open = 0;
      for (const opp of players) {
        if (opp.team === p.team) continue;
        open += dist(mate.x, mate.y, opp.x, opp.y);
      }
      const score = forward * 1.4 + open * 0.4 - d * 0.3;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  function pass(p) {
    const mate = bestPassTarget(p);
    if (!mate) return 0;
    const leadX = mate.x + mate.vx * 0.25;
    const leadY = mate.y + mate.vy * 0.25;
    return shoot(p, leadX, leadY, BALL.passSpeed);
  }

  function kickToward(p, tx, ty) {
    const d = dist(ball.x, ball.y, tx, ty);
    const speed = clamp(380 + d * 0.7, 380, BALL.kickSpeed);
    return shoot(p, tx, ty, speed);
  }

  /** Where a player without the ball should stand: his spot, shifted toward the ball. */
  function supportSpot(p) {
    const shift = 0.16;
    const bx = (ball.x - (PITCH.x + PITCH.width / 2)) / PITCH.width;
    const by = (ball.y - (PITCH.y + PITCH.height / 2)) / PITCH.height;
    return {
      x: clamp(p.homeX + bx * PITCH.width * shift, PITCH.x + 20, PITCH.x + PITCH.width - 20),
      y: clamp(p.homeY + by * PITCH.height * shift, PITCH.y + 20, PITCH.y + PITCH.height - 20),
    };
  }

  function nearestToBall(team, outfieldOnly) {
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      if (p.team !== team) continue;
      if (outfieldOnly && p.role === 'gk') continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  function goalkeeperSpot(p) {
    const gx = p.team === HOME ? PITCH.x + 34 : PITCH.x + PITCH.width - 34;
    const { top, bottom } = goalLineY();
    const t = clamp((ball.y - top) / (bottom - top), 0, 1);
    const depth = clamp(dist(ball.x, ball.y, gx, ball.y) / PITCH.width, 0, 1);
    return { x: gx + (p.team === HOME ? depth * 46 : -depth * 46), y: top + t * (bottom - top) };
  }

  function drivePlayer(p, dt, control) {
    p.kickCooldown = Math.max(0, p.kickCooldown - dt);
    if (p.role === 'gk') {
      const spot = goalkeeperSpot(p);
      movePlayer(p, spot.x, spot.y, dt, PLAYER.gkSpeed);
      return 0;
    }
    const owner = ball.owner;
    const myBall = owner === p;
    const teamHasBall = owner !== null && owner.team === p.team;
    const dir = p.team === HOME ? 1 : -1;
    let event = 0;

    if (myBall) {
      if (control && p.controlled) {
        // The human player: run where steered, kick on command.
        state.freshKickoff = false;
        const d = control.dir;
        const m = Math.sqrt(d.x * d.x + d.y * d.y) || 1;
        const tx = p.x + (d.x / m) * 60;
        const ty = p.y + (d.y / m) * 60;
        movePlayer(p, tx, ty, dt, PLAYER.speed);
        if (control.shoot && p.kickCooldown <= 0) event |= shootAtGoal(p);
        else if (control.pass && p.kickCooldown <= 0) event |= pass(p);
        else if (control.click && p.kickCooldown <= 0) event |= kickToward(p, control.click.x, control.click.y);
      } else {
        // AI with the ball: a fresh kickoff is laid back to midfield, then
        // dribble at the goal, shoot in range, pass when pressed.
        if (state.freshKickoff) {
          state.freshKickoff = false;
          if (p.kickCooldown <= 0) event |= pass(p);
          else movePlayer(p, attackGoalX(p.team), (goalLineY().top + goalLineY().bottom) / 2, dt, PLAYER.speed);
          return event;
        }
        const gx = attackGoalX(p.team);
        const { top, bottom } = goalLineY();
        const gy = (top + bottom) / 2;
        const dGoal = dist(p.x, p.y, gx, gy);
        let pressed = false;
        for (const opp of players) {
          if (opp.team !== p.team && dist(opp.x, opp.y, p.x, p.y) < 46) pressed = true;
        }
        if (dGoal < PLAYER.shootRange && p.kickCooldown <= 0 && random() < 0.015) event |= shootAtGoal(p);
        else if (pressed && p.kickCooldown <= 0 && random() < 0.12) event |= pass(p);
        else movePlayer(p, gx, gy + (random() - 0.5) * 40, dt, PLAYER.speed);
      }
    } else if (teamHasBall) {
      const spot = supportSpot(p);
      movePlayer(p, spot.x, spot.y, dt, PLAYER.speed * 0.8);
    } else {
      // No one has it: the nearest chases, the rest hold a shifted shape.
      const chaser = nearestToBall(p.team, true);
      if (chaser === p) movePlayer(p, ball.x, ball.y, dt, PLAYER.speed);
      else {
        const spot = supportSpot(p);
        movePlayer(p, spot.x, spot.y, dt, PLAYER.speed * 0.75);
      }
    }
    void dir;
    return event;
  }

  function stealCheck(dt) {
    const owner = ball.owner;
    if (!owner) return;
    for (const opp of players) {
      if (opp.team === owner.team) continue;
      const d = dist(opp.x, opp.y, owner.x, owner.y);
      // A tackle: a defender right on the carrier pokes the ball loose.
      // Goalkeepers smother it the same way when they reach the carrier.
      if (d < 26 && random() < 0.15) {
        owner.press = 0;
        const a = random() * Math.PI * 2;
        ball.owner = null;
        ball.vx = Math.cos(a) * 260;
        ball.vy = Math.sin(a) * 260;
        ball.lastTouch = opp;
        return;
      }
      if (opp.role !== 'gk' && d < 30) {
        owner.press += dt;
        if (owner.press > 0.8) {
          owner.press = 0;
          const a = random() * Math.PI * 2;
          ball.owner = null;
          ball.vx = Math.cos(a) * 260;
          ball.vy = Math.sin(a) * 260;
          ball.lastTouch = opp;
        }
        return;
      }
    }
    owner.press = Math.max(0, owner.press - dt * 2);
  }

  /** Players cannot share a spot: overlapping bodies push apart, so a
   * defender's body really does block a dribbler. */
  function separate() {
    for (let i = 0; i < players.length; i += 1) {
      for (let j = i + 1; j < players.length; j += 1) {
        const a = players[i];
        const b = players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        const min = PLAYER.radius * 2 - 4;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }

  function stepBall(dt) {
    const b = ball;
    if (b.owner) {
      b.x = b.owner.x + b.owner.fx * BALL.dribbleGap;
      b.y = b.owner.y + b.owner.fy * BALL.dribbleGap;
      b.vx = 0;
      b.vy = 0;
      b.spin += dt * 2;
      // A dribbled ball over the goal line inside the mouth is a goal too —
      // walking it into the net counts, so the defence has to stop the
      // carrier before the line.
      const { top, bottom } = goalLineY();
      if (b.y > top && b.y < bottom) {
        if (b.x - BALL.radius <= PITCH.x) return goalScored(AWAY);
        if (b.x + BALL.radius >= PITCH.x + PITCH.width) return goalScored(HOME);
      }
      return 0;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    const drag = Math.max(0, 1 - BALL.friction * dt);
    b.vx *= drag;
    b.vy *= drag;
    b.spin += Math.sqrt(b.vx * b.vx + b.vy * b.vy) * dt * 0.02;
    if (Math.abs(b.vx) < 4) b.vx = 0;
    if (Math.abs(b.vy) < 4) b.vy = 0;

    // Goal mouths are open; the rest of the goal line and the side lines bounce.
    const { top, bottom } = goalLineY();
    const inMouth = b.y > top && b.y < bottom;
    let event = 0;
    // Crossing the goal line inside the mouth is a goal — any part of the
    // ball over the line counts; anywhere else the line bounces it back.
    if (inMouth && b.x - BALL.radius <= PITCH.x) return goalScored(AWAY);
    if (inMouth && b.x + BALL.radius >= PITCH.x + PITCH.width) return goalScored(HOME);
    if (b.x - BALL.radius <= PITCH.x) {
      b.x = PITCH.x + BALL.radius;
      b.vx = Math.abs(b.vx) * 0.82;
    }
    if (b.x + BALL.radius >= PITCH.x + PITCH.width) {
      b.x = PITCH.x + PITCH.width - BALL.radius;
      b.vx = -Math.abs(b.vx) * 0.82;
    }
    if (b.y - BALL.radius <= PITCH.y) {
      b.y = PITCH.y + BALL.radius;
      b.vy = Math.abs(b.vy) * 0.82;
    }
    if (b.y + BALL.radius >= PITCH.y + PITCH.height) {
      b.y = PITCH.y + PITCH.height - BALL.radius;
      b.vy = -Math.abs(b.vy) * 0.82;
    }
    void event;

    // A loose ball is claimed by the NEAREST player close enough to a slow
    // ball — never by array order, or one team wins every contested ball —
    // and a goalkeeper parries it instead of holding it. The player who
    // last kicked it cannot take it straight back for half a second.
    const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
    const freshKick = state.time - b.kickAt < 0.5;
    let bestGk = null;
    let bestGkD = Infinity;
    let bestOut = null;
    let bestOutD = Infinity;
    for (const p of players) {
      if (freshKick && p === b.kicker) continue;
      const d = dist(p.x, p.y, b.x, b.y);
      if (p.role === 'gk') {
        if (speed > 60 && d < 28 && d < bestGkD) {
          bestGk = p;
          bestGkD = d;
        }
      } else if (speed < 620 && d < PLAYER.radius + BALL.radius + 6 && d < bestOutD) {
        bestOut = p;
        bestOutD = d;
      }
    }
    if (bestGk) {
      const p = bestGk;
      // A real clearance: hard and toward the wing, not a soft drop at the
      // attacker's feet for a rebound tap-in.
      const away = p.team === HOME ? 1 : -1;
      b.vx = away * (620 + random() * 180);
      b.vy = (random() < 0.5 ? -1 : 1) * (220 + random() * 260);
      b.lastTouch = p;
      b.kicker = p;
      b.kickAt = state.time;
      if (p.team === HOME) state.savesHome += 1;
      else state.savesAway += 1;
      return EVENT_SAVE;
    }
    if (bestOut) {
      b.owner = bestOut;
      b.lastTouch = bestOut;
      b.vx = 0;
      b.vy = 0;
      return 0;
    }
    return 0;
  }

  function goalScored(team) {
    if (team === HOME) state.scoreHome += 1;
    else state.scoreAway += 1;
    state.goalTeam = team;
    state.goalScorer = ball.lastTouch;
    state.phase = 'goal';
    state.goalTimer = GOAL_PAUSE;
    state.message = team === HOME ? 'GOAL! Ember Foxes score!' : 'GOAL! Azure Sharks score!';
    ball.vx = 0;
    ball.vy = 0;
    spawnConfetti(team);
    return EVENT_GOAL;
  }

  function spawnConfetti(team) {
    const gx = team === HOME ? PITCH.x + PITCH.width : PITCH.x;
    const gy = PITCH.y + PITCH.height / 2;
    const colors = team === HOME ? ['#e8533f', '#ffd166', '#ffffff'] : ['#2f7fe0', '#7fd4ff', '#ffffff'];
    state.confetti.length = 0;
    for (let i = 0; i < 90; i += 1) {
      state.confetti.push({
        x: gx + (random() - 0.5) * 160,
        y: gy + (random() - 0.5) * 120,
        vx: (random() - 0.5) * 320,
        vy: -80 - random() * 260,
        color: colors[i % colors.length],
        size: 3 + random() * 5,
        life: 1.4 + random() * 0.8,
        rot: random() * Math.PI * 2,
        vr: (random() - 0.5) * 10,
      });
    }
  }

  function updateConfetti(dt) {
    for (const c of state.confetti) {
      c.life -= dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 480 * dt;
      c.rot += c.vr * dt;
    }
    for (let i = state.confetti.length - 1; i >= 0; i -= 1) {
      if (state.confetti[i].life <= 0) state.confetti.splice(i, 1);
    }
  }

  function pickControlled() {
    const owner = ball.owner;
    let target;
    if (owner && owner.team === HOME) target = owner;
    else target = nearestToBall(HOME, true);
    for (const p of players) p.controlled = p === target;
    state.controlledIndex = players.indexOf(target);
  }

  /**
   * One fixed step. `control` is the human driver's input for this step
   * ({ dir: {x, y}, shoot, pass, click }) or null when the human is not
   * playing (title backdrop, staged shots): then the home side is AI-driven.
   */
  function step(dt, control) {
    let events = 0;
    state.time += dt;
    if (state.phase === 'goal') {
      state.goalTimer -= dt;
      updateConfetti(dt);
      if (state.goalTimer <= 0) {
        state.kickoffTeam = state.goalTeam === HOME ? AWAY : HOME;
        state.phase = 'kickoff';
        placeTeams(state.kickoffTeam);
        state.goalTeam = null;
        state.goalScorer = null;
        state.message = '';
        events |= EVENT_WHISTLE;
      }
      return events;
    }
    if (state.phase === 'over') {
      updateConfetti(dt);
      return events;
    }
    if (state.phase === 'kickoff') {
      // A breath before play resumes: players hold their spots.
      state.phase = 'play';
      events |= EVENT_WHISTLE;
    }
    state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = 'over';
      ball.owner = null;
      state.message =
        state.scoreHome > state.scoreAway
          ? 'FULL TIME — Ember Foxes win!'
          : state.scoreAway > state.scoreHome
            ? 'FULL TIME — Azure Sharks win!'
            : 'FULL TIME — It ends all square!';
      if (state.scoreHome > state.scoreAway || state.scoreAway > state.scoreHome) spawnConfetti(state.scoreHome > state.scoreAway ? HOME : AWAY);
      return events | EVENT_OVER;
    }

    pickControlled();
    const ctrl = control && state.phase === 'play' ? control : null;
    for (const p of players) {
      const isHuman = p.controlled && ctrl !== null;
      events |= drivePlayer(p, dt, isHuman ? ctrl : null);
    }
    separate();
    stealCheck(dt);
    events |= stepBall(dt);
    return events;
  }

  reset();
  return { state, reset, step, shootAtGoal, pass, kickToward, pickControlled };
}

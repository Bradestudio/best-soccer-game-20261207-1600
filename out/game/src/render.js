// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x720 playfield is scaled to fit the window and centred, the margin
// filled with the backdrop colour. Canvas shapes and text only — every pixel
// of art is drawn from code, no images.
import { BALL, DISPLAY_FONT, FIELD, FONT, GOAL, MATCH_SECONDS, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CROWD_COLORS = ['#f2c94c', '#e8533f', '#2f7fe0', '#f4f7f2', '#7fd4ff', '#ff9d76', '#c9d6cc'];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  // The crowd is fixed at boot from a fixed seed, so every frame paints the
  // same stadium.
  const crowd = [];
  const crand = createRandom(20261207);
  for (let i = 0; i < 520; i += 1) {
    const top = crand() < 0.5;
    crowd.push({
      x: 24 + crand() * (FIELD.width - 48),
      y: top ? 14 + crand() * 62 : FIELD.height - 76 + crand() * 62,
      r: 2.4 + crand() * 2.6,
      color: CROWD_COLORS[Math.floor(crand() * CROWD_COLORS.length)],
      bob: crand() * Math.PI * 2,
    });
  }
  const banners = [
    { x: 90, text: 'EMBER DERBY', color: '#ffd166' },
    { x: 1010, text: 'DERBY NIGHT', color: '#7fd4ff' },
  ];

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function toField(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * canvas.width;
    const py = ((clientY - rect.top) / rect.height) * canvas.height;
    return { x: (px - view.x) / view.scale, y: (py - view.y) / view.scale };
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, font) {
    const key = `${size}:${font || 'body'}`;
    if (!fonts.has(key)) fonts.set(key, `${size}px ${font || FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawStadium(time) {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Floodlight glow at the corners.
    const glow = context.createRadialGradient(60, 30, 10, 60, 30, 260);
    glow.addColorStop(0, 'rgba(255,244,190,0.20)');
    glow.addColorStop(1, 'rgba(255,244,190,0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, 320, 300);
    const glow2 = context.createRadialGradient(FIELD.width - 60, 30, 10, FIELD.width - 60, 30, 260);
    glow2.addColorStop(0, 'rgba(255,244,190,0.20)');
    glow2.addColorStop(1, 'rgba(255,244,190,0)');
    context.fillStyle = glow2;
    context.fillRect(FIELD.width - 320, 0, 320, 300);
    // Crowd strips top and bottom, bobbing gently.
    for (const c of crowd) {
      const bob = Math.sin(time * 2 + c.bob) * 1.2;
      context.fillStyle = c.color;
      context.beginPath();
      context.arc(c.x, c.y + bob, c.r, 0, Math.PI * 2);
      context.fill();
    }
    for (const b of banners) {
      context.fillStyle = 'rgba(8,24,15,0.85)';
      roundRect(context, b.x - 8, 44, 220, 26, 6);
      context.fill();
      text(b.text, b.x + 102, 62, 14, b.color, 'center', DISPLAY_FONT);
    }
  }

  function drawPitch() {
    // Mowed stripes.
    const stripes = 12;
    for (let i = 0; i < stripes; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      context.fillRect(PITCH.x + (i * PITCH.width) / stripes, PITCH.y, PITCH.width / stripes + 1, PITCH.height);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    context.beginPath();
    context.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    context.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    context.stroke();
    context.beginPath();
    context.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 78, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 5, 0, Math.PI * 2);
    context.fill();
    // Penalty boxes and arcs, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? 1 : -1;
      context.strokeRect(Math.min(x0, x0 + dir * 150), PITCH.y + 96, 150, PITCH.height - 192);
      context.strokeRect(Math.min(x0, x0 + dir * 62), PITCH.y + (PITCH.height - GOAL.mouth - 84) / 2, 62, GOAL.mouth + 84);
      context.beginPath();
      context.arc(x0 + dir * 108, PITCH.y + PITCH.height / 2, 26, side === 0 ? -Math.PI / 3 : Math.PI * 2 / 3, side === 0 ? Math.PI / 3 : Math.PI * 4 / 3);
      context.stroke();
      // Corner arcs.
      for (const cy of [PITCH.y, PITCH.y + PITCH.height]) {
        context.beginPath();
        context.arc(x0, cy, 18, side === 0 ? (cy === PITCH.y ? 0 : -Math.PI / 2) : (cy === PITCH.y ? Math.PI / 2 : Math.PI), side === 0 ? (cy === PITCH.y ? Math.PI / 2 : 0) : (cy === PITCH.y ? Math.PI : Math.PI * 3 / 2));
        context.stroke();
      }
    }
  }

  function drawGoals() {
    const { top, bottom } = { top: PITCH.y + (PITCH.height - GOAL.mouth) / 2, bottom: PITCH.y + (PITCH.height + GOAL.mouth) / 2 };
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x - GOAL.depth : PITCH.x + PITCH.width;
      // Net.
      context.fillStyle = 'rgba(255,255,255,0.10)';
      context.fillRect(Math.min(x0, x0 + GOAL.depth), top, GOAL.depth, GOAL.mouth);
      context.strokeStyle = PALETTE.net;
      context.lineWidth = 1;
      for (let gx = 0; gx <= GOAL.depth; gx += 8) {
        context.beginPath();
        context.moveTo(x0 + (side === 0 ? gx : -gx), top);
        context.lineTo(x0 + (side === 0 ? gx : -gx), bottom);
        context.stroke();
      }
      for (let gy = top; gy <= bottom; gy += 10) {
        context.beginPath();
        context.moveTo(Math.min(x0, x0 + GOAL.depth), gy);
        context.lineTo(Math.max(x0, x0 + GOAL.depth), gy);
        context.stroke();
      }
      // Posts and crossbar.
      context.fillStyle = PALETTE.post;
      context.fillRect(side === 0 ? PITCH.x - 5 : PITCH.x + PITCH.width - 1, top - 5, 6, GOAL.mouth + 10);
      context.fillRect(side === 0 ? PITCH.x - 5 : PITCH.x + PITCH.width - 1, top - 5, 6, 6);
      context.fillRect(side === 0 ? PITCH.x - 5 : PITCH.x + PITCH.width - 1, bottom - 1, 6, 6);
    }
  }

  function drawPlayer(p, time) {
    const team = TEAMS[p.team];
    const isGk = p.role === 'gk';
    const color = isGk ? team.gkColor : team.color;
    // Shadow.
    context.fillStyle = PALETTE.shadow;
    context.beginPath();
    context.ellipse(p.x + 3, p.y + PLAYER.radius * 0.75, PLAYER.radius * 0.95, PLAYER.radius * 0.4, 0, 0, Math.PI * 2);
    context.fill();
    // Controlled-player ring and arrow.
    if (p.controlled) {
      const pulse = 3 + Math.sin(time * 6) * 1.5;
      context.strokeStyle = '#ffffff';
      context.lineWidth = 2.5;
      context.beginPath();
      context.arc(p.x, p.y, PLAYER.radius + 6 + pulse, 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.moveTo(p.x, p.y - PLAYER.radius - 18);
      context.lineTo(p.x - 7, p.y - PLAYER.radius - 28);
      context.lineTo(p.x + 7, p.y - PLAYER.radius - 28);
      context.closePath();
      context.fill();
    }
    // Body.
    context.fillStyle = color;
    context.beginPath();
    context.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = team.trim;
    context.lineWidth = 2.5;
    context.stroke();
    // Facing tick.
    context.strokeStyle = 'rgba(255,255,255,0.85)';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(p.x + p.fx * (PLAYER.radius - 6), p.y + p.fy * (PLAYER.radius - 6));
    context.lineTo(p.x + p.fx * (PLAYER.radius + 4), p.y + p.fy * (PLAYER.radius + 4));
    context.stroke();
    // Number.
    text(String(p.num), p.x, p.y + 6, 17, '#ffffff', 'center', DISPLAY_FONT);
    if (isGk) text('GK', p.x, p.y - PLAYER.radius - 8, 11, '#ffffff', 'center', DISPLAY_FONT);
  }

  function drawBall(b) {
    context.fillStyle = PALETTE.shadow;
    context.beginPath();
    context.ellipse(b.x + 3, b.y + BALL.radius * 0.7, BALL.radius, BALL.radius * 0.42, 0, 0, Math.PI * 2);
    context.fill();
    context.save();
    context.translate(b.x, b.y);
    context.rotate(b.spin);
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(0, 0, BALL.radius, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#c9ced6';
    context.lineWidth = 1.5;
    context.stroke();
    context.fillStyle = PALETTE.ballPatch;
    context.beginPath();
    context.arc(0, 0, 4, 0, Math.PI * 2);
    context.fill();
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      context.beginPath();
      context.arc(Math.cos(a) * 8, Math.sin(a) * 8, 2.2, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  function drawConfetti(state) {
    for (const c of state.confetti) {
      context.save();
      context.translate(c.x, c.y);
      context.rotate(c.rot);
      context.globalAlpha = Math.max(0, Math.min(1, c.life));
      context.fillStyle = c.color;
      context.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
      context.restore();
    }
    context.globalAlpha = 1;
  }

  function clockText(clock) {
    const total = Math.max(0, Math.ceil(clock));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function drawScoreboard(state) {
    const w = 460;
    const h = 56;
    const x = (FIELD.width - w) / 2;
    const y = 8;
    context.fillStyle = PALETTE.panel;
    roundRect(context, x, y, w, h, 10);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1.5;
    roundRect(context, x, y, w, h, 10);
    context.stroke();
    text(TEAMS.home.short, x + 22, y + 36, 22, TEAMS.home.color, 'left', DISPLAY_FONT);
    text(String(state.scoreHome), x + 108, y + 38, 28, PALETTE.text, 'center', DISPLAY_FONT);
    text('–', x + 150, y + 38, 24, PALETTE.muted, 'center', DISPLAY_FONT);
    text(String(state.scoreAway), x + 192, y + 38, 28, PALETTE.text, 'center', DISPLAY_FONT);
    text(TEAMS.away.short, x + 214, y + 36, 22, TEAMS.away.color, 'left', DISPLAY_FONT);
    // Clock on the right of the board.
    context.fillStyle = 'rgba(255,255,255,0.12)';
    context.fillRect(x + 300, y + 10, 2, h - 20);
    const low = state.clock <= 15 && state.phase === 'play';
    text(clockText(state.clock), x + 380, y + 38, 26, low ? '#ff8a7a' : PALETTE.text, 'center', DISPLAY_FONT);
    text(state.phase === 'over' ? 'FULL TIME' : '2:00 MATCH', x + 380, y + 52, 10, PALETTE.muted, 'center');
  }

  function drawHint(state) {
    const hint = state.phase === 'play'
      ? 'WASD / Arrows move  •  SPACE shoot  •  SHIFT pass  •  Click pitch to aim a kick  •  P pause'
      : 'WASD / Arrows move  •  SPACE shoot  •  SHIFT pass  •  Click pitch to aim a kick';
    text(hint, FIELD.width / 2, FIELD.height - 14, 14, PALETTE.muted, 'center');
  }

  function panel(x, y, w, h) {
    context.fillStyle = PALETTE.panel;
    roundRect(context, x, y, w, h, 14);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1.5;
    roundRect(context, x, y, w, h, 14);
    context.stroke();
  }

  function drawTitle(state, best) {
    context.fillStyle = 'rgba(6, 18, 11, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(290, 118, 700, 400);
    text('EMBER DERBY', FIELD.width / 2, 196, 64, PALETTE.gold, 'center', DISPLAY_FONT);
    text('FOXES  vs  SHARKS  —  5-a-side under the lights', FIELD.width / 2, 232, 19, PALETTE.text, 'center');
    // Team cards.
    for (const [i, teamKey] of ['home', 'away'].entries()) {
      const team = TEAMS[teamKey];
      const cx = 360 + i * 280;
      context.fillStyle = team.color;
      roundRect(context, cx, 262, 200, 96, 12);
      context.fill();
      text(team.name, cx + 100, 300, 22, '#ffffff', 'center', DISPLAY_FONT);
      text(teamKey === 'home' ? 'You control the Foxes' : 'AI — the Sharks', cx + 100, 328, 14, 'rgba(255,255,255,0.85)', 'center');
      text(teamKey === 'home' ? 'Raka · Bimo · Dimas' : 'Orca · Mako · Reef', cx + 100, 348, 13, 'rgba(255,255,255,0.7)', 'center');
    }
    text('First to the final whistle wins. 2:00 on the clock, goals decide it.', FIELD.width / 2, 396, 16, PALETTE.muted, 'center');
    const blink = Math.floor(performance.now() / 500) % 2 === 0;
    if (blink) text('Press ENTER or click to kick off', FIELD.width / 2, 448, 20, '#ffffff', 'center', DISPLAY_FONT);
    text('WASD / Arrows move   •   SPACE shoot   •   SHIFT pass   •   Click to aim a kick   •   P pause', FIELD.width / 2, 484, 14, PALETTE.muted, 'center');
    if (best > 0) text(`Best Foxes result: ${best}`, FIELD.width / 2, 508, 13, PALETTE.gold, 'center');
  }

  function drawGoalBanner(state) {
    const team = TEAMS[state.goalTeam];
    context.fillStyle = 'rgba(6, 18, 11, 0.45)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const scorer = state.goalScorer;
    text('GOAL!', FIELD.width / 2, 300, 96, PALETTE.banner, 'center', DISPLAY_FONT);
    text(
      scorer ? `${scorer.name} (#${scorer.num}) scores for the ${team.name}` : `${team.name} score!`,
      FIELD.width / 2, 348, 24, '#ffffff', 'center', DISPLAY_FONT,
    );
    text(`${TEAMS.home.short} ${state.scoreHome} — ${state.scoreAway} ${TEAMS.away.short}`, FIELD.width / 2, 392, 30, PALETTE.text, 'center', DISPLAY_FONT);
  }

  function drawPaused() {
    context.fillStyle = 'rgba(6, 18, 11, 0.6)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(440, 250, 400, 170);
    text('PAUSED', FIELD.width / 2, 318, 44, PALETTE.text, 'center', DISPLAY_FONT);
    text('P or ESC to resume  •  R to restart the match', FIELD.width / 2, 356, 15, PALETTE.muted, 'center');
    text('The clock is stopped.', FIELD.width / 2, 384, 14, PALETTE.muted, 'center');
  }

  function drawOver(state, best) {
    context.fillStyle = 'rgba(6, 18, 11, 0.62)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(330, 150, 620, 360);
    const homeWon = state.scoreHome > state.scoreAway;
    const draw = state.scoreHome === state.scoreAway;
    text('FULL TIME', FIELD.width / 2, 216, 46, PALETTE.gold, 'center', DISPLAY_FONT);
    text(
      draw ? 'It ends all square.' : homeWon ? 'Ember Foxes take the derby!' : 'Azure Sharks take the derby.',
      FIELD.width / 2, 254, 20, PALETTE.text, 'center',
    );
    text(`${TEAMS.home.name}  ${state.scoreHome} — ${state.scoreAway}  ${TEAMS.away.name}`, FIELD.width / 2, 306, 30, PALETTE.text, 'center', DISPLAY_FONT);
    text(`Shots   FOX ${state.shotsHome}  •  SHK ${state.shotsAway}`, FIELD.width / 2, 352, 16, PALETTE.muted, 'center');
    text(`Saves   FOX ${state.savesHome}  •  SHK ${state.savesAway}`, FIELD.width / 2, 380, 16, PALETTE.muted, 'center');
    const result = homeWon ? state.scoreHome - state.scoreAway : state.scoreAway - state.scoreHome;
    if (homeWon) text(`You won by ${result} — best margin yet: ${Math.max(best, result)}`, FIELD.width / 2, 412, 15, PALETTE.gold, 'center');
    else if (draw) text('A draw under the lights — go again and settle it.', FIELD.width / 2, 412, 15, PALETTE.muted, 'center');
    else text('The Sharks got you this time — go again.', FIELD.width / 2, 412, 15, PALETTE.muted, 'center');
    const blink = Math.floor(performance.now() / 500) % 2 === 0;
    if (blink) text('Press ENTER to play again', FIELD.width / 2, 464, 19, '#ffffff', 'center', DISPLAY_FONT);
  }

  function draw(state, screen, best) {
    resize();
    const now = performance.now() / 1000;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawStadium(now);
    drawPitch();
    drawGoals();
    // Players behind the ball are drawn first; the ball on top.
    const ordered = [...state.players].sort((a, b) => a.y - b.y);
    for (const p of ordered) drawPlayer(p, now);
    drawBall(state.ball);
    drawConfetti(state);
    drawScoreboard(state);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (state.phase === 'goal') drawGoalBanner(state);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER || state.phase === 'over') drawOver(state, best);
    else drawHint(state);
  }

  return { draw, toField };
}

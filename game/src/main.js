// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and full time.
//
// ?seed=N fixes the match. ?shot=cover|play|goal|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_GOAL, EVENT_KICK, EVENT_OVER, EVENT_SAVE, EVENT_WHISTLE } from './world.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_RESTART, ACTION_SHOOT, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best margin then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (x, y) => renderer.toField(x, y));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    audio.click();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Ember Foxes versus Azure Sharks. Two minutes on the clock.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const margin = world.state.scoreHome - world.state.scoreAway;
    if (margin > best) {
      best = margin;
      saveBest(best);
    }
    announce(world.state.message);
  }

  let pendingClick = null;
  let pendingActions = 0;

  function handleActions() {
    // Take the queue exactly once per frame; the shoot/pass bits are kept
    // for step() below, the rest drives the screens here.
    pendingActions |= input.takeActions();
    const click = input.takeClick();
    const actions = pendingActions;
    pendingActions = 0;
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      startGame();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (click && screen === SCREEN_PLAY) {
      // A click during play is a kick toward that spot; the world reads it
      // through the control object built in step().
      pendingClick = click;
    }
    // Keep the shoot/pass bits for step(); the screen bits above are spent.
    pendingActions = actions & (ACTION_SHOOT | ACTION_PASS);
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // The title's backdrop is a live AI-vs-AI match, so the title never
      // sits over a frozen pitch. A finished backdrop match restarts.
      if (world.state.phase === 'over') world.reset();
      world.step(STEP, null);
      return;
    }
    const actions = pendingActions;
    pendingActions = 0;
    const control = {
      dir: input.direction(),
      shoot: Boolean(actions & ACTION_SHOOT),
      pass: Boolean(actions & ACTION_PASS),
      click: pendingClick,
    };
    pendingClick = null;
    const events = world.step(STEP, control);
    if (events & EVENT_KICK) audio.kick();
    if (events & EVENT_SAVE) audio.save();
    if (events & EVENT_GOAL) {
      audio.goal();
      announce(world.state.message);
    }
    if (events & EVENT_WHISTLE) audio.whistle(false);
    if (events & EVENT_OVER) {
      audio.whistle(true);
      endGame();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Derby. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

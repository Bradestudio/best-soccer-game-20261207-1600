// The screenshot scenes behind ?shot=cover|play|goal|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps with both
// sides AI-driven (the human driver is null), so the frame is what a real
// match looks like and the same seed always gives the same frame.
import { EVENT_GOAL, EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { STEP } from './config.js';

const COVER_SECONDS = 6;
const PLAY_SECONDS = 38;
const GOAL_LIMIT_SECONDS = 180;
const END_LIMIT_SECONDS = 400;

function simulate(world, seconds, stopOn) {
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const events = world.step(STEP, null);
    if (stopOn && events & stopOn) return events;
    if (world.state.phase === 'over') return events;
  }
  return 0;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best margin to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    simulate(world, PLAY_SECONDS, 0);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'goal') {
    simulate(world, GOAL_LIMIT_SECONDS, EVENT_GOAL);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'end') {
    simulate(world, END_LIMIT_SECONDS, EVENT_OVER);
    const margin = Math.abs(world.state.scoreHome - world.state.scoreAway);
    return { screen: SCREEN_OVER, best: world.state.scoreHome > world.state.scoreAway ? margin : 0 };
  }
  simulate(world, COVER_SECONDS, 0);
  return { screen: SCREEN_TITLE, best: 0 };
}

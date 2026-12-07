// Ember Derby — tuning numbers, teams and colours in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

// The pitch sits inside the stadium bowl: crowd strips above and below it.
export const PITCH = { x: 70, y: 96, width: 1140, height: 528 };
export const GOAL = { width: 26, mouth: 190, depth: 30 };
export const STEP = 1 / 60;
export const MATCH_SECONDS = 120;

/** Seconds of goal celebration before the next kickoff. */
export const GOAL_PAUSE = 2.2;

export const BALL = { radius: 11, friction: 0.45, maxSpeed: 980, kickSpeed: 740, passSpeed: 460, dribbleGap: 26 };

export const PLAYER = {
  radius: 17,
  speed: 265,
  accel: 1500,
  gkSpeed: 250,
  tackleRadius: 30,
  shootRange: 340,
  staminaDrain: 0.0,
};

export const TEAMS = {
  home: { name: 'Ember Foxes', short: 'FOX', color: '#e8533f', dark: '#a92e1f', trim: '#ffd166', gkColor: '#f2c94c' },
  away: { name: 'Azure Sharks', short: 'SHK', color: '#2f7fe0', dark: '#1c4f9e', trim: '#7fd4ff', gkColor: '#9b7ede' },
};

export const PALETTE = {
  backdrop: '#0d1f16',
  standTop: '#12291d',
  standBottom: '#0e2118',
  grassA: '#2f9e4f',
  grassB: '#2a8f47',
  line: 'rgba(255,255,255,0.92)',
  lineSoft: 'rgba(255,255,255,0.55)',
  net: 'rgba(255,255,255,0.75)',
  post: '#f5f5f5',
  ball: '#f8f8f8',
  ballPatch: '#20242c',
  text: '#f4f7f2',
  muted: '#b9c8bd',
  gold: '#ffd166',
  panel: 'rgba(8, 24, 15, 0.82)',
  panelEdge: 'rgba(255,255,255,0.16)',
  banner: '#ffd166',
  shadow: 'rgba(0,0,0,0.28)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const DISPLAY_FONT = '"Arial Black", "Segoe UI", system-ui, sans-serif';

export const BEST_KEY = 'ember-derby.best';

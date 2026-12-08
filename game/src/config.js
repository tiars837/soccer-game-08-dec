// Ember Kickoff — match configuration: pitch size, teams, timings and tuning.
// Every number the rest of the game reads lives here, so a tweak in one
// place retunes the whole match. All values are plain data; nothing here
// touches the canvas or the network.
export const CANVAS_W = 1280;
export const CANVAS_H = 720;
export const HUD_H = 64;

// Pitch rectangle inside the canvas (the crowd stands ring it).
export const PITCH = { x: 96, y: 96, w: 1088, h: 560 };
export const GOAL_W = 26; // goal mouth depth drawn outside the pitch
export const GOAL_H = 150; // goal mouth height
export const BALL_R = 9;
export const PLAYER_R = 15;

// Match rules: two minutes, or first to three goals ends it early.
export const MATCH_SECONDS = 120;
export const WIN_GOALS = 3;
export const KICKOFF_PAUSE_MS = 1400;
export const GOAL_CELEBRATE_MS = 2600;
export const FULLTIME_HOLD_MS = 600;

// Movement tuning, in pixels per second at 60 ticks.
export const WALK_SPEED = 205;
export const SPRINT_SPEED = 300;
export const AI_SPEED = 195;
export const GK_SPEED = 235;
export const BALL_FRICTION = 0.985; // per tick, on grass
export const BALL_MAX_SPEED = 900;
export const PASS_SPEED = 560;
export const SHOT_SPEED = 820;
export const SHOT_LIFT = 220; // vertical speed, so a shot rises and arcs
export const GRAVITY = 620; // pulls the ball's height back to the grass
export const TACKLE_RANGE = 26;
export const STEAL_CHANCE = 0.014; // per tick while an opponent crowds the carrier
export const STAMINA_MAX = 100;
export const STAMINA_DRAIN = 34; // per second while sprinting
export const STAMINA_RECOVER = 17; // per second while not sprinting
export const STAMINA_MIN_SPRINT = 12; // need this much to start a sprint

// The two clubs. Kits are solid colours with a white trim so each player
// reads at a glance, even shrunk to a contact sheet.
export const HOME = {
  name: 'EMBER FC',
  short: 'EMB',
  kit: '#e33f2e',
  trim: '#ffd23f',
  socks: '#7a130c',
  attackDir: 1, // attacks the right-hand goal
};
export const AWAY = {
  name: 'AZURE FC',
  short: 'AZU',
  kit: '#2456d6',
  trim: '#9fd8ff',
  socks: '#0d2a6b',
  attackDir: -1, // attacks the left-hand goal
};

// Formation slots, as fractions of the pitch (x along the attack, y across).
// Five a side: one keeper, two defenders, one midfielder, one striker.
export const FORMATION = [
  { role: 'GK', x: 0.04, y: 0.5 },
  { role: 'DF', x: 0.24, y: 0.26 },
  { role: 'DF', x: 0.24, y: 0.74 },
  { role: 'MF', x: 0.5, y: 0.5 },
  { role: 'FW', x: 0.72, y: 0.5 },
];

// Deterministic seeds: the same seed always builds the same crowd, the
// same kickoff and the same screenshot scenes.
export const CROWD_SEED = 20261208;
export const MATCH_SEED = 77031;

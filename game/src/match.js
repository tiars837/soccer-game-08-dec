// Ember Kickoff — match state: phases, scoreboard, clock and goals.
// The match is a small state machine: title -> kickoff -> play -> goal ->
// kickoff ... -> fulltime. The clock only runs while the ball is in play,
// and the match ends at two minutes or the first team to three goals.
import { MATCH_SECONDS, WIN_GOALS, KICKOFF_PAUSE_MS, GOAL_CELEBRATE_MS, PITCH, GOAL_H } from './config.js';

export const PHASE = {
  TITLE: 'title',
  KICKOFF: 'kickoff',
  PLAY: 'play',
  GOAL: 'goal',
  FULLTIME: 'fulltime',
};

export class Match {
  constructor(home, away) {
    this.home = home;
    this.away = away;
    this.phase = PHASE.TITLE;
    this.homeGoals = 0;
    this.awayGoals = 0;
    this.timeLeft = MATCH_SECONDS;
    this.phaseUntil = 0; // timestamp (ms) when the current phase ends
    this.lastScorer = null; // team that scored the last goal
    this.goalFlash = 0; // 0..1, decays after a goal
    this.cheer = 0; // 0..1 crowd excitement, decays after a goal
    this.kickoffTeam = home; // who takes the next kickoff
    this.events = []; // short feed of what just happened ("GOAL! EMBER FC")
    this.winnerText = '';
  }

  startKickoff(nowMs, team) {
    this.phase = PHASE.KICKOFF;
    this.kickoffTeam = team;
    this.phaseUntil = nowMs + KICKOFF_PAUSE_MS;
  }

  startPlay(nowMs) {
    this.phase = PHASE.PLAY;
  }

  // Called every tick with the wall clock; returns true on a phase change.
  update(nowMs, dt) {
    if (this.phase === PHASE.PLAY) {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (this.timeLeft <= 0) this.endMatch('FULL TIME');
    }
    if (this.phase === PHASE.GOAL) {
      this.goalFlash = Math.max(0, 1 - (nowMs - (this.phaseUntil - GOAL_CELEBRATE_MS)) / GOAL_CELEBRATE_MS);
      this.cheer = Math.max(0, 1 - (nowMs - (this.phaseUntil - GOAL_CELEBRATE_MS)) / (GOAL_CELEBRATE_MS * 1.4));
      if (nowMs >= this.phaseUntil) return 'kickoff';
    }
    if (this.phase === PHASE.KICKOFF && nowMs >= this.phaseUntil) return 'play';
    return null;
  }

  goal(team, nowMs) {
    if (team === this.home) this.homeGoals += 1;
    else this.awayGoals += 1;
    this.lastScorer = team;
    this.goalFlash = 1;
    this.cheer = 1;
    this.phase = PHASE.GOAL;
    this.phaseUntil = nowMs + GOAL_CELEBRATE_MS;
    this.events.unshift(`GOAL! ${team.name} scores — ${this.homeGoals}–${this.awayGoals}`);
    this.events = this.events.slice(0, 3);
    this.kickoffTeam = team === this.home ? this.away : this.home;
    if (this.homeGoals >= WIN_GOALS || this.awayGoals >= WIN_GOALS) {
      // The whistle still waits for the celebration to play out.
      this.pendingFullTime = true;
    }
    return this.phase;
  }

  endMatch(reason) {
    this.phase = PHASE.FULLTIME;
    this.winnerText =
      this.homeGoals > this.awayGoals
        ? `${this.home.name} WIN ${this.homeGoals}–${this.awayGoals}`
        : this.awayGoals > this.homeGoals
          ? `${this.away.name} WIN ${this.awayGoals}–${this.homeGoals}`
          : `DRAW ${this.homeGoals}–${this.awayGoals}`;
    this.events.unshift(reason);
  }

  // After a goal celebration, either resume with a kickoff or end it.
  afterGoal() {
    if (this.pendingFullTime) {
      this.pendingFullTime = false;
      this.endMatch(this.homeGoals >= WIN_GOALS || this.awayGoals >= WIN_GOALS ? 'FIRST TO 3 — FULL TIME' : 'FULL TIME');
      return 'fulltime';
    }
    return 'kickoff';
  }

  clockText() {
    const total = Math.max(0, Math.ceil(this.timeLeft));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  scoreText() {
    return `${this.homeGoals} – ${this.awayGoals}`;
  }
}

// Where the ball sits for a kickoff, and who starts with it.
export function kickoffSetup(match, allPlayers, ball) {
  for (const p of allPlayers) {
    p.placeAtKickoff();
    p.controlled = false;
  }
  ball.reset(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2);
  const taker = allPlayers.find(
    (p) => p.team === match.kickoffTeam && p.role === 'FW',
  );
  if (taker) {
    taker.hasBall = true;
    taker.x = PITCH.x + PITCH.w / 2 - match.kickoffTeam.attackDir * 24;
    taker.y = PITCH.y + PITCH.h / 2;
  }
  return taker;
}

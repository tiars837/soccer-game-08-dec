// Ember Kickoff — players: kits, stamina, passing, shooting and the AI.
// Each team fields five: a keeper, two defenders, a midfielder and a
// striker. The human controls one player at a time; control auto-switches
// to the teammate nearest the ball. Everyone else is AI: teammates make
// runs into space, opponents press the carrier, tackle when close and
// shoot when in range. Sprinting drains stamina, which recovers at rest.
import {
  PITCH, GOAL_H, PLAYER_R, WALK_SPEED, SPRINT_SPEED, AI_SPEED, GK_SPEED,
  PASS_SPEED, SHOT_SPEED, SHOT_LIFT, TACKLE_RANGE, STEAL_CHANCE,
  STAMINA_MAX, STAMINA_DRAIN, STAMINA_RECOVER, STAMINA_MIN_SPRINT,
  FORMATION, BALL_R,
} from './config.js';
import { wobble } from './random.js';

export class Player {
  constructor(team, slot, index) {
    this.team = team;
    this.role = slot.role;
    this.index = index;
    this.homeX = slot.x; // formation slot, as a fraction of the pitch
    this.homeY = slot.y;
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.stamina = STAMINA_MAX;
    this.sprinting = false;
    this.hasBall = false;
    this.possessTicks = 0; // ticks since this player took the ball
    this.noTrapUntilMs = 0; // after a kick, the kicker cannot re-trap it at once
    this.controlled = false;
    this.number = index + 1;
    this.wobblePhase = index * 1.7;
  }

  // Place the player on their formation slot for their team's attack.
  placeAtKickoff() {
    const fx = this.team.attackDir === 1 ? this.homeX : 1 - this.homeX;
    this.x = PITCH.x + fx * PITCH.w;
    this.y = PITCH.y + this.homeY * PITCH.h;
    this.vx = 0;
    this.vy = 0;
    this.hasBall = false;
    this.stamina = STAMINA_MAX;
  }

  // The goal this player defends (their own end of the pitch).
  ownGoalX() {
    return this.team.attackDir === 1 ? PITCH.x : PITCH.x + PITCH.w;
  }

  // The goal this player attacks.
  attackGoalX() {
    return this.team.attackDir === 1 ? PITCH.x + PITCH.w : PITCH.x;
  }

  attackGoalY() {
    return PITCH.y + PITCH.h / 2;
  }

  distTo(x, y) {
    return Math.hypot(this.x - x, this.y - y);
  }

  // Move toward a point at a speed, with stamina handling for sprints.
  moveToward(tx, ty, speed, dt, wantSprint) {
    const dx = tx - this.x;
    const dy = ty - this.y;
    const d = Math.hypot(dx, dy);
    if (d < 2) {
      this.vx = 0;
      this.vy = 0;
      return;
    }
    let v = speed;
    this.sprinting = false;
    if (wantSprint && this.stamina > STAMINA_MIN_SPRINT) {
      v = SPRINT_SPEED;
      this.sprinting = true;
      this.stamina = Math.max(0, this.stamina - STAMINA_DRAIN * dt);
    } else {
      this.stamina = Math.min(STAMINA_MAX, this.stamina + STAMINA_RECOVER * dt);
    }
    this.vx = (dx / d) * v;
    this.vy = (dy / d) * v;
  }

  // Direct velocity control (the human player), with the same stamina rules.
  moveVector(mx, my, dt, wantSprint) {
    let v = WALK_SPEED;
    this.sprinting = false;
    if (wantSprint && (mx !== 0 || my !== 0) && this.stamina > STAMINA_MIN_SPRINT) {
      v = SPRINT_SPEED;
      this.sprinting = true;
      this.stamina = Math.max(0, this.stamina - STAMINA_DRAIN * dt);
    } else {
      this.stamina = Math.min(STAMINA_MAX, this.stamina + STAMINA_RECOVER * dt);
    }
    this.vx = mx * v;
    this.vy = my * v;
  }

  step(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    // Stay on the pitch (keepers may step a little into their goal mouth).
    const margin = this.role === 'GK' ? 30 : 4;
    this.x = Math.max(PITCH.x - margin, Math.min(PITCH.x + PITCH.w + margin, this.x));
    this.y = Math.max(PITCH.y + 4, Math.min(PITCH.y + PITCH.h - 4, this.y));
  }

  // A pass to a teammate: the ball leaves at pass speed toward where the
  // receiver will be, so the pass travels and the receiver runs onto it.
  passTo(receiver, ball, nowMs = 0) {
    const lead = 0.45;
    const tx = receiver.x + receiver.vx * lead;
    const ty = receiver.y + receiver.vy * lead;
    const angle = Math.atan2(ty - ball.y, tx - ball.x);
    ball.kick(angle, PASS_SPEED, 0, this.team);
    this.hasBall = false;
    this.noTrapUntilMs = nowMs + 450; // let the pass leave the passer's feet
    receiver.hasBall = false;
    return angle;
  }

  // A shot at the far post: fast, lifted so it rises and arcs.
  shoot(ball, nowMs = 0) {
    const gy = this.attackGoalY();
    const aimY = gy + (this.team.attackDir === 1 ? 1 : -1) * 0;
    const spread = (this.y < gy ? -1 : 1) * GOAL_H * 0.28;
    const angle = Math.atan2(gy + spread - ball.y, this.attackGoalX() - ball.x);
    void aimY;
    ball.kick(angle, SHOT_SPEED, SHOT_LIFT, this.team);
    this.hasBall = false;
    this.noTrapUntilMs = nowMs + 450; // let the shot leave the shooter's feet
    return angle;
  }

  draw(ctx) {
    // Selection ring and stamina bar under the controlled player.
    if (this.controlled) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(this.x, this.y, PLAYER_R + 5, 0, Math.PI * 2);
      ctx.stroke();
      const bw = 34;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(this.x - bw / 2, this.y + PLAYER_R + 6, bw, 5);
      ctx.fillStyle = this.stamina > 30 ? '#7CFC00' : '#ffb020';
      ctx.fillRect(this.x - bw / 2, this.y + PLAYER_R + 6, bw * (this.stamina / STAMINA_MAX), 5);
    }
    // Shadow, body, trim ring, number and facing tick.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(this.x, this.y + PLAYER_R * 0.8, PLAYER_R * 0.9, PLAYER_R * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = this.team.kit;
    ctx.beginPath();
    ctx.arc(this.x, this.y, PLAYER_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = this.team.trim;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(this.number), this.x, this.y + 0.5);
    // Direction tick: where the player is running.
    if (Math.hypot(this.vx, this.vy) > 20) {
      const a = Math.atan2(this.vy, this.vx);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(this.x + Math.cos(a) * (PLAYER_R + 1), this.y + Math.sin(a) * (PLAYER_R + 1));
      ctx.lineTo(this.x + Math.cos(a) * (PLAYER_R + 8), this.y + Math.sin(a) * (PLAYER_R + 8));
      ctx.stroke();
    }
  }
}

// Build both teams from the formation.
export function buildTeams(home, away) {
  const teams = [];
  for (const team of [home, away]) {
    const players = FORMATION.map((slot, i) => new Player(team, slot, i));
    teams.push({ team, players });
  }
  return teams;
}

// The teammate best placed to receive a pass from the carrier: open,
// ahead of the ball, and not the carrier.
export function bestPassTarget(carrier, teammates, ball, rng) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of teammates) {
    if (mate === carrier) continue;
    const forward = (mate.x - carrier.x) * carrier.team.attackDir;
    const dist = carrier.distTo(mate.x, mate.y);
    if (dist < 60 || dist > 520) continue;
    let score = forward * 1.4 - dist * 0.35 + wobble(rng, 40);
    // Prefer a mate with space around them.
    score += 30;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

// One AI tick for a single player. `ctx` carries the ball, both teams,
// the match clock and the rng, so the AI reads the game, not globals.
export function aiTick(player, ctx, dt) {
  const { ball, myTeam, otherTeam, rng, time } = ctx;
  const carrier = ballCarrier(ctx.allPlayers);
  const myTeamHasBall = carrier && carrier.team === player.team;
  const ballLoose = !carrier;

  if (player.role === 'GK') {
    aiKeeper(player, ctx, dt);
    return;
  }

  if (myTeamHasBall) {
    if (carrier === player) {
      aiCarrier(player, ctx, dt);
    } else {
      aiSupportRun(player, ctx, dt);
    }
    return;
  }

  if (ballLoose) {
    // Chase a loose ball, but defenders hold their shape a little.
    const urge = player.role === 'FW' ? 1 : player.role === 'MF' ? 0.85 : 0.6;
    if (player.distTo(ball.x, ball.y) < 420 * urge || nearestOf(player.team, ctx.allPlayers, ball) === player) {
      player.moveToward(ball.x, ball.y, AI_SPEED, dt, false);
    } else {
      holdShape(player, ctx, dt);
    }
    return;
  }

  // The opponents have it: press the carrier, tackle when close.
  const distCarrier = player.distTo(carrier.x, carrier.y);
  const presser = nearestOf(player.team, ctx.allPlayers, carrier);
  if (presser === player || distCarrier < 170) {
    player.moveToward(carrier.x, carrier.y, AI_SPEED + 6, dt, distCarrier > 120);
    // A tackle needs sustained contact: the carrier just got the ball is
    // shielded for a few ticks, so possession can actually build.
    if (distCarrier < TACKLE_RANGE && carrier.possessTicks > 25 && rng() < STEAL_CHANCE) {
      stealBall(player, carrier, ball, ctx);
    }
  } else {
    // Everyone else drops between the ball and their own goal.
    const gx = player.ownGoalX();
    const gy = PITCH.y + PITCH.h / 2;
    const tx = gx + (ball.x - gx) * 0.45 + (player.homeX - 0.5) * 160;
    const ty = gy + (ball.y - gy) * 0.45 + (player.homeY - 0.5) * 200;
    player.moveToward(tx, ty, AI_SPEED * 0.8, dt, false);
  }
  void time;
}

// The player who currently has the ball, if anyone is close enough to it.
export function ballCarrier(allPlayers) {
  for (const p of allPlayers) if (p.hasBall) return p;
  return null;
}

function nearestOf(team, allPlayers, target) {
  let best = null;
  let bestD = Infinity;
  for (const p of allPlayers) {
    if (p.team !== team || p.role === 'GK') continue;
    const d = p.distTo(target.x, target.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function stealBall(tackler, carrier, ball, ctx) {
  carrier.hasBall = false;
  carrier.possessTicks = 0;
  tackler.hasBall = true;
  tackler.possessTicks = 0;
  ball.lastTouch = tackler.team;
  ball.vx *= 0.2;
  ball.vy *= 0.2;
  ctx.onSteal?.();
}

function holdShape(player, ctx, dt) {
  const fx = player.team.attackDir === 1 ? player.homeX : 1 - player.homeX;
  const tx = PITCH.x + fx * PITCH.w;
  const ty = PITCH.y + player.homeY * PITCH.h;
  player.moveToward(tx, ty, AI_SPEED * 0.7, dt, false);
}

function aiKeeper(player, ctx, dt) {
  const { ball, rng } = ctx;
  const gx = player.ownGoalX();
  const gy = PITCH.y + PITCH.h / 2;
  // Distribute: a keeper who caught the ball lays it off upfield.
  if (player.hasBall) {
    if (player.possessTicks > 25) {
      const mates = ctx.allPlayers.filter((p) => p.team === player.team && p.role !== 'GK');
      const target = bestPassTarget(player, mates, ball, rng);
      if (target) {
        player.passTo(target, ball, ctx.nowMs);
        ctx.onPass?.(player, target);
      } else {
        const angle = player.team.attackDir === 1 ? 0 : Math.PI;
        ball.kick(angle, 520, 0, player.team);
        player.hasBall = false;
        player.noTrapUntilMs = ctx.nowMs + 450;
      }
    }
    return;
  }
  // A shot flying at the keeper's goal: dive for where it crosses the line.
  const goalIsLeft = gx < PITCH.x + PITCH.w / 2;
  const towardGoal = goalIsLeft ? ball.vx < -150 : ball.vx > 150;
  const distGoalLine = Math.abs(ball.x - gx);
  if (towardGoal && ball.speed() > 300 && distGoalLine < 460) {
    const t = distGoalLine / Math.max(1, Math.abs(ball.vx));
    const yAtLine = ball.y + ball.vy * t;
    const tx = gx + (goalIsLeft ? 16 : -16);
    const ty = Math.max(PITCH.y + 30, Math.min(PITCH.y + PITCH.h - 30, yAtLine));
    player.moveToward(tx, ty, GK_SPEED * 1.7, dt, false);
    return;
  }
  // Otherwise shuffle along the goal line, tracking the ball's angle.
  const track = Math.max(-1, Math.min(1, (ball.y - gy) / (PITCH.h / 2)));
  const tx = gx + (player.team.attackDir === 1 ? 14 : -14);
  const ty = gy + track * GOAL_H * 0.42;
  player.moveToward(tx, ty, GK_SPEED * 0.7, dt, false);
}

function aiCarrier(player, ctx, dt) {
  const { ball, rng } = ctx;
  const distGoal = Math.abs(player.attackGoalX() - player.x);
  const distGoalY = Math.abs(player.attackGoalY() - player.y);
  // In range and with a lane: shoot.
  if (distGoal < 340 && distGoalY < 220 && rng() < 0.1) {
    player.shoot(ball, ctx.nowMs);
    ctx.onShoot?.(player);
    return;
  }
  // Dribble upfield, leaning toward the open side; sprint when pressed or
  // when there is open grass ahead. Close to goal, drive straight at it
  // instead of drifting wide, and stop looking for a pass: shoot instead.
  const nearestOpp = Math.min(
    ...ctx.allPlayers.filter((p) => p.team !== player.team).map((p) => player.distTo(p.x, p.y)),
  );
  const openSide = player.y < PITCH.y + PITCH.h / 2 ? 1 : -1;
  const tx = player.attackGoalX();
  const ty = distGoal < 400
    ? player.attackGoalY() + wobble(rng, 40)
    : player.y + openSide * 90 + wobble(rng, 30);
  player.moveToward(tx, ty, AI_SPEED, dt, distGoal > 320 || nearestOpp < 95);
  // Lay it off only from deep, where a pass builds the move; near the box
  // the carrier keeps the ball and shoots.
  if (distGoal > 400 && rng() < 0.008) {
    const mates = ctx.allPlayers.filter((p) => p.team === player.team);
    const target = bestPassTarget(player, mates, ball, rng);
    if (target) {
      player.passTo(target, ball, ctx.nowMs);
      ctx.onPass?.(player, target);
    }
  }
}

function aiSupportRun(player, ctx, dt) {
  const { ball, rng } = ctx;
  // Push ahead of the ball into space, on the far side from the carrier.
  const ahead = ball.x + player.team.attackDir * 130;
  const lane = player.homeY < 0.5 ? 0.28 : 0.72;
  const tx = Math.max(PITCH.x + 40, Math.min(PITCH.x + PITCH.w - 40, ahead));
  const ty = PITCH.y + PITCH.h * lane + wobble(rng, 24);
  const nearBall = player.distTo(ball.x, ball.y) < 90;
  if (nearBall) {
    // Give the carrier room: drift away instead of crowding them.
    player.moveToward(player.x - player.team.attackDir * 60, ty, AI_SPEED * 0.6, dt, false);
  } else {
    player.moveToward(tx, ty, AI_SPEED * 0.85, dt, false);
  }
}

// Keep the ball glued to its carrier's feet while they dribble.
export function glueBallToCarrier(ball, carrier, dt) {
  if (!carrier) return;
  carrier.possessTicks += 1;
  const a = Math.atan2(carrier.vy, carrier.vx);
  const speed = Math.hypot(carrier.vx, carrier.vy);
  const off = speed > 10 ? 20 : 16;
  ball.x = carrier.x + (speed > 10 ? Math.cos(a) * off : 0);
  ball.y = carrier.y + (speed > 10 ? Math.sin(a) * off : 0);
  ball.z = 0;
  ball.vx = carrier.vx * 0.9;
  ball.vy = carrier.vy * 0.9;
}

// A player may claim a loose ball by running into it. A keeper may jump
// for a ball up to head height; an outfield player can only trap one
// near the grass, so a rising shot sails over them. A player who just
// kicked the ball cannot trap it again until it has left their feet.
export function tryPickup(player, ball, nowMs = 0) {
  if (nowMs < player.noTrapUntilMs) return false;
  const reach = player.role === 'GK' ? 80 : BALL_R * 2.2;
  if (ball.z > reach) return false; // too high to control
  if (ball.speed() > 640 && player.role !== 'GK') return false; // too hot to trap
  if (player.distTo(ball.x, ball.y) < PLAYER_R + BALL_R + 2) {
    player.hasBall = true;
    player.possessTicks = 0;
    ball.lastTouch = player.team;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    return true;
  }
  return false;
}

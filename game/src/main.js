// Ember Kickoff — main loop, HUD, screens and screenshot mode.
// Wires input, audio, players, ball and match state together, draws the
// scoreboard and the overlays, and owns the deterministic screenshot
// scenes (?shot=start|play|goal|end) that freeze one moment of the game
// so a screenshot is a reproducible render of the game's own code.
// ?demo=1 plays itself (the human side is AI-driven) and ?fast=1 shortens
// the match to ten seconds, so a headless play-test can reach full time.
import {
  CANVAS_W, CANVAS_H, HUD_H, PITCH, GOAL_H, MATCH_SECONDS, WIN_GOALS,
  HOME, AWAY, MATCH_SEED,
} from './config.js';
import { makeRng } from './random.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { buildCrowd, drawStadium } from './pitch.js';
import { Ball } from './ball.js';
import { buildTeams, ballCarrier, bestPassTarget, aiTick, glueBallToCarrier, tryPickup } from './players.js';
import { Match, PHASE, kickoffSetup } from './match.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot'); // start | play | goal | end
const DEMO = params.get('demo') === '1';
const FAST = params.get('fast') === '1';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const stateEl = document.getElementById('ember-state');
const input = new Input(canvas);
const sounds = new SoundBank();
const crowd = buildCrowd();
const rng = makeRng(MATCH_SEED);
const ball = new Ball();
const teams = buildTeams(HOME, AWAY);
const allPlayers = [...teams[0].players, ...teams[1].players];
const match = new Match(HOME, AWAY);
let paused = false;
let controlled = null; // the player the human drives
let lastTime = performance.now();
let shotFrozen = false;

if (FAST) match.timeLeft = 10;

function homePlayers() {
  return teams[0].players;
}

function awayPlayers() {
  return teams[1].players;
}

// Hand control to the teammate nearest the ball, when the ball is loose
// or the current player no longer has it.
function autoSwitch() {
  const carrier = ballCarrier(allPlayers);
  // A keeper with the ball distributes it themselves; never hand the human
  // the keeper, or the keeper would stand still with the ball.
  if (carrier && carrier.team === HOME && carrier.role !== 'GK') {
    setControlled(carrier);
    return;
  }
  let best = null;
  let bestD = Infinity;
  for (const p of homePlayers()) {
    if (p.role === 'GK') continue;
    const d = p.distTo(ball.x, ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (best) setControlled(best);
}

function setControlled(player) {
  if (controlled === player) return;
  if (controlled) controlled.controlled = false;
  controlled = player;
  if (controlled) controlled.controlled = true;
}

// The human's action: Space or click. Near the opponent's goal it is a
// shot; anywhere else it is a pass to the best-placed teammate.
function humanAction(nowMs) {
  if (!controlled || !controlled.hasBall) return;
  const distGoal = Math.abs(controlled.attackGoalX() - controlled.x);
  const distGoalY = Math.abs(controlled.attackGoalY() - controlled.y);
  if (distGoal < 330 && distGoalY < 210) {
    controlled.shoot(ball, nowMs);
    sounds.kick(1);
    sounds.cheer(0.15);
    return;
  }
  const target = bestPassTarget(controlled, homePlayers(), ball, rng);
  if (target) {
    controlled.passTo(target, ball, nowMs);
    sounds.kick(0.6);
    setControlled(target);
  }
}

// A mouse click passes toward the clicked point, or shoots when the click
// lands inside the goal the human attacks.
function humanClick(nowMs) {
  if (!controlled || !controlled.hasBall) return;
  const mx = input.mouse.x;
  const my = input.mouse.y;
  const gx = controlled.attackGoalX();
  const gy = controlled.attackGoalY();
  if (Math.abs(mx - gx) < 60 && Math.abs(my - gy) < GOAL_H / 2 + 30) {
    controlled.shoot(ball, nowMs);
    sounds.kick(1);
    return;
  }
  let target = null;
  let bestScore = -Infinity;
  for (const mate of homePlayers()) {
    if (mate === controlled) continue;
    const angleToMate = Math.atan2(mate.y - controlled.y, mate.x - controlled.x);
    const angleToClick = Math.atan2(my - controlled.y, mx - controlled.x);
    let diff = Math.abs(angleToMate - angleToClick);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    const score = -diff * 200 - controlled.distTo(mate.x, mate.y) * 0.2;
    if (score > bestScore) {
      bestScore = score;
      target = mate;
    }
  }
  if (target) {
    controlled.passTo(target, ball, nowMs);
    sounds.kick(0.6);
    setControlled(target);
  }
}

function startMatch() {
  match.phase = PHASE.KICKOFF;
  kickoffSetup(match, allPlayers, ball);
  match.startKickoff(performance.now(), HOME);
  autoSwitch();
  sounds.whistle(1);
}

function restartMatch() {
  match.homeGoals = 0;
  match.awayGoals = 0;
  match.timeLeft = FAST ? 10 : MATCH_SECONDS;
  match.events = [];
  match.winnerText = '';
  match.pendingFullTime = false;
  match.goalFlash = 0;
  match.cheer = 0;
  ball.inNet = false;
  startMatch();
}

function onGoal(team) {
  match.goal(team, performance.now());
  ball.inNet = true;
  sounds.goalChime();
  sounds.cheer(1);
  sounds.whistle(1);
}

function tick(nowMs) {
  const rawDt = Math.min(0.05, (nowMs - lastTime) / 1000);
  lastTime = nowMs;

  // Global keys work on every screen.
  if (input.tapped('KeyM')) sounds.toggleMute();
  if (input.tapped('KeyP') && match.phase === PHASE.PLAY) paused = !paused;
  if (input.tapped('KeyR') && match.phase === PHASE.FULLTIME) restartMatch();
  if (input.tapped('Enter') && match.phase === PHASE.TITLE) startMatch();
  if (input.clickTapped() && match.phase === PHASE.TITLE) startMatch();
  if (input.tapped('Enter') && match.phase === PHASE.KICKOFF) {
    match.phase = PHASE.PLAY;
  }
  if (input.clickTapped() && match.phase === PHASE.KICKOFF) match.phase = PHASE.PLAY;

  if (!paused && !shotFrozen) {
    const dt = rawDt;
    const change = match.update(nowMs, dt);
    if (change === 'play') {
      match.startPlay(nowMs);
      sounds.whistle(1);
    } else if (change === 'kickoff') {
      const next = match.afterGoal();
      if (next === 'fulltime') {
        sounds.whistle(3);
      } else {
        kickoffSetup(match, allPlayers, ball);
        match.startKickoff(nowMs, match.kickoffTeam);
        autoSwitch();
      }
    }

    if (match.phase === PHASE.PLAY) {
      // Human control (or the demo driver, which plays the human side).
      if (DEMO) {
        driveDemo(dt, nowMs);
      } else if (controlled) {
        const mv = input.moveVector();
        controlled.moveVector(mv.x, mv.y, dt, input.sprinting());
        if (input.tapped('Space')) humanAction(nowMs);
        if (input.clickTapped()) humanClick(nowMs);
      }
      // AI for everyone the human does not drive.
      for (const p of allPlayers) {
        if (p === controlled && !DEMO) continue;
        const myTeam = p.team === HOME ? homePlayers() : awayPlayers();
        const otherTeam = p.team === HOME ? awayPlayers() : homePlayers();
        aiTick(p, {
          ball, myTeam, otherTeam, allPlayers, rng,
          time: match.timeLeft, nowMs,
          onPass: () => sounds.kick(0.5),
          onShoot: () => sounds.kick(1),
          onSteal: () => sounds.kick(0.4),
        }, dt);
      }
      // Integrate every player's velocity into position.
      for (const p of allPlayers) p.step(dt);
      // Ball: glued to its carrier, or free physics, then pickups.
      const carrier = ballCarrier(allPlayers);
      if (carrier) {
        glueBallToCarrier(ball, carrier, dt);
      } else {
        ball.update(dt);
        for (const p of allPlayers) {
          if (tryPickup(p, ball, nowMs)) {
            if (p.team === HOME) setControlled(p);
            break;
          }
        }
      }
      // Goal?
      const side = ball.goalSide();
      if (side !== 0 && match.phase === PHASE.PLAY) {
        onGoal(side === 1 ? HOME : AWAY);
      }
      if (!carrier) autoSwitch();
    }
  }

  draw(nowMs);
  input.endTick();
  publishState();
  requestAnimationFrame(tick);
}

// In demo mode the human side is driven by the same AI as the away side,
// and kickoffs start themselves, so the game plays to full time alone.
function driveDemo(dt, nowMs) {
  if (match.phase === PHASE.KICKOFF) {
    match.phase = PHASE.PLAY;
    return;
  }
  if (controlled) {
    const myTeam = homePlayers();
    aiTick(controlled, {
      ball, myTeam, otherTeam: awayPlayers(), allPlayers, rng,
      time: match.timeLeft, nowMs,
      onPass: () => sounds.kick(0.5),
      onShoot: () => sounds.kick(1),
      onSteal: () => sounds.kick(0.4),
    }, dt);
  }
}

function draw(nowMs) {
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  drawStadium(ctx, crowd, match.cheer, shotFrozen ? 1200 : nowMs);
  for (const p of allPlayers) p.draw(ctx);
  ball.draw(ctx);
  drawScoreboard();
  drawHintBar();
  if (match.phase === PHASE.TITLE) drawTitle();
  if (match.phase === PHASE.KICKOFF) drawCenterBanner('KICK OFF', 'Press Enter or click to start play');
  if (match.phase === PHASE.GOAL) drawGoalBanner();
  if (match.phase === PHASE.FULLTIME) drawFullTime();
  if (paused) drawCenterBanner('PAUSED', 'Press P to resume');
  // Goal flash: a white wash that fades with the celebration.
  if (match.goalFlash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${(match.goalFlash * 0.22).toFixed(3)})`;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }
}

function drawScoreboard() {
  // Dark bar with both clubs, the score and the clock, always on screen.
  ctx.fillStyle = '#101418';
  ctx.fillRect(0, 0, CANVAS_W, HUD_H);
  ctx.fillStyle = HOME.kit;
  ctx.fillRect(0, HUD_H - 4, CANVAS_W / 2, 4);
  ctx.fillStyle = AWAY.kit;
  ctx.fillRect(CANVAS_W / 2, HUD_H - 4, CANVAS_W / 2, 4);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(HOME.name, 300, HUD_H / 2 - 2);
  ctx.fillText(AWAY.name, CANVAS_W - 300, HUD_H / 2 - 2);
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(match.scoreText(), CANVAS_W / 2, HUD_H / 2 - 4);
  // Clock in a pill, with a low-time warning colour.
  const clock = match.clockText();
  ctx.font = 'bold 22px system-ui, sans-serif';
  const cw = ctx.measureText(clock).width + 28;
  ctx.fillStyle = match.timeLeft <= 15 && match.phase === PHASE.PLAY ? '#e33f2e' : '#26303a';
  roundRect(ctx, CANVAS_W / 2 - cw / 2, HUD_H + 10, cw, 34, 17);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(clock, CANVAS_W / 2, HUD_H + 28);
  // Latest event, under the bar.
  if (match.events.length > 0) {
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.textAlign = 'left';
    ctx.fillText(match.events[0], 16, HUD_H + 28);
  }
  // Stamina of the controlled player, top right.
  if (controlled && match.phase === PHASE.PLAY) {
    ctx.textAlign = 'right';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(`STAMINA ${Math.round(controlled.stamina)}`, CANVAS_W - 16, HUD_H / 2 - 10);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(CANVAS_W - 166, HUD_H / 2 + 4, 150, 7);
    ctx.fillStyle = controlled.stamina > 30 ? '#7CFC00' : '#ffb020';
    ctx.fillRect(CANVAS_W - 166, HUD_H / 2 + 4, 150 * (controlled.stamina / 100), 7);
  }
}

function drawHintBar() {
  ctx.fillStyle = 'rgba(16,20,24,0.85)';
  ctx.fillRect(0, CANVAS_H - 26, CANVAS_W, 26);
  ctx.fillStyle = '#cfd8dc';
  ctx.font = '14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    'WASD / Arrows — move   •   Space — pass / shoot   •   Click — pass toward click   •   Shift — sprint (stamina)   •   P — pause   •   M — mute',
    CANVAS_W / 2, CANVAS_H - 13,
  );
}

function drawTitle() {
  ctx.fillStyle = 'rgba(10,14,18,0.72)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('EMBER KICKOFF', CANVAS_W / 2, 250);
  ctx.fillStyle = '#ffffff';
  ctx.font = '24px system-ui, sans-serif';
  ctx.fillText('Ember FC vs Azure FC  •  5-a-side  •  2 minutes, first to 3 wins', CANVAS_W / 2, 300);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = '#cfd8dc';
  ctx.fillText('Pass, press, shoot — sprint drains stamina, so pick your runs.', CANVAS_W / 2, 336);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('Press Enter or click to kick off', CANVAS_W / 2, 420);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#9fb2bd';
  ctx.fillText('WASD / arrows move  •  Space pass or shoot  •  Shift sprint  •  P pause  •  M mute', CANVAS_W / 2, 456);
}

function drawCenterBanner(big, small) {
  ctx.fillStyle = 'rgba(10,14,18,0.55)';
  ctx.fillRect(0, CANVAS_H / 2 - 70, CANVAS_W, 110);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText(big, CANVAS_W / 2, CANVAS_H / 2 - 18);
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillStyle = '#cfd8dc';
  ctx.fillText(small, CANVAS_W / 2, CANVAS_H / 2 + 22);
}

function drawGoalBanner() {
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.fillText('GOAL!', CANVAS_W / 2, CANVAS_H / 2 - 10);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`${match.lastScorer ? match.lastScorer.name : ''}  ${match.scoreText()}`, CANVAS_W / 2, CANVAS_H / 2 + 44);
}

function drawFullTime() {
  ctx.fillStyle = 'rgba(10,14,18,0.78)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText('FULL TIME', CANVAS_W / 2, 250);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(match.winnerText, CANVAS_W / 2, 320);
  ctx.font = '24px system-ui, sans-serif';
  ctx.fillText(`${HOME.name} ${match.homeGoals} – ${match.awayGoals} ${AWAY.name}`, CANVAS_W / 2, 372);
  ctx.fillStyle = '#cfd8dc';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('Press R to play again', CANVAS_W / 2, 440);
}

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

// Machine-readable state for headless play-tests (read from the DOM).
function publishState() {
  if (!stateEl) return;
  stateEl.textContent = JSON.stringify({
    phase: match.phase,
    home: match.homeGoals,
    away: match.awayGoals,
    timeLeft: Math.round(match.timeLeft * 10) / 10,
    ballX: Math.round(ball.x),
    ballY: Math.round(ball.y),
    controlled: controlled ? controlled.number : null,
    paused,
  });
}

// Deterministic screenshot scenes: build one frozen moment per scene.
function setupShot(scene) {
  shotFrozen = true;
  match.phase = PHASE.PLAY;
  if (scene === 'start') {
    match.homeGoals = 0;
    match.awayGoals = 0;
    match.timeLeft = MATCH_SECONDS;
    match.phase = PHASE.KICKOFF;
    kickoffSetup(match, allPlayers, ball);
    autoSwitch();
  } else if (scene === 'play') {
    match.homeGoals = 1;
    match.awayGoals = 0;
    match.timeLeft = 72;
    match.phase = PHASE.PLAY;
    for (const p of allPlayers) p.placeAtKickoff();
    // A mid-attack moment: the Ember striker carries the ball toward goal.
    const striker = homePlayers().find((p) => p.role === 'FW');
    striker.x = PITCH.x + PITCH.w * 0.72;
    striker.y = PITCH.y + PITCH.h * 0.42;
    striker.vx = 160;
    striker.hasBall = true;
    const mid = homePlayers().find((p) => p.role === 'MF');
    mid.x = PITCH.x + PITCH.w * 0.55;
    mid.y = PITCH.y + PITCH.h * 0.68;
    const df = awayPlayers().find((p) => p.role === 'DF');
    df.x = PITCH.x + PITCH.w * 0.8;
    df.y = PITCH.y + PITCH.h * 0.5;
    const gk = awayPlayers().find((p) => p.role === 'GK');
    gk.x = PITCH.x + PITCH.w - 18;
    gk.y = PITCH.y + PITCH.h * 0.44;
    glueBallToCarrier(ball, striker, 0);
    autoSwitch();
  } else if (scene === 'goal') {
    match.homeGoals = 2;
    match.awayGoals = 0;
    match.timeLeft = 41;
    match.phase = PHASE.GOAL;
    match.lastScorer = HOME;
    match.goalFlash = 1;
    match.cheer = 1;
    for (const p of allPlayers) p.placeAtKickoff();
    const striker = homePlayers().find((p) => p.role === 'FW');
    striker.x = PITCH.x + PITCH.w * 0.86;
    striker.y = PITCH.y + PITCH.h * 0.5;
    ball.x = PITCH.x + PITCH.w + GOAL_H * 0 + 14;
    ball.y = PITCH.y + PITCH.h / 2;
    ball.z = 18;
    ball.vx = 0;
    ball.vy = 0;
    ball.inNet = true;
    autoSwitch();
  } else if (scene === 'end') {
    match.homeGoals = 3;
    match.awayGoals = 1;
    match.timeLeft = 0;
    match.phase = PHASE.FULLTIME;
    match.winnerText = `${HOME.name} WIN 3–1`;
    for (const p of allPlayers) p.placeAtKickoff();
    ball.reset(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2);
  }
  draw(1200);
  publishState();
}

if (SHOT) {
  setupShot(SHOT);
  // Keep rendering the frozen frame so the screenshot always catches it.
  requestAnimationFrame(function frozenLoop() {
    draw(1200);
    requestAnimationFrame(frozenLoop);
  });
} else {
  kickoffSetup(match, allPlayers, ball);
  match.phase = PHASE.TITLE;
  if (DEMO) setTimeout(startMatch, 400);
  requestAnimationFrame(tick);
}

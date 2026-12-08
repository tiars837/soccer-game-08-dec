// Ember Kickoff — drawing the stadium: stands, crowd, pitch and goals.
// The crowd is a fixed seeded scatter of dots around the pitch; on a goal
// the dots near the middle jump and wave, which is the visual half of the
// crowd reaction (the sound half lives in audio.js).
import { CANVAS_W, CANVAS_H, PITCH, GOAL_W, GOAL_H, CROWD_SEED } from './config.js';
import { makeRng, range } from './random.js';

// Build the crowd once: a dot per seat, with a home colour, a phase for
// its wave and a row so nearer rows draw bigger.
export function buildCrowd() {
  const rng = makeRng(CROWD_SEED);
  const dots = [];
  const palette = ['#e33f2e', '#2456d6', '#f2f2f2', '#ffd23f', '#2fae5f', '#f2a541'];
  const bands = [
    { x0: 8, y0: 8, x1: CANVAS_W - 8, y1: PITCH.y - 14 }, // north stand
    { x0: 8, y0: PITCH.y + PITCH.h + 14, x1: CANVAS_W - 8, y1: CANVAS_H - 8 }, // south stand
    { x0: 8, y0: PITCH.y, x1: PITCH.x - 14, y1: PITCH.y + PITCH.h }, // west stand
    { x0: PITCH.x + PITCH.w + 14, y0: PITCH.y, x1: CANVAS_W - 8, y1: PITCH.y + PITCH.h }, // east stand
  ];
  for (const band of bands) {
    const cols = Math.floor((band.x1 - band.x0) / 13);
    const rows = Math.floor((band.y1 - band.y0) / 13);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (rng() < 0.18) continue; // empty seats keep the stand breathing
        dots.push({
          x: band.x0 + c * 13 + range(rng, 1, 11),
          y: band.y0 + r * 13 + range(rng, 1, 11),
          r: range(rng, 2.2, 3.6),
          color: palette[Math.floor(rng() * palette.length)],
          phase: rng() * Math.PI * 2,
        });
      }
    }
  }
  return dots;
}

function drawCrowd(ctx, crowd, cheer, timeMs) {
  for (const dot of crowd) {
    let y = dot.y;
    if (cheer > 0) {
      // A Mexican wave: dots rise in a band that travels around the ground.
      const wave = Math.sin(dot.x * 0.012 - timeMs / 240 + dot.phase * 0.3);
      y -= Math.max(0, wave) * 9 * cheer;
    }
    ctx.fillStyle = dot.color;
    ctx.beginPath();
    ctx.arc(dot.x, y, dot.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPitchLines(ctx) {
  const { x, y, w, h } = PITCH;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty areas and six-yard boxes, both ends.
  for (const side of [0, 1]) {
    const bx = side === 0 ? x : x + w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(bx, bx + dir * 150), y + (h - 300) / 2, 150, 300);
    ctx.strokeRect(Math.min(bx, bx + dir * 62), y + (h - 190) / 2, 62, 190);
    // Penalty spot.
    ctx.beginPath();
    ctx.arc(bx + dir * 108, y + h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    for (const cy of [y, y + h]) {
      ctx.beginPath();
      ctx.arc(bx, cy, 18, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawGoals(ctx) {
  const cy = PITCH.y + PITCH.h / 2;
  for (const side of [0, 1]) {
    const gx = side === 0 ? PITCH.x - GOAL_W : PITCH.x + PITCH.w;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(gx, cy - GOAL_H / 2, GOAL_W, GOAL_H);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(gx, cy - GOAL_H / 2, GOAL_W, GOAL_H);
    // Net mesh.
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(gx, cy - GOAL_H / 2 + (GOAL_H * i) / 4);
      ctx.lineTo(gx + GOAL_W, cy - GOAL_H / 2 + (GOAL_H * i) / 4);
      ctx.stroke();
    }
    for (let i = 1; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(gx + (GOAL_W * i) / 3, cy - GOAL_H / 2);
      ctx.lineTo(gx + (GOAL_W * i) / 3, cy + GOAL_H / 2);
      ctx.stroke();
    }
  }
}

// Draw the whole stadium: stands, mown stripes, markings and goals.
// cheer is 0..1 while the crowd celebrates a goal.
export function drawStadium(ctx, crowd, cheer, timeMs) {
  // Outer ground: dark green surround.
  ctx.fillStyle = '#14532d';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  drawCrowd(ctx, crowd, cheer, timeMs);
  // Mown stripes across the grass.
  const { x, y, w, h } = PITCH;
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2fae5f' : '#2a9c54';
    ctx.fillRect(x + (w * i) / 8, y, w / 8, h);
  }
  drawPitchLines(ctx);
  drawGoals(ctx);
}

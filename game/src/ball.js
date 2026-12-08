// Ember Kickoff — the ball: position, height, spin and the net.
// The ball lives in 3D: x and y on the grass, z above it. A shot lifts
// it (vz) and gravity pulls it back down, so a shot visibly rises and
// arcs; the shadow stays on the grass so the eye can track it at speed.
import { PITCH, GOAL_H, GOAL_W, BALL_R, BALL_FRICTION, BALL_MAX_SPEED, GRAVITY } from './config.js';

export class Ball {
  constructor() {
    this.reset(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2);
  }

  reset(x, y) {
    this.x = x;
    this.y = y;
    this.z = 0; // height above the grass
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.spin = 0; // rolling angle, for the panel pattern
    this.lastTouch = null; // team that last touched it
    this.inNet = false;
  }

  // Kick the ball in a direction at a speed, optionally lifting it.
  kick(angle, speed, lift = 0, team = null) {
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.vz = lift;
    if (team) this.lastTouch = team;
  }

  update(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.z += this.vz * dt;
    if (this.z > 0 || this.vz > 0) {
      this.vz -= GRAVITY * dt;
      if (this.z <= 0) {
        this.z = 0;
        this.vz = Math.abs(this.vz) > 90 ? -this.vz * 0.35 : 0; // a small bounce
      }
    }
    // Grass friction slows the roll; a ball in the air keeps its pace.
    const friction = this.z > 2 ? 0.998 : BALL_FRICTION;
    this.vx *= friction;
    this.vy *= friction;
    const speed = Math.hypot(this.vx, this.vy);
    if (speed > BALL_MAX_SPEED) {
      this.vx = (this.vx / speed) * BALL_MAX_SPEED;
      this.vy = (this.vy / speed) * BALL_MAX_SPEED;
    }
    if (speed < 4) {
      this.vx = 0;
      this.vy = 0;
    }
    this.spin += speed * dt * 0.02;

    // Side walls: the ball bounces off the touchlines.
    if (this.y < PITCH.y + BALL_R) {
      this.y = PITCH.y + BALL_R;
      this.vy = Math.abs(this.vy) * 0.6;
    }
    if (this.y > PITCH.y + PITCH.h - BALL_R) {
      this.y = PITCH.y + PITCH.h - BALL_R;
      this.vy = -Math.abs(this.vy) * 0.6;
    }
    // Behind the goals the ball stops dead (a goal or a goal kick).
    if (this.x < PITCH.x - GOAL_W - BALL_R) {
      this.x = PITCH.x - GOAL_W - BALL_R;
      this.vx = 0;
      this.vy = 0;
    }
    if (this.x > PITCH.x + PITCH.w + GOAL_W + BALL_R) {
      this.x = PITCH.x + PITCH.w + GOAL_W + BALL_R;
      this.vx = 0;
      this.vy = 0;
    }
  }

  // True while the ball is fully inside a goal mouth.
  goalSide() {
    const cy = PITCH.y + PITCH.h / 2;
    if (Math.abs(this.y - cy) > GOAL_H / 2 - BALL_R) return 0;
    if (this.x <= PITCH.x - 2) return -1; // into the left goal: away scores
    if (this.x >= PITCH.x + PITCH.w + 2) return 1; // into the right goal: home scores
    return 0;
  }

  speed() {
    return Math.hypot(this.vx, this.vy);
  }

  draw(ctx) {
    // Shadow on the grass, shrinking as the ball rises.
    const shadowScale = Math.max(0.45, 1 - this.z / 260);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(this.x, this.y, BALL_R * shadowScale, BALL_R * 0.55 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    // The ball itself, lifted by its height, with a spinning panel pattern.
    const bx = this.x;
    const by = this.y - this.z * 0.55;
    const r = BALL_R * (1 + this.z / 900);
    ctx.fillStyle = '#f8f8f8';
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#222';
    const a = this.spin;
    for (let i = 0; i < 3; i++) {
      const px = bx + Math.cos(a + (i * Math.PI * 2) / 3) * r * 0.55;
      const py = by + Math.sin(a + (i * Math.PI * 2) / 3) * r * 0.55;
      ctx.beginPath();
      ctx.arc(px, py, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

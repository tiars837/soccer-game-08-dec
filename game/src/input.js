// Ember Kickoff — keyboard and mouse input.
// One object owns every key and click so the loop never reads the DOM
// directly. Keys are tracked by their code (KeyW, Space, ShiftLeft ...),
// which stays stable across keyboard layouts.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set(); // keys that went down since the last tick
    this.mouse = { x: 0, y: 0, clicked: false, down: false };
    this.canvas = canvas;
    this.onKeyDown = (event) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
        event.preventDefault();
      }
      if (!event.repeat) this.pressed.add(event.code);
      this.keys.add(event.code);
    };
    this.onKeyUp = (event) => this.keys.delete(event.code);
    this.onMouseMove = (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
      this.mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
    };
    this.onMouseDown = (event) => {
      this.onMouseMove(event);
      this.mouse.down = true;
      this.mouse.clicked = true;
    };
    this.onMouseUp = () => {
      this.mouse.down = false;
    };
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    canvas.addEventListener('mousemove', this.onMouseMove);
    canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
  }

  // True while the key is held down.
  held(...codes) {
    return codes.some((c) => this.keys.has(c));
  }

  // True only on the tick the key went down.
  tapped(...codes) {
    return codes.some((c) => this.pressed.has(c));
  }

  // True only on the tick the mouse was clicked.
  clickTapped() {
    return this.mouse.clicked;
  }

  // Movement vector from WASD or the arrow keys, normalised.
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.held('KeyA', 'ArrowLeft')) x -= 1;
    if (this.held('KeyD', 'ArrowRight')) x += 1;
    if (this.held('KeyW', 'ArrowUp')) y -= 1;
    if (this.held('KeyS', 'ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      const len = Math.hypot(x, y);
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  sprinting() {
    return this.held('ShiftLeft', 'ShiftRight');
  }

  // Call at the end of each tick so taps do not leak into the next one.
  endTick() {
    this.pressed.clear();
    this.mouse.clicked = false;
  }
}

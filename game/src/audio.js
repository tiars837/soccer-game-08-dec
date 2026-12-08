// Ember Kickoff — all sound, made with WebAudio, no audio files.
// A tiny synth: kicks thump, the whistle blows, and the crowd is filtered
// noise that swells on a goal. Everything is generated in code, so the
// game ships zero audio assets and makes zero network requests.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.crowdGain = null;
    this.crowdSource = null;
    this.crowdFilter = null;
  }

  // The AudioContext may only start after a user gesture, so it is built
  // lazily on the first sound. A screenshot run never gestures, so it
  // simply stays silent there.
  ensure() {
    if (this.ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.startCrowdBed();
    } catch (e) {
      return false;
    }
    return true;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) this.ctx.suspend?.();
    if (this.ctx && !this.muted) this.ctx.resume?.();
    return this.muted;
  }

  // A low looped bed of crowd noise, always on once audio starts.
  startCrowdBed() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02; // brown-ish, soft
      data[i] = last * 3.2;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    this.crowdFilter = ctx.createBiquadFilter();
    this.crowdFilter.type = 'bandpass';
    this.crowdFilter.frequency.value = 420;
    this.crowdFilter.Q.value = 0.6;
    this.crowdGain = ctx.createGain();
    this.crowdGain.gain.value = 0.05;
    source.connect(this.crowdFilter).connect(this.crowdGain).connect(ctx.destination);
    source.start();
    this.crowdSource = source;
  }

  // Swell the crowd bed for a goal, then let it settle back.
  cheer(intensity = 1) {
    if (!this.ensure() || this.muted || !this.crowdGain) return;
    const t = this.ctx.currentTime;
    const gain = this.crowdGain.gain;
    gain.cancelScheduledValues(t);
    gain.setValueAtTime(gain.value, t);
    gain.linearRampToValueAtTime(0.05 + 0.3 * intensity, t + 0.15);
    gain.exponentialRampToValueAtTime(0.05, t + 2.6);
  }

  // Short low thump for a kick or a pass.
  kick(power = 1) {
    if (!this.ensure() || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(55, t + 0.12);
    gain.gain.setValueAtTime(0.5 * power, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  // Two-tone referee whistle: one blast for kickoff, three for full time.
  whistle(blasts = 1) {
    if (!this.ensure() || this.muted) return;
    const ctx = this.ctx;
    for (let b = 0; b < blasts; b++) {
      const start = ctx.currentTime + b * 0.32;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(2350, start);
      osc.frequency.setValueAtTime(2100, start + 0.05);
      osc.frequency.setValueAtTime(2350, start + 0.1);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
      gain.gain.setValueAtTime(0.12, start + 0.2);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.26);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.28);
    }
  }

  // Rising two-note chime when a goal goes in.
  goalChime() {
    if (!this.ensure() || this.muted) return;
    const ctx = this.ctx;
    [523.25, 783.99].forEach((freq, i) => {
      const t = ctx.currentTime + i * 0.14;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.55);
    });
  }
}

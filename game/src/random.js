// Ember Kickoff — seeded randomness (mulberry32).
// The match uses this instead of Math.random so a replay, a screenshot
// and a play-test all see the same bounces, the same crowd and the same
// AI wobble. One generator per concern, each seeded once at match start.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pick a value in [min, max) from a generator.
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

// Pick one entry of an array from a generator.
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

// A small signed wobble, used to keep AI runs from looking robotic.
export function wobble(rng, amount) {
  return (rng() - 0.5) * 2 * amount;
}

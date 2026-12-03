// mulberry32: a tiny seeded generator. The same seed always deals the same field of drivers and
// the same screenshot scenes, which is what makes the staged shots repeatable.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A float in [low, high) from the seeded generator. */
export function range(random, low, high) {
  return low + random() * (high - low);
}

/**
 * Seeded, labelled rolls for the campaign skeleton.
 *
 * utils/rng.js has no seeding ("Seeding is not implemented yet"), and the
 * skeleton must be reproducible from its seed, so the builder carries its own
 * roller. Every roll names what it is for, and each label has its own stream:
 * fixing one entry in an outline, or adding a roll later, never shifts the
 * result of any other roll.
 */

/** FNV-1a string hash with a final avalanche, to a 32-bit integer. */
function hashLabel(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  // Without the avalanche, labels that differ only in the last character give
  // correlated first draws.
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** mulberry32: a small 32-bit generator, floats in [0, 1). */
function stream(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRoller(seed) {
  const rng = (label) => stream(hashLabel(`${seed}|${label}`));
  return {
    /** A fresh random function for this label (the name dealer takes one). */
    rng,
    /** One die with `sides` faces: 1..sides. */
    die: (label, sides) => Math.floor(rng(label)() * sides) + 1,
    /** One element, uniformly. Undefined for an empty list. */
    pick: (label, list) => (list.length ? list[Math.floor(rng(label)() * list.length)] : undefined),
    /** A shuffled copy. */
    shuffle: (label, list) => {
      const next = rng(label);
      const out = [...list];
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
    /** One key of `weights`, in proportion to its weight. */
    weighted: (label, weights) => {
      const entries = Object.entries(weights);
      let left = rng(label)() * entries.reduce((sum, [, w]) => sum + w, 0);
      for (const [key, w] of entries) {
        left -= w;
        if (left < 0) return key;
      }
      return entries[entries.length - 1][0];
    },
  };
}

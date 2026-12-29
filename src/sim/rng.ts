/** Seeded random numbers (mulberry32). The state lives in the world, as `World.rng`. */
export interface RngHolder {
  rng: number;
}

export function seedRng(holder: RngHolder, seed: number): void {
  holder.rng = seed >>> 0;
}

/** The next number in [0, 1). Advances the state. */
export function nextRandom(holder: RngHolder): number {
  holder.rng = (holder.rng + 0x6d2b79f5) >>> 0;
  let x = holder.rng;
  x = Math.imul(x ^ (x >>> 15), x | 1);
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}

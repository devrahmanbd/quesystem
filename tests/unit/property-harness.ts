/**
 * Minimal deterministic property harness (zero new dependencies).
 *
 * Why not fast-check: the committed pnpm lockfile is stale and adding a
 * dependency forces the pending lockfile-refresh decision. This harness
 * covers the core of property-based testing — seeded random generation,
 * invariant checking, reproducible counterexamples — until fast-check
 * lands. It does NOT shrink: a failure reports the seed, the case index,
 * and the failing input as JSON, so the case can be minimized by hand.
 * Do not grow this file into a framework; adopt fast-check instead.
 */

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Gen<T> = (rand: () => number) => T;

export const genInt =
  (min: number, max: number): Gen<number> =>
  (rand) =>
    Math.floor(rand() * (max - min + 1)) + min;

export const genFloat =
  (min: number, max: number): Gen<number> =>
  (rand) =>
    min + rand() * (max - min);

export const genBool: Gen<boolean> = (rand) => rand() < 0.5;

export const genOneOf =
  <T>(values: readonly T[]): Gen<T> =>
  (rand) =>
    values[Math.floor(rand() * values.length)] as T;

export const genOptional =
  <T>(gen: Gen<T>): Gen<T | undefined> =>
  (rand) =>
    rand() < 0.35 ? undefined : gen(rand);

export const genArray =
  <T>(gen: Gen<T>, minLen: number, maxLen: number): Gen<T[]> =>
  (rand) => {
    const len = genInt(minLen, maxLen)(rand);
    return Array.from({ length: len }, () => gen(rand));
  };

/**
 * Run `property` over `cases` generated values from `seed`. On failure,
 * throws with the seed, case index, and failing input so the exact case
 * reproduces by re-running with the same seed.
 */
export function checkProperty<T>(
  name: string,
  gen: Gen<T>,
  cases: number,
  seed: number,
  property: (value: T, index: number) => void,
): void {
  const rand = mulberry32(seed);
  for (let i = 0; i < cases; i++) {
    const value = gen(rand);
    try {
      property(value, i);
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      throw new Error(
        `Property "${name}" failed at case ${i} (seed ${seed}). Failing input: ${JSON.stringify(value)}. Cause: ${detail}`,
      );
    }
  }
}

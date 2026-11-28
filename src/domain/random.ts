/**
 * The source of randomness of the domain logic. It is a parameter, so tests and "the same schedule again" can use a
 * seed, and the application uses real randomness.
 */
export interface Rng {
  /** A whole number between min and max, both included. */
  int(min: number, max: number): number;
  /** A shuffled copy of the list. */
  shuffle<T>(items: readonly T[]): T[];
}

function fromUniform(next: () => number): Rng {
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));

  return {
    int,
    shuffle<T>(items: readonly T[]): T[] {
      const copy = [...items];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = int(0, i);
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }

      return copy;
    },
  };
}

/** A repeatable sequence from a seed (mulberry32). The same seed gives the same numbers. */
export function seededRng(seed: number): Rng {
  let state = seed >>> 0;

  return fromUniform(() => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  });
}

/** Unpredictable numbers from the system, for a real draw. */
export function secureRng(): Rng {
  const buffer = new Uint32Array(1);

  return fromUniform(() => {
    globalThis.crypto.getRandomValues(buffer);

    return buffer[0] / 4294967296;
  });
}

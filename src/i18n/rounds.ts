/** The key in the messages (`rounds.<key>`) of each kind of game. */
export const ROUND_KEYS = { 0: "regular", 99: "wildCard", 5: "eighthfinals", 4: "quarterfinals", 3: "semifinals", 2: "bronze", 1: "final" } as const;
export type RoundKey = (typeof ROUND_KEYS)[keyof typeof ROUND_KEYS];

export const roundKey = (gameType: number): RoundKey | null => (ROUND_KEYS as Record<number, RoundKey>)[gameType] ?? null;

/** The id of a competitor in a tournament. */
export type EntryId = number;

export interface CrossGroupRow {
  id: EntryId;
  /** The place in the group. Rows without one are compared by the other criteria only. */
  position?: number;
  points: number;
  goalDiff: number;
  goalsFor: number;
}

export type CrossGroupCriterion = "points" | "goalDiff" | "goalsFor" | "seed";

/**
 * Orders players who come from different groups (divisions) by the IIHF criteria for the final ranking:
 * 1) the place in the group, 2) points, 3) goal difference, 4) goals scored, 5) the seed (the ranking before the
 * tournament, 1 is the best, entries without a seed come last).
 *
 * @returns A new array from the best to the worst. The rows given are not changed.
 */
export function orderAcrossGroups<T extends CrossGroupRow>(
  rows: readonly T[],
  seeds: ReadonlyMap<EntryId, number> = new Map(),
): T[] {
  const seedOf = (row: T) => seeds.get(row.id) ?? Number.POSITIVE_INFINITY;

  return [...rows].sort(
    (a, b) =>
      (a.position ?? 0) - (b.position ?? 0) ||
      b.points - a.points ||
      b.goalDiff - a.goalDiff ||
      b.goalsFor - a.goalsFor ||
      compare(seedOf(a), seedOf(b)) ||
      a.id - b.id,
  );
}

/**
 * Which criterion separated the player from the others of the same place: the notes of the close page.
 * Null when nobody else had the same place.
 *
 * @param rows All the players who were compared
 */
export function decidingCriterion(row: CrossGroupRow, rows: readonly CrossGroupRow[]): CrossGroupCriterion | null {
  let tied = rows.filter((other) => other.id !== row.id && (other.position ?? 0) === (row.position ?? 0));
  if (tied.length === 0) {
    return null;
  }

  for (const field of ["points", "goalDiff", "goalsFor"] as const) {
    tied = tied.filter((other) => other[field] === row[field]);
    if (tied.length === 0) {
      return field;
    }
  }

  return "seed";
}

/** Like a - b, but safe with Infinity (Infinity - Infinity is NaN). */
function compare(a: number, b: number): number {
  return a === b ? 0 : a < b ? -1 : 1;
}

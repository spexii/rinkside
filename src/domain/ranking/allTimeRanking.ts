import type { EntryId } from "../tiebreak/crossGroupOrder";

/**
 * The settings of the all-time ranking.
 *
 * - `weights`: how much the points of the latest official tournaments count, the newest first. Their number is also the
 *   number of tournaments the ranking looks at (the ranking window).
 * - `compensationPoints`: the points of a player who missed a tournament but is still active.
 */
export interface RankingConfig {
  weights: readonly number[];
  compensationPoints: number;
}

/** The settings of the source application: the last four tournaments count 100%, 75%, 50% and 25%. */
export const DEFAULT_RANKING_CONFIG: RankingConfig = {
  weights: [1, 0.75, 0.5, 0.25],
  compensationPoints: 600,
};

/** A closed official tournament with the ranking points it gave. */
export interface RankedTournament {
  id: number;
  startDate: Date;
  results: ReadonlyArray<{ entry: EntryId; points: number }>;
}

export interface RankingRow {
  id: EntryId;
  /** 1 is the best. */
  rank: number;
  totalPoints: number;
  /** The weighted points from each tournament of the window, the newest first. */
  points: Array<{ tournament: number; points: number }>;
  /** False for entries without any ranking points: they follow the ranked ones. */
  ranked: boolean;
}

export interface RankingOptions {
  /**
   * Only these entries are listed, and the ones without ranking points follow the others as unranked, in the order they
   * are given here.
   */
  include?: readonly EntryId[];
  config?: RankingConfig;
}

/** Newest first: the later start date, then the later id. */
function newestFirst(a: RankedTournament, b: RankedTournament): number {
  return b.startDate.getTime() - a.startDate.getTime() || b.id - a.id;
}

/**
 * The tournaments played before the given one: an earlier start date, or the same date and an earlier id. For the
 * ranking as it was when the tournament started, which does not include the tournament or anything after it.
 */
export function tournamentsBefore<T extends { id: number; startDate: Date }>(
  tournaments: readonly T[],
  target: { id: number; startDate: Date },
): T[] {
  return tournaments.filter(
    (t) =>
      t.startDate.getTime() < target.startDate.getTime() ||
      (t.startDate.getTime() === target.startDate.getTime() && t.id < target.id),
  );
}

/**
 * The all-time ranking of the entries: the points of the last tournaments of the window, each multiplied by its weight
 * (the newest with the biggest), added up. Entries with equal totals are ordered by the points of the newest
 * tournament, then by id. Every entry that has ever got ranking points in the given tournaments is listed, also the
 * ones whose points are all older than the window (with a total of 0).
 *
 * @param tournaments The closed official tournaments to rank from. Pass only the ones before a tournament for the
 *   ranking as it was when that tournament started, see `tournamentsBefore`.
 */
export function rankEntries(tournaments: readonly RankedTournament[], options: RankingOptions = {}): RankingRow[] {
  const config = options.config ?? DEFAULT_RANKING_CONFIG;
  const window = [...tournaments].sort(newestFirst).slice(0, config.weights.length);

  const everRanked = new Set<EntryId>();
  for (const tournament of tournaments) {
    for (const result of tournament.results) {
      everRanked.add(result.entry);
    }
  }

  const listed = options.include
    ? [...everRanked].filter((id) => options.include!.includes(id))
    : [...everRanked];
  listed.sort((a, b) => a - b);

  const rows = listed.map((id) => ({
    id,
    totalPoints: 0,
    points: window.map((tournament) => ({ tournament: tournament.id, points: 0 })),
    ranked: true,
    rank: 0,
  }));
  const byId = new Map(rows.map((row) => [row.id, row]));

  window.forEach((tournament, index) => {
    for (const result of tournament.results) {
      const row = byId.get(result.entry);
      if (row) {
        const weighted = result.points * config.weights[index];
        row.points[index].points += weighted;
        row.totalPoints += weighted;
      }
    }
  });

  rows.sort(
    (a, b) => b.totalPoints - a.totalPoints || (b.points[0]?.points ?? 0) - (a.points[0]?.points ?? 0),
  );
  rows.forEach((row, index) => (row.rank = index + 1));

  // The entries without a ranking are last, in the order they were given
  const unranked = (options.include ?? [])
    .filter((id) => !everRanked.has(id))
    .map((id, index) => ({ id, rank: rows.length + index + 1, totalPoints: 0, points: [], ranked: false }));

  return [...rows, ...unranked];
}

/**
 * The seed of every entry when a tournament starts: the place in the ranking as it was before the tournament, for the
 * entries that were ranked. The entries that are new follow in the order they registered in. Used as the last
 * tie-break and for the pick order.
 *
 * @param rankingBefore The ranking before the tournament, see `rankEntries` and `tournamentsBefore`
 * @param registered The entries of the tournament in the order they registered in
 * @returns The seed by entry, 1 is the best
 */
export function entrySeeds(rankingBefore: readonly RankingRow[], registered: readonly EntryId[]): Map<EntryId, number> {
  const seeds = new Map<EntryId, number>();
  let position = 1;

  for (const row of rankingBefore) {
    if (row.ranked) {
      seeds.set(row.id, position++);
    }
  }

  for (const id of registered) {
    if (!seeds.has(id)) {
      seeds.set(id, position++);
    }
  }

  return seeds;
}

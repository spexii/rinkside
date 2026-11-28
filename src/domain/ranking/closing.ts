import type { EntryId } from "../tiebreak/crossGroupOrder";

/** The points of each final place: place 1 gets N points, place 2 gets M and so on. */
export type PointsByPlace = ReadonlyMap<number, number> | Readonly<Record<number, number>>;

export interface FinalPlace {
  entry: EntryId;
  /** The final place, 1 is the winner. */
  rank: number;
  /** The entry missed the tournament and gets compensation points. */
  compensation?: boolean;
  disqualified?: boolean;
}

export interface AwardedPoints {
  entry: EntryId;
  rank: number;
  points: number;
}

function pointsOf(table: PointsByPlace, rank: number): number {
  return (table instanceof Map ? table.get(rank) : (table as Record<number, number>)[rank]) ?? 0;
}

/**
 * The ranking points of a closing tournament. An entry that missed the tournament gets the compensation points, a
 * disqualified one gets nothing, and the others the points of their place.
 */
export function awardRankingPoints(
  places: readonly FinalPlace[],
  pointsByPlace: PointsByPlace,
  compensationPoints: number,
): AwardedPoints[] {
  return places.map(({ entry, rank, compensation, disqualified }) => ({
    entry,
    rank,
    points: compensation ? compensationPoints : disqualified ? 0 : pointsOf(pointsByPlace, rank),
  }));
}

/**
 * The leading goal scorers of the regular season: the entries with the most goals. Everybody with the same most goals
 * is a leading scorer. Pass only the games that count (not voided, no walkovers) of the regular season.
 *
 * @returns The leading scorers in the order they first appear in the games. Empty without games.
 */
export function topScorers(games: ReadonlyArray<{ home: EntryId; away: EntryId; homeScore: number; awayScore: number }>): EntryId[] {
  const goals = new Map<EntryId, number>();
  for (const game of games) {
    goals.set(game.home, (goals.get(game.home) ?? 0) + game.homeScore);
    goals.set(game.away, (goals.get(game.away) ?? 0) + game.awayScore);
  }

  if (goals.size === 0) {
    return [];
  }

  const most = Math.max(...goals.values());

  return [...goals].filter(([, amount]) => amount === most).map(([entry]) => entry);
}

export interface Trophies {
  gold: EntryId | null;
  silver: EntryId | null;
  bronze: EntryId | null;
  mostGoals: EntryId[];
}

/** The trophies of a tournament: the medals of the places 1 to 3 and the top scorers. */
export function trophiesOf(
  places: readonly FinalPlace[],
  games: Parameters<typeof topScorers>[0],
): Trophies {
  const at = (rank: number) => places.find((place) => place.rank === rank)?.entry ?? null;

  return { gold: at(1), silver: at(2), bronze: at(3), mostGoals: topScorers(games) };
}

import { gamePoints, THREE_TWO_ONE_ZERO, WinType, type PointsSystem } from "../scoring/points";
import { breakTies, type TieBreakReason } from "../tiebreak/tieBreaker";
import type { EntryId } from "../tiebreak/crossGroupOrder";

/** A game of the regular season of a division, or of a group. */
export interface StandingsGame {
  id?: number;
  home: EntryId;
  away: EntryId;
  homeScore: number;
  awayScore: number;
  winType: WinType;
  /** The result is final. A game that was only scheduled is not counted. */
  played: boolean;
  /** Left out of everything, for example the games of a disqualified entry before the playoffs. */
  voided?: boolean;
}

export interface StandingsEntry {
  id: EntryId;
  disqualified?: boolean;
}

export interface DivisionTableOptions {
  /** The points of a win and a loss. 3-2-1-0 by default. */
  pointsSystem?: PointsSystem;
  /** The place of the entry when entering the tournament, 1 is the best. The last tie-break. */
  seeds?: ReadonlyMap<EntryId, number>;
  /**
   * Compare the disqualified entries like the others. Only a bracket that is drawn already needs the place a
   * disqualified entry had. Otherwise they are last, whatever their points are.
   */
  keepDisqualified?: boolean;
}

export interface TableRow {
  id: EntryId;
  /** 1 is the best. */
  place: number;
  games: number;
  wins: number;
  /** Wins in overtime or a shootout. */
  overtimeWins: number;
  /** Losses in overtime or a shootout. */
  overtimeLosses: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
  disqualified: boolean;
  /** How the place was decided when the entry had even points with someone, otherwise null. */
  reason: TieBreakReason | null;
  /** False when the place of the entry could not be decided and the order of the entries was kept. */
  solved: boolean;
}

type Counts = Omit<TableRow, "place" | "reason" | "solved">;

/**
 * The table of a division (or of a group): the regular season results of the entries ordered by points, with the
 * ties broken by the IIHF rules, see `breakTies`.
 *
 * Only games between the given entries count, so the same function makes the table of a division and the table of
 * a middle group, where the games the group's entries have played already are included. Games that were not played,
 * voided games and walkovers are left out. The points come from the result and the points system.
 *
 * @param entries The entries of the group, in a fixed order (used for ties nothing else can break)
 */
export function divisionTable(
  entries: readonly StandingsEntry[],
  games: readonly StandingsGame[],
  options: DivisionTableOptions = {},
): TableRow[] {
  const system = options.pointsSystem ?? THREE_TWO_ONE_ZERO;
  const counts = new Map<EntryId, Counts>(entries.map((entry) => [entry.id, emptyCounts(entry)]));

  const tieBreakGames = [];
  for (const game of games) {
    if (!counts.has(game.home) || !counts.has(game.away) || !isCounted(game)) {
      continue;
    }

    const points = gamePoints(game.homeScore, game.awayScore, game.winType, system);
    addResult(counts.get(game.home)!, game.homeScore, game.awayScore, points.home, game.winType);
    addResult(counts.get(game.away)!, game.awayScore, game.homeScore, points.away, game.winType);
    tieBreakGames.push({
      home: game.home,
      away: game.away,
      homeScore: game.homeScore,
      awayScore: game.awayScore,
      homePoints: points.home,
      awayPoints: points.away,
    });
  }

  // A disqualified entry is not compared with anybody and is last, unless it is asked to keep its place
  const all = entries.map((entry) => counts.get(entry.id)!);
  const compared = options.keepDisqualified ? all : all.filter((row) => !row.disqualified);
  const apart = options.keepDisqualified ? [] : all.filter((row) => row.disqualified);

  // Stable: entries with the same points stay in the order they were given
  const byPoints = [...compared].sort((a, b) => b.points - a.points);
  const broken = breakTies(byPoints, tieBreakGames, options.seeds);

  return [
    ...broken,
    ...apart.map((row) => ({ ...row, reason: null, solved: true })),
  ].map((row, index) => ({ ...row, place: index + 1 }));
}

function isCounted(game: StandingsGame): boolean {
  return game.played && !game.voided && game.winType !== WinType.Walkover;
}

function emptyCounts(entry: StandingsEntry): Counts {
  return {
    id: entry.id,
    games: 0,
    wins: 0,
    overtimeWins: 0,
    overtimeLosses: 0,
    losses: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    goalDiff: 0,
    points: 0,
    disqualified: entry.disqualified === true,
  };
}

function addResult(
  counts: Counts,
  scored: number,
  conceded: number,
  points: number,
  winType: WinType,
): void {
  const won = scored > conceded;
  const late = winType === WinType.Overtime || winType === WinType.Shootout;

  counts.games += 1;
  counts.points += points;
  counts.goalsFor += scored;
  counts.goalsAgainst += conceded;
  counts.goalDiff = counts.goalsFor - counts.goalsAgainst;

  if (won && late) {
    counts.overtimeWins += 1;
  } else if (won) {
    counts.wins += 1;
  } else if (late) {
    counts.overtimeLosses += 1;
  } else {
    counts.losses += 1;
  }
}

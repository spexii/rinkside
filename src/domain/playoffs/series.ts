import type { EntryId } from "../tiebreak/crossGroupOrder";
import type { BestOf, GameType } from "./gameType";

/** A playoff game as the playoff logic needs it. */
export interface PlayoffGame {
  id?: number;
  gameType: GameType;
  home: EntryId;
  away: EntryId;
  homeScore: number;
  awayScore: number;
  /** The result is final. */
  closed: boolean;
}

/**
 * The result of a playoff series, a round of one or more games between two entries. The winner is null while the
 * series is open.
 */
export interface PlayoffSeries {
  first: EntryId;
  second: EntryId;
  winner: EntryId | null;
}

/** How many wins decide a series of the length: 1 for best of 1, 2 for best of 3, 4 for best of 7. */
export function winsNeeded(bestOf: number | null | undefined): number {
  return Math.floor(Math.max(1, bestOf ?? 1) / 2) + 1;
}

/**
 * The series of a list of games (the games of one round), in the order they first appear. A series is all the games
 * between the same two entries. It is decided when one of them has won the majority of the games of the length.
 * Only closed games with a winner count.
 */
export function decideSeries(games: readonly PlayoffGame[], bestOf: number | null | undefined): PlayoffSeries[] {
  const needed = winsNeeded(bestOf);
  const series = new Map<string, { first: EntryId; second: EntryId; wins: Map<EntryId, number> }>();

  for (const game of games) {
    const key = pairKey(game.home, game.away);
    if (!series.has(key)) {
      series.set(key, {
        first: game.home,
        second: game.away,
        wins: new Map([[game.home, 0], [game.away, 0]]),
      });
    }

    if (game.closed && game.homeScore !== game.awayScore) {
      const winner = game.homeScore > game.awayScore ? game.home : game.away;
      const wins = series.get(key)!.wins;
      wins.set(winner, wins.get(winner)! + 1);
    }
  }

  return [...series.values()].map(({ first, second, wins }) => {
    const mostWins = Math.max(...wins.values());
    const leader = [...wins].find(([, count]) => count === mostWins)![0];

    return { first, second, winner: mostWins >= needed ? leader : null };
  });
}

/** The winners of the series of a round in the order of the series, or null while some series is open. */
export function seriesWinners(games: readonly PlayoffGame[], bestOf: number | null | undefined): EntryId[] | null {
  const winners: EntryId[] = [];
  for (const series of decideSeries(games, bestOf)) {
    if (series.winner === null) {
      return null;
    }
    winners.push(series.winner);
  }

  return winners;
}

/**
 * The ids of the games that were not played in a series that already has a winner: a best of 3 series won 2-0 does
 * not need its third game. A game counts as not played when it is open and 0-0.
 *
 * @param games The playoff games, with their `id`
 */
export function unneededGames(games: readonly PlayoffGame[], bestOf: BestOf): number[] {
  const byType = new Map<GameType, PlayoffGame[]>();
  for (const game of games) {
    byType.set(game.gameType, [...(byType.get(game.gameType) ?? []), game]);
  }

  const ids: number[] = [];
  for (const [type, typeGames] of byType) {
    const bySeries = new Map<string, PlayoffGame[]>();
    for (const game of typeGames) {
      const key = pairKey(game.home, game.away);
      bySeries.set(key, [...(bySeries.get(key) ?? []), game]);
    }

    for (const seriesGames of bySeries.values()) {
      if (seriesWinners(seriesGames, bestOf[type]) === null) {
        continue;
      }
      for (const game of seriesGames) {
        if (!game.closed && game.homeScore === 0 && game.awayScore === 0 && game.id !== undefined) {
          ids.push(game.id);
        }
      }
    }
  }

  return ids;
}

function pairKey(a: EntryId, b: EntryId): string {
  return `${Math.min(a, b)}-${Math.max(a, b)}`;
}

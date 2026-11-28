import type { EntryId } from "./crossGroupOrder";

/**
 * A game between two entries of the group. A game counts only when it has been played, which is when any points
 * were given.
 */
export interface TieBreakGame {
  home: EntryId;
  away: EntryId;
  homeScore: number;
  awayScore: number;
  homePoints: number;
  awayPoints: number;
}

/** A row of the standings. Other fields are allowed and kept. */
export interface TieBreakRow {
  id: EntryId;
  points: number;
}

/**
 * How the place of an entry that had even points was decided. The text is for the interface to write, in the
 * language of the user.
 *
 * - `mutual-games`: between two entries the games between them decide, whichever step left them. Both get the
 *   same reason. With one game the score is in goals, with several in points.
 * - `criterion`: steps 1 to 3 of the mini-group, from the games between the tied entries only.
 * - `outside-player`: step 4 or 5, the games against the nearest, or the second nearest, entry outside.
 * - `seed`: step 6, the ranking before the tournament.
 * - `unsolved`: nothing separated them, the table order stays.
 */
export type TieBreakReason =
  | { type: "mutual-games"; winner: EntryId; loser: EntryId; games: number; score: { winner: number; loser: number } }
  | { type: "criterion"; step: 1 | 2 | 3; criterion: Criterion }
  | { type: "outside-player"; step: 4 | 5 }
  | { type: "seed" }
  | { type: "unsolved" };

export type TieBrokenRow<T extends TieBreakRow> = T & {
  /** Null when the entry did not have to be separated from anybody. */
  reason: TieBreakReason | null;
  /** False when the place could not be decided and the table order was kept. */
  solved: boolean;
};

type Criterion = "points" | "goalDiff" | "goalsFor";

const CRITERIA: readonly Criterion[] = ["points", "goalDiff", "goalsFor"];

interface Stats {
  points: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
}

interface Resolved {
  id: EntryId;
  reason: TieBreakReason | null;
  solved: boolean;
}

/**
 * Orders the entries of a group who have even points, by the IIHF rules. Two tied entries are ordered by their
 * mutual game. Three or more form a mini-group where only the games between them count:
 * 1) points, 2) goal difference, 3) goals scored. When only two are left after any step, their mutual game
 * decides. When a step separates some of the entries, the ones still tied form a new mini-group and start again.
 * If three or more are still tied after all three steps, the games against the closest best placed entry outside
 * them are added (4) and then against the next one (5), and steps 1 to 3 are applied again. The last step (6) is the
 * seed, the ranking before the tournament.
 *
 * The games against outside entries are only added when all the games between the tied entries have been played:
 * while some are missing the result of 4 and 5 would be by chance (everybody has met different outside entries),
 * so the seed decides instead.
 *
 * It works for any group: a division, a middle group, or entries compared across groups.
 *
 * @param standings The rows in the table order, best first, sorted by points. Other fields are kept.
 * @param games The games of the group
 * @param seeds The place of the entry when entering the tournament, 1 is the best
 * @returns The rows in the final order
 */
export function breakTies<T extends TieBreakRow>(
  standings: readonly T[],
  games: Iterable<TieBreakGame>,
  seeds: ReadonlyMap<EntryId, number> = new Map(),
): TieBrokenRow<T>[] {
  const resolver = new Resolver(
    standings.map((row) => row.id),
    games,
    seeds,
  );

  const rows = new Map(standings.map((row) => [row.id, row]));
  const byPoints = new Map<number, EntryId[]>();
  for (const row of standings) {
    const group = byPoints.get(row.points) ?? [];
    group.push(row.id);
    byPoints.set(row.points, group);
  }

  const ordered: TieBrokenRow<T>[] = [];
  for (const group of byPoints.values()) {
    if (group.length === 1) {
      ordered.push({ ...rows.get(group[0])!, reason: null, solved: true });
      continue;
    }

    for (const { id, reason, solved } of resolver.resolveSubGroup(group, 0)) {
      ordered.push({ ...rows.get(id)!, reason, solved });
    }
  }

  return ordered;
}

class Resolver {
  /** The played games by the pair of entries */
  private readonly games = new Map<string, TieBreakGame[]>();

  constructor(
    private readonly tableOrder: readonly EntryId[],
    games: Iterable<TieBreakGame>,
    private readonly seeds: ReadonlyMap<EntryId, number>,
  ) {
    for (const game of games) {
      if (game.homePoints + game.awayPoints <= 0) {
        continue;
      }
      const key = pairKey(game.home, game.away);
      this.games.set(key, [...(this.games.get(key) ?? []), game]);
    }
  }

  /**
   * A sub-group of the entries who are still tied. Round 0 counts only the games between them, round 1 adds their
   * games against the closest best placed entry outside the sub-group and round 2 against the next one. When a round
   * separates some of the entries, the ones still tied start again from round 0 as a new sub-group, as the IIHF
   * process is repeated until two or none remain tied.
   *
   * @param set Entries who are still tied, in the table order
   */
  resolveSubGroup(set: readonly EntryId[], round: number): Resolved[] {
    if (set.length === 1) {
      return [{ id: set[0], reason: null, solved: true }];
    }

    // Between two the mutual game decides, whichever step left them
    if (set.length === 2) {
      const decided = this.mutualGame(set[0], set[1]);
      if (decided !== null) {
        const reason: TieBreakReason = { type: "mutual-games", ...decided };

        return [
          { id: decided.winner, reason, solved: true },
          { id: decided.loser, reason, solved: true },
        ];
      }
    }

    // The outside games are only added to a complete set of mutual games, otherwise straight to the seed
    if (round > 2 || (round > 0 && !this.mutualGamesPlayed(set))) {
      return this.resolveBySeed(set);
    }

    const extra = round === 0 ? [] : this.outsideEntries(set).slice(round - 1, round);
    const stats = this.stats(set, extra);

    for (const [index, criterion] of CRITERIA.entries()) {
      // Split by the value, the best first. Equal entries keep the table order.
      const groups = new Map<number, EntryId[]>();
      for (const id of set) {
        const value = stats.get(id)![criterion];
        groups.set(value, [...(groups.get(value) ?? []), id]);
      }

      if (groups.size === 1) {
        continue;
      }

      const result: Resolved[] = [];
      for (const [, group] of [...groups].sort(([a], [b]) => b - a)) {
        if (group.length === 1) {
          result.push({ id: group[0], reason: this.reason(index, criterion, round), solved: true });
        } else {
          // Some were separated: the ones still tied are a new sub-group
          result.push(...this.resolveSubGroup(group, 0));
        }
      }

      return result;
    }

    // Nothing separated them with this round
    return this.resolveSubGroup(set, round + 1);
  }

  private reason(index: number, criterion: Criterion, round: number): TieBreakReason {
    if (round > 0) {
      return { type: "outside-player", step: round === 1 ? 4 : 5 };
    }

    return { type: "criterion", step: (index + 1) as 1 | 2 | 3, criterion };
  }

  /** Whether every pair of the entries has played at least once. */
  private mutualGamesPlayed(set: readonly EntryId[]): boolean {
    return set.every((a, i) => set.slice(i + 1).every((b) => this.games.has(pairKey(a, b))));
  }

  /**
   * The entries outside the sub-group, the closest in the table first. The ones above the sub-group come before the
   * ones below at the same distance, and the ones between the sub-group entries come first.
   */
  private outsideEntries(set: readonly EntryId[]): EntryId[] {
    const positions = set.map((id) => this.tableOrder.indexOf(id));
    const first = Math.min(...positions);
    const last = Math.max(...positions);

    const outside: Array<{ id: EntryId; key: [number, number, number] }> = [];
    this.tableOrder.forEach((id, position) => {
      if (set.includes(id)) {
        return;
      }

      if (position < first) {
        outside.push({ id, key: [first - position, 0, position] });
      } else if (position > last) {
        outside.push({ id, key: [position - last, 1, position] });
      } else {
        outside.push({ id, key: [0, 0, position] });
      }
    });

    outside.sort((a, b) => a.key[0] - b.key[0] || a.key[1] - b.key[1] || a.key[2] - b.key[2]);

    return outside.map((entry) => entry.id);
  }

  /** The last step: the place when entering the tournament. */
  private resolveBySeed(set: readonly EntryId[]): Resolved[] {
    const seeded = set.flatMap((id) => (this.seeds.has(id) ? [{ id, seed: this.seeds.get(id)! }] : []));

    // Only a seed for every entry, all different, settles it. Otherwise the table order stays.
    if (seeded.length === set.length && new Set(seeded.map((entry) => entry.seed)).size === set.length) {
      return seeded
        .sort((a, b) => a.seed - b.seed)
        .map(({ id }) => ({ id, reason: { type: "seed" }, solved: true }));
    }

    return set.map((id) => ({ id, reason: { type: "unsolved" }, solved: false }));
  }

  /** The stats of the tied entries from the games between them, and from their games against the extra entries. */
  private stats(set: readonly EntryId[], extra: readonly EntryId[]): Map<EntryId, Stats> {
    const stats = new Map<EntryId, Stats>(set.map((id) => [id, emptyStats()]));
    const counted = new Set<string>();

    for (const a of set) {
      for (const b of [...set, ...extra]) {
        const key = pairKey(a, b);
        if (a === b || counted.has(key)) {
          continue;
        }
        counted.add(key);

        for (const game of this.games.get(key) ?? []) {
          addGame(stats, game);
        }
      }
    }

    return stats;
  }

  /** The winner and the loser of the games between two entries, or null when they have not played or are even. */
  private mutualGame(a: EntryId, b: EntryId) {
    const stats = new Map<EntryId, Stats>([[a, emptyStats()], [b, emptyStats()]]);
    const games = this.games.get(pairKey(a, b)) ?? [];
    for (const game of games) {
      addGame(stats, game);
    }

    const sa = stats.get(a)!;
    const sb = stats.get(b)!;
    if (sa.points === sb.points) {
      return null;
    }

    const [winner, loser] = sa.points > sb.points ? [a, b] : [b, a];
    const single = games.length === 1;

    // The score of one game is in goals, of several in points
    return {
      winner,
      loser,
      games: games.length,
      score: {
        winner: single ? stats.get(winner)!.goalsFor : stats.get(winner)!.points,
        loser: single ? stats.get(loser)!.goalsFor : stats.get(loser)!.points,
      },
    };
  }
}

function emptyStats(): Stats {
  return { points: 0, goalsFor: 0, goalsAgainst: 0, goalDiff: 0 };
}

/** Adds a game to the stats of the entries that are in them. */
function addGame(stats: Map<EntryId, Stats>, game: TieBreakGame): void {
  const sides: Array<[EntryId, number, number, number]> = [
    [game.home, game.homePoints, game.homeScore, game.awayScore],
    [game.away, game.awayPoints, game.awayScore, game.homeScore],
  ];

  for (const [id, points, goalsFor, goalsAgainst] of sides) {
    const entry = stats.get(id);
    if (!entry) {
      continue;
    }
    entry.points += points;
    entry.goalsFor += goalsFor;
    entry.goalsAgainst += goalsAgainst;
    entry.goalDiff = entry.goalsFor - entry.goalsAgainst;
  }
}

function pairKey(a: EntryId, b: EntryId): string {
  return `${Math.min(a, b)}-${Math.max(a, b)}`;
}

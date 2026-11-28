import type { Rng } from "../random";
import { HomeAwayAssignment } from "./homeAwayAssignment";
import { totalFairness } from "./homeAwayFairness";

/** How many cycles of games the search for an even split tries for every player of the division. */
const TRIES_PER_PLAYER = 500;

export interface PlannedGroup {
  /** The ranks of the three players, 1 is the best: 1-3, 4-6 and so on. */
  ranks: [number, number, number];
  /** False when the group did not fit the quotas, its games were decided like all the others. */
  pinned: boolean;
  /** The ranks in the order of who hosts whom: the first hosts the second, the second the third, the third the first. */
  cycle: [number, number, number] | null;
}

export interface ScheduledGame<T> {
  home: T;
  away: T;
  /** The round of the circle method, where everybody plays once. */
  round: number;
  /** The index of the group of three the game belongs to, null if it was decided by the quotas alone. */
  group: number | null;
}

export interface RoundRobinPlan<T> {
  /** The home games of each player by rank, quota[0] is the best. */
  quota: number[];
  groups: PlannedGroup[];
  /** The fairness total, lower is better, and the same before the games outside the groups were improved. */
  score: number;
  scoreBefore: number;
  /** In the order they are played. */
  games: ScheduledGame<T>[];
}

/**
 * The number of home games the player of the given rank (0 is the best) gets in a single round robin. With an odd
 * number of games per player the better ranked half gets the extra home game.
 */
export function homeQuota(size: number, rank: number): number {
  const games = size - 1;
  const bestHalf = Math.floor((size + 1) / 2);

  return rank < bestHalf ? Math.floor((games + 1) / 2) : Math.floor(games / 2);
}

/**
 * The games of a single round robin division: everybody plays everybody once.
 *
 * Who is home. The home games are divided so that each player gets as even a split as possible. With an odd number of
 * games per player (an even number of players) the better ranked half gets the extra home game. Players of a similar
 * rank are put in groups of three, ranks 1-3, 4-6 and so on, that play each other in a cycle, so that each of the
 * three gets one home and one away game against opponents of about their own strength. A group that cannot be fitted
 * in with the home game quotas is skipped. The rest of the games are then turned around, without touching the groups
 * or changing anybody's number of home games, until the home and away games are as even as can be found among the
 * opponents of a similar rank, see `playerFairness`.
 *
 * The order. The games are laid out in rounds with the circle method: in each round everybody plays once (one player
 * sits out if the number of players is odd), so nobody has played much more than the others at any point. Inside a
 * round the games with the longest breaks for both players go first. With six players or more nobody plays two games
 * in a row, with fewer players it can't be avoided.
 *
 * @param ids The players of the division, the best ranked first
 * @throws RangeError when a player is in the list twice
 */
export function planRoundRobin<T>(ids: readonly T[], rng: Rng): RoundRobinPlan<T> {
  const size = ids.length;
  if (size !== new Set(ids).size) {
    throw new RangeError("A player can be in a division only once");
  }
  if (size < 2) {
    return { quota: [], groups: [], score: 0, scoreBefore: 0, games: [] };
  }

  const { assignment, groups, scoreBefore } = assignHomeAway(size, rng);

  const groupOfGame = new Map<string, number>();
  groups.forEach((group, index) => {
    if (group.pinned) {
      for (const [x, y] of [[0, 1], [1, 2], [0, 2]]) {
        groupOfGame.set(pairKey(group.ranks[x] - 1, group.ranks[y] - 1), index);
      }
    }
  });

  const games: ScheduledGame<T>[] = order(rounds(size, rng)).map(([a, b, round]) => ({
    home: assignment.isHome(a, b) ? ids[a] : ids[b],
    away: assignment.isHome(a, b) ? ids[b] : ids[a],
    round,
    group: groupOfGame.get(pairKey(a, b)) ?? null,
  }));

  return {
    quota: Array.from({ length: size }, (_, rank) => homeQuota(size, rank)),
    groups: groups.map((group) => ({
      ...group,
      cycle: group.pinned ? cycleOf(group.ranks, assignment) : null,
    })),
    score: totalFairness(assignment),
    scoreBefore,
    games,
  };
}

/** The games of the single round robin in the order they are played. */
export function scheduleRoundRobin<T>(ids: readonly T[], rng: Rng): Array<{ home: T; away: T }> {
  return planRoundRobin(ids, rng).games.map(({ home, away }) => ({ home, away }));
}

/**
 * The games of a double (or longer) round robin: the whole schedule is played again, with home and away swapped in
 * every second cycle, so the second cycle gives each player the home games that were away games in the first. Every
 * game gets the number of its cycle (1 is the first), which is the round of the game in the tournament. The `round`
 * of the circle method and the group of a game are kept as they were.
 *
 * @param games The games of one cycle
 * @param cycles How many times everybody plays everybody
 */
export function repeatCycles<T>(
  games: ReadonlyArray<ScheduledGame<T>>,
  cycles: number,
): Array<ScheduledGame<T> & { cycle: number }> {
  if (games.length === 0) {
    return [];
  }

  const all: Array<ScheduledGame<T> & { cycle: number }> = [];
  for (let cycle = 0; cycle < Math.max(1, cycles); cycle++) {
    for (const game of games) {
      const swap = cycle % 2 === 1;
      all.push({
        home: swap ? game.away : game.home,
        away: swap ? game.home : game.away,
        round: game.round,
        group: game.group,
        cycle: cycle + 1,
      });
    }
  }

  return all;
}

function cycleOf(ranks: [number, number, number], assignment: HomeAwayAssignment): [number, number, number] {
  const [a, b, c] = ranks;

  return assignment.isHome(a - 1, b - 1) ? [a, b, c] : [a, c, b];
}

function assignHomeAway(size: number, rng: Rng) {
  const quota = Array.from({ length: size }, (_, rank) => homeQuota(size, rank));

  let assignment = new HomeAwayAssignment(size, quota);
  assignment.randomize(rng);
  if (!assignment.repair()) {
    throw new Error("The home games could not be divided, which is not possible for a round robin");
  }

  // The most important groups: ranks 1-3, 4-6, 7-9...
  const groups: Array<Omit<PlannedGroup, "cycle">> = [];
  for (let first = 0; first + 2 < size; first += 3) {
    const fitted = assignment.withCycle(first, first + 1, first + 2);
    assignment = fitted ?? assignment;
    groups.push({ ranks: [first + 1, first + 2, first + 3], pinned: fitted !== null });
  }

  const scoreBefore = totalFairness(assignment);
  assignment.improve(rng, TRIES_PER_PLAYER * size);

  if (!assignment.isBalanced()) {
    throw new Error("The home games were not divided according to the quotas");
  }

  return { assignment, groups, scoreBefore };
}

/** The games by rounds, with the circle method: [a, b] are the ranks of the players. */
function rounds(size: number, rng: Rng): Array<Array<[number, number]>> {
  // The slots of the players are drawn so that the rounds don't follow the ranking
  let slots: Array<number | null> = rng.shuffle(Array.from({ length: size }, (_, i) => i));
  if (size % 2 === 1) {
    slots.push(null);
  }
  const count = slots.length;

  const all: Array<Array<[number, number]>> = [];
  for (let r = 0; r < count - 1; r++) {
    const round: Array<[number, number]> = [];
    for (let i = 0; i < count / 2; i++) {
      const a = slots[i];
      const b = slots[count - 1 - i];
      if (a !== null && b !== null) {
        round.push([a, b]);
      }
    }
    all.push(round);

    // The first slot stays, the others move one step
    slots = [slots[0], slots[count - 1], ...slots.slice(1, count - 1)];
  }

  return rng.shuffle(all);
}

/**
 * Puts the games of the rounds in order, round by round, so that the players have as long breaks as possible: of the
 * games left in the round, the one whose player with the shorter break has the longest break goes next.
 *
 * @returns The players of the games and the number of the round
 */
function order(all: ReadonlyArray<ReadonlyArray<[number, number]>>): Array<[number, number, number]> {
  const lastPlayed = new Map<number, number>();
  const ordered: Array<[number, number, number]> = [];

  all.forEach((roundGames, roundIndex) => {
    const round = [...roundGames];
    while (round.length > 0) {
      const position = ordered.length;
      let best = 0;
      let bestScore: [number, number] | null = null;
      round.forEach(([a, b], index) => {
        // A player who has not played yet has had the longest break
        const breakA = lastPlayed.has(a) ? position - lastPlayed.get(a)! : Infinity;
        const breakB = lastPlayed.has(b) ? position - lastPlayed.get(b)! : Infinity;
        const score: [number, number] = [Math.min(breakA, breakB), Math.max(breakA, breakB)];
        if (bestScore === null || score[0] > bestScore[0] || (score[0] === bestScore[0] && score[1] > bestScore[1])) {
          best = index;
          bestScore = score;
        }
      });

      const [a, b] = round[best];
      lastPlayed.set(a, position);
      lastPlayed.set(b, position);
      ordered.push([a, b, roundIndex + 1]);
      round.splice(best, 1);
    }
  });

  return ordered;
}

function pairKey(a: number, b: number): string {
  return `${Math.min(a, b)}-${Math.max(a, b)}`;
}

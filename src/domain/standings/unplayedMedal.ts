import { decidingCriterion, orderAcrossGroups, type CrossGroupCriterion, type EntryId } from "../tiebreak/crossGroupOrder";
import { breakTies, type TieBreakGame } from "../tiebreak/tieBreaker";
import type { TableRow } from "./divisionTable";

/**
 * How the order of two entries was decided when the game that should have decided it was not played, for the
 * interface to write in the language of the user.
 *
 * - `mutual-games`: their games in the regular season. With one game the score is in goals, with several in points.
 * - `mutual-criterion`: their games had even points, so the goal difference or the goals scored in them decided.
 * - `season`: they did not meet (or were even): the whole regular season by the IIHF criteria, as for places
 *   compared across divisions.
 * - `chosen`: a moderator chose, with an optional reason.
 * - `undecided`: nobody chose yet. Only in a preview, closing needs a decision.
 */
export type UnplayedHow =
  | { type: "mutual-games"; games: number; score: { winner: number; loser: number } }
  | { type: "mutual-criterion"; criterion: "goalDiff" | "goalsFor" }
  | { type: "season"; criterion: CrossGroupCriterion }
  | { type: "chosen"; note?: string }
  | { type: "undecided" };

export interface OrderSuggestion {
  winner: EntryId;
  loser: EntryId;
  how: Exclude<UnplayedHow, { type: "chosen" } | { type: "undecided" }>;
}

/**
 * Suggests which of two entries is placed higher without a game between them, for example the two losers of the
 * semifinals when there is no bronze game. The order of the rules:
 *
 * 1. The regular season games between the two: more points in them, then the goal difference, then the goals
 *    scored in them. This is the IIHF rule for two entries that are even.
 * 2. When they did not meet or the games were even: points, goal difference, goals scored and the seed over the
 *    regular season.
 *
 * @param games The regular season games that count (played, not voided, no walkovers), with the points they gave
 * @returns The suggestion, or null when nothing separates the two: somebody has to choose
 */
export function suggestOrder(
  a: TableRow,
  b: TableRow,
  games: readonly TieBreakGame[],
  seeds: ReadonlyMap<EntryId, number> = new Map(),
): OrderSuggestion | null {
  // The seed is left out of the first step: without games it would settle what the whole season should
  const mutual = breakTies(
    [
      { id: a.id, points: 0 },
      { id: b.id, points: 0 },
    ],
    games,
  );
  const [first, second] = mutual;
  if (first.reason?.type === "mutual-games") {
    const { winner, loser, games: count, score } = first.reason;
    return { winner, loser, how: { type: "mutual-games", games: count, score } };
  }
  if (first.reason?.type === "criterion" && first.solved && first.reason.criterion !== "points") {
    return { winner: first.id, loser: second.id, how: { type: "mutual-criterion", criterion: first.reason.criterion } };
  }

  const [best, worst] = orderAcrossGroups([a, b], seeds);
  const deciding = decidingCriterion(best, [best, worst])!;
  if (deciding === "seed" && !(seeds.has(a.id) && seeds.has(b.id) && seeds.get(a.id) !== seeds.get(b.id))) {
    return null;
  }

  return { winner: best.id, loser: worst.id, how: { type: "season", criterion: deciding } };
}

import type { Rng } from "../random";
import type { EntryId } from "../tiebreak/crossGroupOrder";
import { balanceHomeAway } from "../schedule/homeAwayBalancer";
import { scheduleRoundRobin } from "../schedule/roundRobin";
import { divisionProblems, getFormat, middleOf } from "./formats";

/** A row of a division table, as far as the middle groups need to know. */
export interface MiddleTableRow {
  id: EntryId;
  games: number;
  points: number;
  goalDiff: number;
  goalsFor: number;
  /** False when the place of the entry could not be decided. */
  solved: boolean;
  disqualified?: boolean;
}

/** How each entry did in the division: the place (0 is the best) and the points, goal difference and goals per game. */
export interface DivisionStats {
  place: number;
  points: number;
  goalDiff: number;
  goalsFor: number;
}

export type MiddleGroupsError =
  | { code: "no-middle-groups" }
  /** The place that decides who goes to the upper group is not decided: the division table has to be checked first. */
  | { code: "unsolved-place" }
  | { code: "division-too-small"; problems: Array<{ division: number; size: number; minimum: number }> }
  | { code: "too-few-players" };

export type MiddleGroupsPlan =
  | { error: MiddleGroupsError }
  | {
      error: null;
      /** The entries of the groups, interleaved by the place in the division: the first of every division, then the second. */
      groups: { upper: EntryId[]; lower: EntryId[] };
      stats: Map<EntryId, DivisionStats>;
    };

/**
 * Who plays in the upper and the lower middle group, from the division tables at the end of the regular season: the
 * `qualifying` best entries of every division go to the upper group, the rest to the lower group. Disqualified entries
 * are left out and the next ones move up.
 *
 * The caller checks that it is time for the groups: the regular season is played, the groups do not exist yet, the
 * playoffs have not started and the tournament is not closed.
 *
 * @param tables The table of every division by number, best first
 */
export function planMiddleGroups(
  formatId: string,
  qualifying: number,
  tables: ReadonlyMap<number, readonly MiddleTableRow[]>,
): MiddleGroupsPlan {
  const middle = middleOf(formatId);
  if (middle === null) {
    return { error: { code: "no-middle-groups" } };
  }

  const upper = new Map<number, EntryId[]>();
  const lower = new Map<number, EntryId[]>();
  const sizes: Record<number, number> = {};
  const stats = new Map<EntryId, DivisionStats>();

  for (const [division, fullTable] of tables) {
    // The disqualified entries are left out, the next ones move up
    const table = fullTable.filter((row) => !row.disqualified);
    sizes[division] = table.length;

    // The place that decides who goes to the upper group must not be left unsolved
    if (table.slice(0, qualifying + 1).some((row) => !row.solved)) {
      return { error: { code: "unsolved-place" } };
    }

    table.forEach((row, index) => {
      const games = Math.max(1, row.games);
      stats.set(row.id, {
        place: index,
        points: row.points / games,
        goalDiff: row.goalDiff / games,
        goalsFor: row.goalsFor / games,
      });

      const group = index < qualifying ? upper : lower;
      group.set(index, [...(group.get(index) ?? []), row.id]);
    });
  }

  const problems = divisionProblems(getFormat(formatId).id, sizes);
  if (problems.length > 0) {
    return { error: { code: "division-too-small", problems } };
  }

  const flatten = (group: Map<number, EntryId[]>) =>
    [...group].sort(([a], [b]) => a - b).flatMap(([, ids]) => ids);
  const groups = { upper: flatten(upper), lower: flatten(lower) };

  if (groups.upper.length < 2 || groups.lower.length < middle.lowerAdvance) {
    return { error: { code: "too-few-players" } };
  }

  return { error: null, groups, stats };
}

/**
 * The entries of a middle group from the best to the worst: by the place in the division, then by the points, the goal
 * difference and the goals per game there, and the rest by a draw.
 */
export function rankMiddleGroup(ids: readonly EntryId[], stats: ReadonlyMap<EntryId, DivisionStats>, rng: Rng): EntryId[] {
  const draw = new Map(rng.shuffle(ids).map((id, index) => [id, index]));
  const stat = (id: EntryId) => stats.get(id)!;

  return [...ids].sort(
    (a, b) =>
      stat(a).place - stat(b).place ||
      stat(b).points - stat(a).points ||
      stat(b).goalDiff - stat(a).goalDiff ||
      stat(b).goalsFor - stat(a).goalsFor ||
      draw.get(a)! - draw.get(b)!,
  );
}

/**
 * The games of a middle group: the games the entries of the group have not played yet. The order of the games is from
 * the round robin scheduler, and the home games are shared out by the missing games alone: the games played in the
 * divisions have no effect, and the extra home game of an odd number goes to the better ranked entries.
 *
 * @param ids The entries of the group in the order of `planMiddleGroups`
 * @param played The pairs that have played already in the divisions
 */
export function middleGroupGames(
  ids: readonly EntryId[],
  stats: ReadonlyMap<EntryId, DivisionStats>,
  played: ReadonlyArray<readonly [EntryId, EntryId]>,
  rng: Rng,
): Array<{ home: EntryId; away: EntryId }> {
  const key = (a: EntryId, b: EntryId) => `${Math.min(a, b)}-${Math.max(a, b)}`;
  const playedKeys = new Set(played.map(([a, b]) => key(a, b)));

  // The order of the missing games is from the scheduler
  const missing = scheduleRoundRobin(ids, rng)
    .filter(({ home, away }) => !playedKeys.has(key(home, away)))
    .map(({ home, away }): [EntryId, EntryId] => [home, away]);

  return balanceHomeAway(missing, rankMiddleGroup(ids, stats, rng));
}

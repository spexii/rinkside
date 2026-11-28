import type { Rng } from "../random";
import type { EntryId } from "../tiebreak/crossGroupOrder";

/**
 * The settings of the lottery of the team pick order.
 *
 * - `weights`: the share of the draw for each ranking position, best first. Positions beyond the list get the last
 *   share.
 * - `picks`: how many of the first picks are drawn. Key: the minimum amount of players, value: the picks drawn when there
 *   are at least that many players.
 */
export interface LotteryConfig {
  weights: readonly number[];
  picks: Readonly<Record<number, number>>;
}

/** The settings of the source application: with 20 players and 5 picks about 71% for rank 1 and 6% for rank 19. */
export const DEFAULT_LOTTERY_CONFIG: LotteryConfig = {
  weights: [18.5, 13.5, 11.5, 9.5, 8.5, 7.5, 5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 1, 1, 1, 1],
  picks: { 20: 5, 16: 4, 12: 3, 8: 2, 4: 1 },
};

/** The weights are kept as whole numbers to draw with whole numbers. */
const PRECISION = 100;

/** How many picks are drawn in a tournament with the given amount of players. */
export function picksFor(playerAmount: number, config: LotteryConfig = DEFAULT_LOTTERY_CONFIG): number {
  // The most demanding row that the amount of players reaches
  const minimums = Object.keys(config.picks)
    .map(Number)
    .sort((a, b) => b - a);

  for (const minimum of minimums) {
    if (playerAmount >= minimum) {
      return config.picks[minimum];
    }
  }

  return 0;
}

/** The share of the draw for the position, starting from 0 for the best. The positions after the last weight get the last. */
export function weightFor(position: number, config: LotteryConfig = DEFAULT_LOTTERY_CONFIG): number {
  return config.weights[position] ?? config.weights[config.weights.length - 1];
}

/**
 * Draws the entries, one after another, by their ranking position. The better the position, the bigger the share of
 * the draw, and an entry that has been drawn is out of the following draws.
 *
 * @param ids The entries in the ranking order
 * @param picks How many to draw, at most the amount of entries
 * @returns The drawn ids in the order they were drawn
 * @throws RangeError when the config has no weights
 */
export function draw<T extends EntryId>(
  ids: readonly T[],
  picks: number,
  rng: Pick<Rng, "int">,
  config: LotteryConfig = DEFAULT_LOTTERY_CONFIG,
): T[] {
  if (config.weights.length === 0) {
    throw new RangeError("The lottery needs at least one weight");
  }

  const tickets = new Map<T, number>(
    ids.map((id, position) => [id, Math.max(1, Math.round(weightFor(position, config) * PRECISION))]),
  );

  const drawn: T[] = [];
  const amount = Math.min(picks, tickets.size);

  while (drawn.length < amount) {
    let ticket = rng.int(1, [...tickets.values()].reduce((sum, weight) => sum + weight, 0));

    for (const [id, weight] of tickets) {
      ticket -= weight;
      if (ticket <= 0) {
        drawn.push(id);
        tickets.delete(id);
        break;
      }
    }
  }

  return drawn;
}

export interface PickOrderInput {
  /** The entries of the tournament in the ranking order, without the winner of the last tournament. */
  ranked: readonly EntryId[];
  /**
   * The entries that are new to the tournaments, who go after the ranked ones in the order they are given
   * (the order they registered in, or the order the organizer set).
   */
  unranked: readonly EntryId[];
  /** The winner of the last tournament, who has the first pick without a draw, if playing. */
  lastWinner?: EntryId | null;
  config?: LotteryConfig;
}

/**
 * The order the entries pick their teams in. The winner of the last tournament picks first without a draw, then
 * come the drawn entries in the order they were drawn, and the rest follow in the ranking order, the new entries last.
 * The number of drawn picks depends on all the entries of the tournament, the last winner included.
 */
export function pickOrder(input: PickOrderInput, rng: Pick<Rng, "int">): EntryId[] {
  const config = input.config ?? DEFAULT_LOTTERY_CONFIG;
  const entries = [...input.ranked, ...input.unranked];
  const lastWinner = input.lastWinner ?? null;

  const picks = picksFor(entries.length + (lastWinner === null ? 0 : 1), config);
  const drawn = draw(entries, picks, rng, config);
  const rest = entries.filter((id) => !drawn.includes(id));

  return [...(lastWinner === null ? [] : [lastWinner]), ...drawn, ...rest];
}

import { GameType } from "./gameType";
import type { Bracket, Pairing } from "./planner";

/** A playoff game as the bracket needs it. Voided games are left out by the caller. */
export interface BracketGame {
  id: number;
  gameType: number;
  home: number;
  away: number;
  homeScore: number;
  awayScore: number;
  closed: boolean;
}

export interface BracketOptions {
  /** As in the format, null without a format (the games are added by hand). */
  pairing: Pairing | null;
  bracket: Bracket | null;
  /** How many entries advance to the playoffs in total, null without a format. */
  total: number | null;
  divisions: number;
  /** The best-of value of each round, empty or null when the round is not played. */
  bestOf: Partial<Record<number, number | null>>;
  /** The pairs of the first round as `firstRoundLabels` gives them ("1 – 8", "A1 – B4"). */
  labels: readonly string[];
}

export interface BracketSlot {
  /** The entry, null while it is not known. */
  player: number | null;
  /** What stands in place of an entry that is not known, such as "A1". */
  label: string | null;
  /** Games won, null for an entry that is not known. */
  wins: number | null;
}

export interface BracketSeries {
  /** Not played or made yet: it is drawn from the format. */
  placeholder: boolean;
  slots: [BracketSlot, BracketSlot];
  bestOf: number | null;
  /** 0 or 1, the slot of the winner, null while the series is open. */
  winner: 0 | 1 | null;
  /** The first game of the series. */
  gameId: number | null;
  played: number;
}

export interface BracketRound {
  type: number;
  series: BracketSeries[];
}

export interface PlayoffBracket {
  /** One side, or two (a division on each side) that meet in the final. */
  sides: { rounds: BracketRound[] }[];
  final: BracketSeries | null;
  bronze: BracketSeries | null;
  /** No game of the bracket exists yet. */
  empty: boolean;
}

/** The rounds of the tree from the biggest. The wild card and the bronze game are not part of it. */
const MAIN = [GameType.Eighthfinal, GameType.Quarterfinal, GameType.Semifinal] as const;
const KNOWN: number[] = [GameType.WildCard, GameType.Eighthfinal, GameType.Quarterfinal, GameType.Semifinal, GameType.BronzeGame, GameType.Final];

/** Where the types are in the bracket: the number is how deep (5 eighthfinals, 4 quarterfinals, 3 semifinals). */
const DEPTH = { [GameType.Eighthfinal]: 5, [GameType.Quarterfinal]: 4, [GameType.Semifinal]: 3 } as const;

function placeholder(labels?: string): BracketSeries {
  const pair = labels === undefined ? [] : labels.split(" – ");
  return {
    placeholder: true,
    slots: [
      { player: null, label: pair[0] ?? null, wins: null },
      { player: null, label: pair[1] ?? null, wins: null },
    ],
    bestOf: null,
    winner: null,
    gameId: null,
    played: 0,
  };
}

function placeholders(count: number, labels?: readonly string[]): BracketSeries[] {
  return Array.from({ length: count }, (_, i) => placeholder(labels?.[i]));
}

/** One series from its games, the first game first. The better seed is home in the first game. */
function seriesOf(games: BracketGame[], bestOf: number | null): BracketSeries {
  const one = games[0].home;
  const two = games[0].away;
  const wins = new Map([[one, 0], [two, 0]]);
  let played = 0;
  for (const game of games) {
    if (game.closed && game.homeScore !== game.awayScore) {
      const winner = game.homeScore > game.awayScore ? game.home : game.away;
      wins.set(winner, (wins.get(winner) ?? 0) + 1);
      played++;
    }
  }

  // A tournament without a stored best-of value: the series is as long as the games it has
  const length = bestOf || (games.length % 2 === 1 ? games.length : games.length + 1);
  const needed = Math.floor(length / 2) + 1;
  const winner = wins.get(one)! >= needed ? 0 : wins.get(two)! >= needed ? 1 : null;

  return {
    placeholder: false,
    slots: [
      { player: one, label: null, wins: wins.get(one)! },
      { player: two, label: null, wins: wins.get(two)! },
    ],
    bestOf: bestOf || null,
    winner,
    gameId: games[0].id,
    played,
  };
}

/** The series of the games by game type, each type in the order of the first game of its series. */
function seriesByType(games: readonly BracketGame[], bestOf: BracketOptions["bestOf"]): Map<number, BracketSeries[]> {
  const grouped = new Map<number, Map<string, BracketGame[]>>();
  for (const game of games) {
    if (!KNOWN.includes(game.gameType)) continue;
    const key = `${Math.min(game.home, game.away)}-${Math.max(game.home, game.away)}`;
    const byPair = grouped.get(game.gameType) ?? new Map<string, BracketGame[]>();
    byPair.set(key, [...(byPair.get(key) ?? []), game]);
    grouped.set(game.gameType, byPair);
  }

  const result = new Map<number, BracketSeries[]>();
  for (const [type, byPair] of grouped) {
    const list = [...byPair.values()].map((own) => seriesOf([...own].sort((a, b) => a.id - b.id), bestOf[type] ?? null));
    list.sort((a, b) => a.gameId! - b.gameId!);
    result.set(type, list);
  }
  return result;
}

/** The series of a round divided to the sides of the bracket, a division to a side. */
function splitToSides(series: BracketSeries[], sides: number, divisionOf: (player: number) => number | null): BracketSeries[][] {
  if (sides === 1) return [series];
  const result: BracketSeries[][] = [[], []];
  const half = Math.floor(series.length / 2);
  series.forEach((one, index) => {
    const first = one.slots[0].player;
    const division = first !== null ? divisionOf(first) : null;
    const side = division !== null ? (division >= 2 ? 1 : 0) : index < half || (half === 0 && index === 0) ? 0 : 1;
    result[side].push(one);
  });
  return result;
}

/** The lowest index of the series of the other list that has one of the players of the series. */
function nearest(one: BracketSeries, others: readonly BracketSeries[]): number | null {
  let best: number | null = null;
  for (const slot of one.slots) {
    if (slot.player === null) continue;
    others.forEach((other, index) => {
      if (other.slots.some((s) => s.player === slot.player)) best = best === null ? index : Math.min(best, index);
    });
  }
  return best;
}

/** Sorts by a key and then by the old place, so what has no key stays where it is. */
function sortByKey(series: BracketSeries[], key: (one: BracketSeries, index: number) => number): BracketSeries[] {
  return series
    .map((one, index) => ({ one, index, key: key(one, index) }))
    .sort((a, b) => a.key - b.key || a.index - b.index)
    .map((entry) => entry.one);
}

/**
 * Puts the series in the order of the tree, so that two series that feed the same series of the next round are next to
 * each other.
 */
function order(series: BracketSeries[], bracket: Bracket | null, previous: BracketSeries[]): BracketSeries[] {
  if (previous.length > 0) {
    // After the first round: by the place of the feeder series. A placeholder has none and stays where it is.
    return sortByKey(series, (one, index) => nearest(one, previous) ?? index);
  }
  if (bracket === "fixed" && series.length > 2) {
    // The tree pairs the first with the last: 1-8 meets 4-5 in the next round
    const ordered: BracketSeries[] = [];
    for (let i = 0; i < Math.floor(series.length / 2); i++) {
      ordered.push(series[i], series[series.length - 1 - i]);
    }
    if (series.length % 2 === 1) ordered.push(series[Math.floor(series.length / 2)]);
    return ordered;
  }
  return series;
}

/**
 * Puts the series of every round next to the series that feed the same series of the next round, so that the next round
 * is drawn in the middle of its feeders. The order of a bracket that reseeds is only known from the games of the next
 * round.
 */
function alignToNext(rounds: BracketRound[]): BracketRound[] {
  const result = [...rounds];
  for (let i = result.length - 2; i >= 0; i--) {
    if (result[i].type === GameType.WildCard) continue;
    const next = result[i + 1].series;
    result[i] = { ...result[i], series: sortByKey(result[i].series, (one) => nearest(one, next) ?? Number.MAX_SAFE_INTEGER) };
  }
  return result;
}

/**
 * The playoff bracket of a tournament for drawing: the rounds as columns, the series of every round and the final.
 *
 * The shape is known before any playoff game exists: the format and the number of advancing entries say how many rounds
 * and series there are, so the bracket is drawn with placeholders, and the entries and the scores are filled in from the
 * games when they exist. A tournament without a format (the games are added by hand) has no shape before the games: the
 * rounds are read from the games, and the later rounds are drawn from the first one.
 *
 * @param divisionOf The division of an entry, to put a division on each side of a bracket of two divisions.
 */
export function buildBracket(options: BracketOptions, games: readonly BracketGame[], divisionOf: (player: number) => number | null = () => null): PlayoffBracket {
  const { pairing, bracket, total, bestOf, labels } = options;
  const divisions = Math.max(1, options.divisions);
  const byType = seriesByType(games, bestOf);
  const sided = pairing === "division" && divisions === 2;

  // The rounds of the tree: from the first one of the format or the games down to the semifinals
  const fromTotal = total !== null && [4, 8, 16].includes(total) ? (total >= 16 ? 5 : total >= 8 ? 4 : 3) : null;
  const typeFromGames = MAIN.find((type) => (byType.get(type)?.length ?? 0) > 0);
  const fromGames = typeFromGames === undefined ? null : DEPTH[typeFromGames];
  const first = fromTotal !== null && fromGames !== null ? Math.max(fromTotal, fromGames) : (fromTotal ?? fromGames);

  const rounds = new Map<number, BracketSeries[]>();
  if ((byType.get(GameType.WildCard)?.length ?? 0) > 0 || (bestOf[GameType.WildCard] && total !== null)) {
    rounds.set(GameType.WildCard, byType.get(GameType.WildCard) ?? placeholders(divisions));
  }
  if (first !== null) {
    const typeOf = (depth: number) => MAIN.find((type) => DEPTH[type] === depth)!;
    const firstSeries = byType.get(typeOf(first));
    const count = firstSeries && firstSeries.length > 0 ? firstSeries.length : Math.floor((total ?? 0) / 2);
    for (let depth = first; depth >= 3; depth--) {
      const type = typeOf(depth);
      const expected = Math.max(2, Math.floor(count / 2 ** (first - depth)));
      rounds.set(type, byType.get(type) ?? placeholders(expected, depth === first ? labels : undefined));
    }
  }

  const final = byType.get(GameType.Final)?.[0] ?? (first !== null || rounds.size > 0 ? placeholder() : null);
  const bronze = byType.get(GameType.BronzeGame)?.[0] ?? (bestOf[GameType.BronzeGame] && final !== null ? placeholder() : null);

  const sides: { rounds: BracketRound[] }[] = sided ? [{ rounds: [] }, { rounds: [] }] : [{ rounds: [] }];
  const previous: BracketSeries[][] = [];
  for (const [type, series] of rounds) {
    splitToSides(series, sided ? 2 : 1, divisionOf).forEach((list, index) => {
      let ordered = list;
      if (type !== GameType.WildCard) {
        // The wild card is played before the tree begins
        ordered = order(list, bracket, previous[index] ?? []);
        previous[index] = ordered;
      }
      sides[index].rounds.push({ type, series: ordered });
    });
  }

  return {
    sides: sides.map((side) => ({ rounds: alignToNext(side.rounds) })),
    final,
    bronze,
    empty: byType.size === 0,
  };
}

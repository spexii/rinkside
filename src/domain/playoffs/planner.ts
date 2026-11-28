import { orderAcrossGroups, type CrossGroupRow, type EntryId } from "../tiebreak/crossGroupOrder";
import { GameType, type BestOf } from "./gameType";
import { seriesWinners, type PlayoffGame } from "./series";

/** How the first round is paired, see the formats. */
export type Pairing = "single" | "division" | "cross";

/** How the later rounds are paired: `fixed` follows the tree, `reseed` pairs the best remaining against the worst. */
export type Bracket = "fixed" | "reseed";

/** A player of a division table, as far as the playoffs need to know. */
export interface PlannerRow {
  id: EntryId;
  points: number;
  goalDiff: number;
  goalsFor: number;
}

export interface PlannerDivision {
  division: number;
  /** The table, best first. With the wild card every division needs one more entry than advance. */
  rows: readonly PlannerRow[];
}

export interface PlannedGame {
  gameType: GameType;
  home: EntryId;
  away: EntryId;
}

/** The name of the round that is created, for the interface to write in the language of the user. */
export type RoundName = "wildCard" | "eighthfinals" | "quarterfinals" | "semifinals" | "finals";

export type PlannerResult =
  /** Create these games. */
  | { status: "create"; round: RoundName; games: PlannedGame[] }
  /** The games of the last round are not all decided yet. */
  | { status: "waiting"; games: [] }
  /** All the games exist, the last ones are not played yet. */
  | { status: "open"; games: [] }
  /** Everything is played. */
  | { status: "finished"; games: [] };

export interface PlannerInput {
  /** The standings by division. */
  divisions: readonly PlannerDivision[];
  /** How many entries advance from every division, with the wild card place included. */
  advance: number;
  /** The best-of value by round. The wild card and the bronze game are played only when they have a value. */
  bestOf: BestOf;
  pairing: Pairing;
  bracket: Bracket;
  /** The playoff games that exist already. */
  games: readonly PlayoffGame[];
  /** The place of the entry when entering the tournament, 1 is the best. */
  seeds?: ReadonlyMap<EntryId, number>;
}

const ROUND_NAMES: Partial<Record<GameType, RoundName>> = {
  [GameType.WildCard]: "wildCard",
  [GameType.Eighthfinal]: "eighthfinals",
  [GameType.Quarterfinal]: "quarterfinals",
  [GameType.Semifinal]: "semifinals",
};

/**
 * Works out the next round of the playoffs from the standings of the divisions and the playoff games that exist
 * already. It does not touch the database.
 *
 * The rounds are the wild card (a fight for the last advancing place of every division: the last place against the
 * first one outside, and the winner takes the last place), then eighthfinals, quarterfinals and semifinals as far as
 * the number of advancing entries needs, and the final with the bronze game. The better seed is at home in the
 * first game of a series and the home advantage alternates. A round is created when all the series of the previous
 * round have a winner.
 *
 * The first round is paired by the pairing of the format: `single` (one group, the best against the worst),
 * `division` (inside each division) or `cross` (the top of A against the bottom of B and the other way round:
 * 1A-4B, 2A-3B, 1B-4A, 2B-3A). In the later rounds `fixed` follows the tree of the first round and `reseed` pairs
 * the best remaining entry against the worst. With the `division` pairing both stay inside the division until the
 * final. The seed of entries of different divisions is compared like in the final ranking, by `orderAcrossGroups`.
 *
 * @throws RangeError when a division has too few entries for the playoffs
 */
export function planNextPlayoffRound(input: PlannerInput): PlannerResult {
  const { advance, bestOf, pairing, bracket, seeds } = input;
  const divisions = [...input.divisions].sort((a, b) => a.division - b.division);
  const wildCard = !!bestOf[GameType.WildCard];

  const divisionOf = new Map<EntryId, number>();
  const rows = new Map<EntryId, PlannerRow>();
  for (const { division, rows: tableRows } of divisions) {
    if (tableRows.length < advance + (wildCard ? 1 : 0)) {
      throw new RangeError("Too few entries for the playoffs");
    }
    for (const row of tableRows) {
      divisionOf.set(row.id, division);
      rows.set(row.id, row);
    }
  }

  const byType = new Map<GameType, PlayoffGame[]>();
  for (const game of input.games) {
    byType.set(game.gameType, [...(byType.get(game.gameType) ?? []), game]);
  }
  const gamesOf = (type: GameType) => byType.get(type) ?? [];

  // The places of the playoffs in every division, best first
  const slots = new Map<number, EntryId[]>(
    divisions.map(({ division, rows: tableRows }) => [division, tableRows.slice(0, advance).map((row) => row.id)]),
  );

  if (wildCard) {
    if (gamesOf(GameType.WildCard).length === 0) {
      const pairs = divisions.map(({ rows: tableRows }): [EntryId, EntryId] => [tableRows[advance - 1].id, tableRows[advance].id]);

      return create(GameType.WildCard, pairs, bestOf);
    }

    const winners = seriesWinners(gamesOf(GameType.WildCard), bestOf[GameType.WildCard]);
    if (winners === null) {
      return { status: "waiting", games: [] };
    }
    for (const winner of winners) {
      slots.get(divisionOf.get(winner)!)![advance - 1] = winner;
    }
  }

  // The seed of every entry of the playoffs: the place in the division first, then the criteria for entries of
  // different divisions
  const field: CrossGroupRow[] = [];
  for (const ids of slots.values()) {
    ids.forEach((id, index) => {
      const row = rows.get(id)!;
      field.push({ id, points: row.points, goalDiff: row.goalDiff, goalsFor: row.goalsFor, position: index + 1 });
    });
  }
  const rank = new Map(orderAcrossGroups(field, seeds).map((row, index) => [row.id, index]));

  const total = advance * divisions.length;
  let type: GameType = total >= 16 ? GameType.Eighthfinal : total >= 8 ? GameType.Quarterfinal : GameType.Semifinal;

  // The winners of the last round in the order of the series
  let players: EntryId[] = [];
  let semifinalPlayers: EntryId[] = [];
  let first = true;

  while (type >= GameType.Semifinal) {
    const round = gamesOf(type);
    if (round.length === 0) {
      const pairs = first
        ? firstRound([...slots.values()], pairing, rank)
        : nextRound(players, pairing, bracket, rank, divisionOf);

      return create(type, pairs, bestOf);
    }

    const winners = seriesWinners(round, bestOf[type]);
    if (winners === null) {
      return { status: "waiting", games: [] };
    }
    semifinalPlayers = playersOf(round);
    players = winners;
    first = false;
    type -= 1;
  }

  // The semifinals are done: the final for the winners and the bronze game for the losers
  const losers = semifinalPlayers.filter((id) => !players.includes(id));
  const finalExists = gamesOf(GameType.Final).length > 0;
  const bronzeWanted = !!bestOf[GameType.BronzeGame];
  const bronzeExists = gamesOf(GameType.BronzeGame).length > 0;

  if (!finalExists || (bronzeWanted && !bronzeExists)) {
    const games: PlannedGame[] = [];
    if (!finalExists) {
      games.push(...expand(GameType.Final, [bySeed(players, rank)], bestOf[GameType.Final]));
    }
    if (bronzeWanted && !bronzeExists) {
      games.push(...expand(GameType.BronzeGame, [bySeed(losers, rank)], bestOf[GameType.BronzeGame]));
    }

    return { status: "create", round: "finals", games };
  }

  const done =
    seriesWinners(gamesOf(GameType.Final), bestOf[GameType.Final]) !== null &&
    (!bronzeWanted || seriesWinners(gamesOf(GameType.BronzeGame), bestOf[GameType.BronzeGame]) !== null);

  return { status: done ? "finished" : "open", games: [] };
}

function create(type: GameType, pairs: ReadonlyArray<readonly [EntryId, EntryId]>, bestOf: BestOf): PlannerResult {
  return { status: "create", round: ROUND_NAMES[type]!, games: expand(type, pairs, bestOf[type]) };
}

/** The games of the series. The home advantage alternates and starts with the first entry of the pair. */
function expand(
  type: GameType,
  pairs: ReadonlyArray<readonly [EntryId, EntryId]>,
  bestOf: number | null | undefined,
): PlannedGame[] {
  const games: PlannedGame[] = [];
  for (const [home, away] of pairs) {
    for (let i = 0; i < Math.max(1, bestOf ?? 1); i++) {
      games.push(i % 2 === 0 ? { gameType: type, home, away } : { gameType: type, home: away, away: home });
    }
  }

  return games;
}

/** @param slots The advancing entries by division, best first */
function firstRound(slots: EntryId[][], pairing: Pairing, rank: ReadonlyMap<EntryId, number>): Array<[EntryId, EntryId]> {
  if (pairing === "division") {
    return slots.flatMap((ids) => pair(ids, rank));
  }

  if (pairing === "cross") {
    // 1A-4B, 2A-3B, then 1B-4A, 2B-3A
    const [a, b] = slots;
    const count = a.length;
    const half = Math.floor(count / 2);
    const pairs: Array<[EntryId, EntryId]> = [];
    for (let i = 0; i < half; i++) {
      pairs.push(bySeed([a[i], b[count - 1 - i]], rank));
    }
    for (let i = 0; i < half; i++) {
      pairs.push(bySeed([b[i], a[count - 1 - i]], rank));
    }

    return pairs;
  }

  const ids = slots.flat().sort((x, y) => rank.get(x)! - rank.get(y)!);

  return pair(ids, rank);
}

/** The first against the last: 1-8, 2-7 and so on. The better seed is the first of a pair. */
function pair(players: readonly EntryId[], rank: ReadonlyMap<EntryId, number>): Array<[EntryId, EntryId]> {
  const pairs: Array<[EntryId, EntryId]> = [];
  const count = players.length;
  for (let i = 0; i < Math.floor(count / 2); i++) {
    pairs.push(bySeed([players[i], players[count - 1 - i]], rank));
  }

  return pairs;
}

/** @param winners In the order of the series of the last round */
function nextRound(
  winners: readonly EntryId[],
  pairing: Pairing,
  bracket: Bracket,
  rank: ReadonlyMap<EntryId, number>,
  divisionOf: ReadonlyMap<EntryId, number>,
): Array<[EntryId, EntryId]> {
  // Inside the divisions until the final, otherwise all together
  let groups: EntryId[][] = [[...winners]];
  if (pairing === "division") {
    const byDivision = new Map<number, EntryId[]>();
    for (const winner of winners) {
      const division = divisionOf.get(winner)!;
      byDivision.set(division, [...(byDivision.get(division) ?? []), winner]);
    }
    groups = [...byDivision].sort(([a], [b]) => a - b).map(([, ids]) => ids);
  }

  return groups.flatMap((group) => {
    if (bracket !== "fixed") {
      group.sort((x, y) => rank.get(x)! - rank.get(y)!);
    }

    return pair(group, rank);
  });
}

/** The better seed first. */
function bySeed(players: readonly EntryId[], rank: ReadonlyMap<EntryId, number>): [EntryId, EntryId] {
  const [a, b] = [...players].sort((x, y) => rank.get(x)! - rank.get(y)!);

  return [a, b];
}

/** All the entries of the games. */
function playersOf(games: readonly PlayoffGame[]): EntryId[] {
  return [...new Set(games.flatMap((game) => [game.home, game.away]))];
}

import { describe, expect, it } from "vitest";
import { GameType, type BestOf } from "./gameType";
import { planNextPlayoffRound, type PlannerDivision, type PlannerInput, type PlannerResult } from "./planner";
import type { PlayoffGame } from "./series";

/** Best of 1 in every round, and no wild card */
const ONE: BestOf = {
  [GameType.WildCard]: null,
  [GameType.Eighthfinal]: 1,
  [GameType.Quarterfinal]: 1,
  [GameType.Semifinal]: 1,
  [GameType.BronzeGame]: 1,
  [GameType.Final]: 1,
};

/** The table of a division: the entries in the table order, with fewer points the further they are */
function table(division: number, ids: number[]): PlannerDivision {
  return { division, rows: ids.map((id, index) => ({ id, points: 100 - index, goalDiff: 0, goalsFor: 0 })) };
}

/** One division of the entries 1..n */
function oneDivision(n: number): PlannerDivision[] {
  return [table(1, Array.from({ length: n }, (_, i) => i + 1))];
}

/** Division A is the entries 1..a and division B the entries 11..(10 + b) */
function twoDivisions(a: number, b = a): PlannerDivision[] {
  return [
    table(1, Array.from({ length: a }, (_, i) => i + 1)),
    table(2, Array.from({ length: b }, (_, i) => i + 11)),
  ];
}

function game(type: GameType, home: number, away: number, homeScore?: number, awayScore?: number): PlayoffGame {
  return {
    gameType: type, home, away,
    homeScore: homeScore ?? 0, awayScore: awayScore ?? 0,
    closed: homeScore !== undefined,
  };
}

function plan(overrides: Partial<PlannerInput> & Pick<PlannerInput, "divisions" | "advance">): PlannerResult {
  return planNextPlayoffRound({
    bestOf: ONE, pairing: "single", bracket: "reseed", games: [], ...overrides,
  });
}

const pairs = (result: PlannerResult) => result.games.map((g) => [g.home, g.away]);
const types = (result: PlannerResult) => [...new Set(result.games.map((g) => g.gameType))];

describe("planNextPlayoffRound", () => {
  it("pairs the best against the worst in the first round of eight", () => {
    const result = plan({ divisions: oneDivision(10), advance: 8 });

    expect(result.status).toBe("create");
    expect(types(result)).toEqual([GameType.Quarterfinal]);
    expect(pairs(result)).toEqual([[1, 8], [2, 7], [3, 6], [4, 5]]);
    expect(result).toMatchObject({ round: "quarterfinals" });
  });

  it("starts with the eighthfinals for sixteen", () => {
    const result = plan({ divisions: oneDivision(16), advance: 16 });

    expect(types(result)).toEqual([GameType.Eighthfinal]);
    expect(pairs(result)[0]).toEqual([1, 16]);
    expect(result.games).toHaveLength(8);
  });

  it("starts with the semifinals for four", () => {
    const result = plan({ divisions: oneDivision(5), advance: 4 });

    expect(types(result)).toEqual([GameType.Semifinal]);
    expect(pairs(result)).toEqual([[1, 4], [2, 3]]);
  });

  it("waits for the games of the round", () => {
    const games = [game(GameType.Semifinal, 1, 4, 3, 1), game(GameType.Semifinal, 2, 3)];
    const result = plan({ divisions: oneDivision(4), advance: 4, games });

    expect(result).toEqual({ status: "waiting", games: [] });
  });

  it("creates the final and the bronze game after the semifinals", () => {
    const games = [game(GameType.Semifinal, 1, 4, 3, 1), game(GameType.Semifinal, 2, 3, 0, 2)];
    const result = plan({ divisions: oneDivision(4), advance: 4, games });

    expect(result.status).toBe("create");
    expect(result).toMatchObject({ round: "finals" });
    // Final: winners 1 and 3, the better seed at home. Bronze: losers 4 and 2, the better seed at home.
    expect(Object.fromEntries(result.games.map((g) => [g.gameType, [g.home, g.away]]))).toEqual({
      [GameType.Final]: [1, 3],
      [GameType.BronzeGame]: [2, 4],
    });
  });

  it("reseeds: the best remaining entry plays the worst", () => {
    // Winners: 8, 2, 3, 5
    const games = [
      game(GameType.Quarterfinal, 1, 8, 1, 2), game(GameType.Quarterfinal, 2, 7, 3, 0),
      game(GameType.Quarterfinal, 3, 6, 3, 0), game(GameType.Quarterfinal, 4, 5, 0, 1),
    ];
    const result = plan({ divisions: oneDivision(8), advance: 8, games });

    expect(types(result)).toEqual([GameType.Semifinal]);
    expect(pairs(result)).toEqual([[2, 8], [3, 5]]);
  });

  it("follows the tree with the fixed bracket", () => {
    const games = [
      game(GameType.Quarterfinal, 1, 8, 1, 2), game(GameType.Quarterfinal, 2, 7, 3, 0),
      game(GameType.Quarterfinal, 3, 6, 3, 0), game(GameType.Quarterfinal, 4, 5, 0, 1),
    ];
    const result = plan({ divisions: oneDivision(8), advance: 8, games, bracket: "fixed" });

    // Winners in the order of the pairs: 8, 2, 3, 5. The first pair meets the last, the others meet each other.
    expect(pairs(result)).toEqual([[5, 8], [2, 3]]);
  });

  it("plays the wild card first, and its winner takes the last place", () => {
    const bestOf = { ...ONE, [GameType.WildCard]: 1 };
    const first = plan({ divisions: oneDivision(10), advance: 8, bestOf });

    expect(types(first)).toEqual([GameType.WildCard]);
    expect(pairs(first)).toEqual([[8, 9]]);
    expect(first).toMatchObject({ round: "wildCard" });

    // 9 wins the wild card game: 1 plays 9, the others stay
    const second = plan({ divisions: oneDivision(10), advance: 8, bestOf, games: [game(GameType.WildCard, 8, 9, 0, 1)] });

    expect(pairs(second)).toEqual([[1, 9], [2, 7], [3, 6], [4, 5]]);
  });

  it("keeps the seed of a wild card winner from above", () => {
    const bestOf = { ...ONE, [GameType.WildCard]: 1 };
    const result = plan({ divisions: oneDivision(10), advance: 8, bestOf, games: [game(GameType.WildCard, 8, 9, 2, 1)] });

    expect(pairs(result)).toEqual([[1, 8], [2, 7], [3, 6], [4, 5]]);
  });

  it("needs the majority of the games of a series", () => {
    const bestOf = { ...ONE, [GameType.Semifinal]: 3 };

    // The first round creates three games per pair, the home advantage alternates
    const first = plan({ divisions: oneDivision(4), advance: 4, bestOf });
    expect(pairs(first)).toEqual([[1, 4], [4, 1], [1, 4], [2, 3], [3, 2], [2, 3]]);

    // 1 has won one game of the two: the series is open
    const open = [
      game(GameType.Semifinal, 1, 4, 1, 0), game(GameType.Semifinal, 4, 1, 1, 0), game(GameType.Semifinal, 1, 4),
      game(GameType.Semifinal, 2, 3, 1, 0), game(GameType.Semifinal, 3, 2, 0, 1), game(GameType.Semifinal, 2, 3),
    ];
    expect(plan({ divisions: oneDivision(4), advance: 4, bestOf, games: open }).status).toBe("waiting");

    // 1 wins two games, 2 wins two games: the unplayed third games are left
    open[1] = game(GameType.Semifinal, 4, 1, 0, 1);
    const result = plan({ divisions: oneDivision(4), advance: 4, bestOf, games: open });
    expect(result.status).toBe("create");
    expect(pairs(result).slice(0, 1)).toEqual([[1, 2]]);
  });

  it("is finished after the final and the bronze game", () => {
    const games = [
      game(GameType.Semifinal, 1, 4, 3, 1), game(GameType.Semifinal, 2, 3, 0, 2),
      game(GameType.Final, 1, 3, 1, 0), game(GameType.BronzeGame, 2, 4, 1, 0),
    ];

    expect(plan({ divisions: oneDivision(4), advance: 4, games }).status).toBe("finished");
  });

  it("creates no bronze game without a best-of value", () => {
    const bestOf = { ...ONE, [GameType.BronzeGame]: null };
    const games = [game(GameType.Semifinal, 1, 4, 3, 1), game(GameType.Semifinal, 2, 3, 0, 2)];
    const result = plan({ divisions: oneDivision(4), advance: 4, bestOf, games });

    expect(pairs(result)).toEqual([[1, 3]]);
    expect(types(result)).toEqual([GameType.Final]);
  });

  it("throws when a division has too few entries", () => {
    expect(() => plan({ divisions: oneDivision(4), advance: 8 })).toThrow(RangeError);
  });

  it("is open when all the games exist but the last ones are not played", () => {
    const games = [
      game(GameType.Semifinal, 1, 4, 3, 1), game(GameType.Semifinal, 2, 3, 0, 2),
      game(GameType.Final, 1, 3), game(GameType.BronzeGame, 2, 4, 1, 0),
    ];

    expect(plan({ divisions: oneDivision(4), advance: 4, games })).toEqual({ status: "open", games: [] });
  });
});

describe("planNextPlayoffRound with two divisions", () => {
  it("keeps the divisions apart until the final", () => {
    const first = plan({ divisions: twoDivisions(4), advance: 4, pairing: "division", bracket: "fixed" });

    expect(types(first)).toEqual([GameType.Quarterfinal]);
    expect(pairs(first)).toEqual([[1, 4], [2, 3], [11, 14], [12, 13]]);

    // 4 and 2 win in A, 11 and 12 in B: the semifinal is the final of the division
    const games = [
      game(GameType.Quarterfinal, 1, 4, 0, 1), game(GameType.Quarterfinal, 2, 3, 1, 0),
      game(GameType.Quarterfinal, 11, 14, 1, 0), game(GameType.Quarterfinal, 12, 13, 1, 0),
    ];
    const second = plan({ divisions: twoDivisions(4), advance: 4, pairing: "division", bracket: "fixed", games });

    expect(types(second)).toEqual([GameType.Semifinal]);
    expect(pairs(second)).toEqual([[2, 4], [11, 12]]);

    // The winners of the divisions play the final, the losers the bronze game
    const more = [...games, game(GameType.Semifinal, 2, 4, 1, 0), game(GameType.Semifinal, 11, 12, 0, 1)];
    const third = plan({ divisions: twoDivisions(4), advance: 4, pairing: "division", bracket: "fixed", games: more });

    expect(Object.fromEntries(third.games.map((g) => [g.gameType, [g.home, g.away]]))).toEqual({
      [GameType.Final]: [2, 12],
      [GameType.BronzeGame]: [11, 4],
    });
  });

  it("starts with the semifinals when two advance from every division", () => {
    const result = plan({ divisions: twoDivisions(5), advance: 2, pairing: "division", bracket: "fixed" });

    expect(types(result)).toEqual([GameType.Semifinal]);
    expect(pairs(result)).toEqual([[1, 2], [11, 12]]);
  });

  it("follows the IIHF quarterfinals with the cross pairing", () => {
    const result = plan({ divisions: twoDivisions(6), advance: 4, pairing: "cross" });

    // 1A-4B, 2A-3B, 1B-4A, 2B-3A, the better placed entry is at home
    expect(pairs(result)).toEqual([[1, 14], [2, 13], [11, 4], [12, 3]]);
  });

  it("makes the semifinals of the cross pairing of two entries per division", () => {
    const result = plan({ divisions: twoDivisions(6), advance: 2, pairing: "cross" });

    expect(types(result)).toEqual([GameType.Semifinal]);
    expect(pairs(result)).toEqual([[1, 12], [11, 2]]);
  });

  it("differs between reseeding and the fixed tree after the cross pairing", () => {
    // 14 beats 1, 2 beats 13, 11 beats 4, 12 loses to 3: winners 14, 2, 11, 3
    const games = [
      game(GameType.Quarterfinal, 1, 14, 0, 1), game(GameType.Quarterfinal, 2, 13, 1, 0),
      game(GameType.Quarterfinal, 11, 4, 1, 0), game(GameType.Quarterfinal, 12, 3, 0, 1),
    ];

    // Reseeded: by the place in the division first, 11, 2, 3, 14: best against worst
    const reseed = plan({ divisions: twoDivisions(6), advance: 4, pairing: "cross", bracket: "reseed", games });
    expect(pairs(reseed)).toEqual([[11, 14], [2, 3]]);

    // The tree: the winner of 1A-4B plays the winner of 2B-3A and the winner of 2A-3B the winner of 1B-4A
    const fixed = plan({ divisions: twoDivisions(6), advance: 4, pairing: "cross", bracket: "fixed", games });
    expect(pairs(fixed)).toEqual([[3, 14], [11, 2]]);
  });

  it("seeds the finalists of the divisions by the criteria", () => {
    // The same place, points, goal difference and goals: the seed before the tournament decides the home advantage
    const divisions: PlannerDivision[] = [
      { division: 1, rows: [{ id: 1, points: 9, goalDiff: 3, goalsFor: 6 }, { id: 2, points: 6, goalDiff: 0, goalsFor: 0 }] },
      { division: 2, rows: [{ id: 11, points: 9, goalDiff: 3, goalsFor: 6 }, { id: 12, points: 6, goalDiff: 0, goalsFor: 0 }] },
    ];
    const games = [game(GameType.Semifinal, 1, 2, 1, 0), game(GameType.Semifinal, 11, 12, 1, 0)];
    const base = { divisions, advance: 2, pairing: "division" as const, bracket: "fixed" as const, games };

    const a = plan({ ...base, seeds: new Map([[1, 5], [11, 2]]) });
    const b = plan({ ...base, seeds: new Map([[1, 2], [11, 5]]) });

    expect(pairs(a)).toEqual([[11, 1], [2, 12]]);
    expect(pairs(b)).toEqual([[1, 11], [2, 12]]);
  });

  it("plays the wild card in every division", () => {
    const bestOf = { ...ONE, [GameType.WildCard]: 1 };
    const first = plan({ divisions: twoDivisions(5), advance: 4, bestOf, pairing: "cross" });

    expect(types(first)).toEqual([GameType.WildCard]);
    expect(pairs(first)).toEqual([[4, 5], [14, 15]]);

    // 5 wins in A and 14 keeps the place in B
    const games = [game(GameType.WildCard, 4, 5, 0, 1), game(GameType.WildCard, 14, 15, 1, 0)];
    const second = plan({ divisions: twoDivisions(5), advance: 4, bestOf, pairing: "cross", games });

    expect(pairs(second)).toEqual([[1, 14], [2, 13], [11, 5], [12, 3]]);
  });

  it("waits for the wild card of both divisions", () => {
    const bestOf = { ...ONE, [GameType.WildCard]: 1 };
    const games = [game(GameType.WildCard, 4, 5, 0, 1), game(GameType.WildCard, 14, 15)];

    expect(plan({ divisions: twoDivisions(5), advance: 4, bestOf, pairing: "cross", games }).status).toBe("waiting");
  });
});

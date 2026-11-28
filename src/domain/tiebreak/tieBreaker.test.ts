import { describe, expect, it } from "vitest";
import { breakTies, type TieBreakGame } from "./tieBreaker";

/** The rows in the table order, from [id, points] pairs. */
function table(points: Array<[number, number]>) {
  return points.map(([id, p]) => ({ id, points: p }));
}

/** A game won in regulation: 3 points for the winner. */
function game(home: number, away: number, homeScore: number, awayScore: number): TieBreakGame {
  return {
    home,
    away,
    homeScore,
    awayScore,
    homePoints: homeScore > awayScore ? 3 : 0,
    awayPoints: awayScore > homeScore ? 3 : 0,
  };
}

const ids = (rows: Array<{ id: number }>) => rows.map((row) => row.id);
const byId = <T extends { id: number }>(rows: T[], id: number) => rows.find((row) => row.id === id)!;

describe("breakTies", () => {
  it("does not touch players without even points", () => {
    const rows = breakTies(table([[1, 6], [2, 3], [3, 0]]), [game(1, 2, 1, 0)]);

    expect(ids(rows)).toEqual([1, 2, 3]);
    expect(byId(rows, 2).reason).toBeNull();
    expect(byId(rows, 2).solved).toBe(true);
  });

  it("lets the mutual game decide between two players", () => {
    // 2 is ahead in the table, but 3 won the game between them
    const rows = breakTies(table([[1, 9], [2, 3], [3, 3]]), [game(3, 2, 1, 0)]);

    expect(ids(rows)).toEqual([1, 3, 2]);
    expect(byId(rows, 3).reason).toMatchObject({ type: "mutual-games", winner: 3, loser: 2 });
    expect(byId(rows, 2).solved).toBe(true);
    expect(byId(rows, 1).reason).toBeNull();
  });

  it("uses the goal difference of the mutual games after equal points", () => {
    // 2 beats 3, 3 beats 4, 4 beats 2: 3 points each
    const games = [game(2, 3, 5, 0), game(3, 4, 1, 0), game(4, 2, 1, 0)];
    const rows = breakTies(table([[2, 3], [3, 3], [4, 3]]), games);

    expect(ids(rows)).toEqual([2, 4, 3]);
    expect(byId(rows, 2).reason).toEqual({ type: "criterion", step: 2, criterion: "goalDiff" });
  });

  it("uses the goals scored after an equal goal difference", () => {
    // 2 beats 3 by 1-0, 3 beats 4 by 2-1, 4 beats 2 by 3-2: the goal difference is 0 for all of them
    const games = [game(2, 3, 1, 0), game(3, 4, 2, 1), game(4, 2, 3, 2)];
    const rows = breakTies(table([[2, 3], [3, 3], [4, 3]]), games);

    // Goals scored: 4 has 4, 2 has 3 and 3 has 2
    expect(ids(rows)).toEqual([4, 2, 3]);
    expect(byId(rows, 4).reason).toEqual({ type: "criterion", step: 3, criterion: "goalsFor" });
  });

  it("uses the seed, not an outside player, for tied players who have not played each other", () => {
    // Only 2-3 and 4-5 have been played: 2 and 4 win. 2 and 4, and 3 and 5, have no game between them
    const games = [game(2, 3, 5, 0), game(4, 5, 1, 0)];
    const seeds = new Map([[1, 1], [2, 4], [3, 2], [4, 3], [5, 5]]);
    const rows = breakTies(table([[1, 9], [2, 3], [3, 3], [4, 3], [5, 3]]), games, seeds);

    // The winners are ahead of the losers. The missing games are not replaced with games against the outside
    // players: the seed decides, 4 before 2, and 3 before 5
    expect(ids(rows)).toEqual([1, 4, 2, 3, 5]);
    expect(byId(rows, 4).reason).toEqual({ type: "seed" });
    expect(byId(rows, 3).reason).toEqual({ type: "seed" });
    expect(byId(rows, 2).reason).not.toEqual({ type: "outside-player", step: 4 });
    expect(byId(rows, 2).solved).toBe(true);
  });

  it("orders players with no games played yet by the seed", () => {
    const seeds = new Map([[1, 3], [2, 1], [3, 2]]);
    const rows = breakTies(table([[1, 0], [2, 0], [3, 0]]), [], seeds);

    expect(ids(rows)).toEqual([2, 3, 1]);
    expect(byId(rows, 2).reason).toEqual({ type: "seed" });
  });

  it("keeps the table order and marks the ranks unsolved with missing games and no seeds", () => {
    const games = [game(2, 3, 5, 0), game(4, 5, 1, 0)];
    const rows = breakTies(table([[1, 9], [2, 3], [3, 3], [4, 3], [5, 3]]), games);

    expect(ids(rows)).toEqual([1, 2, 4, 3, 5]);
    expect(byId(rows, 2).solved).toBe(false);
    expect(byId(rows, 2).reason).toEqual({ type: "unsolved" });
  });

  it("adds the games against the nearest outside player when everything else is even", () => {
    // 2, 3 and 4 are in a cycle of 1-0 wins, so they are even in everything. 1 beat them 1-0, 3-0 and 2-0.
    const games = [
      game(2, 3, 1, 0), game(3, 4, 1, 0), game(4, 2, 1, 0),
      game(1, 2, 1, 0), game(1, 3, 3, 0), game(1, 4, 2, 0),
    ];
    const rows = breakTies(table([[1, 9], [2, 3], [3, 3], [4, 3]]), games);

    // Against 1, 2 lost by 1, 4 by 2 and 3 by 3
    expect(ids(rows)).toEqual([1, 2, 4, 3]);
    expect(byId(rows, 2).reason).toEqual({ type: "outside-player", step: 4 });
    expect(byId(rows, 3).solved).toBe(true);
  });

  it("starts again with only their own games for the players who are still tied after a step", () => {
    // 2 beats 3, 4 and 5, so the points of the mini-group separate it. 3, 4 and 5 are in a cycle. The goal
    // difference of their own games is 3: +2, 5: 0, 4: -2. With the games against 2 it would be even (-3 each).
    const games = [
      game(2, 3, 5, 0), game(2, 4, 1, 0), game(2, 5, 3, 0),
      game(3, 4, 3, 0), game(4, 5, 1, 0), game(5, 3, 1, 0),
    ];
    const rows = breakTies(table([[2, 9], [3, 3], [4, 3], [5, 3]]), games);

    expect(ids(rows)).toEqual([2, 3, 5, 4]);
    expect(byId(rows, 3).reason).toEqual({ type: "criterion", step: 2, criterion: "goalDiff" });
  });

  it("uses the outside player closest in the table first", () => {
    // 3, 4 and 5 are even in everything between them. 1 and 2 are above them: 2 is the closest.
    // Against 2 they did 3: -1, 4: -2 and 5: -3, against 1 the other way round.
    const games = [
      game(3, 4, 1, 0), game(4, 5, 1, 0), game(5, 3, 1, 0),
      game(2, 3, 1, 0), game(2, 4, 2, 0), game(2, 5, 3, 0),
      game(1, 3, 3, 0), game(1, 4, 2, 0), game(1, 5, 1, 0),
    ];
    const rows = breakTies(table([[1, 12], [2, 9], [3, 3], [4, 3], [5, 3], [6, 0]]), games);

    expect(ids(rows)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(byId(rows, 3).reason).toEqual({ type: "outside-player", step: 4 });
  });

  it("uses the outside player below when nobody is above", () => {
    // 1, 2 and 3 are the best and even. 4 is the closest below them, 5 the next.
    const games = [
      game(1, 2, 1, 0), game(2, 3, 1, 0), game(3, 1, 1, 0),
      game(1, 4, 1, 0), game(2, 4, 2, 0), game(3, 4, 3, 0),
      game(1, 5, 3, 0), game(2, 5, 2, 0), game(3, 5, 1, 0),
    ];
    const rows = breakTies(table([[1, 3], [2, 3], [3, 3], [4, 1], [5, 0]]), games);

    expect(ids(rows)).toEqual([3, 2, 1, 4, 5]);
  });

  it("lets the seed decide when nothing else does", () => {
    const games = [game(2, 3, 1, 0), game(3, 4, 1, 0), game(4, 2, 1, 0)];
    const seeds = new Map([[2, 3], [3, 1], [4, 2]]);
    const rows = breakTies(table([[2, 3], [3, 3], [4, 3]]), games, seeds);

    expect(ids(rows)).toEqual([3, 4, 2]);
    expect(byId(rows, 3).reason).toEqual({ type: "seed" });
    expect(byId(rows, 2).solved).toBe(true);
  });

  it("keeps the table order and leaves the ranks unsolved without seeds", () => {
    const games = [game(2, 3, 1, 0), game(3, 4, 1, 0), game(4, 2, 1, 0)];
    const rows = breakTies(table([[2, 3], [3, 3], [4, 3]]), games);

    expect(ids(rows)).toEqual([2, 3, 4]);
    expect(byId(rows, 2).solved).toBe(false);
    expect(byId(rows, 3).reason).toEqual({ type: "unsolved" });
  });

  it("does not let seeds that are missing or equal settle the order", () => {
    const games = [game(2, 3, 1, 0), game(3, 4, 1, 0), game(4, 2, 1, 0)];

    const missing = breakTies(table([[2, 3], [3, 3], [4, 3]]), games, new Map([[2, 1], [3, 2]]));
    expect(ids(missing)).toEqual([2, 3, 4]);
    expect(missing.every((row) => !row.solved)).toBe(true);

    const equal = breakTies(table([[2, 3], [3, 3], [4, 3]]), games, new Map([[2, 1], [3, 1], [4, 2]]));
    expect(ids(equal)).toEqual([2, 3, 4]);
    expect(equal.every((row) => !row.solved)).toBe(true);
  });

  it("ignores games that have not been played", () => {
    const unplayed: TieBreakGame = { home: 3, away: 2, homeScore: 0, awayScore: 0, homePoints: 0, awayPoints: 0 };
    const rows = breakTies(table([[2, 3], [3, 3]]), [unplayed]);

    expect(ids(rows)).toEqual([2, 3]);
    expect(byId(rows, 2).solved).toBe(false);
  });

  it("keeps the other fields of the rows", () => {
    const rows = breakTies([{ id: 2, points: 3, name: "Aatu" }, { id: 3, points: 3, name: "Bertta" }], [game(3, 2, 1, 0)]);

    expect(byId(rows, 2).name).toBe("Aatu");
  });

  it("tells the score of a single mutual game in goals", () => {
    const rows = breakTies(table([[1, 9], [2, 3], [3, 3]]), [game(3, 2, 2, 1)]);

    const expected = { type: "mutual-games", winner: 3, loser: 2, games: 1, score: { winner: 2, loser: 1 } };
    expect(byId(rows, 3).reason).toEqual(expected);
    expect(byId(rows, 2).reason).toEqual(expected);
  });

  it("tells the score of several mutual games in points", () => {
    // Two games between the players: 3 wins both, so 6 points against 0
    const games = [game(3, 2, 2, 1), game(2, 3, 0, 1)];
    const rows = breakTies(table([[2, 6], [3, 6]]), games);

    expect(ids(rows)).toEqual([3, 2]);
    expect(byId(rows, 3).reason).toEqual({
      type: "mutual-games",
      winner: 3,
      loser: 2,
      games: 2,
      score: { winner: 6, loser: 0 },
    });
  });
});

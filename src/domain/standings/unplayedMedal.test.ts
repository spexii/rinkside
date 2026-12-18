import { describe, expect, it } from "vitest";
import type { TableRow } from "./divisionTable";
import { suggestOrder } from "./unplayedMedal";

function row(id: number, place: number, points: number, goalDiff = 0, goalsFor = 0): TableRow {
  return { id, place, points, goalDiff, goalsFor, goalsAgainst: goalsFor - goalDiff, games: 0, wins: 0, losses: 0, overtimeWins: 0, overtimeLosses: 0, disqualified: false, reason: null, solved: true } as unknown as TableRow;
}
const game = (home: number, away: number, homeScore: number, awayScore: number, homePoints: number, awayPoints: number) => ({ home, away, homeScore, awayScore, homePoints, awayPoints });

describe("suggestOrder", () => {
  // The first has the better division place and points, which the games between them must not follow
  const a = row(1, 2, 20, 5, 30);
  const b = row(2, 3, 12, 0, 20);

  it("follows the one game between them over the table", () => {
    expect(suggestOrder(a, b, [game(1, 2, 1, 3, 0, 3)])).toEqual({ winner: 2, loser: 1, how: { type: "mutual-games", games: 1, score: { winner: 3, loser: 1 } } });
  });

  it("compares the points when they met more than once, so an overtime win counts less", () => {
    const suggestion = suggestOrder(a, b, [game(1, 2, 2, 1, 3, 0), game(2, 1, 4, 3, 2, 1)]);
    expect(suggestion).toEqual({ winner: 1, loser: 2, how: { type: "mutual-games", games: 2, score: { winner: 4, loser: 2 } } });
  });

  it("falls to the goal difference of their games when the points are even", () => {
    const suggestion = suggestOrder(a, b, [game(1, 2, 5, 1, 3, 0), game(2, 1, 2, 1, 3, 0)]);
    expect(suggestion).toMatchObject({ winner: 1, how: { type: "mutual-criterion", criterion: "goalDiff" } });
  });

  it("uses the regular season when they did not meet", () => {
    expect(suggestOrder(b, a, [])).toEqual({ winner: 1, loser: 2, how: { type: "season", criterion: "points" } });
  });

  it("uses the seed when everything is even and the seeds differ, otherwise nobody", () => {
    const x = row(1, 2, 10, 2, 8);
    const y = row(2, 2, 10, 2, 8);
    expect(suggestOrder(x, y, [], new Map([[1, 5], [2, 3]]))).toMatchObject({ winner: 2, how: { type: "season", criterion: "seed" } });
    expect(suggestOrder(x, y, [])).toBeNull();
    expect(suggestOrder(x, y, [], new Map([[1, 4], [2, 4]]))).toBeNull();
  });

  it("is null for games that were even in every way and no seed", () => {
    const x = row(1, 2, 10, 2, 8);
    const y = row(2, 2, 10, 2, 8);
    expect(suggestOrder(x, y, [game(1, 2, 2, 1, 3, 0), game(2, 1, 2, 1, 3, 0)])).toBeNull();
  });
});

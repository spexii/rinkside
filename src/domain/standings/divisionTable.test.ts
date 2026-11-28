import { describe, expect, it } from "vitest";
import { WinType } from "../scoring/points";
import { divisionTable, type StandingsGame } from "./divisionTable";

let nextGame = 1;

/** A played game, by default won by the home entry in regulation. */
function game(
  home: number,
  away: number,
  homeScore: number,
  awayScore: number,
  extra: Partial<StandingsGame> = {},
): StandingsGame {
  return { id: nextGame++, home, away, homeScore, awayScore, winType: WinType.Regulation, played: true, ...extra };
}

const entries = (...ids: number[]) => ids.map((id) => ({ id }));
const ids = (rows: Array<{ id: number }>) => rows.map((row) => row.id);
const row = <T extends { id: number }>(rows: T[], id: number) => rows.find((r) => r.id === id)!;

describe("divisionTable", () => {
  it("counts games, results, goals and points", () => {
    const rows = divisionTable(entries(1, 2, 3), [
      game(1, 2, 4, 1),
      game(2, 3, 3, 2, { winType: WinType.Overtime }),
      game(3, 1, 0, 2),
    ]);

    expect(row(rows, 1)).toMatchObject({
      games: 2, wins: 2, overtimeWins: 0, overtimeLosses: 0, losses: 0,
      goalsFor: 6, goalsAgainst: 1, goalDiff: 5, points: 6,
    });
    expect(row(rows, 2)).toMatchObject({
      games: 2, wins: 0, overtimeWins: 1, overtimeLosses: 0, losses: 1,
      goalsFor: 4, goalsAgainst: 6, goalDiff: -2, points: 2,
    });
    expect(row(rows, 3)).toMatchObject({
      games: 2, wins: 0, overtimeWins: 0, overtimeLosses: 1, losses: 1,
      goalsFor: 2, goalsAgainst: 5, goalDiff: -3, points: 1,
    });
  });

  it("counts a win in a shootout like a win in overtime", () => {
    const rows = divisionTable(entries(1, 2), [game(1, 2, 2, 1, { winType: WinType.Shootout })]);

    expect(row(rows, 1)).toMatchObject({ overtimeWins: 1, points: 2 });
    expect(row(rows, 2)).toMatchObject({ overtimeLosses: 1, points: 1 });
  });

  it("orders by points and numbers the places", () => {
    const rows = divisionTable(entries(1, 2, 3), [game(3, 1, 1, 0), game(3, 2, 1, 0), game(2, 1, 1, 0)]);

    expect(ids(rows)).toEqual([3, 2, 1]);
    expect(rows.map((r) => r.place)).toEqual([1, 2, 3]);
  });

  it("lists the entries with no games, in the order they were given", () => {
    const rows = divisionTable(entries(1, 2, 3), []);

    expect(ids(rows)).toEqual([1, 2, 3]);
    expect(row(rows, 2)).toMatchObject({ games: 0, points: 0, goalDiff: 0 });
  });

  it("lets the mutual game decide between entries with even points", () => {
    // 1 and 2 both have 3 points, and 2 beat 1
    const rows = divisionTable(entries(1, 2, 3), [game(1, 3, 1, 0), game(2, 1, 1, 0)]);

    expect(ids(rows)).toEqual([2, 1, 3]);
    expect(row(rows, 2).reason).toMatchObject({ type: "mutual-games", winner: 2, loser: 1 });
    expect(row(rows, 3).reason).toBeNull();
  });

  it("uses the seed when nothing else separates entries with even points", () => {
    const games = [game(1, 2, 1, 0), game(2, 3, 1, 0), game(3, 1, 1, 0)];
    const rows = divisionTable(entries(1, 2, 3), games, { seeds: new Map([[1, 3], [2, 1], [3, 2]]) });

    expect(ids(rows)).toEqual([2, 3, 1]);
    expect(row(rows, 2).reason).toEqual({ type: "seed" });
    expect(row(rows, 1).solved).toBe(true);
  });

  it("marks the places unsolved when the seed is not known either", () => {
    const games = [game(1, 2, 1, 0), game(2, 3, 1, 0), game(3, 1, 1, 0)];
    const rows = divisionTable(entries(1, 2, 3), games);

    expect(ids(rows)).toEqual([1, 2, 3]);
    expect(rows.every((r) => !r.solved)).toBe(true);
  });

  it("leaves out games that were not played, voided or walkovers", () => {
    const rows = divisionTable(entries(1, 2), [
      game(1, 2, 0, 0, { played: false }),
      game(1, 2, 5, 0, { voided: true }),
      game(1, 2, 1, 0, { winType: WinType.Walkover }),
      game(2, 1, 2, 1),
    ]);

    expect(row(rows, 2)).toMatchObject({ games: 1, wins: 1, points: 3, goalsFor: 2 });
    expect(row(rows, 1)).toMatchObject({ games: 1, losses: 1, points: 0 });
  });

  it("counts only the games between the given entries", () => {
    // 9 is not in the group: the game against 9 does not count
    const rows = divisionTable(entries(1, 2), [game(1, 9, 5, 0), game(1, 2, 1, 0)]);

    expect(row(rows, 1)).toMatchObject({ games: 1, goalsFor: 1, points: 3 });
  });

  it("uses the points system it is given", () => {
    const system = { winRegulation: 2, winOvertime: 2, lossOvertime: 1, lossRegulation: 0 };
    const rows = divisionTable(entries(1, 2), [game(1, 2, 3, 2, { winType: WinType.Overtime })], { pointsSystem: system });

    expect(row(rows, 1).points).toBe(2);
    expect(row(rows, 2).points).toBe(1);
  });

  it("puts a disqualified entry last without comparing it with anybody", () => {
    // 1 is disqualified but has the most points, and 2 and 3 are tied with it
    const games = [game(1, 2, 1, 0), game(1, 3, 1, 0), game(2, 3, 1, 0), game(3, 2, 1, 0)];
    const rows = divisionTable([{ id: 1, disqualified: true }, { id: 2 }, { id: 3 }], games);

    expect(ids(rows)).toEqual([2, 3, 1]);
    expect(row(rows, 1)).toMatchObject({ disqualified: true, reason: null, solved: true });
    expect(rows.map((r) => r.place)).toEqual([1, 2, 3]);
  });

  it("keeps a disqualified entry in its place when asked, for a bracket that is drawn already", () => {
    const games = [game(1, 2, 1, 0), game(1, 3, 1, 0), game(2, 3, 1, 0)];
    const rows = divisionTable([{ id: 1, disqualified: true }, { id: 2 }, { id: 3 }], games, { keepDisqualified: true });

    expect(ids(rows)).toEqual([1, 2, 3]);
  });

  it("does not change the entries or the games it is given", () => {
    const given = entries(1, 2);
    const games = [game(1, 2, 1, 0)];
    divisionTable(given, games);

    expect(given).toEqual([{ id: 1 }, { id: 2 }]);
    expect(games).toHaveLength(1);
  });
});

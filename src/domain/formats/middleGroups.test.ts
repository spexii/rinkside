import { describe, expect, it } from "vitest";
import { seededRng } from "../random";
import { middleGroupGames, planMiddleGroups, rankMiddleGroup, type DivisionStats, type MiddleTableRow } from "./middleGroups";

function row(id: number, games = 3, points = 0, goalDiff = 0, goalsFor = 0, extra: Partial<MiddleTableRow> = {}): MiddleTableRow {
  return { id, games, points, goalDiff, goalsFor, solved: true, ...extra };
}

/** A division of the entries in the table order. */
const division = (ids: number[], extra: Partial<MiddleTableRow> = {}) => ids.map((id) => row(id, 3, 30 - id, 0, 0, extra));

const tables = (a: number[], b: number[]) => new Map([[1, division(a)], [2, division(b)]]);

describe("planMiddleGroups", () => {
  it("sends the three best of every division to the upper group, interleaved by place", () => {
    const plan = planMiddleGroups("two_divisions_middle", 3, tables([1, 2, 3, 4, 5], [11, 12, 13, 14, 15]));

    expect(plan.error).toBeNull();
    if (plan.error !== null) return;
    expect(plan.groups.upper).toEqual([1, 11, 2, 12, 3, 13]);
    expect(plan.groups.lower).toEqual([4, 14, 5, 15]);
  });

  it("tells how each entry did in the division, per game", () => {
    const t = new Map([
      [1, [row(1, 4, 10, 4, 8), row(2, 4, 8, -2, 2), row(3, 4, 6, 0, 4), row(4, 4, 0, -2, 1)]],
      [2, [row(11, 2, 6, 2, 4), row(12, 2, 4, 0, 2), row(13, 2, 2, -1, 1), row(14, 2, 0, -1, 0)]],
    ]);
    const plan = planMiddleGroups("two_divisions_middle", 3, t);

    if (plan.error !== null) throw new Error("plan");
    expect(plan.stats.get(1)).toEqual({ place: 0, points: 2.5, goalDiff: 1, goalsFor: 2 });
    expect(plan.stats.get(14)).toEqual({ place: 3, points: 0, goalDiff: -0.5, goalsFor: 0 });
  });

  it("leaves a disqualified entry out and moves the next ones up", () => {
    const t = new Map([
      [1, [row(1, 3, 9, 0, 0, { disqualified: true }), ...division([2, 3, 4, 5])]],
      [2, division([11, 12, 13, 14])],
    ]);
    const plan = planMiddleGroups("two_divisions_middle", 3, t);

    if (plan.error !== null) throw new Error("plan");
    expect(plan.groups.upper).toEqual([2, 11, 3, 12, 4, 13]);
    expect(plan.groups.lower).toEqual([5, 14]);
  });

  it("needs four entries in every division", () => {
    const plan = planMiddleGroups("two_divisions_middle", 3, tables([1, 2, 3], [11, 12, 13, 14, 15]));

    expect(plan.error).toEqual({ code: "division-too-small", problems: [{ division: 1, size: 3, minimum: 4 }] });
  });

  it("is refused when a place that decides the upper group is not solved", () => {
    const t = new Map([
      [1, [row(1), row(2), row(3), row(4, 3, 0, 0, 0, { solved: false })]],
      [2, division([11, 12, 13, 14])],
    ]);

    expect(planMiddleGroups("two_divisions_middle", 3, t).error).toEqual({ code: "unsolved-place" });
  });

  it("does not mind an unsolved place far below the upper group", () => {
    const t = new Map([
      [1, [...division([1, 2, 3, 4]), row(5, 3, 0, 0, 0, { solved: false })]],
      [2, division([11, 12, 13, 14])],
    ]);

    expect(planMiddleGroups("two_divisions_middle", 3, t).error).toBeNull();
  });

  it("refuses a format without middle groups", () => {
    expect(planMiddleGroups("two_divisions_nhl", 4, tables([1, 2, 3, 4, 5], [11, 12, 13, 14, 15])).error).toEqual({ code: "no-middle-groups" });
  });

  it("needs entries for the lower group", () => {
    // Four in each division and four advance from each: nobody is left for the lower group
    const plan = planMiddleGroups("two_divisions_middle", 4, tables([1, 2, 3, 4], [11, 12, 13, 14]));

    expect(plan.error).toEqual({ code: "too-few-players" });
  });
});

describe("rankMiddleGroup", () => {
  const stats = (entries: Array<[number, DivisionStats]>) => new Map(entries);

  it("ranks by place, then points, goal difference and goals per game", () => {
    const s = stats([
      [1, { place: 0, points: 2, goalDiff: 1, goalsFor: 3 }],
      [2, { place: 0, points: 2, goalDiff: 2, goalsFor: 1 }],
      [3, { place: 1, points: 3, goalDiff: 5, goalsFor: 9 }],
      [4, { place: 0, points: 2.5, goalDiff: 0, goalsFor: 0 }],
    ]);

    // The best of the divisions first: 4 has the most points per game, then 2 has the better goal difference than 1
    expect(rankMiddleGroup([1, 2, 3, 4], s, seededRng(1))).toEqual([4, 2, 1, 3]);
  });

  it("draws the order of entries that are equal in everything", () => {
    const equal = { place: 0, points: 1, goalDiff: 0, goalsFor: 0 };
    const s = stats([[1, equal], [2, equal], [3, equal]]);
    const orders = new Set(Array.from({ length: 30 }, (_, seed) => rankMiddleGroup([1, 2, 3], s, seededRng(seed)).join()));

    expect(orders.size).toBeGreaterThan(1);
  });
});

describe("middleGroupGames", () => {
  const stats = (ids: number[]) => new Map(ids.map((id, index): [number, DivisionStats] => [id, { place: Math.floor(index / 2), points: 1, goalDiff: 0, goalsFor: 0 }]));
  const key = (a: number, b: number) => `${Math.min(a, b)}-${Math.max(a, b)}`;

  it("creates only the games the entries have not played yet", () => {
    const ids = [1, 11, 2, 12, 3, 13];
    // The entries of the same division have met: 1-2, 1-3, 2-3 and 11-12, 11-13, 12-13
    const played: Array<[number, number]> = [[1, 2], [1, 3], [2, 3], [11, 12], [11, 13], [12, 13]];
    const games = middleGroupGames(ids, stats(ids), played, seededRng(3));

    // 15 pairs in the group, 6 played: 9 games, all between the divisions
    expect(games).toHaveLength(9);
    expect(new Set(games.map((g) => key(g.home, g.away))).size).toBe(9);
    for (const game of games) {
      expect(played.some(([a, b]) => key(a, b) === key(game.home, game.away))).toBe(false);
    }
  });

  it("shares the home games evenly by the new games alone", () => {
    const ids = [1, 11, 2, 12, 3, 13];
    const played: Array<[number, number]> = [[1, 2], [1, 3], [2, 3], [11, 12], [11, 13], [12, 13]];

    for (let seed = 1; seed <= 10; seed++) {
      const games = middleGroupGames(ids, stats(ids), played, seededRng(seed));
      const home = new Map(ids.map((id) => [id, 0]));
      for (const g of games) home.set(g.home, home.get(g.home)! + 1);

      // Everybody plays 3 games, so 1 or 2 at home
      for (const count of home.values()) {
        expect(count).toBeGreaterThanOrEqual(1);
        expect(count).toBeLessThanOrEqual(2);
      }
    }
  });

  it("gives the extra home game to the better ranked entries", () => {
    const ids = [1, 11, 2, 12];
    // Everybody has three games, the two best of the ranking get two at home. 1 and 11 are of the best place.
    const games = middleGroupGames(ids, stats(ids), [], seededRng(5));
    const home = new Map(ids.map((id) => [id, 0]));
    for (const g of games) home.set(g.home, home.get(g.home)! + 1);

    expect(home.get(1)! + home.get(11)!).toBe(4);
    expect(home.get(2)! + home.get(12)!).toBe(2);
  });

  it("has no games when everybody has met", () => {
    const ids = [1, 2, 3];

    expect(middleGroupGames(ids, stats(ids), [[1, 2], [1, 3], [2, 3]], seededRng(1))).toEqual([]);
  });
});

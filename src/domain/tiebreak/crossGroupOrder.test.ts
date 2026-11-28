import { describe, expect, it } from "vitest";
import { decidingCriterion, orderAcrossGroups, type CrossGroupRow } from "./crossGroupOrder";

function row(id: number, position: number, points: number, goalDiff = 0, goalsFor = 0): CrossGroupRow {
  return { id, position, points, goalDiff, goalsFor };
}

const ids = (rows: CrossGroupRow[]) => rows.map((r) => r.id);

describe("orderAcrossGroups", () => {
  it("puts the place in the group first", () => {
    // 1 has the most points but is only second in the group
    expect(ids(orderAcrossGroups([row(1, 2, 30), row(2, 1, 10)]))).toEqual([2, 1]);
  });

  it("then uses points, goal difference and goals scored", () => {
    const rows = [row(1, 1, 9, 2, 5), row(2, 1, 12, 0, 0), row(3, 1, 9, 4, 1), row(4, 1, 9, 2, 8)];

    expect(ids(orderAcrossGroups(rows))).toEqual([2, 3, 4, 1]);
  });

  it("uses the seed of the entry last", () => {
    const rows = [row(1, 1, 9, 2, 5), row(2, 1, 9, 2, 5), row(3, 1, 9, 2, 5)];

    // 3 has no seed and comes last
    expect(ids(orderAcrossGroups(rows, new Map([[1, 3], [2, 1]])))).toEqual([2, 1, 3]);
  });

  it("uses the other criteria when there is no place in the group", () => {
    const rows: CrossGroupRow[] = [
      { id: 1, points: 3, goalDiff: 0, goalsFor: 0 },
      { id: 2, points: 6, goalDiff: 0, goalsFor: 0 },
    ];

    expect(ids(orderAcrossGroups(rows))).toEqual([2, 1]);
  });

  it("does not change the rows it is given", () => {
    const rows = [row(1, 2, 30), row(2, 1, 10)];
    orderAcrossGroups(rows);

    expect(ids(rows)).toEqual([1, 2]);
  });
});

describe("decidingCriterion", () => {
  const rows = [
    row(1, 1, 9, 2, 5), row(2, 1, 12), row(3, 1, 9, 4, 1), row(4, 1, 9, 2, 8),
    row(5, 1, 9, 2, 5), row(6, 2, 1),
  ];

  it("tells which criterion separated the player from the others of the same place", () => {
    expect(decidingCriterion(rows[1], rows)).toBe("points");
    expect(decidingCriterion(rows[2], rows)).toBe("goalDiff");
    expect(decidingCriterion(rows[3], rows)).toBe("goalsFor");
    expect(decidingCriterion(rows[0], rows)).toBe("seed");
  });

  it("is null for a player who was not tied", () => {
    expect(decidingCriterion(rows[5], rows)).toBeNull();
  });
});

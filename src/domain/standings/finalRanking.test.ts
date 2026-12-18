import { describe, expect, it } from "vitest";
import { finalRanking, type DivisionStandings, type PlayoffSeries } from "./finalRanking";
import type { TableRow } from "./divisionTable";

/** A row of a table with the stats that matter for the ranking. */
function tableRow(id: number, place: number, points: number, goalDiff = 0, goalsFor = 0, disqualified = false): TableRow {
  return {
    id, place, games: 0, wins: 0, overtimeWins: 0, overtimeLosses: 0, losses: 0,
    goalsFor, goalsAgainst: goalsFor - goalDiff, goalDiff, points,
    disqualified, reason: null, solved: true,
  };
}

const series = (first: number, second: number, winner: number | null): PlayoffSeries => ({ first, second, winner });

/** Two divisions of four. A: 1-4, B: 5-8. */
const divisions: DivisionStandings[] = [
  { division: 1, rows: [tableRow(1, 1, 12, 8, 14), tableRow(2, 2, 9, 3, 10), tableRow(3, 3, 6, -2, 8), tableRow(4, 4, 0, -9, 3)] },
  { division: 2, rows: [tableRow(5, 1, 12, 6, 12), tableRow(6, 2, 9, 3, 10), tableRow(7, 3, 6, 1, 9), tableRow(8, 4, 0, -10, 2)] },
];

const playoffs = {
  semifinals: [series(1, 6, 1), series(5, 2, 5)],
  final: series(1, 5, 1),
  bronze: series(6, 2, 2),
};

function ready(result: ReturnType<typeof finalRanking>) {
  if (result.status !== "ready") throw new Error("not ready: " + result.reason);
  return result;
}

describe("finalRanking", () => {
  it("places the medals from the final and the bronze game and the rest by the place in the division", () => {
    const { ranking } = ready(finalRanking(divisions, playoffs));

    expect(ranking.map((r) => [r.rank, r.id])).toEqual([
      [1, 1], [2, 5], [3, 2], [4, 6],
      // The third places of both divisions: 7 has the same points as 3, but the goal difference of 3 is worse
      [5, 7], [6, 3],
      // The fourth places: the goal difference of 4 (-9) is better than that of 8 (-10)
      [7, 4], [8, 8],
    ]);
    expect(ranking[0].basis).toEqual({ type: "final-winner" });
    expect(ranking[1].basis).toEqual({ type: "final-loser" });
    expect(ranking[2].basis).toEqual({ type: "bronze-winner" });
    expect(ranking[3].basis).toEqual({ type: "bronze-loser" });
  });

  it("tells the division and the place in it", () => {
    const { ranking } = ready(finalRanking(divisions, playoffs));
    const seven = ranking.find((r) => r.id === 7)!;

    expect(seven).toMatchObject({ division: 2, divisionPlace: 3 });
  });

  it("compares the entries with the same place in different divisions and tells what decided", () => {
    const { ranking } = ready(finalRanking(divisions, playoffs));
    const seven = ranking.find((r) => r.id === 7)!;
    const three = ranking.find((r) => r.id === 3)!;

    // Same points (6): the goal difference decides
    expect(seven.basis).toMatchObject({ type: "division-place", place: 3, compared: { deciding: "goalDiff", points: 6, goalDiff: 1, goalsFor: 9 } });
    expect(three.basis).toMatchObject({ type: "division-place", compared: { deciding: "goalDiff", goalDiff: -2 } });
  });

  it("does not compare an entry that is alone with its place", () => {
    const one = [{ division: 1, rows: [tableRow(1, 1, 9), tableRow(2, 2, 6), tableRow(3, 3, 3), tableRow(4, 4, 0)] }];
    const { ranking } = ready(finalRanking(one, { semifinals: [series(1, 4, 1), series(2, 3, 2)], final: series(1, 2, 1), bronze: series(4, 3, 3) }));

    expect(ranking.map((r) => r.id)).toEqual([1, 2, 3, 4]);
    expect(ranking.every((r) => r.basis.type !== "division-place")).toBe(true);
  });

  it("uses the seed when everything else is even", () => {
    const even: DivisionStandings[] = [
      { division: 1, rows: [tableRow(1, 1, 9), tableRow(2, 2, 6), tableRow(3, 3, 3, 0, 5), tableRow(4, 4, 0)] },
      { division: 2, rows: [tableRow(5, 1, 9), tableRow(6, 2, 6), tableRow(7, 3, 3, 0, 5), tableRow(8, 4, 0)] },
    ];
    const seeds = new Map([[3, 6], [7, 2]]);
    const { ranking } = ready(finalRanking(even, playoffs, { seeds }));

    const seven = ranking.find((r) => r.id === 7)!;
    expect(ranking.findIndex((r) => r.id === 7)).toBeLessThan(ranking.findIndex((r) => r.id === 3));
    expect(seven.basis).toMatchObject({ compared: { deciding: "seed", seed: 2 } });
  });

  it("is not ready without two decided semifinals", () => {
    expect(finalRanking(divisions, { semifinals: [series(1, 6, 1)] }).status).toBe("not-ready");
    expect(finalRanking(divisions, { semifinals: [series(1, 6, 1), series(5, 2, null)] }).status).toBe("not-ready");
    expect(finalRanking(divisions, { semifinals: [] }).status).toBe("not-ready");
  });

  it("leaves the medal places open when the medal games are not played, and starts the rest from 5", () => {
    const result = ready(finalRanking(divisions, { semifinals: playoffs.semifinals }));

    // The winners of the semifinals play the final, the losers the bronze game
    expect(result.pendingMedalGames).toEqual({ final: [1, 5], bronze: [6, 2] });
    expect(result.ranking.map((r) => r.rank)).toEqual([5, 6, 7, 8]);
    expect(result.ranking.map((r) => r.id)).toEqual([7, 3, 4, 8]);
  });

  it("settles the final but leaves the bronze game open", () => {
    const result = ready(finalRanking(divisions, { semifinals: playoffs.semifinals, final: playoffs.final }));

    expect(result.pendingMedalGames).toEqual({ final: [], bronze: [6, 2] });
    expect(result.ranking.slice(0, 2).map((r) => [r.rank, r.id])).toEqual([[1, 1], [2, 5]]);
    expect(result.ranking[2].rank).toBe(5);
  });

  it("places the losers of the semifinals by the decision when there is no bronze game", () => {
    const how = { type: "chosen" as const };
    const result = ready(finalRanking(divisions, { semifinals: playoffs.semifinals, final: playoffs.final }, { unplayedBronze: { order: [2, 6], how } }));

    expect(result.pendingMedalGames).toEqual({ final: [], bronze: [] });
    expect(result.ranking.slice(0, 4).map((r) => [r.rank, r.id])).toEqual([[1, 1], [2, 5], [3, 2], [4, 6]]);
    expect(result.ranking[2].basis).toEqual({ type: "bronze-unplayed", how });
    expect(result.ranking[4].rank).toBe(5);
  });

  it("ignores a decision that is not about the losers of the semifinals", () => {
    const result = ready(finalRanking(divisions, { semifinals: playoffs.semifinals, final: playoffs.final }, { unplayedBronze: { order: [3, 4], how: { type: "chosen" } } }));
    expect(result.pendingMedalGames.bronze).toEqual([6, 2]);
  });

  it("has nothing pending when both medal games are played", () => {
    expect(ready(finalRanking(divisions, playoffs)).pendingMedalGames).toEqual({ final: [], bronze: [] });
  });

  it("orders the rest by the upper and the lower middle group when there are middle groups", () => {
    const middleGroups = {
      upper: [tableRow(1, 1, 12), tableRow(2, 2, 9), tableRow(6, 3, 6), tableRow(5, 4, 3)],
      lower: [tableRow(8, 1, 9), tableRow(4, 2, 6), tableRow(3, 3, 3), tableRow(7, 4, 0)],
    };
    const { ranking } = ready(finalRanking(divisions, playoffs, { middleGroups }));

    // 1, 5, 2 and 6 are placed by the playoffs. Then the lower group, all of whom are left.
    expect(ranking.map((r) => r.id)).toEqual([1, 5, 2, 6, 8, 4, 3, 7]);
    expect(ranking[4].basis).toEqual({ type: "middle-group", group: "lower", place: 1, points: 9 });
  });

  it("puts the places of the upper group before the lower group", () => {
    const middleGroups = {
      upper: [tableRow(3, 1, 12), tableRow(7, 2, 9), tableRow(1, 3, 6), tableRow(5, 4, 3)],
      lower: [tableRow(8, 1, 9), tableRow(4, 2, 6), tableRow(2, 3, 3), tableRow(6, 4, 0)],
    };
    const { ranking } = ready(finalRanking(divisions, playoffs, { middleGroups }));

    expect(ranking.slice(4).map((r) => [r.id, r.basis.type === "middle-group" ? r.basis.group : null])).toEqual([
      [3, "upper"], [7, "upper"], [8, "lower"], [4, "lower"],
    ]);
  });

  it("puts a disqualified entry last, without a division place", () => {
    const withDisqualified: DivisionStandings[] = [
      { division: 1, rows: [tableRow(1, 1, 12, 8, 14), tableRow(2, 2, 9, 3, 10), tableRow(4, 3, 0, -9, 3), tableRow(3, 4, 6, -2, 8, true)] },
      divisions[1],
    ];
    const { ranking } = ready(finalRanking(withDisqualified, playoffs));

    expect(ranking.at(-1)).toMatchObject({ id: 3, rank: 8, disqualified: true, basis: { type: "disqualified" } });
    expect(ranking).toHaveLength(8);
  });

  it("lists a disqualified entry once, in its playoff place", () => {
    const rows: DivisionStandings[] = [
      { division: 1, rows: [tableRow(1, 1, 12), tableRow(2, 2, 9, 0, 0, true), tableRow(3, 3, 6), tableRow(4, 4, 0)] },
      divisions[1],
    ];
    const { ranking } = ready(finalRanking(rows, playoffs));

    expect(ranking.filter((r) => r.id === 2)).toHaveLength(1);
    expect(ranking.find((r) => r.id === 2)).toMatchObject({ rank: 3, disqualified: true, basis: { type: "bronze-winner" } });
    expect(new Set(ranking.map((r) => r.rank)).size).toBe(ranking.length);
  });
});

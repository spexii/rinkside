import { describe, expect, it } from "vitest";
import { awardRankingPoints, topScorers, trophiesOf } from "./closing";
import { compensationCandidates, type PastTournament } from "./compensation";
import { entrySeeds, rankEntries, tournamentsBefore, type RankedTournament } from "./allTimeRanking";

const day = (n: number) => new Date(Date.UTC(2026, 0, n));

function tournament(id: number, startDay: number, results: Array<[number, number]>): RankedTournament {
  return { id, startDate: day(startDay), results: results.map(([entry, points]) => ({ entry, points })) };
}

describe("rankEntries", () => {
  const five = [
    tournament(1, 1, [[1, 1000], [2, 800]]),
    tournament(2, 2, [[1, 800], [2, 1000]]),
    tournament(3, 3, [[1, 1000], [2, 600]]),
    tournament(4, 4, [[1, 600], [2, 1000]]),
    tournament(5, 5, [[1, 100], [2, 100], [3, 1000]]),
  ];

  it("weights the last four tournaments 1, 0.75, 0.5 and 0.25, the newest counting most", () => {
    const rows = rankEntries(five);

    // The window is 5, 4, 3, 2 (the first tournament is out)
    const one = rows.find((r) => r.id === 1)!;
    expect(one.totalPoints).toBe(100 * 1 + 600 * 0.75 + 1000 * 0.5 + 800 * 0.25);
    expect(one.points.map((p) => p.tournament)).toEqual([5, 4, 3, 2]);
  });

  it("orders by total points and numbers the ranks", () => {
    const rows = rankEntries(five);

    // 2: 1400, 1: 1250, 3: 1000
    expect(rows.map((r) => [r.id, r.rank])).toEqual([[2, 1], [1, 2], [3, 3]]);
    expect(rows.every((r) => r.ranked)).toBe(true);
  });

  it("puts the entry with more points in the newest tournament first when the totals are equal", () => {
    const rows = rankEntries([tournament(1, 1, [[1, 200], [2, 100]]), tournament(2, 2, [[1, 100], [2, 400]])], {
      config: { weights: [1, 0.5], compensationPoints: 600 },
    });

    // 1: 100 + 100 = 200, 2: 400 + 50 = 450
    expect(rows.map((r) => r.id)).toEqual([2, 1]);

    const equal = rankEntries([tournament(1, 1, [[1, 300], [2, 0]]), tournament(2, 2, [[1, 0], [2, 150]])], {
      config: { weights: [1, 0.5], compensationPoints: 600 },
    });
    // Both 150, 2 got them in the newest tournament
    expect(equal.map((r) => r.id)).toEqual([2, 1]);
  });

  it("lists an entry that only has points from before the window with a total of zero", () => {
    const old = [tournament(1, 1, [[7, 500]]), ...[2, 3, 4, 5].map((id) => tournament(id, id, [[1, 100]]))];
    const rows = rankEntries(old);

    const seven = rows.find((r) => r.id === 7)!;
    expect(seven).toMatchObject({ totalPoints: 0, ranked: true });
    expect(seven.rank).toBe(2);
  });

  it("follows the order of the tournaments by date, not by the list", () => {
    const rows = rankEntries([...five].reverse());

    expect(rows.map((r) => r.id)).toEqual([2, 1, 3]);
  });

  it("lists only the entries asked for, and the ones without points last as unranked in the order given", () => {
    const rows = rankEntries(five, { include: [30, 1, 20] });

    expect(rows.map((r) => [r.id, r.rank, r.ranked])).toEqual([[1, 1, true], [30, 2, false], [20, 3, false]]);
    expect(rows[1].totalPoints).toBe(0);
  });

  it("has no ranking without tournaments", () => {
    expect(rankEntries([])).toEqual([]);
    expect(rankEntries([], { include: [1, 2] }).map((r) => r.ranked)).toEqual([false, false]);
  });

  it("uses the settings it is given", () => {
    const rows = rankEntries(five, { config: { weights: [1], compensationPoints: 600 } });

    expect(rows.map((r) => r.id)).toEqual([3, 1, 2]);
    expect(rows[0].points).toHaveLength(1);
  });
});

describe("tournamentsBefore", () => {
  const all = [tournament(1, 1, []), tournament(2, 2, []), tournament(3, 2, []), tournament(4, 3, [])];

  it("leaves out the tournament itself and everything later", () => {
    expect(tournamentsBefore(all, all[2]).map((t) => t.id)).toEqual([1, 2]);
    expect(tournamentsBefore(all, all[0])).toEqual([]);
    expect(tournamentsBefore(all, all[3]).map((t) => t.id)).toEqual([1, 2, 3]);
  });

  it("gives the ranking as it was when the tournament started", () => {
    const rows = rankEntries(tournamentsBefore(
      [tournament(1, 1, [[1, 100]]), tournament(2, 2, [[2, 100]]), tournament(3, 3, [[3, 100]])],
      { id: 3, startDate: day(3) },
    ));

    expect(rows.map((r) => r.id).sort()).toEqual([1, 2]);
  });
});

describe("entrySeeds", () => {
  it("numbers the ranked entries by the ranking and the new ones by registration order", () => {
    const ranking = rankEntries([tournament(1, 1, [[5, 300], [6, 200], [7, 100]])]);

    // 6 is not in the ranking position 2 of the tournament, but 7 is ranked below it: the seeds count everybody ranked
    const seeds = entrySeeds(ranking, [7, 40, 5, 30]);

    expect([...seeds]).toEqual([[5, 1], [6, 2], [7, 3], [40, 4], [30, 5]]);
  });

  it("does not seed the unranked entries of the ranking by their place in it", () => {
    const ranking = rankEntries([tournament(1, 1, [[1, 100]])], { include: [1, 9] });

    expect([...entrySeeds(ranking, [9, 1])]).toEqual([[1, 1], [9, 2]]);
  });
});

describe("compensationCandidates", () => {
  function past(id: number, startDay: number, ...participants: Array<number | [number, boolean]>): PastTournament {
    return {
      id,
      startDate: day(startDay),
      participants: participants.map((p) => (Array.isArray(p) ? { entry: p[0], disqualified: p[1] } : { entry: p, disqualified: false })),
    };
  }

  it("lists the entries who played before but are not playing now", () => {
    const result = compensationCandidates([1], [past(1, 1, 1, 2, 3)]);

    expect(result.map((c) => c.entry)).toEqual([2, 3]);
    expect(result.every((c) => c.eligible)).toBe(true);
  });

  it("makes an entry who played one of the last four tournaments eligible", () => {
    const tournaments = [past(1, 1, 5), past(2, 2, 1), past(3, 3, 1), past(4, 4, 1)];

    expect(compensationCandidates([1], tournaments)[0]).toEqual({ entry: 5, eligible: true, reason: null });
  });

  it("makes an entry who has not played any of the last four tournaments inactive", () => {
    const tournaments = [past(1, 1, 5), past(2, 2, 1), past(3, 3, 1), past(4, 4, 1), past(5, 5, 1)];

    expect(compensationCandidates([1], tournaments)).toEqual([{ entry: 5, eligible: false, reason: "inactive" }]);
  });

  it("makes an entry active again when it plays", () => {
    // 5 played the first tournament only: at the sixth tournament the window (2 to 5) has none of its games
    const tournaments = [past(1, 1, 5), past(2, 2, 1), past(3, 3, 1), past(4, 4, 1), past(5, 5, 1)];
    expect(compensationCandidates([1], tournaments)).toEqual([{ entry: 5, eligible: false, reason: "inactive" }]);

    // 5 plays the sixth tournament, so at the seventh it is active again (the window is 3 to 6)
    const later = [...tournaments, past(6, 6, 1, 5)];
    expect(compensationCandidates([1], later).find((c) => c.entry === 5)).toMatchObject({ eligible: true, reason: null });
  });

  it("does not count a tournament where the entry was disqualified as playing", () => {
    const result = compensationCandidates([1], [past(1, 1, 1, [4, true])]);

    expect(result).toEqual([{ entry: 4, eligible: false, reason: "disqualified" }]);
  });

  it("is eligible with a disqualification when it played another tournament of the window without one", () => {
    const result = compensationCandidates([1], [past(1, 1, 1, 4), past(2, 2, 1, [4, true])]);

    expect(result[0]).toMatchObject({ entry: 4, eligible: true });
  });

  it("uses the window length of the settings", () => {
    const tournaments = [past(1, 1, 5), past(2, 2, 1), past(3, 3, 1)];

    expect(compensationCandidates([1], tournaments, { weights: [1, 0.5], compensationPoints: 600 })[0].eligible).toBe(false);
    expect(compensationCandidates([1], tournaments, { weights: [1, 0.5, 0.25], compensationPoints: 600 })[0].eligible).toBe(true);
  });

  it("has no candidates without past tournaments", () => {
    expect(compensationCandidates([1, 2], [])).toEqual([]);
  });
});

describe("closing a tournament", () => {
  const places = [
    { entry: 10, rank: 1 }, { entry: 20, rank: 2 }, { entry: 30, rank: 3, disqualified: true },
    { entry: 40, rank: 4 }, { entry: 50, rank: 5, compensation: true },
  ];
  const table = new Map([[1, 1000], [2, 800], [3, 600], [4, 500], [5, 400]]);

  it("gives the points of the place, nothing to a disqualified entry and the compensation points to a missing one", () => {
    expect(awardRankingPoints(places, table, 600).map((p) => p.points)).toEqual([1000, 800, 0, 500, 600]);
  });

  it("takes the points of the places from a plain object too, and gives nothing for an unknown place", () => {
    expect(awardRankingPoints([{ entry: 1, rank: 1 }, { entry: 2, rank: 9 }], { 1: 100 }, 600).map((p) => p.points)).toEqual([100, 0]);
  });

  it("finds the leading goal scorer, and everybody with the same most goals", () => {
    const games = [
      { home: 1, away: 2, homeScore: 3, awayScore: 1 },
      { home: 2, away: 3, homeScore: 2, awayScore: 2 },
      { home: 3, away: 1, homeScore: 1, awayScore: 1 },
    ];

    // 1: 4, 2: 3, 3: 3
    expect(topScorers(games)).toEqual([1]);
    expect(topScorers([...games, { home: 2, away: 3, homeScore: 1, awayScore: 0 }])).toEqual([1, 2]);
    expect(topScorers([])).toEqual([]);
  });

  it("gives the medals to the places 1 to 3 and the top scorers", () => {
    expect(trophiesOf(places, [{ home: 10, away: 20, homeScore: 5, awayScore: 0 }])).toEqual({
      gold: 10, silver: 20, bronze: 30, mostGoals: [10],
    });
    expect(trophiesOf([], [])).toEqual({ gold: null, silver: null, bronze: null, mostGoals: [] });
  });
});

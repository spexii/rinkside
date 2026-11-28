import { describe, expect, it } from "vitest";
import { seededRng } from "../random";
import { HomeAwayAssignment } from "./homeAwayAssignment";
import { totalFairness, playerFairness } from "./homeAwayFairness";
import { homeQuota, planRoundRobin, repeatCycles, scheduleRoundRobin } from "./roundRobin";

const SEEDS = [1, 2, 3, 4, 5];

/** Division size and seed, for the sizes the test is meant for. */
function cases(fits: (size: number) => boolean = () => true): Array<[number, number]> {
  const all: Array<[number, number]> = [];
  for (let size = 2; size <= 24; size++) {
    if (fits(size)) {
      for (const seed of SEEDS) all.push([size, seed]);
    }
  }
  return all;
}

/** Player ids are 101, 102... in rank order, so that an id is not the same as a rank. */
const ids = (size: number) => Array.from({ length: size }, (_, i) => 101 + i);
const schedule = (size: number, seed: number) => scheduleRoundRobin(ids(size), seededRng(seed));
const pairOf = (g: { home: number; away: number }) => [g.home, g.away].sort((a, b) => a - b).join("-");

describe("a single round robin", () => {
  it.each(cases())("%i players, seed %i: every pair plays once", (size, seed) => {
    const games = schedule(size, seed);

    expect(games).toHaveLength((size * (size - 1)) / 2);
    expect(games.every((g) => g.home !== g.away)).toBe(true);
    const pairs = games.map(pairOf);
    expect(new Set(pairs).size).toBe(pairs.length);
  });

  it.each(cases())("%i players, seed %i: home games follow the quotas", (size, seed) => {
    const home = new Map(ids(size).map((id) => [id, 0]));
    for (const game of schedule(size, seed)) home.set(game.home, home.get(game.home)! + 1);

    ids(size).forEach((id, rank) => expect(home.get(id), `player of rank ${rank}`).toBe(homeQuota(size, rank)));
  });

  it.each(cases((size) => size >= 6))("%i players, seed %i: nobody plays two games in a row", (size, seed) => {
    const games = schedule(size, seed);

    for (let i = 1; i < games.length; i++) {
      const previous = [games[i - 1].home, games[i - 1].away];
      expect(previous.includes(games[i].home) || previous.includes(games[i].away), `games ${i} and ${i + 1}`).toBe(false);
    }
  });

  it.each(cases((size) => size >= 3))("%i players, seed %i: a group of three plays in a cycle", (size, seed) => {
    const home = new Map<number, Set<number>>();
    for (const g of schedule(size, seed)) home.set(g.home, (home.get(g.home) ?? new Set()).add(g.away));

    const all = ids(size);
    for (let first = 0; first + 2 < size; first += 3) {
      const group = all.slice(first, first + 3);
      for (const player of group) {
        const homeGames = group.filter((other) => home.get(player)?.has(other)).length;
        expect(homeGames, `player ${player} in the group from rank ${first + 1}`).toBe(1);
      }
    }
  });

  it.each(cases((size) => size % 2 === 0))("%i players, seed %i: the first round has everybody once", (size, seed) => {
    const players = schedule(size, seed).slice(0, size / 2).flatMap((g) => [g.home, g.away]);

    expect(new Set(players).size).toBe(size);
  });

  it.each(cases())("%i players, seed %i: the plan explains the groups and the rounds", (size, seed) => {
    const all = ids(size);
    const plan = planRoundRobin(all, seededRng(seed));

    expect(plan.games.map(({ home, away }) => ({ home, away }))).toEqual(schedule(size, seed));
    expect(plan.quota).toHaveLength(size);
    expect(plan.quota.reduce((a, b) => a + b, 0)).toBe((size * (size - 1)) / 2);

    // The groups are the ranks 1-3, 4-6...
    expect(plan.groups).toHaveLength(Math.floor(size / 3));
    plan.groups.forEach((group, index) => expect(group.ranks).toEqual([index * 3 + 1, index * 3 + 2, index * 3 + 3]));

    // A game in a group is between two of its players, in the direction of its cycle
    let grouped = 0;
    for (const game of plan.games) {
      expect(game.round).toBeGreaterThanOrEqual(1);
      expect(game.round).toBeLessThanOrEqual(size % 2 === 0 ? size - 1 : size);
      if (game.group === null) continue;

      grouped++;
      const group = plan.groups[game.group];
      expect(group.pinned).toBe(true);
      const home = all.indexOf(game.home) + 1;
      const away = all.indexOf(game.away) + 1;
      const position = group.cycle!.indexOf(home);
      expect(position).toBeGreaterThanOrEqual(0);
      expect(group.cycle![(position + 1) % 3]).toBe(away);
    }
    expect(grouped).toBe(3 * plan.groups.filter((g) => g.pinned).length);
  });

  it("gives the same schedule for the same seed and another for another seed", () => {
    expect(schedule(10, 42)).toEqual(schedule(10, 42));
    expect(schedule(10, 42)).not.toEqual(schedule(10, 43));
  });

  it("has the fairness score before and after the improvement in the plan", () => {
    const plan = planRoundRobin(ids(10), seededRng(1));

    expect(plan.score).toBeGreaterThan(0);
    expect(plan.score).toBeLessThanOrEqual(plan.scoreBefore);
  });

  it("has nothing to play with fewer than two players", () => {
    expect(scheduleRoundRobin([], seededRng(1))).toEqual([]);
    expect(scheduleRoundRobin([7], seededRng(1))).toEqual([]);
  });

  it("makes the better ranked of two players home", () => {
    expect(scheduleRoundRobin([7, 8], seededRng(1))).toEqual([{ home: 7, away: 8 }]);
  });

  it("works with string ids", () => {
    expect(scheduleRoundRobin(["a", "b", "c"], seededRng(1))).toHaveLength(3);
  });

  it("rejects the same player twice", () => {
    expect(() => scheduleRoundRobin([1, 2, 2, 3], seededRng(1))).toThrow(RangeError);
  });
});

describe("homeQuota", () => {
  it("gives the better half the extra home game with an even number of players", () => {
    // Ten players play nine games: the better half gets five at home, the other half four
    expect(Array.from({ length: 10 }, (_, rank) => homeQuota(10, rank))).toEqual([5, 5, 5, 5, 5, 4, 4, 4, 4, 4]);
    // Nine players play eight games: four at home for everybody
    expect(Array.from({ length: 9 }, (_, rank) => homeQuota(9, rank))).toEqual(new Array(9).fill(4));
    expect([0, 1].map((rank) => homeQuota(2, rank))).toEqual([1, 0]);
  });
});

describe("repeatCycles", () => {
  const base = (size: number) => planRoundRobin(ids(size), seededRng(5)).games;
  const sides = (games: Array<{ home: number; away: number }>) => games.map((g) => [g.home, g.away]);

  it("plays everything again with home and away swapped", () => {
    const games = base(6);
    const double = repeatCycles(games, 2);

    expect(double).toHaveLength(30);
    expect(sides(double.slice(0, 15))).toEqual(sides(games));
    games.forEach((game, i) => {
      const second = double[15 + i];
      expect([second.home, second.away, second.round]).toEqual([game.away, game.home, game.round]);
      expect([double[i].cycle, second.cycle]).toEqual([1, 2]);
    });
  });

  it("goes back to the first direction in the third cycle", () => {
    const games = base(5);
    const triple = repeatCycles(games, 3);

    expect(triple).toHaveLength(30);
    expect(sides(triple.slice(20))).toEqual(sides(games));
  });

  it("changes nothing with one cycle, or nothing", () => {
    const games = base(4);

    expect(sides(repeatCycles(games, 1))).toEqual(sides(games));
    expect(repeatCycles(games, 0)).toHaveLength(games.length);
    expect(repeatCycles([], 2)).toEqual([]);
  });
});

describe("home and away fairness", () => {
  it("scores the players who are home against everyone or no one", () => {
    // Without any changes the better ranked player of each game is home
    const assignment = new HomeAwayAssignment(5, [4, 3, 2, 1, 0]);

    // The best: home against 1, 2, 3 and 4 ranks away: 1/1 + 2/2 + 3/3 + 4/4
    expect(playerFairness(assignment, 0)).toBeCloseTo(4, 9);
    // The worst is away against everybody, which is just as uneven
    expect(playerFairness(assignment, 4)).toBeCloseTo(4, 9);
    // The middle one is away against the two better and home against the two worse: even at every distance
    expect(playerFairness(assignment, 2)).toBeCloseTo(0, 9);
    // The second best is away against 1 and home against the rest: 0/1 + 1/2 + 2/3 + 2/4
    expect(playerFairness(assignment, 1)).toBeCloseTo(0 + 0.5 + 2 / 3 + 0.5, 9);
    expect(totalFairness(assignment)).toBeCloseTo(4 + (0.5 + 2 / 3 + 0.5) + 0 + (0.5 + 2 / 3 + 0.5) + 4, 9);
  });
});

describe("HomeAwayAssignment", () => {
  /** An assignment of the given size with the groups of three pinned */
  function withGroups(size: number, rng: ReturnType<typeof seededRng>): HomeAwayAssignment {
    const quota = Array.from({ length: size }, (_, rank) => homeQuota(size, rank));
    let assignment = new HomeAwayAssignment(size, quota);
    assignment.randomize(rng);
    expect(assignment.repair()).toBe(true);
    for (let first = 0; first + 2 < size; first += 3) {
      assignment = assignment.withCycle(first, first + 1, first + 2) ?? assignment;
    }
    return assignment;
  }

  it.each(cases())("%i players, seed %i: improving never makes the score worse and keeps the quotas and groups", (size, seed) => {
    const rng = seededRng(seed);
    const assignment = withGroups(size, rng);
    const groups = (a: HomeAwayAssignment) =>
      Array.from({ length: Math.floor(size / 3) }, (_, g) => [g * 3, g * 3 + 1, g * 3 + 2].map((x, k, all) => a.isHome(x, all[(k + 1) % 3])));
    const groupsBefore = groups(assignment);
    const before = totalFairness(assignment);

    assignment.improve(rng, 500 * size);

    expect(totalFairness(assignment)).toBeLessThanOrEqual(before + 1e-9);
    expect(assignment.isBalanced()).toBe(true);
    expect(groups(assignment)).toEqual(groupsBefore);
  });

  it("lowers the score on the whole", () => {
    let before = 0;
    let after = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const rng = seededRng(seed);
      const assignment = withGroups(9, rng);
      before += totalFairness(assignment);
      assignment.improve(rng, 500 * 9);
      after += totalFairness(assignment);
    }

    expect(after).toBeLessThan(before * 0.8);
  });

  it("improves more with longer cycles than with cycles of three", () => {
    let three = 0;
    let long = 0;
    for (let seed = 1; seed <= 30; seed++) {
      for (const maxLength of [3, 6]) {
        const rng = seededRng(seed);
        const assignment = withGroups(9, rng);
        assignment.improve(rng, 500 * 9, maxLength);
        expect(assignment.isBalanced()).toBe(true);
        if (maxLength === 3) three += totalFairness(assignment);
        else long += totalFairness(assignment);
      }
    }

    expect(long).toBeLessThan(three * 0.95);
  });

  it("can always be balanced without pinned games", () => {
    const quota = Array.from({ length: 8 }, (_, rank) => homeQuota(8, rank));
    const assignment = new HomeAwayAssignment(8, quota);

    // Everybody has a lot of home games against the players after them to begin with
    expect(assignment.isBalanced()).toBe(false);
    expect(assignment.repair()).toBe(true);
    expect(assignment.isBalanced()).toBe(true);
  });

  it("refuses a cycle that does not fit the quotas", () => {
    // Player 1 has no home games at all, so can't be in a cycle where everybody has one
    const assignment = new HomeAwayAssignment(3, [2, 0, 1]);
    expect(assignment.repair()).toBe(true);

    expect(assignment.withCycle(0, 1, 2)).toBeNull();
  });

  it("gives everybody one home and one away game in a cycle", () => {
    const cycle = new HomeAwayAssignment(3, [1, 1, 1]).withCycle(0, 1, 2);

    expect(cycle).not.toBeNull();
    expect(cycle!.isBalanced()).toBe(true);
    for (const player of [0, 1, 2]) {
      const others = [0, 1, 2].filter((x) => x !== player);
      expect(others.filter((other) => cycle!.isHome(player, other))).toHaveLength(1);
    }
  });
});

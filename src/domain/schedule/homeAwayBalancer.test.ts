import { describe, expect, it } from "vitest";
import { seededRng } from "../random";
import { balanceHomeAway } from "./homeAwayBalancer";

type Pair = [number, number];
type Game = { home: number; away: number };

/** The home games of the players */
function homes(games: Game[]): Record<number, number> {
  const result = new Map<number, number>();
  for (const g of games) {
    result.set(g.home, (result.get(g.home) ?? 0) + 1);
    result.set(g.away, result.get(g.away) ?? 0);
  }
  return Object.fromEntries([...result].sort(([a], [b]) => a - b));
}

function degrees(pairs: Pair[]): Map<number, number> {
  const result = new Map<number, number>();
  for (const [a, b] of pairs) {
    result.set(a, (result.get(a) ?? 0) + 1);
    result.set(b, (result.get(b) ?? 0) + 1);
  }
  return result;
}

function roundRobin(ids: number[]): Pair[] {
  return ids.flatMap((a, i) => ids.slice(i + 1).map((b): Pair => [a, b]));
}

/** Every game is between its players and everybody is within one game of an even split. */
function expectEvenSplit(pairs: Pair[], games: Game[]) {
  expect(games).toHaveLength(pairs.length);
  pairs.forEach(([a, b], i) => expect([games[i].home, games[i].away].sort()).toEqual([a, b].sort()));
  const degree = degrees(pairs);
  for (const [player, home] of Object.entries(homes(games))) {
    const n = degree.get(Number(player))!;
    expect(home, `player ${player}`).toBeGreaterThanOrEqual(Math.floor(n / 2));
    expect(home, `player ${player}`).toBeLessThanOrEqual(Math.floor((n + 1) / 2));
  }
}

describe("balanceHomeAway", () => {
  it("gives everybody one home and one away game in a loop of four", () => {
    // The planned home sides give one player two away games
    const pairs: Pair[] = [[1, 2], [2, 3], [3, 4], [1, 4]];
    const games = balanceHomeAway(pairs, [1, 2, 3, 4]);

    expect(homes(games)).toEqual({ 1: 1, 2: 1, 3: 1, 4: 1 });
    expectEvenSplit(pairs, games);
  });

  it("gives the extra home game to the better ranked half of the players with an odd number of games", () => {
    // Six players, three games each; the ranking is 10, 20, 30, 40, 50, 60
    const pairs: Pair[] = [[10, 40], [10, 50], [10, 60], [20, 40], [20, 50], [20, 60], [30, 40], [30, 50], [30, 60]];
    const games = balanceHomeAway(pairs, [10, 20, 30, 40, 50, 60]);

    expectEvenSplit(pairs, games);
    expect(homes(games)).toEqual({ 10: 2, 20: 2, 30: 2, 40: 1, 50: 1, 60: 1 });
  });

  it("lets the ranking decide who gets the extra home game", () => {
    const pairs: Pair[] = [[1, 2], [3, 4]];

    expect(homes(balanceHomeAway(pairs, [1, 3, 2, 4]))).toEqual({ 1: 1, 2: 0, 3: 1, 4: 0 });
    expect(homes(balanceHomeAway(pairs, [2, 4, 1, 3]))).toEqual({ 1: 0, 2: 1, 3: 0, 4: 1 });
  });

  it("treats players that are not ranked as the worst", () => {
    expect(balanceHomeAway([[1, 2]], [2])).toEqual([{ home: 2, away: 1 }]);
  });

  it("splits round robins of any size evenly", () => {
    for (const size of [3, 4, 5, 6, 7, 8, 9]) {
      const ids = Array.from({ length: size }, (_, i) => i + 1);
      const pairs = roundRobin(ids);
      expectEvenSplit(pairs, balanceHomeAway(pairs, ids));
    }
  });

  it("splits groups with missing pairs evenly", () => {
    // Seven players of two divisions, 1-3 and 4-7: the games between the divisions
    const between: Pair[] = [1, 2, 3].flatMap((a) => [4, 5, 6, 7].map((b): Pair => [a, b]));
    expectEvenSplit(between, balanceHomeAway(between, [1, 2, 3, 4, 5, 6, 7]));

    // Uneven numbers of games: a star and a path
    const star: Pair[] = [[1, 2], [1, 3], [1, 4], [1, 5], [1, 6]];
    expectEvenSplit(star, balanceHomeAway(star, [1, 2, 3, 4, 5, 6]));
    const path: Pair[] = [[1, 2], [2, 3], [3, 4], [4, 5]];
    expectEvenSplit(path, balanceHomeAway(path, [1, 2, 3, 4, 5]));
  });

  it("splits random games evenly whatever the starting sides", () => {
    const rng = seededRng(7);
    for (let round = 0; round < 200; round++) {
      const size = rng.int(2, 9);
      const pairs: Pair[] = [];
      for (const pair of roundRobin(Array.from({ length: size }, (_, i) => i + 1))) {
        if (rng.int(0, 2) > 0) {
          pairs.push(rng.int(0, 1) ? pair : [pair[1], pair[0]]);
        }
      }
      const ranking = rng.shuffle(Array.from({ length: size }, (_, i) => i + 1));
      expectEvenSplit(pairs, balanceHomeAway(pairs, ranking));
    }
  });

  it("gives nothing for no games", () => {
    expect(balanceHomeAway([])).toEqual([]);
  });

  it("does not let a player play themselves", () => {
    expect(() => balanceHomeAway([[1, 1]])).toThrow(RangeError);
  });
});

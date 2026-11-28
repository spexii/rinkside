import { describe, expect, it } from "vitest";
import { seededRng, type Rng } from "../random";
import { DEFAULT_LOTTERY_CONFIG, draw, pickOrder, picksFor, weightFor } from "./lottery";

/** A random source that gives the numbers in the list one by one, and checks them against the range asked. */
function numbers(...list: number[]): Pick<Rng, "int"> {
  const queue = [...list];
  return {
    int(min, max) {
      const next = queue.shift();
      if (next === undefined) throw new Error("The draw asked for more numbers than expected");
      expect(next).toBeGreaterThanOrEqual(min);
      expect(next).toBeLessThanOrEqual(max);
      return next;
    },
  };
}

describe("picksFor", () => {
  it("follows the amount of players", () => {
    const expected: Array<[number, number]> = [[0, 0], [3, 0], [4, 1], [7, 1], [8, 2], [11, 2], [12, 3], [15, 3], [16, 4], [19, 4], [20, 5], [40, 5]];

    for (const [players, picks] of expected) {
      expect(picksFor(players), `${players} players`).toBe(picks);
    }
  });

  it("does not depend on the order of the settings", () => {
    const config = { weights: [1], picks: { 4: 1, 20: 5, 8: 2 } };

    expect(picksFor(25, config)).toBe(5);
    expect(picksFor(10, config)).toBe(2);
  });
});

describe("weightFor", () => {
  it("gives the positions beyond the weights the last weight", () => {
    const config = { weights: [10, 5, 1], picks: {} };

    expect([0, 2, 3, 30].map((position) => weightFor(position, config))).toEqual([10, 1, 1, 1]);
  });
});

describe("draw", () => {
  const weights = { weights: [3, 2, 1], picks: {} };

  it("selects the entry of the ticket by the weights", () => {
    // Weights 3, 2 and 1 give the tickets 1-300, 301-500 and 501-600
    const ids = [10, 20, 30];
    const cases: Array<[number, number]> = [[1, 10], [300, 10], [301, 20], [500, 20], [501, 30], [600, 30]];

    for (const [ticket, expected] of cases) {
      expect(draw(ids, 1, numbers(ticket), weights), `ticket ${ticket}`).toEqual([expected]);
    }
  });

  it("takes a drawn entry out of the next draws", () => {
    // The first draw takes 20, who leaves tickets 1-300 for 10 and 301-400 for 30
    expect(draw([10, 20, 30], 2, numbers(400, 301), weights)).toEqual([20, 30]);
  });

  it("counts the fractions of the weights", () => {
    // 0.5 and 0.25 make 50 and 25 tickets
    const config = { weights: [0.5, 0.25], picks: {} };

    expect(draw([1, 2], 1, numbers(50), config)).toEqual([1]);
    expect(draw([1, 2], 1, numbers(51), config)).toEqual([2]);
  });

  it("draws no more entries than there are", () => {
    const drawn = draw([1, 2, 3], 10, seededRng(1));

    expect([...drawn].sort()).toEqual([1, 2, 3]);
    expect(draw([], 5, seededRng(1))).toEqual([]);
    expect(draw([1, 2, 3], 0, seededRng(1))).toEqual([]);
  });

  it("can draw everybody beyond the weights", () => {
    const ids = Array.from({ length: 25 }, (_, i) => i + 1);
    const drawn = draw(ids, 25, seededRng(3), { weights: [5, 1], picks: {} });

    expect([...drawn].sort((a, b) => a - b)).toEqual(ids);
  });

  it("follows the configured chances", () => {
    // The first of 20 players with 5 picks was drawn about 71% of the time, the sixth 39% and the last 6%
    const ids = Array.from({ length: 19 }, (_, i) => i + 1);
    const rng = seededRng(2024);
    const rounds = 6000;
    const drawnAmounts = new Array<number>(20).fill(0);

    for (let i = 0; i < rounds; i++) {
      for (const id of draw(ids, 5, rng)) drawnAmounts[id]++;
    }

    expect(Math.abs(drawnAmounts[1] / rounds - 0.71)).toBeLessThan(0.04);
    expect(Math.abs(drawnAmounts[6] / rounds - 0.39)).toBeLessThan(0.04);
    expect(Math.abs(drawnAmounts[19] / rounds - 0.06)).toBeLessThan(0.03);
  });

  it("needs weights", () => {
    expect(() => draw([1], 1, seededRng(1), { weights: [], picks: { 4: 1 } })).toThrow(RangeError);
  });
});

describe("pickOrder", () => {
  it("puts the last winner first without a draw, then the drawn ones, then the rest in the ranking order", () => {
    // 8 entries with the last winner: 2 picks. Weights make the first ticket go to the first of the ranking.
    const ranked = [1, 2, 3, 4, 5, 6, 7];
    const order = pickOrder({ ranked, unranked: [], lastWinner: 99 }, numbers(1, 1));

    expect(order).toEqual([99, 1, 2, 3, 4, 5, 6, 7]);
  });

  it("puts a drawn entry before the rest in the order they were drawn", () => {
    const ranked = [1, 2, 3, 4, 5, 6, 7];
    // The last ticket of the first draw is the last entry. Then ticket 1 is entry 1.
    const total = DEFAULT_LOTTERY_CONFIG.weights.slice(0, 6).reduce((a, b) => a + b, 0) * 100 + 400;
    const order = pickOrder({ ranked, unranked: [], lastWinner: 99 }, numbers(total, 1));

    expect(order).toEqual([99, 7, 1, 2, 3, 4, 5, 6]);
  });

  it("counts the last winner in the amount of players that decides the number of picks", () => {
    // Without the last winner 7 entries make 1 pick, with them 8 make 2
    expect(pickOrder({ ranked: [1, 2, 3, 4, 5, 6, 7], unranked: [] }, numbers(1))).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(() => pickOrder({ ranked: [1, 2, 3, 4, 5, 6, 7], unranked: [], lastWinner: 9 }, numbers(1))).toThrow("more numbers");
  });

  it("puts the new entries after the ranked ones, in the order they are given", () => {
    const order = pickOrder({ ranked: [1, 2, 3], unranked: [20, 10], lastWinner: null }, numbers(1));

    // 5 entries: 1 pick, which is the first of the ranking
    expect(order).toEqual([1, 2, 3, 20, 10]);
  });

  it("has no picks to draw in a small tournament", () => {
    expect(pickOrder({ ranked: [3, 1, 2], unranked: [] }, numbers())).toEqual([3, 1, 2]);
  });

  it("includes every entry once", () => {
    const ranked = Array.from({ length: 20 }, (_, i) => i + 1);
    const order = pickOrder({ ranked, unranked: [101, 102], lastWinner: 50 }, seededRng(11));

    expect([...order].sort((a, b) => a - b)).toEqual([1, ...ranked.slice(1), 50, 101, 102].sort((a, b) => a - b));
    expect(order[0]).toBe(50);
    expect(new Set(order).size).toBe(order.length);
  });
});

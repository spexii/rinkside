import { describe, expect, it } from "vitest";
import { buildBracket, type BracketGame, type BracketOptions } from "./bracket";

const ONE = { 99: null, 5: 1, 4: 1, 3: 1, 2: 1, 1: 1 };

const game = (id: number, gameType: number, home: number, away: number, homeScore = 0, awayScore = 0, closed = false): BracketGame => ({
  id, gameType, home, away, homeScore, awayScore, closed,
});

const options = (extra: Partial<BracketOptions>): BracketOptions => ({ pairing: "single", bracket: "reseed", total: 8, divisions: 1, bestOf: ONE, labels: [], ...extra });
const shape = (side: { rounds: { type: number; series: unknown[] }[] }) => side.rounds.map((r) => `${r.type}:${r.series.length}`);
const firsts = (series: { slots: { player: number | null }[] }[]) => series.map((s) => s.slots[0].player);

describe("the bracket before any game exists", () => {
  it("is drawn with placeholders from the format and the labels of the first round", () => {
    const bracket = buildBracket(options({ labels: ["1 – 8", "2 – 7", "3 – 6", "4 – 5"] }), []);
    expect(bracket.empty).toBe(true);
    expect(bracket.sides).toHaveLength(1);
    expect(shape(bracket.sides[0])).toEqual(["4:4", "3:2"]);
    const first = bracket.sides[0].rounds[0].series;
    expect(first[0].placeholder).toBe(true);
    expect([first[0].slots[0].label, first[0].slots[1].label]).toEqual(["1", "8"]);
    expect([first[3].slots[0].label, first[3].slots[1].label]).toEqual(["4", "5"]);
    expect(bracket.final?.placeholder).toBe(true);
    expect(bracket.bronze).not.toBeNull();
  });

  it("has a bronze game only when the format plays it", () => {
    const bracket = buildBracket(options({ total: 4, bestOf: { 3: 1, 2: null, 1: 1 }, labels: ["1 – 4", "2 – 3"] }), []);
    expect(shape(bracket.sides[0])).toEqual(["3:2"]);
    expect(bracket.bronze).toBeNull();
  });

  it("has two sides that meet in the final with two divisions", () => {
    const bracket = buildBracket(options({ pairing: "division", bracket: "fixed", divisions: 2, labels: ["A1 – A4", "A2 – A3", "B1 – B4", "B2 – B3"] }), []);
    expect(bracket.sides).toHaveLength(2);
    for (const side of bracket.sides) expect(shape(side)).toEqual(["4:2", "3:1"]);
    expect(bracket.sides[0].rounds[0].series[0].slots[0].label).toBe("A1");
    expect(bracket.sides[1].rounds[0].series[0].slots[0].label).toBe("B1");
  });

  it("has the wild card as a round before the tree", () => {
    const bracket = buildBracket(options({ bestOf: { 99: 1, 4: 1, 3: 1, 1: 1 } }), []);
    expect(shape(bracket.sides[0])).toEqual(["99:1", "4:4", "3:2"]);
  });
});

describe("the bracket with games", () => {
  it("fills in the entries and the winners, and draws the rounds that are not made yet", () => {
    const games = [game(1, 4, 1, 8, 5, 2, true), game(2, 4, 2, 7, 3, 4, true), game(3, 4, 3, 6), game(4, 4, 4, 5)];
    const bracket = buildBracket(options({ labels: ["1 – 8", "2 – 7", "3 – 6", "4 – 5"] }), games);
    expect(bracket.empty).toBe(false);
    const quarters = bracket.sides[0].rounds[0].series;
    expect(quarters[0].placeholder).toBe(false);
    expect(quarters[0].slots.map((s) => s.player)).toEqual([1, 8]);
    expect([quarters[0].winner, quarters[1].winner, quarters[2].winner]).toEqual([0, 1, null]);
    expect(bracket.sides[0].rounds[1].series[0].placeholder).toBe(true);
  });

  it("decides a series with the majority of its best-of value", () => {
    const games = [game(1, 3, 1, 2, 3, 1, true), game(2, 3, 2, 1, 1, 2, true), game(3, 3, 1, 2)];
    const bracket = buildBracket(options({ total: 4, bestOf: { 3: 3, 1: 1 } }), games);
    const series = bracket.sides[0].rounds[0].series[0];
    expect(series.slots.map((s) => s.wins)).toEqual([2, 0]);
    expect(series.winner).toBe(0);
    expect(series.played).toBe(2);
    expect(series.bestOf).toBe(3);
  });

  it("puts a fixed bracket in the order of the tree and a reseeding one in the order of the games", () => {
    const games = [game(1, 4, 1, 8), game(2, 4, 2, 7), game(3, 4, 3, 6), game(4, 4, 4, 5)];
    expect(firsts(buildBracket(options({ bracket: "fixed" }), games).sides[0].rounds[0].series)).toEqual([1, 4, 2, 3]);
    expect(firsts(buildBracket(options({ bracket: "reseed" }), games).sides[0].rounds[0].series)).toEqual([1, 2, 3, 4]);
  });

  it("orders the next round by its feeders", () => {
    const games = [
      game(1, 4, 1, 8, 1, 0, true), game(2, 4, 2, 7, 1, 0, true), game(3, 4, 3, 6, 1, 0, true), game(4, 4, 4, 5, 0, 1, true),
      // Made in the order 2-3 first: the tree has 1-5 above it
      game(5, 3, 2, 3), game(6, 3, 1, 5),
    ];
    const bracket = buildBracket(options({ bracket: "fixed" }), games);
    expect(firsts(bracket.sides[0].rounds[1].series)).toEqual([1, 2]);
  });

  it("puts the feeders of a series next to each other when the bracket reseeds", () => {
    // The best plays the worst remaining one, 1-4 and 2-3, so 1-8 and 4-5 belong together, and so do 2-7 and 3-6
    const games = [
      game(1, 4, 1, 8, 1, 0, true), game(2, 4, 2, 7, 1, 0, true), game(3, 4, 3, 6, 1, 0, true), game(4, 4, 4, 5, 1, 0, true),
      game(5, 3, 1, 4), game(6, 3, 2, 3),
    ];
    const bracket = buildBracket(options({}), games);
    expect(firsts(bracket.sides[0].rounds[0].series)).toEqual([1, 4, 2, 3]);
    expect(firsts(bracket.sides[0].rounds[1].series)).toEqual([1, 2]);
  });

  it("has the final and the bronze game in the middle", () => {
    const games = [game(1, 3, 1, 4, 2, 1, true), game(2, 3, 2, 3, 0, 1, true), game(3, 1, 1, 3, 4, 3, true), game(4, 2, 4, 2)];
    const bracket = buildBracket(options({ total: 4 }), games);
    expect(bracket.final?.winner).toBe(0);
    expect(bracket.final?.slots.map((s) => s.player)).toEqual([1, 3]);
    expect(bracket.bronze?.placeholder).toBe(false);
    expect(bracket.bronze?.winner).toBeNull();
  });

  it("puts the divisions on their sides", () => {
    const games = [game(1, 4, 1, 4), game(2, 4, 2, 3), game(3, 4, 5, 8), game(4, 4, 6, 7)];
    const division = (player: number) => (player <= 4 ? 1 : 2);
    const bracket = buildBracket(options({ pairing: "division", bracket: "fixed", divisions: 2 }), games, division);
    expect(bracket.sides.map((side) => firsts(side.rounds[0].series))).toEqual([[1, 2], [5, 6]]);
  });
});

describe("the bracket without a format", () => {
  const manual = { pairing: null, bracket: null, total: null, bestOf: {}, labels: [] } as const;

  it("gets its rounds from the games", () => {
    const games = [game(1, 4, 1, 8, 1, 0, true), game(2, 4, 2, 7, 0, 1, true), game(3, 4, 3, 6), game(4, 4, 4, 5)];
    const bracket = buildBracket({ ...manual, divisions: 1 }, games);
    expect(shape(bracket.sides[0])).toEqual(["4:4", "3:2"]);
    expect(bracket.sides[0].rounds[0].series[0].winner).toBe(0);
    expect(bracket.final?.placeholder).toBe(true);
  });

  it("has no bracket without games", () => {
    const bracket = buildBracket({ ...manual, divisions: 1 }, []);
    expect(bracket.empty).toBe(true);
    expect(bracket.sides[0].rounds).toEqual([]);
    expect(bracket.final).toBeNull();
  });

  it("ignores games of other types", () => {
    expect(buildBracket({ ...manual, divisions: 1 }, [game(1, 0, 1, 2, 3, 2, true)]).empty).toBe(true);
  });
});

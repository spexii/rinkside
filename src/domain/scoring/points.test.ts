import { describe, expect, it } from "vitest";
import { gamePoints, THREE_TWO_ONE_ZERO, WinType } from "./points";

describe("gamePoints", () => {
  it("gives 3 and 0 for a win in regulation", () => {
    expect(gamePoints(4, 2, WinType.Regulation)).toEqual({ home: 3, away: 0 });
    expect(gamePoints(1, 3, WinType.Regulation)).toEqual({ home: 0, away: 3 });
  });

  it("gives 2 and 1 for a win in overtime or a shootout", () => {
    expect(gamePoints(3, 2, WinType.Overtime)).toEqual({ home: 2, away: 1 });
    expect(gamePoints(2, 3, WinType.Shootout)).toEqual({ home: 1, away: 2 });
  });

  it("gives nothing for a walkover", () => {
    expect(gamePoints(1, 0, WinType.Walkover)).toEqual({ home: 0, away: 0 });
  });

  it("does not allow a draw", () => {
    expect(() => gamePoints(2, 2, WinType.Regulation)).toThrow(RangeError);
  });

  it("uses the points system it is given", () => {
    const twoOneZero = { winRegulation: 2, winOvertime: 2, lossOvertime: 1, lossRegulation: 0 };
    expect(gamePoints(3, 2, WinType.Overtime, twoOneZero)).toEqual({ home: 2, away: 1 });
    expect(THREE_TWO_ONE_ZERO.winRegulation).toBe(3);
  });
});

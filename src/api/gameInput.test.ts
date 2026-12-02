import { describe, expect, it } from "vitest";
import { GameType } from "@/domain/playoffs/gameType";
import { WinType } from "@/domain/scoring/points";
import { InvalidInput } from "@/services/errors";
import { parseNewGame, parseResult } from "./gameInput";

const key = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    return error instanceof InvalidInput ? error.key : "other";
  }
  return null;
};

describe("a new game from JSON", () => {
  it("reads the kind by name", () => {
    expect(parseNewGame({ gameType: "semifinal", homePlayerId: 1, awayPlayerId: 2 })).toEqual({ gameType: GameType.Semifinal, homePlayerId: 1, awayPlayerId: 2 });
    expect(parseNewGame({ gameType: "regular", homePlayerId: 1, awayPlayerId: 2, division: 2 }).division).toBe(2);
  });

  it("refuses what is not the right kind of value", () => {
    expect(key(() => parseNewGame({ gameType: 3, homePlayerId: 1, awayPlayerId: 2 }))).toBe("fieldChoice");
    expect(key(() => parseNewGame({ gameType: "toString", homePlayerId: 1, awayPlayerId: 2 }))).toBe("fieldChoice");
    expect(key(() => parseNewGame({ gameType: "final", homePlayerId: "1", awayPlayerId: 2 }))).toBe("fieldInteger");
    expect(key(() => parseNewGame({ gameType: "final", homePlayerId: 1.5, awayPlayerId: 2 }))).toBe("fieldInteger");
  });
});

describe("a result from JSON", () => {
  const ok = { homeScore: 3, awayScore: 2, winType: "overtime", closed: true };

  it("reads the way the game was decided by name and leaves the optional parts out", () => {
    expect(parseResult(ok)).toMatchObject({ homeScore: 3, awayScore: 2, winType: WinType.Overtime, closed: true, voided: false, playedOn: null, home: undefined });
  });

  it("reads the stats of a side", () => {
    expect(parseResult({ ...ok, home: { shots: 30, hits: 12 }, away: {} }).home).toEqual({ shots: 30, hits: 12 });
  });

  it("refuses what is not the right kind of value", () => {
    expect(key(() => parseResult({ ...ok, winType: 2 }))).toBe("fieldChoice");
    expect(key(() => parseResult({ ...ok, closed: "yes" }))).toBe("fieldBoolean");
    expect(key(() => parseResult({ ...ok, homeScore: "3" }))).toBe("fieldInteger");
    expect(key(() => parseResult({ ...ok, playedOn: 5 }))).toBe("fieldText");
    expect(key(() => parseResult({ ...ok, home: [] }))).toBe("fieldObject");
    expect(key(() => parseResult({ ...ok, home: { shots: "30" } }))).toBe("fieldInteger");
  });
});

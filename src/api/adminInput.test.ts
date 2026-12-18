import { describe, expect, it } from "vitest";
import { InvalidInput } from "@/services/errors";
import { parseEntry, parseEntryChange, parsePlayer, parseTournament } from "./adminInput";

const key = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    return error instanceof InvalidInput ? error.key : "other";
  }
  return null;
};

const tournament = { name: "Cup", place: "Home", console: "PS5", game: "NHL", startDate: "2026-06-01" };

describe("a tournament from JSON", () => {
  it("needs the text fields and leaves the rest to the defaults of the service", () => {
    const input = parseTournament(tournament);
    expect(input).toMatchObject(tournament);
    expect(input.divisions).toBeUndefined();
    expect(input.format).toBeUndefined();
    expect(input.bestOf).toBeUndefined();
    expect(input.official).toBeUndefined();
  });

  it("reads the series lengths, where a round that is null or missing is not played", () => {
    const input = parseTournament({ ...tournament, bestOf: { semifinals: 3, bronzeGame: null, final: 1 } });
    expect(input.bestOf).toMatchObject({ semifinals: 3, bronzeGame: null, final: 1, wildCard: null });
  });

  it("reads the points, the numbers and the flags", () => {
    const input = parseTournament({
      ...tournament, divisions: 2, qualifyingAmount: 4, playerLimit: null, official: false,
      points: { winRegulation: 3, winOvertime: 2, lossOvertime: 1, lossRegulation: 0 },
    });
    expect(input).toMatchObject({ divisions: 2, qualifyingAmount: 4, playerLimit: null, official: false, points: { winOvertime: 2 } });
  });

  it("names the field that is wrong", () => {
    expect(key(() => parseTournament({ ...tournament, name: undefined }))).toBe("fieldText");
    expect(key(() => parseTournament({ ...tournament, divisions: "2" }))).toBe("fieldInteger");
    expect(key(() => parseTournament({ ...tournament, official: "yes" }))).toBe("fieldBoolean");
    expect(key(() => parseTournament({ ...tournament, bestOf: [] }))).toBe("fieldObject");
    expect(key(() => parseTournament({ ...tournament, points: { winRegulation: 3 } }))).toBe("fieldInteger");
  });
});

describe("a player and an entry from JSON", () => {
  it("reads a player", () => {
    expect(parsePlayer({ firstName: "Ann", lastName: "Lee", nicknames: "A", birthDate: "1990-02-03" })).toMatchObject({ firstName: "Ann", birthDate: "1990-02-03" });
    expect(key(() => parsePlayer({ firstName: "Ann" }))).toBe("fieldText");
  });

  it("reads an entry, and a change that only has what is given", () => {
    expect(parseEntry({ playerId: 3, division: 1 })).toEqual({ playerId: 3, division: 1, teamId: null });
    expect(key(() => parseEntry({ division: 1 }))).toBe("fieldInteger");
    expect(parseEntryChange({})).toEqual({});
    expect(parseEntryChange({ teamId: null, disqualified: true })).toEqual({ teamId: null, disqualified: true });
    expect(key(() => parseEntryChange({ division: "1" }))).toBe("fieldInteger");
  });
});

import { describe, expect, it } from "vitest";
import {
  FORMAT_IDS, bracketOf, divisionCap, divisionMinimum, divisionProblems, firstRoundLabels, formatExists,
  formatProblems, getFormat, middleOf, minPlayers, playoffTotal,
} from "./formats";

describe("formats", () => {
  it("needs nothing for the manual format, which has no bracket", () => {
    expect(formatProblems("manual", 3, 5, 1)).toEqual([]);
    expect(bracketOf("manual", "fixed")).toBeNull();
  });

  it("knows the formats", () => {
    expect(FORMAT_IDS).toEqual(["manual", "single_division", "two_divisions_nhl", "two_divisions_cross", "two_divisions_middle"]);
    expect(formatExists("single_division")).toBe(true);
    expect(formatExists("nonsense")).toBe(false);
    expect(formatExists(null)).toBe(false);
  });

  it("treats an unknown format as manual", () => {
    expect(getFormat("nonsense").id).toBe("manual");
    expect(getFormat(null).id).toBe("manual");
    expect(getFormat("toString").id).toBe("manual");
  });

  it("fits a single division tournament", () => {
    expect(formatProblems("single_division", 1, 10, 8)).toEqual([]);
    expect(formatProblems("single_division", 1, 8, 4)).toEqual([]);
  });

  it("needs the number of divisions of the format", () => {
    expect(formatProblems("single_division", 2, 12, 4)).toEqual([{ code: "divisions-required", required: 1 }]);
    expect(formatProblems("two_divisions_nhl", 1, 12, 8)).toEqual([{ code: "divisions-required", required: 2 }]);
  });

  it("needs an allowed total of advancing entries", () => {
    // 2 divisions and 3 from each is 6
    expect(formatProblems("two_divisions_cross", 2, 14, 3)).toEqual([{ code: "advance-total", total: 6, allowed: [4, 8, 16] }]);
    expect(formatProblems("two_divisions_cross", 2, 14, 4)).toEqual([]);
    expect(formatProblems("two_divisions_nhl", 2, 20, 8)).toEqual([]);
  });

  it("needs enough entries in a division for the advancers", () => {
    // 9 entries in 2 divisions: the smaller has 4 and 4 advance from each
    expect(formatProblems("two_divisions_nhl", 2, 9, 4)).toEqual([]);
    expect(formatProblems("single_division", 1, 6, 8)).toEqual([{ code: "division-too-small", players: 6, advancing: 8 }]);
  });

  it("needs one more entry than advance for a wild card", () => {
    expect(formatProblems("single_division", 1, 8, 8, true)).toEqual([{ code: "wild-card-needs-extra" }]);
    expect(formatProblems("single_division", 1, 9, 8, true)).toEqual([]);
  });

  it("uses the chosen bracket or the default of the format", () => {
    expect(bracketOf("single_division", null)).toBe("reseed");
    expect(bracketOf("single_division", "fixed")).toBe("fixed");
    expect(bracketOf("two_divisions_nhl", "")).toBe("fixed");
    expect(bracketOf("two_divisions_cross", "nonsense")).toBe("reseed");
  });

  it("tells the first round of each pairing", () => {
    expect(firstRoundLabels("single_division", 4)).toEqual(["1 – 4", "2 – 3"]);
    expect(firstRoundLabels("two_divisions_nhl", 8)).toEqual(["A1 – A4", "A2 – A3", "B1 – B4", "B2 – B3"]);
    expect(firstRoundLabels("two_divisions_cross", 4)).toEqual(["A1 – B2", "B1 – A2"]);
    expect(firstRoundLabels("manual", 8)).toEqual([]);
  });

  it("adds the lower group to the advancers of the middle format", () => {
    expect(middleOf("two_divisions_middle")).toEqual({ lowerAdvance: 2 });
    expect(middleOf("two_divisions_nhl")).toBeNull();
    expect(playoffTotal("two_divisions_middle", 2, 3)).toBe(8);
    expect(playoffTotal("two_divisions_nhl", 2, 4)).toBe(8);
    // The first round has the eight of the playoffs, three from each division and two from the lower group
    expect(firstRoundLabels("two_divisions_middle", 6)).toEqual(["1 – 8", "2 – 7", "3 – 6", "4 – 5"]);
  });

  it("needs three from every division and entries for the lower group in the middle format", () => {
    expect(formatProblems("two_divisions_middle", 2, 14, 3)).toEqual([]);
    expect(formatProblems("two_divisions_middle", 2, 10, 3)).toEqual([]);
    expect(formatProblems("two_divisions_middle", 2, 14, 4)).not.toEqual([]);
    expect(formatProblems("two_divisions_middle", 2, 7, 3)).not.toEqual([]);
    // Four in a division is the least, so eight entries are enough and a small lower group is allowed
    expect(formatProblems("two_divisions_middle", 2, 8, 3)).toEqual([]);
    expect(formatProblems("two_divisions_middle", 2, 9, 3)).toEqual([]);
    expect(formatProblems("two_divisions_middle", 2, 14, 3, true)).toContainEqual({ code: "no-wild-card" });
  });

  it("needs more entries in a division than go to the upper group in the middle format", () => {
    expect(divisionMinimum("two_divisions_middle")).toBe(4);
    expect(divisionMinimum("two_divisions_nhl")).toBeNull();
    expect(divisionCap("two_divisions_middle", 9, 2)).toBe(5);
    expect(divisionCap("two_divisions_middle", 8, 2)).toBe(4);
    expect(divisionCap("two_divisions_nhl", 9, 2)).toBeNull();
    expect(divisionProblems("two_divisions_middle", { 1: 4, 2: 5 })).toEqual([]);
    expect(divisionProblems("two_divisions_middle", { 1: 3, 2: 6 })).toEqual([{ division: 1, size: 3, minimum: 4 }]);
    expect(divisionProblems("two_divisions_nhl", { 1: 1, 2: 9 })).toEqual([]);
  });

  it("knows the fewest entries of the formats", () => {
    expect(minPlayers("manual")).toBeNull();
    expect(minPlayers("single_division")).toBe(4);
    expect(minPlayers("two_divisions_nhl")).toBe(4);
    expect(minPlayers("two_divisions_middle")).toBe(8);
  });
});

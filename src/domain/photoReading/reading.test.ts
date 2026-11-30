import { describe, expect, it } from "vitest";
import { normalizeReport } from "./reading";

const side = { team: " BOS ", score: 3, shots: 31, hits: 20, faceoffs_won: 25, penalty_minutes: 4, power_play_goals: 1, power_play_opportunities: 3 };

describe("normalizeReport", () => {
  it("reads left as away and right as home", () => {
    const reading = normalizeReport({ is_game_stats_screen: true, left: side, right: { ...side, team: "TOR", score: 2 }, confidence: "high", notes: "" });
    expect(reading.isStatsScreen).toBe(true);
    expect(reading.away).toEqual({ team: "BOS", score: 3, shots: 31, hits: 20, faceoffsWon: 25, penaltyMinutes: 4, powerPlayGoals: 1, powerPlays: 3 });
    expect(reading.home).toMatchObject({ team: "TOR", score: 2 });
  });

  it("drops what is not a sane number", () => {
    const reading = normalizeReport({ is_game_stats_screen: true, left: { ...side, score: -1, shots: 1000, hits: 2.5, faceoffs_won: "20", penalty_minutes: null }, right: side });
    expect(reading.away).toMatchObject({ score: null, shots: null, hits: null, faceoffsWon: null, penaltyMinutes: null, powerPlays: 3 });
  });

  it("is safe with garbage: nothing is a stats screen, confidence is low", () => {
    for (const junk of [null, undefined, "x", 5, [], { left: "x", right: [] }]) {
      const reading = normalizeReport(junk);
      expect(reading).toMatchObject({ isStatsScreen: false, confidence: "low", notes: "" });
      expect(reading.away.score).toBeNull();
      expect(reading.home.team).toBeNull();
    }
  });

  it("only true means a stats screen", () => {
    expect(normalizeReport({ is_game_stats_screen: "true" }).isStatsScreen).toBe(false);
  });
});

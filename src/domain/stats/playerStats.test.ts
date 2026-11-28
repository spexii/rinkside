import { describe, expect, it } from "vitest";
import { WinType } from "../scoring/points";
import { playerStats, type PlayerGame } from "./playerStats";

const game = (over: Partial<PlayerGame> = {}): PlayerGame => ({
  tournamentId: 1,
  allStats: false,
  goalsFor: 3,
  goalsAgainst: 1,
  winType: WinType.Regulation,
  points: 3,
  regularSeason: true,
  ...over,
});

describe("playerStats", () => {
  it("counts the record by how the games were decided", () => {
    const stats = playerStats([
      game(),
      game({ goalsFor: 2, goalsAgainst: 1, winType: WinType.Overtime, points: 2 }),
      game({ goalsFor: 1, goalsAgainst: 2, winType: WinType.Shootout, points: 1 }),
      game({ goalsFor: 0, goalsAgainst: 4, points: 0 }),
    ]);

    expect(stats).toMatchObject({ games: 4, wins: 1, overtimeWins: 1, totalWins: 2, overtimeLosses: 1, losses: 1, winPercent: 50 });
    expect(stats).toMatchObject({ goalsFor: 6, goalsAgainst: 8, goalDiff: -2, points: 6, pointsPerGame: 1.5, shutouts: 0 });
    expect(stats.goalsForPerGame).toBe(1.5);
    expect(stats.goalsAgainstPerGame).toBe(2);
  });

  it("counts a shutout when the opponent scored nothing", () => {
    expect(playerStats([game({ goalsAgainst: 0 }), game()]).shutouts).toBe(1);
  });

  it("does not count playoff games in the points per game", () => {
    const stats = playerStats([game(), game({ regularSeason: false, points: 0 })]);

    expect(stats.points).toBe(3);
    expect(stats.pointsPerGame).toBe(3);
  });

  it("has no ratios without games, and no points average without regular season games", () => {
    const empty = playerStats([]);

    expect(empty).toMatchObject({ games: 0, winPercent: null, goalsForPerGame: null, pointsPerGame: null, shotsPerGame: null });
    expect(playerStats([game({ regularSeason: false, points: 0 })]).pointsPerGame).toBeNull();
  });

  it("uses the full stats only from the tournaments that collected them", () => {
    const stats = playerStats([
      game({ allStats: true, goalsFor: 4, shots: 30, hits: 20, faceoffsWon: 25, faceoffsLost: 15, penaltyMinutes: 4, powerPlayGoals: 1, powerPlays: 4, powerPlayGoalsAgainst: 1, shortHanded: 2 }),
      game({ allStats: true, goalsFor: 1, shots: 10, hits: 10, faceoffsWon: 15, faceoffsLost: 25, penaltyMinutes: 2, powerPlayGoals: 0, powerPlays: 1, powerPlayGoalsAgainst: 0, shortHanded: 2 }),
      // A tournament without the stats: its games count in the record but not in the averages
      game({ allStats: false, goalsFor: 9, shots: 0 }),
    ]);

    expect(stats.games).toBe(3);
    expect(stats.allStatsGames).toBe(2);
    expect(stats).toMatchObject({ shots: 40, hits: 30, penaltyMinutes: 6, shotsPerGame: 20, hitsPerGame: 15, penaltyMinutesPerGame: 3 });
    expect(stats.shootingPercent).toBe(12.5); // 5 goals from 40 shots, the 9 goals of the other game are left out
    expect(stats.faceoffPercent).toBe(50);
    expect(stats.powerPlayPercent).toBe(20);
    expect(stats.penaltyKillPercent).toBe(75);
  });

  it("gives no percent when there is nothing to divide by", () => {
    const stats = playerStats([game({ allStats: true, shots: 0, powerPlays: 0, shortHanded: 0 })]);

    expect(stats).toMatchObject({ shootingPercent: null, powerPlayPercent: null, penaltyKillPercent: null, faceoffPercent: null });
  });
});

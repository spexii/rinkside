import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase } from "@/db/testDatabase";
import { games, players, teams, tournamentEntries, tournamentTopScorers, tournamentTrophies, tournaments } from "@/db/schema";
import { Forbidden } from "@/policy/policy";
import type { ServiceContext } from "./context";
import { getStats, getTrophies, listTeams } from "./stats";

/** Needs a PostgreSQL server: set TEST_DATABASE_URL (see database.test.ts). Skipped without it. */
const adminUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!adminUrl)("stats, trophies and teams", () => {
  let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
  let a: number, b: number;

  const context = (actor: ServiceContext["actor"] = { id: "u", role: "user" }): ServiceContext => ({
    db: testDb.db,
    actor,
    settings: { readAccess: "members" },
  });

  beforeAll(async () => {
    testDb = await createTestDatabase(adminUrl!);
    const { db } = testDb;
    [{ id: a }, { id: b }] = await db.insert(players).values([{ firstName: "Ann", lastName: "A" }, { firstName: "Bea", lastName: "B" }]).returning();
    const [bos, tor] = await db.insert(teams).values([{ city: "Boston", name: "Bruins", initials: "BOS" }, { city: "Toronto", name: "Maple Leafs", initials: "TOR" }]).returning();

    const [official] = await db.insert(tournaments).values({ name: "Official", place: "H", console: "PS5", game: "NHL", startDate: "2026-01-01", allStats: true }).returning();
    const [fun] = await db.insert(tournaments).values({ name: "Fun", place: "H", console: "PS5", game: "NHL", startDate: "2026-02-01", official: false }).returning();
    for (const t of [official, fun]) {
      await db.insert(tournamentEntries).values([
        { tournamentId: t.id, playerId: a, division: 1, teamId: bos.id },
        { tournamentId: t.id, playerId: b, division: 1, teamId: t.id === official.id ? tor.id : bos.id },
      ]);
    }
    const base = { tournamentId: official.id, division: 1, gameType: 0, homePlayerId: a, awayPlayerId: b, closed: true };
    await db.insert(games).values([
      { ...base, homeScore: 4, awayScore: 1, homeShots: 30, awayShots: 20, homeHits: 10, awayHits: 12, homeFaceoffsWon: 30, awayFaceoffsWon: 20, homePenaltyMinutes: 2, awayPenaltyMinutes: 4, homePowerPlayGoals: 1, homePowerPlays: 2, awayPowerPlayGoals: 0, awayPowerPlays: 3 },
      { ...base, homePlayerId: b, awayPlayerId: a, homeScore: 3, awayScore: 2, winType: 2 },
      { ...base, homeScore: 9, awayScore: 0, voided: true }, // does not count
      { ...base, homeScore: 5, awayScore: 0, winType: 4 }, // a walkover, does not count
      { ...base, homeScore: 2, awayScore: 2 }, // level, cannot count
      { ...base, tournamentId: fun.id, homeScore: 7, awayScore: 0 }, // unofficial, does not count
      { ...base, division: 0, gameType: 1, homeScore: 1, awayScore: 0 }, // a playoff game
    ]);

    await db.insert(tournamentTrophies).values({ tournamentId: official.id, goldPlayerId: a, silverPlayerId: b });
    await db.insert(tournamentTrophies).values({ tournamentId: fun.id, goldPlayerId: b });
    await db.insert(tournamentTopScorers).values([{ tournamentId: official.id, playerId: a }, { tournamentId: official.id, playerId: b }]);
  });

  afterAll(async () => {
    await testDb?.drop();
  });

  it("works out the regular season stats from the games that count", async () => {
    const [ann, bea] = await getStats(context());

    expect(ann).toMatchObject({ name: "Ann A", games: 2, wins: 1, overtimeLosses: 1, goalsFor: 6, goalsAgainst: 4, points: 4, shutouts: 0 });
    expect(bea).toMatchObject({ name: "Bea B", games: 2, losses: 1, overtimeWins: 1, goalsFor: 4, goalsAgainst: 6, points: 2 });
    // Only the first game has the stats of the shots, the second has none (null counts as 0 in a tournament with all stats)
    expect(ann.shots).toBe(30);
    expect(ann.faceoffPercent).toBe(60);
    expect(ann.powerPlayPercent).toBe(50);
    expect(ann.penaltyKillPercent).toBeCloseTo((1 - 0 / 3) * 100);
  });

  it("works out the playoff stats apart", async () => {
    const [ann, bea] = await getStats(context(), "playoffs");

    expect(ann).toMatchObject({ games: 1, wins: 1, points: 0, shutouts: 1 });
    expect(bea).toMatchObject({ games: 1, losses: 1 });
  });

  it("counts the medals and the goal scoring titles of the official tournaments", async () => {
    const trophies = await getTrophies(context());

    expect(trophies.players).toEqual([
      expect.objectContaining({ name: "Ann A", gold: 1, silver: 0, topScorer: 1 }),
      expect.objectContaining({ name: "Bea B", gold: 0, silver: 1, topScorer: 1 }),
    ]);
    expect(trophies.tournaments).toHaveLength(1);
    expect(trophies.tournaments[0]).toMatchObject({ name: "Official", gold: "Ann A", silver: "Bea B", bronze: null });
    expect(trophies.tournaments[0].topScorers.sort()).toEqual(["Ann A", "Bea B"]);
  });

  it("lists the teams with how often they were picked in official tournaments", async () => {
    const list = await listTeams(context());

    expect(list.map((t) => [t.initials, t.picks])).toEqual([["BOS", 1], ["TOR", 1]]);
  });

  it("asks for a sign-in", async () => {
    await expect(getStats(context(null))).rejects.toThrow(Forbidden);
    await expect(getTrophies(context(null))).rejects.toThrow(Forbidden);
    await expect(listTeams(context(null))).rejects.toThrow(Forbidden);
  });
});

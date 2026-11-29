import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDatabase } from "@/db/testDatabase";
import { games, players, teams, tournamentEntries, tournamentResults, tournaments } from "@/db/schema";
import { seededRng } from "@/domain/random";
import { Forbidden } from "@/policy/policy";
import type { ServiceContext } from "./context";
import { InUse, InvalidInput } from "./errors";
import { clearSchedule, drawPickOrder, generateSchedule } from "./schedule";
import { addEntry, createTournament } from "./tournamentAdmin";

const adminUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!adminUrl)("the schedule and the pick order", () => {
  let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
  let ids: number[];
  let team: number;
  const as = (role: "user" | "moderator" | null): ServiceContext => ({
    db: testDb.db,
    actor: role ? { id: "u", role } : null,
    settings: { readAccess: "members" },
  });
  const mod = () => as("moderator");
  const base = { name: "Cup", place: "Home", console: "PS5", game: "NHL 26", startDate: "2026-05-01" };

  beforeAll(async () => {
    testDb = await createTestDatabase(adminUrl!);
    ids = (
      await testDb.db
        .insert(players)
        .values(Array.from({ length: 8 }, (_, i) => ({ firstName: `P${i}`, lastName: "X" })))
        .returning()
    ).map((p) => p.id);
    [{ id: team }] = await testDb.db.insert(teams).values({ city: "Boston", name: "Bruins", initials: "BOS" }).returning();
  });
  afterAll(async () => {
    await testDb.drop();
  });

  async function setUp(options: { divisions?: number; gameCycles?: number; players?: number[]; divisionOf?: (i: number) => number } = {}) {
    const id = await createTournament(mod(), { ...base, divisions: options.divisions ?? 1, gameCycles: options.gameCycles ?? 1 });
    const who = options.players ?? ids.slice(0, 4);
    for (const [i, playerId] of who.entries()) {
      await addEntry(mod(), id, { playerId, division: options.divisionOf ? options.divisionOf(i) : 1, teamId: team });
    }
    return id;
  }

  it("makes every pair play once per cycle, with the teams", async () => {
    const id = await setUp({ gameCycles: 2, players: ids.slice(0, 5) });
    expect(await generateSchedule(mod(), id, seededRng(1))).toBe(20);
    const rows = await testDb.db.select().from(games).where(eq(games.tournamentId, id));
    expect(rows).toHaveLength(20);
    for (const cycle of [1, 2]) {
      const pairs = rows.filter((g) => g.cycle === cycle).map((g) => [g.homePlayerId, g.awayPlayerId].sort().join("-"));
      expect(new Set(pairs).size).toBe(10);
    }
    expect(rows.every((g) => g.division === 1 && g.gameType === 0 && !g.closed && g.homeTeamId === team)).toBe(true);
  });

  it("schedules each division on its own and leaves out the disqualified", async () => {
    const id = await setUp({ divisions: 2, players: ids.slice(0, 7), divisionOf: (i) => (i < 4 ? 1 : 2) });
    await testDb.db.update(tournamentEntries).set({ disqualified: true }).where(eq(tournamentEntries.playerId, ids[6]));
    // Division 1 has 4 players (6 games), division 2 has 2 left (1 game)
    expect(await generateSchedule(mod(), id, seededRng(2))).toBe(7);
    const rows = await testDb.db.select().from(games).where(eq(games.tournamentId, id));
    expect(rows.filter((g) => g.division === 2)).toHaveLength(1);
    expect(rows.some((g) => g.homePlayerId === ids[6] || g.awayPlayerId === ids[6])).toBe(false);
  });

  it("refuses without a division, twice, and for the wrong people", async () => {
    const open = await setUp({ divisionOf: (i) => (i === 0 ? 0 : 1) });
    await expect(generateSchedule(mod(), open)).rejects.toBeInstanceOf(InvalidInput);
    const id = await setUp();
    await generateSchedule(mod(), id, seededRng(3));
    await expect(generateSchedule(mod(), id)).rejects.toBeInstanceOf(InUse);
    await expect(generateSchedule(as("user"), id)).rejects.toBeInstanceOf(Forbidden);
    await expect(generateSchedule(as(null), id)).rejects.toBeInstanceOf(Forbidden);
    const empty = await createTournament(mod(), base);
    await expect(generateSchedule(mod(), empty)).rejects.toBeInstanceOf(InvalidInput);
  });

  it("clears an unplayed schedule, but not a played one", async () => {
    const id = await setUp();
    await generateSchedule(mod(), id, seededRng(4));
    expect(await clearSchedule(mod(), id)).toBe(6);
    await generateSchedule(mod(), id, seededRng(5));
    await testDb.db.update(games).set({ closed: true, homeScore: 2 }).where(eq(games.tournamentId, id));
    await expect(clearSchedule(mod(), id)).rejects.toBeInstanceOf(InUse);
  });

  it("draws the pick order, with the last winner first", async () => {
    const [previous] = await testDb.db
      .insert(tournaments)
      .values({ ...base, name: "Before", startDate: "2026-01-01", closed: true })
      .returning();
    await testDb.db.insert(tournamentResults).values([
      { tournamentId: previous.id, playerId: ids[2], rank: 1, points: 1200 },
      { tournamentId: previous.id, playerId: ids[0], rank: 2, points: 1160 },
    ]);
    const id = await setUp({ players: ids.slice(0, 6) });
    const order = await drawPickOrder(mod(), id, seededRng(7));
    expect(order).toHaveLength(6);
    expect(new Set(order).size).toBe(6);
    expect(order[0]).toBe(ids[2]);
    const saved = await testDb.db.select().from(tournamentEntries).where(eq(tournamentEntries.tournamentId, id));
    expect(saved.map((e) => e.pickOrder).sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(saved.find((e) => e.playerId === ids[2])!.pickOrder).toBe(1);
    // Again is fine
    await expect(drawPickOrder(mod(), id, seededRng(8))).resolves.toHaveLength(6);
    await expect(drawPickOrder(as("user"), id)).rejects.toBeInstanceOf(Forbidden);
  });
});

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase } from "@/db/testDatabase";
import { games, players, teams, tournaments } from "@/db/schema";
import { Forbidden } from "@/policy/policy";
import type { ServiceContext } from "./context";
import { InUse, InvalidInput } from "./errors";
import { addEntry, createTournament, deleteTournament, removeEntry, updateEntry, updateTournament, type TournamentInput } from "./tournamentAdmin";
import { eq } from "drizzle-orm";

const adminUrl = process.env.TEST_DATABASE_URL;
const base: TournamentInput = { name: "Cup", place: "Home", console: "PS5", game: "NHL 26", startDate: "2026-03-14" };

describe.skipIf(!adminUrl)("creating tournaments and managing entries", () => {
  let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
  let a: number, b: number, c: number, team: number;
  const as = (role: "user" | "moderator" | "admin" | null): ServiceContext => ({
    db: testDb.db,
    actor: role ? { id: "u", role } : null,
    settings: { readAccess: "members" },
  });
  const mod = () => as("moderator");

  beforeAll(async () => {
    testDb = await createTestDatabase(adminUrl!);
    [{ id: a }, { id: b }, { id: c }] = await testDb.db
      .insert(players)
      .values([{ firstName: "A", lastName: "A" }, { firstName: "B", lastName: "B" }, { firstName: "C", lastName: "C" }])
      .returning();
    [{ id: team }] = await testDb.db.insert(teams).values({ city: "Boston", name: "Bruins", initials: "BOS" }).returning();
  });
  afterAll(async () => {
    await testDb.drop();
  });

  it("creates a tournament with defaults and updates it", async () => {
    const id = await createTournament(mod(), base);
    const [t] = await testDb.db.select().from(tournaments).where(eq(tournaments.id, id));
    expect(t).toMatchObject({ divisions: 1, gameCycles: 1, official: true, closed: false, format: "manual", bracket: null, pointsWinRegulation: 3 });
    expect(await updateTournament(mod(), id, { ...base, name: "Cup 2", endDate: "2026-03-15", bestOf: { final: 3 } })).toBe(true);
    const [u] = await testDb.db.select().from(tournaments).where(eq(tournaments.id, id));
    expect(u).toMatchObject({ name: "Cup 2", finalBestOf: 3, semifinalsBestOf: null });
    expect(await updateTournament(mod(), 999999, base)).toBe(false);
  });

  it("sets the bracket of a format and refuses a format that needs other divisions", async () => {
    const id = await createTournament(mod(), { ...base, format: "single_division" });
    const [t] = await testDb.db.select().from(tournaments).where(eq(tournaments.id, id));
    expect(t.bracket).toBe("reseed");
    await expect(createTournament(mod(), { ...base, format: "two_divisions_nhl", divisions: 1 })).rejects.toBeInstanceOf(InvalidInput);
  });

  it("refuses bad input", async () => {
    const bad: Partial<TournamentInput>[] = [
      { name: " " },
      { startDate: "2026-02-30" },
      { endDate: "2026-03-01" },
      { divisions: 0 },
      { playerLimit: 1 },
      { bestOf: { final: 2 } },
      { format: "nope" },
      { points: { winRegulation: 1, winOvertime: 2, lossOvertime: 1, lossRegulation: 0 } },
    ];
    for (const b of bad) await expect(createTournament(mod(), { ...base, ...b })).rejects.toBeInstanceOf(InvalidInput);
  });

  it("denies users and visitors, and deleting to moderators", async () => {
    await expect(createTournament(as("user"), base)).rejects.toBeInstanceOf(Forbidden);
    await expect(createTournament(as(null), base)).rejects.toBeInstanceOf(Forbidden);
    await expect(deleteTournament(mod(), 1)).rejects.toBeInstanceOf(Forbidden);
    await expect(addEntry(as("user"), 1, { playerId: a })).rejects.toBeInstanceOf(Forbidden);
  });

  it("manages entries: limit, duplicates, divisions, teams", async () => {
    const id = await createTournament(mod(), { ...base, playerLimit: 2, divisions: 2 });
    await addEntry(mod(), id, { playerId: a, division: 1, teamId: team });
    await expect(addEntry(mod(), id, { playerId: a })).rejects.toBeInstanceOf(InvalidInput);
    await expect(addEntry(mod(), id, { playerId: b, division: 3 })).rejects.toBeInstanceOf(InvalidInput);
    await expect(addEntry(mod(), id, { playerId: b, teamId: 999999 })).rejects.toBeInstanceOf(InvalidInput);
    await expect(addEntry(mod(), id, { playerId: 999999 })).rejects.toBeInstanceOf(InvalidInput);
    await addEntry(mod(), id, { playerId: b });
    await expect(addEntry(mod(), id, { playerId: c })).rejects.toThrow("full");
    expect(await updateEntry(mod(), id, b, { division: 2, teamId: team })).toBe(true);
    expect(await updateEntry(mod(), id, c, { division: 1 })).toBe(false);
    // The limit can stay, but not go below the entries
    await expect(updateTournament(mod(), id, { ...base, divisions: 2, playerLimit: 2 })).resolves.toBe(true);
    const roomy = await createTournament(mod(), base);
    for (const p of [a, b, c]) await addEntry(mod(), roomy, { playerId: p });
    await expect(updateTournament(mod(), roomy, { ...base, playerLimit: 2 })).rejects.toBeInstanceOf(InvalidInput);
  });

  it("will not take out an entry with games, but disqualifies it", async () => {
    const id = await createTournament(mod(), base);
    await addEntry(mod(), id, { playerId: a, division: 1 });
    await addEntry(mod(), id, { playerId: b, division: 1 });
    await testDb.db.insert(games).values({ tournamentId: id, division: 1, gameType: 0, homePlayerId: a, awayPlayerId: b, homeScore: 0, awayScore: 0 });
    await expect(removeEntry(mod(), id, a)).rejects.toBeInstanceOf(InUse);
    expect(await updateEntry(mod(), id, a, { disqualified: true })).toBe(true);
    const id2 = await createTournament(mod(), base);
    await addEntry(mod(), id2, { playerId: c });
    expect(await removeEntry(mod(), id2, c)).toBe(true);
    expect(await removeEntry(mod(), id2, c)).toBe(false);
  });

  it("freezes a closed tournament", async () => {
    const id = await createTournament(mod(), base);
    await testDb.db.update(tournaments).set({ closed: true }).where(eq(tournaments.id, id));
    await expect(updateTournament(mod(), id, base)).rejects.toBeInstanceOf(InUse);
    await expect(addEntry(mod(), id, { playerId: a })).rejects.toBeInstanceOf(InUse);
    expect(await deleteTournament(as("admin"), id)).toBe(true);
  });
});

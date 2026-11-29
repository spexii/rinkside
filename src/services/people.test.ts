import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase } from "@/db/testDatabase";
import { tournamentEntries, tournaments } from "@/db/schema";
import { Forbidden } from "@/policy/policy";
import type { ServiceContext } from "./context";
import { InUse, InvalidInput } from "./errors";
import { createPlayer, createTeam, deletePlayer, deleteTeam, updatePlayer, updateTeam } from "./people";

const adminUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!adminUrl)("adding and changing players and teams", () => {
  let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
  const as = (role: "user" | "moderator" | "admin" | null): ServiceContext => ({
    db: testDb.db,
    actor: role ? { id: "u", role } : null,
    settings: { readAccess: "members" },
  });

  beforeAll(async () => {
    testDb = await createTestDatabase(adminUrl!);
  });
  afterAll(async () => {
    await testDb.drop();
  });

  it("lets a moderator add and edit a player, and trims the input", async () => {
    const id = await createPlayer(as("moderator"), { firstName: " Ann ", lastName: "Alpha", nicknames: "  ", birthDate: "1990-05-17" });
    expect(await updatePlayer(as("moderator"), id, { firstName: "Anna", lastName: "Alpha", nicknames: "Annie" })).toBe(true);
    expect(await updatePlayer(as("moderator"), 999999, { firstName: "X", lastName: "Y" })).toBe(false);
  });

  it("refuses bad input", async () => {
    const mod = as("moderator");
    await expect(createPlayer(mod, { firstName: "", lastName: "A" })).rejects.toBeInstanceOf(InvalidInput);
    await expect(createPlayer(mod, { firstName: "A", lastName: "B", birthDate: "1990-02-31" })).rejects.toBeInstanceOf(InvalidInput);
    await expect(createPlayer(mod, { firstName: "A", lastName: "B", birthDate: "17.5.1990" })).rejects.toBeInstanceOf(InvalidInput);
    await expect(createPlayer(mod, { firstName: "A", lastName: "B", birthDate: "1990-13-01" })).rejects.toBeInstanceOf(InvalidInput);
  });

  it("denies players to users and visitors, and deleting to moderators", async () => {
    await expect(createPlayer(as("user"), { firstName: "A", lastName: "B" })).rejects.toBeInstanceOf(Forbidden);
    await expect(createPlayer(as(null), { firstName: "A", lastName: "B" })).rejects.toBeInstanceOf(Forbidden);
    await expect(deletePlayer(as("moderator"), 1)).rejects.toBeInstanceOf(Forbidden);
    await expect(createTeam(as("moderator"), { city: "Boston", name: "Bruins", initials: "BOS" })).rejects.toBeInstanceOf(Forbidden);
  });

  it("deletes a player who has not played, but not one who has", async () => {
    const admin = as("admin");
    const lone = await createPlayer(admin, { firstName: "Lone", lastName: "Wolf" });
    expect(await deletePlayer(admin, lone)).toBe(true);
    expect(await deletePlayer(admin, lone)).toBe(false);

    const entered = await createPlayer(admin, { firstName: "In", lastName: "Cup" });
    const [t] = await testDb.db
      .insert(tournaments)
      .values({ name: "Cup", place: "Home", console: "PS5", game: "NHL", startDate: "2026-01-01" })
      .returning();
    await testDb.db.insert(tournamentEntries).values({ tournamentId: t.id, playerId: entered, division: 1 });
    await expect(deletePlayer(admin, entered)).rejects.toBeInstanceOf(InUse);
  });

  it("keeps team initials unique, uppercased, and a picked team stays", async () => {
    const admin = as("admin");
    const bos = await createTeam(admin, { city: "Boston", name: "Bruins", initials: "bos" });
    await expect(createTeam(admin, { city: "Bos", name: "Other", initials: "BOS" })).rejects.toBeInstanceOf(InvalidInput);
    await expect(createTeam(admin, { city: "X", name: "Y", initials: "no way" })).rejects.toBeInstanceOf(InvalidInput);
    const tor = await createTeam(admin, { city: "Toronto", name: "Maple Leafs", initials: "TOR" });
    // Keeping its own initials is fine, taking another team's is not
    expect(await updateTeam(admin, tor, { city: "Toronto", name: "Leafs", initials: "TOR" })).toBe(true);
    await expect(updateTeam(admin, tor, { city: "Toronto", name: "Leafs", initials: "BOS" })).rejects.toBeInstanceOf(InvalidInput);

    const [t] = await testDb.db
      .insert(tournaments)
      .values({ name: "Cup 2", place: "Home", console: "PS5", game: "NHL", startDate: "2026-02-01" })
      .returning();
    const p = await createPlayer(admin, { firstName: "P", lastName: "Q" });
    await testDb.db.insert(tournamentEntries).values({ tournamentId: t.id, playerId: p, division: 1, teamId: bos });
    await expect(deleteTeam(admin, bos)).rejects.toBeInstanceOf(InUse);
    expect(await deleteTeam(admin, tor)).toBe(true);
  });
});

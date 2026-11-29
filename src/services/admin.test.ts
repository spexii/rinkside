import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createAuth } from "@/auth/auth";
import { createTestDatabase } from "@/db/testDatabase";
import { players, sessions, tournamentEntries } from "@/db/schema";
import { Forbidden } from "@/policy/policy";
import type { ServiceContext } from "./context";
import { InvalidInput } from "./errors";
import { createAccount, getRankingPoints, getSiteSettings, listUsers, saveRankingPoints, saveSiteSettings, setUserPassword, updateUserAccount } from "./admin";

const adminUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!adminUrl)("users and settings", () => {
  let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
  let auth: ReturnType<typeof createAuth>;
  let playerA: number, playerB: number;
  const ctx = (role: "user" | "moderator" | "admin" | null, id = "me"): ServiceContext => ({
    db: testDb.db,
    actor: role ? { id, role } : null,
    settings: { readAccess: "members" },
  });
  const ok = { name: "Ann", email: "ann@example.com", username: "ann", password: "password1" };

  beforeAll(async () => {
    testDb = await createTestDatabase(adminUrl!);
    auth = createAuth({ db: testDb.db, secret: "x".repeat(32), baseURL: "http://localhost:3000" });
    [{ id: playerA }, { id: playerB }] = await testDb.db.insert(players).values([{ firstName: "A", lastName: "A" }, { firstName: "B", lastName: "B" }]).returning();
  });
  afterAll(async () => {
    await testDb.drop();
  });

  it("is for admins only", async () => {
    await expect(listUsers(ctx("moderator"))).rejects.toBeInstanceOf(Forbidden);
    await expect(createAccount(ctx("user"), auth, ok)).rejects.toBeInstanceOf(Forbidden);
    await expect(getSiteSettings(ctx("moderator"))).rejects.toBeInstanceOf(Forbidden);
    await expect(saveSiteSettings(ctx(null), { siteName: "x" })).rejects.toBeInstanceOf(Forbidden);
  });

  it("makes accounts, refusing duplicates and bad input", async () => {
    const admin = ctx("admin");
    const id = await createAccount(admin, auth, { ...ok, playerId: playerA, role: "moderator" });
    const listed = (await listUsers(admin)).find((u) => u.id === id)!;
    expect(listed).toMatchObject({ username: "ann", role: "moderator", playerName: "A A", banned: false });
    // The new user can sign in
    const signedIn = await auth.api.signInUsername({ body: { username: "ann", password: "password1" } });
    expect(signedIn.user.id).toBe(id);
    await expect(createAccount(admin, auth, { ...ok, username: "other" })).rejects.toThrow("email");
    await expect(createAccount(admin, auth, { ...ok, email: "o@example.com" })).rejects.toThrow("username");
    await expect(createAccount(admin, auth, { ...ok, email: "o@example.com", username: "other", playerId: playerA })).rejects.toThrow("linked");
    await expect(createAccount(admin, auth, { ...ok, email: "o@example.com", username: "other", password: "short" })).rejects.toBeInstanceOf(InvalidInput);
    await expect(createAccount(admin, auth, { ...ok, email: "o@example.com", username: "other", playerId: 99999 })).rejects.toThrow("no such player");
  });

  it("changes roles and links, and keeps an admin", async () => {
    const root = await createAccount(ctx("admin"), auth, { name: "Root", email: "root@example.com", username: "root", password: "password1", role: "admin" });
    const user = (await listUsers(ctx("admin"))).find((u) => u.username === "ann")!;
    expect(await updateUserAccount(ctx("admin", root), user.id, { role: "user", playerId: playerB })).toBe(true);
    expect((await listUsers(ctx("admin"))).find((u) => u.id === user.id)).toMatchObject({ role: "user", playerId: playerB });
    expect(await updateUserAccount(ctx("admin", root), user.id, { playerId: null })).toBe(true);
    expect(await updateUserAccount(ctx("admin", root), "nope", { role: "user" })).toBe(false);
    await expect(updateUserAccount(ctx("admin", root), user.id, { role: "wizard" as never })).rejects.toBeInstanceOf(InvalidInput);
    // The only admin cannot be demoted or banned, not even by themselves
    await expect(updateUserAccount(ctx("admin", root), root, { role: "user" })).rejects.toBeInstanceOf(InvalidInput);
    await expect(updateUserAccount(ctx("admin", root), root, { banned: true })).rejects.toBeInstanceOf(InvalidInput);
    await expect(updateUserAccount(ctx("admin", user.id), root, { role: "user" })).rejects.toThrow("at least one admin");
  });

  it("bans, ends the sessions, and sets a password", async () => {
    const admin = ctx("admin");
    const victim = await createAccount(admin, auth, { name: "V", email: "v@example.com", username: "vic", password: "password1" });
    await auth.api.signInUsername({ body: { username: "vic", password: "password1" } });
    expect((await testDb.db.select().from(sessions).where(eq(sessions.userId, victim))).length).toBe(1);
    await updateUserAccount(admin, victim, { banned: true, banReason: "spam" });
    expect((await testDb.db.select().from(sessions).where(eq(sessions.userId, victim))).length).toBe(0);
    expect((await listUsers(admin)).find((u) => u.id === victim)).toMatchObject({ banned: true, banReason: "spam" });
    await updateUserAccount(admin, victim, { banned: false });

    expect(await setUserPassword(admin, auth, victim, "newpassword1")).toBe(true);
    await expect(auth.api.signInUsername({ body: { username: "vic", password: "password1" } })).rejects.toBeTruthy();
    await expect(auth.api.signInUsername({ body: { username: "vic", password: "newpassword1" } })).resolves.toBeTruthy();
    await expect(setUserPassword(admin, auth, victim, "short")).rejects.toBeInstanceOf(InvalidInput);
    expect(await setUserPassword(admin, auth, "nope", "newpassword1")).toBe(false);
  });

  it("saves settings and the ranking points", async () => {
    const admin = ctx("admin");
    expect(await getSiteSettings(admin)).toMatchObject({ siteName: "Rinkside", compensationPoints: 600, rankingWeights: [1, 0.75, 0.5, 0.25] });
    const saved = await saveSiteSettings(admin, { siteName: "My Cup", readAccess: "public", rankingWeights: [1, 0.5], compensationPoints: 500, lotteryWeights: [5, 3, 1] });
    expect(saved).toMatchObject({ siteName: "My Cup", readAccess: "public", rankingWeights: [1, 0.5], compensationPoints: 500, lotteryWeights: [5, 3, 1] });
    await expect(saveSiteSettings(admin, { rankingWeights: [] })).rejects.toBeInstanceOf(InvalidInput);
    await expect(saveSiteSettings(admin, { rankingWeights: [2] })).rejects.toBeInstanceOf(InvalidInput);
    await expect(saveSiteSettings(admin, { compensationPoints: -1 })).rejects.toBeInstanceOf(InvalidInput);
    await expect(saveSiteSettings(admin, { siteName: " " })).rejects.toBeInstanceOf(InvalidInput);

    expect((await getRankingPoints(ctx("user")))[0]).toEqual({ place: 1, points: 1200 });
    await expect(saveRankingPoints(ctx("user"), [10])).rejects.toBeInstanceOf(Forbidden);
    await saveRankingPoints(ctx("moderator"), [100, 80, 80, 10]);
    expect(await getRankingPoints(ctx("user"))).toEqual([{ place: 1, points: 100 }, { place: 2, points: 80 }, { place: 3, points: 80 }, { place: 4, points: 10 }]);
    await expect(saveRankingPoints(ctx("moderator"), [10, 20])).rejects.toBeInstanceOf(InvalidInput);
    await expect(saveRankingPoints(ctx("moderator"), [])).rejects.toBeInstanceOf(InvalidInput);
    await expect(saveRankingPoints(ctx("moderator"), [1.5])).rejects.toBeInstanceOf(InvalidInput);
    void tournamentEntries;
  });
});

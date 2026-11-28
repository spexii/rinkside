import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase } from "@/db/testDatabase";
import { players, users } from "@/db/schema";
import { createAuth, type Auth } from "./auth";
import { createUser } from "./createUser";

/** Needs a PostgreSQL server: set TEST_DATABASE_URL (see database.test.ts). Skipped without it. */
const adminUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!adminUrl)("authentication", () => {
  let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
  let auth: Auth;

  beforeAll(async () => {
    testDb = await createTestDatabase(adminUrl!);
    auth = createAuth({ db: testDb.db, secret: "a-test-secret-that-is-long-enough-to-sign-with", baseURL: "http://localhost:3000" });
    await createUser(auth, { name: "Ada Admin", email: "Ada@Example.com", username: "AdaA", password: "correct horse", role: "admin" });
  });

  afterAll(async () => {
    await testDb?.drop();
  });

  it("signs in with the username, in any case", async () => {
    const result = await auth.api.signInUsername({ body: { username: "adaa", password: "correct horse" } });

    expect(result?.user).toMatchObject({ email: "ada@example.com", username: "adaa", displayUsername: "AdaA", role: "admin" });
    expect(result?.token).toBeTruthy();
  });

  it("signs in with the email", async () => {
    const result = await auth.api.signInEmail({ body: { email: "ada@example.com", password: "correct horse" } });

    expect(result?.user.id).toBeTruthy();
  });

  it("does not sign in with a wrong password or an unknown name", async () => {
    await expect(auth.api.signInUsername({ body: { username: "adaa", password: "wrong password" } })).rejects.toThrow();
    await expect(auth.api.signInUsername({ body: { username: "nobody", password: "correct horse" } })).rejects.toThrow();
  });

  it("has no sign-up: accounts are made by an admin", async () => {
    await expect(
      auth.api.signUpEmail({ body: { name: "Mallory", email: "m@example.com", password: "password123", username: "mallory" } }),
    ).rejects.toThrow();
    expect(await testDb.db.select().from(users).where(eq(users.username, "mallory"))).toEqual([]);
  });

  it("makes ordinary users by default, and links a user to a player", async () => {
    const [player] = await testDb.db.insert(players).values({ firstName: "Pat", lastName: "Player" }).returning();
    const user = await createUser(auth, { name: "Pat", email: "pat@example.com", username: "pat", password: "password123", playerId: player.id });

    const [row] = await testDb.db.select().from(users).where(eq(users.id, user.id));
    expect(row).toMatchObject({ role: "user", playerId: player.id, banned: false, emailVerified: false });

    // The player is deleted: the user stays, unlinked
    await testDb.db.delete(players).where(eq(players.id, player.id));
    const [after] = await testDb.db.select().from(users).where(eq(users.id, user.id));
    expect(after.playerId).toBeNull();
  });

  it("keeps a banned user out", async () => {
    await createUser(auth, { name: "Bo", email: "bo@example.com", username: "bobby", password: "password123" });
    await testDb.db.update(users).set({ banned: true }).where(eq(users.username, "bobby"));

    await expect(auth.api.signInUsername({ body: { username: "bobby", password: "password123" } })).rejects.toThrow();
  });

  it("does not take a username or an email twice", async () => {
    await expect(
      createUser(auth, { name: "Dup", email: "other@example.com", username: "ADAA", password: "password123" }),
    ).rejects.toThrow();
    await expect(
      createUser(auth, { name: "Dup", email: "ADA@example.com", username: "dup", password: "password123" }),
    ).rejects.toThrow();
  });
});

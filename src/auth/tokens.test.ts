import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDatabase } from "@/db/testDatabase";
import { apiTokens, users } from "@/db/schema";
import { actorForToken, deleteToken, generateToken, hashToken, insertToken, selectTokens } from "./tokens";

const adminUrl = process.env.TEST_DATABASE_URL;

describe("tokens", () => {
  it("are long, start with the prefix and differ", () => {
    const a = generateToken();
    expect(a).toMatch(/^rk_[A-Za-z0-9_-]{43}$/);
    expect(generateToken()).not.toBe(a);
  });

  it("are hashed the same way every time", () => {
    expect(hashToken("rk_x")).toBe(hashToken("rk_x"));
    expect(hashToken("rk_x")).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe.skipIf(!adminUrl)("tokens in the database", () => {
  let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
  const user = (id: string, role = "moderator") => ({ id, name: id, email: `${id}@example.com`, username: id, role });

  beforeAll(async () => {
    testDb = await createTestDatabase(adminUrl!);
    await testDb.db.insert(users).values([user("ann"), user("bob", "user")]);
  });
  afterAll(async () => {
    await testDb.drop();
  });

  it("act as their user, with the role the user has now", async () => {
    const { token } = await insertToken(testDb.db, "ann", "keeper");
    expect(await actorForToken(testDb.db, token)).toEqual({ id: "ann", role: "moderator", playerId: null });
    await testDb.db.update(users).set({ role: "user" }).where(eq(users.id, "ann"));
    expect((await actorForToken(testDb.db, token))?.role).toBe("user");
  });

  it("keep only the hash and the start of the token", async () => {
    const { id, token } = await insertToken(testDb.db, "bob", "x");
    const [row] = await testDb.db.select().from(apiTokens).where(eq(apiTokens.id, id));
    expect(row.hash).toBe(hashToken(token));
    expect(JSON.stringify(row)).not.toContain(token);
    expect(token.startsWith(row.prefix)).toBe(true);
    expect(row.prefix.length).toBeLessThan(token.length);
  });

  it("are not valid when unknown, altered, or of a banned user", async () => {
    const { token } = await insertToken(testDb.db, "bob", "y");
    expect(await actorForToken(testDb.db, token + "a")).toBeNull();
    expect(await actorForToken(testDb.db, "")).toBeNull();
    expect(await actorForToken(testDb.db, "not-a-token")).toBeNull();
    await testDb.db.update(users).set({ banned: true }).where(eq(users.id, "bob"));
    expect(await actorForToken(testDb.db, token)).toBeNull();
    await testDb.db.update(users).set({ banned: false }).where(eq(users.id, "bob"));
    expect(await actorForToken(testDb.db, token)).not.toBeNull();
  });

  it("note the time of use, at most once a minute", async () => {
    const { id, token } = await insertToken(testDb.db, "ann", "time");
    const t0 = new Date("2026-01-01T10:00:00Z");
    await actorForToken(testDb.db, token, t0);
    await actorForToken(testDb.db, token, new Date(t0.getTime() + 30_000));
    const [first] = await testDb.db.select().from(apiTokens).where(eq(apiTokens.id, id));
    expect(first.lastUsedAt?.toISOString()).toBe(t0.toISOString());
    const later = new Date(t0.getTime() + 61_000);
    await actorForToken(testDb.db, token, later);
    const [second] = await testDb.db.select().from(apiTokens).where(eq(apiTokens.id, id));
    expect(second.lastUsedAt?.toISOString()).toBe(later.toISOString());
  });

  it("are revoked by their owner only, and then stop working", async () => {
    const { id, token } = await insertToken(testDb.db, "ann", "gone");
    expect(await deleteToken(testDb.db, "bob", id)).toBe(false);
    expect(await actorForToken(testDb.db, token)).not.toBeNull();
    expect(await deleteToken(testDb.db, "ann", id)).toBe(true);
    expect(await actorForToken(testDb.db, token)).toBeNull();
    expect((await selectTokens(testDb.db, "ann")).some((t) => t.id === id)).toBe(false);
  });

  it("are deleted with their user", async () => {
    await testDb.db.insert(users).values(user("tmp"));
    const { token } = await insertToken(testDb.db, "tmp", "t");
    await testDb.db.delete(users).where(eq(users.id, "tmp"));
    expect(await actorForToken(testDb.db, token)).toBeNull();
  });
});

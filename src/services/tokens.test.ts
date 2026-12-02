import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase } from "@/db/testDatabase";
import { users } from "@/db/schema";
import { Forbidden } from "@/policy/policy";
import type { ServiceContext } from "./context";
import { InvalidInput } from "./errors";
import { createMyToken, listMyTokens, MAX_TOKENS, revokeMyToken } from "./tokens";

const adminUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!adminUrl)("the tokens of a user", () => {
  let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
  const ctx = (id: string | null): ServiceContext => ({ db: testDb.db, actor: id ? { id, role: "user" } : null, settings: { readAccess: "members" } });

  beforeAll(async () => {
    testDb = await createTestDatabase(adminUrl!);
    await testDb.db.insert(users).values(["a", "b"].map((id) => ({ id, name: id, email: `${id}@example.com`, username: id })));
  });
  afterAll(async () => {
    await testDb.drop();
  });

  it("are for signed in users only", async () => {
    await expect(createMyToken(ctx(null), "x")).rejects.toBeInstanceOf(Forbidden);
    await expect(listMyTokens(ctx(null))).rejects.toBeInstanceOf(Forbidden);
  });

  it("are made with a name, listed without the token, and are the user's own", async () => {
    const { token } = await createMyToken(ctx("a"), "  Keeper  ");
    const mine = await listMyTokens(ctx("a"));
    expect(mine).toHaveLength(1);
    expect(mine[0].name).toBe("Keeper");
    expect(JSON.stringify(mine)).not.toContain(token);
    expect(await listMyTokens(ctx("b"))).toEqual([]);
  });

  it("need a name of a sensible length", async () => {
    await expect(createMyToken(ctx("b"), "  ")).rejects.toBeInstanceOf(InvalidInput);
    await expect(createMyToken(ctx("b"), "x".repeat(61))).rejects.toBeInstanceOf(InvalidInput);
  });

  it("are limited in number, and revoking one makes room", async () => {
    for (let i = 0; i < MAX_TOKENS; i++) await createMyToken(ctx("b"), `t${i}`);
    await expect(createMyToken(ctx("b"), "one more")).rejects.toMatchObject({ key: "tokenLimit" });
    const [first] = await listMyTokens(ctx("b"));
    expect(await revokeMyToken(ctx("a"), first.id)).toBe(false);
    expect(await revokeMyToken(ctx("b"), first.id)).toBe(true);
    await expect(createMyToken(ctx("b"), "one more")).resolves.toBeDefined();
  });
});

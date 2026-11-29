import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { InvalidUser } from "@/auth/createUser";
import { createAuth, type Auth } from "@/auth/auth";
import { createTestDatabase } from "@/db/testDatabase";
import { DEFAULT_SETTINGS, isSetUp, readSettings, updateSettings } from "@/settings/settings";
import { AlreadySetUp, completeSetup } from "./setup";

/** Needs a PostgreSQL server: set TEST_DATABASE_URL (see database.test.ts). Skipped without it. */
const adminUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!adminUrl)("settings and the first run", () => {
  let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
  let auth: Auth;

  beforeAll(async () => {
    testDb = await createTestDatabase(adminUrl!);
    auth = createAuth({ db: testDb.db, secret: "a-test-secret-that-is-long-enough-to-sign-with", baseURL: "http://localhost:3000" });
  });

  afterAll(async () => {
    await testDb?.drop();
  });

  it("has defaults before anything is saved", async () => {
    expect(await readSettings(testDb.db)).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS.readAccess).toBe("members");
    expect(await isSetUp(testDb.db)).toBe(false);
  });

  it("saves and reads settings, and rejects a value that is not valid", async () => {
    const saved = await updateSettings(testDb.db, { siteName: "Friday League", readAccess: "public" });
    expect(saved).toMatchObject({ siteName: "Friday League", readAccess: "public" });

    await expect(updateSettings(testDb.db, { readAccess: "everyone" as never })).rejects.toThrow(RangeError);
    await expect(updateSettings(testDb.db, { siteName: "  " })).rejects.toThrow(RangeError);
    expect(await readSettings(testDb.db)).toMatchObject({ siteName: "Friday League", readAccess: "public" });

    await updateSettings(testDb.db, { readAccess: "members" });
    expect((await readSettings(testDb.db)).readAccess).toBe("members");
  });

  it("makes the first admin once", async () => {
    const admin = { name: "Ada", email: "ada@example.com", username: "ada", password: "correct horse" };

    // An invalid value fails and leaves the setup open
    await expect(completeSetup(testDb.db, auth, { admin: { ...admin, email: "" } })).rejects.toThrow(InvalidUser);
    await expect(completeSetup(testDb.db, auth, { admin: { ...admin, password: "short" } })).rejects.toThrow(InvalidUser);
    expect(await isSetUp(testDb.db)).toBe(false);

    const user = await completeSetup(testDb.db, auth, { admin, settings: { siteName: "Ada's League" } });
    expect(user.role).toBe("admin");
    expect((await readSettings(testDb.db)).siteName).toBe("Ada's League");
    expect(await isSetUp(testDb.db)).toBe(true);

    const result = await auth.api.signInUsername({ body: { username: "ada", password: "correct horse" } });
    expect(result?.user.id).toBe(user.id);

    await expect(completeSetup(testDb.db, auth, { admin: { ...admin, username: "ada2", email: "b@example.com" } })).rejects.toThrow(AlreadySetUp);
  });

  it("lets only one of two simultaneous setups win", async () => {
    // A new database: the first one is set up already
    const other = await createTestDatabase(adminUrl!);
    try {
      const a = createAuth({ db: other.db, secret: "a-test-secret-that-is-long-enough-to-sign-with", baseURL: "http://localhost:3000" });
      const make = (n: number) =>
        completeSetup(other.db, a, { admin: { name: `U${n}`, email: `u${n}@example.com`, username: `user${n}`, password: "correct horse" } });
      const results = await Promise.allSettled([make(1), make(2), make(3)]);

      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(results.filter((r) => r.status === "rejected").every((r) => (r as PromiseRejectedResult).reason instanceof AlreadySetUp)).toBe(true);
    } finally {
      await other.drop();
    }
  });
});

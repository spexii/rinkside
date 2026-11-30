import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase } from "@/db/testDatabase";
import { Forbidden } from "@/policy/policy";
import { updateSettings } from "@/settings/settings";
import type { ServiceContext } from "./context";
import { getInfoPage } from "./info";

const adminUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!adminUrl)("the info page", () => {
  let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
  const ctx = (signedIn: boolean, readAccess: "members" | "public" = "members"): ServiceContext => ({
    db: testDb.db,
    actor: signedIn ? { id: "me", role: "user" } : null,
    settings: { readAccess },
  });

  beforeAll(async () => {
    testDb = await createTestDatabase(adminUrl!);
  });
  afterAll(async () => {
    await testDb.drop();
  });

  it("shows the default rules and no text before any is written", async () => {
    const info = await getInfoPage(ctx(true), "en");
    expect(info.text).toBe("");
    expect(info.gamePoints).toEqual({ winRegulation: 3, winOvertime: 2, lossOvertime: 1, lossRegulation: 0 });
    expect(info.placePoints[0]).toEqual({ place: 1, points: 1200 });
    expect(info.lotteryShares.reduce((a, b) => a + b, 0)).toBeCloseTo(100);
  });

  it("shows the text of the language, or another language's text when it is missing", async () => {
    await updateSettings(testDb.db, { aboutText: { en: "  Hello  ", fi: "" } });
    expect((await getInfoPage(ctx(true), "en")).text).toBe("Hello");
    expect((await getInfoPage(ctx(true), "fi")).text).toBe("Hello");
    await updateSettings(testDb.db, { aboutText: { en: "Hello", fi: "Moi" } });
    expect((await getInfoPage(ctx(true), "fi")).text).toBe("Moi");
  });

  it("follows the settings", async () => {
    await updateSettings(testDb.db, { rankingWeights: [1, 0.5], compensationPoints: 300 });
    const info = await getInfoPage(ctx(true), "en");
    expect(info.rankingWeights).toEqual([1, 0.5]);
    expect(info.compensationPoints).toBe(300);
  });

  it("is for readers only when the site is closed", async () => {
    await expect(getInfoPage(ctx(false), "en")).rejects.toBeInstanceOf(Forbidden);
    await expect(getInfoPage(ctx(false, "public"), "en")).resolves.toBeDefined();
  });

  it("does not store a text that is too long or not for every language", async () => {
    await expect(updateSettings(testDb.db, { aboutText: { en: "x".repeat(20001), fi: "" } })).rejects.toThrow(RangeError);
    await expect(updateSettings(testDb.db, { aboutText: { en: "x" } as never })).rejects.toThrow(RangeError);
  });
});

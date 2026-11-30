import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { games, players, tournamentEntries, tournaments } from "@/db/schema";
import { createTestDatabase } from "@/db/testDatabase";
import { Forbidden } from "@/policy/policy";
import { diskStorage, type FileStorage } from "@/storage/files";
import type { ServiceContext } from "./context";
import { InvalidInput } from "./errors";
import { addImage, addVideo, deleteMedia, listMedia, readMediaFile, updateMedia } from "./media";

const adminUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!adminUrl)("images and videos", () => {
  let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
  let dir: string;
  let storage: FileStorage;
  let tid: number, otherTid: number, gameId: number, otherGameId: number;
  let jpeg: Buffer, png: Buffer;

  const as = (role: "user" | "moderator" | null): ServiceContext => ({
    db: testDb.db,
    actor: role ? { id: "u", role } : null,
    settings: { readAccess: "members" },
  });
  const mod = () => as("moderator");
  const files = async () => (await readdir(dir, { recursive: true })).filter((f) => /\.(jpg|png)$/.test(f));
  const order = async (game: number | null, category: string | null) =>
    (await listMedia(mod(), tid)).filter((m) => m.gameId === game && m.category === category).map((m) => m.id);

  beforeAll(async () => {
    testDb = await createTestDatabase(adminUrl!);
    dir = await mkdtemp(join(tmpdir(), "rinkside-media-"));
    storage = diskStorage(dir);
    const base = sharp({ create: { width: 640, height: 480, channels: 3, background: "#336699" } });
    jpeg = await base.clone().jpeg().toBuffer();
    png = await base.clone().png().toBuffer();

    const { db } = testDb;
    const [a, b] = await db.insert(players).values([{ firstName: "A", lastName: "A" }, { firstName: "B", lastName: "B" }]).returning();
    const made = await db
      .insert(tournaments)
      .values([
        { name: "Cup", place: "Home", console: "PS5", game: "NHL", startDate: "2026-05-01" },
        { name: "Other", place: "Home", console: "PS5", game: "NHL", startDate: "2026-06-01" },
      ])
      .returning();
    tid = made[0].id;
    otherTid = made[1].id;
    await db.insert(tournamentEntries).values(made.flatMap((t) => [a, b].map((p) => ({ tournamentId: t.id, playerId: p.id, division: 1 }))));
    const g = { homePlayerId: a.id, awayPlayerId: b.id, division: 1, gameType: 0, cycle: 1 };
    [{ id: gameId }] = await db.insert(games).values({ ...g, tournamentId: tid }).returning();
    [{ id: otherGameId }] = await db.insert(games).values({ ...g, tournamentId: otherTid }).returning();
  });
  afterAll(async () => {
    await testDb.drop();
    await rm(dir, { recursive: true, force: true });
  });

  it("is for moderators to change, and for readers to see", async () => {
    await expect(addImage(as("user"), storage, tid, { bytes: jpeg })).rejects.toBeInstanceOf(Forbidden);
    await expect(addVideo(as(null), tid, { video: "dQw4w9WgXcQ" })).rejects.toBeInstanceOf(Forbidden);
    await expect(updateMedia(as("user"), 1, { caption: "x" })).rejects.toBeInstanceOf(Forbidden);
    await expect(deleteMedia(as("user"), storage, 1)).rejects.toBeInstanceOf(Forbidden);
    await expect(listMedia(as(null), tid)).rejects.toBeInstanceOf(Forbidden);
    await expect(listMedia(as("user"), tid)).resolves.toEqual([]);
    expect(await files()).toEqual([]);
  });

  it("stores a cleaned image with a thumbnail and serves both", async () => {
    const item = await addImage(mod(), storage, tid, { bytes: png, gameId, category: "stats", caption: " The end " });
    expect(item).toMatchObject({ kind: "image", gameId, category: "stats", caption: "The end", position: 0, fileUrl: `/api/v1/media/${item.id}/file` });
    expect(await files()).toHaveLength(2);

    const file = (await readMediaFile(as("user"), storage, item.id, "file"))!;
    expect(file.contentType).toBe("image/png");
    expect((await sharp(file.bytes).metadata()).format).toBe("png");
    const thumb = (await readMediaFile(as("user"), storage, item.id, "thumbnail"))!;
    expect(thumb.contentType).toBe("image/jpeg");
    expect((await sharp(thumb.bytes).metadata()).width).toBe(320);

    await expect(readMediaFile(as(null), storage, item.id, "file")).rejects.toBeInstanceOf(Forbidden);
    expect(await readMediaFile(mod(), storage, 999999, "file")).toBeNull();
    await deleteMedia(mod(), storage, item.id);
  });

  it("refuses what is not an image, a game of another tournament, and bad input, leaving no files", async () => {
    const before = (await files()).length;
    const refused = async (promise: Promise<unknown>, message: RegExp) => {
      await expect(promise).rejects.toBeInstanceOf(InvalidInput);
      await expect(promise).rejects.toThrow(message);
    };
    await refused(addImage(mod(), storage, tid, { bytes: Buffer.from("hello") }), /JPEG or a PNG/);
    await refused(addImage(mod(), storage, tid, { bytes: await sharp({ create: { width: 5, height: 5, channels: 3, background: "#fff" } }).gif().toBuffer() }), /JPEG or a PNG/);
    await refused(addImage(mod(), storage, tid, { bytes: new Uint8Array() }), /Choose/);
    await refused(addImage(mod(), storage, tid, { bytes: jpeg, gameId: otherGameId }), /not in this tournament/);
    await refused(addImage(mod(), storage, 999999, { bytes: jpeg }), /No such tournament/);
    await refused(addImage(mod(), storage, tid, { bytes: jpeg, category: "selfie" }), /stats or pose/);
    await refused(addImage(mod(), storage, tid, { bytes: jpeg, caption: "x".repeat(301) }), /300/);
    expect(await files()).toHaveLength(before);
  });

  it("numbers the images of a game by category, and moves them up and down", async () => {
    const add = (category: string | null) => addImage(mod(), storage, tid, { bytes: jpeg, gameId, category });
    const [s1, s2, s3] = [await add("stats"), await add("stats"), await add("stats")];
    const pose = await add("pose");
    expect([s1.position, s2.position, s3.position, pose.position]).toEqual([0, 1, 2, 0]);

    await updateMedia(mod(), s3.id, { move: "up" });
    expect(await order(gameId, "stats")).toEqual([s1.id, s3.id, s2.id]);
    await updateMedia(mod(), s1.id, { move: "up" }); // already first: nothing happens
    await updateMedia(mod(), s2.id, { move: "down" }); // already last
    expect(await order(gameId, "stats")).toEqual([s1.id, s3.id, s2.id]);
    await updateMedia(mod(), s1.id, { move: "down" });
    expect(await order(gameId, "stats")).toEqual([s3.id, s1.id, s2.id]);
    expect(await order(gameId, "pose")).toEqual([pose.id]);

    // A new category puts it last there
    const moved = await updateMedia(mod(), s3.id, { category: "pose" });
    expect(moved).toMatchObject({ category: "pose", position: 1 });
    expect(await order(gameId, "pose")).toEqual([pose.id, s3.id]);
    expect(await updateMedia(mod(), s3.id, { category: null, caption: " " })).toMatchObject({ category: null, caption: null });
  });

  it("changes the caption, and says when there is no such item", async () => {
    const item = await addImage(mod(), storage, tid, { bytes: jpeg });
    expect(await updateMedia(mod(), item.id, { caption: "Final night" })).toMatchObject({ caption: "Final night" });
    expect(await updateMedia(mod(), 999999, { caption: "x" })).toBeNull();
    await expect(updateMedia(mod(), item.id, { move: "sideways" as never })).rejects.toBeInstanceOf(InvalidInput);
  });

  it("adds videos by link or id, and they have no category", async () => {
    const yt = await addVideo(mod(), tid, { video: "https://youtu.be/dQw4w9WgXcQ", caption: "Highlights" });
    expect(yt).toMatchObject({ kind: "video", youtubeId: "dQw4w9WgXcQ", vimeoId: null, fileUrl: null, caption: "Highlights" });
    expect(await addVideo(mod(), tid, { video: "https://vimeo.com/123456789", gameId })).toMatchObject({ vimeoId: "123456789", gameId });
    await expect(addVideo(mod(), tid, { video: "javascript:alert(1)" })).rejects.toBeInstanceOf(InvalidInput);
    await expect(updateMedia(mod(), yt.id, { category: "stats" })).rejects.toThrow(/no category/);
    expect(await readMediaFile(mod(), storage, yt.id, "file")).toBeNull();
  });

  it("lists the tournament's own items first, then game by game", async () => {
    const list = await listMedia(mod(), tid);
    const firstGame = list.findIndex((m) => m.gameId !== null);
    expect(firstGame).toBeGreaterThan(0);
    expect(list.slice(0, firstGame).every((m) => m.gameId === null)).toBe(true);
    expect(list.slice(firstGame).every((m) => m.gameId === gameId)).toBe(true);
  });

  it("deletes the row and both files, and only once", async () => {
    const item = await addImage(mod(), storage, tid, { bytes: jpeg });
    const before = (await files()).length;
    expect(await deleteMedia(mod(), storage, item.id)).toBe(true);
    expect(await files()).toHaveLength(before - 2);
    expect(await deleteMedia(mod(), storage, item.id)).toBe(false);
    expect(await readMediaFile(mod(), storage, item.id, "file")).toBeNull();
  });
});

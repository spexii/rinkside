import { randomUUID } from "node:crypto";
import { and, asc, eq, isNull, max, sql } from "drizzle-orm";
import { games, media, tournaments } from "@/db/schema";
import { parseVideo } from "@/domain/media/video";
import { MAX_UPLOAD_BYTES, NotAnImage, processImage } from "@/images/process";
import type { FileStorage } from "@/storage/files";
import { require, type ServiceContext } from "./context";
import { InvalidInput } from "./errors";

export type MediaCategory = "stats" | "pose";

export interface MediaItem {
  id: number;
  tournamentId: number;
  gameId: number | null;
  kind: "image" | "video";
  category: MediaCategory | null;
  caption: string | null;
  position: number;
  /** For images: where the file and the thumbnail are served from. */
  fileUrl: string | null;
  thumbnailUrl: string | null;
  /** For videos. */
  url: string | null;
  youtubeId: string | null;
  vimeoId: string | null;
}

type Row = typeof media.$inferSelect;

const toItem = (row: Row): MediaItem => ({
  id: row.id,
  tournamentId: row.tournamentId,
  gameId: row.gameId,
  kind: row.kind,
  category: row.category,
  caption: row.caption,
  position: row.position,
  fileUrl: row.kind === "image" ? `/api/v1/media/${row.id}/file` : null,
  thumbnailUrl: row.kind === "image" ? `/api/v1/media/${row.id}/thumbnail` : null,
  url: row.url,
  youtubeId: row.youtubeId,
  vimeoId: row.vimeoId,
});

function cleanCaption(caption: string | null | undefined): string | null {
  const text = caption?.trim() ?? "";
  if (text.length > 300) throw new InvalidInput("The caption is at most 300 characters.");
  return text || null;
}

function cleanCategory(category: string | null | undefined): MediaCategory | null {
  if (category === undefined || category === null || category === "") return null;
  if (category !== "stats" && category !== "pose") throw new InvalidInput("The category is stats or pose.");
  return category;
}

/** The tournament has to exist, and the game (when given) has to be one of its games. */
async function checkTarget(context: ServiceContext, tournamentId: number, gameId: number | null) {
  const [t] = await context.db.select({ id: tournaments.id }).from(tournaments).where(eq(tournaments.id, tournamentId));
  if (!t) throw new InvalidInput("No such tournament.");
  if (gameId !== null) {
    const [g] = await context.db.select({ id: games.id }).from(games).where(and(eq(games.id, gameId), eq(games.tournamentId, tournamentId)));
    if (!g) throw new InvalidInput("That game is not in this tournament.");
  }
}

/** The position after the last image of the same game and category. */
async function nextPosition(context: ServiceContext, tournamentId: number, gameId: number | null, category: MediaCategory | null) {
  const [row] = await context.db
    .select({ last: max(media.position) })
    .from(media)
    .where(
      and(
        eq(media.tournamentId, tournamentId),
        gameId === null ? isNull(media.gameId) : eq(media.gameId, gameId),
        category === null ? isNull(media.category) : eq(media.category, category),
      ),
    );
  return row?.last === null || row?.last === undefined ? 0 : row.last + 1;
}

export interface NewImage {
  bytes: Uint8Array;
  gameId?: number | null;
  category?: string | null;
  caption?: string | null;
}

/** Adds an image to a tournament, or to one of its games. The file is checked, cleaned and kept with a thumbnail. */
export async function addImage(context: ServiceContext, storage: FileStorage, tournamentId: number, input: NewImage): Promise<MediaItem> {
  require(context, "media:manage");
  const gameId = input.gameId ?? null;
  const category = cleanCategory(input.category);
  const caption = cleanCaption(input.caption);
  if (input.bytes.length === 0) throw new InvalidInput("Choose an image.");
  if (input.bytes.length > MAX_UPLOAD_BYTES) throw new InvalidInput("The image is too large: the limit is 20 MB.");
  await checkTarget(context, tournamentId, gameId);

  let processed;
  try {
    processed = await processImage(input.bytes);
  } catch (error) {
    if (error instanceof NotAnImage) throw new InvalidInput(error.message);
    throw error;
  }

  const name = randomUUID();
  const storageKey = `tournaments/${tournamentId}/${name}.${processed.extension}`;
  const thumbnailKey = `tournaments/${tournamentId}/${name}-thumb.jpg`;
  await storage.put(storageKey, processed.image);
  await storage.put(thumbnailKey, processed.thumbnail);
  try {
    const [row] = await context.db
      .insert(media)
      .values({ tournamentId, gameId, kind: "image", category, caption, storageKey, thumbnailKey, position: await nextPosition(context, tournamentId, gameId, category) })
      .returning();
    return toItem(row);
  } catch (error) {
    // Do not leave files that nothing refers to
    await Promise.allSettled([storage.remove(storageKey), storage.remove(thumbnailKey)]);
    throw error;
  }
}

/** Adds a video by link: YouTube, Vimeo (a link or the id) or another https link. */
export async function addVideo(
  context: ServiceContext,
  tournamentId: number,
  input: { video: string; gameId?: number | null; caption?: string | null },
): Promise<MediaItem> {
  require(context, "media:manage");
  const gameId = input.gameId ?? null;
  const caption = cleanCaption(input.caption);
  const ref = parseVideo(input.video);
  if (!ref) throw new InvalidInput("Give a YouTube or Vimeo link or id, or another https link.");
  await checkTarget(context, tournamentId, gameId);
  const [row] = await context.db.insert(media).values({ tournamentId, gameId, kind: "video", caption, ...ref }).returning();
  return toItem(row);
}

/** The images and videos of a tournament: of the tournament itself first, then game by game; images in their order. */
export async function listMedia(context: ServiceContext, tournamentId: number): Promise<MediaItem[]> {
  require(context, "media:view");
  const rows = await context.db
    .select()
    .from(media)
    .where(eq(media.tournamentId, tournamentId))
    .orderBy(sql`${media.gameId} nulls first`, asc(media.gameId), asc(media.category), asc(media.position), asc(media.id));
  return rows.map(toItem);
}

export interface MediaChange {
  caption?: string | null;
  /** `null` takes the category away. */
  category?: string | null;
  /** Moves an image one step earlier or later among the images of its game and category. */
  move?: "up" | "down";
}

/** Changes the caption or category of an item, or moves it in the order. Null when there is no such item. */
export async function updateMedia(context: ServiceContext, id: number, change: MediaChange): Promise<MediaItem | null> {
  require(context, "media:manage");
  const patch: Partial<typeof media.$inferInsert> = {};
  if (change.caption !== undefined) patch.caption = cleanCaption(change.caption);
  if (change.category !== undefined) patch.category = cleanCategory(change.category);
  if (change.move !== undefined && change.move !== "up" && change.move !== "down") throw new InvalidInput("Move up or down.");

  return context.db.transaction(async (tx) => {
    const [row] = await tx.select().from(media).where(eq(media.id, id)).for("update");
    if (!row) return null;
    if (row.kind === "video" && patch.category) throw new InvalidInput("A video has no category.");

    if (patch.category !== undefined && patch.category !== row.category) {
      // It goes to the end of the images of its new category
      const [last] = await tx
        .select({ last: max(media.position) })
        .from(media)
        .where(
          and(
            eq(media.tournamentId, row.tournamentId),
            row.gameId === null ? isNull(media.gameId) : eq(media.gameId, row.gameId),
            patch.category === null ? isNull(media.category) : eq(media.category, patch.category),
          ),
        );
      patch.position = last?.last === null || last?.last === undefined ? 0 : last.last + 1;
    }

    if (change.move) {
      const category = patch.category !== undefined ? patch.category : row.category;
      const group = await tx
        .select()
        .from(media)
        .where(
          and(
            eq(media.tournamentId, row.tournamentId),
            row.gameId === null ? isNull(media.gameId) : eq(media.gameId, row.gameId),
            category === null ? isNull(media.category) : eq(media.category, category),
          ),
        )
        .orderBy(asc(media.position), asc(media.id));
      const from = group.findIndex((m) => m.id === id);
      const to = change.move === "up" ? from - 1 : from + 1;
      if (from >= 0 && to >= 0 && to < group.length) {
        // Give the group the positions 0..n-1 again, with the two swapped, so equal positions cannot get in the way
        const order = group.map((m) => m.id);
        [order[from], order[to]] = [order[to], order[from]];
        for (const [position, itemId] of order.entries()) {
          await tx.update(media).set({ position }).where(eq(media.id, itemId));
        }
        delete patch.position;
      }
    }

    if (Object.keys(patch).length > 0) await tx.update(media).set(patch).where(eq(media.id, id));
    const [updated] = await tx.select().from(media).where(eq(media.id, id));
    return toItem(updated);
  });
}

/** Deletes an item and its files. False when there is no such item. */
export async function deleteMedia(context: ServiceContext, storage: FileStorage, id: number): Promise<boolean> {
  require(context, "media:manage");
  const [row] = await context.db.delete(media).where(eq(media.id, id)).returning();
  if (!row) return false;
  // The row is gone first: a file left behind is only waste, a row without a file would be a broken image
  await Promise.allSettled([row.storageKey && storage.remove(row.storageKey), row.thumbnailKey && storage.remove(row.thumbnailKey)]);
  return true;
}

export interface MediaFile {
  bytes: Uint8Array;
  contentType: "image/jpeg" | "image/png";
}

/** The image file or its thumbnail, for people who may view media. Null when there is no such image or file. */
export async function readMediaFile(context: ServiceContext, storage: FileStorage, id: number, variant: "file" | "thumbnail"): Promise<MediaFile | null> {
  require(context, "media:view");
  const [row] = await context.db.select().from(media).where(eq(media.id, id));
  const key = variant === "file" ? row?.storageKey : row?.thumbnailKey;
  if (!row || !key) return null;
  const bytes = await storage.get(key);
  if (!bytes) return null;
  return { bytes, contentType: variant === "file" && key.endsWith(".png") ? "image/png" : "image/jpeg" };
}

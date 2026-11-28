import { check, integer, pgTable, smallint, text, timestamp, index } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { mediaCategory, mediaKind } from "./enums";
import { games } from "./games";
import { tournaments } from "./tournaments";

/** An image or a video of a tournament, or of one of its games. */
export const media = pgTable(
  "media",
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    tournamentId: integer()
      .notNull()
      .references(() => tournaments.id, { onDelete: "cascade" }),
    gameId: integer().references(() => games.id, { onDelete: "cascade" }),
    kind: mediaKind().notNull(),
    category: mediaCategory(),
    caption: text(),
    /** Where the file and its thumbnail are in the file storage, for images. */
    storageKey: text(),
    thumbnailKey: text(),
    /** For videos: a link, or the id of a YouTube or Vimeo video. */
    url: text(),
    youtubeId: text(),
    vimeoId: text(),
    /** The order of the images of a game inside their category. */
    position: smallint().notNull().default(0),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("media_tournament_idx").on(t.tournamentId),
    index("media_game_idx").on(t.gameId),
    check(
      "media_has_content",
      sql`(${t.kind} = 'image' and ${t.storageKey} is not null) or (${t.kind} = 'video' and (${t.url} is not null or ${t.youtubeId} is not null or ${t.vimeoId} is not null))`,
    ),
  ],
);

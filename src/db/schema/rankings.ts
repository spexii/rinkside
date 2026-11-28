import { boolean, check, integer, jsonb, pgTable, primaryKey, smallint, text, timestamp, unique, varchar } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { players } from "./people";
import { tournaments } from "./tournaments";

/** The ranking points of each final place: the first place gets N points, the second M and so on. */
export const rankingPoints = pgTable("ranking_points", {
  place: smallint().primaryKey(),
  points: integer().notNull(),
});

/** The result of a closed tournament for a player. A player who missed it can have compensation points. */
export const tournamentResults = pgTable(
  "tournament_results",
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    tournamentId: integer()
      .notNull()
      .references(() => tournaments.id, { onDelete: "cascade" }),
    playerId: integer()
      .notNull()
      .references(() => players.id, { onDelete: "restrict" }),
    /** The final place, 1 is the winner. */
    rank: smallint().notNull(),
    points: integer().notNull(),
    division: smallint(),
    divisionPlace: smallint(),
    /** The points are compensation points: the player did not play. */
    compensation: boolean().notNull().default(false),
    disqualified: boolean().notNull().default(false),
    /** A short note of how the place was decided. */
    info: varchar({ length: 255 }),
  },
  (t) => [
    unique("tournament_results_tournament_rank").on(t.tournamentId, t.rank),
    unique("tournament_results_tournament_player").on(t.tournamentId, t.playerId),
    check("tournament_results_rank_positive", sql`${t.rank} >= 1`),
  ],
);

/** The medals of a closed tournament. */
export const tournamentTrophies = pgTable("tournament_trophies", {
  tournamentId: integer()
    .primaryKey()
    .references(() => tournaments.id, { onDelete: "cascade" }),
  goldPlayerId: integer().references(() => players.id, { onDelete: "restrict" }),
  silverPlayerId: integer().references(() => players.id, { onDelete: "restrict" }),
  bronzePlayerId: integer().references(() => players.id, { onDelete: "restrict" }),
});

/** The leading goal scorers of a closed tournament. Everybody with the same most goals is one. */
export const tournamentTopScorers = pgTable(
  "tournament_top_scorers",
  {
    tournamentId: integer()
      .notNull()
      .references(() => tournaments.id, { onDelete: "cascade" }),
    playerId: integer()
      .notNull()
      .references(() => players.id, { onDelete: "restrict" }),
  },
  (t) => [primaryKey({ columns: [t.tournamentId, t.playerId] })],
);

/** The settings of the site, edited in the interface: the site name, the ranking system, the lottery and so on. */
export const siteSettings = pgTable("site_settings", {
  key: text().primaryKey(),
  value: jsonb().notNull(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

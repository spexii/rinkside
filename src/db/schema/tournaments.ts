import { boolean, check, date, integer, pgTable, smallint, text, timestamp, unique, varchar } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tournamentBracket, tournamentFormat } from "./enums";
import { players, teams } from "./people";

export const tournaments = pgTable(
  "tournaments",
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    name: varchar({ length: 255 }).notNull(),
    place: varchar({ length: 255 }).notNull(),
    /** The console, and the game, for example "PS5" and "NHL 26". */
    console: varchar({ length: 50 }).notNull(),
    game: varchar({ length: 50 }).notNull(),
    startDate: date({ mode: "string" }).notNull(),
    endDate: date({ mode: "string" }),
    /** A free-text note shown on the tournament page. */
    info: text(),

    /** The most entries the tournament takes, null for no limit. */
    playerLimit: smallint(),
    divisions: smallint().notNull().default(1),
    /** How many entries advance from each division. */
    qualifyingAmount: smallint(),
    /** How many times everybody plays everybody in a division. */
    gameCycles: smallint().notNull().default(1),

    /** The series length of each playoff round. Null means the round is not played. */
    wildCardBestOf: smallint(),
    eighthfinalsBestOf: smallint(),
    quarterfinalsBestOf: smallint(),
    semifinalsBestOf: smallint(),
    bronzeGameBestOf: smallint(),
    finalBestOf: smallint(),

    format: tournamentFormat().notNull().default("manual"),
    /** The bracket of the playoffs, null for a manual tournament. */
    bracket: tournamentBracket(),

    /** The points system of the regular season: 3-2-1-0 by default. */
    pointsWinRegulation: smallint().notNull().default(3),
    pointsWinOvertime: smallint().notNull().default(2),
    pointsLossOvertime: smallint().notNull().default(1),
    pointsLossRegulation: smallint().notNull().default(0),

    /** Counts in the all-time ranking, the stats and the trophies. */
    official: boolean().notNull().default(true),
    /** Every game has the full stats (shots, hits and so on), so averages are meaningful. */
    allStats: boolean().notNull().default(false),
    closed: boolean().notNull().default(false),

    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("tournaments_divisions_positive", sql`${t.divisions} >= 1`),
    check("tournaments_game_cycles_positive", sql`${t.gameCycles} >= 1`),
    check("tournaments_end_after_start", sql`${t.endDate} is null or ${t.endDate} >= ${t.startDate}`),
    check(
      "tournaments_points_system_order",
      sql`${t.pointsWinRegulation} >= ${t.pointsWinOvertime} and ${t.pointsWinOvertime} >= ${t.pointsLossOvertime} and ${t.pointsLossOvertime} >= ${t.pointsLossRegulation} and ${t.pointsLossRegulation} >= 0`,
    ),
  ],
);

/**
 * A player's participation in one tournament, the entry. Games refer to entries through the pair of the tournament and
 * the player.
 */
export const tournamentEntries = pgTable(
  "tournament_entries",
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    tournamentId: integer()
      .notNull()
      .references(() => tournaments.id, { onDelete: "cascade" }),
    playerId: integer()
      .notNull()
      .references(() => players.id, { onDelete: "restrict" }),
    /** The team the player picked for this tournament. */
    teamId: integer().references(() => teams.id, { onDelete: "restrict" }),
    /** The division number, 0 while not assigned. */
    division: smallint().notNull().default(0),
    disqualified: boolean().notNull().default(false),
    /** The position in the team pick lottery, null when not drawn. */
    pickOrder: smallint(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("tournament_entries_tournament_player").on(t.tournamentId, t.playerId),
    check("tournament_entries_division_not_negative", sql`${t.division} >= 0`),
  ],
);

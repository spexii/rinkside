import { boolean, check, date, foreignKey, index, integer, pgTable, smallint, text, timestamp } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { GAME_TYPE_VALUES, WIN_TYPE_VALUES } from "./enums";
import { players, teams } from "./people";
import { tournamentEntries, tournaments } from "./tournaments";

/**
 * A game between two entries of a tournament. The points of the game are not stored: they are worked out from the
 * score, how the game was decided and the points system of the tournament.
 */
export const games = pgTable(
  "games",
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    tournamentId: integer()
      .notNull()
      .references(() => tournaments.id, { onDelete: "cascade" }),
    /** The division of a regular season game, 0 for a playoff game. */
    division: smallint().notNull().default(0),
    /** The numbers of `GameType` in the domain layer: 0 regular season, 1 final, ... 99 wild card. */
    gameType: smallint().notNull().default(0),
    /** The cycle of the round robin the regular season game belongs to, 1 is the first. */
    cycle: smallint().notNull().default(1),

    homePlayerId: integer().notNull().references(() => players.id, { onDelete: "restrict" }),
    awayPlayerId: integer().notNull().references(() => players.id, { onDelete: "restrict" }),
    homeTeamId: integer().references(() => teams.id, { onDelete: "restrict" }),
    awayTeamId: integer().references(() => teams.id, { onDelete: "restrict" }),

    homeScore: smallint().notNull().default(0),
    awayScore: smallint().notNull().default(0),
    /** The numbers of `WinType` in the domain layer: 1 regulation, 2 overtime, 3 shootout, 4 walkover. */
    winType: smallint().notNull().default(1),

    /** The stats of the game, all optional. */
    homeShots: smallint(),
    awayShots: smallint(),
    homeHits: smallint(),
    awayHits: smallint(),
    homeFaceoffsWon: smallint(),
    awayFaceoffsWon: smallint(),
    homePenaltyMinutes: smallint(),
    awayPenaltyMinutes: smallint(),
    homePowerPlayGoals: smallint(),
    awayPowerPlayGoals: smallint(),
    homePowerPlays: smallint(),
    awayPowerPlays: smallint(),

    additionalInfo: text(),
    playedOn: date({ mode: "string" }),
    /** The result is final. A game that is not closed is a scheduled game still to be played. */
    closed: boolean().notNull().default(false),
    /** Left out of the standings and stats, for the games of a disqualified entry before the playoffs. */
    voided: boolean().notNull().default(false),

    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Both players must have an entry in the tournament
    foreignKey({
      name: "games_home_entry_fk",
      columns: [t.tournamentId, t.homePlayerId],
      foreignColumns: [tournamentEntries.tournamentId, tournamentEntries.playerId],
    }).onDelete("no action"),
    foreignKey({
      name: "games_away_entry_fk",
      columns: [t.tournamentId, t.awayPlayerId],
      foreignColumns: [tournamentEntries.tournamentId, tournamentEntries.playerId],
    }).onDelete("no action"),
    index("games_tournament_idx").on(t.tournamentId, t.gameType),
    index("games_home_player_idx").on(t.homePlayerId),
    index("games_away_player_idx").on(t.awayPlayerId),
    check("games_different_players", sql`${t.homePlayerId} <> ${t.awayPlayerId}`),
    check("games_game_type_known", sql`${t.gameType} in (${sql.raw(GAME_TYPE_VALUES.join(", "))})`),
    check("games_win_type_known", sql`${t.winType} in (${sql.raw(WIN_TYPE_VALUES.join(", "))})`),
    check(
      "games_division_by_type",
      sql`(${t.gameType} = 0 and ${t.division} >= 1) or (${t.gameType} <> 0 and ${t.division} = 0)`,
    ),
    check("games_scores_not_negative", sql`${t.homeScore} >= 0 and ${t.awayScore} >= 0`),
    check("games_cycle_positive", sql`${t.cycle} >= 1`),
  ],
);

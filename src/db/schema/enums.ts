import { pgEnum } from "drizzle-orm/pg-core";

/** The same ids as `FormatId` in the domain layer (a test checks it). */
export const FORMAT_VALUES = [
  "manual",
  "single_division",
  "two_divisions_nhl",
  "two_divisions_cross",
  "two_divisions_middle",
] as const;

export const tournamentFormat = pgEnum("tournament_format", FORMAT_VALUES);
export const tournamentBracket = pgEnum("tournament_bracket", ["fixed", "reseed"]);
export const mediaKind = pgEnum("media_kind", ["image", "video"]);
export const mediaCategory = pgEnum("media_category", ["stats", "pose"]);

/** The game types the database accepts: the numbers of `GameType` in the domain layer (a test checks it). */
export const GAME_TYPE_VALUES = [0, 1, 2, 3, 4, 5, 99] as const;

/** The win types the database accepts: the numbers of `WinType` in the domain layer (a test checks it). */
export const WIN_TYPE_VALUES = [1, 2, 3, 4] as const;

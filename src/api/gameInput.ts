import { GameType } from "@/domain/playoffs/gameType";
import { WinType } from "@/domain/scoring/points";
import { InvalidInput } from "@/services/errors";
import type { GameResult, NewGame, SideStats } from "@/services/games";
import { choice, integer, optionalInteger, optionalText, type Body } from "./body";

/** The names of the kinds of game in the API. */
export const GAME_TYPES: Record<string, GameType> = {
  regular: GameType.RegularSeason,
  final: GameType.Final,
  bronze: GameType.BronzeGame,
  semifinal: GameType.Semifinal,
  quarterfinal: GameType.Quarterfinal,
  eighthfinal: GameType.Eighthfinal,
  wildcard: GameType.WildCard,
};

/** The names of the ways a game is decided in the API. */
export const WIN_TYPES: Record<string, WinType> = {
  regulation: WinType.Regulation,
  overtime: WinType.Overtime,
  shootout: WinType.Shootout,
  walkover: WinType.Walkover,
};

/** `{ gameType, homePlayerId, awayPlayerId, division? }`. */
export function parseNewGame(body: Body): NewGame {
  const division = optionalInteger(body, "division");
  return {
    gameType: choice(body, "gameType", GAME_TYPES),
    homePlayerId: integer(body, "homePlayerId"),
    awayPlayerId: integer(body, "awayPlayerId"),
    ...(division === null ? {} : { division }),
  };
}

/** `{ reason }`: why a game was not played. */
export function parseVoid(body: Body): string {
  return optionalText(body, "reason") ?? "";
}

const STAT_KEYS = ["shots", "hits", "faceoffsWon", "penaltyMinutes", "powerPlayGoals", "powerPlays"] as const;

function sideStats(body: Body, key: "home" | "away"): SideStats | undefined {
  const value = body[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "object" || Array.isArray(value)) throw new InvalidInput("fieldObject", { field: key });
  const stats: SideStats = {};
  for (const stat of STAT_KEYS) {
    const n = optionalInteger(value as Body, stat);
    if (n !== null) stats[stat] = n;
  }
  return stats;
}

/** `{ homeScore, awayScore, winType, closed, voided?, playedOn?, additionalInfo?, home?, away? }`. */
export function parseResult(body: Body): GameResult {
  const closed = body.closed;
  if (typeof closed !== "boolean") throw new InvalidInput("fieldBoolean", { field: "closed" });
  const voided = body.voided;
  if (voided !== undefined && typeof voided !== "boolean") throw new InvalidInput("fieldBoolean", { field: "voided" });
  return {
    homeScore: integer(body, "homeScore"),
    awayScore: integer(body, "awayScore"),
    winType: choice(body, "winType", WIN_TYPES),
    closed,
    voided: voided ?? false,
    playedOn: optionalText(body, "playedOn"),
    additionalInfo: optionalText(body, "additionalInfo"),
    home: sideStats(body, "home"),
    away: sideStats(body, "away"),
  };
}

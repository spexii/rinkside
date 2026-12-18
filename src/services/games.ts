import { and, asc, eq } from "drizzle-orm";
import { games, players, tournamentEntries, tournaments } from "@/db/schema";
import { GameType } from "@/domain/playoffs/gameType";
import { WinType } from "@/domain/scoring/points";
import { require, type ServiceContext } from "./context";
import { InUse, InvalidInput } from "./errors";
import { isRealDate } from "./validate";

/** The optional stats of a game, for the home and the away player. */
export interface SideStats {
  shots?: number | null;
  hits?: number | null;
  faceoffsWon?: number | null;
  penaltyMinutes?: number | null;
  powerPlayGoals?: number | null;
  powerPlays?: number | null;
}

export interface GameResult {
  homeScore: number;
  awayScore: number;
  winType: WinType;
  /** True when the result is final. A game that is not closed is still to be played. */
  closed: boolean;
  voided?: boolean;
  playedOn?: string | null;
  additionalInfo?: string | null;
  home?: SideStats;
  away?: SideStats;
}

const STAT_FIELDS = ["shots", "hits", "faceoffsWon", "penaltyMinutes", "powerPlayGoals", "powerPlays"] as const;
const WIN_TYPES = [WinType.Regulation, WinType.Overtime, WinType.Shootout, WinType.Walkover];

function score(value: number, key: "homeScoreRange" | "awayScoreRange") {
  if (!Number.isInteger(value) || value < 0 || value > 99) throw new InvalidInput(key);
}

function cleanResult(r: GameResult) {
  score(r.homeScore, "homeScoreRange");
  score(r.awayScore, "awayScoreRange");
  if (!WIN_TYPES.includes(r.winType)) throw new InvalidInput("winTypeUnknown");
  if (r.closed && r.winType !== WinType.Walkover) {
    if (r.homeScore === r.awayScore) throw new InvalidInput("noDraw");
    // An overtime or shootout game is decided by a single goal
    if (r.winType !== WinType.Regulation && Math.abs(r.homeScore - r.awayScore) !== 1) {
      throw new InvalidInput("oneGoalOvertime");
    }
  }
  if (r.winType === WinType.Walkover && !r.closed) throw new InvalidInput("walkoverFinal");
  const playedOn = r.playedOn?.trim() || null;
  if (playedOn && !isRealDate(playedOn)) {
    throw new InvalidInput("dateInvalid");
  }

  const side = (stats: SideStats | undefined, prefix: "home" | "away") => {
    const out: Record<string, number | null> = {};
    for (const field of STAT_FIELDS) {
      const value = stats?.[field] ?? null;
      if (value !== null && (!Number.isInteger(value) || value < 0 || value > 9999)) throw new InvalidInput("statRange", { field });
      out[`${prefix}${field[0].toUpperCase()}${field.slice(1)}`] = value;
    }
    return out;
  };

  return {
    homeScore: r.homeScore,
    awayScore: r.awayScore,
    winType: r.winType,
    closed: r.closed,
    voided: r.voided ?? false,
    playedOn,
    additionalInfo: r.additionalInfo?.trim() || null,
    ...side(r.home, "home"),
    ...side(r.away, "away"),
  } as Pick<typeof games.$inferInsert, "homeScore" | "awayScore" | "winType" | "closed" | "voided" | "playedOn" | "additionalInfo"> &
    Record<string, number | null>;
}

type Tx = Pick<ServiceContext["db"], "select">;

async function openTournament(tx: Tx, id: number) {
  const [t] = await tx.select().from(tournaments).where(eq(tournaments.id, id)).for("update");
  if (!t) throw new InvalidInput("noTournament");
  if (t.closed) throw new InUse("tournamentClosedReopen");
  return t;
}

async function gameOf(tx: Tx, id: number) {
  const [g] = await tx.select().from(games).where(eq(games.id, id));
  return g ?? null;
}

export interface NewGame {
  /** A `GameType`. */
  gameType: GameType;
  /** The division of a regular season game, ignored for a playoff game. */
  division?: number;
  homePlayerId: number;
  awayPlayerId: number;
}

/**
 * Adds a game by hand: a playoff game, or a regular season game of a manual tournament. Both players must be in the
 * tournament, and the games take the teams of the entries. The result is entered afterwards.
 */
export async function createGame(context: ServiceContext, tournamentId: number, input: NewGame): Promise<number> {
  require(context, "game:create");
  return context.db.transaction(async (tx) => {
    const t = await openTournament(tx, tournamentId);
    if (!Object.values(GameType).includes(input.gameType)) throw new InvalidInput("gameTypeUnknown");
    if (input.homePlayerId === input.awayPlayerId) throw new InvalidInput("selfPlay");
    const regular = input.gameType === GameType.RegularSeason;
    const division = regular ? (input.division ?? 0) : 0;
    if (regular && (!Number.isInteger(division) || division < 1 || division > t.divisions)) {
      throw new InvalidInput("divisionRange", { max: t.divisions });
    }
    const entries = await tx.select().from(tournamentEntries).where(eq(tournamentEntries.tournamentId, tournamentId));
    const home = entries.find((e) => e.playerId === input.homePlayerId);
    const away = entries.find((e) => e.playerId === input.awayPlayerId);
    if (!home || !away) throw new InvalidInput("bothInTournament");
    const [row] = await tx
      .insert(games)
      .values({
        tournamentId,
        division,
        gameType: input.gameType,
        homePlayerId: home.playerId,
        awayPlayerId: away.playerId,
        homeTeamId: home.teamId,
        awayTeamId: away.teamId,
      })
      .returning({ id: games.id });
    return row.id;
  });
}

/** Saves the result of a game, closing it or not. Returns false when there is no such game. */
export async function saveResult(context: ServiceContext, gameId: number, result: GameResult): Promise<boolean> {
  require(context, "game:edit");
  const values = cleanResult(result);
  return context.db.transaction(async (tx) => {
    const game = await gameOf(tx, gameId);
    if (!game) return false;
    await openTournament(tx, game.tournamentId);
    await tx.update(games).set({ ...values, updatedAt: new Date() }).where(eq(games.id, gameId));
    return true;
  });
}

/** Opens a closed game again, so its result can be changed. */
export async function reopenGame(context: ServiceContext, gameId: number): Promise<boolean> {
  require(context, "game:reopen");
  return context.db.transaction(async (tx) => {
    const game = await gameOf(tx, gameId);
    if (!game) return false;
    await openTournament(tx, game.tournamentId);
    await tx.update(games).set({ closed: false, updatedAt: new Date() }).where(eq(games.id, gameId));
    return true;
  });
}

/** Deletes a game that is not closed (reopen it first otherwise), so a result is not lost by a slip. */
export async function deleteGame(context: ServiceContext, gameId: number): Promise<boolean> {
  require(context, "game:delete");
  return context.db.transaction(async (tx) => {
    const game = await gameOf(tx, gameId);
    if (!game) return false;
    await openTournament(tx, game.tournamentId);
    if (game.closed) throw new InUse("gameClosedNoDelete");
    await tx.delete(games).where(eq(games.id, gameId));
    return true;
  });
}

const MAX_REASON = 500;

/**
 * Marks a bronze game that cannot be played as not played, with the reason. The game stays in the tournament for
 * history, struck through with the reason shown, and counts as no game: the tournament can be closed, and the places
 * 3 and 4 are decided like when the round is set to "Not played". Only a game without a result can be marked.
 */
export async function voidGame(context: ServiceContext, gameId: number, reason: string): Promise<boolean> {
  require(context, "game:edit");
  const why = reason.trim();
  if (why === "") throw new InvalidInput("voidReason");
  if (why.length > MAX_REASON) throw new InvalidInput("voidReasonLong", { max: MAX_REASON });
  return context.db.transaction(async (tx) => {
    const game = await gameOf(tx, gameId);
    if (!game) return false;
    await openTournament(tx, game.tournamentId);
    if (game.gameType !== GameType.BronzeGame) throw new InvalidInput("voidBronzeOnly");
    if (game.closed) throw new InUse("gameClosedNoVoid");
    await tx.update(games).set({ voided: true, additionalInfo: why, updatedAt: new Date() }).where(eq(games.id, gameId));
    return true;
  });
}

/** Takes the mark off a game that was marked as not played, so it can be played after all. */
export async function restoreGame(context: ServiceContext, gameId: number): Promise<boolean> {
  require(context, "game:edit");
  return context.db.transaction(async (tx) => {
    const game = await gameOf(tx, gameId);
    if (!game) return false;
    await openTournament(tx, game.tournamentId);
    if (game.gameType === GameType.RegularSeason) throw new InvalidInput("voidBronzeOnly");
    await tx.update(games).set({ voided: false, additionalInfo: null, updatedAt: new Date() }).where(eq(games.id, gameId));
    return true;
  });
}

export interface GameRow {
  id: number;
  /** Why a voided game was not played. */
  reason: string | null;
  division: number;
  gameType: number;
  cycle: number;
  home: { playerId: number; name: string };
  away: { playerId: number; name: string };
  homeScore: number;
  awayScore: number;
  winType: number;
  closed: boolean;
  voided: boolean;
  playedOn: string | null;
  /** The optional stats of each side, null where not entered. */
  homeStats: Required<SideStats>;
  awayStats: Required<SideStats>;
}

/** Reads the stats of one side of a row of the games table. */
function sideOf(g: typeof games.$inferSelect, prefix: "home" | "away"): Required<SideStats> {
  const row = g as unknown as Record<string, number | null>;
  const get = (field: (typeof STAT_FIELDS)[number]) => row[`${prefix}${field[0].toUpperCase()}${field.slice(1)}`] ?? null;
  return Object.fromEntries(STAT_FIELDS.map((f) => [f, get(f)])) as Required<SideStats>;
}

/** The games of a tournament in the order they were made (the schedule order): regular season first. */
export async function listGames(context: ServiceContext, tournamentId: number): Promise<GameRow[]> {
  require(context, "tournament:view");
  const rows = await context.db.select().from(games).where(eq(games.tournamentId, tournamentId)).orderBy(asc(games.id));
  const names = new Map(
    (await context.db.select().from(players).innerJoin(tournamentEntries, and(eq(tournamentEntries.playerId, players.id), eq(tournamentEntries.tournamentId, tournamentId)))).map(
      (r) => [r.players.id, `${r.players.firstName} ${r.players.lastName}`] as const,
    ),
  );
  return rows.map((g) => ({
    id: g.id,
    reason: g.voided ? g.additionalInfo : null,
    division: g.division,
    gameType: g.gameType,
    cycle: g.cycle,
    home: { playerId: g.homePlayerId, name: names.get(g.homePlayerId) ?? "?" },
    away: { playerId: g.awayPlayerId, name: names.get(g.awayPlayerId) ?? "?" },
    homeScore: g.homeScore,
    awayScore: g.awayScore,
    winType: g.winType,
    closed: g.closed,
    voided: g.voided,
    playedOn: g.playedOn,
    homeStats: sideOf(g, "home"),
    awayStats: sideOf(g, "away"),
  }));
}

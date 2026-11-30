import { and, count, eq, or } from "drizzle-orm";
import { games, teams, tournamentEntries, tournaments } from "@/db/schema";
import { FORMAT_IDS, bracketOf, getFormat, type FormatId } from "@/domain/formats";
import { require, type ServiceContext } from "./context";
import { InUse, InvalidInput } from "./errors";
import { isRealDate } from "./validate";

export interface TournamentInput {
  name: string;
  place: string;
  console: string;
  game: string;
  /** YYYY-MM-DD */
  startDate: string;
  endDate?: string | null;
  info?: string | null;
  playerLimit?: number | null;
  divisions?: number;
  qualifyingAmount?: number | null;
  gameCycles?: number;
  /** The series length of each playoff round, null or missing when the round is not played. */
  bestOf?: Partial<Record<"wildCard" | "eighthfinals" | "quarterfinals" | "semifinals" | "bronzeGame" | "final", number | null>>;
  format?: string;
  bracket?: string | null;
  points?: { winRegulation: number; winOvertime: number; lossOvertime: number; lossRegulation: number };
  official?: boolean;
  allStats?: boolean;
}

const isDate = isRealDate;
const smallInt = (n: number) => Number.isInteger(n) && n >= 0 && n <= 32767;

function clean(input: TournamentInput) {
  const name = input.name.trim();
  const place = input.place.trim();
  const console_ = input.console.trim();
  const game = input.game.trim();
  if (!name || !place || !console_ || !game) throw new InvalidInput("requiredFields");
  if (name.length > 255 || place.length > 255) throw new InvalidInput("nameLengths");
  if (console_.length > 50 || game.length > 50) throw new InvalidInput("consoleLengths");

  const startDate = input.startDate.trim();
  const endDate = input.endDate?.trim() || null;
  if (!isDate(startDate)) throw new InvalidInput("startDateInvalid");
  if (endDate !== null && !isDate(endDate)) throw new InvalidInput("endDateInvalid");
  if (endDate !== null && endDate < startDate) throw new InvalidInput("endBeforeStart");

  const divisions = input.divisions ?? 1;
  const gameCycles = input.gameCycles ?? 1;
  if (!smallInt(divisions) || divisions < 1) throw new InvalidInput("divisionsMin");
  if (!smallInt(gameCycles) || gameCycles < 1) throw new InvalidInput("cyclesMin");
  const playerLimit = input.playerLimit ?? null;
  if (playerLimit !== null && (!smallInt(playerLimit) || playerLimit < 2)) throw new InvalidInput("limitMin");
  const qualifyingAmount = input.qualifyingAmount ?? null;
  if (qualifyingAmount !== null && (!smallInt(qualifyingAmount) || qualifyingAmount < 1)) throw new InvalidInput("advancingMin");

  const best = input.bestOf ?? {};
  for (const value of Object.values(best)) {
    if (value != null && (!Number.isInteger(value) || value < 1 || value % 2 === 0)) throw new InvalidInput("seriesOdd");
  }

  const formatId = input.format ?? "manual";
  if (!FORMAT_IDS.includes(formatId as FormatId)) throw new InvalidInput("formatUnknown");
  const required = getFormat(formatId).divisions;
  if (required !== null && required !== divisions) {
    throw new InvalidInput("formatDivisions", { count: required });
  }
  if (input.bracket != null && input.bracket !== "fixed" && input.bracket !== "reseed") throw new InvalidInput("bracketUnknown");

  const p = input.points ?? { winRegulation: 3, winOvertime: 2, lossOvertime: 1, lossRegulation: 0 };
  const ordered =
    [p.winRegulation, p.winOvertime, p.lossOvertime, p.lossRegulation].every(smallInt) &&
    p.winRegulation >= p.winOvertime &&
    p.winOvertime >= p.lossOvertime &&
    p.lossOvertime >= p.lossRegulation;
  if (!ordered) throw new InvalidInput("pointsNotOrdered");

  return {
    name,
    place,
    console: console_,
    game,
    startDate,
    endDate,
    info: input.info?.trim() || null,
    playerLimit,
    divisions,
    qualifyingAmount,
    gameCycles,
    wildCardBestOf: best.wildCard ?? null,
    eighthfinalsBestOf: best.eighthfinals ?? null,
    quarterfinalsBestOf: best.quarterfinals ?? null,
    semifinalsBestOf: best.semifinals ?? null,
    bronzeGameBestOf: best.bronzeGame ?? null,
    finalBestOf: best.final ?? null,
    format: formatId as FormatId,
    bracket: bracketOf(formatId, input.bracket),
    pointsWinRegulation: p.winRegulation,
    pointsWinOvertime: p.winOvertime,
    pointsLossOvertime: p.lossOvertime,
    pointsLossRegulation: p.lossRegulation,
    official: input.official ?? true,
    allStats: input.allStats ?? false,
  };
}

export async function createTournament(context: ServiceContext, input: TournamentInput): Promise<number> {
  require(context, "tournament:create");
  const [row] = await context.db.insert(tournaments).values(clean(input)).returning({ id: tournaments.id });
  return row.id;
}

/** Returns false when there is no such tournament. A closed tournament is changed only after an admin reopens it. */
export async function updateTournament(context: ServiceContext, id: number, input: TournamentInput): Promise<boolean> {
  require(context, "tournament:edit");
  const values = clean(input);
  return context.db.transaction(async (tx) => {
    const [current] = await tx.select().from(tournaments).where(eq(tournaments.id, id)).for("update");
    if (!current) return false;
    if (current.closed) throw new InUse("tournamentClosedReopen");
    const [{ n }] = await tx.select({ n: count() }).from(tournamentEntries).where(eq(tournamentEntries.tournamentId, id));
    if (values.playerLimit !== null && values.playerLimit < n) {
      throw new InvalidInput("overLimit", { count: n });
    }
    await tx.update(tournaments).set({ ...values, updatedAt: new Date() }).where(eq(tournaments.id, id));
    return true;
  });
}

/** Deleting takes the entries, games and results with it, so it is for an admin only. */
export async function deleteTournament(context: ServiceContext, id: number): Promise<boolean> {
  require(context, "tournament:delete");
  const rows = await context.db.delete(tournaments).where(eq(tournaments.id, id)).returning({ id: tournaments.id });
  return rows.length > 0;
}

async function openTournament(tx: Pick<ServiceContext["db"], "select">, id: number) {
  const [t] = await tx.select().from(tournaments).where(eq(tournaments.id, id)).for("update");
  if (!t) throw new InvalidInput("noTournament");
  if (t.closed) throw new InUse("tournamentClosed");
  return t;
}

export interface EntryInput {
  playerId: number;
  /** 0 or missing: not assigned to a division yet. */
  division?: number;
  teamId?: number | null;
}

function checkEntry(division: number, divisions: number) {
  if (!Number.isInteger(division) || division < 0 || division > divisions) {
    throw new InvalidInput("divisionAssign", { max: divisions });
  }
}

export async function addEntry(context: ServiceContext, tournamentId: number, input: EntryInput): Promise<void> {
  require(context, "tournament:entries");
  await context.db.transaction(async (tx) => {
    const t = await openTournament(tx, tournamentId);
    const division = input.division ?? 0;
    checkEntry(division, t.divisions);
    const [{ n }] = await tx.select({ n: count() }).from(tournamentEntries).where(eq(tournamentEntries.tournamentId, tournamentId));
    if (t.playerLimit !== null && n >= t.playerLimit) throw new InvalidInput("tournamentFull");
    const [dup] = await tx
      .select({ id: tournamentEntries.id })
      .from(tournamentEntries)
      .where(and(eq(tournamentEntries.tournamentId, tournamentId), eq(tournamentEntries.playerId, input.playerId)));
    if (dup) throw new InvalidInput("playerInTournament");
    await assertTeam(tx, input.teamId);
    try {
      await tx.insert(tournamentEntries).values({ tournamentId, playerId: input.playerId, division, teamId: input.teamId ?? null });
    } catch {
      throw new InvalidInput("noPlayer");
    }
  });
}

async function assertTeam(tx: Pick<ServiceContext["db"], "select">, teamId: number | null | undefined) {
  if (teamId == null) return;
  const [team] = await tx.select({ id: teams.id }).from(teams).where(eq(teams.id, teamId));
  if (!team) throw new InvalidInput("noTeamFound");
}

export interface EntryChange {
  division?: number;
  teamId?: number | null;
  disqualified?: boolean;
}

/** Returns false when the player is not in the tournament. */
export async function updateEntry(context: ServiceContext, tournamentId: number, playerId: number, change: EntryChange): Promise<boolean> {
  require(context, "tournament:entries");
  return context.db.transaction(async (tx) => {
    const t = await openTournament(tx, tournamentId);
    const set: Partial<typeof tournamentEntries.$inferInsert> = {};
    if (change.division !== undefined) {
      checkEntry(change.division, t.divisions);
      set.division = change.division;
    }
    if (change.teamId !== undefined) {
      await assertTeam(tx, change.teamId);
      set.teamId = change.teamId;
    }
    if (change.disqualified !== undefined) set.disqualified = change.disqualified;
    if (Object.keys(set).length === 0) return true;
    const rows = await tx
      .update(tournamentEntries)
      .set(set)
      .where(and(eq(tournamentEntries.tournamentId, tournamentId), eq(tournamentEntries.playerId, playerId)))
      .returning({ id: tournamentEntries.id });
    return rows.length > 0;
  });
}

/** An entry that has games cannot be taken out: disqualify it instead. */
export async function removeEntry(context: ServiceContext, tournamentId: number, playerId: number): Promise<boolean> {
  require(context, "tournament:entries");
  return context.db.transaction(async (tx) => {
    await openTournament(tx, tournamentId);
    const [{ n }] = await tx
      .select({ n: count() })
      .from(games)
      .where(
        and(
          eq(games.tournamentId, tournamentId),
          or(eq(games.homePlayerId, playerId), eq(games.awayPlayerId, playerId)),
        ),
      );
    if (n > 0) throw new InUse("playerHasGames");
    const rows = await tx
      .delete(tournamentEntries)
      .where(and(eq(tournamentEntries.tournamentId, tournamentId), eq(tournamentEntries.playerId, playerId)))
      .returning({ id: tournamentEntries.id });
    return rows.length > 0;
  });
}

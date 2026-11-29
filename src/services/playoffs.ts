import { and, asc, eq, inArray, lt, or } from "drizzle-orm";
import {
  games,
  players,
  rankingPoints,
  tournamentEntries,
  tournamentResults,
  tournaments,
  tournamentTopScorers,
  tournamentTrophies,
} from "@/db/schema";
import { getFormat } from "@/domain/formats";
import { GameType, decideSeries, planNextPlayoffRound, type BestOf, type PlayoffGame } from "@/domain/playoffs";
import { awardRankingPoints, compensationCandidates, trophiesOf, type PastTournament } from "@/domain/ranking";
import { WinType } from "@/domain/scoring/points";
import { finalRanking, type RankBasis } from "@/domain/standings";
import { require, type ServiceContext } from "./context";
import { InUse, InvalidInput } from "./errors";
import { rankingConfig, seedsFor } from "./rankings";
import { getTournament, type TournamentView } from "./tournaments";

type Tournament = typeof tournaments.$inferSelect;

function bestOfOf(t: Tournament): BestOf {
  return {
    [GameType.WildCard]: t.wildCardBestOf,
    [GameType.Eighthfinal]: t.eighthfinalsBestOf,
    [GameType.Quarterfinal]: t.quarterfinalsBestOf,
    [GameType.Semifinal]: t.semifinalsBestOf,
    [GameType.BronzeGame]: t.bronzeGameBestOf,
    [GameType.Final]: t.finalBestOf,
  };
}

async function loadView(context: ServiceContext, tournamentId: number): Promise<TournamentView> {
  const view = await getTournament(context, tournamentId);
  if (!view) throw new InvalidInput("No such tournament.");
  return view;
}

async function playoffGames(context: ServiceContext, tournamentId: number): Promise<PlayoffGame[]> {
  const rows = await context.db
    .select()
    .from(games)
    .where(and(eq(games.tournamentId, tournamentId), eq(games.voided, false)))
    .orderBy(asc(games.id));
  return rows
    .filter((g) => g.gameType !== GameType.RegularSeason)
    .map((g) => ({ id: g.id, gameType: g.gameType as GameType, home: g.homePlayerId, away: g.awayPlayerId, homeScore: g.homeScore, awayScore: g.awayScore, closed: g.closed }));
}

function unplayed(view: TournamentView): number {
  return view.divisions.reduce((sum, d) => sum + d.gamesTotal - d.gamesPlayed, 0);
}

export type PlayoffStatus = "created" | "waiting" | "open" | "finished";

/**
 * Makes the next round of the playoffs from the standings: the first round when the regular season is over, and then
 * a round when every series of the previous one has a winner. The format of the tournament says how the entries are
 * paired. Returns what happened: the round that was created, or why nothing was.
 */
export async function planPlayoffs(context: ServiceContext, tournamentId: number): Promise<{ status: PlayoffStatus; created: number }> {
  require(context, "tournament:playoffs");
  const view = await loadView(context, tournamentId);
  const t = view.tournament;
  if (t.closed) throw new InUse("The tournament is closed.");
  const format = getFormat(t.format);
  if (format.pairing === null || format.bracket === null) throw new InvalidInput("A manual tournament has its playoff games added by hand.");
  if (format.middle) throw new InvalidInput("The middle phase is not supported yet.");
  if (t.qualifyingAmount === null) throw new InvalidInput("Set how many entries advance from each division first.");
  if (view.divisions.length === 0) throw new InvalidInput("There are no divisions yet.");
  const left = unplayed(view);
  if (left > 0) throw new InvalidInput(`${left} regular season games are still to be played.`);

  const existing = await playoffGames(context, tournamentId);
  let result;
  try {
    result = planNextPlayoffRound({
      divisions: view.divisions.map((d) => ({ division: d.division, rows: d.rows })),
      advance: t.qualifyingAmount,
      bestOf: bestOfOf(t),
      pairing: format.pairing,
      bracket: t.bracket ?? format.bracket,
      games: existing,
      seeds: await seedsFor(context.db, tournamentId, t.startDate),
    });
  } catch (error) {
    if (error instanceof RangeError) throw new InvalidInput(error.message);
    throw error;
  }
  if (result.status !== "create") return { status: result.status === "waiting" ? "waiting" : result.status, created: 0 };

  const teamOf = new Map(view.entries.map((e) => [e.playerId, e.team?.id ?? null]));
  return context.db.transaction(async (tx) => {
    await tx.select().from(tournaments).where(eq(tournaments.id, tournamentId)).for("update");
    const types = [...new Set(result.games.map((g) => g.gameType))];
    const [again] = await tx
      .select({ id: games.id })
      .from(games)
      .where(and(eq(games.tournamentId, tournamentId), inArray(games.gameType, types)))
      .limit(1);
    if (again) throw new InUse("This round has been made already.");
    await tx.insert(games).values(
      result.games.map((g) => ({
        tournamentId,
        division: 0,
        gameType: g.gameType,
        homePlayerId: g.home,
        awayPlayerId: g.away,
        homeTeamId: teamOf.get(g.home) ?? null,
        awayTeamId: teamOf.get(g.away) ?? null,
      })),
    );
    return { status: "created" as const, created: result.games.length };
  });
}

export interface ClosingRow {
  playerId: number;
  name: string;
  rank: number;
  points: number;
  compensation: boolean;
  disqualified: boolean;
  division: number | null;
  divisionPlace: number | null;
  /** How the place was decided, in short. */
  info: string;
}

export interface ClosingProposal {
  rows: ClosingRow[];
  gold: number | null;
  silver: number | null;
  bronze: number | null;
  topScorers: number[];
}

function describe(basis: RankBasis): string {
  switch (basis.type) {
    case "final-winner": return "Won the final";
    case "final-loser": return "Lost the final";
    case "bronze-winner": return "Won the bronze game";
    case "bronze-loser": return "Lost the bronze game";
    case "middle-group": return `Middle group (${basis.group}), place ${basis.place}`;
    case "division-place": return `Place ${basis.place} in the division`;
    case "disqualified": return "Disqualified";
  }
}

/** The default ranking points when the table is empty: 1200 for the winner, 40 less for each place down. */
export function defaultPointsByPlace(place: number): number {
  return Math.max(0, 1200 - 40 * (place - 1));
}

/**
 * What closing the tournament would save: the final places, the ranking points (and compensation points for the
 * players who missed it), the medals and the top scorers. Throws `InvalidInput` with the reason when it is not ready.
 */
export async function previewClosing(context: ServiceContext, tournamentId: number): Promise<ClosingProposal> {
  require(context, "tournament:close");
  const { db } = context;
  const view = await loadView(context, tournamentId);
  const t = view.tournament;
  if (t.closed) throw new InUse("The tournament is already closed.");
  if (view.divisions.length === 0) throw new InvalidInput("There are no divisions yet.");
  const left = unplayed(view);
  if (left > 0) throw new InvalidInput(`${left} regular season games are still to be played.`);

  const all = await playoffGames(context, tournamentId);
  const bestOf = bestOfOf(t);
  const seriesOf = (type: GameType) => decideSeries(all.filter((g) => g.gameType === type), bestOf[type]);
  const semifinals = seriesOf(GameType.Semifinal);
  const final = seriesOf(GameType.Final)[0];
  const bronze = seriesOf(GameType.BronzeGame)[0];
  const ranking = finalRanking(
    view.divisions.map((d) => ({ division: d.division, rows: d.rows })),
    { semifinals, final, bronze },
    { seeds: await seedsFor(db, tournamentId, t.startDate) },
  );
  if (ranking.status === "not-ready") {
    throw new InvalidInput(ranking.reason === "semifinals-missing" ? "The semifinals have not been made." : "The semifinals are not decided yet.");
  }
  if (ranking.pendingMedalGames.final.length > 0) throw new InvalidInput("The final is not decided yet.");
  if (ranking.pendingMedalGames.bronze.length > 0) throw new InvalidInput("The bronze game is not decided yet. Set its series length and play it.");

  const config = await rankingConfig(db);
  const table = await db.select().from(rankingPoints);
  const byPlace = table.length > 0 ? new Map(table.map((r) => [r.place, r.points])) : null;
  const pointsByPlace = byPlace ?? new Proxy({}, { get: (_, key) => defaultPointsByPlace(Number(key)) }) as Record<number, number>;

  const names = new Map(view.entries.map((e) => [e.playerId, e.name]));
  const places = ranking.ranking.map((r) => ({ entry: r.id, rank: r.rank, disqualified: r.disqualified }));
  const awarded = awardRankingPoints(places, pointsByPlace, config.compensationPoints);
  const rows: ClosingRow[] = ranking.ranking.map((r) => ({
    playerId: r.id,
    name: names.get(r.id) ?? "?",
    rank: r.rank,
    points: awarded.find((a) => a.entry === r.id)!.points,
    compensation: false,
    disqualified: r.disqualified,
    division: r.division,
    divisionPlace: r.divisionPlace,
    info: describe(r.basis),
  }));

  if (t.official) {
    const playing = rows.map((r) => r.playerId);
    const pastRows = await db
      .select({ id: tournaments.id, startDate: tournaments.startDate, playerId: tournamentEntries.playerId, disqualified: tournamentEntries.disqualified })
      .from(tournaments)
      .innerJoin(tournamentEntries, eq(tournamentEntries.tournamentId, tournaments.id))
      .where(
        and(
          eq(tournaments.official, true),
          eq(tournaments.closed, true),
          or(lt(tournaments.startDate, t.startDate), and(eq(tournaments.startDate, t.startDate), lt(tournaments.id, t.id))),
        ),
      );
    const past = new Map<number, PastTournament & { participants: { entry: number; disqualified: boolean }[] }>();
    for (const r of pastRows) {
      if (!past.has(r.id)) past.set(r.id, { id: r.id, startDate: new Date(`${r.startDate}T00:00:00Z`), participants: [] });
      past.get(r.id)!.participants.push({ entry: r.playerId, disqualified: r.disqualified });
    }
    const eligible = compensationCandidates(playing, [...past.values()], config).filter((c) => c.eligible);
    const missing = eligible.length > 0 ? await db.select().from(players).where(inArray(players.id, eligible.map((c) => c.entry))) : [];
    let rank = rows.length + 1;
    for (const c of eligible) {
      const p = missing.find((m) => m.id === c.entry);
      rows.push({
        playerId: c.entry,
        name: p ? `${p.firstName} ${p.lastName}` : "?",
        rank: rank++,
        points: config.compensationPoints,
        compensation: true,
        disqualified: false,
        division: null,
        divisionPlace: null,
        info: "Did not play: compensation points",
      });
    }
  }

  const regular = await db
    .select()
    .from(games)
    .where(and(eq(games.tournamentId, tournamentId), eq(games.gameType, GameType.RegularSeason), eq(games.closed, true), eq(games.voided, false)));
  const counted = regular
    .filter((g) => g.winType !== WinType.Walkover)
    .map((g) => ({ home: g.homePlayerId, away: g.awayPlayerId, homeScore: g.homeScore, awayScore: g.awayScore }));
  const trophies = trophiesOf(places, counted);

  return { rows, gold: trophies.gold, silver: trophies.silver, bronze: trophies.bronze, topScorers: trophies.mostGoals };
}

/** Closes the tournament: saves the results, the medals and the top scorers (see `previewClosing`) and freezes it. */
export async function closeTournament(context: ServiceContext, tournamentId: number): Promise<ClosingProposal> {
  const proposal = await previewClosing(context, tournamentId);
  await context.db.transaction(async (tx) => {
    const [t] = await tx.select().from(tournaments).where(eq(tournaments.id, tournamentId)).for("update");
    if (!t || t.closed) throw new InUse("The tournament is already closed.");
    await tx.insert(tournamentResults).values(
      proposal.rows.map((r) => ({
        tournamentId,
        playerId: r.playerId,
        rank: r.rank,
        points: r.points,
        division: r.division,
        divisionPlace: r.divisionPlace,
        compensation: r.compensation,
        disqualified: r.disqualified,
        info: r.info.slice(0, 255),
      })),
    );
    await tx.insert(tournamentTrophies).values({ tournamentId, goldPlayerId: proposal.gold, silverPlayerId: proposal.silver, bronzePlayerId: proposal.bronze });
    if (proposal.topScorers.length > 0) {
      await tx.insert(tournamentTopScorers).values(proposal.topScorers.map((playerId) => ({ tournamentId, playerId })));
    }
    const today = new Date().toISOString().slice(0, 10);
    await tx
      .update(tournaments)
      .set({ closed: true, endDate: t.endDate ?? (today > t.startDate ? today : t.startDate), updatedAt: new Date() })
      .where(eq(tournaments.id, tournamentId));
  });
  return proposal;
}

/** Opens a closed tournament again and removes what closing saved. For admins. */
export async function reopenTournament(context: ServiceContext, tournamentId: number): Promise<boolean> {
  require(context, "tournament:reopen");
  return context.db.transaction(async (tx) => {
    const [t] = await tx.select().from(tournaments).where(eq(tournaments.id, tournamentId)).for("update");
    if (!t) return false;
    if (!t.closed) throw new InvalidInput("The tournament is not closed.");
    await tx.delete(tournamentResults).where(eq(tournamentResults.tournamentId, tournamentId));
    await tx.delete(tournamentTrophies).where(eq(tournamentTrophies.tournamentId, tournamentId));
    await tx.delete(tournamentTopScorers).where(eq(tournamentTopScorers.tournamentId, tournamentId));
    await tx.update(tournaments).set({ closed: false, updatedAt: new Date() }).where(eq(tournaments.id, tournamentId));
    return true;
  });
}

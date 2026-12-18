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
import { WinType, gamePoints } from "@/domain/scoring/points";
import { finalRanking, suggestOrder, type RankBasis, type UnplayedHow } from "@/domain/standings";
import { require, type ServiceContext } from "./context";
import { InUse, InvalidInput, rawMessage } from "./errors";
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

/**
 * The series lengths with the bronze game taken out when it was marked as not played: a voided bronze game stays in
 * the tournament for history but no game is wanted in its place. `voidedReason` is why it was not played.
 */
async function effectiveBestOf(context: ServiceContext, t: Tournament): Promise<{ bestOf: BestOf; voidedReason: string | null }> {
  const bestOf = bestOfOf(t);
  const bronze = await context.db
    .select({ voided: games.voided, reason: games.additionalInfo })
    .from(games)
    .where(and(eq(games.tournamentId, t.id), eq(games.gameType, GameType.BronzeGame)));
  if (bronze.length > 0 && bronze.every((g) => g.voided)) {
    return { bestOf: { ...bestOf, [GameType.BronzeGame]: null }, voidedReason: bronze[0].reason };
  }
  return { bestOf, voidedReason: null };
}

async function loadView(context: ServiceContext, tournamentId: number): Promise<TournamentView> {
  const view = await getTournament(context, tournamentId);
  if (!view) throw new InvalidInput("noTournament");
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
  if (t.closed) throw new InUse("tournamentClosed");
  const format = getFormat(t.format);
  if (format.pairing === null || format.bracket === null) throw new InvalidInput("manualPlayoffs");
  if (format.middle) throw new InvalidInput("middleUnsupported");
  if (t.qualifyingAmount === null) throw new InvalidInput("qualifyingMissing");
  if (view.divisions.length === 0) throw new InvalidInput("noDivisions");
  const left = unplayed(view);
  if (left > 0) throw new InvalidInput("gamesLeft", { count: left });

  const existing = await playoffGames(context, tournamentId);
  let result;
  try {
    result = planNextPlayoffRound({
      divisions: view.divisions.map((d) => ({ division: d.division, rows: d.rows })),
      advance: t.qualifyingAmount,
      bestOf: (await effectiveBestOf(context, t)).bestOf,
      pairing: format.pairing,
      bracket: t.bracket ?? format.bracket,
      games: existing,
      seeds: await seedsFor(context.db, tournamentId, t.startDate),
    });
  } catch (error) {
    if (error instanceof RangeError) {
      throw error.message === "Too few entries for the playoffs" ? new InvalidInput("tooFewForPlayoffs") : new InvalidInput("raw", rawMessage(error.message));
    }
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
    if (again) throw new InUse("roundExists");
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
  /** How the place was decided, in English: what is saved with the result. */
  info: string;
  /** How the place was decided, for showing it in the language of the site. `null` for a player who did not play. */
  basis: RankBasis | null;
}

/** The decision about the places 3 and 4 when the bronze game is not played. */
export interface BronzeChoice {
  candidates: { playerId: number; name: string }[];
  /** The player the rules put 3rd, null when nothing separates the two. */
  suggested: number | null;
  /** How the suggestion was found, null when there is none. */
  how: UnplayedHow | null;
}

export interface ClosingProposal {
  /** Set when the bronze game is not played: the closing page shows the choice. */
  bronzeChoice: BronzeChoice | null;
  rows: ClosingRow[];
  gold: number | null;
  silver: number | null;
  bronze: number | null;
  topScorers: number[];
}

/** What the person closing the tournament decided. */
export interface ClosingDecision {
  /** The player who gets 3rd place when the bronze game is not played. Without it the suggestion is used. */
  bronzeWinner?: number;
  /** The reason of a choice that differs from the suggestion. */
  note?: string;
}

const MAX_NOTE = 150;

function describeUnplayed(how: UnplayedHow): string {
  const start = "Bronze game not played";
  switch (how.type) {
    case "mutual-games":
      return how.games === 1
        ? `${start}: decided by the game between them, ${how.score.winner}-${how.score.loser}`
        : `${start}: decided by their ${how.games} games, ${how.score.winner}-${how.score.loser} in points`;
    case "mutual-criterion":
      return `${start}: their games were even on points, decided by ${how.criterion === "goalDiff" ? "goal difference" : "goals scored"} in them`;
    case "season": {
      const by = { points: "points", goalDiff: "goal difference", goalsFor: "goals scored", seed: "the seed" }[how.criterion];
      return `${start}: they did not meet or were even, decided by ${by} in the regular season`;
    }
    case "chosen":
      return how.note ? `${start}: chosen by a moderator. ${how.note}` : `${start}: chosen by a moderator`;
    case "undecided":
      return `${start}: not decided yet`;
  }
}

function describe(basis: RankBasis): string {
  switch (basis.type) {
    case "final-winner": return "Won the final";
    case "final-loser": return "Lost the final";
    case "bronze-winner": return "Won the bronze game";
    case "bronze-loser": return "Lost the bronze game";
    case "middle-group": return `Middle group (${basis.group}), place ${basis.place}`;
    case "division-place": return `Place ${basis.place} in the division`;
    case "bronze-unplayed": return basis.reason ? `${describeUnplayed(basis.how)} (game not played: ${basis.reason})` : describeUnplayed(basis.how);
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
export async function previewClosing(context: ServiceContext, tournamentId: number, decision: ClosingDecision = {}, mustDecide = false): Promise<ClosingProposal> {
  require(context, "tournament:close");
  const { db } = context;
  const view = await loadView(context, tournamentId);
  const t = view.tournament;
  if (t.closed) throw new InUse("alreadyClosed");
  if (view.divisions.length === 0) throw new InvalidInput("noDivisions");
  const left = unplayed(view);
  if (left > 0) throw new InvalidInput("gamesLeft", { count: left });

  const all = await playoffGames(context, tournamentId);
  const { bestOf, voidedReason } = await effectiveBestOf(context, t);
  const seriesOf = (type: GameType) => decideSeries(all.filter((g) => g.gameType === type), bestOf[type]);
  const semifinals = seriesOf(GameType.Semifinal);
  const final = seriesOf(GameType.Final)[0];
  const bronze = seriesOf(GameType.BronzeGame)[0];
  const seeds = await seedsFor(db, tournamentId, t.startDate);
  const standings = view.divisions.map((d) => ({ division: d.division, rows: d.rows }));
  const playoffs = { semifinals, final, bronze };

  const regular = await db
    .select()
    .from(games)
    .where(and(eq(games.tournamentId, tournamentId), eq(games.gameType, GameType.RegularSeason), eq(games.closed, true), eq(games.voided, false)));
  const system = {
    winRegulation: t.pointsWinRegulation,
    winOvertime: t.pointsWinOvertime,
    lossOvertime: t.pointsLossOvertime,
    lossRegulation: t.pointsLossRegulation,
  };

  let ranking = finalRanking(standings, playoffs, { seeds });
  let bronzeChoice: BronzeChoice | null = null;
  if (ranking.status === "ready" && ranking.pendingMedalGames.final.length === 0 && ranking.pendingMedalGames.bronze.length > 0 && bestOf[GameType.BronzeGame] === null) {
    // No bronze game is played: the two losers of the semifinals get 3rd and 4th by the rules or by a decision
    const names = new Map(view.entries.map((e) => [e.playerId, e.name]));
    const [first, second] = ranking.pendingMedalGames.bronze;
    const rows = view.divisions.flatMap((d) => d.rows);
    const suggestion = suggestOrder(
      rows.find((r) => r.id === first)!,
      rows.find((r) => r.id === second)!,
      regular
        .filter((g) => g.winType !== WinType.Walkover && [g.homePlayerId, g.awayPlayerId].every((id) => id === first || id === second))
        .map((g) => {
          const points = gamePoints(g.homeScore, g.awayScore, g.winType as WinType, system);
          return { home: g.homePlayerId, away: g.awayPlayerId, homeScore: g.homeScore, awayScore: g.awayScore, homePoints: points.home, awayPoints: points.away };
        }),
      seeds,
    );
    bronzeChoice = {
      candidates: [first, second].map((playerId) => ({ playerId, name: names.get(playerId) ?? "?" })),
      suggested: suggestion?.winner ?? null,
      how: suggestion?.how ?? null,
    };

    const note = decision.note?.trim().slice(0, MAX_NOTE) || undefined;
    if (decision.bronzeWinner !== undefined && decision.bronzeWinner !== first && decision.bronzeWinner !== second) {
      throw new InvalidInput("bronzeCandidate");
    }
    let winner: number;
    let how: UnplayedHow;
    if (decision.bronzeWinner !== undefined && decision.bronzeWinner !== suggestion?.winner) {
      winner = decision.bronzeWinner;
      how = { type: "chosen", note };
    } else if (suggestion) {
      winner = suggestion.winner;
      how = suggestion.how;
    } else if (decision.bronzeWinner !== undefined) {
      winner = decision.bronzeWinner;
      how = { type: "chosen", note };
    } else {
      if (mustDecide) throw new InvalidInput("bronzeChoose");
      winner = first;
      how = { type: "undecided" };
    }
    ranking = finalRanking(standings, playoffs, { seeds, unplayedBronze: { order: [winner, winner === first ? second : first], how, reason: voidedReason ?? undefined } });
  }

  if (ranking.status === "not-ready") {
    throw new InvalidInput(ranking.reason === "semifinals-missing" ? "semisMissing" : "semisPending");
  }
  if (ranking.pendingMedalGames.final.length > 0) throw new InvalidInput("finalPending");
  if (ranking.pendingMedalGames.bronze.length > 0) throw new InvalidInput("bronzePending");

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
    basis: r.basis,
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
        basis: null,
      });
    }
  }

  const counted = regular
    .filter((g) => g.winType !== WinType.Walkover)
    .map((g) => ({ home: g.homePlayerId, away: g.awayPlayerId, homeScore: g.homeScore, awayScore: g.awayScore }));
  const trophies = trophiesOf(places, counted);

  return { bronzeChoice, rows, gold: trophies.gold, silver: trophies.silver, bronze: trophies.bronze, topScorers: trophies.mostGoals };
}

/** Closes the tournament: saves the results, the medals and the top scorers (see `previewClosing`) and freezes it. */
export async function closeTournament(context: ServiceContext, tournamentId: number, decision: ClosingDecision = {}): Promise<ClosingProposal> {
  const proposal = await previewClosing(context, tournamentId, decision, true);
  await context.db.transaction(async (tx) => {
    const [t] = await tx.select().from(tournaments).where(eq(tournaments.id, tournamentId)).for("update");
    if (!t || t.closed) throw new InUse("alreadyClosed");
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
    if (!t.closed) throw new InvalidInput("notClosed");
    await tx.delete(tournamentResults).where(eq(tournamentResults.tournamentId, tournamentId));
    await tx.delete(tournamentTrophies).where(eq(tournamentTrophies.tournamentId, tournamentId));
    await tx.delete(tournamentTopScorers).where(eq(tournamentTopScorers.tournamentId, tournamentId));
    await tx.update(tournaments).set({ closed: false, updatedAt: new Date() }).where(eq(tournaments.id, tournamentId));
    return true;
  });
}

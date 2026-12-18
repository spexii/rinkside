import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { games, players, teams, tournamentEntries, tournamentResults, tournaments } from "@/db/schema";
import { GameType } from "@/domain/playoffs/gameType";
import { decideSeries } from "@/domain/playoffs/series";
import type { WinType } from "@/domain/scoring/points";
import { divisionTable, type StandingsGame, type TableRow } from "@/domain/standings/divisionTable";
import { require, type ServiceContext } from "./context";
import { seedsFor } from "./rankings";

export interface TournamentSummary {
  id: number;
  name: string;
  place: string;
  startDate: string;
  endDate: string | null;
  closed: boolean;
  official: boolean;
  entries: number;
  /** The winner, once the tournament is closed. */
  winner: { playerId: number; name: string } | null;
}

/** The tournaments, newest first. */
export async function listTournaments(context: ServiceContext): Promise<TournamentSummary[]> {
  require(context, "tournament:view");
  const { db } = context;

  const rows = await db.select().from(tournaments).orderBy(sql`${tournaments.startDate} desc`, sql`${tournaments.id} desc`);
  if (rows.length === 0) return [];

  const ids = rows.map((t) => t.id);
  const counts = await db
    .select({ tournamentId: tournamentEntries.tournamentId, n: sql<number>`count(*)::int` })
    .from(tournamentEntries)
    .where(inArray(tournamentEntries.tournamentId, ids))
    .groupBy(tournamentEntries.tournamentId);
  const winners = await db
    .select({ tournamentId: tournamentResults.tournamentId, playerId: players.id, first: players.firstName, last: players.lastName })
    .from(tournamentResults)
    .innerJoin(players, eq(players.id, tournamentResults.playerId))
    .where(and(inArray(tournamentResults.tournamentId, ids), eq(tournamentResults.rank, 1), eq(tournamentResults.compensation, false)));

  return rows.map((t) => {
    const winner = winners.find((w) => w.tournamentId === t.id);
    return {
      id: t.id,
      name: t.name,
      place: t.place,
      startDate: t.startDate,
      endDate: t.endDate,
      closed: t.closed,
      official: t.official,
      entries: counts.find((c) => c.tournamentId === t.id)?.n ?? 0,
      winner: winner ? { playerId: winner.playerId, name: `${winner.first} ${winner.last}` } : null,
    };
  });
}

export interface EntryView {
  playerId: number;
  name: string;
  team: { id: number; city: string; name: string; initials: string } | null;
  division: number;
  disqualified: boolean;
  pickOrder: number | null;
}

export interface TableRowView extends TableRow {
  name: string;
  team: EntryView["team"];
}

export interface GameView {
  id: number;
  gameType: number;
  division: number;
  cycle: number;
  home: { playerId: number; name: string };
  away: { playerId: number; name: string };
  homeScore: number;
  awayScore: number;
  winType: number;
  closed: boolean;
  voided: boolean;
  playedOn: string | null;
}

export interface SeriesView {
  first: { playerId: number; name: string; wins: number };
  second: { playerId: number; name: string; wins: number };
  /** The player who won the series, null while it is open. */
  winnerId: number | null;
  games: GameView[];
}

export interface PlayoffRound {
  gameType: number;
  /** The length of the series, 1 for a single game. */
  bestOf: number;
  series: SeriesView[];
}

/** The rounds from the first to the last. */
const ROUND_ORDER = [GameType.WildCard, GameType.Eighthfinal, GameType.Quarterfinal, GameType.Semifinal, GameType.BronzeGame, GameType.Final];

export interface TournamentView {
  tournament: typeof tournaments.$inferSelect;
  entries: EntryView[];
  /** The tables of the divisions, best first. Empty until entries have a division. */
  divisions: { division: number; rows: TableRowView[]; gamesPlayed: number; gamesTotal: number }[];
  /** The playoff rounds, the first round first and the final last. A round that has no games is left out. */
  playoffRounds: PlayoffRound[];
  /** The playoff games that were marked as not played, with the reason: they stay for the history. */
  voidedGames: { id: number; gameType: number; home: string; away: string; reason: string | null }[];
  /** The final places of a closed tournament. */
  results: { rank: number; playerId: number; name: string; points: number; compensation: boolean; disqualified: boolean }[];
}

/** One tournament with its entries, the division tables, the playoff games and the results. Null if it does not exist. */
export async function getTournament(context: ServiceContext, id: number): Promise<TournamentView | null> {
  require(context, "tournament:view");
  const { db } = context;

  const [tournament] = await db.select().from(tournaments).where(eq(tournaments.id, id));
  if (!tournament) return null;

  const entryRows = await db
    .select({
      playerId: players.id,
      first: players.firstName,
      last: players.lastName,
      team: { id: teams.id, city: teams.city, name: teams.name, initials: teams.initials },
      division: tournamentEntries.division,
      disqualified: tournamentEntries.disqualified,
      pickOrder: tournamentEntries.pickOrder,
    })
    .from(tournamentEntries)
    .innerJoin(players, eq(players.id, tournamentEntries.playerId))
    .leftJoin(teams, eq(teams.id, tournamentEntries.teamId))
    .where(eq(tournamentEntries.tournamentId, id))
    .orderBy(asc(tournamentEntries.division), asc(players.lastName), asc(players.firstName));

  const entries: EntryView[] = entryRows.map((e) => ({
    playerId: e.playerId,
    name: `${e.first} ${e.last}`,
    team: e.team,
    division: e.division,
    disqualified: e.disqualified,
    pickOrder: e.pickOrder,
  }));
  const byPlayer = new Map(entries.map((e) => [e.playerId, e]));

  const gameRows = await db.select().from(games).where(eq(games.tournamentId, id)).orderBy(asc(games.id));

  const system = {
    winRegulation: tournament.pointsWinRegulation,
    winOvertime: tournament.pointsWinOvertime,
    lossOvertime: tournament.pointsLossOvertime,
    lossRegulation: tournament.pointsLossRegulation,
  };

  const seeds = await seedsFor(db, id, tournament.startDate);
  const divisionNumbers = [...new Set(entries.map((e) => e.division).filter((d) => d >= 1))].sort((a, b) => a - b);
  const divisions = divisionNumbers.map((division) => {
    const members = entries.filter((e) => e.division === division);
    const divisionGames = gameRows.filter((g) => g.gameType === GameType.RegularSeason && g.division === division && !g.voided);
    const standingsGames: StandingsGame[] = divisionGames.map((g) => ({
      id: g.id,
      home: g.homePlayerId,
      away: g.awayPlayerId,
      homeScore: g.homeScore,
      awayScore: g.awayScore,
      winType: g.winType as WinType,
      played: g.closed,
    }));
    const table = divisionTable(
      members.map((e) => ({ id: e.playerId, disqualified: e.disqualified })),
      standingsGames,
      { pointsSystem: system, seeds },
    );

    return {
      division,
      rows: table.map((row) => ({ ...row, name: byPlayer.get(row.id)!.name, team: byPlayer.get(row.id)!.team })),
      gamesPlayed: divisionGames.filter((g) => g.closed).length,
      gamesTotal: divisionGames.length,
    };
  });

  const gameView = (g: (typeof gameRows)[number]): GameView => ({
    id: g.id,
    gameType: g.gameType,
    division: g.division,
    cycle: g.cycle,
    home: { playerId: g.homePlayerId, name: byPlayer.get(g.homePlayerId)?.name ?? "?" },
    away: { playerId: g.awayPlayerId, name: byPlayer.get(g.awayPlayerId)?.name ?? "?" },
    homeScore: g.homeScore,
    awayScore: g.awayScore,
    winType: g.winType,
    closed: g.closed,
    voided: g.voided,
    playedOn: g.playedOn,
  });

  const bestOfOf = (type: GameType): number =>
    ({
      [GameType.WildCard]: tournament.wildCardBestOf,
      [GameType.Eighthfinal]: tournament.eighthfinalsBestOf,
      [GameType.Quarterfinal]: tournament.quarterfinalsBestOf,
      [GameType.Semifinal]: tournament.semifinalsBestOf,
      [GameType.BronzeGame]: tournament.bronzeGameBestOf,
      [GameType.Final]: tournament.finalBestOf,
      [GameType.RegularSeason]: null,
    })[type] ?? 1;

  const playoffRounds: PlayoffRound[] = ROUND_ORDER.flatMap((type) => {
    const roundGames = gameRows.filter((g) => g.gameType === type && !g.voided);
    if (roundGames.length === 0) return [];
    const bestOf = bestOfOf(type);
    const decided = decideSeries(
      roundGames.map((g) => ({ id: g.id, gameType: type, home: g.homePlayerId, away: g.awayPlayerId, homeScore: g.homeScore, awayScore: g.awayScore, closed: g.closed })),
      bestOf,
    );

    const series = decided.map((s): SeriesView => {
      const own = roundGames.filter((g) => (g.homePlayerId === s.first && g.awayPlayerId === s.second) || (g.homePlayerId === s.second && g.awayPlayerId === s.first));
      const winsOf = (playerId: number) =>
        own.filter((g) => g.closed && g.homeScore !== g.awayScore && (g.homeScore > g.awayScore ? g.homePlayerId : g.awayPlayerId) === playerId).length;
      const person = (playerId: number) => ({ playerId, name: byPlayer.get(playerId)?.name ?? "?", wins: winsOf(playerId) });
      return { first: person(s.first), second: person(s.second), winnerId: s.winner, games: own.map(gameView) };
    });

    return [{ gameType: type, bestOf, series }];
  });

  const resultRows = await db
    .select({
      rank: tournamentResults.rank,
      playerId: players.id,
      first: players.firstName,
      last: players.lastName,
      points: tournamentResults.points,
      compensation: tournamentResults.compensation,
      disqualified: tournamentResults.disqualified,
    })
    .from(tournamentResults)
    .innerJoin(players, eq(players.id, tournamentResults.playerId))
    .where(eq(tournamentResults.tournamentId, id))
    .orderBy(asc(tournamentResults.rank));

  return {
    tournament,
    entries,
    divisions,
    playoffRounds,
    voidedGames: gameRows
      .filter((g) => g.voided && g.gameType !== GameType.RegularSeason)
      .map((g) => ({ id: g.id, gameType: g.gameType, home: byPlayer.get(g.homePlayerId)?.name ?? "?", away: byPlayer.get(g.awayPlayerId)?.name ?? "?", reason: g.additionalInfo })),
    results: resultRows.map((r) => ({
      rank: r.rank,
      playerId: r.playerId,
      name: `${r.first} ${r.last}`,
      points: r.points,
      compensation: r.compensation,
      disqualified: r.disqualified,
    })),
  };
}

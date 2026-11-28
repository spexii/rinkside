import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { games, players, teams, tournamentEntries, tournamentResults, tournaments } from "@/db/schema";
import { GameType } from "@/domain/playoffs/gameType";
import type { WinType } from "@/domain/scoring/points";
import { divisionTable, type StandingsGame, type TableRow } from "@/domain/standings/divisionTable";
import { require, type ServiceContext } from "./context";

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

export interface TournamentView {
  tournament: typeof tournaments.$inferSelect;
  entries: EntryView[];
  /** The tables of the divisions, best first. Empty until entries have a division. */
  divisions: { division: number; rows: TableRowView[]; gamesPlayed: number; gamesTotal: number }[];
  /** The playoff games, in the order they were made. */
  playoffGames: GameView[];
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
      { pointsSystem: system },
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
    playoffGames: gameRows.filter((g) => g.gameType !== GameType.RegularSeason).map(gameView),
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

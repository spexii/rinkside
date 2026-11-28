import { and, asc, eq, or, sql } from "drizzle-orm";
import { games, players, teams, tournamentEntries, tournamentResults, tournaments } from "@/db/schema";
import { WinType } from "@/domain/scoring/points";
import { require, type ServiceContext } from "./context";
import { rankByPlayer } from "./rankings";

export interface PlayerSummary {
  id: number;
  name: string;
  nicknames: string | null;
  image: string | null;
  /** Official tournaments the player took part in. */
  tournaments: number;
  /** Tournaments won. */
  titles: number;
  /** The place in the all-time ranking, null when not ranked. */
  rank: number | null;
}

export async function listPlayers(context: ServiceContext): Promise<PlayerSummary[]> {
  require(context, "player:view");
  const { db } = context;

  const rows = await db.select().from(players).orderBy(asc(players.lastName), asc(players.firstName));
  const played = await db
    .select({ playerId: tournamentEntries.playerId, n: sql<number>`count(*)::int` })
    .from(tournamentEntries)
    .innerJoin(tournaments, eq(tournaments.id, tournamentEntries.tournamentId))
    .where(and(eq(tournaments.official, true), eq(tournamentEntries.disqualified, false)))
    .groupBy(tournamentEntries.playerId);
  const titles = await db
    .select({ playerId: tournamentResults.playerId, n: sql<number>`count(*)::int` })
    .from(tournamentResults)
    .innerJoin(tournaments, eq(tournaments.id, tournamentResults.tournamentId))
    .where(and(eq(tournamentResults.rank, 1), eq(tournamentResults.compensation, false), eq(tournaments.official, true)))
    .groupBy(tournamentResults.playerId);
  const ranks = await rankByPlayer(db);

  return rows.map((p) => ({
    id: p.id,
    name: `${p.firstName} ${p.lastName}`,
    nicknames: p.nicknames,
    image: p.image,
    tournaments: played.find((r) => r.playerId === p.id)?.n ?? 0,
    titles: titles.find((r) => r.playerId === p.id)?.n ?? 0,
    rank: ranks.get(p.id) ?? null,
  }));
}

export interface PlayerRecord {
  games: number;
  wins: number;
  overtimeWins: number;
  overtimeLosses: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
}

export interface PlayerView {
  id: number;
  firstName: string;
  lastName: string;
  nicknames: string | null;
  birthDate: string | null;
  additionalInfo: string | null;
  image: string | null;
  rank: number | null;
  /** Every tournament the player has a result in, newest first. */
  history: {
    tournamentId: number;
    tournament: string;
    startDate: string;
    official: boolean;
    rank: number;
    points: number;
    compensation: boolean;
    disqualified: boolean;
    team: string | null;
  }[];
  /** The regular season and playoff record in official tournaments (walkovers, voided and unplayed games left out). */
  record: PlayerRecord;
}

export async function getPlayer(context: ServiceContext, id: number): Promise<PlayerView | null> {
  require(context, "player:view");
  const { db } = context;

  const [player] = await db.select().from(players).where(eq(players.id, id));
  if (!player) return null;

  const history = await db
    .select({
      tournamentId: tournaments.id,
      tournament: tournaments.name,
      startDate: tournaments.startDate,
      official: tournaments.official,
      rank: tournamentResults.rank,
      points: tournamentResults.points,
      compensation: tournamentResults.compensation,
      disqualified: tournamentResults.disqualified,
      team: teams.initials,
    })
    .from(tournamentResults)
    .innerJoin(tournaments, eq(tournaments.id, tournamentResults.tournamentId))
    .leftJoin(
      tournamentEntries,
      and(eq(tournamentEntries.tournamentId, tournamentResults.tournamentId), eq(tournamentEntries.playerId, tournamentResults.playerId)),
    )
    .leftJoin(teams, eq(teams.id, tournamentEntries.teamId))
    .where(eq(tournamentResults.playerId, id))
    .orderBy(sql`${tournaments.startDate} desc`, sql`${tournaments.id} desc`);

  const played = await db
    .select({
      home: games.homePlayerId,
      homeScore: games.homeScore,
      awayScore: games.awayScore,
      winType: games.winType,
    })
    .from(games)
    .innerJoin(tournaments, eq(tournaments.id, games.tournamentId))
    .where(
      and(
        or(eq(games.homePlayerId, id), eq(games.awayPlayerId, id)),
        eq(games.closed, true),
        eq(games.voided, false),
        eq(tournaments.official, true),
        sql`${games.winType} <> ${WinType.Walkover}`,
        sql`${games.homeScore} <> ${games.awayScore}`,
      ),
    );

  const record: PlayerRecord = { games: 0, wins: 0, overtimeWins: 0, overtimeLosses: 0, losses: 0, goalsFor: 0, goalsAgainst: 0 };
  for (const g of played) {
    const mine = g.home === id ? g.homeScore : g.awayScore;
    const theirs = g.home === id ? g.awayScore : g.homeScore;
    const late = g.winType === WinType.Overtime || g.winType === WinType.Shootout;
    record.games += 1;
    record.goalsFor += mine;
    record.goalsAgainst += theirs;
    if (mine > theirs) record[late ? "overtimeWins" : "wins"] += 1;
    else record[late ? "overtimeLosses" : "losses"] += 1;
  }

  return {
    id: player.id,
    firstName: player.firstName,
    lastName: player.lastName,
    nicknames: player.nicknames,
    birthDate: player.birthDate,
    additionalInfo: player.additionalInfo,
    image: player.image,
    rank: (await rankByPlayer(db)).get(id) ?? null,
    history,
    record,
  };
}


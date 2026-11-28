import { and, asc, eq, sql } from "drizzle-orm";
import { games, players, teams, tournamentEntries, tournamentTopScorers, tournamentTrophies, tournaments } from "@/db/schema";
import { gamePoints, WinType } from "@/domain/scoring/points";
import { playerStats, type PlayerGame, type PlayerStats } from "@/domain/stats";
import { require, type ServiceContext } from "./context";

export type StatsPhase = "regular" | "playoffs";

export interface PlayerStatsRow extends PlayerStats {
  playerId: number;
  name: string;
}

/**
 * The stats of every player over the official tournaments, from the games that count: closed, not voided, no walkovers.
 * Regular season or playoff games. A game that ended level cannot be counted and is left out.
 */
export async function getStats(context: ServiceContext, phase: StatsPhase = "regular"): Promise<PlayerStatsRow[]> {
  require(context, "stats:view");
  const { db } = context;

  const rows = await db
    .select({ game: games, tournament: tournaments })
    .from(games)
    .innerJoin(tournaments, eq(tournaments.id, games.tournamentId))
    .where(
      and(
        eq(tournaments.official, true),
        eq(games.closed, true),
        eq(games.voided, false),
        sql`${games.winType} <> ${WinType.Walkover}`,
        sql`${games.homeScore} <> ${games.awayScore}`,
        phase === "regular" ? eq(games.gameType, 0) : sql`${games.gameType} <> 0`,
      ),
    );

  const byPlayer = new Map<number, PlayerGame[]>();
  const add = (playerId: number, game: PlayerGame) => {
    if (!byPlayer.has(playerId)) byPlayer.set(playerId, []);
    byPlayer.get(playerId)!.push(game);
  };

  for (const { game: g, tournament: t } of rows) {
    const regularSeason = g.gameType === 0;
    const points = regularSeason
      ? gamePoints(g.homeScore, g.awayScore, g.winType as WinType, {
          winRegulation: t.pointsWinRegulation,
          winOvertime: t.pointsWinOvertime,
          lossOvertime: t.pointsLossOvertime,
          lossRegulation: t.pointsLossRegulation,
        })
      : { home: 0, away: 0 };
    const common = { tournamentId: t.id, allStats: t.allStats, winType: g.winType as WinType, regularSeason };

    add(g.homePlayerId, {
      ...common, goalsFor: g.homeScore, goalsAgainst: g.awayScore, points: points.home,
      shots: g.homeShots, hits: g.homeHits, faceoffsWon: g.homeFaceoffsWon, faceoffsLost: g.awayFaceoffsWon,
      penaltyMinutes: g.homePenaltyMinutes, powerPlayGoals: g.homePowerPlayGoals, powerPlays: g.homePowerPlays,
      powerPlayGoalsAgainst: g.awayPowerPlayGoals, shortHanded: g.awayPowerPlays,
    });
    add(g.awayPlayerId, {
      ...common, goalsFor: g.awayScore, goalsAgainst: g.homeScore, points: points.away,
      shots: g.awayShots, hits: g.awayHits, faceoffsWon: g.awayFaceoffsWon, faceoffsLost: g.homeFaceoffsWon,
      penaltyMinutes: g.awayPenaltyMinutes, powerPlayGoals: g.awayPowerPlayGoals, powerPlays: g.awayPowerPlays,
      powerPlayGoalsAgainst: g.homePowerPlayGoals, shortHanded: g.homePowerPlays,
    });
  }

  const names = new Map((await db.select().from(players)).map((p) => [p.id, `${p.firstName} ${p.lastName}`]));

  return [...byPlayer]
    .map(([playerId, list]) => ({ playerId, name: names.get(playerId) ?? "?", ...playerStats(list) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export interface TrophyTable {
  /** Players with at least one trophy, the most golds first. */
  players: { playerId: number; name: string; gold: number; silver: number; bronze: number; topScorer: number }[];
  /** The trophies of each official tournament that has them, newest first. */
  tournaments: {
    tournamentId: number;
    name: string;
    startDate: string;
    gold: string | null;
    silver: string | null;
    bronze: string | null;
    topScorers: string[];
  }[];
}

/** The medals and the goal scoring titles of the official tournaments. */
export async function getTrophies(context: ServiceContext): Promise<TrophyTable> {
  require(context, "stats:view");
  const { db } = context;

  const names = new Map((await db.select().from(players)).map((p) => [p.id, `${p.firstName} ${p.lastName}`]));
  const rows = await db
    .select({ trophy: tournamentTrophies, tournament: tournaments })
    .from(tournamentTrophies)
    .innerJoin(tournaments, eq(tournaments.id, tournamentTrophies.tournamentId))
    .where(eq(tournaments.official, true))
    .orderBy(sql`${tournaments.startDate} desc`, sql`${tournaments.id} desc`);
  const scorers = await db.select().from(tournamentTopScorers);

  const counts = new Map<number, { gold: number; silver: number; bronze: number; topScorer: number }>();
  const count = (playerId: number | null, kind: "gold" | "silver" | "bronze" | "topScorer") => {
    if (playerId === null) return;
    if (!counts.has(playerId)) counts.set(playerId, { gold: 0, silver: 0, bronze: 0, topScorer: 0 });
    counts.get(playerId)![kind] += 1;
  };

  const perTournament = rows.map(({ trophy, tournament }) => {
    const topScorers = scorers.filter((s) => s.tournamentId === tournament.id).map((s) => s.playerId);
    count(trophy.goldPlayerId, "gold");
    count(trophy.silverPlayerId, "silver");
    count(trophy.bronzePlayerId, "bronze");
    topScorers.forEach((id) => count(id, "topScorer"));
    const name = (id: number | null) => (id === null ? null : (names.get(id) ?? "?"));
    return {
      tournamentId: tournament.id,
      name: tournament.name,
      startDate: tournament.startDate,
      gold: name(trophy.goldPlayerId),
      silver: name(trophy.silverPlayerId),
      bronze: name(trophy.bronzePlayerId),
      topScorers: topScorers.map((id) => names.get(id) ?? "?"),
    };
  });

  return {
    players: [...counts]
      .map(([playerId, c]) => ({ playerId, name: names.get(playerId) ?? "?", ...c }))
      .sort((a, b) => b.gold - a.gold || b.silver - a.silver || b.bronze - a.bronze || b.topScorer - a.topScorer || a.name.localeCompare(b.name)),
    tournaments: perTournament,
  };
}

export interface TeamSummary {
  id: number;
  city: string;
  name: string;
  initials: string;
  /** How many times a player has picked the team in an official tournament. */
  picks: number;
}

export async function listTeams(context: ServiceContext): Promise<TeamSummary[]> {
  require(context, "team:view");
  const { db } = context;

  const rows = await db.select().from(teams).orderBy(asc(teams.city), asc(teams.name));
  const picks = await db
    .select({ teamId: tournamentEntries.teamId, n: sql<number>`count(*)::int` })
    .from(tournamentEntries)
    .innerJoin(tournaments, eq(tournaments.id, tournamentEntries.tournamentId))
    .where(eq(tournaments.official, true))
    .groupBy(tournamentEntries.teamId);

  return rows.map((t) => ({ id: t.id, city: t.city, name: t.name, initials: t.initials, picks: picks.find((p) => p.teamId === t.id)?.n ?? 0 }));
}

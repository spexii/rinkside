import { and, asc, eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import { players, tournamentEntries, tournamentResults, tournaments } from "@/db/schema";
import { entrySeeds, rankEntries, tournamentsBefore, type RankedTournament, type RankingConfig, type RankingRow } from "@/domain/ranking/allTimeRanking";
import { readSettings } from "@/settings/settings";
import { require, type ServiceContext } from "./context";

/** The ranking weights and the compensation points of the site settings. */
export async function rankingConfig(db: Database): Promise<RankingConfig> {
  const { rankingWeights, compensationPoints } = await readSettings(db);
  return { weights: rankingWeights, compensationPoints };
}

/** The closed official tournaments with the ranking points they gave, the input of the all-time ranking. */
async function rankedTournaments(db: Database): Promise<RankedTournament[]> {
  const rows = await db
    .select({
      id: tournaments.id,
      startDate: tournaments.startDate,
      playerId: tournamentResults.playerId,
      points: tournamentResults.points,
    })
    .from(tournaments)
    .innerJoin(tournamentResults, eq(tournamentResults.tournamentId, tournaments.id))
    .where(and(eq(tournaments.closed, true), eq(tournaments.official, true)));

  const byId = new Map<number, RankedTournament & { results: { entry: number; points: number }[] }>();
  for (const row of rows) {
    if (!byId.has(row.id)) byId.set(row.id, { id: row.id, startDate: new Date(`${row.startDate}T00:00:00Z`), results: [] });
    byId.get(row.id)!.results.push({ entry: row.playerId, points: row.points });
  }
  return [...byId.values()];
}

export interface RankingEntry extends RankingRow {
  name: string;
  /** Places gained since the previous tournament (positive is up), null when the player was not ranked then. */
  change: number | null;
}

export interface RankingView {
  rows: RankingEntry[];
  /** The tournaments the ranking is made from, newest first, with the weight of each. */
  window: { id: number; name: string; weight: number }[];
}

/**
 * The all-time ranking: the points of the last official tournaments, the newest counting most (see the ranking
 * settings). Only players with points in the window are listed. The change is against the ranking before the newest
 * tournament.
 */
export async function getRanking(context: ServiceContext): Promise<RankingView> {
  require(context, "ranking:view");
  const { db } = context;

  const config = await rankingConfig(db);
  const all = await rankedTournaments(db);
  const current = rankEntries(all, { config });

  const newest = [...all].sort((a, b) => b.startDate.getTime() - a.startDate.getTime() || b.id - a.id)[0];
  const before = newest ? rankEntries(tournamentsBefore(all, newest), { config }) : [];
  const beforeRank = new Map(before.filter((r) => r.totalPoints > 0).map((r) => [r.id, r.rank]));

  const names = new Map((await db.select().from(players)).map((p) => [p.id, `${p.firstName} ${p.lastName}`]));
  const listed = current.filter((row) => row.totalPoints > 0);
  const rows = listed.map((row) => ({
    ...row,
    name: names.get(row.id) ?? "?",
    change: beforeRank.has(row.id) ? beforeRank.get(row.id)! - row.rank : null,
  }));

  const windowTournaments = [...all]
    .sort((a, b) => b.startDate.getTime() - a.startDate.getTime() || b.id - a.id)
    .slice(0, config.weights.length);
  const tournamentNames = new Map((await db.select({ id: tournaments.id, name: tournaments.name }).from(tournaments)).map((t) => [t.id, t.name]));

  return {
    rows,
    window: windowTournaments.map((t, i) => ({ id: t.id, name: tournamentNames.get(t.id) ?? "?", weight: config.weights[i] })),
  };
}

/** The place of every ranked player, for the player pages. */
export async function rankByPlayer(db: Database): Promise<Map<number, number>> {
  const ranking = rankEntries(await rankedTournaments(db), { config: await rankingConfig(db) });
  return new Map(ranking.filter((r) => r.totalPoints > 0).map((r) => [r.id, r.rank]));
}

/**
 * The seed of every entry of a tournament: the place in the all-time ranking as it was before the tournament started
 * (by start date, then id), and the entries that were not ranked after them in the order they joined. 1 is the best.
 * It is the last tie-break of the standings and the playoffs.
 */
export async function seedsFor(db: Database, tournamentId: number, startDate: string): Promise<Map<number, number>> {
  const registered = (
    await db
      .select({ playerId: tournamentEntries.playerId })
      .from(tournamentEntries)
      .where(eq(tournamentEntries.tournamentId, tournamentId))
      .orderBy(asc(tournamentEntries.id))
  ).map((e) => e.playerId);
  const before = tournamentsBefore(await rankedTournaments(db), { id: tournamentId, startDate: new Date(`${startDate}T00:00:00Z`) });
  return entrySeeds(rankEntries(before, { config: await rankingConfig(db), include: registered }), registered);
}

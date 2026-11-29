import { and, asc, desc, eq, lt, or, sql } from "drizzle-orm";
import { games, tournamentEntries, tournamentResults, tournaments } from "@/db/schema";
import { DEFAULT_LOTTERY_CONFIG, pickOrder } from "@/domain/lottery";
import { readSettings } from "@/settings/settings";
import { secureRng, type Rng } from "@/domain/random";
import { repeatCycles, planRoundRobin } from "@/domain/schedule";
import { require, type ServiceContext } from "./context";
import { InUse, InvalidInput } from "./errors";
import { rankByPlayer } from "./rankings";

async function openTournament(tx: Pick<ServiceContext["db"], "select">, id: number) {
  const [t] = await tx.select().from(tournaments).where(eq(tournaments.id, id)).for("update");
  if (!t) throw new InvalidInput("No such tournament.");
  if (t.closed) throw new InUse("The tournament is closed.");
  return t;
}

/**
 * Makes the regular season games: everybody plays everybody in their division, as many times as the tournament says.
 * The better the all-time ranking of a player, the more evenly the home games are shared with players of their level.
 * Disqualified entries are left out. The games are saved in the order they are played, and take the teams of the
 * entries. Returns the number of games made.
 *
 * It refuses when there are games already (clear the schedule first) or when somebody is not in a division.
 */
export async function generateSchedule(context: ServiceContext, tournamentId: number, rng: Rng = secureRng()): Promise<number> {
  require(context, "tournament:schedule");
  const ranks = await rankByPlayer(context.db);

  return context.db.transaction(async (tx) => {
    const t = await openTournament(tx, tournamentId);
    const [existing] = await tx
      .select({ id: games.id })
      .from(games)
      .where(and(eq(games.tournamentId, tournamentId), eq(games.gameType, 0)))
      .limit(1);
    if (existing) throw new InUse("The tournament already has regular season games. Clear the schedule first.");

    const entries = (await tx.select().from(tournamentEntries).where(eq(tournamentEntries.tournamentId, tournamentId)).orderBy(asc(tournamentEntries.id))).filter(
      (e) => !e.disqualified,
    );
    if (entries.length < 2) throw new InvalidInput("There must be at least two entries.");
    if (entries.some((e) => e.division < 1)) throw new InvalidInput("Everybody has to be in a division first.");

    const rows: (typeof games.$inferInsert)[] = [];
    for (let division = 1; division <= t.divisions; division++) {
      const members = entries.filter((e) => e.division === division);
      if (members.length === 0) continue;
      if (members.length < 2) throw new InvalidInput(`Division ${division} has only one player.`);
      // Best ranked first; the unranked last, in the order they joined (the entries are already in that order)
      const ordered = [...members].sort((a, b) => (ranks.get(a.playerId) ?? Infinity) - (ranks.get(b.playerId) ?? Infinity));
      const teamOf = new Map(members.map((e) => [e.playerId, e.teamId]));
      const plan = planRoundRobin(
        ordered.map((e) => e.playerId),
        rng,
      );
      for (const g of repeatCycles(plan.games, t.gameCycles)) {
        rows.push({
          tournamentId,
          division,
          gameType: 0,
          cycle: g.cycle,
          homePlayerId: g.home,
          awayPlayerId: g.away,
          homeTeamId: teamOf.get(g.home) ?? null,
          awayTeamId: teamOf.get(g.away) ?? null,
        });
      }
    }
    if (rows.length === 0) throw new InvalidInput("There are no games to make.");
    // One insert keeps the order of the games in the ids
    await tx.insert(games).values(rows);
    return rows.length;
  });
}

/** Deletes the regular season games, if none of them has been played. Returns how many were deleted. */
export async function clearSchedule(context: ServiceContext, tournamentId: number): Promise<number> {
  require(context, "tournament:schedule");
  return context.db.transaction(async (tx) => {
    await openTournament(tx, tournamentId);
    const [played] = await tx
      .select({ id: games.id })
      .from(games)
      .where(and(eq(games.tournamentId, tournamentId), eq(games.gameType, 0), or(eq(games.closed, true), sql`${games.homeScore} + ${games.awayScore} > 0`)))
      .limit(1);
    if (played) throw new InUse("Some games have been played, so the schedule cannot be cleared.");
    const rows = await tx
      .delete(games)
      .where(and(eq(games.tournamentId, tournamentId), eq(games.gameType, 0)))
      .returning({ id: games.id });
    return rows.length;
  });
}

/**
 * Draws the order the entries pick their teams in, and saves it as 1, 2, 3 ... (`pickOrder` of the entries). The winner
 * of the previous official tournament picks first when playing. The rest are drawn by their all-time ranking, and the
 * players with no ranking yet go last in the order they joined. Can be done again until the tournament is closed.
 * Returns the player ids in the pick order.
 */
export async function drawPickOrder(context: ServiceContext, tournamentId: number, rng: Rng = secureRng()): Promise<number[]> {
  require(context, "tournament:lottery");
  const ranks = await rankByPlayer(context.db);
  const lottery = { ...DEFAULT_LOTTERY_CONFIG, weights: (await readSettings(context.db)).lotteryWeights };

  return context.db.transaction(async (tx) => {
    const t = await openTournament(tx, tournamentId);
    const entries = await tx.select().from(tournamentEntries).where(eq(tournamentEntries.tournamentId, tournamentId)).orderBy(asc(tournamentEntries.id));
    if (entries.length < 2) throw new InvalidInput("There must be at least two entries.");

    const [previous] = await tx
      .select({ id: tournaments.id })
      .from(tournaments)
      .where(
        and(
          eq(tournaments.official, true),
          eq(tournaments.closed, true),
          or(lt(tournaments.startDate, t.startDate), and(eq(tournaments.startDate, t.startDate), lt(tournaments.id, t.id))),
        ),
      )
      .orderBy(desc(tournaments.startDate), desc(tournaments.id))
      .limit(1);
    let lastWinner: number | null = null;
    if (previous) {
      const [winner] = await tx
        .select({ playerId: tournamentResults.playerId })
        .from(tournamentResults)
        .where(and(eq(tournamentResults.tournamentId, previous.id), eq(tournamentResults.rank, 1), eq(tournamentResults.compensation, false)));
      if (winner && entries.some((e) => e.playerId === winner.playerId)) lastWinner = winner.playerId;
    }

    const others = entries.filter((e) => e.playerId !== lastWinner);
    const ranked = others.filter((e) => ranks.has(e.playerId)).sort((a, b) => ranks.get(a.playerId)! - ranks.get(b.playerId)!);
    const unranked = others.filter((e) => !ranks.has(e.playerId));
    const order = pickOrder({ ranked: ranked.map((e) => e.playerId), unranked: unranked.map((e) => e.playerId), lastWinner, config: lottery }, rng);

    for (const [index, playerId] of order.entries()) {
      await tx
        .update(tournamentEntries)
        .set({ pickOrder: index + 1 })
        .where(and(eq(tournamentEntries.tournamentId, tournamentId), eq(tournamentEntries.playerId, playerId)));
    }
    return order;
  });
}

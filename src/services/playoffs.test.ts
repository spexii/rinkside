import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDatabase } from "@/db/testDatabase";
import { games, players, tournamentResults, tournamentTopScorers, tournamentTrophies, tournaments, tournamentEntries } from "@/db/schema";
import { GameType } from "@/domain/playoffs";
import { seededRng } from "@/domain/random";
import { WinType } from "@/domain/scoring/points";
import { Forbidden } from "@/policy/policy";
import type { ServiceContext } from "./context";
import { InUse, InvalidInput } from "./errors";
import { restoreGame, saveResult, voidGame } from "./games";
import { closeTournament, planPlayoffs, previewClosing, reopenTournament } from "./playoffs";
import { getRanking } from "./rankings";
import { generateSchedule } from "./schedule";
import { getTournament } from "./tournaments";
import { addEntry, createTournament } from "./tournamentAdmin";

const adminUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!adminUrl)("playoffs and closing a tournament", () => {
  let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
  let ids: number[];
  const as = (role: "user" | "moderator" | "admin" | null): ServiceContext => ({
    db: testDb.db,
    actor: role ? { id: "u", role } : null,
    settings: { readAccess: "members" },
  });
  const mod = () => as("moderator");

  /** Plays every open game of the type, the home player winning 2-1. */
  async function playAll(tournamentId: number, type: GameType) {
    const open = await testDb.db.select().from(games).where(eq(games.tournamentId, tournamentId));
    for (const g of open.filter((x) => x.gameType === type && !x.closed)) {
      await saveResult(mod(), g.id, { homeScore: 2, awayScore: 1, winType: WinType.Regulation, closed: true });
    }
  }

  beforeAll(async () => {
    testDb = await createTestDatabase(adminUrl!);
    ids = (
      await testDb.db
        .insert(players)
        .values(Array.from({ length: 5 }, (_, i) => ({ firstName: `P${i}`, lastName: "X" })))
        .returning()
    ).map((p) => p.id);
  });
  afterAll(async () => {
    await testDb.drop();
  });

  async function start(who: number[], extra = {}) {
    const id = await createTournament(mod(), {
      name: "Cup", place: "Home", console: "PS5", game: "NHL", startDate: "2026-06-01",
      format: "single_division", qualifyingAmount: 4, bestOf: { semifinals: 1, bronzeGame: 1, final: 1 }, ...extra,
    });
    for (const p of who) await addEntry(mod(), id, { playerId: p, division: 1 });
    await generateSchedule(mod(), id, seededRng(1));
    return id;
  }

  it("will not make playoffs or close before the games are played, or for the wrong people", async () => {
    const id = await start(ids.slice(0, 4));
    await expect(planPlayoffs(mod(), id)).rejects.toThrow("still to be played");
    await expect(previewClosing(mod(), id)).rejects.toBeInstanceOf(InvalidInput);
    await expect(planPlayoffs(as("user"), id)).rejects.toBeInstanceOf(Forbidden);
    await expect(closeTournament(as("user"), id)).rejects.toBeInstanceOf(Forbidden);
    const manual = await createTournament(mod(), { name: "M", place: "H", console: "PS5", game: "NHL", startDate: "2026-06-02" });
    await expect(planPlayoffs(mod(), manual)).rejects.toThrow("by hand");
  });

  it("runs a tournament from the schedule to the closing, with compensation for a player who missed it", async () => {
    // An earlier tournament, where the fifth player played too
    const [before] = await testDb.db.insert(tournaments).values({ name: "Before", place: "H", console: "PS5", game: "NHL", startDate: "2026-01-01", closed: true }).returning();
    await testDb.db.insert(tournamentEntries).values(ids.map((playerId) => ({ tournamentId: before.id, playerId, division: 1 })));
    await testDb.db.insert(tournamentResults).values(ids.map((playerId, i) => ({ tournamentId: before.id, playerId, rank: i + 1, points: 1200 - 40 * i })));

    const id = await start(ids.slice(0, 4));
    await playAll(id, GameType.RegularSeason);

    expect(await planPlayoffs(mod(), id)).toEqual({ status: "created", created: 2 });
    expect((await testDb.db.select().from(games).where(eq(games.gameType, GameType.Semifinal))).length).toBe(2);
    expect(await planPlayoffs(mod(), id)).toEqual({ status: "waiting", created: 0 });
    await expect(previewClosing(mod(), id)).rejects.toThrow("not decided");

    await playAll(id, GameType.Semifinal);
    expect(await planPlayoffs(mod(), id)).toEqual({ status: "created", created: 2 });
    await expect(previewClosing(mod(), id)).rejects.toThrow("not decided");
    await playAll(id, GameType.Final);
    await playAll(id, GameType.BronzeGame);
    expect((await planPlayoffs(mod(), id)).status).toBe("finished");

    const proposal = await previewClosing(mod(), id);
    expect(proposal.rows.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5]);
    expect(proposal.rows.slice(0, 4).every((r) => !r.compensation)).toBe(true);
    // The fifth player did not play but was in the last tournament: compensation points
    const missed = proposal.rows[4];
    expect(missed).toMatchObject({ playerId: ids[4], compensation: true, points: 600 });
    expect(proposal.rows[0].points).toBe(1200);
    expect(proposal.gold).toBe(proposal.rows[0].playerId);
    expect(proposal.topScorers.length).toBeGreaterThan(0);

    await closeTournament(mod(), id);
    const saved = await testDb.db.select().from(tournamentResults).where(eq(tournamentResults.tournamentId, id));
    expect(saved).toHaveLength(5);
    const [t] = await testDb.db.select().from(tournaments).where(eq(tournaments.id, id));
    expect(t.closed).toBe(true);
    expect(t.endDate).not.toBeNull();
    expect((await testDb.db.select().from(tournamentTrophies).where(eq(tournamentTrophies.tournamentId, id)))[0].goldPlayerId).toBe(proposal.gold);
    expect((await testDb.db.select().from(tournamentTopScorers).where(eq(tournamentTopScorers.tournamentId, id))).length).toBe(proposal.topScorers.length);
    expect((await getRanking(as("user"))).rows.length).toBeGreaterThan(0);

    // Once closed it is frozen, and only an admin opens it again
    await expect(closeTournament(mod(), id)).rejects.toBeInstanceOf(InUse);
    await expect(planPlayoffs(mod(), id)).rejects.toBeInstanceOf(InUse);
    await expect(reopenTournament(mod(), id)).rejects.toBeInstanceOf(Forbidden);
    expect(await reopenTournament(as("admin"), id)).toBe(true);
    expect(await testDb.db.select().from(tournamentResults).where(eq(tournamentResults.tournamentId, id))).toHaveLength(0);
    expect(await testDb.db.select().from(tournamentTrophies).where(eq(tournamentTrophies.tournamentId, id))).toHaveLength(0);
    await expect(reopenTournament(as("admin"), id)).rejects.toBeInstanceOf(InvalidInput);
    await closeTournament(mod(), id);
  });

  it("needs a bronze game to be played when it has a series length", async () => {
    const id = await start(ids.slice(0, 4));
    await playAll(id, GameType.RegularSeason);
    await planPlayoffs(mod(), id);
    await playAll(id, GameType.Semifinal);
    await planPlayoffs(mod(), id);
    await playAll(id, GameType.Final);
    await expect(previewClosing(mod(), id)).rejects.toThrow("bronze");
  });

  it("closes without a bronze game: the games between the losers decide, a moderator may choose another", async () => {
    const id = await start(ids.slice(0, 4), { bestOf: { semifinals: 1, final: 1 } });
    await playAll(id, GameType.RegularSeason);
    await planPlayoffs(mod(), id);
    await playAll(id, GameType.Semifinal);
    await planPlayoffs(mod(), id);
    await playAll(id, GameType.Final);

    const proposal = await previewClosing(mod(), id);
    const choice = proposal.bronzeChoice!;
    expect(choice.candidates).toHaveLength(2);
    expect(choice.suggested).not.toBeNull();
    expect(choice.how).toMatchObject({ type: "mutual-games", games: 1 });
    expect(proposal.rows.slice(0, 4).map((r) => r.rank)).toEqual([1, 2, 3, 4]);
    expect(proposal.rows[2].playerId).toBe(choice.suggested);
    expect(proposal.rows[2].info).toContain("Bronze game not played: decided by the game between them");
    expect(proposal.bronze).toBe(choice.suggested);

    // Somebody who is not one of the two cannot be chosen
    const outsider = proposal.rows[0].playerId;
    await expect(previewClosing(mod(), id, { bronzeWinner: outsider })).rejects.toThrow("losers of the semifinals");

    // The other one by choice, with the reason saved
    const other = choice.candidates.find((c) => c.playerId !== choice.suggested)!.playerId;
    await closeTournament(mod(), id, { bronzeWinner: other, note: "The suggested player had left" });
    const saved = await testDb.db.select().from(tournamentResults).where(eq(tournamentResults.tournamentId, id));
    expect(saved.find((r) => r.rank === 3)).toMatchObject({ playerId: other });
    expect(saved.find((r) => r.rank === 3)!.info).toBe("Bronze game not played: chosen by a moderator. The suggested player had left");
    expect(saved.find((r) => r.rank === 4)!.info).toContain("chosen by a moderator");
  });

  it("keeps a bronze game that could not be played for history: marked as not played, it counts as no game", async () => {
    const id = await start(ids.slice(0, 4));
    await playAll(id, GameType.RegularSeason);
    await planPlayoffs(mod(), id);
    await playAll(id, GameType.Semifinal);
    await planPlayoffs(mod(), id);
    await playAll(id, GameType.Final);
    const all = await testDb.db.select().from(games).where(eq(games.tournamentId, id));
    const bronze = all.find((g) => g.gameType === GameType.BronzeGame)!;
    const final = all.find((g) => g.gameType === GameType.Final)!;
    await expect(previewClosing(mod(), id)).rejects.toThrow("bronze");

    // Only a moderator, only with a reason, only the bronze game and only before it has a result
    await expect(voidGame(as("user"), bronze.id, "No time")).rejects.toBeInstanceOf(Forbidden);
    await expect(voidGame(mod(), bronze.id, "  ")).rejects.toThrow("reason");
    await expect(voidGame(mod(), final.id, "No time")).rejects.toThrow("bronze game");
    expect(await voidGame(mod(), 999999, "No time")).toBe(false);

    expect(await voidGame(mod(), bronze.id, "One of the players had to leave")).toBe(true);
    const view = await getTournament(mod(), id);
    expect(view!.voidedGames).toEqual([expect.objectContaining({ id: bronze.id, reason: "One of the players had to leave" })]);
    expect(view!.playoffRounds.some((r) => r.gameType === GameType.BronzeGame)).toBe(false);

    // The planner does not make another one, and closing goes by the rules for the places 3 and 4
    expect((await planPlayoffs(mod(), id)).status).toBe("finished");
    expect((await testDb.db.select().from(games).where(eq(games.tournamentId, id))).filter((g) => g.gameType === GameType.BronzeGame)).toHaveLength(1);
    const proposal = await previewClosing(mod(), id);
    expect(proposal.bronzeChoice).not.toBeNull();
    expect(proposal.rows[2].info).toContain("game not played: One of the players had to leave");
    await closeTournament(mod(), id);
    const saved = await testDb.db.select().from(tournamentResults).where(eq(tournamentResults.tournamentId, id));
    expect(saved.find((r) => r.rank === 4)!.info).toContain("One of the players had to leave");
    // The game is still there
    expect((await testDb.db.select().from(games).where(eq(games.id, bronze.id)))[0].voided).toBe(true);

    // Reopened, it can be restored and then it is wanted again
    await reopenTournament(as("admin"), id);
    expect(await restoreGame(mod(), bronze.id)).toBe(true);
    await expect(previewClosing(mod(), id)).rejects.toThrow("bronze");
  });
});

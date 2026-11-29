import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDatabase } from "@/db/testDatabase";
import { games, players, tournaments } from "@/db/schema";
import { GameType } from "@/domain/playoffs/gameType";
import { WinType } from "@/domain/scoring/points";
import { Forbidden } from "@/policy/policy";
import type { ServiceContext } from "./context";
import { InUse, InvalidInput } from "./errors";
import { createGame, deleteGame, listGames, reopenGame, saveResult } from "./games";
import { addEntry, createTournament } from "./tournamentAdmin";

const adminUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!adminUrl)("games and their results", () => {
  let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
  let a: number, b: number, outsider: number, tid: number;
  const as = (role: "user" | "moderator" | "admin" | null): ServiceContext => ({
    db: testDb.db,
    actor: role ? { id: "u", role } : null,
    settings: { readAccess: "members" },
  });
  const mod = () => as("moderator");
  const win = { homeScore: 3, awayScore: 1, winType: WinType.Regulation, closed: true };

  beforeAll(async () => {
    testDb = await createTestDatabase(adminUrl!);
    [{ id: a }, { id: b }, { id: outsider }] = await testDb.db
      .insert(players)
      .values([{ firstName: "A", lastName: "A" }, { firstName: "B", lastName: "B" }, { firstName: "C", lastName: "C" }])
      .returning();
    tid = await createTournament(mod(), { name: "Cup", place: "Home", console: "PS5", game: "NHL", startDate: "2026-05-01", divisions: 2 });
    await addEntry(mod(), tid, { playerId: a, division: 1 });
    await addEntry(mod(), tid, { playerId: b, division: 1 });
  });
  afterAll(async () => {
    await testDb.drop();
  });

  it("adds a game by hand, only between entries", async () => {
    const id = await createGame(mod(), tid, { gameType: GameType.Semifinal, homePlayerId: a, awayPlayerId: b });
    const [g] = await testDb.db.select().from(games).where(eq(games.id, id));
    expect(g).toMatchObject({ gameType: 3, division: 0, closed: false });
    await expect(createGame(mod(), tid, { gameType: GameType.Final, homePlayerId: a, awayPlayerId: a })).rejects.toBeInstanceOf(InvalidInput);
    await expect(createGame(mod(), tid, { gameType: GameType.Final, homePlayerId: a, awayPlayerId: outsider })).rejects.toBeInstanceOf(InvalidInput);
    await expect(createGame(mod(), tid, { gameType: GameType.RegularSeason, division: 3, homePlayerId: a, awayPlayerId: b })).rejects.toBeInstanceOf(InvalidInput);
    await expect(createGame(mod(), tid, { gameType: 42 as GameType, homePlayerId: a, awayPlayerId: b })).rejects.toBeInstanceOf(InvalidInput);
    await expect(createGame(as("user"), tid, { gameType: GameType.Final, homePlayerId: a, awayPlayerId: b })).rejects.toBeInstanceOf(Forbidden);
  });

  it("saves, closes, and lists a result", async () => {
    const id = await createGame(mod(), tid, { gameType: GameType.RegularSeason, division: 1, homePlayerId: a, awayPlayerId: b });
    expect(await saveResult(mod(), id, { ...win, home: { shots: 30 }, away: { shots: 20 }, playedOn: "2026-05-02" })).toBe(true);
    const [g] = await testDb.db.select().from(games).where(eq(games.id, id));
    expect(g).toMatchObject({ homeScore: 3, awayScore: 1, closed: true, homeShots: 30, awayShots: 20, homeHits: null, playedOn: "2026-05-02" });
    const listed = (await listGames(mod(), tid)).find((x) => x.id === id)!;
    expect(listed).toMatchObject({ home: { name: "A A" }, away: { name: "B B" }, closed: true });
    expect(await saveResult(mod(), 999999, win)).toBe(false);
  });

  it("lists the stats of each side, null where they were not entered", async () => {
    const id = await createGame(mod(), tid, { gameType: GameType.Final, homePlayerId: a, awayPlayerId: b });
    await saveResult(mod(), id, { ...win, home: { shots: 31, powerPlayGoals: 1 }, away: { hits: 12 } });
    const listed = (await listGames(mod(), tid)).find((x) => x.id === id)!;
    expect(listed.homeStats).toEqual({ shots: 31, hits: null, faceoffsWon: null, penaltyMinutes: null, powerPlayGoals: 1, powerPlays: null });
    expect(listed.awayStats).toMatchObject({ shots: null, hits: 12 });
  });

  it("refuses draws, one-goal rules and bad numbers", async () => {
    const id = await createGame(mod(), tid, { gameType: GameType.Final, homePlayerId: a, awayPlayerId: b });
    const bad = [
      { ...win, homeScore: 2, awayScore: 2 },
      { ...win, winType: WinType.Overtime },
      { ...win, winType: WinType.Shootout, homeScore: 5, awayScore: 3 },
      { ...win, homeScore: -1 },
      { ...win, awayScore: 1.5 },
      { ...win, winType: 9 as WinType },
      { ...win, closed: false, winType: WinType.Walkover },
      { ...win, playedOn: "2026-13-01" },
      { ...win, home: { shots: -2 } },
    ];
    for (const r of bad) await expect(saveResult(mod(), id, r)).rejects.toBeInstanceOf(InvalidInput);
    // An open game may be saved level, a one-goal overtime win and a walkover are fine
    await expect(saveResult(mod(), id, { ...win, closed: false, homeScore: 1, awayScore: 1 })).resolves.toBe(true);
    await expect(saveResult(mod(), id, { ...win, homeScore: 2, awayScore: 1, winType: WinType.Overtime })).resolves.toBe(true);
    await expect(saveResult(mod(), id, { homeScore: 0, awayScore: 0, winType: WinType.Walkover, closed: true })).resolves.toBe(true);
  });

  it("reopens and deletes with care", async () => {
    const id = await createGame(mod(), tid, { gameType: GameType.BronzeGame, homePlayerId: a, awayPlayerId: b });
    await saveResult(mod(), id, win);
    await expect(deleteGame(mod(), id)).rejects.toBeInstanceOf(InUse);
    expect(await reopenGame(mod(), id)).toBe(true);
    expect(await deleteGame(mod(), id)).toBe(true);
    expect(await deleteGame(mod(), id)).toBe(false);
    await expect(deleteGame(as(null), id)).rejects.toBeInstanceOf(Forbidden);
  });

  it("freezes the games of a closed tournament", async () => {
    const id = await createGame(mod(), tid, { gameType: GameType.Quarterfinal, homePlayerId: a, awayPlayerId: b });
    await testDb.db.update(tournaments).set({ closed: true }).where(eq(tournaments.id, tid));
    await expect(saveResult(mod(), id, win)).rejects.toBeInstanceOf(InUse);
    await expect(reopenGame(mod(), id)).rejects.toBeInstanceOf(InUse);
    await expect(createGame(mod(), tid, { gameType: GameType.Final, homePlayerId: a, awayPlayerId: b })).rejects.toBeInstanceOf(InUse);
    await testDb.db.update(tournaments).set({ closed: false }).where(eq(tournaments.id, tid));
  });
});

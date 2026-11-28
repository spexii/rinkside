import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase } from "@/db/testDatabase";
import { games, players, teams, tournamentEntries, tournamentResults, tournaments } from "@/db/schema";
import { Forbidden } from "@/policy/policy";
import type { ServiceContext } from "./context";
import { getPlayer, listPlayers } from "./players";
import { getRanking } from "./rankings";

/** Needs a PostgreSQL server: set TEST_DATABASE_URL (see database.test.ts). Skipped without it. */
const adminUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!adminUrl)("players and the ranking", () => {
  let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
  let a: number, b: number, c: number;

  const context = (actor: ServiceContext["actor"] = { id: "u", role: "user" }, readAccess: "members" | "public" = "members"): ServiceContext => ({
    db: testDb.db,
    actor,
    settings: { readAccess },
  });

  beforeAll(async () => {
    testDb = await createTestDatabase(adminUrl!);
    const { db } = testDb;
    [{ id: a }, { id: b }, { id: c }] = await db
      .insert(players)
      .values([
        { firstName: "Ann", lastName: "Alpha", nicknames: "Annie" },
        { firstName: "Bea", lastName: "Beta" },
        { firstName: "Cy", lastName: "Gamma" },
      ])
      .returning();
    const [team] = await db.insert(teams).values({ city: "Boston", name: "Bruins", initials: "BOS" }).returning();

    const make = async (name: string, startDate: string, official: boolean, results: [number, number, number, boolean?][]) => {
      const [t] = await db
        .insert(tournaments)
        .values({ name, place: "Home", console: "PS5", game: "NHL", startDate, closed: true, official })
        .returning();
      await db.insert(tournamentResults).values(
        results.map(([playerId, rank, points, compensation]) => ({ tournamentId: t.id, playerId, rank, points, compensation: compensation ?? false })),
      );
      return t.id;
    };
    const t1 = await make("Cup 1", "2025-01-01", true, [[a, 1, 1200], [b, 2, 1160]]);
    await make("Cup 2", "2025-06-01", true, [[b, 1, 1200], [a, 2, 1160]]);
    await make("Cup 3", "2026-01-01", true, [[a, 1, 1200], [b, 2, 1160], [c, 3, 600, true]]);
    // An unofficial tournament does not count in the ranking
    await make("Fun Cup", "2026-02-01", false, [[c, 1, 1200]]);

    await db.insert(tournamentEntries).values([
      { tournamentId: t1, playerId: a, division: 1, teamId: team.id },
      { tournamentId: t1, playerId: b, division: 1 },
    ]);
    const game = (home: number, away: number, homeScore: number, awayScore: number, extra = {}) => ({
      tournamentId: t1, division: 1, gameType: 0, homePlayerId: home, awayPlayerId: away, homeScore, awayScore, closed: true, ...extra,
    });
    await db.insert(games).values([
      game(a, b, 3, 1),
      game(b, a, 2, 1, { winType: 2 }),
      game(a, b, 5, 0, { winType: 4 }), // a walkover: not counted
      game(a, b, 2, 3, { voided: true }), // voided: not counted
      game(a, b, 4, 4, { closed: false }), // not played
    ]);
  });

  afterAll(async () => {
    await testDb?.drop();
  });

  it("ranks by the weighted points of the last official tournaments, and shows the change", async () => {
    const view = await getRanking(context());

    // Ann 1200 + 1160 * .75 + 1200 * .5 = 2670, Bea 1160 + 1200 * .75 + 1160 * .5 = 2640, Cy 600 (compensation)
    expect(view.rows.map((r) => [r.name, r.rank, Math.round(r.totalPoints)])).toEqual([
      ["Ann Alpha", 1, 2670],
      ["Bea Beta", 2, 2640],
      ["Cy Gamma", 3, 600],
    ]);
    // Before the newest cup Bea led: 2070 against 2060
    expect(view.rows.map((r) => r.change)).toEqual([1, -1, null]);
    expect(view.window.map((w) => [w.name, w.weight])).toEqual([["Cup 3", 1], ["Cup 2", 0.75], ["Cup 1", 0.5]]);
  });

  it("lists the players with their titles, tournaments and place in the ranking", async () => {
    const list = await listPlayers(context());

    expect(list.map((p) => p.name)).toEqual(["Ann Alpha", "Bea Beta", "Cy Gamma"]);
    expect(list[0]).toMatchObject({ nicknames: "Annie", titles: 2, tournaments: 1, rank: 1 });
    // Cy's win of the unofficial cup is not a title, and the compensation is not a tournament played
    expect(list[2]).toMatchObject({ titles: 0, tournaments: 0, rank: 3 });
  });

  it("shows the history of a player and the record of the games that count", async () => {
    const ann = await getPlayer(context(), a);

    expect(ann!.history.map((h) => [h.tournament, h.rank, h.points])).toEqual([["Cup 3", 1, 1200], ["Cup 2", 2, 1160], ["Cup 1", 1, 1200]]);
    expect(ann!.history[2].team).toBe("BOS");
    expect(ann!.record).toEqual({ games: 2, wins: 1, overtimeWins: 0, overtimeLosses: 1, losses: 0, goalsFor: 4, goalsAgainst: 3 });
    expect(ann!.rank).toBe(1);
  });

  it("gives null for an unknown player, and asks a member site for a sign-in", async () => {
    expect(await getPlayer(context(), 99999)).toBeNull();
    await expect(listPlayers(context(null))).rejects.toThrow(Forbidden);
    await expect(getRanking(context(null))).rejects.toThrow(Forbidden);
    expect((await getRanking(context(null, "public"))).rows).toHaveLength(3);
  });
});

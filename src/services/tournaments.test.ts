import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase } from "@/db/testDatabase";
import { games, players, teams, tournamentEntries, tournamentResults, tournaments } from "@/db/schema";
import { Forbidden } from "@/policy/policy";
import type { ServiceContext } from "./context";
import { getTournament, listTournaments } from "./tournaments";

/** Needs a PostgreSQL server: set TEST_DATABASE_URL (see database.test.ts). Skipped without it. */
const adminUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!adminUrl)("reading tournaments", () => {
  let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
  let tournamentId: number;
  let ids: number[];

  const context = (actor: ServiceContext["actor"], readAccess: "members" | "public" = "members"): ServiceContext => ({
    db: testDb.db,
    actor,
    settings: { readAccess },
  });
  const user = { id: "u1", role: "user" as const };

  beforeAll(async () => {
    testDb = await createTestDatabase(adminUrl!);
    const { db } = testDb;
    const people = await db
      .insert(players)
      .values(["Ann", "Bea", "Cy", "Dan"].map((firstName) => ({ firstName, lastName: "Test" })))
      .returning();
    ids = people.map((p) => p.id);
    const [team] = await db.insert(teams).values({ city: "Boston", name: "Bruins", initials: "BOS" }).returning();
    const [t] = await db
      .insert(tournaments)
      .values({ name: "Test Cup", place: "Home", console: "PS5", game: "NHL", startDate: "2026-02-01", divisions: 1, closed: true, semifinalsBestOf: 3, finalBestOf: 1 })
      .returning();
    tournamentId = t.id;
    await db.insert(tournaments).values({ name: "Older Cup", place: "Away", console: "PS5", game: "NHL", startDate: "2025-02-01" });
    await db.insert(tournamentEntries).values(ids.map((playerId, i) => ({ tournamentId, playerId, division: 1, teamId: i === 0 ? team.id : null })));

    const game = (home: number, away: number, homeScore: number, awayScore: number, extra = {}) => ({
      tournamentId, division: 1, gameType: 0, homePlayerId: ids[home], awayPlayerId: ids[away], homeScore, awayScore, closed: true, ...extra,
    });
    await db.insert(games).values([
      game(0, 1, 3, 1),
      game(2, 3, 2, 4, { winType: 2 }),
      game(0, 2, 1, 2, { winType: 3 }),
      game(1, 3, 5, 0, { closed: false }), // scheduled, not played
      { ...game(0, 3, 4, 2), division: 0, gameType: 1 }, // the final
      { ...game(0, 1, 2, 1), division: 0, gameType: 3 }, // a semifinal series: Ann wins game 1, Bea game 2, game 3 is open
      { ...game(1, 0, 3, 2), division: 0, gameType: 3 },
      { ...game(0, 1, 0, 0, { closed: false }), division: 0, gameType: 3 },
    ]);
    await db.insert(tournamentResults).values({ tournamentId, playerId: ids[0], rank: 1, points: 1200 });
  });

  afterAll(async () => {
    await testDb?.drop();
  });

  it("lists the tournaments, newest first, with the winner of a closed one", async () => {
    const list = await listTournaments(context(user));

    expect(list.map((t) => t.name)).toEqual(["Test Cup", "Older Cup"]);
    expect(list[0]).toMatchObject({ closed: true, entries: 4, winner: { name: "Ann Test" } });
    expect(list[1]).toMatchObject({ entries: 0, winner: null });
  });

  it("works out the division table from the games with the points system of the tournament", async () => {
    const view = await getTournament(context(user), tournamentId);
    const [division] = view!.divisions;

    expect(division).toMatchObject({ division: 1, gamesPlayed: 3, gamesTotal: 4 });
    // Ann: W 3-1 (3 pts), OT/SO loss (1) = 4. Dan: OT win (2) = 2. Cy: SO win (2) + OT loss (1) = 3. Bea: loss 0.
    expect(division.rows.map((r) => [r.name, r.points, r.place])).toEqual([
      ["Ann Test", 4, 1],
      ["Cy Test", 3, 2],
      ["Dan Test", 2, 3],
      ["Bea Test", 0, 4],
    ]);
    expect(division.rows[0].team).toMatchObject({ initials: "BOS" });
    expect(division.rows[1].team).toBeNull();
  });

  it("groups the playoff games into rounds and series, and keeps the results apart from the table", async () => {
    const view = await getTournament(context(user), tournamentId);

    // The semifinal is a best of 3 that Ann leads 1-1 with a game to play, the final is a single game
    expect(view!.playoffRounds.map((r) => [r.gameType, r.bestOf, r.series.length])).toEqual([[3, 3, 1], [1, 1, 1]]);
    const [semifinal] = view!.playoffRounds[0].series;
    expect(semifinal).toMatchObject({ first: { name: "Ann Test", wins: 1 }, second: { name: "Bea Test", wins: 1 }, winnerId: null });
    expect(semifinal.games).toHaveLength(3);
    const [final] = view!.playoffRounds[1].series;
    expect(final).toMatchObject({ first: { name: "Ann Test", wins: 1 }, second: { name: "Dan Test", wins: 0 }, winnerId: ids[0] });
    expect(final.games[0]).toMatchObject({ homeScore: 4 });
    expect(view!.results).toEqual([expect.objectContaining({ rank: 1, name: "Ann Test", points: 1200 })]);
    expect(view!.entries).toHaveLength(4);
  });

  it("gives null for a tournament that does not exist", async () => {
    expect(await getTournament(context(user), 99999)).toBeNull();
  });

  it("asks a member site for a sign-in, and lets anyone read a public one", async () => {
    await expect(listTournaments(context(null))).rejects.toThrow(Forbidden);
    await expect(getTournament(context(null), tournamentId)).rejects.toThrow(Forbidden);

    expect(await listTournaments(context(null, "public"))).toHaveLength(2);
    expect((await getTournament(context(null, "public"), tournamentId))?.tournament.name).toBe("Test Cup");
  });
});

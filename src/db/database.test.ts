import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "./schema";

/**
 * Runs the migrations on a new database and checks the rules the schema keeps: the foreign keys, the unique pairs and
 * the checks. It needs a PostgreSQL server: set TEST_DATABASE_URL to the address of any database on it (a database of
 * its own is made and dropped). Skipped without it.
 */
const adminUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!adminUrl)("the database", () => {
  const name = `rinkside_test_${process.pid}_${Date.now()}`;
  let admin: Pool;
  let pool: Pool;
  let db: ReturnType<typeof drizzle<typeof schema>>;

  beforeAll(async () => {
    admin = new Pool({ connectionString: adminUrl });
    await admin.query(`create database ${name}`);

    const url = new URL(adminUrl!);
    url.pathname = `/${name}`;
    pool = new Pool({ connectionString: url.toString() });
    db = drizzle(pool, { schema, casing: "snake_case" });
    await migrate(db, { migrationsFolder: "./drizzle" });
  });

  afterAll(async () => {
    await pool?.end();
    await admin?.query(`drop database if exists ${name} with (force)`);
    await admin?.end();
  });

  /** A tournament with two players who have entries, and the ids. */
  async function setup() {
    const [a, b, c] = await db
      .insert(schema.players)
      .values([{ firstName: "A", lastName: "One" }, { firstName: "B", lastName: "Two" }, { firstName: "C", lastName: "Three" }])
      .returning();
    const [tournament] = await db
      .insert(schema.tournaments)
      .values({ name: "Test Cup", place: "Somewhere", console: "PS5", game: "NHL", startDate: "2026-01-10", divisions: 1 })
      .returning();
    await db.insert(schema.tournamentEntries).values([
      { tournamentId: tournament.id, playerId: a.id, division: 1 },
      { tournamentId: tournament.id, playerId: b.id, division: 1 },
    ]);

    return { a, b, c, tournament };
  }

  const game = (tournamentId: number, home: number, away: number, extra: Partial<typeof schema.games.$inferInsert> = {}) => ({
    tournamentId, homePlayerId: home, awayPlayerId: away, division: 1, gameType: 0, ...extra,
  });

  it("stores a game and uses the defaults of a tournament", async () => {
    const { a, b, tournament } = await setup();
    const [stored] = await db.insert(schema.games).values(game(tournament.id, a.id, b.id, { homeScore: 3, awayScore: 1, closed: true })).returning();

    expect(stored).toMatchObject({ winType: 1, voided: false, cycle: 1, homeShots: null });
    expect(tournament).toMatchObject({ format: "manual", pointsWinRegulation: 3, pointsWinOvertime: 2, pointsLossOvertime: 1, pointsLossRegulation: 0, official: true, closed: false });
  });

  it("does not allow a game of a player who is not in the tournament", async () => {
    const { a, c, tournament } = await setup();

    await expect(db.insert(schema.games).values(game(tournament.id, a.id, c.id))).rejects.toThrow();
  });

  it("does not allow the same player in a tournament twice", async () => {
    const { a, tournament } = await setup();

    await expect(db.insert(schema.tournamentEntries).values({ tournamentId: tournament.id, playerId: a.id })).rejects.toThrow();
  });

  it("does not allow a player to play themselves", async () => {
    const { a, tournament } = await setup();

    await expect(db.insert(schema.games).values(game(tournament.id, a.id, a.id))).rejects.toThrow();
  });

  it("allows only the known game types and win types", async () => {
    const { a, b, tournament } = await setup();

    await expect(db.insert(schema.games).values(game(tournament.id, a.id, b.id, { gameType: 7, division: 0 }))).rejects.toThrow();
    await expect(db.insert(schema.games).values(game(tournament.id, a.id, b.id, { winType: 9 }))).rejects.toThrow();
    await expect(db.insert(schema.games).values(game(tournament.id, a.id, b.id, { gameType: 99, division: 0 }))).resolves.toBeDefined();
  });

  it("keeps regular season games in a division and playoff games out of one", async () => {
    const { a, b, tournament } = await setup();

    await expect(db.insert(schema.games).values(game(tournament.id, a.id, b.id, { division: 0 }))).rejects.toThrow();
    await expect(db.insert(schema.games).values(game(tournament.id, a.id, b.id, { gameType: 1, division: 1 }))).rejects.toThrow();
  });

  it("deletes the entries and the games with the tournament", async () => {
    const { a, b, tournament } = await setup();
    await db.insert(schema.games).values(game(tournament.id, a.id, b.id));

    await db.delete(schema.tournaments).where(eq(schema.tournaments.id, tournament.id));

    expect(await db.select().from(schema.games).where(eq(schema.games.tournamentId, tournament.id))).toEqual([]);
    expect(await db.select().from(schema.tournamentEntries).where(eq(schema.tournamentEntries.tournamentId, tournament.id))).toEqual([]);
  });

  it("does not delete an entry that has games, or a player who has entries", async () => {
    const { a, b, tournament } = await setup();
    await db.insert(schema.games).values(game(tournament.id, a.id, b.id));

    await expect(
      db.delete(schema.tournamentEntries).where(eq(schema.tournamentEntries.playerId, a.id)),
    ).rejects.toThrow();
    await expect(db.delete(schema.players).where(eq(schema.players.id, a.id))).rejects.toThrow();
  });

  it("does not allow two results with the same place or for the same player", async () => {
    const { a, b, tournament } = await setup();
    await db.insert(schema.tournamentResults).values({ tournamentId: tournament.id, playerId: a.id, rank: 1, points: 1000 });

    await expect(db.insert(schema.tournamentResults).values({ tournamentId: tournament.id, playerId: b.id, rank: 1, points: 800 })).rejects.toThrow();
    await expect(db.insert(schema.tournamentResults).values({ tournamentId: tournament.id, playerId: a.id, rank: 2, points: 800 })).rejects.toThrow();
  });

  it("keeps the points system in order", async () => {
    await expect(
      db.insert(schema.tournaments).values({ name: "Bad", place: "x", console: "x", game: "x", startDate: "2026-01-01", pointsWinOvertime: 5 }),
    ).rejects.toThrow();
  });

  it("needs the content of an image or a video", async () => {
    const { tournament } = await setup();

    await expect(db.insert(schema.media).values({ tournamentId: tournament.id, kind: "image" })).rejects.toThrow();
    await expect(db.insert(schema.media).values({ tournamentId: tournament.id, kind: "video" })).rejects.toThrow();
    await expect(db.insert(schema.media).values({ tournamentId: tournament.id, kind: "image", storageKey: "images/1.jpg" })).resolves.toBeDefined();
    await expect(db.insert(schema.media).values({ tournamentId: tournament.id, kind: "video", youtubeId: "abc" })).resolves.toBeDefined();
  });

  it("makes the initials of a team unique", async () => {
    await db.insert(schema.teams).values({ city: "Toronto", name: "Maple Leafs", initials: "TOR" });

    await expect(db.insert(schema.teams).values({ city: "Tampere", name: "Tappara", initials: "TOR" })).rejects.toThrow();
  });
});

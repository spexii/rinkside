import { count, eq, or } from "drizzle-orm";
import { games, players, teams, tournamentEntries, tournamentResults } from "@/db/schema";
import { require, type ServiceContext } from "./context";
import { InUse, InvalidInput } from "./errors";

export interface PlayerInput {
  firstName: string;
  lastName: string;
  nicknames?: string | null;
  /** YYYY-MM-DD */
  birthDate?: string | null;
  additionalInfo?: string | null;
}

function clean(input: PlayerInput) {
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  if (!firstName || !lastName) throw new InvalidInput("The first and the last name are required.");
  if (firstName.length > 50 || lastName.length > 50) throw new InvalidInput("A name can be at most 50 characters.");
  const nicknames = input.nicknames?.trim() || null;
  if (nicknames && nicknames.length > 255) throw new InvalidInput("The nicknames can be at most 255 characters.");
  const birthDate = input.birthDate?.trim() || null;
  if (birthDate) {
    const valid = /^\d{4}-\d{2}-\d{2}$/.test(birthDate) && new Date(`${birthDate}T00:00:00Z`).toISOString().startsWith(birthDate);
    if (!valid) throw new InvalidInput("The birth date must be a real date, like 1990-05-17.");
  }
  return { firstName, lastName, nicknames, birthDate, additionalInfo: input.additionalInfo?.trim() || null };
}

export async function createPlayer(context: ServiceContext, input: PlayerInput): Promise<number> {
  require(context, "player:create");
  const [row] = await context.db.insert(players).values(clean(input)).returning({ id: players.id });
  return row.id;
}

/** Returns false when there is no such player. */
export async function updatePlayer(context: ServiceContext, id: number, input: PlayerInput): Promise<boolean> {
  require(context, "player:edit");
  const rows = await context.db
    .update(players)
    .set({ ...clean(input), updatedAt: new Date() })
    .where(eq(players.id, id))
    .returning({ id: players.id });
  return rows.length > 0;
}

/** A player who has played, or has a result, stays: the history refers to them. */
export async function deletePlayer(context: ServiceContext, id: number): Promise<boolean> {
  require(context, "player:delete");
  const { db } = context;
  return db.transaction(async (tx) => {
    const [{ n: entries }] = await tx.select({ n: count() }).from(tournamentEntries).where(eq(tournamentEntries.playerId, id));
    const [{ n: results }] = await tx.select({ n: count() }).from(tournamentResults).where(eq(tournamentResults.playerId, id));
    const [{ n: played }] = await tx
      .select({ n: count() })
      .from(games)
      .where(or(eq(games.homePlayerId, id), eq(games.awayPlayerId, id)));
    if (entries + results + played > 0) throw new InUse("The player has taken part in a tournament, so they cannot be deleted.");
    const rows = await tx.delete(players).where(eq(players.id, id)).returning({ id: players.id });
    return rows.length > 0;
  });
}

export interface TeamInput {
  city: string;
  name: string;
  initials: string;
}

function cleanTeam(input: TeamInput) {
  const city = input.city.trim();
  const name = input.name.trim();
  const initials = input.initials.trim().toUpperCase();
  if (!city || !name) throw new InvalidInput("The city and the name are required.");
  if (city.length > 100 || name.length > 100) throw new InvalidInput("The city and the name can be at most 100 characters.");
  if (!/^[A-Z0-9]{1,10}$/.test(initials)) throw new InvalidInput("The initials are 1 to 10 letters or digits.");
  return { city, name, initials };
}

async function initialsTaken(context: ServiceContext, initials: string, exceptId?: number): Promise<boolean> {
  const rows = await context.db.select({ id: teams.id }).from(teams).where(eq(teams.initials, initials));
  return rows.some((r) => r.id !== exceptId);
}

export async function createTeam(context: ServiceContext, input: TeamInput): Promise<number> {
  require(context, "team:manage");
  const values = cleanTeam(input);
  if (await initialsTaken(context, values.initials)) throw new InvalidInput("Another team has these initials.");
  const [row] = await context.db.insert(teams).values(values).returning({ id: teams.id });
  return row.id;
}

export async function updateTeam(context: ServiceContext, id: number, input: TeamInput): Promise<boolean> {
  require(context, "team:manage");
  const values = cleanTeam(input);
  if (await initialsTaken(context, values.initials, id)) throw new InvalidInput("Another team has these initials.");
  const rows = await context.db
    .update(teams)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(teams.id, id))
    .returning({ id: teams.id });
  return rows.length > 0;
}

export async function deleteTeam(context: ServiceContext, id: number): Promise<boolean> {
  require(context, "team:manage");
  const [{ n }] = await context.db.select({ n: count() }).from(tournamentEntries).where(eq(tournamentEntries.teamId, id));
  if (n > 0) throw new InUse("The team has been picked in a tournament, so it cannot be deleted.");
  const rows = await context.db.delete(teams).where(eq(teams.id, id)).returning({ id: teams.id });
  return rows.length > 0;
}

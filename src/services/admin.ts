import { and, asc, count, eq, ne } from "drizzle-orm";
import type { Auth } from "@/auth/auth";
import { createUser, InvalidUser } from "@/auth/createUser";
import { accounts, players, rankingPoints, sessions, users } from "@/db/schema";
import { ROLES, isRole, type Role } from "@/policy/roles";
import { readSettings, updateSettings, type SiteSettings } from "@/settings/settings";
import { require, type ServiceContext } from "./context";
import { InvalidInput } from "./errors";
import { defaultPointsByPlace } from "./playoffs";

export interface UserRow {
  id: string;
  name: string;
  email: string;
  username: string | null;
  role: Role;
  banned: boolean;
  banReason: string | null;
  playerId: number | null;
  playerName: string | null;
}

export async function listUsers(context: ServiceContext): Promise<UserRow[]> {
  require(context, "user:manage");
  const rows = await context.db
    .select({ user: users, first: players.firstName, last: players.lastName })
    .from(users)
    .leftJoin(players, eq(players.id, users.playerId))
    .orderBy(asc(users.username), asc(users.email));
  return rows.map(({ user: u, first, last }) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    username: u.username,
    role: isRole(u.role) ? u.role : "user",
    banned: u.banned ?? false,
    banReason: u.banReason,
    playerId: u.playerId,
    playerName: first ? `${first} ${last}` : null,
  }));
}

export interface NewAccount {
  name: string;
  email: string;
  username: string;
  password: string;
  role?: Role;
  playerId?: number | null;
}

/** Makes an account. There is no sign-up, so this is the only way in besides the setup page. Returns the user id. */
export async function createAccount(context: ServiceContext, auth: Auth, input: NewAccount): Promise<string> {
  require(context, "user:manage");
  const { db } = context;
  const role = input.role ?? "user";
  if (!ROLES.includes(role)) throw new InvalidInput("Unknown role.");
  await assertPlayerFree(context, input.playerId ?? null, null);
  const email = input.email.trim().toLowerCase();
  const username = input.username.trim().toLowerCase();
  const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (taken) throw new InvalidInput("The email is in use.");
  const [takenName] = await db.select({ id: users.id }).from(users).where(eq(users.username, username));
  if (takenName) throw new InvalidInput("The username is in use.");
  try {
    const user = await createUser(auth, { ...input, name: input.name.trim(), email, username: input.username.trim(), role });
    return user.id;
  } catch (error) {
    if (error instanceof InvalidUser) throw new InvalidInput(error.message);
    throw error;
  }
}

async function assertPlayerFree(context: ServiceContext, playerId: number | null, exceptUser: string | null) {
  if (playerId === null) return;
  const [player] = await context.db.select({ id: players.id }).from(players).where(eq(players.id, playerId));
  if (!player) throw new InvalidInput("There is no such player.");
  const [other] = await context.db.select({ id: users.id }).from(users).where(eq(users.playerId, playerId));
  if (other && other.id !== exceptUser) throw new InvalidInput("Another user is linked to this player.");
}

export interface UserChange {
  role?: Role;
  /** null unlinks. */
  playerId?: number | null;
  banned?: boolean;
  banReason?: string | null;
}

/**
 * Changes the role, the linked player or the ban of a user. Nobody can demote or ban themselves, and the last admin
 * stays an admin. Banning ends the sessions of the user. Returns false when there is no such user.
 */
export async function updateUserAccount(context: ServiceContext, userId: string, change: UserChange): Promise<boolean> {
  require(context, "user:manage");
  return context.db.transaction(async (tx) => {
    const [user] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
    if (!user) return false;
    const self = context.actor?.id === userId;
    const set: Partial<typeof users.$inferInsert> = {};

    if (change.role !== undefined) {
      if (!ROLES.includes(change.role)) throw new InvalidInput("Unknown role.");
      if (change.role !== user.role && user.role === "admin") {
        if (self) throw new InvalidInput("You cannot take the admin role from yourself.");
        const [{ n }] = await tx.select({ n: count() }).from(users).where(and(eq(users.role, "admin"), ne(users.id, userId), eq(users.banned, false)));
        if (n === 0) throw new InvalidInput("There has to be at least one admin.");
      }
      set.role = change.role;
    }
    if (change.playerId !== undefined) {
      await assertPlayerFree({ ...context, db: tx as never }, change.playerId, userId);
      set.playerId = change.playerId;
    }
    if (change.banned !== undefined) {
      if (change.banned) {
        if (self) throw new InvalidInput("You cannot ban yourself.");
        if (user.role === "admin") {
          const [{ n }] = await tx.select({ n: count() }).from(users).where(and(eq(users.role, "admin"), ne(users.id, userId), eq(users.banned, false)));
          if (n === 0) throw new InvalidInput("There has to be at least one admin.");
        }
        await tx.delete(sessions).where(eq(sessions.userId, userId));
      }
      set.banned = change.banned;
      set.banReason = change.banned ? (change.banReason?.trim() || null) : null;
    }
    if (Object.keys(set).length > 0) await tx.update(users).set({ ...set, updatedAt: new Date() }).where(eq(users.id, userId));
    return true;
  });
}

/** Sets a new password (there is no mail to reset it by) and signs the user out everywhere. */
export async function setUserPassword(context: ServiceContext, auth: Auth, userId: string, password: string): Promise<boolean> {
  require(context, "user:manage");
  if (password.length < 8 || password.length > 128) throw new InvalidInput("The password must be 8 to 128 characters.");
  const hash = await (await auth.$context).password.hash(password);
  return context.db.transaction(async (tx) => {
    const [user] = await tx.select({ id: users.id }).from(users).where(eq(users.id, userId));
    if (!user) return false;
    const updated = await tx
      .update(accounts)
      .set({ password: hash, updatedAt: new Date() })
      .where(and(eq(accounts.userId, userId), eq(accounts.providerId, "credential")))
      .returning({ id: accounts.id });
    if (updated.length === 0) {
      await tx.insert(accounts).values({ id: crypto.randomUUID(), userId, accountId: userId, providerId: "credential", password: hash });
    }
    await tx.delete(sessions).where(eq(sessions.userId, userId));
    return true;
  });
}

export async function getSiteSettings(context: ServiceContext): Promise<SiteSettings> {
  require(context, "settings:edit");
  return readSettings(context.db);
}

export async function saveSiteSettings(context: ServiceContext, changes: Partial<SiteSettings>): Promise<SiteSettings> {
  require(context, "settings:edit");
  try {
    return await updateSettings(context.db, changes);
  } catch (error) {
    if (error instanceof RangeError) throw new InvalidInput(`That value is not allowed (${error.message.replace("Invalid setting: ", "")}).`);
    throw error;
  }
}

/** The ranking points of each final place. The default is shown until a table has been saved. */
export async function getRankingPoints(context: ServiceContext): Promise<{ place: number; points: number }[]> {
  require(context, "ranking:view");
  const rows = await context.db.select().from(rankingPoints).orderBy(asc(rankingPoints.place));
  if (rows.length > 0) return rows;
  return Array.from({ length: 20 }, (_, i) => ({ place: i + 1, points: defaultPointsByPlace(i + 1) }));
}

/** Replaces the ranking points table. Places are 1, 2, 3 ... without gaps, and the points do not grow down the table. */
export async function saveRankingPoints(context: ServiceContext, points: number[]): Promise<void> {
  require(context, "ranking-points:edit");
  if (points.length < 1 || points.length > 100) throw new InvalidInput("Give the points of 1 to 100 places.");
  if (!points.every((p) => Number.isInteger(p) && p >= 0 && p <= 100000)) throw new InvalidInput("The points are whole numbers from 0 to 100000.");
  for (let i = 1; i < points.length; i++) {
    if (points[i] > points[i - 1]) throw new InvalidInput("A lower place cannot get more points than a higher one.");
  }
  await context.db.transaction(async (tx) => {
    await tx.delete(rankingPoints);
    await tx.insert(rankingPoints).values(points.map((p, i) => ({ place: i + 1, points: p })));
  });
}

import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, asc, eq, lt, or, isNull } from "drizzle-orm";
import type { Database } from "@/db/client";
import { apiTokens, users } from "@/db/schema";
import type { Actor } from "@/policy/policy";
import { isRole } from "@/policy/roles";

/** Every token starts with this, so a leaked one is easy to recognise and to search for. */
export const TOKEN_PREFIX = "rk_";

export const hashToken = (token: string): string => createHash("sha256").update(token).digest("hex");

/** A new token: 32 random bytes. It is long and random, so a plain SHA-256 is enough to store it. */
export const generateToken = (): string => TOKEN_PREFIX + randomBytes(32).toString("base64url");

export interface TokenRow {
  id: string;
  name: string;
  /** The start of the token, shown in the list. */
  prefix: string;
  createdAt: Date;
  lastUsedAt: Date | null;
}

/** Makes a token for the user. Returns it in full: this is the only time it can be read. */
export async function insertToken(db: Database, userId: string, name: string): Promise<{ id: string; token: string }> {
  const token = generateToken();
  const id = randomUUID();
  await db.insert(apiTokens).values({ id, userId, name, prefix: token.slice(0, TOKEN_PREFIX.length + 6), hash: hashToken(token) });
  return { id, token };
}

export async function selectTokens(db: Database, userId: string): Promise<TokenRow[]> {
  return db
    .select({ id: apiTokens.id, name: apiTokens.name, prefix: apiTokens.prefix, createdAt: apiTokens.createdAt, lastUsedAt: apiTokens.lastUsedAt })
    .from(apiTokens)
    .where(eq(apiTokens.userId, userId))
    .orderBy(asc(apiTokens.createdAt));
}

/** Deletes the token if it is the user's. Returns whether there was one. */
export async function deleteToken(db: Database, userId: string, id: string): Promise<boolean> {
  const rows = await db.delete(apiTokens).where(and(eq(apiTokens.id, id), eq(apiTokens.userId, userId))).returning({ id: apiTokens.id });
  return rows.length > 0;
}

/** How often the time of last use is written, so a busy app does not write on every request. */
const TOUCH_AFTER_MS = 60_000;

/**
 * Who a token acts as: its user, with the role the user has now. Null for a token that does not exist, and for the
 * token of a user who is banned.
 */
export async function actorForToken(db: Database, token: string, now = new Date()): Promise<Actor | null> {
  if (!token.startsWith(TOKEN_PREFIX)) return null;
  const [row] = await db
    .select({ id: apiTokens.id, lastUsedAt: apiTokens.lastUsedAt, userId: users.id, role: users.role, banned: users.banned, playerId: users.playerId })
    .from(apiTokens)
    .innerJoin(users, eq(users.id, apiTokens.userId))
    .where(eq(apiTokens.hash, hashToken(token)));
  if (!row || row.banned || !isRole(row.role)) return null;

  const threshold = new Date(now.getTime() - TOUCH_AFTER_MS);
  await db
    .update(apiTokens)
    .set({ lastUsedAt: now })
    .where(and(eq(apiTokens.id, row.id), or(isNull(apiTokens.lastUsedAt), lt(apiTokens.lastUsedAt, threshold))));
  return { id: row.userId, role: row.role, playerId: row.playerId ?? null };
}

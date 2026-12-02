import { count, eq } from "drizzle-orm";
import { deleteToken, insertToken, selectTokens, type TokenRow } from "@/auth/tokens";
import { apiTokens } from "@/db/schema";
import { require, type ServiceContext } from "./context";
import { InvalidInput } from "./errors";

export const MAX_TOKENS = 10;
export const MAX_TOKEN_NAME = 60;

/** The tokens of the signed in user. */
export async function listMyTokens(context: ServiceContext): Promise<TokenRow[]> {
  require(context, "token:manage");
  return selectTokens(context.db, context.actor!.id);
}

/** Makes a token for the signed in user. It acts as the user, with the role the user has. Returns it, once. */
export async function createMyToken(context: ServiceContext, name: string): Promise<{ id: string; token: string }> {
  require(context, "token:manage");
  const clean = name.trim();
  if (clean === "" || clean.length > MAX_TOKEN_NAME) throw new InvalidInput("tokenName", { max: MAX_TOKEN_NAME });
  const userId = context.actor!.id;
  const [{ n }] = await context.db.select({ n: count() }).from(apiTokens).where(eq(apiTokens.userId, userId));
  if (n >= MAX_TOKENS) throw new InvalidInput("tokenLimit", { max: MAX_TOKENS });
  return insertToken(context.db, userId, clean);
}

/** Deletes a token of the signed in user, so it stops working at once. Returns false when there is none. */
export async function revokeMyToken(context: ServiceContext, id: string): Promise<boolean> {
  require(context, "token:manage");
  return deleteToken(context.db, context.actor!.id, id);
}

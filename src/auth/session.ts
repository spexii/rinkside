import { headers } from "next/headers";
import { getDb } from "@/db/server";
import { actorForToken } from "./tokens";
import { getAuth } from "./server";
import { isRole } from "@/policy/roles";
import type { Actor } from "@/policy/policy";

/** The fields Better Auth's plugins and our own column add to the user. */
interface SessionUser {
  id: string;
  role?: string | null;
  banned?: boolean | null;
  playerId?: number | null;
}

/** The token of an `Authorization: Bearer` header, or null when there is none. */
function bearerToken(header: string | null): string | null {
  const match = /^Bearer\s+(\S+)$/i.exec(header ?? "");
  return match ? match[1] : null;
}

/**
 * The person making the request, or null when nobody is signed in or the user is banned. An API token in the
 * `Authorization` header acts as its user; a token that is not valid is nobody, and the session is not tried then.
 */
export async function getActor(): Promise<Actor | null> {
  const requestHeaders = await headers();
  const token = bearerToken(requestHeaders.get("authorization"));
  if (token !== null) return actorForToken(getDb(), token);

  const session = await getAuth().api.getSession({ headers: requestHeaders });
  const user = session?.user as SessionUser | undefined;
  if (!user || user.banned || !isRole(user.role)) return null;

  return { id: user.id, role: user.role, playerId: user.playerId ?? null };
}

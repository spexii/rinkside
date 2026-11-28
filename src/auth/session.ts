import { headers } from "next/headers";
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

/** The person making the request, or null when nobody is signed in or the user is banned. */
export async function getActor(): Promise<Actor | null> {
  const session = await getAuth().api.getSession({ headers: await headers() });
  const user = session?.user as SessionUser | undefined;
  if (!user || user.banned || !isRole(user.role)) return null;

  return { id: user.id, role: user.role, playerId: user.playerId ?? null };
}

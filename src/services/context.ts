import type { Database } from "@/db/client";
import { assertCan, type Action, type Actor, type PolicySettings } from "@/policy/policy";
import { readSettings } from "@/settings/settings";

/** What every service needs: the database, who is asking, and the settings the permissions depend on. */
export interface ServiceContext {
  db: Database;
  actor: Actor | null;
  settings: PolicySettings;
}

export async function createContext(db: Database, actor: Actor | null): Promise<ServiceContext> {
  const { readAccess } = await readSettings(db);
  return { db, actor, settings: { readAccess } };
}

/** Throws `Forbidden` unless the actor of the context may do the action. */
export function require(context: ServiceContext, action: Action): void {
  assertCan(context.actor, action, context.settings);
}

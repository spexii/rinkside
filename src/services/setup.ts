import { and, eq } from "drizzle-orm";
import { createUser, type NewUser } from "@/auth/createUser";
import type { Auth } from "@/auth/auth";
import type { Database } from "@/db/client";
import { siteSettings } from "@/db/schema";
import { isSetUp, updateSettings, type SiteSettings } from "@/settings/settings";

export class AlreadySetUp extends Error {
  constructor() {
    super("The site has already been set up");
    this.name = "AlreadySetUp";
  }
}

export interface SetupInput {
  admin: Omit<NewUser, "role" | "playerId">;
  /** The first settings, for example the name of the site. */
  settings?: Partial<SiteSettings>;
}

/**
 * The first run: makes the first admin, and saves the first settings. It works once. Two people opening the setup page
 * at the same time cannot both make an admin: the first to claim the setup wins and the other gets `AlreadySetUp`.
 */
export async function completeSetup(db: Database, auth: Auth, input: SetupInput) {
  if (await isSetUp(db)) throw new AlreadySetUp();

  const claimed = await db
    .insert(siteSettings)
    .values({ key: "setup", value: { startedAt: new Date().toISOString() } })
    .onConflictDoNothing()
    .returning({ key: siteSettings.key });
  if (claimed.length === 0) throw new AlreadySetUp();

  try {
    const user = await createUser(auth, { ...input.admin, role: "admin" });
    if (input.settings) await updateSettings(db, input.settings);
    return user;
  } catch (error) {
    // Let the person try again with other values
    await db.delete(siteSettings).where(and(eq(siteSettings.key, "setup")));
    throw error;
  }
}

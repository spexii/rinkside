import type { Database } from "@/db/client";
import { siteSettings, users } from "@/db/schema";
import type { ReadAccess } from "@/policy/policy";

/** The settings of the site that are edited in the interface. A missing setting has its default. */
export interface SiteSettings {
  /** The name shown in the header and the title. */
  siteName: string;
  /** Who has to sign in to read. The default is everybody, as in the app Rinkside was rewritten from. */
  readAccess: ReadAccess;
}

export const DEFAULT_SETTINGS: SiteSettings = {
  siteName: "Rinkside",
  readAccess: "members",
};

const validators: { [K in keyof SiteSettings]: (value: unknown) => value is SiteSettings[K] } = {
  siteName: (value): value is string => typeof value === "string" && value.trim().length > 0 && value.length <= 100,
  readAccess: (value): value is ReadAccess => value === "members" || value === "public",
};

/** The settings, with the defaults for what is not stored and for a stored value that is not valid. */
export async function readSettings(db: Database): Promise<SiteSettings> {
  const rows = await db.select().from(siteSettings);
  const settings: SiteSettings = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    const key = row.key as keyof SiteSettings;
    if (key in validators && validators[key](row.value)) {
      (settings as unknown as Record<string, unknown>)[key] = row.value;
    }
  }
  return settings;
}

/** Saves the given settings. Throws on a value that is not valid, and saves nothing then. */
export async function updateSettings(db: Database, changes: Partial<SiteSettings>): Promise<SiteSettings> {
  const entries = Object.entries(changes).filter(([, value]) => value !== undefined) as [keyof SiteSettings, unknown][];
  for (const [key, value] of entries) {
    if (!(key in validators) || !validators[key](value)) throw new RangeError(`Invalid setting: ${String(key)}`);
  }

  await db.transaction(async (tx) => {
    for (const [key, value] of entries) {
      await tx
        .insert(siteSettings)
        .values({ key, value })
        .onConflictDoUpdate({ target: siteSettings.key, set: { value, updatedAt: new Date() } });
    }
  });

  return readSettings(db);
}

/** Whether the first admin has been made, so the setup page is closed. */
export async function isSetUp(db: Database): Promise<boolean> {
  const [row] = await db.select({ id: users.id }).from(users).limit(1);
  return row !== undefined;
}

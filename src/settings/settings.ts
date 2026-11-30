import type { Database } from "@/db/client";
import { siteSettings, users } from "@/db/schema";
import { DEFAULT_LOTTERY_CONFIG } from "@/domain/lottery";
import { DEFAULT_RANKING_CONFIG } from "@/domain/ranking";
import { DEFAULT_LOCALE, isLocale, LOCALES, type Locale } from "@/i18n/locales";
import { MAX_ABOUT_LENGTH } from "./limits";
import type { ReadAccess } from "@/policy/policy";

/** The settings of the site that are edited in the interface. A missing setting has its default. */
export interface SiteSettings {
  /** The name shown in the header and the title. */
  siteName: string;
  /** The language of the interface. */
  language: Locale;
  /** Who has to sign in to read. The default is everybody, as in the app Rinkside was rewritten from. */
  readAccess: ReadAccess;
  /** How much each of the last official tournaments counts in the all-time ranking, the newest first (1 = in full). */
  rankingWeights: number[];
  /** The ranking points of a tournament a player missed but was active before. */
  compensationPoints: number;
  /** The text of the about page, one per language, written by the admins. Empty: the page has only the rules. */
  aboutText: Record<Locale, string>;
  /** The share of the team pick draw for each ranking position, the best first. */
  lotteryWeights: number[];
}

export const DEFAULT_SETTINGS: SiteSettings = {
  siteName: "Rinkside",
  language: DEFAULT_LOCALE,
  readAccess: "members",
  rankingWeights: [...DEFAULT_RANKING_CONFIG.weights],
  compensationPoints: DEFAULT_RANKING_CONFIG.compensationPoints,
  lotteryWeights: [...DEFAULT_LOTTERY_CONFIG.weights],
  aboutText: { en: "", fi: "" },
};


const numbers = (value: unknown, min: number, max: number, lowest: number, highest: number): value is number[] =>
  Array.isArray(value) && value.length >= min && value.length <= max && value.every((n) => typeof n === "number" && Number.isFinite(n) && n >= lowest && n <= highest);

const validators: { [K in keyof SiteSettings]: (value: unknown) => value is SiteSettings[K] } = {
  siteName: (value): value is string => typeof value === "string" && value.trim().length > 0 && value.length <= 100,
  language: (value): value is Locale => isLocale(value),
  readAccess: (value): value is ReadAccess => value === "members" || value === "public",
  rankingWeights: (value): value is number[] => numbers(value, 1, 10, 0, 1),
  compensationPoints: (value): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 100000,
  aboutText: (value): value is Record<Locale, string> =>
    typeof value === "object" && value !== null && LOCALES.every((l) => typeof (value as Record<string, unknown>)[l] === "string" && ((value as Record<string, string>)[l]).length <= MAX_ABOUT_LENGTH),
  lotteryWeights: (value): value is number[] => numbers(value, 1, 40, 0.01, 1000),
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

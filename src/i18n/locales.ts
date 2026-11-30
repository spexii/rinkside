/** The languages the interface is translated to. To add one: a file in `messages/`, an entry here and in `NAMES`. */
export const LOCALES = ["en", "fi"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

/** Each language in its own words, for the setting. */
export const NAMES: Record<Locale, string> = { en: "English", fi: "Suomi" };

export const isLocale = (value: unknown): value is Locale => typeof value === "string" && (LOCALES as readonly string[]).includes(value);

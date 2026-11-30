import type { Locale } from "./locales";

/**
 * A date as the language writes it: `2026-05-01` is 1.5.2026 in Finnish and May 1, 2026 in English. Anything that is
 * not a plain date is returned as it is, so a bad value shows rather than breaks the page.
 */
export function formatDate(iso: string | null | undefined, locale: Locale): string {
  if (!iso) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  const [, y, m, d] = match;
  if (locale === "fi") return `${Number(d)}.${Number(m)}.${y}`;
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(Date.UTC(Number(y), Number(m) - 1, Number(d))));
}

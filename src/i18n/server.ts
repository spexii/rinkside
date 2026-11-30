import { getLocale } from "next-intl/server";
import type messages from "../../messages/en.json";
import { formatDate } from "./dates";
import { DEFAULT_LOCALE, isLocale } from "./locales";

/** Writes a date the way the language of the site does. */
export async function getDateFormatter(): Promise<(iso: string | null | undefined) => string> {
  const locale = await getLocale();
  const language = isLocale(locale) ? locale : DEFAULT_LOCALE;
  return (iso) => formatDate(iso, language);
}

/** The `generateMetadata` of a page whose title is `title.<key>` of the messages. */
export function titled(key: keyof (typeof messages)["title"]) {
  return async () => {
    const { getTranslations } = await import("next-intl/server");
    return { title: (await getTranslations("title"))(key) };
  };
}

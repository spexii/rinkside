import { getRequestConfig } from "next-intl/server";
import { getDb } from "@/db/server";
import { readSettings } from "@/settings/settings";
import type { Locale } from "./locales";

/** The language of every request is the one of the site settings. */
export default getRequestConfig(async () => {
  const { language } = await readSettings(getDb());
  const locale: Locale = language;
  return { locale, messages: (await import(`../../messages/${locale}.json`)).default };
});

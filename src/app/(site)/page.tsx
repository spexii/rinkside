import { getTranslations } from "next-intl/server";
import { getDb } from "@/db/server";
import { readSettings } from "@/settings/settings";

export default async function Home() {
  const [{ siteName }, t] = await Promise.all([readSettings(getDb()), getTranslations("home")]);

  return (
    <main className="flex flex-col gap-4 py-12">
      <h1 className="text-4xl font-bold">{siteName}</h1>
      <p className="text-lg">{t("tagline")}</p>
    </main>
  );
}

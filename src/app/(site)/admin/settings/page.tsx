import { getTranslations } from "next-intl/server";
import { guarded, requestContext } from "@/app/serviceContext";
import { getRankingPoints, getSiteSettings } from "@/services/admin";
import { SettingsForm } from "./SettingsForm";

export async function generateMetadata() {
  return { title: (await getTranslations("admin"))("settingsTitle") };
}

export default async function SettingsPage() {
  const t = await getTranslations("admin");
  const { settings, points } = await guarded(async () => {
    const context = await requestContext();
    return { settings: await getSiteSettings(context), points: await getRankingPoints(context) };
  });

  return (
    <main className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold">{t("settingsTitle")}</h1>
      <SettingsForm
        values={{
          siteName: settings.siteName,
          language: settings.language,
          readAccess: settings.readAccess,
          rankingWeights: settings.rankingWeights.join(", "),
          compensationPoints: settings.compensationPoints,
          lotteryWeights: settings.lotteryWeights.join(", "),
          rankingPoints: points.map((p) => p.points).join(", "),
          aboutEn: settings.aboutText.en,
          aboutFi: settings.aboutText.fi,
        }}
      />
    </main>
  );
}

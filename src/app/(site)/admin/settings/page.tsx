import { guarded, requestContext } from "@/app/serviceContext";
import { getRankingPoints, getSiteSettings } from "@/services/admin";
import { SettingsForm } from "./SettingsForm";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { settings, points } = await guarded(async () => {
    const context = await requestContext();
    return { settings: await getSiteSettings(context), points: await getRankingPoints(context) };
  });

  return (
    <main className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold">Settings</h1>
      <SettingsForm
        values={{
          siteName: settings.siteName,
          readAccess: settings.readAccess,
          rankingWeights: settings.rankingWeights.join(", "),
          compensationPoints: settings.compensationPoints,
          lotteryWeights: settings.lotteryWeights.join(", "),
          rankingPoints: points.map((p) => p.points).join(", "),
        }}
      />
    </main>
  );
}

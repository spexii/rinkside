import { getLocale, getTranslations } from "next-intl/server";
import { guarded, requestContext } from "@/app/serviceContext";
import { FORMAT_IDS, type FormatId } from "@/domain/formats";
import { isLocale } from "@/i18n/locales";
import { titled } from "@/i18n/server";
import { getInfoPage } from "@/services/info";

export const generateMetadata = titled("about");

const FORMAT_NAMES: Record<FormatId, "formatManual" | "formatSingle" | "formatNhl" | "formatCross" | "formatMiddle"> = {
  manual: "formatManual",
  single_division: "formatSingle",
  two_divisions_nhl: "formatNhl",
  two_divisions_cross: "formatCross",
  two_divisions_middle: "formatMiddle",
};

/** How many places of the points table are shown. The rest follow the same pattern. */
const PLACES_SHOWN = 10;

const percent = (n: number) => `${Math.round(n * 10) / 10} %`;

export default async function AboutPage() {
  const locale = await getLocale();
  const info = await guarded(async () => getInfoPage(await requestContext(), isLocale(locale) ? locale : "en"));
  const [t, tournaments] = await Promise.all([getTranslations("about"), getTranslations("tournaments")]);
  const paragraphs = info.text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

  return (
    <main className="flex max-w-2xl flex-col gap-6">
      <h1 className="text-3xl font-bold">{t("title")}</h1>
      {paragraphs.length > 0 && (
        <section className="flex flex-col gap-3">
          {paragraphs.map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>)}
        </section>
      )}
      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">{t("gamesHeading")}</h2>
        <p>{t("gamesText", { ...info.gamePoints })}</p>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">{t("homeAwayHeading")}</h2>
        <p>{t("homeAwayText")}</p>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">{t("formatsHeading")}</h2>
        <p>{t("formatsText")}</p>
        <ul className="list-disc pl-6">
          {FORMAT_IDS.map((id) => <li key={id}>{tournaments(FORMAT_NAMES[id])}</li>)}
        </ul>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">{t("rankingHeading")}</h2>
        <p>
          {t("rankingText", {
            weights: info.rankingWeights.map((w) => percent(w * 100)).join(", "),
            compensation: info.compensationPoints,
          })}
        </p>
        <h3 className="mt-2 font-semibold">{t("placesHeading")}</h3>
        <p>{t("placesText")}</p>
        <table className="w-48 text-left text-sm">
          <thead className="border-b border-current/20 opacity-70">
            <tr><th className="py-1 pr-2">{t("place")}</th><th className="text-right">{t("points")}</th></tr>
          </thead>
          <tbody>
            {info.placePoints.slice(0, PLACES_SHOWN).map((p) => (
              <tr key={p.place} className="border-b border-current/10">
                <td className="py-1 pr-2">{p.place}.</td><td className="text-right">{p.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">{t("lotteryHeading")}</h2>
        <p>{t("lotteryText", { shares: info.lotteryShares.map(percent).join(", ") })}</p>
      </section>
    </main>
  );
}

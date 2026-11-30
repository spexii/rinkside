import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { guarded, requestContext } from "@/app/serviceContext";
import { getDateFormatter, titled } from "@/i18n/server";
import { getTrophies } from "@/services/stats";

export const generateMetadata = titled("trophies");

export default async function TrophiesPage() {
  const trophies = await guarded(async () => getTrophies(await requestContext()));
  const [tr, date] = await Promise.all([getTranslations("trophies"), getDateFormatter()]);

  return (
    <main className="flex flex-col gap-8">
      <h1 className="text-3xl font-bold">{tr("title")}</h1>
      {trophies.tournaments.length === 0 ? (
        <p className="opacity-70">{tr("none")}</p>
      ) : (
        <>
          <section>
            <h2 className="mb-2 text-xl font-semibold">{tr("players")}</h2>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-current/20 opacity-70">
                <tr><th className="py-1 pr-2">{tr("player")}</th><th className="pr-2 text-right" title={tr("gold")}>🥇</th><th className="pr-2 text-right" title={tr("silver")}>🥈</th><th className="pr-2 text-right" title={tr("bronze")}>🥉</th><th className="text-right" title={tr("goalsHelp")}>{tr("goals")}</th></tr>
              </thead>
              <tbody>
                {trophies.players.map((p) => (
                  <tr key={p.playerId} className="border-b border-current/10">
                    <td className="py-1 pr-2"><Link href={`/players/${p.playerId}`} className="underline-offset-4 hover:underline">{p.name}</Link></td>
                    <td className="pr-2 text-right">{p.gold || ""}</td><td className="pr-2 text-right">{p.silver || ""}</td>
                    <td className="pr-2 text-right">{p.bronze || ""}</td><td className="text-right">{p.topScorer || ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section>
            <h2 className="mb-2 text-xl font-semibold">{tr("tournaments")}</h2>
            <ul className="flex flex-col gap-3 text-sm">
              {trophies.tournaments.map((t) => (
                <li key={t.tournamentId}>
                  <Link href={`/tournaments/${t.tournamentId}`} className="font-semibold underline-offset-4 hover:underline">{t.name}</Link>
                  <span className="ml-2 opacity-60">{date(t.startDate)}</span>
                  <div>🥇 {t.gold ?? "–"} · 🥈 {t.silver ?? "–"} · 🥉 {t.bronze ?? "–"}{t.topScorers.length > 0 ? ` · ${tr("mostGoals", { names: t.topScorers.join(", ") })}` : ""}</div>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </main>
  );
}

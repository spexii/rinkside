import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { guarded, requestContext } from "@/app/serviceContext";
import { getDateFormatter } from "@/i18n/server";
import { can } from "@/policy/policy";
import { getPlayer } from "@/services/players";

export default async function PlayerPage({ params }: PageProps<"/players/[id]">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const { player, canEdit } = await guarded(async () => {
    const context = await requestContext();
    return { player: await getPlayer(context, id), canEdit: can(context.actor, "player:edit", context.settings) };
  });
  if (!player) notFound();
  const r = player.record;
  const [t, c, date] = await Promise.all([getTranslations("players"), getTranslations("common"), getDateFormatter()]);

  return (
    <main className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold">{player.firstName} {player.lastName}</h1>
        {player.nicknames && <p className="opacity-70">“{player.nicknames}”</p>}
        <p className="text-sm opacity-70">{player.rank ? t("rank", { rank: player.rank }) : t("unranked")}{player.birthDate ? ` ${t("born", { date: date(player.birthDate) })}` : ""}</p>
        {canEdit && <Link href={`/players/${player.id}/edit`} className="text-sm underline-offset-4 hover:underline">{c("edit")}</Link>}
        {player.additionalInfo && <p className="mt-2 whitespace-pre-line">{player.additionalInfo}</p>}
      </header>

      <section>
        <h2 className="mb-2 text-xl font-semibold">{t("recordHeading")}</h2>
        <p className="text-sm">
          {t("record", { games: r.games, wins: r.wins, otw: r.overtimeWins, otl: r.overtimeLosses, losses: r.losses, gf: r.goalsFor, ga: r.goalsAgainst })}
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold">{t("historyHeading")}</h2>
        {player.history.length === 0 ? (
          <p className="opacity-70">{t("noResults")}</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-current/20 opacity-70">
              <tr><th className="py-1 pr-2">{t("tournament")}</th><th className="pr-2">{t("team")}</th><th className="pr-2 text-right">{t("place")}</th><th className="text-right">{t("points")}</th></tr>
            </thead>
            <tbody>
              {player.history.map((h) => (
                <tr key={h.tournamentId} className="border-b border-current/10">
                  <td className="py-1 pr-2">
                    <Link href={`/tournaments/${h.tournamentId}`} className="underline-offset-4 hover:underline">{h.tournament}</Link>
                    <span className="ml-2 opacity-60">{date(h.startDate)}{h.official ? "" : ` · ${t("unofficial")}`}</span>
                  </td>
                  <td className="pr-2">{h.team ?? ""}</td>
                  <td className="pr-2 text-right">{h.disqualified ? t("disqualified") : h.compensation ? t("didNotPlay") : h.rank}</td>
                  <td className="text-right">{h.points}{h.compensation ? ` (${t("compensation")})` : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}

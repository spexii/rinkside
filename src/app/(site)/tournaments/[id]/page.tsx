import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { guarded, requestContext } from "@/app/serviceContext";
import { getDateFormatter } from "@/i18n/server";
import { roundKey } from "@/i18n/rounds";
import { can } from "@/policy/policy";
import { listGames } from "@/services/games";
import { listMedia } from "@/services/media";
import { getTournament } from "@/services/tournaments";
import { Gallery } from "./Gallery";


export default async function TournamentPage({ params }: PageProps<"/tournaments/[id]">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const { view, canEdit, canManageMedia, media } = await guarded(async () => {
    const context = await requestContext();
    const view = await getTournament(context, id);
    // The media and the names of the games, for the gallery
    const items = view ? await listMedia(context, id) : [];
    const names = items.some((m) => m.gameId !== null) ? new Map((await listGames(context, id)).map((g) => [g.id, `${g.home.name} – ${g.away.name}`])) : new Map<number, string>();
    return {
      view,
      media: items.map((item) => ({ item, game: item.gameId === null ? null : (names.get(item.gameId) ?? "A game") })),
      canEdit: can(context.actor, "tournament:edit", context.settings),
      canManageMedia: can(context.actor, "media:manage", context.settings),
    };
  });
  if (!view) notFound();
  const { tournament: t } = view;
  const hasBracket = t.format !== "manual" || view.playoffRounds.length > 0;
  const [tr, rounds, date] = await Promise.all([getTranslations("tournaments"), getTranslations("rounds"), getDateFormatter()]);
  const suffix = (winType: number) => (winType === 2 ? ` ${tr("suffixOT")}` : winType === 3 ? ` ${tr("suffixSO")}` : winType === 4 ? ` (${tr("suffixWalkover")})` : "");

  return (
    <main className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold">{t.name}</h1>
        <p className="text-sm opacity-70">
          {date(t.startDate)}{t.endDate && t.endDate !== t.startDate ? ` – ${date(t.endDate)}` : ""} · {t.place} · {t.game} · {t.console}
          {t.official ? "" : ` · ${tr("unofficial")}`}{t.closed ? ` · ${tr("closedShort")}` : ""}
        </p>
        {(canEdit || canManageMedia || hasBracket) && (
          <p className="flex gap-4 text-sm">
            {hasBracket && <Link href={`/tournaments/${t.id}/bracket`} className="underline-offset-4 hover:underline">{tr("linkBracket")}</Link>}
            {canManageMedia && <Link href={`/tournaments/${t.id}/media`} className="underline-offset-4 hover:underline">{tr("linkMedia")}</Link>}
            {canEdit && (
              <>
                <Link href={`/tournaments/${t.id}/edit`} className="underline-offset-4 hover:underline">{tr("linkEdit")}</Link>
                <Link href={`/tournaments/${t.id}/entries`} className="underline-offset-4 hover:underline">{tr("linkEntries")}</Link>
                <Link href={`/tournaments/${t.id}/games`} className="underline-offset-4 hover:underline">{tr("linkGames")}</Link>
                <Link href={`/tournaments/${t.id}/close`} className="underline-offset-4 hover:underline">{tr("linkClose")}</Link>
              </>
            )}
          </p>
        )}
        {t.info && <p className="mt-2 whitespace-pre-line">{t.info}</p>}
      </header>

      {media.length > 0 && (
        <section>
          <h2 className="mb-2 text-xl font-semibold">{tr("mediaHeading")}</h2>
          <Gallery items={media} />
        </section>
      )}

      {view.results.length > 0 && (
        <section>
          <h2 className="mb-2 text-xl font-semibold">{tr("finalStandings")}</h2>
          <ol className="grid gap-1 sm:grid-cols-2">
            {view.results.map((r) => (
              <li key={r.rank} className="flex gap-2">
                <span className="w-8 text-right opacity-70">{r.rank}.</span>
                <span>{r.name}</span>
                <span className="ml-auto text-sm opacity-70">{r.compensation ? `${tr("compensationPrefix")} ` : ""}{tr("pts", { points: r.points })}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {view.divisions.map((d) => (
        <section key={d.division}>
          <h2 className="mb-2 text-xl font-semibold">
            {view.divisions.length > 1 ? tr("division", { n: d.division }) : tr("standings")}
            <span className="ml-3 text-sm font-normal opacity-70">{tr("gamesPlayed", { played: d.gamesPlayed, total: d.gamesTotal })}</span>
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-current/20 opacity-70">
                <tr>
                  <th className="py-1 pr-2">#</th><th className="pr-2">{tr("colPlayer")}</th><th className="pr-2">{tr("colTeam")}</th>
                  <th className="pr-2 text-right">{tr("colGP")}</th><th className="pr-2 text-right">{tr("colW")}</th><th className="pr-2 text-right">{tr("colOTW")}</th>
                  <th className="pr-2 text-right">{tr("colOTL")}</th><th className="pr-2 text-right">{tr("colL")}</th>
                  <th className="pr-2 text-right">{tr("colGF")}</th><th className="pr-2 text-right">{tr("colGA")}</th><th className="pr-2 text-right">{tr("colDiff")}</th>
                  <th className="text-right">{tr("colPts")}</th>
                </tr>
              </thead>
              <tbody>
                {d.rows.map((r) => (
                  <tr key={r.id} className={`border-b border-current/10 ${r.disqualified ? "opacity-50" : ""}`}>
                    <td className="py-1 pr-2">{r.place}</td>
                    <td className="pr-2">{r.name}{r.disqualified ? ` (${tr("disqualified")})` : ""}</td>
                    <td className="pr-2">{r.team?.initials ?? ""}</td>
                    <td className="pr-2 text-right">{r.games}</td><td className="pr-2 text-right">{r.wins}</td>
                    <td className="pr-2 text-right">{r.overtimeWins}</td><td className="pr-2 text-right">{r.overtimeLosses}</td>
                    <td className="pr-2 text-right">{r.losses}</td><td className="pr-2 text-right">{r.goalsFor}</td>
                    <td className="pr-2 text-right">{r.goalsAgainst}</td><td className="pr-2 text-right">{r.goalDiff}</td>
                    <td className="text-right font-semibold">{r.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}

      {view.voidedGames.length > 0 && (
        <section className="flex flex-col gap-1 text-sm">
          <h2 className="text-xl font-semibold">{tr("voidedHeading")}</h2>
          <ul className="flex flex-col gap-1 opacity-80">
            {view.voidedGames.map((g) => (
              <li key={g.id}>{tr("voidedLine", { round: roundKey(g.gameType) ? rounds(roundKey(g.gameType)!) : "", home: g.home, away: g.away, reason: g.reason ?? "" })}</li>
            ))}
          </ul>
        </section>
      )}
      {view.playoffRounds.length > 0 && (
        <section className="flex flex-col gap-6">
          <h2 className="text-xl font-semibold">{tr("playoffs")}</h2>
          {view.playoffRounds.map((round) => (
            <div key={round.gameType}>
              <h3 className="mb-2 font-semibold">
                {roundKey(round.gameType) ? rounds(roundKey(round.gameType)!) : ""}
                {round.bestOf > 1 && <span className="ml-2 text-sm font-normal opacity-70">{tr("bestOf", { n: round.bestOf })}</span>}
              </h3>
              <ul className="grid gap-3 sm:grid-cols-2">
                {round.series.map((s) => (
                  <li key={`${s.first.playerId}-${s.second.playerId}`} className="rounded border border-current/15 p-3 text-sm">
                    {[s.first, s.second].map((p) => (
                      <div key={p.playerId} className={`flex justify-between ${s.winnerId === p.playerId ? "font-bold" : s.winnerId !== null ? "opacity-60" : ""}`}>
                        <span>{p.name}</span>
                        <span className="font-mono">{p.wins}</span>
                      </div>
                    ))}
                    <ul className="mt-2 border-t border-current/10 pt-2 text-xs opacity-70">
                      {s.games.map((g) => (
                        <li key={g.id}>
                          {g.home.name} {g.closed ? `${g.homeScore} – ${g.awayScore}${suffix(g.winType)}` : "–"} {g.away.name}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      {view.entries.length === 0 && <p className="opacity-70">{tr("noPlayers")}</p>}
    </main>
  );
}

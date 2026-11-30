import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { guarded, requestContext } from "@/app/serviceContext";
import { can } from "@/policy/policy";
import { getDateFormatter, titled } from "@/i18n/server";
import { listTournaments } from "@/services/tournaments";

export const generateMetadata = titled("tournaments");

export default async function TournamentsPage() {
  const [tr, date] = await Promise.all([getTranslations("tournaments"), getDateFormatter()]);
  const { tournaments, canCreate } = await guarded(async () => {
    const context = await requestContext();
    return { tournaments: await listTournaments(context), canCreate: can(context.actor, "tournament:create", context.settings) };
  });

  return (
    <main className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between">
        <h1 className="text-3xl font-bold">{tr("title")}</h1>
        {canCreate && <Link href="/tournaments/new" className="text-sm underline-offset-4 hover:underline">{tr("new")}</Link>}
      </div>
      {tournaments.length === 0 ? (
        <p className="opacity-70">{tr("none")}</p>
      ) : (
        <ul className="divide-y divide-current/15">
          {tournaments.map((t) => (
            <li key={t.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-3">
              <Link href={`/tournaments/${t.id}`} className="text-lg font-semibold underline-offset-4 hover:underline">{t.name}</Link>
              <span className="text-sm opacity-70">{date(t.startDate)} · {t.place} · {tr("players", { count: t.entries })}{t.official ? "" : ` · ${tr("unofficial")}`}</span>
              <span className="ml-auto text-sm">
                {t.winner ? tr("winner", { name: t.winner.name }) : t.closed ? tr("closedState") : tr("inProgress")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { guarded, requestContext } from "@/app/serviceContext";
import { can } from "@/policy/policy";
import { titled } from "@/i18n/server";
import { listPlayers } from "@/services/players";

export const generateMetadata = titled("players");

export default async function PlayersPage() {
  const t = await getTranslations("players");
  const { players, canCreate } = await guarded(async () => {
    const context = await requestContext();
    return { players: await listPlayers(context), canCreate: can(context.actor, "player:create", context.settings) };
  });

  return (
    <main className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between">
        <h1 className="text-3xl font-bold">{t("title")}</h1>
        {canCreate && <Link href="/players/new" className="text-sm underline-offset-4 hover:underline">{t("add")}</Link>}
      </div>
      {players.length === 0 ? (
        <p className="opacity-70">{t("none")}</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="border-b border-current/20 opacity-70">
            <tr><th className="py-1 pr-2">{t("player")}</th><th className="pr-2 text-right">{t("ranking")}</th><th className="pr-2 text-right">{t("tournaments")}</th><th className="text-right">{t("titles")}</th></tr>
          </thead>
          <tbody>
            {players.map((p) => (
              <tr key={p.id} className="border-b border-current/10">
                <td className="py-1 pr-2">
                  <Link href={`/players/${p.id}`} className="underline-offset-4 hover:underline">{p.name}</Link>
                  {p.nicknames && <span className="ml-2 opacity-60">“{p.nicknames}”</span>}
                </td>
                <td className="pr-2 text-right">{p.rank ?? "–"}</td>
                <td className="pr-2 text-right">{p.tournaments}</td>
                <td className="text-right">{p.titles}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}

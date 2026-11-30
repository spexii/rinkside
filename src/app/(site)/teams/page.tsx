import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { guarded, requestContext } from "@/app/serviceContext";
import { can } from "@/policy/policy";
import { titled } from "@/i18n/server";
import { listTeams } from "@/services/stats";

export const generateMetadata = titled("teams");

export default async function TeamsPage() {
  const t = await getTranslations("teams");
  const { teams, canManage } = await guarded(async () => {
    const context = await requestContext();
    return { teams: await listTeams(context), canManage: can(context.actor, "team:manage", context.settings) };
  });

  return (
    <main className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between">
        <h1 className="text-3xl font-bold">{t("title")}</h1>
        {canManage && <Link href="/teams/new" className="text-sm underline-offset-4 hover:underline">{t("add")}</Link>}
      </div>
      {teams.length === 0 ? (
        <p className="opacity-70">{t("none")}</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="border-b border-current/20 opacity-70">
            <tr><th className="py-1 pr-2">{t("team")}</th><th className="pr-2">{t("initials")}</th><th className="text-right">{t("picked")}</th></tr>
          </thead>
          <tbody>
            {teams.map((team) => (
              <tr key={team.id} className="border-b border-current/10">
                <td className="py-1 pr-2">
                  {team.city} {team.name}
                  {canManage && <Link href={`/teams/${team.id}/edit`} className="ml-2 text-xs opacity-70 underline-offset-4 hover:underline">{t("edit")}</Link>}
                </td><td className="pr-2">{team.initials}</td><td className="text-right">{team.picks}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}

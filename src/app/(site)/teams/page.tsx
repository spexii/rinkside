import Link from "next/link";
import { guarded, requestContext } from "@/app/serviceContext";
import { can } from "@/policy/policy";
import { listTeams } from "@/services/stats";

export const metadata = { title: "Teams" };

export default async function TeamsPage() {
  const { teams, canManage } = await guarded(async () => {
    const context = await requestContext();
    return { teams: await listTeams(context), canManage: can(context.actor, "team:manage", context.settings) };
  });

  return (
    <main className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between">
        <h1 className="text-3xl font-bold">Teams</h1>
        {canManage && <Link href="/teams/new" className="text-sm underline-offset-4 hover:underline">Add a team</Link>}
      </div>
      {teams.length === 0 ? (
        <p className="opacity-70">No teams yet.</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="border-b border-current/20 opacity-70">
            <tr><th className="py-1 pr-2">Team</th><th className="pr-2">Initials</th><th className="text-right">Picked</th></tr>
          </thead>
          <tbody>
            {teams.map((t) => (
              <tr key={t.id} className="border-b border-current/10">
                <td className="py-1 pr-2">
                  {t.city} {t.name}
                  {canManage && <Link href={`/teams/${t.id}/edit`} className="ml-2 text-xs opacity-70 underline-offset-4 hover:underline">edit</Link>}
                </td><td className="pr-2">{t.initials}</td><td className="text-right">{t.picks}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}

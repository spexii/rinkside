import { guarded, requestContext } from "@/app/serviceContext";
import { listTeams } from "@/services/stats";

export const metadata = { title: "Teams" };

export default async function TeamsPage() {
  const teams = await guarded(async () => listTeams(await requestContext()));

  return (
    <main className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold">Teams</h1>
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
                <td className="py-1 pr-2">{t.city} {t.name}</td><td className="pr-2">{t.initials}</td><td className="text-right">{t.picks}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}

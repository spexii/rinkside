import Link from "next/link";
import { guarded, requestContext } from "@/app/serviceContext";
import { getTrophies } from "@/services/stats";

export const metadata = { title: "Trophies" };

export default async function TrophiesPage() {
  const trophies = await guarded(async () => getTrophies(await requestContext()));

  return (
    <main className="flex flex-col gap-8">
      <h1 className="text-3xl font-bold">Trophies</h1>
      {trophies.tournaments.length === 0 ? (
        <p className="opacity-70">No trophies yet.</p>
      ) : (
        <>
          <section>
            <h2 className="mb-2 text-xl font-semibold">Players</h2>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-current/20 opacity-70">
                <tr><th className="py-1 pr-2">Player</th><th className="pr-2 text-right" title="Gold">🥇</th><th className="pr-2 text-right" title="Silver">🥈</th><th className="pr-2 text-right" title="Bronze">🥉</th><th className="text-right" title="Most goals in the regular season">Goals</th></tr>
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
            <h2 className="mb-2 text-xl font-semibold">Tournaments</h2>
            <ul className="flex flex-col gap-3 text-sm">
              {trophies.tournaments.map((t) => (
                <li key={t.tournamentId}>
                  <Link href={`/tournaments/${t.tournamentId}`} className="font-semibold underline-offset-4 hover:underline">{t.name}</Link>
                  <span className="ml-2 opacity-60">{t.startDate}</span>
                  <div>🥇 {t.gold ?? "–"} · 🥈 {t.silver ?? "–"} · 🥉 {t.bronze ?? "–"}{t.topScorers.length > 0 ? ` · Most goals: ${t.topScorers.join(", ")}` : ""}</div>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </main>
  );
}

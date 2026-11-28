import Link from "next/link";
import { guarded, requestContext } from "@/app/serviceContext";
import { getRanking } from "@/services/rankings";

export const metadata = { title: "Ranking" };

export default async function RankingPage() {
  const view = await guarded(async () => getRanking(await requestContext()));

  return (
    <main className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold">All-time ranking</h1>
      <p className="text-sm opacity-70">
        From the last {view.window.length} official tournaments: {view.window.map((w) => `${w.name} ${Math.round(w.weight * 100)}%`).join(", ") || "none yet"}.
      </p>
      {view.rows.length > 0 && (
        <table className="w-full text-left text-sm">
          <thead className="border-b border-current/20 opacity-70">
            <tr><th className="py-1 pr-2">#</th><th className="pr-2">Player</th><th className="pr-2 text-right">Change</th><th className="text-right">Points</th></tr>
          </thead>
          <tbody>
            {view.rows.map((r) => (
              <tr key={r.id} className="border-b border-current/10">
                <td className="py-1 pr-2">{r.rank}</td>
                <td className="pr-2"><Link href={`/players/${r.id}`} className="underline-offset-4 hover:underline">{r.name}</Link></td>
                <td className="pr-2 text-right">{r.change === null ? "new" : r.change > 0 ? `▲ ${r.change}` : r.change < 0 ? `▼ ${-r.change}` : "–"}</td>
                <td className="text-right font-semibold">{Math.round(r.totalPoints)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}

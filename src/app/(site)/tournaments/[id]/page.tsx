import { notFound } from "next/navigation";
import { guarded, requestContext } from "@/app/serviceContext";
import { getTournament } from "@/services/tournaments";

const ROUNDS: Record<number, string> = { 99: "Wild card", 5: "Eighthfinals", 4: "Quarterfinals", 3: "Semifinals", 2: "Bronze game", 1: "Final" };
const ROUND_ORDER = [99, 5, 4, 3, 2, 1];
const WIN_SUFFIX: Record<number, string> = { 2: " OT", 3: " SO", 4: " (walkover)" };

export default async function TournamentPage({ params }: PageProps<"/tournaments/[id]">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const view = await guarded(async () => getTournament(await requestContext(), id));
  if (!view) notFound();
  const { tournament: t } = view;

  return (
    <main className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold">{t.name}</h1>
        <p className="text-sm opacity-70">
          {t.startDate}{t.endDate && t.endDate !== t.startDate ? ` – ${t.endDate}` : ""} · {t.place} · {t.game} on {t.console}
          {t.official ? "" : " · unofficial"}{t.closed ? " · closed" : ""}
        </p>
        {t.info && <p className="mt-2 whitespace-pre-line">{t.info}</p>}
      </header>

      {view.results.length > 0 && (
        <section>
          <h2 className="mb-2 text-xl font-semibold">Final standings</h2>
          <ol className="grid gap-1 sm:grid-cols-2">
            {view.results.map((r) => (
              <li key={r.rank} className="flex gap-2">
                <span className="w-8 text-right opacity-70">{r.rank}.</span>
                <span>{r.name}</span>
                <span className="ml-auto text-sm opacity-70">{r.compensation ? "compensation " : ""}{r.points} pts</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {view.divisions.map((d) => (
        <section key={d.division}>
          <h2 className="mb-2 text-xl font-semibold">
            {view.divisions.length > 1 ? `Division ${d.division}` : "Standings"}
            <span className="ml-3 text-sm font-normal opacity-70">{d.gamesPlayed}/{d.gamesTotal} games played</span>
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-current/20 opacity-70">
                <tr>
                  <th className="py-1 pr-2">#</th><th className="pr-2">Player</th><th className="pr-2">Team</th>
                  <th className="pr-2 text-right">GP</th><th className="pr-2 text-right">W</th><th className="pr-2 text-right">OTW</th>
                  <th className="pr-2 text-right">OTL</th><th className="pr-2 text-right">L</th>
                  <th className="pr-2 text-right">GF</th><th className="pr-2 text-right">GA</th><th className="pr-2 text-right">+/-</th>
                  <th className="text-right">Pts</th>
                </tr>
              </thead>
              <tbody>
                {d.rows.map((r) => (
                  <tr key={r.id} className={`border-b border-current/10 ${r.disqualified ? "opacity-50" : ""}`}>
                    <td className="py-1 pr-2">{r.place}</td>
                    <td className="pr-2">{r.name}{r.disqualified ? " (disqualified)" : ""}</td>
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

      {ROUND_ORDER.filter((type) => view.playoffGames.some((g) => g.gameType === type)).map((type) => (
        <section key={type}>
          <h2 className="mb-2 text-xl font-semibold">{ROUNDS[type]}</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {view.playoffGames.filter((g) => g.gameType === type).map((g) => (
              <li key={g.id} className="flex gap-3">
                <span className="w-1/3 text-right">{g.home.name}</span>
                <span className="font-mono">{g.closed ? `${g.homeScore} – ${g.awayScore}${WIN_SUFFIX[g.winType] ?? ""}` : "not played"}</span>
                <span>{g.away.name}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {view.entries.length === 0 && <p className="opacity-70">No players yet.</p>}
    </main>
  );
}

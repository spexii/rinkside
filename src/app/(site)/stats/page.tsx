import Link from "next/link";
import { guarded, requestContext } from "@/app/serviceContext";
import { getStats, type PlayerStatsRow, type StatsPhase } from "@/services/stats";

export const metadata = { title: "Stats" };

type Column = { key: string; label: string; title: string; value: (r: PlayerStatsRow) => number | string | null; format?: (n: number) => string };

const one = (n: number) => n.toFixed(2);
const pct = (n: number) => `${n.toFixed(1)} %`;

const COLUMNS: Column[] = [
  { key: "name", label: "Player", title: "Player", value: (r) => r.name },
  { key: "games", label: "GP", title: "Games played", value: (r) => r.games },
  { key: "wins", label: "W", title: "Wins in regulation", value: (r) => r.wins },
  { key: "otw", label: "OTW", title: "Overtime and shootout wins", value: (r) => r.overtimeWins },
  { key: "otl", label: "OTL", title: "Overtime and shootout losses", value: (r) => r.overtimeLosses },
  { key: "losses", label: "L", title: "Losses in regulation", value: (r) => r.losses },
  { key: "winpct", label: "W%", title: "Win percent", value: (r) => r.winPercent, format: pct },
  { key: "gf", label: "GF", title: "Goals for", value: (r) => r.goalsFor },
  { key: "ga", label: "GA", title: "Goals against", value: (r) => r.goalsAgainst },
  { key: "gfpg", label: "GF/G", title: "Goals for per game", value: (r) => r.goalsForPerGame, format: one },
  { key: "gapg", label: "GA/G", title: "Goals against per game", value: (r) => r.goalsAgainstPerGame, format: one },
  { key: "pts", label: "Pts", title: "Points", value: (r) => r.points },
  { key: "ptspg", label: "Pts/G", title: "Points per game", value: (r) => r.pointsPerGame, format: one },
  { key: "so", label: "SO", title: "Shutouts", value: (r) => r.shutouts },
  { key: "shots", label: "S/G", title: "Shots per game", value: (r) => r.shotsPerGame, format: one },
  { key: "hits", label: "H/G", title: "Hits per game", value: (r) => r.hitsPerGame, format: one },
  { key: "pim", label: "PIM/G", title: "Penalty minutes per game", value: (r) => r.penaltyMinutesPerGame, format: one },
  { key: "sh%", label: "S%", title: "Shooting percent", value: (r) => r.shootingPercent, format: pct },
  { key: "fo%", label: "FO%", title: "Faceoff percent", value: (r) => r.faceoffPercent, format: pct },
  { key: "pp%", label: "PP%", title: "Power play percent", value: (r) => r.powerPlayPercent, format: pct },
  { key: "pk%", label: "PK%", title: "Penalty kill percent", value: (r) => r.penaltyKillPercent, format: pct },
];

export default async function StatsPage({ searchParams }: PageProps<"/stats">) {
  const query = await searchParams;
  const one1 = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const phase: StatsPhase = one1(query.phase) === "playoffs" ? "playoffs" : "regular";
  const sort = COLUMNS.find((c) => c.key === one1(query.sort)) ?? COLUMNS[0];
  const asked = one1(query.dir);
  const dir = asked === "asc" || asked === "desc" ? asked : sort.key === "name" ? "asc" : "desc";

  const rows = await guarded(async () => getStats(await requestContext(), phase));
  const sorted = [...rows].sort((x, y) => {
    const a = sort.value(x);
    const b = sort.value(y);
    // Nothing to show always goes last
    if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
    const order = typeof a === "string" ? a.localeCompare(b as string) : a - (b as number);
    return dir === "asc" ? order : -order;
  });

  const link = (over: Record<string, string>) => `/stats?${new URLSearchParams({ phase, sort: sort.key, dir, ...over })}`;

  return (
    <main className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold">Stats</h1>
      <p className="text-sm opacity-70">Official tournaments, from the games that count. Averages of shots, hits and so on use only the tournaments that collected them.</p>
      <div className="flex gap-4 text-sm">
        <Link href={link({ phase: "regular" })} className={phase === "regular" ? "font-semibold underline" : "underline-offset-4 hover:underline"}>Regular season</Link>
        <Link href={link({ phase: "playoffs" })} className={phase === "playoffs" ? "font-semibold underline" : "underline-offset-4 hover:underline"}>Playoffs</Link>
      </div>
      {sorted.length === 0 ? (
        <p className="opacity-70">No games yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-current/20 opacity-70">
              <tr>
                {COLUMNS.map((c) => (
                  <th key={c.key} title={c.title} className={`py-1 pr-3 whitespace-nowrap ${c.key === "name" ? "" : "text-right"}`}>
                    <Link href={link({ sort: c.key, dir: c.key === sort.key && dir === "desc" ? "asc" : c.key === sort.key ? "desc" : c.key === "name" ? "asc" : "desc" })}>
                      {c.label}{c.key === sort.key ? (dir === "asc" ? " ▲" : " ▼") : ""}
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map((r) => (
                <tr key={r.playerId} className="border-b border-current/10">
                  {COLUMNS.map((c) => {
                    const v = c.value(r);
                    return (
                      <td key={c.key} className={`py-1 pr-3 ${c.key === "name" ? "whitespace-nowrap" : "text-right"}`}>
                        {c.key === "name" ? <Link href={`/players/${r.playerId}`} className="underline-offset-4 hover:underline">{v}</Link> : v === null ? "–" : c.format ? c.format(v as number) : v}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}

import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { guarded, requestContext } from "@/app/serviceContext";
import { titled } from "@/i18n/server";
import type messages from "../../../../messages/en.json";
import { getStats, type PlayerStatsRow, type StatsPhase } from "@/services/stats";

export const generateMetadata = titled("stats");

type Column = { key: string; id: keyof (typeof messages)["stats"]["cols"];  value: (r: PlayerStatsRow) => number | string | null; format?: (n: number) => string };

const one = (n: number) => n.toFixed(2);
const pct = (n: number) => `${n.toFixed(1)} %`;

const COLUMNS: Column[] = [
  { key: "name", id: "name", value: (r) => r.name },
  { key: "games", id: "games", value: (r) => r.games },
  { key: "wins", id: "wins", value: (r) => r.wins },
  { key: "otw", id: "otw", value: (r) => r.overtimeWins },
  { key: "otl", id: "otl", value: (r) => r.overtimeLosses },
  { key: "losses", id: "losses", value: (r) => r.losses },
  { key: "winpct", id: "winPct", value: (r) => r.winPercent, format: pct },
  { key: "gf", id: "gf", value: (r) => r.goalsFor },
  { key: "ga", id: "ga", value: (r) => r.goalsAgainst },
  { key: "gfpg", id: "gfpg", value: (r) => r.goalsForPerGame, format: one },
  { key: "gapg", id: "gapg", value: (r) => r.goalsAgainstPerGame, format: one },
  { key: "pts", id: "pts", value: (r) => r.points },
  { key: "ptspg", id: "ptspg", value: (r) => r.pointsPerGame, format: one },
  { key: "so", id: "so", value: (r) => r.shutouts },
  { key: "shots", id: "shots", value: (r) => r.shotsPerGame, format: one },
  { key: "hits", id: "hits", value: (r) => r.hitsPerGame, format: one },
  { key: "pim", id: "pim", value: (r) => r.penaltyMinutesPerGame, format: one },
  { key: "sh%", id: "shPct", value: (r) => r.shootingPercent, format: pct },
  { key: "fo%", id: "foPct", value: (r) => r.faceoffPercent, format: pct },
  { key: "pp%", id: "ppPct", value: (r) => r.powerPlayPercent, format: pct },
  { key: "pk%", id: "pkPct", value: (r) => r.penaltyKillPercent, format: pct },
];

export default async function StatsPage({ searchParams }: PageProps<"/stats">) {
  const query = await searchParams;
  const one1 = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const phase: StatsPhase = one1(query.phase) === "playoffs" ? "playoffs" : "regular";
  const sort = COLUMNS.find((c) => c.key === one1(query.sort)) ?? COLUMNS[0];
  const asked = one1(query.dir);
  const dir = asked === "asc" || asked === "desc" ? asked : sort.key === "name" ? "asc" : "desc";

  const t = await getTranslations("stats");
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
      <h1 className="text-3xl font-bold">{t("title")}</h1>
      <p className="text-sm opacity-70">{t("intro")}</p>
      <div className="flex gap-4 text-sm">
        <Link href={link({ phase: "regular" })} className={phase === "regular" ? "font-semibold underline" : "underline-offset-4 hover:underline"}>{t("regular")}</Link>
        <Link href={link({ phase: "playoffs" })} className={phase === "playoffs" ? "font-semibold underline" : "underline-offset-4 hover:underline"}>{t("playoffs")}</Link>
      </div>
      {sorted.length === 0 ? (
        <p className="opacity-70">{t("none")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-current/20 opacity-70">
              <tr>
                {COLUMNS.map((c) => (
                  <th key={c.key} title={t(`cols.${c.id}.title`)} className={`py-1 pr-3 whitespace-nowrap ${c.key === "name" ? "" : "text-right"}`}>
                    <Link href={link({ sort: c.key, dir: c.key === sort.key && dir === "desc" ? "asc" : c.key === sort.key ? "desc" : c.key === "name" ? "asc" : "desc" })}>
                      {t(`cols.${c.id}.label`)}{c.key === sort.key ? (dir === "asc" ? " ▲" : " ▼") : ""}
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

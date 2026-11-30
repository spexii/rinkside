import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { guarded, requestContext } from "@/app/serviceContext";
import { players, teams, tournamentEntries, tournaments } from "@/db/schema";
import { titled } from "@/i18n/server";
import { require } from "@/services/context";
import { AddEntry, EntryRow, Tools } from "./EntryForms";

export const generateMetadata = titled("entries");

export default async function EntriesPage({ params }: PageProps<"/tournaments/[id]/entries">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const data = await guarded(async () => {
    const context = await requestContext();
    require(context, "tournament:entries");
    const { db } = context;
    const [t] = await db.select().from(tournaments).where(eq(tournaments.id, id));
    if (!t) return null;
    const entries = await db
      .select({ playerId: players.id, first: players.firstName, last: players.lastName, division: tournamentEntries.division, teamId: tournamentEntries.teamId, disqualified: tournamentEntries.disqualified, pickOrder: tournamentEntries.pickOrder })
      .from(tournamentEntries)
      .innerJoin(players, eq(players.id, tournamentEntries.playerId))
      .where(eq(tournamentEntries.tournamentId, id))
      .orderBy(asc(tournamentEntries.division), asc(players.lastName), asc(players.firstName));
    const everyone = await db.select().from(players).orderBy(asc(players.lastName), asc(players.firstName));
    const allTeams = await db.select().from(teams).orderBy(asc(teams.city));
    return { t, entries, everyone, allTeams };
  });
  if (!data) notFound();
  const { t, entries, everyone, allTeams } = data;
  const tr = await getTranslations("entries");
  const taken = new Set(entries.map((e) => e.playerId));
  const teamOptions = allTeams.map((x) => ({ id: x.id, label: `${x.city} ${x.name}` }));

  return (
    <main className="flex flex-col gap-6">
      <header>
        <h1 className="text-3xl font-bold">{tr("title", { name: t.name })}</h1>
        <Link href={`/tournaments/${t.id}`} className="text-sm underline-offset-4 hover:underline">{tr("back")}</Link>
      </header>
      {t.closed ? (
        <p className="opacity-70">{tr("closed")}</p>
      ) : (
        <>
          <p className="text-sm opacity-70">{tr("count", { count: entries.length, limit: t.playerLimit ?? "none" })}</p>
          <Tools tournamentId={t.id} />
          <AddEntry
            tournamentId={t.id}
            divisions={t.divisions}
            teams={teamOptions}
            players={everyone.filter((p) => !taken.has(p.id)).map((p) => ({ id: p.id, label: `${p.firstName} ${p.lastName}` }))}
          />
          <div className="divide-y divide-current/15">
            {entries.map((e) => (
              <EntryRow
                key={e.playerId}
                tournamentId={t.id}
                divisions={t.divisions}
                teams={teamOptions}
                entry={{ playerId: e.playerId, name: `${e.first} ${e.last}`, division: e.division, teamId: e.teamId, disqualified: e.disqualified, pickOrder: e.pickOrder }}
              />
            ))}
          </div>
        </>
      )}
    </main>
  );
}

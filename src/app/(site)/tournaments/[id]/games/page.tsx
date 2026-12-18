import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { guarded, requestContext } from "@/app/serviceContext";
import { players, tournamentEntries, tournaments } from "@/db/schema";
import { roundKey } from "@/i18n/rounds";
import { titled } from "@/i18n/server";
import { getPhotoReader } from "@/photoReader/anthropic";
import { require } from "@/services/context";
import { listGames } from "@/services/games";
import { AddGame, GameRow } from "./GameForms";

export const generateMetadata = titled("games");

export default async function GamesPage({ params }: PageProps<"/tournaments/[id]/games">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const canReadPhotos = getPhotoReader() !== null;
  const data = await guarded(async () => {
    const context = await requestContext();
    require(context, "game:edit");
    const [t] = await context.db.select().from(tournaments).where(eq(tournaments.id, id));
    if (!t) return null;
    const games = await listGames(context, id);
    const entrants = await context.db
      .select({ id: players.id, first: players.firstName, last: players.lastName })
      .from(tournamentEntries)
      .innerJoin(players, eq(players.id, tournamentEntries.playerId))
      .where(eq(tournamentEntries.tournamentId, id))
      .orderBy(asc(players.lastName), asc(players.firstName));
    return { t, games, entrants };
  });
  if (!data) notFound();
  const { t, games, entrants } = data;
  const [tr, rounds, entriesT] = await Promise.all([getTranslations("games"), getTranslations("rounds"), getTranslations("tournaments")]);

  const groups = [
    ...Array.from({ length: t.divisions }, (_, i) => ({ title: t.divisions > 1 ? entriesT("division", { n: i + 1 }) : rounds("regular"), games: games.filter((g) => g.gameType === 0 && g.division === i + 1) })),
    ...[99, 5, 4, 3, 2, 1].map((type) => ({ title: rounds(roundKey(type)!), games: games.filter((g) => g.gameType === type) })),
  ].filter((g) => g.games.length > 0);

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
          {groups.length === 0 && <p className="opacity-70">{tr("none")}</p>}
          {groups.map((group) => (
            <section key={group.title}>
              <h2 className="mb-1 text-xl font-semibold">{group.title}</h2>
              <div className="divide-y divide-current/10">
                {group.games.map((g) => (
                  <GameRow key={g.id} tournamentId={t.id} canReadPhotos={canReadPhotos} game={{ id: g.id, home: g.home.name, away: g.away.name, homeScore: g.homeScore, awayScore: g.awayScore, winType: g.winType, closed: g.closed, voided: g.voided, reason: g.reason, canVoid: g.gameType === 2, playedOn: g.playedOn, homeStats: g.homeStats, awayStats: g.awayStats }} />
                ))}
              </div>
            </section>
          ))}
          <section>
            <h2 className="mb-2 text-xl font-semibold">{tr("addHeading")}</h2>
            <AddGame tournamentId={t.id} divisions={t.divisions} players={entrants.map((p) => ({ id: p.id, label: `${p.first} ${p.last}` }))} />
          </section>
        </>
      )}
    </main>
  );
}

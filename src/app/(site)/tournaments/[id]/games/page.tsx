import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { guarded, requestContext } from "@/app/serviceContext";
import { players, tournamentEntries, tournaments } from "@/db/schema";
import { getPhotoReader } from "@/photoReader/anthropic";
import { require } from "@/services/context";
import { listGames } from "@/services/games";
import { AddGame, GameRow } from "./GameForms";

export const metadata = { title: "Games" };

const ROUNDS: Record<number, string> = { 99: "Wild card", 5: "Eighthfinals", 4: "Quarterfinals", 3: "Semifinals", 2: "Bronze game", 1: "Final" };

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

  const groups = [
    ...Array.from({ length: t.divisions }, (_, i) => ({ title: t.divisions > 1 ? `Division ${i + 1}` : "Regular season", games: games.filter((g) => g.gameType === 0 && g.division === i + 1) })),
    ...[99, 5, 4, 3, 2, 1].map((type) => ({ title: ROUNDS[type], games: games.filter((g) => g.gameType === type) })),
  ].filter((g) => g.games.length > 0);

  return (
    <main className="flex flex-col gap-6">
      <header>
        <h1 className="text-3xl font-bold">Games of {t.name}</h1>
        <Link href={`/tournaments/${t.id}`} className="text-sm underline-offset-4 hover:underline">Back to the tournament</Link>
      </header>
      {t.closed ? (
        <p className="opacity-70">The tournament is closed. An admin has to reopen it before games can change.</p>
      ) : (
        <>
          {groups.length === 0 && <p className="opacity-70">No games yet. Make the schedule on the entries page, or add games below.</p>}
          {groups.map((group) => (
            <section key={group.title}>
              <h2 className="mb-1 text-xl font-semibold">{group.title}</h2>
              <div className="divide-y divide-current/10">
                {group.games.map((g) => (
                  <GameRow key={g.id} tournamentId={t.id} canReadPhotos={canReadPhotos} game={{ id: g.id, home: g.home.name, away: g.away.name, homeScore: g.homeScore, awayScore: g.awayScore, winType: g.winType, closed: g.closed, playedOn: g.playedOn, homeStats: g.homeStats, awayStats: g.awayStats }} />
                ))}
              </div>
            </section>
          ))}
          <section>
            <h2 className="mb-2 text-xl font-semibold">Add a game</h2>
            <AddGame tournamentId={t.id} divisions={t.divisions} players={entrants.map((p) => ({ id: p.id, label: `${p.first} ${p.last}` }))} />
          </section>
        </>
      )}
    </main>
  );
}

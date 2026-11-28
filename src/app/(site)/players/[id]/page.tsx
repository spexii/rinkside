import Link from "next/link";
import { notFound } from "next/navigation";
import { guarded, requestContext } from "@/app/serviceContext";
import { can } from "@/policy/policy";
import { getPlayer } from "@/services/players";

export default async function PlayerPage({ params }: PageProps<"/players/[id]">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const { player, canEdit } = await guarded(async () => {
    const context = await requestContext();
    return { player: await getPlayer(context, id), canEdit: can(context.actor, "player:edit", context.settings) };
  });
  if (!player) notFound();
  const r = player.record;

  return (
    <main className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold">{player.firstName} {player.lastName}</h1>
        {player.nicknames && <p className="opacity-70">“{player.nicknames}”</p>}
        <p className="text-sm opacity-70">{player.rank ? `All-time ranking: ${player.rank}.` : "Not in the all-time ranking."}{player.birthDate ? ` Born ${player.birthDate}.` : ""}</p>
        {canEdit && <Link href={`/players/${player.id}/edit`} className="text-sm underline-offset-4 hover:underline">Edit</Link>}
        {player.additionalInfo && <p className="mt-2 whitespace-pre-line">{player.additionalInfo}</p>}
      </header>

      <section>
        <h2 className="mb-2 text-xl font-semibold">Record in official tournaments</h2>
        <p className="text-sm">
          {r.games} games: {r.wins} wins, {r.overtimeWins} overtime wins, {r.overtimeLosses} overtime losses, {r.losses} losses.
          Goals {r.goalsFor}–{r.goalsAgainst}.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold">Tournaments</h2>
        {player.history.length === 0 ? (
          <p className="opacity-70">No results yet.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-current/20 opacity-70">
              <tr><th className="py-1 pr-2">Tournament</th><th className="pr-2">Team</th><th className="pr-2 text-right">Place</th><th className="text-right">Points</th></tr>
            </thead>
            <tbody>
              {player.history.map((h) => (
                <tr key={h.tournamentId} className="border-b border-current/10">
                  <td className="py-1 pr-2">
                    <Link href={`/tournaments/${h.tournamentId}`} className="underline-offset-4 hover:underline">{h.tournament}</Link>
                    <span className="ml-2 opacity-60">{h.startDate}{h.official ? "" : " · unofficial"}</span>
                  </td>
                  <td className="pr-2">{h.team ?? ""}</td>
                  <td className="pr-2 text-right">{h.disqualified ? "disqualified" : h.compensation ? "did not play" : h.rank}</td>
                  <td className="text-right">{h.points}{h.compensation ? " (compensation)" : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}

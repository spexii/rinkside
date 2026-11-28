import Link from "next/link";
import { guarded, requestContext } from "@/app/serviceContext";
import { listTournaments } from "@/services/tournaments";

export const metadata = { title: "Tournaments" };

export default async function TournamentsPage() {
  const tournaments = await guarded(async () => listTournaments(await requestContext()));

  return (
    <main className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold">Tournaments</h1>
      {tournaments.length === 0 ? (
        <p className="opacity-70">No tournaments yet.</p>
      ) : (
        <ul className="divide-y divide-current/15">
          {tournaments.map((t) => (
            <li key={t.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-3">
              <Link href={`/tournaments/${t.id}`} className="text-lg font-semibold underline-offset-4 hover:underline">{t.name}</Link>
              <span className="text-sm opacity-70">{t.startDate} · {t.place} · {t.entries} players{t.official ? "" : " · unofficial"}</span>
              <span className="ml-auto text-sm">
                {t.winner ? `Winner: ${t.winner.name}` : t.closed ? "Closed" : "In progress"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { guarded, requestContext } from "@/app/serviceContext";
import { titled } from "@/i18n/server";
import { require } from "@/services/context";
import { listGames } from "@/services/games";
import { listMedia } from "@/services/media";
import { getTournament } from "@/services/tournaments";
import { MediaRow, Upload } from "./MediaManager";

export const generateMetadata = titled("media");

export default async function MediaPage({ params }: PageProps<"/tournaments/[id]/media">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const data = await guarded(async () => {
    const context = await requestContext();
    require(context, "media:manage");
    const view = await getTournament(context, id);
    if (!view) return null;
    return { view, items: await listMedia(context, id), games: await listGames(context, id) };
  });
  if (!data) notFound();
  const { view, items, games } = data;
  const t = await getTranslations("media");
  const label = new Map(games.map((g) => [g.id, `${g.home.name} – ${g.away.name}`]));
  const options = games.map((g) => ({ id: g.id, label: `${g.home.name} – ${g.away.name}` }));

  return (
    <main className="flex flex-col gap-6">
      <header>
        <h1 className="text-3xl font-bold">{t("title")}</h1>
        <p className="text-sm opacity-70"><Link href={`/tournaments/${id}`} className="underline underline-offset-4">{view.tournament.name}</Link></p>
      </header>
      <section>
        <h2 className="mb-2 text-xl font-semibold">{t("addHeading")}</h2>
        <Upload tournamentId={id} games={options} />
        <p className="mt-2 text-sm opacity-70">{t("help")}</p>
      </section>
      <section>
        <h2 className="mb-2 text-xl font-semibold">{t("whatThereIs")}</h2>
        {items.length === 0 ? (
          <p className="opacity-70">{t("nothing")}</p>
        ) : (
          <ul className="divide-y divide-current/10">
            {items.map((item) => <MediaRow key={item.id} item={item} game={item.gameId ? (label.get(item.gameId) ?? "A game") : null} />)}
          </ul>
        )}
      </section>
    </main>
  );
}

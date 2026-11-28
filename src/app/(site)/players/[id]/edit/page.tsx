import { notFound } from "next/navigation";
import { guarded, requestContext } from "@/app/serviceContext";
import { can } from "@/policy/policy";
import { require } from "@/services/context";
import { getPlayer } from "@/services/players";
import { PlayerForm } from "../../PlayerForm";

export const metadata = { title: "Edit player" };

export default async function EditPlayerPage({ params }: PageProps<"/players/[id]/edit">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const { player, canDelete } = await guarded(async () => {
    const context = await requestContext();
    require(context, "player:edit");
    return { player: await getPlayer(context, id), canDelete: can(context.actor, "player:delete", context.settings) };
  });
  if (!player) notFound();
  return (
    <main className="flex max-w-lg flex-col gap-4">
      <h1 className="text-3xl font-bold">Edit {player.firstName} {player.lastName}</h1>
      <PlayerForm player={{ ...player, canDelete }} />
    </main>
  );
}

import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { guarded, requestContext } from "@/app/serviceContext";
import { tournaments } from "@/db/schema";
import { can } from "@/policy/policy";
import { require } from "@/services/context";
import { TournamentForm } from "../../TournamentForm";

export const metadata = { title: "Edit tournament" };

export default async function EditTournamentPage({ params }: PageProps<"/tournaments/[id]/edit">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const { t, canDelete } = await guarded(async () => {
    const context = await requestContext();
    require(context, "tournament:edit");
    const [t] = await context.db.select().from(tournaments).where(eq(tournaments.id, id));
    return { t, canDelete: can(context.actor, "tournament:delete", context.settings) };
  });
  if (!t) notFound();
  return (
    <main className="flex max-w-2xl flex-col gap-4">
      <h1 className="text-3xl font-bold">Edit {t.name}</h1>
      {t.closed && <p className="text-sm opacity-70">The tournament is closed. An admin has to reopen it before it can be changed.</p>}
      <TournamentForm t={t} canDelete={canDelete} />
    </main>
  );
}

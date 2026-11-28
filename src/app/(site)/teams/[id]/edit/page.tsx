import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { guarded, requestContext } from "@/app/serviceContext";
import { teams } from "@/db/schema";
import { require } from "@/services/context";
import { TeamForm } from "../../TeamForm";

export const metadata = { title: "Edit team" };

export default async function EditTeamPage({ params }: PageProps<"/teams/[id]/edit">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const team = await guarded(async () => {
    const context = await requestContext();
    require(context, "team:manage");
    return (await context.db.select().from(teams).where(eq(teams.id, id)))[0];
  });
  if (!team) notFound();
  return (
    <main className="flex max-w-lg flex-col gap-4">
      <h1 className="text-3xl font-bold">Edit {team.city} {team.name}</h1>
      <TeamForm team={team} />
    </main>
  );
}

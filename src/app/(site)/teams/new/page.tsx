import { guarded, requestContext } from "@/app/serviceContext";
import { require } from "@/services/context";
import { TeamForm } from "../TeamForm";

export const metadata = { title: "New team" };

export default async function NewTeamPage() {
  await guarded(async () => require(await requestContext(), "team:manage"));
  return (
    <main className="flex max-w-lg flex-col gap-4">
      <h1 className="text-3xl font-bold">New team</h1>
      <TeamForm />
    </main>
  );
}

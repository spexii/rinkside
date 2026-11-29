import { guarded, requestContext } from "@/app/serviceContext";
import { require } from "@/services/context";
import { TournamentForm } from "../TournamentForm";

export const metadata = { title: "New tournament" };

export default async function NewTournamentPage() {
  await guarded(async () => require(await requestContext(), "tournament:create"));
  return (
    <main className="flex max-w-2xl flex-col gap-4">
      <h1 className="text-3xl font-bold">New tournament</h1>
      <TournamentForm />
    </main>
  );
}

import { guarded, requestContext } from "@/app/serviceContext";
import { require } from "@/services/context";
import { PlayerForm } from "../PlayerForm";

export const metadata = { title: "New player" };

export default async function NewPlayerPage() {
  await guarded(async () => require(await requestContext(), "player:create"));
  return (
    <main className="flex max-w-lg flex-col gap-4">
      <h1 className="text-3xl font-bold">New player</h1>
      <PlayerForm />
    </main>
  );
}

import { readSettings } from "@/settings/settings";
import { getDb } from "@/db/server";

export default async function Home() {
  const { siteName } = await readSettings(getDb());

  return (
    <main className="flex flex-col gap-4 py-12">
      <h1 className="text-4xl font-bold">{siteName}</h1>
      <p className="text-lg">Self-hostable hockey tournament manager.</p>
    </main>
  );
}

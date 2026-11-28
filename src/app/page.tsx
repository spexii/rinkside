import Link from "next/link";
import { redirect } from "next/navigation";
import { getActor } from "@/auth/session";
import { getDb } from "@/db/server";
import { isSetUp, readSettings } from "@/settings/settings";
import { signOut } from "./login/actions";

export const dynamic = "force-dynamic";

export default async function Home() {
  const db = getDb();
  if (!(await isSetUp(db))) redirect("/setup");
  const [{ siteName }, actor] = await Promise.all([readSettings(db), getActor()]);

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-4 p-8">
      <h1 className="text-4xl font-bold">{siteName}</h1>
      <p className="text-lg">Self-hostable hockey tournament manager.</p>
      <p className="text-sm opacity-70">Early development. The tournament screens are not built yet.</p>
      {actor ? (
        <form action={signOut} className="flex items-center gap-3 text-sm">
          <span>Signed in as {actor.role}.</span>
          <button className="underline">Sign out</button>
        </form>
      ) : (
        <Link href="/login" className="text-sm underline">Sign in</Link>
      )}
    </main>
  );
}

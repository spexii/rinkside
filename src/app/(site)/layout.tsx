import Link from "next/link";
import { redirect } from "next/navigation";
import { getActor } from "@/auth/session";
import { getDb } from "@/db/server";
import { isSetUp, readSettings } from "@/settings/settings";
import { signOut } from "../login/actions";

export const dynamic = "force-dynamic";

/** The pages of the site: a header with the name, the menu and the sign-in state. */
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const db = getDb();
  if (!(await isSetUp(db))) redirect("/setup");
  const [{ siteName }, actor] = await Promise.all([readSettings(db), getActor()]);

  return (
    <>
      <header className="border-b border-current/15">
        <nav className="mx-auto flex max-w-4xl items-center gap-6 p-4 text-sm">
          <Link href="/" className="text-lg font-bold">{siteName}</Link>
          <Link href="/tournaments" className="underline-offset-4 hover:underline">Tournaments</Link>
          <Link href="/players" className="underline-offset-4 hover:underline">Players</Link>
          <Link href="/ranking" className="underline-offset-4 hover:underline">Ranking</Link>
          <Link href="/stats" className="underline-offset-4 hover:underline">Stats</Link>
          <Link href="/trophies" className="underline-offset-4 hover:underline">Trophies</Link>
          <Link href="/teams" className="underline-offset-4 hover:underline">Teams</Link>
          {actor?.role === "admin" && (
            <>
              <Link href="/admin/users" className="underline-offset-4 hover:underline">Users</Link>
              <Link href="/admin/settings" className="underline-offset-4 hover:underline">Settings</Link>
            </>
          )}
          <span className="ml-auto">
            {actor ? (
              <form action={signOut} className="flex items-center gap-3">
                <span className="opacity-70">{actor.role}</span>
                <button className="underline">Sign out</button>
              </form>
            ) : (
              <Link href="/login" className="underline">Sign in</Link>
            )}
          </span>
        </nav>
      </header>
      <div className="mx-auto w-full max-w-4xl flex-1 p-4">{children}</div>
    </>
  );
}

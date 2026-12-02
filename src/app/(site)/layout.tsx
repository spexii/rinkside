import Link from "next/link";
import { getTranslations } from "next-intl/server";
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
  const [{ siteName }, actor, t] = await Promise.all([readSettings(db), getActor(), getTranslations("nav")]);

  return (
    <>
      <header className="border-b border-current/15">
        <nav className="mx-auto flex max-w-4xl items-center gap-6 p-4 text-sm">
          <Link href="/" className="text-lg font-bold">{siteName}</Link>
          <Link href="/tournaments" className="underline-offset-4 hover:underline">{t("tournaments")}</Link>
          <Link href="/players" className="underline-offset-4 hover:underline">{t("players")}</Link>
          <Link href="/ranking" className="underline-offset-4 hover:underline">{t("ranking")}</Link>
          <Link href="/stats" className="underline-offset-4 hover:underline">{t("stats")}</Link>
          <Link href="/trophies" className="underline-offset-4 hover:underline">{t("trophies")}</Link>
          <Link href="/teams" className="underline-offset-4 hover:underline">{t("teams")}</Link>
          <Link href="/about" className="underline-offset-4 hover:underline">{t("about")}</Link>
          {actor?.role === "admin" && (
            <>
              <Link href="/admin/users" className="underline-offset-4 hover:underline">{t("users")}</Link>
              <Link href="/admin/settings" className="underline-offset-4 hover:underline">{t("settings")}</Link>
            </>
          )}
          <span className="ml-auto">
            {actor ? (
              <form action={signOut} className="flex items-center gap-3">
                <Link href="/tokens" className="underline-offset-4 hover:underline">{t("tokens")}</Link>
                <span className="opacity-70">{t(`role_${actor.role}`)}</span>
                <button className="underline">{t("signOut")}</button>
              </form>
            ) : (
              <Link href="/login" className="underline">{t("signIn")}</Link>
            )}
          </span>
        </nav>
      </header>
      <div className="mx-auto w-full max-w-4xl flex-1 p-4">{children}</div>
    </>
  );
}

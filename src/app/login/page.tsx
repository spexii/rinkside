import { redirect } from "next/navigation";
import { getActor } from "@/auth/session";
import { getDb } from "@/db/server";
import { isSetUp, readSettings } from "@/settings/settings";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const db = getDb();
  if (!(await isSetUp(db))) redirect("/setup");
  if (await getActor()) redirect("/");
  const { siteName } = await readSettings(db);

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-8">
      <h1 className="text-3xl font-bold">{siteName}</h1>
      <LoginForm />
    </main>
  );
}

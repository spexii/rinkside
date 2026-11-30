import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { getDb } from "@/db/server";
import { isSetUp } from "@/settings/settings";
import { SetupForm } from "./SetupForm";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  if (await isSetUp(getDb())) redirect("/login");
  const t = await getTranslations("setup");

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-8">
      <h1 className="text-3xl font-bold">{t("welcome")}</h1>
      <p className="text-sm opacity-70">{t("intro")}</p>
      <SetupForm />
    </main>
  );
}

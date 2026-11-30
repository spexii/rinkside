import { getTranslations } from "next-intl/server";
import { guarded, requestContext } from "@/app/serviceContext";
import { titled } from "@/i18n/server";
import { require } from "@/services/context";
import { TeamForm } from "../TeamForm";

export const generateMetadata = titled("newTeam");

export default async function NewTeamPage() {
  const t = await getTranslations("teams");
  await guarded(async () => require(await requestContext(), "team:manage"));
  return (
    <main className="flex max-w-lg flex-col gap-4">
      <h1 className="text-3xl font-bold">{t("newTitle")}</h1>
      <TeamForm />
    </main>
  );
}

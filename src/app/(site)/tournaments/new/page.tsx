import { getTranslations } from "next-intl/server";
import { guarded, requestContext } from "@/app/serviceContext";
import { titled } from "@/i18n/server";
import { require } from "@/services/context";
import { TournamentForm } from "../TournamentForm";

export const generateMetadata = titled("newTournament");

export default async function NewTournamentPage() {
  const t = await getTranslations("tournaments");
  await guarded(async () => require(await requestContext(), "tournament:create"));
  return (
    <main className="flex max-w-2xl flex-col gap-4">
      <h1 className="text-3xl font-bold">{t("new")}</h1>
      <TournamentForm />
    </main>
  );
}

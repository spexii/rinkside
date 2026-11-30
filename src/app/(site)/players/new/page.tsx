import { getTranslations } from "next-intl/server";
import { guarded, requestContext } from "@/app/serviceContext";
import { titled } from "@/i18n/server";
import { require } from "@/services/context";
import { PlayerForm } from "../PlayerForm";

export const generateMetadata = titled("newPlayer");

export default async function NewPlayerPage() {
  const t = await getTranslations("players");
  await guarded(async () => require(await requestContext(), "player:create"));
  return (
    <main className="flex max-w-lg flex-col gap-4">
      <h1 className="text-3xl font-bold">{t("newTitle")}</h1>
      <PlayerForm />
    </main>
  );
}

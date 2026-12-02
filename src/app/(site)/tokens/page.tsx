import { getTranslations } from "next-intl/server";
import { guarded, requestContext } from "@/app/serviceContext";
import { getDateFormatter, titled } from "@/i18n/server";
import { listMyTokens } from "@/services/tokens";
import { NewToken, RevokeToken } from "./TokenForms";

export const generateMetadata = titled("tokens");

export default async function TokensPage() {
  const tokens = await guarded(async () => listMyTokens(await requestContext()));
  const [t, date] = await Promise.all([getTranslations("tokens"), getDateFormatter()]);

  return (
    <main className="flex max-w-2xl flex-col gap-6">
      <h1 className="text-3xl font-bold">{t("title")}</h1>
      <p>{t("intro")}</p>
      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">{t("newHeading")}</h2>
        <NewToken />
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">{t("yours")}</h2>
        {tokens.length === 0 ? (
          <p className="opacity-70">{t("none")}</p>
        ) : (
          <ul className="divide-y divide-current/10">
            {tokens.map((token) => (
              <li key={token.id} className="flex items-center justify-between gap-4 py-2">
                <div>
                  <p className="font-medium">{token.name}</p>
                  <p className="text-sm opacity-70">
                    <code>{token.prefix}…</code> · {t("made", { date: date(token.createdAt.toISOString().slice(0, 10)) })} ·{" "}
                    {token.lastUsedAt ? t("lastUsed", { date: date(token.lastUsedAt.toISOString().slice(0, 10)) }) : t("neverUsed")}
                  </p>
                </div>
                <RevokeToken id={token.id} name={token.name} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

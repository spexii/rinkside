"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { LOCALES, NAMES } from "@/i18n/locales";
import { setUp, type SetupState } from "./actions";

const input = "rounded border border-current/30 bg-transparent p-2 text-base";

export function SetupForm() {
  const t = useTranslations("setup");
  const [state, action, pending] = useActionState<SetupState, FormData>(setUp, {});

  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        {t("siteName")}
        <input name="siteName" defaultValue="Rinkside" className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t("language")}
        <select name="language" className={input}>
          {LOCALES.map((l) => <option key={l} value={l}>{NAMES[l]}</option>)}
        </select>
      </label>
      <h2 className="mt-2 font-semibold">{t("firstAdmin")}</h2>
      <label className="flex flex-col gap-1 text-sm">
        {t("name")}
        <input name="name" autoComplete="name" required className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t("email")}
        <input name="email" type="email" autoComplete="email" required className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t("username")}
        <input name="username" autoComplete="username" required className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t("password")}
        <input name="password" type="password" autoComplete="new-password" required minLength={8} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t("again")}
        <input name="again" type="password" autoComplete="new-password" required minLength={8} className={input} />
      </label>
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      <button disabled={pending} className="rounded bg-foreground p-2 text-background disabled:opacity-60">{t("submit")}</button>
    </form>
  );
}

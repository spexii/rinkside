"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { signIn, type FormState } from "./actions";

export function LoginForm() {
  const t = useTranslations("login");
  const [state, action, pending] = useActionState<FormState, FormData>(signIn, {});

  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        {t("who")}
        <input name="who" autoComplete="username" required className="rounded border border-current/30 bg-transparent p-2 text-base" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t("password")}
        <input name="password" type="password" autoComplete="current-password" required className="rounded border border-current/30 bg-transparent p-2 text-base" />
      </label>
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      <button disabled={pending} className="rounded bg-foreground p-2 text-background disabled:opacity-60">{t("submit")}</button>
    </form>
  );
}

"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import type { FormState } from "@/app/formState";
import { makeToken, revokeToken, type TokenState } from "./actions";

const input = "rounded border border-current/30 bg-transparent p-2 text-base";

export function NewToken() {
  const t = useTranslations("tokens");
  const [state, action, pending] = useActionState<TokenState, FormData>(makeToken, {});
  return (
    <form action={action} className="flex max-w-xl flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm">
        {t("name")}
        <input name="name" required maxLength={60} placeholder={t("namePlaceholder")} className={input} />
      </label>
      <button disabled={pending} className="self-start rounded bg-foreground px-3 py-2 text-background disabled:opacity-60">{t("make")}</button>
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      {state.token && (
        <div role="status" className="flex flex-col gap-1 rounded border border-current/30 p-3 text-sm">
          <p>{t("copyNow")}</p>
          <code data-testid="new-token" className="break-all rounded bg-current/10 p-2">{state.token}</code>
        </div>
      )}
    </form>
  );
}

export function RevokeToken({ id, name }: { id: string; name: string }) {
  const t = useTranslations("tokens");
  const [state, action, pending] = useActionState<FormState, FormData>(revokeToken, {});
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <button disabled={pending} aria-label={t("revokeNamed", { name })} className="text-sm underline">{t("revoke")}</button>
      {state.error && <span role="alert" className="text-sm text-red-600">{state.error}</span>}
    </form>
  );
}

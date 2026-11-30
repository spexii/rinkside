"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import type { FormState } from "@/app/formState";
import { runClosing } from "../../actions";

const button = "rounded border border-current/40 px-3 py-1 text-sm disabled:opacity-60";

export function ClosingForm({ tournamentId, closed, canReopen, canClose }: { tournamentId: number; closed: boolean; canReopen: boolean; canClose: boolean }) {
  const t = useTranslations("closing");
  const [state, action, pending] = useActionState<FormState, FormData>(runClosing, {});
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={tournamentId} />
      {!closed && <button name="intent" value="plan" disabled={pending} className={button}>{t("plan")}</button>}
      {!closed && canClose && <button name="intent" value="close" disabled={pending} className="rounded bg-foreground px-3 py-1 text-sm text-background disabled:opacity-60">{t("close")}</button>}
      {closed && canReopen && <button name="intent" value="reopen" disabled={pending} className={button}>{t("reopen")}</button>}
      {state.message && <p role="status" className="text-sm">{state.message}</p>}
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
    </form>
  );
}

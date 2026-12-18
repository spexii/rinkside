"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import type { FormState } from "@/app/formState";
import { runClosing } from "../../actions";

const button = "rounded border border-current/40 px-3 py-1 text-sm disabled:opacity-60";

export interface BronzeChoiceView {
  candidates: { playerId: number; name: string }[];
  suggested: number | null;
  /** How the rules found the suggestion, already in the language of the site. */
  text: string | null;
}

export function ClosingForm({ tournamentId, closed, canReopen, canClose, bronze }: { tournamentId: number; closed: boolean; canReopen: boolean; canClose: boolean; bronze: BronzeChoiceView | null }) {
  const t = useTranslations("closing");
  const [state, action, pending] = useActionState<FormState, FormData>(runClosing, {});
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={tournamentId} />
      {!closed && bronze && (
        <fieldset className="flex w-full flex-col gap-2 rounded border border-current/20 p-3 text-sm">
          <legend className="px-1 font-semibold">{t("bronzeHeading")}</legend>
          <p className="opacity-70">{t("bronzeIntro")}</p>
          <label className="flex flex-wrap items-center gap-2">
            {t("bronzeThird")}
            <select name="bronzeWinner" defaultValue={bronze.suggested ?? ""} className="rounded border border-current/40 bg-transparent px-2 py-1">
              {bronze.suggested === null && <option value="">{t("bronzeChoose")}</option>}
              {bronze.candidates.map((c) => <option key={c.playerId} value={c.playerId}>{c.name}</option>)}
            </select>
          </label>
          <p>
            {bronze.suggested === null
              ? t("bronzeNoSuggestion")
              : t("bronzeSuggested", { name: bronze.candidates.find((c) => c.playerId === bronze.suggested)?.name ?? "", how: bronze.text ?? "" })}
          </p>
          <label className="flex flex-col gap-1">
            {t("bronzeNote")}
            <input name="note" maxLength={150} className="rounded border border-current/40 bg-transparent px-2 py-1" />
          </label>
        </fieldset>
      )}
      {!closed && <button name="intent" value="plan" disabled={pending} className={button}>{t("plan")}</button>}
      {!closed && canClose && <button name="intent" value="close" disabled={pending} className="rounded bg-foreground px-3 py-1 text-sm text-background disabled:opacity-60">{t("close")}</button>}
      {closed && canReopen && <button name="intent" value="reopen" disabled={pending} className={button}>{t("reopen")}</button>}
      {state.message && <p role="status" className="text-sm">{state.message}</p>}
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
    </form>
  );
}

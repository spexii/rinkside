"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import type { FormState } from "@/app/formState";
import { removePlayer, savePlayer } from "./actions";

const input = "rounded border border-current/30 bg-transparent p-2 text-base";

export interface PlayerFormValues {
  id?: number;
  firstName?: string;
  lastName?: string;
  nicknames?: string | null;
  birthDate?: string | null;
  additionalInfo?: string | null;
  /** Show the delete button (admins). */
  canDelete?: boolean;
}

export function PlayerForm({ player = {} }: { player?: PlayerFormValues }) {
  const t = useTranslations("players");
  const [state, action, pending] = useActionState<FormState, FormData>(savePlayer, {});
  const [removed, remove, removing] = useActionState<FormState, FormData>(removePlayer, {});

  return (
    <div className="flex flex-col gap-4">
      <form action={action} className="flex flex-col gap-4">
        {player.id && <input type="hidden" name="id" value={player.id} />}
        <label className="flex flex-col gap-1 text-sm">{t("firstName")}<input name="firstName" defaultValue={player.firstName} required maxLength={50} className={input} /></label>
        <label className="flex flex-col gap-1 text-sm">{t("lastName")}<input name="lastName" defaultValue={player.lastName} required maxLength={50} className={input} /></label>
        <label className="flex flex-col gap-1 text-sm">{t("nicknames")}<input name="nicknames" defaultValue={player.nicknames ?? ""} maxLength={255} className={input} /></label>
        <label className="flex flex-col gap-1 text-sm">{t("birthDate")}<input name="birthDate" type="date" defaultValue={player.birthDate ?? ""} className={input} /></label>
        <label className="flex flex-col gap-1 text-sm">{t("additionalInfo")}<textarea name="additionalInfo" defaultValue={player.additionalInfo ?? ""} rows={4} className={input} /></label>
        {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
        <button disabled={pending} className="rounded bg-foreground p-2 text-background disabled:opacity-60">{useTranslations("common")("save")}</button>
      </form>
      {player.id && player.canDelete && (
        <form action={remove} className="flex flex-col gap-2">
          <input type="hidden" name="id" value={player.id} />
          {removed.error && <p role="alert" className="text-sm text-red-600">{removed.error}</p>}
          <button disabled={removing} className="rounded border border-red-600 p-2 text-red-600 disabled:opacity-60">{t("deletePlayer")}</button>
        </form>
      )}
    </div>
  );
}

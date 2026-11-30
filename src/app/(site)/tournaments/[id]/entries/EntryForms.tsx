"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import type { FormState } from "@/app/formState";
import { changeEntries, runTournamentTool } from "../../actions";

const input = "rounded border border-current/30 bg-transparent p-1 text-sm";

export interface Option { id: number; label: string }

function Error({ state }: { state: FormState }) {
  return state.error ? <p role="alert" className="text-sm text-red-600">{state.error}</p> : null;
}

export function AddEntry({ tournamentId, players, teams, divisions }: { tournamentId: number; players: Option[]; teams: Option[]; divisions: number }) {
  const t = useTranslations("entries");
  const [state, action, pending] = useActionState<FormState, FormData>(changeEntries, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={tournamentId} />
      <input type="hidden" name="intent" value="add" />
      <label className="flex flex-col gap-1 text-sm">{t("player")}
        <select name="playerId" required className={input}>{players.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
      </label>
      <label className="flex flex-col gap-1 text-sm">{t("division")}
        <select name="division" className={input}>
          <option value="0">{t("notAssigned")}</option>
          {Array.from({ length: divisions }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">{t("team")}
        <select name="teamId" className={input}><option value="">–</option>{teams.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
      </label>
      <button disabled={pending} className="rounded bg-foreground px-3 py-1 text-background disabled:opacity-60">{useTranslations("common")("add")}</button>
      <Error state={state} />
    </form>
  );
}

export function EntryRow({
  tournamentId, entry, teams, divisions,
}: {
  tournamentId: number;
  entry: { playerId: number; name: string; division: number; teamId: number | null; disqualified: boolean; pickOrder: number | null };
  teams: Option[];
  divisions: number;
}) {
  const t = useTranslations("entries");
  const [state, action, pending] = useActionState<FormState, FormData>(changeEntries, {});
  return (
    <form action={action} className="flex flex-wrap items-center gap-2 py-2">
      <input type="hidden" name="id" value={tournamentId} />
      <input type="hidden" name="playerId" value={entry.playerId} />
      <span className="w-48 font-medium">{entry.name}</span>
      <span className="w-12 text-sm opacity-70">{entry.pickOrder ? t("pick", { n: entry.pickOrder }) : ""}</span>
      <select name="division" defaultValue={entry.division} className={input}>
        <option value="0">{t("notAssigned")}</option>
        {Array.from({ length: divisions }, (_, i) => <option key={i} value={i + 1}>{t("divisionN", { n: i + 1 })}</option>)}
      </select>
      <select name="teamId" defaultValue={entry.teamId ?? ""} className={input}>
        <option value="">{t("noTeam")}</option>
        {teams.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
      </select>
      <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="disqualified" defaultChecked={entry.disqualified} /> {t("disqualified")}</label>
      <button name="intent" value="save" disabled={pending} className="rounded border border-current/40 px-3 py-1 text-sm disabled:opacity-60">{useTranslations("common")("save")}</button>
      <button name="intent" value="remove" disabled={pending} className="rounded border border-red-600 px-3 py-1 text-sm text-red-600 disabled:opacity-60">{t("remove")}</button>
      <Error state={state} />
    </form>
  );
}

export function Tools({ tournamentId }: { tournamentId: number }) {
  const t = useTranslations("entries");
  const [state, action, pending] = useActionState<FormState, FormData>(runTournamentTool, {});
  const button = "rounded border border-current/40 px-3 py-1 text-sm disabled:opacity-60";
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={tournamentId} />
      <button name="intent" value="generate" disabled={pending} className={button}>{t("makeSchedule")}</button>
      <button name="intent" value="clear" disabled={pending} className={button}>{t("clearSchedule")}</button>
      <button name="intent" value="draw" disabled={pending} className={button}>{t("drawPickOrder")}</button>
      {state.message && <p role="status" className="text-sm">{state.message}</p>}
      <Error state={state} />
    </form>
  );
}

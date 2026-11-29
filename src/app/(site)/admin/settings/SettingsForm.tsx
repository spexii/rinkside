"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/formState";
import { saveSettings } from "../actions";

const input = "rounded border border-current/30 bg-transparent p-2 text-base";
const label = "flex flex-col gap-1 text-sm";

export interface SettingsValues {
  siteName: string;
  readAccess: string;
  rankingWeights: string;
  compensationPoints: number;
  lotteryWeights: string;
  rankingPoints: string;
}

export function SettingsForm({ values }: { values: SettingsValues }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveSettings, {});
  return (
    <form action={action} className="flex max-w-xl flex-col gap-4">
      <label className={label}>Name of the site<input name="siteName" defaultValue={values.siteName} required maxLength={100} className={input} /></label>
      <label className={label}>
        Who can read
        <select name="readAccess" defaultValue={values.readAccess} className={input}>
          <option value="members">Only signed in users</option>
          <option value="public">Everybody</option>
        </select>
      </label>
      <h2 className="mt-2 font-semibold">All-time ranking</h2>
      <label className={label}>How much the last tournaments count, newest first (1 is in full)<input name="rankingWeights" defaultValue={values.rankingWeights} className={input} /></label>
      <label className={label}>Compensation points for a missed tournament<input name="compensationPoints" type="number" min={0} defaultValue={values.compensationPoints} className={input} /></label>
      <label className={label}>Ranking points by final place, place 1 first<textarea name="rankingPoints" defaultValue={values.rankingPoints} rows={3} className={input} /></label>
      <h2 className="mt-2 font-semibold">Team pick lottery</h2>
      <label className={label}>Share of the draw by ranking position, best first<textarea name="lotteryWeights" defaultValue={values.lotteryWeights} rows={2} className={input} /></label>
      {state.message && <p role="status" className="text-sm">{state.message}</p>}
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      <button disabled={pending} className="rounded bg-foreground p-2 text-background disabled:opacity-60">Save</button>
    </form>
  );
}

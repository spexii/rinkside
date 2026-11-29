"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/formState";
import { removeTournament, saveTournament } from "./actions";

const input = "rounded border border-current/30 bg-transparent p-2 text-base";
const label = "flex flex-col gap-1 text-sm";

export interface TournamentFormValues {
  id?: number;
  name?: string;
  place?: string;
  console?: string;
  game?: string;
  startDate?: string;
  endDate?: string | null;
  info?: string | null;
  playerLimit?: number | null;
  divisions?: number;
  qualifyingAmount?: number | null;
  gameCycles?: number;
  wildCardBestOf?: number | null;
  eighthfinalsBestOf?: number | null;
  quarterfinalsBestOf?: number | null;
  semifinalsBestOf?: number | null;
  bronzeGameBestOf?: number | null;
  finalBestOf?: number | null;
  format?: string;
  bracket?: string | null;
  pointsWinRegulation?: number;
  pointsWinOvertime?: number;
  pointsLossOvertime?: number;
  pointsLossRegulation?: number;
  official?: boolean;
  allStats?: boolean;
}

const FORMATS: [string, string][] = [
  ["manual", "Manual (games and playoffs added by hand)"],
  ["single_division", "One division"],
  ["two_divisions_nhl", "Two divisions, NHL style"],
  ["two_divisions_cross", "Two divisions, crossing"],
  ["two_divisions_middle", "Two divisions with a middle phase"],
];

const ROUNDS: [string, string, keyof TournamentFormValues][] = [
  ["wildCard", "Wild card", "wildCardBestOf"],
  ["eighthfinals", "Eighthfinals", "eighthfinalsBestOf"],
  ["quarterfinals", "Quarterfinals", "quarterfinalsBestOf"],
  ["semifinals", "Semifinals", "semifinalsBestOf"],
  ["bronzeGame", "Bronze game", "bronzeGameBestOf"],
  ["final", "Final", "finalBestOf"],
];

function Num({ name, text, value, min = 0 }: { name: string; text: string; value?: number | null; min?: number }) {
  return (
    <label className={label}>
      {text}
      <input name={name} type="number" min={min} defaultValue={value ?? ""} className={input} />
    </label>
  );
}

export function TournamentForm({ t = {}, canDelete = false }: { t?: TournamentFormValues; canDelete?: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveTournament, {});
  const [removed, remove, removing] = useActionState<FormState, FormData>(removeTournament, {});

  return (
    <div className="flex flex-col gap-6">
      <form action={action} className="flex flex-col gap-4">
        {t.id && <input type="hidden" name="id" value={t.id} />}
        <label className={label}>Name<input name="name" defaultValue={t.name} required maxLength={255} className={input} /></label>
        <label className={label}>Place<input name="place" defaultValue={t.place} required maxLength={255} className={input} /></label>
        <div className="grid grid-cols-2 gap-4">
          <label className={label}>Console<input name="console" defaultValue={t.console ?? "PS5"} required maxLength={50} className={input} /></label>
          <label className={label}>Game<input name="game" defaultValue={t.game} required maxLength={50} className={input} /></label>
          <label className={label}>Start date<input name="startDate" type="date" defaultValue={t.startDate} required className={input} /></label>
          <label className={label}>End date<input name="endDate" type="date" defaultValue={t.endDate ?? ""} className={input} /></label>
        </div>
        <label className={label}>Info<textarea name="info" defaultValue={t.info ?? ""} rows={3} className={input} /></label>

        <h2 className="mt-2 font-semibold">Format</h2>
        <label className={label}>
          Format
          <select name="format" defaultValue={t.format ?? "manual"} className={input}>
            {FORMATS.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
          </select>
        </label>
        <label className={label}>
          Bracket (empty: the format&apos;s own)
          <select name="bracket" defaultValue={t.bracket ?? ""} className={input}>
            <option value="">Format default</option>
            <option value="fixed">Fixed</option>
            <option value="reseed">Reseed</option>
          </select>
        </label>
        <div className="grid grid-cols-2 gap-4">
          <Num name="divisions" text="Divisions" value={t.divisions ?? 1} min={1} />
          <Num name="qualifyingAmount" text="Advancing from each division" value={t.qualifyingAmount} min={1} />
          <Num name="gameCycles" text="Times everybody plays everybody" value={t.gameCycles ?? 1} min={1} />
          <Num name="playerLimit" text="Player limit (empty: none)" value={t.playerLimit} min={2} />
        </div>

        <h2 className="mt-2 font-semibold">Playoff series (games in a series, empty: the round is not played)</h2>
        <div className="grid grid-cols-3 gap-4">
          {ROUNDS.map(([name, text, key]) => <Num key={name} name={name} text={text} value={t[key] as number | null | undefined} min={1} />)}
        </div>

        <h2 className="mt-2 font-semibold">Points of the regular season</h2>
        <div className="grid grid-cols-4 gap-4">
          <Num name="winRegulation" text="Win" value={t.pointsWinRegulation ?? 3} />
          <Num name="winOvertime" text="Overtime win" value={t.pointsWinOvertime ?? 2} />
          <Num name="lossOvertime" text="Overtime loss" value={t.pointsLossOvertime ?? 1} />
          <Num name="lossRegulation" text="Loss" value={t.pointsLossRegulation ?? 0} />
        </div>

        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="official" defaultChecked={t.official ?? true} /> Official (counts in the ranking, stats and trophies)</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="allStats" defaultChecked={t.allStats ?? false} /> Every game has the full stats</label>

        {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
        <button disabled={pending} className="rounded bg-foreground p-2 text-background disabled:opacity-60">Save</button>
      </form>
      {t.id && canDelete && (
        <form action={remove} className="flex flex-col gap-2">
          <input type="hidden" name="id" value={t.id} />
          {removed.error && <p role="alert" className="text-sm text-red-600">{removed.error}</p>}
          <button disabled={removing} className="rounded border border-red-600 p-2 text-red-600 disabled:opacity-60">Delete the tournament with its games</button>
        </form>
      )}
    </div>
  );
}

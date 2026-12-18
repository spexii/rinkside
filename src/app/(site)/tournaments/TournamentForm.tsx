"use client";

import { useTranslations } from "next-intl";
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

const FORMATS = [
  ["manual", "formatManual"],
  ["single_division", "formatSingle"],
  ["two_divisions_nhl", "formatNhl"],
  ["two_divisions_cross", "formatCross"],
  ["two_divisions_middle", "formatMiddle"],
] as const;

const ROUNDS = [
  ["wildCard", "wildCard", "wildCardBestOf"],
  ["eighthfinals", "eighthfinals", "eighthfinalsBestOf"],
  ["quarterfinals", "quarterfinals", "quarterfinalsBestOf"],
  ["semifinals", "semifinals", "semifinalsBestOf"],
  ["bronzeGame", "bronze", "bronzeGameBestOf"],
  ["final", "final", "finalBestOf"],
] as const;

function Num({ name, text, value, min = 0 }: { name: string; text: string; value?: number | null; min?: number }) {
  return (
    <label className={label}>
      {text}
      <input name={name} type="number" min={min} defaultValue={value ?? ""} className={input} />
    </label>
  );
}

const SERIES = [1, 3, 5, 7, 9];

/** The games in a series of a round: an odd number, or empty when the round is not played. */
function Series({ name, text, value, none }: { name: string; text: string; value?: number | null; none: string }) {
  const options = value != null && !SERIES.includes(value) ? [...SERIES, value].sort((a, b) => a - b) : SERIES;
  return (
    <label className={label}>
      {text}
      <select name={name} defaultValue={value ?? ""} className={input}>
        <option value="">{none}</option>
        {options.map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
    </label>
  );
}

export function TournamentForm({ t = {}, canDelete = false }: { t?: TournamentFormValues; canDelete?: boolean }) {
  const f = useTranslations("tournaments");
  const r = useTranslations("rounds");
  const [state, action, pending] = useActionState<FormState, FormData>(saveTournament, {});
  const [removed, remove, removing] = useActionState<FormState, FormData>(removeTournament, {});

  return (
    <div className="flex flex-col gap-6">
      <form action={action} className="flex flex-col gap-4">
        {t.id && <input type="hidden" name="id" value={t.id} />}
        <label className={label}>{f("fName")}<input name="name" defaultValue={t.name} required maxLength={255} className={input} /></label>
        <label className={label}>{f("fPlace")}<input name="place" defaultValue={t.place} required maxLength={255} className={input} /></label>
        <div className="grid grid-cols-2 gap-4">
          <label className={label}>{f("fConsole")}<input name="console" defaultValue={t.console ?? "PS5"} required maxLength={50} className={input} /></label>
          <label className={label}>{f("fGame")}<input name="game" defaultValue={t.game} required maxLength={50} className={input} /></label>
          <label className={label}>{f("fStart")}<input name="startDate" type="date" defaultValue={t.startDate} required className={input} /></label>
          <label className={label}>{f("fEnd")}<input name="endDate" type="date" defaultValue={t.endDate ?? ""} className={input} /></label>
        </div>
        <label className={label}>{f("fInfo")}<textarea name="info" defaultValue={t.info ?? ""} rows={3} className={input} /></label>

        <h2 className="mt-2 font-semibold">{f("fFormatHeading")}</h2>
        <label className={label}>
          {f("fFormat")}
          <select name="format" defaultValue={t.format ?? "manual"} className={input}>
            {FORMATS.map(([id, key]) => <option key={id} value={id}>{f(key)}</option>)}
          </select>
        </label>
        <label className={label}>
          {f("fBracket")}
          <select name="bracket" defaultValue={t.bracket ?? ""} className={input}>
            <option value="">{f("fBracketDefault")}</option>
            <option value="fixed">{f("fBracketFixed")}</option>
            <option value="reseed">{f("fBracketReseed")}</option>
          </select>
        </label>
        <div className="grid grid-cols-2 gap-4">
          <Num name="divisions" text={f("fDivisions")} value={t.divisions ?? 1} min={1} />
          <Num name="qualifyingAmount" text={f("fAdvancing")} value={t.qualifyingAmount} min={1} />
          <Num name="gameCycles" text={f("fCycles")} value={t.gameCycles ?? 1} min={1} />
          <Num name="playerLimit" text={f("fLimit")} value={t.playerLimit} min={2} />
        </div>

        <h2 className="mt-2 font-semibold">{f("fSeriesHeading")}</h2>
        <div className="grid grid-cols-3 gap-4">
          {ROUNDS.map(([name, round, key]) => <Series key={name} name={name} text={r(round)} value={t[key] as number | null | undefined} none={r("notPlayed")} />)}
        </div>

        <h2 className="mt-2 font-semibold">{f("fPointsHeading")}</h2>
        <div className="grid grid-cols-4 gap-4">
          <Num name="winRegulation" text={f("fWin")} value={t.pointsWinRegulation ?? 3} />
          <Num name="winOvertime" text={f("fOTWin")} value={t.pointsWinOvertime ?? 2} />
          <Num name="lossOvertime" text={f("fOTLoss")} value={t.pointsLossOvertime ?? 1} />
          <Num name="lossRegulation" text={f("fLoss")} value={t.pointsLossRegulation ?? 0} />
        </div>

        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="official" defaultChecked={t.official ?? true} /> {f("fOfficial")}</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="allStats" defaultChecked={t.allStats ?? false} /> {f("fAllStats")}</label>

        {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
        <button disabled={pending} className="rounded bg-foreground p-2 text-background disabled:opacity-60">{useTranslations("common")("save")}</button>
      </form>
      {t.id && canDelete && (
        <form action={remove} className="flex flex-col gap-2">
          <input type="hidden" name="id" value={t.id} />
          {removed.error && <p role="alert" className="text-sm text-red-600">{removed.error}</p>}
          <button disabled={removing} className="rounded border border-red-600 p-2 text-red-600 disabled:opacity-60">{f("fDelete")}</button>
        </form>
      )}
    </div>
  );
}

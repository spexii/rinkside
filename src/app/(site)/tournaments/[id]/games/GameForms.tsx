"use client";

import { useTranslations } from "next-intl";
import { Fragment, useActionState, useRef, useState } from "react";
import type { PhotoReading, SideReading } from "@/domain/photoReading/reading";
import type { SideStats } from "@/services/games";
import type { FormState } from "@/app/formState";
import { changeGames } from "../../actions";

const input = "rounded border border-current/30 bg-transparent p-1 text-sm";

export interface GameLine {
  id: number;
  home: string;
  away: string;
  homeScore: number;
  awayScore: number;
  winType: number;
  closed: boolean;
  /** Marked as not played, with the reason. */
  voided?: boolean;
  reason?: string | null;
  /** The bronze game can be marked as not played. */
  canVoid?: boolean;
  playedOn: string | null;
  homeStats: SideStats;
  awayStats: SideStats;
}

const STATS = [
  { key: "shots", name: "Shots" },
  { key: "hits", name: "Hits" },
  { key: "faceoffsWon", name: "FaceoffsWon" },
  { key: "penaltyMinutes", name: "PenaltyMinutes" },
  { key: "powerPlayGoals", name: "PowerPlayGoals" },
  { key: "powerPlays", name: "PowerPlays" },
] as const satisfies readonly { key: keyof SideStats; name: string }[];

/** Writes what the photo showed into the fields of the form, leaving alone whatever could not be read. */
function fill(form: HTMLFormElement, prefix: "home" | "away", side: SideReading) {
  const values: [string, number | null][] = [
    ["Score", side.score],
    ["Shots", side.shots],
    ["Hits", side.hits],
    ["FaceoffsWon", side.faceoffsWon],
    ["PenaltyMinutes", side.penaltyMinutes],
    ["PowerPlayGoals", side.powerPlayGoals],
    ["PowerPlays", side.powerPlays],
  ];
  for (const [name, value] of values) {
    const field = form.elements.namedItem(`${prefix}${name}`);
    if (field instanceof HTMLInputElement && value !== null) field.value = String(value);
  }
}

/** Reads a photo of the stats screen and fills the form of the game for a person to check. Nothing is saved. */
function PhotoReader({ form }: { form: React.RefObject<HTMLFormElement | null> }) {
  const t = useTranslations("games");
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  async function read() {
    const image = file.current?.files?.[0];
    if (!image || !form.current) return setMessage({ text: t("choosePhoto"), error: true });
    setBusy(true);
    setMessage(null);
    try {
      const body = new FormData();
      body.set("image", image);
      const response = await fetch("/api/v1/stats-photo", { method: "POST", body });
      const json = await response.json();
      if (!response.ok) return setMessage({ text: json.error?.message ?? t("readFailed"), error: true });
      const reading: PhotoReading = json.data;
      if (!reading.isStatsScreen) return setMessage({ text: t("notStats"), error: true });
      fill(form.current, "away", reading.away);
      fill(form.current, "home", reading.home);
      form.current.querySelector("details")?.setAttribute("open", "");
      const teams = [reading.away.team, reading.home.team].filter(Boolean).join(" – ");
      const confidence = { high: t("confHigh"), medium: t("confMedium"), low: t("confLow") }[reading.confidence];
      setMessage({ text: t("readDone", { teams: teams ? `${teams}, ` : "", confidence, notes: reading.notes }).trim() });
    } catch {
      setMessage({ text: t("noAnswer"), error: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex w-full flex-wrap items-center gap-2">
      <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" aria-label={t("photoLabel")} className="text-sm" />
      <button type="button" onClick={read} disabled={busy} className="rounded border border-current/40 px-3 py-1 disabled:opacity-60">
        {busy ? t("reading") : t("readPhoto")}
      </button>
      {message && <p role={message.error ? "alert" : "status"} className={message.error ? "text-red-600" : ""}>{message.text}</p>}
    </div>
  );
}

export function GameRow({ tournamentId, game, canReadPhotos = false }: { tournamentId: number; game: GameLine; canReadPhotos?: boolean }) {
  const t = useTranslations("games");
  const [state, action, pending] = useActionState<FormState, FormData>(changeGames, {});
  const form = useRef<HTMLFormElement>(null);
  if (game.voided) {
    return (
      <form action={action} className="flex flex-wrap items-center gap-2 py-2 text-sm">
        <input type="hidden" name="id" value={tournamentId} />
        <input type="hidden" name="gameId" value={game.id} />
        <span className="line-through opacity-60">{game.home} – {game.away}</span>
        <span>{t("voidedNote", { reason: game.reason ?? "" })}</span>
        <button name="intent" value="restore" disabled={pending} className="rounded border border-current/40 px-3 py-1 disabled:opacity-60">{t("restore")}</button>
        {state.error && <p role="alert" className="w-full text-red-600">{state.error}</p>}
      </form>
    );
  }
  return (
    <div>
    <form ref={form} action={action} className="flex flex-wrap items-center gap-2 py-2 text-sm">
      <input type="hidden" name="id" value={tournamentId} />
      <input type="hidden" name="gameId" value={game.id} />
      <span className="w-40 text-right">{game.home}</span>
      <input name="homeScore" type="number" min={0} max={99} defaultValue={game.homeScore} disabled={game.closed} className={`${input} w-14`} aria-label={t("goals", { name: game.home })} />
      <span>–</span>
      <input name="awayScore" type="number" min={0} max={99} defaultValue={game.awayScore} disabled={game.closed} className={`${input} w-14`} aria-label={t("goals", { name: game.away })} />
      <span className="w-40">{game.away}</span>
      <select name="winType" defaultValue={game.winType} disabled={game.closed} className={input} aria-label={t("decidedIn")}>
        <option value={1}>{t("regulation")}</option>
        <option value={2}>{t("overtime")}</option>
        <option value={3}>{t("shootout")}</option>
        <option value={4}>{t("walkover")}</option>
      </select>
      {game.closed ? (
        <>
          <button name="intent" value="reopen" disabled={pending} className="rounded border border-current/40 px-3 py-1 disabled:opacity-60">{t("reopen")}</button>
          <span className="opacity-60">{game.playedOn ?? t("played")}</span>
        </>
      ) : (
        <>
          <button name="intent" value="save" disabled={pending} className="rounded bg-foreground px-3 py-1 text-background disabled:opacity-60">{t("saveResult")}</button>
          <button name="intent" value="delete" disabled={pending} className="rounded border border-red-600 px-3 py-1 text-red-600 disabled:opacity-60">{t("delete")}</button>
        </>
      )}
      {canReadPhotos && !game.closed && <PhotoReader form={form} />}
      <details className="w-full">
        <summary className="cursor-pointer opacity-70">{t("statsOptional")}</summary>
        <div className="mt-2 grid grid-cols-[auto_6rem_6rem] items-center gap-x-3 gap-y-1">
          <span />
          <span className="font-medium">{game.home}</span>
          <span className="font-medium">{game.away}</span>
          {STATS.map(({ key, name }) => (
            <Fragment key={key}>
              <span>{t(key)}</span>
              {(["home", "away"] as const).map((side) => (
                <input
                  key={side}
                  name={`${side}${name}`}
                  type="number"
                  min={0}
                  max={9999}
                  defaultValue={(side === "home" ? game.homeStats : game.awayStats)[key] ?? ""}
                  disabled={game.closed}
                  className={`${input} w-20`}
                  aria-label={`${side === "home" ? game.home : game.away} ${t(key).toLowerCase()}`}
                />
              ))}
            </Fragment>
          ))}
        </div>
      </details>
      {state.error && <p role="alert" className="w-full text-red-600">{state.error}</p>}
    </form>
    {game.canVoid && !game.closed && (
      <form action={action} className="flex flex-wrap items-center gap-2 pb-2 text-sm">
        <input type="hidden" name="id" value={tournamentId} />
        <input type="hidden" name="gameId" value={game.id} />
        <input name="reason" maxLength={500} placeholder={t("voidReason")} aria-label={t("voidReason")} className={`${input} w-72`} />
        <button name="intent" value="void" disabled={pending} className="rounded border border-current/40 px-3 py-1 disabled:opacity-60">{t("void")}</button>
      </form>
    )}
    </div>
  );
}

export function AddGame({ tournamentId, players, divisions }: { tournamentId: number; players: { id: number; label: string }[]; divisions: number }) {
  const t = useTranslations("games");
  const r = useTranslations("rounds");
  const [state, action, pending] = useActionState<FormState, FormData>(changeGames, {});
  const select = (name: string) => (
    <select name={name} required className={input} aria-label={name === "homePlayerId" ? t("home") : t("away")}>
      {players.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
    </select>
  );
  return (
    <form action={action} className="flex flex-wrap items-end gap-2 text-sm">
      <input type="hidden" name="id" value={tournamentId} />
      <input type="hidden" name="intent" value="add" />
      <label className="flex flex-col gap-1">{t("round")}
        <select name="gameType" className={input}>
          <option value={0}>{r("regular")}</option>
          <option value={99}>{r("wildCard")}</option>
          <option value={5}>{r("eighthfinals")}</option>
          <option value={4}>{r("quarterfinals")}</option>
          <option value={3}>{r("semifinals")}</option>
          <option value={2}>{r("bronze")}</option>
          <option value={1}>{r("final")}</option>
        </select>
      </label>
      <label className="flex flex-col gap-1">{t("divisionRegular")}
        <select name="division" className={input}>{Array.from({ length: divisions }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>
      </label>
      <label className="flex flex-col gap-1">{t("home")}{select("homePlayerId")}</label>
      <label className="flex flex-col gap-1">{t("away")}{select("awayPlayerId")}</label>
      <button disabled={pending} className="rounded bg-foreground px-3 py-1 text-background disabled:opacity-60">{t("addSubmit")}</button>
      {state.error && <p role="alert" className="w-full text-red-600">{state.error}</p>}
    </form>
  );
}

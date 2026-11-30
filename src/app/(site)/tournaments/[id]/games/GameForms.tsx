"use client";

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
  playedOn: string | null;
  homeStats: SideStats;
  awayStats: SideStats;
}

const STATS: { key: keyof SideStats; name: string; label: string }[] = [
  { key: "shots", name: "Shots", label: "Shots" },
  { key: "hits", name: "Hits", label: "Hits" },
  { key: "faceoffsWon", name: "FaceoffsWon", label: "Faceoffs won" },
  { key: "penaltyMinutes", name: "PenaltyMinutes", label: "Penalty minutes" },
  { key: "powerPlayGoals", name: "PowerPlayGoals", label: "Power play goals" },
  { key: "powerPlays", name: "PowerPlays", label: "Power plays" },
];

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
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  async function read() {
    const image = file.current?.files?.[0];
    if (!image || !form.current) return setMessage({ text: "Choose a photo first.", error: true });
    setBusy(true);
    setMessage(null);
    try {
      const body = new FormData();
      body.set("image", image);
      const response = await fetch("/api/v1/stats-photo", { method: "POST", body });
      const json = await response.json();
      if (!response.ok) return setMessage({ text: json.error?.message ?? "The reading failed.", error: true });
      const reading: PhotoReading = json.data;
      if (!reading.isStatsScreen) return setMessage({ text: "This does not look like a game stats screen.", error: true });
      fill(form.current, "away", reading.away);
      fill(form.current, "home", reading.home);
      form.current.querySelector("details")?.setAttribute("open", "");
      const teams = [reading.away.team, reading.home.team].filter(Boolean).join(" – ");
      setMessage({ text: `Read ${teams ? `${teams}, ` : ""}${reading.confidence} confidence. Check the numbers before saving. ${reading.notes}`.trim() });
    } catch {
      setMessage({ text: "The reading failed: no answer from the server.", error: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex w-full flex-wrap items-center gap-2">
      <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" aria-label="Photo of the stats screen" className="text-sm" />
      <button type="button" onClick={read} disabled={busy} className="rounded border border-current/40 px-3 py-1 disabled:opacity-60">
        {busy ? "Reading…" : "Read from a photo"}
      </button>
      {message && <p role={message.error ? "alert" : "status"} className={message.error ? "text-red-600" : ""}>{message.text}</p>}
    </div>
  );
}

export function GameRow({ tournamentId, game, canReadPhotos = false }: { tournamentId: number; game: GameLine; canReadPhotos?: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(changeGames, {});
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} action={action} className="flex flex-wrap items-center gap-2 py-2 text-sm">
      <input type="hidden" name="id" value={tournamentId} />
      <input type="hidden" name="gameId" value={game.id} />
      <span className="w-40 text-right">{game.home}</span>
      <input name="homeScore" type="number" min={0} max={99} defaultValue={game.homeScore} disabled={game.closed} className={`${input} w-14`} aria-label={`${game.home} goals`} />
      <span>–</span>
      <input name="awayScore" type="number" min={0} max={99} defaultValue={game.awayScore} disabled={game.closed} className={`${input} w-14`} aria-label={`${game.away} goals`} />
      <span className="w-40">{game.away}</span>
      <select name="winType" defaultValue={game.winType} disabled={game.closed} className={input} aria-label="Decided in">
        <option value={1}>Regulation</option>
        <option value={2}>Overtime</option>
        <option value={3}>Shootout</option>
        <option value={4}>Walkover</option>
      </select>
      {game.closed ? (
        <>
          <button name="intent" value="reopen" disabled={pending} className="rounded border border-current/40 px-3 py-1 disabled:opacity-60">Reopen</button>
          <span className="opacity-60">{game.playedOn ?? "played"}</span>
        </>
      ) : (
        <>
          <button name="intent" value="save" disabled={pending} className="rounded bg-foreground px-3 py-1 text-background disabled:opacity-60">Save result</button>
          <button name="intent" value="delete" disabled={pending} className="rounded border border-red-600 px-3 py-1 text-red-600 disabled:opacity-60">Delete</button>
        </>
      )}
      {canReadPhotos && !game.closed && <PhotoReader form={form} />}
      <details className="w-full">
        <summary className="cursor-pointer opacity-70">Stats (optional)</summary>
        <div className="mt-2 grid grid-cols-[auto_6rem_6rem] items-center gap-x-3 gap-y-1">
          <span />
          <span className="font-medium">{game.home}</span>
          <span className="font-medium">{game.away}</span>
          {STATS.map(({ key, name, label }) => (
            <Fragment key={key}>
              <span>{label}</span>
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
                  aria-label={`${side === "home" ? game.home : game.away} ${label.toLowerCase()}`}
                />
              ))}
            </Fragment>
          ))}
        </div>
      </details>
      {state.error && <p role="alert" className="w-full text-red-600">{state.error}</p>}
    </form>
  );
}

export function AddGame({ tournamentId, players, divisions }: { tournamentId: number; players: { id: number; label: string }[]; divisions: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(changeGames, {});
  const select = (name: string) => (
    <select name={name} required className={input} aria-label={name === "homePlayerId" ? "Home" : "Away"}>
      {players.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
    </select>
  );
  return (
    <form action={action} className="flex flex-wrap items-end gap-2 text-sm">
      <input type="hidden" name="id" value={tournamentId} />
      <input type="hidden" name="intent" value="add" />
      <label className="flex flex-col gap-1">Round
        <select name="gameType" className={input}>
          <option value={0}>Regular season</option>
          <option value={99}>Wild card</option>
          <option value={5}>Eighthfinal</option>
          <option value={4}>Quarterfinal</option>
          <option value={3}>Semifinal</option>
          <option value={2}>Bronze game</option>
          <option value={1}>Final</option>
        </select>
      </label>
      <label className="flex flex-col gap-1">Division (regular season)
        <select name="division" className={input}>{Array.from({ length: divisions }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>
      </label>
      <label className="flex flex-col gap-1">Home{select("homePlayerId")}</label>
      <label className="flex flex-col gap-1">Away{select("awayPlayerId")}</label>
      <button disabled={pending} className="rounded bg-foreground px-3 py-1 text-background disabled:opacity-60">Add the game</button>
      {state.error && <p role="alert" className="w-full text-red-600">{state.error}</p>}
    </form>
  );
}

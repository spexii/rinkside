"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { MediaItem } from "@/services/media";

const input = "rounded border border-current/30 bg-transparent p-1 text-sm";

export interface GameOption {
  id: number;
  label: string;
}

/** Calls the API and refreshes the page. Returns the error message, or null when it worked. */
async function call(url: string, init: RequestInit, t: ReturnType<typeof useTranslations<"media">>): Promise<string | null> {
  try {
    const response = await fetch(url, init);
    if (response.ok) return null;
    const json = await response.json().catch(() => null);
    return json?.error?.message ?? t("failed", { status: response.status });
  } catch {
    return t("noAnswer");
  }
}

export function Upload({ tournamentId, games }: { tournamentId: number; games: GameOption[] }) {
  const t = useTranslations("media");
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const file = data.get("image");
    if (!(file instanceof File && file.size > 0)) data.delete("image");
    if (!data.get("video")) data.delete("video");
    if (!data.has("image") && !data.has("video")) return setError(t("needOne"));
    setBusy(true);
    setError(null);
    setDone(null);
    const problem = await call(`/api/v1/tournaments/${tournamentId}/media`, { method: "POST", body: data }, t);
    setBusy(false);
    if (problem) return setError(problem);
    form.current?.reset();
    setDone(t("added"));
    router.refresh();
  }

  return (
    <form ref={form} onSubmit={submit} className="flex flex-wrap items-end gap-3 text-sm">
      <label className="flex flex-col gap-1">{t("image")}
        <input name="image" type="file" accept="image/jpeg,image/png" className="text-sm" />
      </label>
      <label className="flex flex-col gap-1">{t("orVideo")}
        <input name="video" type="text" placeholder="https://youtu.be/…" className={`${input} w-56`} />
      </label>
      <label className="flex flex-col gap-1">{t("game")}
        <select name="gameId" className={input}>
          <option value="">{t("theTournament")}</option>
          {games.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1">{t("category")}
        <select name="category" className={input}>
          <option value="">{t("noCategory")}</option>
          <option value="stats">{t("stats")}</option>
          <option value="pose">{t("pose")}</option>
        </select>
      </label>
      <label className="flex flex-col gap-1">{t("caption")}
        <input name="caption" type="text" maxLength={300} className={`${input} w-56`} />
      </label>
      <button disabled={busy} className="rounded bg-foreground px-3 py-1 text-background disabled:opacity-60">{busy ? t("adding") : t("add")}</button>
      {error && <p role="alert" className="w-full text-red-600">{error}</p>}
      {done && <p role="status" className="w-full">{done}</p>}
    </form>
  );
}

export function MediaRow({ item, game }: { item: MediaItem; game: string | null }) {
  const t = useTranslations("media");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function act(init: RequestInit, url = `/api/v1/media/${item.id}`) {
    setBusy(true);
    setError(null);
    const problem = await call(url, init, t);
    setBusy(false);
    if (problem) return setError(problem);
    router.refresh();
  }
  const patch = (body: object) => act({ method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

  return (
    <li className="flex flex-wrap items-center gap-3 py-2 text-sm">
      {item.kind === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element -- a small thumbnail served by us
        <img src={item.thumbnailUrl!} alt="" className="h-16 w-24 rounded border border-current/20 object-cover" />
      ) : (
        <span className="flex h-16 w-24 items-center justify-center rounded border border-current/20 opacity-70">{t("videoLabel")}</span>
      )}
      <span className="w-40 opacity-70">{game ?? t("theTournament")}</span>
      {item.kind === "image" && (
        <select
          aria-label={t("category")}
          value={item.category ?? ""}
          disabled={busy}
          onChange={(e) => patch({ category: e.target.value || null })}
          className={input}
        >
          <option value="">{t("noCategory")}</option>
          <option value="stats">{t("stats")}</option>
          <option value="pose">{t("pose")}</option>
        </select>
      )}
      <form
        className="flex gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          patch({ caption: new FormData(e.currentTarget).get("caption") });
        }}
      >
        <input name="caption" defaultValue={item.caption ?? ""} maxLength={300} aria-label={t("caption")} className={`${input} w-56`} />
        <button disabled={busy} className="rounded border border-current/40 px-2 py-1 disabled:opacity-60">{t("saveCaption")}</button>
      </form>
      {item.kind === "image" && (
        <>
          <button type="button" disabled={busy} onClick={() => patch({ move: "up" })} aria-label={t("earlier")} className="rounded border border-current/40 px-2 py-1 disabled:opacity-60">↑</button>
          <button type="button" disabled={busy} onClick={() => patch({ move: "down" })} aria-label={t("later")} className="rounded border border-current/40 px-2 py-1 disabled:opacity-60">↓</button>
        </>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() => confirm(t("confirmDelete")) && act({ method: "DELETE" })}
        className="rounded border border-red-600 px-2 py-1 text-red-600 disabled:opacity-60"
      >
        {useTranslations("common")("delete")}
      </button>
      {error && <p role="alert" className="w-full text-red-600">{error}</p>}
    </li>
  );
}

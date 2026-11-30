"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import type { FormState } from "@/app/formState";
import { addUser, changeUser } from "../actions";

const input = "rounded border border-current/30 bg-transparent p-1 text-sm";
const ROLES = ["user", "moderator", "admin"] as const;

export interface PlayerOption { id: number; label: string }

function Status({ state }: { state: FormState }) {
  return (
    <>
      {state.message && <p role="status" className="w-full text-sm">{state.message}</p>}
      {state.error && <p role="alert" className="w-full text-sm text-red-600">{state.error}</p>}
    </>
  );
}

function Roles() {
  const t = useTranslations("nav");
  return ROLES.map((r) => <option key={r} value={r}>{t(`role_${r}`)}</option>);
}

export function AddUser({ players }: { players: PlayerOption[] }) {
  const t = useTranslations("admin");
  const c = useTranslations("common");
  const [state, action, pending] = useActionState<FormState, FormData>(addUser, {});
  return (
    <form action={action} className="grid max-w-xl grid-cols-2 gap-3 text-sm">
      <label className="flex flex-col gap-1">{c("name")}<input name="name" required className={input} /></label>
      <label className="flex flex-col gap-1">{c("email")}<input name="email" type="email" required className={input} /></label>
      <label className="flex flex-col gap-1">{t("username")}<input name="username" required className={input} /></label>
      <label className="flex flex-col gap-1">{t("passwordNew")}<input name="password" type="password" required minLength={8} autoComplete="new-password" className={input} /></label>
      <label className="flex flex-col gap-1">{t("role")}<select name="role" defaultValue="user" className={input}><Roles /></select></label>
      <label className="flex flex-col gap-1">{t("player")}<select name="playerId" className={input}><option value="">{c("none")}</option>{players.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
      <div className="col-span-2 flex flex-wrap items-center gap-2">
        <button disabled={pending} className="rounded bg-foreground px-3 py-1 text-background disabled:opacity-60">{t("makeSubmit")}</button>
        <Status state={state} />
      </div>
    </form>
  );
}

export function UserRow({ user, players }: { user: { id: string; name: string; email: string; username: string | null; role: string; banned: boolean; banReason: string | null; playerId: number | null }; players: PlayerOption[] }) {
  const t = useTranslations("admin");
  const c = useTranslations("common");
  const [state, action, pending] = useActionState<FormState, FormData>(changeUser, {});
  return (
    <form action={action} className="flex flex-wrap items-center gap-2 py-3 text-sm">
      <input type="hidden" name="userId" value={user.id} />
      <span className="w-56"><strong>{user.username}</strong> <span className="opacity-70">{user.name} · {user.email}</span></span>
      <select name="role" defaultValue={user.role} className={input} aria-label={t("role")}><Roles /></select>
      <select name="playerId" defaultValue={user.playerId ?? ""} className={input} aria-label={t("player")}><option value="">{t("noPlayer")}</option>{players.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
      <label className="flex items-center gap-1"><input type="checkbox" name="banned" defaultChecked={user.banned} /> {t("banned")}</label>
      <input name="banReason" defaultValue={user.banReason ?? ""} placeholder={t("reason")} className={`${input} w-32`} aria-label={t("banReason")} />
      <button name="intent" value="save" disabled={pending} className="rounded border border-current/40 px-3 py-1 disabled:opacity-60">{c("save")}</button>
      <input name="password" type="password" minLength={8} placeholder={t("newPassword")} autoComplete="new-password" className={`${input} w-36`} aria-label={t("newPassword")} />
      <button name="intent" value="password" disabled={pending} className="rounded border border-current/40 px-3 py-1 disabled:opacity-60">{t("setPassword")}</button>
      <Status state={state} />
    </form>
  );
}

"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/formState";
import { addUser, changeUser } from "../actions";

const input = "rounded border border-current/30 bg-transparent p-1 text-sm";
const ROLES = ["user", "moderator", "admin"];

export interface PlayerOption { id: number; label: string }

function Status({ state }: { state: FormState }) {
  return (
    <>
      {state.message && <p role="status" className="w-full text-sm">{state.message}</p>}
      {state.error && <p role="alert" className="w-full text-sm text-red-600">{state.error}</p>}
    </>
  );
}

export function AddUser({ players }: { players: PlayerOption[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addUser, {});
  return (
    <form action={action} className="grid max-w-xl grid-cols-2 gap-3 text-sm">
      <label className="flex flex-col gap-1">Name<input name="name" required className={input} /></label>
      <label className="flex flex-col gap-1">Email<input name="email" type="email" required className={input} /></label>
      <label className="flex flex-col gap-1">Username<input name="username" required className={input} /></label>
      <label className="flex flex-col gap-1">Password (8 or more)<input name="password" type="password" required minLength={8} autoComplete="new-password" className={input} /></label>
      <label className="flex flex-col gap-1">Role<select name="role" defaultValue="user" className={input}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select></label>
      <label className="flex flex-col gap-1">Player<select name="playerId" className={input}><option value="">None</option>{players.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
      <div className="col-span-2 flex flex-wrap items-center gap-2">
        <button disabled={pending} className="rounded bg-foreground px-3 py-1 text-background disabled:opacity-60">Make the account</button>
        <Status state={state} />
      </div>
    </form>
  );
}

export function UserRow({ user, players }: { user: { id: string; name: string; email: string; username: string | null; role: string; banned: boolean; banReason: string | null; playerId: number | null }; players: PlayerOption[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(changeUser, {});
  return (
    <form action={action} className="flex flex-wrap items-center gap-2 py-3 text-sm">
      <input type="hidden" name="userId" value={user.id} />
      <span className="w-56"><strong>{user.username}</strong> <span className="opacity-70">{user.name} · {user.email}</span></span>
      <select name="role" defaultValue={user.role} className={input} aria-label="Role">{ROLES.map((r) => <option key={r}>{r}</option>)}</select>
      <select name="playerId" defaultValue={user.playerId ?? ""} className={input} aria-label="Player"><option value="">No player</option>{players.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
      <label className="flex items-center gap-1"><input type="checkbox" name="banned" defaultChecked={user.banned} /> Banned</label>
      <input name="banReason" defaultValue={user.banReason ?? ""} placeholder="Reason" className={`${input} w-32`} aria-label="Ban reason" />
      <button name="intent" value="save" disabled={pending} className="rounded border border-current/40 px-3 py-1 disabled:opacity-60">Save</button>
      <input name="password" type="password" minLength={8} placeholder="New password" autoComplete="new-password" className={`${input} w-36`} aria-label="New password" />
      <button name="intent" value="password" disabled={pending} className="rounded border border-current/40 px-3 py-1 disabled:opacity-60">Set password</button>
      <Status state={state} />
    </form>
  );
}

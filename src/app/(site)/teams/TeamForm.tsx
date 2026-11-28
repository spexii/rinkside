"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/formState";
import { removeTeam, saveTeam } from "./actions";

const input = "rounded border border-current/30 bg-transparent p-2 text-base";

export function TeamForm({ team }: { team?: { id: number; city: string; name: string; initials: string } }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveTeam, {});
  const [removed, remove, removing] = useActionState<FormState, FormData>(removeTeam, {});

  return (
    <div className="flex flex-col gap-4">
      <form action={action} className="flex flex-col gap-4">
        {team && <input type="hidden" name="id" value={team.id} />}
        <label className="flex flex-col gap-1 text-sm">City<input name="city" defaultValue={team?.city} required maxLength={100} className={input} /></label>
        <label className="flex flex-col gap-1 text-sm">Name<input name="name" defaultValue={team?.name} required maxLength={100} className={input} /></label>
        <label className="flex flex-col gap-1 text-sm">Initials (letters and digits)<input name="initials" defaultValue={team?.initials} required maxLength={10} pattern="[A-Za-z0-9]{1,10}" className={input} /></label>
        {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
        <button disabled={pending} className="rounded bg-foreground p-2 text-background disabled:opacity-60">Save</button>
      </form>
      {team && (
        <form action={remove} className="flex flex-col gap-2">
          <input type="hidden" name="id" value={team.id} />
          {removed.error && <p role="alert" className="text-sm text-red-600">{removed.error}</p>}
          <button disabled={removing} className="rounded border border-red-600 p-2 text-red-600 disabled:opacity-60">Delete the team</button>
        </form>
      )}
    </div>
  );
}

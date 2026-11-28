"use client";

import { useActionState } from "react";
import { setUp, type SetupState } from "./actions";

const input = "rounded border border-current/30 bg-transparent p-2 text-base";

export function SetupForm() {
  const [state, action, pending] = useActionState<SetupState, FormData>(setUp, {});

  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        Name of the site
        <input name="siteName" defaultValue="Rinkside" className={input} />
      </label>
      <h2 className="mt-2 font-semibold">The first admin</h2>
      <label className="flex flex-col gap-1 text-sm">
        Name
        <input name="name" autoComplete="name" required className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Email
        <input name="email" type="email" autoComplete="email" required className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Username (3 to 30 letters, digits, _ or .)
        <input name="username" autoComplete="username" required className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Password (at least 8 characters)
        <input name="password" type="password" autoComplete="new-password" required minLength={8} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Password again
        <input name="again" type="password" autoComplete="new-password" required minLength={8} className={input} />
      </label>
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      <button disabled={pending} className="rounded bg-foreground p-2 text-background disabled:opacity-60">Finish setup</button>
    </form>
  );
}

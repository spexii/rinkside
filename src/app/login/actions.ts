"use server";

import { redirect } from "next/navigation";
import { getAuth } from "@/auth/server";

export interface FormState {
  error?: string;
}

/** Signs in with a username or an email, whichever was typed. */
export async function signIn(_state: FormState, form: FormData): Promise<FormState> {
  const who = String(form.get("who") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (who === "" || password === "") return { error: "Enter your username or email and your password." };

  try {
    const auth = getAuth();
    if (who.includes("@")) await auth.api.signInEmail({ body: { email: who, password } });
    else await auth.api.signInUsername({ body: { username: who, password } });
  } catch {
    return { error: "Wrong username or password." };
  }
  redirect("/");
}

export async function signOut(): Promise<void> {
  const { headers } = await import("next/headers");
  await getAuth().api.signOut({ headers: await headers() });
  redirect("/");
}

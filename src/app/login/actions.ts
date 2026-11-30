"use server";

import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { getAuth } from "@/auth/server";

export interface FormState {
  error?: string;
}

/** Signs in with a username or an email, whichever was typed. */
export async function signIn(_state: FormState, form: FormData): Promise<FormState> {
  const t = await getTranslations("login");
  const who = String(form.get("who") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (who === "" || password === "") return { error: t("missing") };

  try {
    const auth = getAuth();
    if (who.includes("@")) await auth.api.signInEmail({ body: { email: who, password } });
    else await auth.api.signInUsername({ body: { username: who, password } });
  } catch {
    return { error: t("wrong") };
  }
  redirect("/");
}

export async function signOut(): Promise<void> {
  const { headers } = await import("next/headers");
  await getAuth().api.signOut({ headers: await headers() });
  redirect("/");
}

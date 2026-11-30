"use server";

import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { errorText } from "@/i18n/errors";
import { InvalidUser } from "@/auth/createUser";
import { getAuth } from "@/auth/server";
import { getDb } from "@/db/server";
import { isLocale, DEFAULT_LOCALE } from "@/i18n/locales";
import { AlreadySetUp, completeSetup } from "@/services/setup";

export interface SetupState {
  error?: string;
}

export async function setUp(_state: SetupState, form: FormData): Promise<SetupState> {
  const t = await getTranslations("setup");
  const text = (name: string) => String(form.get(name) ?? "").trim();
  const language = text("language");
  if (String(form.get("password") ?? "") !== String(form.get("again") ?? "")) return { error: t("mismatch") };

  try {
    await completeSetup(getDb(), getAuth(), {
      admin: { name: text("name"), email: text("email"), username: text("username"), password: String(form.get("password") ?? "") },
      settings: { siteName: text("siteName") || "Rinkside", language: isLocale(language) ? language : DEFAULT_LOCALE },
    });
  } catch (error) {
    if (error instanceof AlreadySetUp) redirect("/login");
    if (error instanceof InvalidUser) return { error: errorText(error, await getTranslations("errors")) };
    // A username or an email that is taken
    return { error: t("failed") };
  }
  redirect("/login");
}

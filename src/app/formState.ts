import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { errorText } from "@/i18n/errors";
import { Forbidden } from "@/policy/policy";
import { ServiceError } from "@/services/errors";

export interface FormState {
  error?: string;
  /** What was done, for a change that stays on the page. */
  message?: string;
}

/** Runs a change from a form: a bad input or a thing in use comes back as a message, a missing right goes to sign in. */
export async function attempt(change: () => Promise<void>): Promise<FormState> {
  try {
    await change();
    return {};
  } catch (error) {
    if (error instanceof ServiceError) return { error: errorText(error, await getTranslations("errors")) };
    if (error instanceof Forbidden) redirect(error.signedIn ? "/" : "/login");
    throw error;
  }
}

export const field = (form: FormData, name: string) => String(form.get(name) ?? "");
export const idOf = (form: FormData) => Number(form.get("id"));

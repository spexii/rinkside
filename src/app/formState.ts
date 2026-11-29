import { redirect } from "next/navigation";
import { Forbidden } from "@/policy/policy";
import { InUse, InvalidInput } from "@/services/errors";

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
    if (error instanceof InvalidInput || error instanceof InUse) return { error: error.message };
    if (error instanceof Forbidden) redirect(error.signedIn ? "/" : "/login");
    throw error;
  }
}

export const field = (form: FormData, name: string) => String(form.get(name) ?? "");
export const idOf = (form: FormData) => Number(form.get("id"));

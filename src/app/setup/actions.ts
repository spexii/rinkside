"use server";

import { redirect } from "next/navigation";
import { InvalidUser } from "@/auth/createUser";
import { getAuth } from "@/auth/server";
import { getDb } from "@/db/server";
import { AlreadySetUp, completeSetup } from "@/services/setup";

export interface SetupState {
  error?: string;
}

export async function setUp(_state: SetupState, form: FormData): Promise<SetupState> {
  const text = (name: string) => String(form.get(name) ?? "").trim();
  if (String(form.get("password") ?? "") !== String(form.get("again") ?? "")) return { error: "The passwords are not the same." };

  try {
    await completeSetup(getDb(), getAuth(), {
      admin: { name: text("name"), email: text("email"), username: text("username"), password: String(form.get("password") ?? "") },
      settings: { siteName: text("siteName") || "Rinkside" },
    });
  } catch (error) {
    if (error instanceof AlreadySetUp) redirect("/login");
    if (error instanceof InvalidUser) return { error: error.message };
    // A username or an email that is taken
    return { error: "The account could not be made. The username or the email may be in use." };
  }
  redirect("/login");
}

"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { attempt, field, type FormState } from "@/app/formState";
import { requestContext } from "@/app/serviceContext";
import { createMyToken, revokeMyToken } from "@/services/tokens";

export interface TokenState extends FormState {
  /** The new token. It is shown once and not kept anywhere else. */
  token?: string;
}

export async function makeToken(_state: TokenState, form: FormData): Promise<TokenState> {
  let token = "";
  const state = await attempt(async () => {
    token = (await createMyToken(await requestContext(), field(form, "name"))).token;
  });
  revalidatePath("/tokens");
  return state.error ? state : { token };
}

export async function revokeToken(_state: FormState, form: FormData): Promise<FormState> {
  let found = false;
  const state = await attempt(async () => {
    found = await revokeMyToken(await requestContext(), field(form, "id"));
  });
  revalidatePath("/tokens");
  return state.error ? state : { message: (await getTranslations("tokens"))(found ? "revoked" : "gone") };
}

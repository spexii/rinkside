"use server";

import { redirect } from "next/navigation";
import { attempt, field, idOf, type FormState } from "@/app/formState";
import { requestContext } from "@/app/serviceContext";
import { createPlayer, deletePlayer, updatePlayer, type PlayerInput } from "@/services/people";

const input = (form: FormData): PlayerInput => ({
  firstName: field(form, "firstName"),
  lastName: field(form, "lastName"),
  nicknames: field(form, "nicknames"),
  birthDate: field(form, "birthDate"),
  additionalInfo: field(form, "additionalInfo"),
});

export async function savePlayer(_state: FormState, form: FormData): Promise<FormState> {
  let id = idOf(form);
  const state = await attempt(async () => {
    const context = await requestContext();
    if (id) await updatePlayer(context, id, input(form));
    else id = await createPlayer(context, input(form));
  });
  if (state.error) return state;
  redirect(`/players/${id}`);
}

export async function removePlayer(_state: FormState, form: FormData): Promise<FormState> {
  const state = await attempt(async () => {
    await deletePlayer(await requestContext(), idOf(form));
  });
  if (state.error) return state;
  redirect("/players");
}

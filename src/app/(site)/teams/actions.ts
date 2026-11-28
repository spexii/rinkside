"use server";

import { redirect } from "next/navigation";
import { attempt, field, idOf, type FormState } from "@/app/formState";
import { requestContext } from "@/app/serviceContext";
import { createTeam, deleteTeam, updateTeam, type TeamInput } from "@/services/people";

const input = (form: FormData): TeamInput => ({ city: field(form, "city"), name: field(form, "name"), initials: field(form, "initials") });

export async function saveTeam(_state: FormState, form: FormData): Promise<FormState> {
  const id = idOf(form);
  const state = await attempt(async () => {
    const context = await requestContext();
    if (id) await updateTeam(context, id, input(form));
    else await createTeam(context, input(form));
  });
  if (state.error) return state;
  redirect("/teams");
}

export async function removeTeam(_state: FormState, form: FormData): Promise<FormState> {
  const state = await attempt(async () => {
    await deleteTeam(await requestContext(), idOf(form));
  });
  if (state.error) return state;
  redirect("/teams");
}

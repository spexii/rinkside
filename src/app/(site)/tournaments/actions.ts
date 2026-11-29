"use server";

import { redirect } from "next/navigation";
import { attempt, field, idOf, type FormState } from "@/app/formState";
import { requestContext } from "@/app/serviceContext";
import { addEntry, createTournament, deleteTournament, removeEntry, updateEntry, updateTournament, type TournamentInput } from "@/services/tournamentAdmin";

const number = (form: FormData, name: string): number | null => {
  const v = field(form, name).trim();
  return v === "" ? null : Number(v);
};

function input(form: FormData): TournamentInput {
  const points = ["winRegulation", "winOvertime", "lossOvertime", "lossRegulation"].map((n) => number(form, n) ?? NaN);
  return {
    name: field(form, "name"),
    place: field(form, "place"),
    console: field(form, "console"),
    game: field(form, "game"),
    startDate: field(form, "startDate"),
    endDate: field(form, "endDate"),
    info: field(form, "info"),
    playerLimit: number(form, "playerLimit"),
    divisions: number(form, "divisions") ?? 1,
    qualifyingAmount: number(form, "qualifyingAmount"),
    gameCycles: number(form, "gameCycles") ?? 1,
    bestOf: {
      wildCard: number(form, "wildCard"),
      eighthfinals: number(form, "eighthfinals"),
      quarterfinals: number(form, "quarterfinals"),
      semifinals: number(form, "semifinals"),
      bronzeGame: number(form, "bronzeGame"),
      final: number(form, "final"),
    },
    format: field(form, "format") || "manual",
    bracket: field(form, "bracket") || null,
    points: { winRegulation: points[0], winOvertime: points[1], lossOvertime: points[2], lossRegulation: points[3] },
    official: form.get("official") === "on",
    allStats: form.get("allStats") === "on",
  };
}

export async function saveTournament(_state: FormState, form: FormData): Promise<FormState> {
  let id = idOf(form);
  const state = await attempt(async () => {
    const context = await requestContext();
    if (id) {
      if (!(await updateTournament(context, id, input(form)))) throw new Error("No such tournament");
    } else id = await createTournament(context, input(form));
  });
  if (state.error) return state;
  redirect(`/tournaments/${id}`);
}

export async function removeTournament(_state: FormState, form: FormData): Promise<FormState> {
  const state = await attempt(async () => {
    await deleteTournament(await requestContext(), idOf(form));
  });
  if (state.error) return state;
  redirect("/tournaments");
}

export async function changeEntries(_state: FormState, form: FormData): Promise<FormState> {
  const tournamentId = idOf(form);
  const playerId = Number(form.get("playerId"));
  const intent = field(form, "intent");
  return attempt(async () => {
    const context = await requestContext();
    if (intent === "add") {
      await addEntry(context, tournamentId, { playerId, division: number(form, "division") ?? 0, teamId: number(form, "teamId") });
    } else if (intent === "remove") {
      await removeEntry(context, tournamentId, playerId);
    } else if (intent === "save") {
      await updateEntry(context, tournamentId, playerId, {
        division: number(form, "division") ?? 0,
        teamId: number(form, "teamId"),
        disqualified: form.get("disqualified") === "on",
      });
    }
  });
}

"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { attempt, field, idOf, type FormState } from "@/app/formState";
import { requestContext } from "@/app/serviceContext";
import { createGame, deleteGame, reopenGame, restoreGame, saveResult, voidGame, type SideStats } from "@/services/games";
import { closeTournament, planPlayoffs, reopenTournament } from "@/services/playoffs";
import { clearSchedule, drawPickOrder, generateSchedule } from "@/services/schedule";
import { addEntry, createTournament, deleteTournament, removeEntry, updateEntry, updateTournament, type TournamentInput } from "@/services/tournamentAdmin";

const number = (form: FormData, name: string): number | null => {
  const v = field(form, name).trim();
  return v === "" ? null : Number(v);
};

/** The optional stats of a side: the fields are named like `homeShots`, empty means not entered. */
function sideStats(form: FormData, prefix: "home" | "away"): SideStats {
  const get = (name: string) => number(form, `${prefix}${name}`);
  return {
    shots: get("Shots"),
    hits: get("Hits"),
    faceoffsWon: get("FaceoffsWon"),
    penaltyMinutes: get("PenaltyMinutes"),
    powerPlayGoals: get("PowerPlayGoals"),
    powerPlays: get("PowerPlays"),
  };
}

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
  const state = await attempt(async () => {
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
  if (state.error) return state;
  revalidatePath(`/tournaments/${tournamentId}`, "layout");
  return {};
}

/** The schedule and the pick order: the intent is "generate", "clear" or "draw". The message says what was done. */
export async function runTournamentTool(_state: FormState, form: FormData): Promise<FormState> {
  const id = idOf(form);
  const intent = field(form, "intent");
  const t = await getTranslations("actions");
  let done = "";
  const state = await attempt(async () => {
    const context = await requestContext();
    if (intent === "generate") done = t("scheduleMade", { count: await generateSchedule(context, id) });
    else if (intent === "clear") done = t("scheduleCleared", { count: await clearSchedule(context, id) });
    else if (intent === "draw") done = t("pickDrawn", { count: (await drawPickOrder(context, id)).length });
  });
  if (state.error) return state;
  revalidatePath(`/tournaments/${id}`, "layout");
  return { message: done };
}

/** The games page: the intent is "save" (closes the game), "reopen", "void" (not played, with a reason), "restore", "delete" or "add". */
export async function changeGames(_state: FormState, form: FormData): Promise<FormState> {
  const tournamentId = idOf(form);
  const gameId = Number(form.get("gameId"));
  const intent = field(form, "intent");
  const state = await attempt(async () => {
    const context = await requestContext();
    if (intent === "save") {
      await saveResult(context, gameId, {
        homeScore: number(form, "homeScore") ?? NaN,
        awayScore: number(form, "awayScore") ?? NaN,
        winType: number(form, "winType") ?? 1,
        closed: true,
        playedOn: new Date().toISOString().slice(0, 10),
        home: sideStats(form, "home"),
        away: sideStats(form, "away"),
      });
    } else if (intent === "reopen") await reopenGame(context, gameId);
    else if (intent === "void") await voidGame(context, gameId, field(form, "reason"));
    else if (intent === "restore") await restoreGame(context, gameId);
    else if (intent === "delete") await deleteGame(context, gameId);
    else if (intent === "add") {
      await createGame(context, tournamentId, {
        gameType: number(form, "gameType") ?? 0,
        division: number(form, "division") ?? 0,
        homePlayerId: number(form, "homePlayerId") ?? NaN,
        awayPlayerId: number(form, "awayPlayerId") ?? NaN,
      });
    }
  });
  if (state.error) return state;
  revalidatePath(`/tournaments/${tournamentId}`, "layout");
  return {};
}

/** The playoffs and closing: the intent is "plan" (the next round), "close" or "reopen" (admins). */
export async function runClosing(_state: FormState, form: FormData): Promise<FormState> {
  const id = idOf(form);
  const intent = field(form, "intent");
  const t = await getTranslations("actions");
  let done = "";
  const state = await attempt(async () => {
    const context = await requestContext();
    if (intent === "plan") {
      const result = await planPlayoffs(context, id);
      done =
        result.status === "created" ? t("playoffsMade", { count: result.created })
        : result.status === "waiting" ? t("waiting")
        : result.status === "open" ? t("open")
        : t("allPlayed");
    } else if (intent === "close") {
      const winner = number(form, "bronzeWinner");
      await closeTournament(context, id, { bronzeWinner: winner ?? undefined, note: field(form, "note") });
      done = t("closed");
    } else if (intent === "reopen") {
      await reopenTournament(context, id);
      done = t("reopened");
    }
  });
  if (state.error) return state;
  revalidatePath(`/tournaments/${id}`, "layout");
  return { message: done };
}

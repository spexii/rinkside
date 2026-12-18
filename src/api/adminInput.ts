import type { PlayerInput } from "@/services/people";
import type { EntryChange, EntryInput, TournamentInput } from "@/services/tournamentAdmin";
import { integer, optionalBoolean, optionalInteger, optionalObject, optionalText, text, type Body } from "./body";

/** Null or missing is "not given", for the fields that have a default. */
const given = <T>(value: T | null): T | undefined => value ?? undefined;

const ROUNDS = ["wildCard", "eighthfinals", "quarterfinals", "semifinals", "bronzeGame", "final"] as const;

/**
 * A tournament: `{ name, place, console, game, startDate, endDate?, info?, playerLimit?, divisions?, qualifyingAmount?,
 * gameCycles?, bestOf?, format?, bracket?, points?, official?, allStats? }`. `bestOf` has the series length of each
 * round (`wildCard`, `eighthfinals`, `quarterfinals`, `semifinals`, `bronzeGame`, `final`): a round that is missing or
 * null is not played. `points` has `winRegulation`, `winOvertime`, `lossOvertime` and `lossRegulation`.
 */
export function parseTournament(body: Body): TournamentInput {
  const best = optionalObject(body, "bestOf");
  const points = optionalObject(body, "points");
  return {
    name: text(body, "name"),
    place: text(body, "place"),
    console: text(body, "console"),
    game: text(body, "game"),
    startDate: text(body, "startDate"),
    endDate: optionalText(body, "endDate"),
    info: optionalText(body, "info"),
    playerLimit: optionalInteger(body, "playerLimit"),
    divisions: given(optionalInteger(body, "divisions")),
    qualifyingAmount: optionalInteger(body, "qualifyingAmount"),
    gameCycles: given(optionalInteger(body, "gameCycles")),
    bestOf: best && Object.fromEntries(ROUNDS.map((round) => [round, optionalInteger(best, round)])),
    format: given(optionalText(body, "format")),
    bracket: optionalText(body, "bracket"),
    points: points && {
      winRegulation: integer(points, "winRegulation"),
      winOvertime: integer(points, "winOvertime"),
      lossOvertime: integer(points, "lossOvertime"),
      lossRegulation: integer(points, "lossRegulation"),
    },
    official: optionalBoolean(body, "official"),
    allStats: optionalBoolean(body, "allStats"),
  };
}

/** `{ firstName, lastName, nicknames?, birthDate?, additionalInfo? }`. */
export function parsePlayer(body: Body): PlayerInput {
  return {
    firstName: text(body, "firstName"),
    lastName: text(body, "lastName"),
    nicknames: optionalText(body, "nicknames"),
    birthDate: optionalText(body, "birthDate"),
    additionalInfo: optionalText(body, "additionalInfo"),
  };
}

/** `{ playerId, division?, teamId? }`: a player enters the tournament. */
export function parseEntry(body: Body): EntryInput {
  return { playerId: integer(body, "playerId"), division: given(optionalInteger(body, "division")), teamId: optionalInteger(body, "teamId") };
}

/** `{ division?, teamId?, disqualified? }`: what is given changes, the rest stays. `teamId: null` takes the team off. */
export function parseEntryChange(body: Body): EntryChange {
  const change: EntryChange = {};
  if (body.division !== undefined) change.division = integer(body, "division");
  if (body.teamId !== undefined) change.teamId = optionalInteger(body, "teamId");
  const disqualified = optionalBoolean(body, "disqualified");
  if (disqualified !== undefined) change.disqualified = disqualified;
  return change;
}

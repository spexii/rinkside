import { errorResponse, jsonBody, respond } from "../respond";
import { parseTournament } from "@/api/adminInput";
import { listTournaments } from "@/services/tournaments";
import { createTournament } from "@/services/tournamentAdmin";

export const dynamic = "force-dynamic";

export const GET = () => respond(listTournaments);

/** Makes a tournament (moderators): see `parseTournament` for the body. */
export async function POST(request: Request) {
  let input;
  try {
    input = parseTournament(await jsonBody(request));
  } catch (error) {
    return errorResponse(error);
  }
  return respond(async (context) => ({ id: await createTournament(context, input) }), 201);
}

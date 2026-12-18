import { errorResponse, jsonBody, respond } from "../respond";
import { parsePlayer } from "@/api/adminInput";
import { listPlayers } from "@/services/players";
import { createPlayer } from "@/services/people";

export const dynamic = "force-dynamic";

export const GET = () => respond(listPlayers);

/** Adds a player (moderators): see `parsePlayer` for the body. */
export async function POST(request: Request) {
  let input;
  try {
    input = parsePlayer(await jsonBody(request));
  } catch (error) {
    return errorResponse(error);
  }
  return respond(async (context) => ({ id: await createPlayer(context, input) }), 201);
}

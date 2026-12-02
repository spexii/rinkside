import { errorResponse, jsonBody, notFound, parseId, respond, respondById } from "../../../respond";
import { parseNewGame } from "@/api/gameInput";
import { createGame, listGames } from "@/services/games";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export const GET = (_request: Request, { params }: Params) => respondById(params, listGames);

/** Adds a game to a tournament: see `parseNewGame` for the body. The result is saved afterwards. */
export async function POST(request: Request, { params }: Params) {
  const id = parseId((await params).id);
  if (id === null) return notFound();
  let input;
  try {
    input = parseNewGame(await jsonBody(request));
  } catch (error) {
    return errorResponse(error);
  }
  return respond(async (context) => ({ id: await createGame(context, id, input) }), 201);
}

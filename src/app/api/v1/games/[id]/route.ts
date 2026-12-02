import { errorResponse, jsonBody, notFound, parseId, respond } from "../../respond";
import { parseResult } from "@/api/gameInput";
import { deleteGame, saveResult } from "@/services/games";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Saves the result of a game: see `parseResult` for the body. `closed: false` saves it as still to be played. */
export async function PUT(request: Request, { params }: Params) {
  const id = parseId((await params).id);
  if (id === null) return notFound();
  let result;
  try {
    result = parseResult(await jsonBody(request));
  } catch (error) {
    return errorResponse(error);
  }
  return respond(async (context) => ((await saveResult(context, id, result)) ? { id } : null));
}

/** Deletes a game that is not closed. */
export async function DELETE(_request: Request, { params }: Params) {
  const id = parseId((await params).id);
  if (id === null) return notFound();
  return respond(async (context) => ((await deleteGame(context, id)) ? { deleted: true } : null));
}

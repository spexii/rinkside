import { errorResponse, jsonBody, notFound, parseId, respond, respondById } from "../../respond";
import { parsePlayer } from "@/api/adminInput";
import { getPlayer } from "@/services/players";
import { deletePlayer, updatePlayer } from "@/services/people";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export const GET = (_request: Request, { params }: Params) => respondById(params, getPlayer);

/** Changes a player (moderators): the body is the whole player, see `parsePlayer`. */
export async function PUT(request: Request, { params }: Params) {
  const id = parseId((await params).id);
  if (id === null) return notFound();
  let input;
  try {
    input = parsePlayer(await jsonBody(request));
  } catch (error) {
    return errorResponse(error);
  }
  return respond(async (context) => ((await updatePlayer(context, id, input)) ? { id } : null));
}

/** Deletes a player who has not played and has no results (admins). */
export async function DELETE(_request: Request, { params }: Params) {
  const id = parseId((await params).id);
  if (id === null) return notFound();
  return respond(async (context) => ((await deletePlayer(context, id)) ? { id } : null));
}

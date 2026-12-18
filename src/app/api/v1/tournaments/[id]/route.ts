import { errorResponse, jsonBody, notFound, parseId, respond, respondById } from "../../respond";
import { parseTournament } from "@/api/adminInput";
import { getTournament } from "@/services/tournaments";
import { deleteTournament, updateTournament } from "@/services/tournamentAdmin";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export const GET = (_request: Request, { params }: Params) => respondById(params, getTournament);

/** Changes a tournament that is not closed (moderators). The body is the whole tournament, see `parseTournament`: what is missing goes back to its default. */
export async function PUT(request: Request, { params }: Params) {
  const id = parseId((await params).id);
  if (id === null) return notFound();
  let input;
  try {
    input = parseTournament(await jsonBody(request));
  } catch (error) {
    return errorResponse(error);
  }
  return respond(async (context) => ((await updateTournament(context, id, input)) ? { id } : null));
}

/** Deletes a tournament with its entries, games and results (admins). */
export async function DELETE(_request: Request, { params }: Params) {
  const id = parseId((await params).id);
  if (id === null) return notFound();
  return respond(async (context) => ((await deleteTournament(context, id)) ? { id } : null));
}

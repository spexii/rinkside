import { errorResponse, jsonBody, notFound, parseId, respond } from "../../../../respond";
import { parseEntryChange } from "@/api/adminInput";
import { removeEntry, updateEntry } from "@/services/tournamentAdmin";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; playerId: string }> };

async function ids(params: Params["params"]) {
  const { id, playerId } = await params;
  return { tournamentId: parseId(id), playerId: parseId(playerId) };
}

/** Changes the division, the team or the disqualification of an entry of an open tournament (moderators): what is given changes. */
export async function PUT(request: Request, { params }: Params) {
  const { tournamentId, playerId } = await ids(params);
  if (tournamentId === null || playerId === null) return notFound();
  let change;
  try {
    change = parseEntryChange(await jsonBody(request));
  } catch (error) {
    return errorResponse(error);
  }
  return respond(async (context) => ((await updateEntry(context, tournamentId, playerId, change)) ? { tournamentId, playerId } : null));
}

/** Takes a player out of an open tournament, when they have no games (moderators). */
export async function DELETE(_request: Request, { params }: Params) {
  const { tournamentId, playerId } = await ids(params);
  if (tournamentId === null || playerId === null) return notFound();
  return respond(async (context) => ((await removeEntry(context, tournamentId, playerId)) ? { tournamentId, playerId } : null));
}

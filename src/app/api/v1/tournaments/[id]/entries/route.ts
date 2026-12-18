import { errorResponse, jsonBody, notFound, parseId, respond } from "../../../respond";
import { parseEntry } from "@/api/adminInput";
import { addEntry } from "@/services/tournamentAdmin";

export const dynamic = "force-dynamic";

/** Puts a player in an open tournament (moderators): `{ playerId, division?, teamId? }`. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (id === null) return notFound();
  let input;
  try {
    input = parseEntry(await jsonBody(request));
  } catch (error) {
    return errorResponse(error);
  }
  return respond(async (context) => {
    await addEntry(context, id, input);
    return { tournamentId: id, playerId: input.playerId };
  }, 201);
}

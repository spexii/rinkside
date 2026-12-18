import { errorResponse, jsonBody, notFound, parseId, respond } from "../../../respond";
import { parseVoid } from "@/api/gameInput";
import { voidGame } from "@/services/games";

export const dynamic = "force-dynamic";

/** Marks a bronze game as not played: `{ reason }`. The game stays for history and closing does not wait for it. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (id === null) return notFound();
  let reason;
  try {
    reason = parseVoid(await jsonBody(request));
  } catch (error) {
    return errorResponse(error);
  }
  return respond(async (context) => ((await voidGame(context, id, reason)) ? { id } : null));
}

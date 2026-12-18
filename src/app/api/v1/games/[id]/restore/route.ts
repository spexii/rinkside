import { notFound, parseId, respond } from "../../../respond";
import { restoreGame } from "@/services/games";

export const dynamic = "force-dynamic";

/** Takes the not-played mark off a game, so it can be played after all. */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (id === null) return notFound();
  return respond(async (context) => ((await restoreGame(context, id)) ? { id } : null));
}

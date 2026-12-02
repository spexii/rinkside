import { notFound, parseId, respond } from "../../../respond";
import { reopenGame } from "@/services/games";

export const dynamic = "force-dynamic";

/** Opens a closed game again, so its result can be changed. */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (id === null) return notFound();
  return respond(async (context) => ((await reopenGame(context, id)) ? { id } : null));
}

import { jsonBody, errorResponse, notFound, parseId, respond } from "../../respond";
import { InvalidInput } from "@/services/errors";
import { deleteMedia, updateMedia, type MediaChange } from "@/services/media";
import { getStorage } from "@/storage/files";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Body: any of `caption`, `category` (stats, pose or null) and `move` (up or down). */
export async function PATCH(request: Request, { params }: Params) {
  const id = parseId((await params).id);
  if (id === null) return notFound();
  let change: MediaChange;
  try {
    const body = await jsonBody(request);
    const str = (v: unknown, what: string) => {
      if (v !== null && typeof v !== "string") throw new InvalidInput(`The ${what} must be text or null.`);
      return v;
    };
    change = {};
    if ("caption" in body) change.caption = str(body.caption, "caption");
    if ("category" in body) change.category = str(body.category, "category");
    if ("move" in body) change.move = body.move as MediaChange["move"];
  } catch (error) {
    return errorResponse(error);
  }
  return respond((context) => updateMedia(context, id, change));
}

export async function DELETE(_request: Request, { params }: Params) {
  const id = parseId((await params).id);
  if (id === null) return notFound();
  return respond(async (context) => ((await deleteMedia(context, getStorage(), id)) ? { deleted: true } : null));
}

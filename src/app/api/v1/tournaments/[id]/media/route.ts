import { errorResponse, parseId, respond, respondById, notFound } from "../../../respond";
import { MAX_UPLOAD_BYTES } from "@/images/process";
import { InvalidInput } from "@/services/errors";
import { addImage, addVideo, listMedia } from "@/services/media";
import { getStorage } from "@/storage/files";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export const GET = (_request: Request, { params }: Params) => respondById(params, listMedia);

/** An upload is a form: the file `image` or the link `video`, and optionally `gameId`, `category` and `caption`. */
export async function POST(request: Request, { params }: Params) {
  const id = parseId((await params).id);
  if (id === null) return notFound();
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > MAX_UPLOAD_BYTES + 256 * 1024) return errorResponse(new InvalidInput("The image is too large: the limit is 20 MB."));

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return errorResponse(new InvalidInput("Send a form with the field image or video."));
  }
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value : null;
  };
  const gameText = text("gameId")?.trim() ?? "";
  const gameId = gameText === "" ? null : parseId(gameText);
  if (gameText !== "" && gameId === null) return errorResponse(new InvalidInput("The game is not valid."));

  const image = form.get("image");
  const video = text("video");
  if (image instanceof File) {
    const bytes = new Uint8Array(await image.arrayBuffer());
    return respond((context) => addImage(context, getStorage(), id, { bytes, gameId, category: text("category"), caption: text("caption") }), 201);
  }
  if (video !== null) return respond((context) => addVideo(context, id, { video, gameId, caption: text("caption") }), 201);
  return errorResponse(new InvalidInput("Send the field image (a file) or video (a link)."));
}

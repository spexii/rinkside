import { errorResponse, respond } from "../respond";
import { InvalidInput } from "@/services/errors";
import { getPhotoReader } from "@/photoReader/anthropic";
import { MAX_PHOTO_BYTES, readStatsPhoto } from "@/services/photoReading";

export const dynamic = "force-dynamic";

/** Reads the stats screen of an uploaded photo (the form field `image`). Nothing is saved. */
export async function POST(request: Request) {
  // Refuse a big body before reading it
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > MAX_PHOTO_BYTES + 64 * 1024) {
    return errorResponse(new InvalidInput("The photo is too large to read: the limit is 5 MB."));
  }
  let image: FormDataEntryValue | null;
  try {
    image = (await request.formData()).get("image");
  } catch {
    return errorResponse(new InvalidInput("Send the photo as a form with a field named image."));
  }
  const bytes = image instanceof File ? new Uint8Array(await image.arrayBuffer()) : new Uint8Array();
  return respond((context) => readStatsPhoto(context, getPhotoReader(), bytes));
}

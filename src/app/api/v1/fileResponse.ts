import { requestContext } from "@/app/serviceContext";
import { errorResponse, notFound, parseId } from "./respond";
import { readMediaFile } from "@/services/media";
import { getStorage } from "@/storage/files";

/** Serves the image or the thumbnail of a media item to somebody who may view media. */
export async function serveMedia(params: Promise<{ id: string }>, variant: "file" | "thumbnail"): Promise<Response> {
  const id = parseId((await params).id);
  if (id === null) return notFound();
  try {
    const file = await readMediaFile(await requestContext(), getStorage(), id, variant);
    if (!file) return notFound();
    return new Response(Buffer.from(file.bytes), {
      headers: {
        "content-type": file.contentType,
        // The file of an id never changes; it is private because who may see it depends on the site
        "cache-control": "private, max-age=86400",
        "x-content-type-options": "nosniff",
        "content-disposition": "inline",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

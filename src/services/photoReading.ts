import type { PhotoReading } from "@/domain/photoReading/reading";
import { type ImageType, type PhotoReader } from "@/photoReader/anthropic";
import { require, type ServiceContext } from "./context";
import { InvalidInput } from "./errors";

/** The vision API takes images of up to 5 MB. */
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

/** The type of an image by its content, not by the name or the type the upload says. */
export function sniffImage(bytes: Uint8Array): ImageType | null {
  const at = (i: number) => bytes[i];
  if (bytes.length > 3 && at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return "image/jpeg";
  if (bytes.length > 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => at(i) === b)) return "image/png";
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
  if (bytes.length > 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

/** The reader is not set up on this install. */
export class NotConfigured extends Error {
  constructor() {
    super("Reading photos is not set up on this site.");
    this.name = "NotConfigured";
  }
}

/**
 * Reads the stats screen of a photo. Nothing is saved: the reading is shown to a person who checks it. Needs the right
 * to edit games, and the reader (`null` when the site has none).
 */
export async function readStatsPhoto(context: ServiceContext, reader: PhotoReader | null, bytes: Uint8Array): Promise<PhotoReading> {
  require(context, "game:edit");
  if (!reader) throw new NotConfigured();
  if (bytes.length === 0) throw new InvalidInput("Choose a photo to read.");
  if (bytes.length > MAX_PHOTO_BYTES) throw new InvalidInput("The photo is too large to read: the limit is 5 MB.");
  const mediaType = sniffImage(bytes);
  if (!mediaType) throw new InvalidInput("The photo must be a JPEG, PNG or WebP image.");
  return reader.read({ bytes, mediaType });
}

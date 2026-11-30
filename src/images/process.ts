import sharp from "sharp";

/** The limit of an upload. */
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
/** The longest side of a stored image and of its thumbnail. */
const FULL_SIDE = 2400;
const THUMB_SIDE = 320;
/** A photo of 50 megapixels is already large; more is refused before it is decoded (a decompression bomb). */
const MAX_PIXELS = 50_000_000;

export class NotAnImage extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotAnImage";
  }
}

export interface ProcessedImage {
  image: Buffer;
  extension: "jpg" | "png";
  thumbnail: Buffer;
}

/**
 * Checks that the bytes are a JPEG or a PNG by their content (not by the name or the type the upload says), and makes
 * what is stored: the EXIF orientation applied, all metadata dropped, at most 2400 px, and a small JPEG thumbnail.
 */
export async function processImage(bytes: Uint8Array): Promise<ProcessedImage> {
  const input = () => sharp(bytes, { limitInputPixels: MAX_PIXELS, failOn: "error" });
  try {
    const { format } = await input().metadata();
    if (format !== "jpeg" && format !== "png") throw new NotAnImage("The file must be a JPEG or a PNG image.");

    // `rotate()` with no argument applies the EXIF orientation. Sharp writes no metadata unless asked.
    const resized = () => input().rotate().resize({ width: FULL_SIDE, height: FULL_SIDE, fit: "inside", withoutEnlargement: true });
    const image = format === "png" ? await resized().png().toBuffer() : await resized().jpeg({ quality: 88, mozjpeg: true }).toBuffer();
    const thumbnail = await input()
      .rotate()
      .resize({ width: THUMB_SIDE, height: THUMB_SIDE, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 75 })
      .toBuffer();
    return { image, extension: format === "png" ? "png" : "jpg", thumbnail };
  } catch (error) {
    if (error instanceof NotAnImage) throw error;
    throw new NotAnImage("The file must be a JPEG or a PNG image that can be read (and not huge).");
  }
}

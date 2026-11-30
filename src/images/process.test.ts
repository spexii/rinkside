import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { NotAnImage, processImage } from "./process";

const solid = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: "#336699" } });

describe("processImage", () => {
  it("re-encodes a JPEG, makes a thumbnail, and keeps the type", async () => {
    const out = await processImage(await solid(800, 400).jpeg().toBuffer());
    expect(out.extension).toBe("jpg");
    expect((await sharp(out.image).metadata()).format).toBe("jpeg");
    const thumb = await sharp(out.thumbnail).metadata();
    expect(thumb.format).toBe("jpeg");
    expect(thumb.width).toBe(320);
    expect(thumb.height).toBe(160);
  });

  it("keeps a PNG a PNG, and shrinks a big image but never enlarges", async () => {
    const png = await processImage(await solid(3000, 1000).png().toBuffer());
    expect(png.extension).toBe("png");
    expect(await sharp(png.image).metadata()).toMatchObject({ format: "png", width: 2400, height: 800 });
    const small = await processImage(await solid(100, 50).png().toBuffer());
    expect(await sharp(small.image).metadata()).toMatchObject({ width: 100, height: 50 });
  });

  it("applies the EXIF orientation", async () => {
    // Stored 200 wide, with orientation 6: it is shown rotated, 100 wide and 200 high
    const tagged = await solid(200, 100).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    expect((await sharp(tagged).metadata()).orientation).toBe(6);
    const out = await processImage(tagged);
    const meta = await sharp(out.image).metadata();
    expect([meta.width, meta.height]).toEqual([100, 200]);
    expect(meta.orientation).toBeUndefined();
    const thumb = await sharp(out.thumbnail).metadata();
    expect([thumb.width, thumb.height]).toEqual([100, 200]);
  });

  it("drops the metadata", async () => {
    const tagged = await solid(200, 100).jpeg().withExif({ IFD0: { Copyright: "secret owner" } }).toBuffer();
    expect(tagged.includes(Buffer.from("secret owner"))).toBe(true);
    const out = await processImage(tagged);
    expect((await sharp(out.image).metadata()).exif).toBeUndefined();
    expect(out.image.includes(Buffer.from("secret owner"))).toBe(false);
  });

  it("refuses anything else, whatever it is called", async () => {
    const gif = await solid(10, 10).gif().toBuffer();
    await expect(processImage(gif)).rejects.toBeInstanceOf(NotAnImage);
    await expect(processImage(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"))).rejects.toBeInstanceOf(NotAnImage);
    await expect(processImage(Buffer.from("just text"))).rejects.toBeInstanceOf(NotAnImage);
    await expect(processImage(new Uint8Array())).rejects.toBeInstanceOf(NotAnImage);
  });

  it("refuses a truncated image", async () => {
    const whole = await solid(300, 300).jpeg().toBuffer();
    await expect(processImage(whole.subarray(0, 200))).rejects.toBeInstanceOf(NotAnImage);
  });
});

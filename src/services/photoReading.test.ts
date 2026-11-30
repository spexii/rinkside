import { describe, expect, it, vi } from "vitest";
import type { PhotoReading } from "@/domain/photoReading/reading";
import { anthropicReader, getPhotoReader, PhotoReadFailed, type PhotoReader } from "@/photoReader/anthropic";
import { Forbidden } from "@/policy/policy";
import type { ServiceContext } from "./context";
import { InvalidInput } from "./errors";
import { MAX_PHOTO_BYTES, NotConfigured, readStatsPhoto, sniffImage } from "./photoReading";

const context = (role: "user" | "moderator" | null): ServiceContext => ({
  db: undefined as never,
  actor: role ? { id: "u", role } : null,
  settings: { readAccess: "members" },
});

const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const webp = Uint8Array.from([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBPVP8 ")]);

const empty = { team: null, score: null, shots: null, hits: null, faceoffsWon: null, penaltyMinutes: null, powerPlayGoals: null, powerPlays: null };
const reading: PhotoReading = { isStatsScreen: true, away: empty, home: empty, confidence: "high", notes: "" };
const reader = (): PhotoReader & { read: ReturnType<typeof vi.fn> } => ({ read: vi.fn().mockResolvedValue(reading) });

describe("sniffImage", () => {
  it("knows an image by its content", () => {
    expect(sniffImage(jpeg)).toBe("image/jpeg");
    expect(sniffImage(png)).toBe("image/png");
    expect(sniffImage(webp)).toBe("image/webp");
    expect(sniffImage(Buffer.from("GIF89a......"))).toBeNull();
    expect(sniffImage(new Uint8Array())).toBeNull();
  });
});

describe("readStatsPhoto", () => {
  it("is for moderators", async () => {
    await expect(readStatsPhoto(context("user"), reader(), jpeg)).rejects.toBeInstanceOf(Forbidden);
    await expect(readStatsPhoto(context(null), reader(), jpeg)).rejects.toBeInstanceOf(Forbidden);
  });

  it("needs a reader", async () => {
    await expect(readStatsPhoto(context("moderator"), null, jpeg)).rejects.toBeInstanceOf(NotConfigured);
  });

  it("refuses an empty, a big or a wrong file without calling the reader", async () => {
    const r = reader();
    await expect(readStatsPhoto(context("moderator"), r, new Uint8Array())).rejects.toBeInstanceOf(InvalidInput);
    await expect(readStatsPhoto(context("moderator"), r, new Uint8Array(MAX_PHOTO_BYTES + 1))).rejects.toThrow(/too large/);
    await expect(readStatsPhoto(context("moderator"), r, Buffer.from("not an image at all"))).rejects.toThrow(/JPEG, PNG or WebP/);
    expect(r.read).not.toHaveBeenCalled();
  });

  it("gives the image and its real type to the reader", async () => {
    const r = reader();
    expect(await readStatsPhoto(context("moderator"), r, png)).toBe(reading);
    expect(r.read).toHaveBeenCalledWith({ bytes: png, mediaType: "image/png" });
  });
});

describe("the Anthropic reader", () => {
  const answer = (body: unknown, status = 200) => vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
  const image = { bytes: jpeg, mediaType: "image/jpeg" as const };

  it("sends the key and the image, and normalizes the tool call", async () => {
    const fetchImpl = answer({
      content: [
        { type: "text", text: "Here you go" },
        { type: "tool_use", input: { is_game_stats_screen: true, left: { team: "BOS", score: 3, shots: 30 }, right: { score: 2 }, confidence: "medium", notes: "glare" } },
      ],
    });
    const result = await anthropicReader("k", "m", fetchImpl).read(image);
    expect(result).toMatchObject({ isStatsScreen: true, confidence: "medium", notes: "glare", away: { team: "BOS", score: 3, shots: 30, hits: null }, home: { score: 2 } });

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    expect(init.headers["x-api-key"]).toBe("k");
    const sent = JSON.parse(init.body);
    expect(sent.model).toBe("m");
    expect(sent.messages[0].content[0].source).toMatchObject({ type: "base64", media_type: "image/jpeg", data: Buffer.from(jpeg).toString("base64") });
  });

  it("fails with a message that is safe to show", async () => {
    await expect(anthropicReader("k", "m", answer({}, 529)).read(image)).rejects.toThrow("529");
    await expect(anthropicReader("k", "m", answer({ content: [{ type: "text", text: "no" }] })).read(image)).rejects.toBeInstanceOf(PhotoReadFailed);
    await expect(anthropicReader("secret-key", "m", vi.fn().mockRejectedValue(new Error("ECONNRESET secret-key"))).read(image)).rejects.toThrow(
      expect.objectContaining({ message: expect.not.stringContaining("secret") }),
    );
  });
});

describe("getPhotoReader", () => {
  it("is off without a key", () => {
    expect(getPhotoReader({})).toBeNull();
    expect(getPhotoReader({ ANTHROPIC_API_KEY: "  " })).toBeNull();
    expect(getPhotoReader({ ANTHROPIC_API_KEY: "k" })).not.toBeNull();
  });
});

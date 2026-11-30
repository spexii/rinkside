import { normalizeReport, type PhotoReading } from "@/domain/photoReading/reading";

/** Reads a photo of a stats screen. Anything with this shape can be plugged in: see `getPhotoReader`. */
export interface PhotoReader {
  read(image: { bytes: Uint8Array; mediaType: ImageType }): Promise<PhotoReading>;
}

export type ImageType = "image/jpeg" | "image/png" | "image/webp";

/** The reader could not read the photo: the message is safe to show. */
export class PhotoReadFailed extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PhotoReadFailed";
  }
}

export const DEFAULT_MODEL = "claude-sonnet-5-5";
const ENDPOINT = "https://api.anthropic.com/v1/messages";

const PROMPT =
  "This is a photo of a TV or monitor showing the end-of-game stats screen of an NHL video game (the labels may be in " +
  "English or another language: shots, hits, faceoffs won, penalty minutes, power play). Read the values exactly as " +
  "shown for the left and the right side. Use null for anything you cannot read with certainty; never guess. Answer by " +
  "calling the report tool. If the photo is not a game stats screen (for example people, a pose photo, a menu), set " +
  "is_game_stats_screen false and the sides to nulls. The screen does not show whether the game ended in overtime or a " +
  "shootout, so do not report that. Write the notes in English, briefly, and only about what is doubtful or unreadable; " +
  "leave them empty if every value was clear.";

const stat = { type: ["integer", "null"] };
const sideSchema = {
  type: "object",
  properties: {
    team: { type: ["string", "null"], description: "Team name or abbreviation as shown" },
    score: stat,
    shots: stat,
    hits: stat,
    faceoffs_won: stat,
    penalty_minutes: stat,
    power_play_goals: stat,
    power_play_opportunities: stat,
  },
  required: ["team", "score", "shots", "hits", "faceoffs_won", "penalty_minutes", "power_play_goals", "power_play_opportunities"],
};

const TOOL = {
  name: "report",
  description: "Report what the photo shows",
  input_schema: {
    type: "object",
    properties: {
      is_game_stats_screen: { type: "boolean", description: "true only if the photo shows the end-of-game stats screen of an NHL video game" },
      left: sideSchema,
      right: sideSchema,
      confidence: { type: "string", enum: ["high", "medium", "low"] },
      notes: { type: "string", description: "Anything unreadable, cut off, covered by glare, or doubtful; empty if all clear" },
    },
    required: ["is_game_stats_screen", "left", "right", "confidence", "notes"],
  },
};

/** The reader that asks a Claude vision model. `fetchImpl` is replaced in tests. */
export function anthropicReader(apiKey: string, model = DEFAULT_MODEL, fetchImpl: typeof fetch = fetch): PhotoReader {
  return {
    async read({ bytes, mediaType }) {
      let response: Response;
      try {
        response = await fetchImpl(ENDPOINT, {
          method: "POST",
          headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
          signal: AbortSignal.timeout(90_000),
          body: JSON.stringify({
            model,
            max_tokens: 2048,
            tools: [TOOL],
            // Some models do not accept a forced tool choice; the prompt tells the model to call the tool
            tool_choice: { type: "auto" },
            messages: [
              {
                role: "user",
                content: [
                  { type: "image", source: { type: "base64", media_type: mediaType, data: Buffer.from(bytes).toString("base64") } },
                  { type: "text", text: PROMPT },
                ],
              },
            ],
          }),
        });
      } catch {
        throw new PhotoReadFailed("The reading failed: the service could not be reached.");
      }
      if (!response.ok) throw new PhotoReadFailed(`The reading failed (the service answered ${response.status}).`);

      const body = (await response.json().catch(() => null)) as { content?: { type?: string; input?: unknown }[] } | null;
      const block = body?.content?.find((b) => b?.type === "tool_use" && typeof b.input === "object" && b.input !== null);
      if (!block) throw new PhotoReadFailed("The reading failed: the answer could not be understood.");
      return normalizeReport(block.input);
    },
  };
}

/** The reader of this install, or null when none is set up (no `ANTHROPIC_API_KEY`). `PHOTO_READER_MODEL` picks the model. */
export function getPhotoReader(env: Record<string, string | undefined> = process.env): PhotoReader | null {
  const key = env.ANTHROPIC_API_KEY?.trim();
  return key ? anthropicReader(key, env.PHOTO_READER_MODEL?.trim() || DEFAULT_MODEL) : null;
}

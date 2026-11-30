/** What the end-of-game stats screen shows for one side. `null` is not readable: a reading never guesses. */
export interface SideReading {
  team: string | null;
  score: number | null;
  shots: number | null;
  hits: number | null;
  faceoffsWon: number | null;
  penaltyMinutes: number | null;
  powerPlayGoals: number | null;
  powerPlays: number | null;
}

export interface PhotoReading {
  /** False when the photo is something else, like people or a menu. */
  isStatsScreen: boolean;
  /** The away side is the left of the screen, the home side the right. */
  away: SideReading;
  home: SideReading;
  confidence: "high" | "medium" | "low";
  /** What was doubtful or unreadable. Empty when all was clear. */
  notes: string;
}

const NUMBERS = [
  ["score", "score"],
  ["shots", "shots"],
  ["hits", "hits"],
  ["faceoffsWon", "faceoffs_won"],
  ["penaltyMinutes", "penalty_minutes"],
  ["powerPlayGoals", "power_play_goals"],
  ["powerPlays", "power_play_opportunities"],
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function side(raw: unknown): SideReading {
  const r = isRecord(raw) ? raw : {};
  const team = typeof r.team === "string" && r.team.trim() !== "" ? r.team.trim() : null;
  const out: SideReading = { team, score: null, shots: null, hits: null, faceoffsWon: null, penaltyMinutes: null, powerPlayGoals: null, powerPlays: null };
  for (const [key, from] of NUMBERS) {
    const value = r[from];
    out[key] = typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 999 ? value : null;
  }
  return out;
}

/**
 * Turns the report of a model (`left` and `right`, snake_case) into a reading, dropping anything that is not a sane
 * value. Whatever the model says, the numbers that come out are whole numbers from 0 to 999 or null.
 */
export function normalizeReport(report: unknown): PhotoReading {
  const r = isRecord(report) ? report : {};
  const confidence = r.confidence;
  return {
    isStatsScreen: r.is_game_stats_screen === true,
    away: side(r.left),
    home: side(r.right),
    confidence: confidence === "high" || confidence === "medium" ? confidence : "low",
    notes: typeof r.notes === "string" ? r.notes : "",
  };
}

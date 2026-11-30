import { asc } from "drizzle-orm";
import { rankingPoints } from "@/db/schema";
import { THREE_TWO_ONE_ZERO, type PointsSystem } from "@/domain/scoring/points";
import type { Locale } from "@/i18n/locales";
import { readSettings } from "@/settings/settings";
import { require, type ServiceContext } from "./context";
import { defaultPointsByPlace } from "./playoffs";

/** What the about page shows: the text the admins wrote and the rules as they are set now. */
export interface InfoPage {
  /** The text in the language asked for. When it is empty, the text of another language. Empty when none is written. */
  text: string;
  /** The default points of a game, a tournament can set its own. */
  gamePoints: PointsSystem;
  rankingWeights: number[];
  compensationPoints: number;
  /** The share of the team pick draw (in percent) for each ranking position, the best first. */
  lotteryShares: number[];
  /** The ranking points of the final places, the best first. */
  placePoints: { place: number; points: number }[];
}

export async function getInfoPage(context: ServiceContext, locale: Locale): Promise<InfoPage> {
  require(context, "info:view");
  const settings = await readSettings(context.db);
  const rows = await context.db.select().from(rankingPoints).orderBy(asc(rankingPoints.place));
  const placePoints = rows.length > 0 ? rows : Array.from({ length: 20 }, (_, i) => ({ place: i + 1, points: defaultPointsByPlace(i + 1) }));
  const total = settings.lotteryWeights.reduce((sum, w) => sum + w, 0);
  const written = settings.aboutText[locale].trim();
  const other = Object.values(settings.aboutText).find((text) => text.trim() !== "")?.trim() ?? "";
  return {
    text: written !== "" ? written : other,
    gamePoints: THREE_TWO_ONE_ZERO,
    rankingWeights: settings.rankingWeights,
    compensationPoints: settings.compensationPoints,
    lotteryShares: settings.lotteryWeights.map((w) => (total > 0 ? (w / total) * 100 : 0)),
    placePoints,
  };
}

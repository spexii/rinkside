import type { EntryId } from "../tiebreak/crossGroupOrder";
import { DEFAULT_RANKING_CONFIG, type RankingConfig } from "./allTimeRanking";

/** A closed official tournament that was played before the one being closed, with the entries that took part. */
export interface PastTournament {
  id: number;
  startDate: Date;
  participants: ReadonlyArray<{ entry: EntryId; disqualified: boolean }>;
}

export type CompensationReason =
  /** Has not played any of the last tournaments of the window: has dropped out of the ranking. */
  | "inactive"
  /** Was only disqualified in the tournaments of the window. */
  | "disqualified";

export interface CompensationCandidate {
  entry: EntryId;
  eligible: boolean;
  /** Why the entry is not eligible. */
  reason: CompensationReason | null;
}

/**
 * The entries that did not play a tournament but have played before, and whether they get compensation points for it.
 *
 * An entry is eligible when it is **active**: it played, without being disqualified, at least one of the last
 * tournaments of the window, the same window the all-time ranking looks at (4 by default). An entry that has played
 * none of them has dropped out of the ranking and is inactive. Playing a tournament makes it active again. A
 * tournament where the entry was disqualified does not count as playing.
 *
 * @param playing The entries that take part in the tournament being closed. They do not need compensation.
 * @param past The closed official tournaments before this one
 * @returns The candidates in the order they first appear in the past tournaments, newest tournament first
 */
export function compensationCandidates(
  playing: readonly EntryId[],
  past: readonly PastTournament[],
  config: RankingConfig = DEFAULT_RANKING_CONFIG,
): CompensationCandidate[] {
  const newestFirst = [...past].sort(
    (a, b) => b.startDate.getTime() - a.startDate.getTime() || b.id - a.id,
  );
  const window = newestFirst.slice(0, config.weights.length);

  const candidates = new Map<EntryId, CompensationCandidate>();
  for (const tournament of newestFirst) {
    for (const { entry } of tournament.participants) {
      if (!playing.includes(entry) && !candidates.has(entry)) {
        const inWindow = window.flatMap((t) => t.participants.filter((p) => p.entry === entry));
        const active = inWindow.some((p) => !p.disqualified);
        candidates.set(entry, {
          entry,
          eligible: active,
          reason: active ? null : inWindow.length > 0 ? "disqualified" : "inactive",
        });
      }
    }
  }

  return [...candidates.values()];
}

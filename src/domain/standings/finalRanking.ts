import { decidingCriterion, orderAcrossGroups, type CrossGroupCriterion, type CrossGroupRow, type EntryId } from "../tiebreak/crossGroupOrder";
import type { PlayoffSeries } from "../playoffs/series";
import type { TableRow } from "./divisionTable";
import type { UnplayedHow } from "./unplayedMedal";

export type { PlayoffSeries };

/** The table of one division, best first. */
export interface DivisionStandings {
  division: number;
  rows: readonly TableRow[];
}

export interface Playoffs {
  /** The two semifinals. The ranking needs both of them decided. */
  semifinals: readonly PlayoffSeries[];
  final?: PlayoffSeries;
  bronze?: PlayoffSeries;
}

/** The tables of the middle groups, each best first. */
export interface MiddleGroups {
  upper: readonly TableRow[];
  lower: readonly TableRow[];
}

export interface FinalRankingOptions {
  /** With a middle phase the entries that are not placed by the playoffs follow the middle groups. */
  middleGroups?: MiddleGroups;
  /** The place of the entry when entering the tournament, 1 is the best. */
  seeds?: ReadonlyMap<EntryId, number>;
  /**
   * The order of the two semifinal losers when there is no bronze game to decide it: the one first is placed 3rd.
   * Ignored when the bronze game has been played.
   */
  unplayedBronze?: { order: readonly [EntryId, EntryId]; how: UnplayedHow; reason?: string };
}

/** What decided the rank of an entry, for the interface to write in the language of the user. */
export type RankBasis =
  | { type: "final-winner" }
  | { type: "final-loser" }
  | { type: "bronze-winner" }
  | { type: "bronze-loser" }
  /** The bronze game was not played: places 3 and 4 were decided another way. */
  | { type: "bronze-unplayed"; how: UnplayedHow; reason?: string }
  | { type: "middle-group"; group: "upper" | "lower"; place: number; points: number }
  | {
      type: "division-place";
      place: number;
      /** Present when entries of several divisions had the same place and had to be compared. */
      compared?: { deciding: CrossGroupCriterion; points: number; goalDiff: number; goalsFor: number; seed: number | null };
    }
  | { type: "disqualified" };

export interface RankedEntry {
  id: EntryId;
  rank: number;
  basis: RankBasis;
  disqualified: boolean;
  /** The division of the entry and its place in it. */
  division: number;
  divisionPlace: number;
}

export type FinalRanking =
  | { status: "not-ready"; reason: "semifinals-missing" | "semifinals-open" }
  | {
      status: "ready";
      /**
       * The entries in the order of their rank. The ranks 1 to 4 are left out for the medal games that have not been
       * played, and the rest start from 5.
       */
      ranking: RankedEntry[];
      /** When the semifinals are played but not the medal games, the entries that will play them. */
      pendingMedalGames: { final: EntryId[]; bronze: EntryId[] };
    };

/**
 * The proposed final ranking of a tournament, made when it is closed:
 *
 * 1. The places 1 to 4 come from the playoffs: the final decides 1 and 2, the bronze game 3 and 4. When the
 *    semifinals are decided but a medal game is not played, its places stay open and the entries that will play it are
 *    listed, so the ranking of the others starts from 5.
 * 2. The rest follow in the order of the middle groups (the upper group, then the lower one) if there are any,
 *    otherwise by the place they had in their division, and the entries with the same place in different divisions are
 *    compared by the IIHF criteria: points, goal difference, goals scored and the seed.
 * 3. Disqualified entries that were not placed by the playoffs go last.
 *
 * It needs both semifinals decided, otherwise it is not ready. The playoff series come from the playoff logic, which
 * decides a series by its games.
 */
export function finalRanking(
  divisions: readonly DivisionStandings[],
  playoffs: Playoffs,
  options: FinalRankingOptions = {},
): FinalRanking {
  const seeds = options.seeds ?? new Map<EntryId, number>();

  if (playoffs.semifinals.length !== 2) {
    return { status: "not-ready", reason: "semifinals-missing" };
  }
  if (playoffs.semifinals.some((semifinal) => semifinal.winner === null)) {
    return { status: "not-ready", reason: "semifinals-open" };
  }

  const rows = new Map<EntryId, { row: TableRow; division: number }>();
  for (const { division, rows: tableRows } of divisions) {
    for (const row of tableRows) {
      rows.set(row.id, { row, division });
    }
  }

  const ranking: RankedEntry[] = [];
  const placed = new Set<EntryId>();
  const entry = (id: EntryId, rank: number, basis: RankBasis): RankedEntry => {
    const { row, division } = rows.get(id)!;
    return { id, rank, basis, disqualified: row.disqualified, division, divisionPlace: row.place };
  };
  const place = (id: EntryId, rank: number, basis: RankBasis) => {
    ranking.push(entry(id, rank, basis));
    placed.add(id);
  };

  const pendingMedalGames: { final: EntryId[]; bronze: EntryId[] } = { final: [], bronze: [] };
  const winnerOf = (s: PlayoffSeries) => s.winner!;
  const loserOf = (s: PlayoffSeries) => (s.winner === s.first ? s.second : s.first);

  // The final and the bronze game, or the entries that will play them. Both entries of a game are placed even if
  // the series is still open elsewhere, because the semifinals tell who plays it.
  if (playoffs.final?.winner != null) {
    place(winnerOf(playoffs.final), 1, { type: "final-winner" });
    place(loserOf(playoffs.final), 2, { type: "final-loser" });
  } else {
    pendingMedalGames.final = playoffs.semifinals.map(winnerOf);
    pendingMedalGames.final.forEach((id) => placed.add(id));
  }

  if (playoffs.bronze?.winner != null) {
    place(winnerOf(playoffs.bronze), 3, { type: "bronze-winner" });
    place(loserOf(playoffs.bronze), 4, { type: "bronze-loser" });
  } else {
    const losers = playoffs.semifinals.map(loserOf);
    const chosen = options.unplayedBronze;
    if (chosen && chosen.order.length === 2 && losers.every((id) => chosen.order.includes(id))) {
      chosen.order.forEach((id, index) => place(id, 3 + index, { type: "bronze-unplayed", how: chosen.how, reason: chosen.reason }));
    } else {
      pendingMedalGames.bronze = losers;
      losers.forEach((id) => placed.add(id));
    }
  }

  ranking.sort((a, b) => a.rank - b.rank);
  let rank = 5;

  if (options.middleGroups) {
    for (const group of ["upper", "lower"] as const) {
      for (const row of options.middleGroups[group]) {
        if (rows.get(row.id)?.row.disqualified !== false || placed.has(row.id)) {
          continue;
        }
        ranking.push(entry(row.id, rank++, { type: "middle-group", group, place: row.place, points: row.points }));
        placed.add(row.id);
      }
    }
  } else {
    // By the place in the division, the first places of all divisions before the second places
    const byPlace = new Map<number, TableRow[]>();
    for (const [id, { row }] of rows) {
      if (row.disqualified || placed.has(id)) {
        continue;
      }
      byPlace.set(row.place, [...(byPlace.get(row.place) ?? []), row]);
    }

    for (const divisionPlace of [...byPlace.keys()].sort((a, b) => a - b)) {
      const group: CrossGroupRow[] = byPlace.get(divisionPlace)!.map((row) => ({ ...row, position: divisionPlace }));
      const ordered = orderAcrossGroups(group, seeds);

      for (const row of ordered) {
        const basis: RankBasis = { type: "division-place", place: divisionPlace };
        if (ordered.length > 1) {
          basis.compared = {
            deciding: decidingCriterion(row, ordered)!,
            points: row.points,
            goalDiff: row.goalDiff,
            goalsFor: row.goalsFor,
            seed: seeds.get(row.id) ?? null,
          };
        }
        ranking.push(entry(row.id, rank++, basis));
        placed.add(row.id);
      }
    }
  }

  // The disqualified entries that the playoffs did not place go last, in the order of the divisions
  for (const [id, { row }] of rows) {
    if (row.disqualified && !placed.has(id)) {
      ranking.push(entry(id, rank++, { type: "disqualified" }));
      placed.add(id);
    }
  }

  return { status: "ready", ranking, pendingMedalGames };
}

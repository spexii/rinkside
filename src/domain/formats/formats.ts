import type { Bracket, Pairing } from "../playoffs/planner";

export type FormatId =
  | "manual"
  | "single_division"
  | "two_divisions_nhl"
  | "two_divisions_cross"
  | "two_divisions_middle";

/**
 * A tournament format says what the tournament needs (how many divisions, how many entries advance) and how its
 * playoffs are drawn. `manual` is the original behaviour: the games are added by hand, and it needs nothing.
 *
 * The names and descriptions of the formats are text for the interface, by id.
 */
export interface FormatDefinition {
  id: FormatId;
  /** The number of divisions the format needs, null for any. */
  divisions: number | null;
  /** The allowed numbers of entries advancing from the divisions in total, null for any. */
  advance: readonly number[] | null;
  /** How the first playoff round is paired, null when the playoffs are made by hand. */
  pairing: Pairing | null;
  /** The default bracket of the later rounds, null when the playoffs are made by hand. */
  bracket: Bracket | null;
  /**
   * A middle phase: after the regular season the best entries of every division form the upper group, where everybody
   * advances, and the rest form the lower group, where `lowerAdvance` entries advance. The groups play the games
   * between the entries that have not met yet, and the games already played between the members count.
   */
  middle?: { lowerAdvance: number };
}

const FORMATS: Record<FormatId, FormatDefinition> = {
  manual: { id: "manual", divisions: null, advance: null, pairing: null, bracket: null },
  single_division: { id: "single_division", divisions: 1, advance: [4, 8, 16], pairing: "single", bracket: "reseed" },
  two_divisions_nhl: { id: "two_divisions_nhl", divisions: 2, advance: [4, 8, 16], pairing: "division", bracket: "fixed" },
  two_divisions_cross: { id: "two_divisions_cross", divisions: 2, advance: [4, 8, 16], pairing: "cross", bracket: "reseed" },
  two_divisions_middle: {
    id: "two_divisions_middle",
    divisions: 2,
    advance: [6],
    pairing: "single",
    bracket: "reseed",
    middle: { lowerAdvance: 2 },
  },
};

export const FORMAT_IDS = Object.keys(FORMATS) as FormatId[];

export function formatExists(id: string | null | undefined): id is FormatId {
  return id != null && Object.hasOwn(FORMATS, id);
}

/** The format of the id. An unknown or empty id is the manual format. */
export function getFormat(id: string | null | undefined): FormatDefinition {
  return formatExists(id) ? FORMATS[id] : FORMATS.manual;
}

/** The middle phase of the format, null if it has none. */
export function middleOf(id: string | null | undefined): { lowerAdvance: number } | null {
  return getFormat(id).middle ?? null;
}

/** How many entries advance to the playoffs in total: the ones of the divisions and, with a middle phase, of the lower group. */
export function playoffTotal(id: string, divisions: number, qualifying: number): number {
  return divisions * qualifying + (middleOf(id)?.lowerAdvance ?? 0);
}

/**
 * The games of the first playoff round as the labels of the places, for the page that explains the formats. The better
 * seed is home.
 *
 * @param total The amount of entries advancing from the divisions (the lower group of a middle phase is added)
 * @returns Such as '1 – 8', or 'A1 – B4' with two divisions
 */
export function firstRoundLabels(id: string, total: number): string[] {
  const { pairing } = getFormat(id);
  const all = total + (middleOf(id)?.lowerAdvance ?? 0);
  const games: string[] = [];

  if (pairing === "single") {
    for (let i = 1; i <= Math.floor(all / 2); i++) {
      games.push(`${i} – ${all + 1 - i}`);
    }
  } else if (pairing === "division" || pairing === "cross") {
    const each = Math.floor(all / 2);
    if (pairing === "division") {
      for (const division of ["A", "B"]) {
        for (let i = 1; i <= Math.floor(each / 2); i++) {
          games.push(`${division}${i} – ${division}${each + 1 - i}`);
        }
      }
    } else {
      for (const [home, away] of [["A", "B"], ["B", "A"]]) {
        for (let i = 1; i <= Math.floor(each / 2); i++) {
          games.push(`${home}${i} – ${away}${each + 1 - i}`);
        }
      }
    }
  }

  return games;
}

/** The bracket the tournament uses: the chosen one, or the default of the format. A manual tournament has none. */
export function bracketOf(id: string, chosen: string | null | undefined): Bracket | null {
  const { bracket } = getFormat(id);
  if (bracket === null) {
    return null;
  }

  return chosen === "fixed" || chosen === "reseed" ? chosen : bracket;
}

/** What is wrong when a tournament is set to use the format, as codes for the interface to write out. */
export type FormatProblem =
  | { code: "divisions-required"; required: number }
  | { code: "advance-total"; total: number; allowed: readonly number[] }
  | { code: "no-wild-card" }
  | { code: "division-minimum"; minimum: number }
  | { code: "division-too-small"; players: number; advancing: number }
  | { code: "wild-card-needs-extra" };

/**
 * What is wrong when the tournament is set to use the format. Empty when it fits.
 *
 * @param divisions The amount of divisions
 * @param players The amount of entries of the tournament
 * @param qualifying The amount of entries advancing from each division
 * @param wildCard If the tournament plays a wild card round in each division
 */
export function formatProblems(
  id: string,
  divisions: number,
  players: number,
  qualifying: number,
  wildCard = false,
): FormatProblem[] {
  const format = getFormat(id);
  const problems: FormatProblem[] = [];

  if (format.divisions !== null && format.divisions !== divisions) {
    problems.push({ code: "divisions-required", required: format.divisions });
  }

  if (format.advance !== null && divisions > 0) {
    const total = divisions * qualifying;
    if (!format.advance.includes(total)) {
      problems.push({ code: "advance-total", total, allowed: format.advance });
    }

    const smallest = Math.floor(players / divisions);
    if (format.middle) {
      if (wildCard) {
        problems.push({ code: "no-wild-card" });
      }
      const minimum = divisionMinimum(id)!;
      if (smallest < minimum) {
        problems.push({ code: "division-minimum", minimum });
      }
    }
    if (qualifying > smallest) {
      problems.push({ code: "division-too-small", players: smallest, advancing: qualifying });
    } else if (wildCard && qualifying >= smallest) {
      problems.push({ code: "wild-card-needs-extra" });
    }
  }

  return problems;
}

/**
 * The fewest entries a division needs: more than it sends to the upper middle group, so that the lower middle group has
 * entries of every division and some of its games are still to be played. Null when the format has no such rule.
 */
export function divisionMinimum(id: string): number | null {
  const format = getFormat(id);
  if (!format.middle || !format.advance?.length || !format.divisions) {
    return null;
  }

  return Math.floor(format.advance[0] / format.divisions) + 1;
}

/** The most entries one division can take while the other divisions can still get their minimum. Null for no limit. */
export function divisionCap(id: string, players: number, divisions: number): number | null {
  const minimum = divisionMinimum(id);

  return minimum === null || divisions < 2 ? null : players - minimum * (divisions - 1);
}

/** The divisions that are smaller than the format needs. @param sizes The amount of entries by division number */
export function divisionProblems(id: string, sizes: Readonly<Record<number, number>>): Array<{ division: number; size: number; minimum: number }> {
  const minimum = divisionMinimum(id);
  if (minimum === null) {
    return [];
  }

  return Object.entries(sizes)
    .map(([division, size]) => ({ division: Number(division), size, minimum }))
    .filter(({ size }) => size < minimum);
}

/** The fewest entries a format works with: the divisions at their minimum, or the smallest number of advancers. Null for no limit. */
export function minPlayers(id: string): number | null {
  const format = getFormat(id);
  if (!format.advance?.length) {
    return null;
  }

  const minimum = divisionMinimum(id);

  return minimum !== null ? minimum * format.divisions! : Math.min(...format.advance);
}

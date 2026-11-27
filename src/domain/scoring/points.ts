/** How a game was decided. The numbers are the ones the source application stores. */
export enum WinType {
  Regulation = 1,
  Overtime = 2,
  Shootout = 3,
  /** Not played, given to the opponent. Does not count in standings or stats. */
  Walkover = 4,
}

/** Points of a win and a loss by how the game was decided. */
export interface PointsSystem {
  winRegulation: number;
  winOvertime: number;
  lossOvertime: number;
  lossRegulation: number;
}

/** 3-2-1-0: the default of Rinkside. */
export const THREE_TWO_ONE_ZERO: PointsSystem = {
  winRegulation: 3,
  winOvertime: 2,
  lossOvertime: 1,
  lossRegulation: 0,
};

export interface GamePoints {
  home: number;
  away: number;
}

/**
 * The regular season points of both players of a game. Games cannot end in a draw, so the scores must differ.
 * A walkover gives no points to anyone, as it is not counted.
 */
export function gamePoints(
  homeScore: number,
  awayScore: number,
  winType: WinType,
  system: PointsSystem = THREE_TWO_ONE_ZERO,
): GamePoints {
  if (winType === WinType.Walkover) {
    return { home: 0, away: 0 };
  }
  if (homeScore === awayScore) {
    throw new RangeError("A game cannot end in a draw");
  }

  const homeWon = homeScore > awayScore;
  const decidedLate = winType === WinType.Overtime || winType === WinType.Shootout;
  const winner = decidedLate ? system.winOvertime : system.winRegulation;
  const loser = decidedLate ? system.lossOvertime : system.lossRegulation;

  return homeWon ? { home: winner, away: loser } : { home: loser, away: winner };
}

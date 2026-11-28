/**
 * The kind of a game in a tournament. The numbers are the ones the source application stores, so existing data
 * can be moved over as it is.
 */
export enum GameType {
  RegularSeason = 0,
  Final = 1,
  BronzeGame = 2,
  Semifinal = 3,
  Quarterfinal = 4,
  Eighthfinal = 5,
  /** A fight for the last advancing place of a division. */
  WildCard = 99,
}

/** The best-of value of every playoff round (the series length). Empty or null means the round is not played. */
export type BestOf = Partial<Record<GameType, number | null>>;

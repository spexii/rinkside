import { WinType } from "../scoring/points";

/**
 * A game from the point of view of one player. Pass only the games that count: closed, not voided and not a walkover.
 * The stats are optional: a tournament without `allStats` has none.
 */
export interface PlayerGame {
  tournamentId: number;
  /** Every game of the tournament has the full stats, so the averages of them mean something. */
  allStats: boolean;
  goalsFor: number;
  goalsAgainst: number;
  winType: WinType;
  /** The regular season points of the game (3-2-1-0 by default), 0 for a playoff game. */
  points: number;
  /** A regular season game: the points count in the points average. */
  regularSeason: boolean;
  shots?: number | null;
  hits?: number | null;
  faceoffsWon?: number | null;
  /** The faceoffs the opponent won. */
  faceoffsLost?: number | null;
  penaltyMinutes?: number | null;
  powerPlayGoals?: number | null;
  powerPlays?: number | null;
  /** The goals the opponent scored on the power play, and how many power plays the opponent had. */
  powerPlayGoalsAgainst?: number | null;
  shortHanded?: number | null;
}

export interface PlayerStats {
  games: number;
  wins: number;
  overtimeWins: number;
  totalWins: number;
  overtimeLosses: number;
  losses: number;
  /** Percent of the games won, 0 to 100. */
  winPercent: number | null;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  goalsForPerGame: number | null;
  goalsAgainstPerGame: number | null;
  points: number;
  pointsPerGame: number | null;
  shutouts: number;
  /** The games of the tournaments that have all stats. The averages and percents below are from them. */
  allStatsGames: number;
  shots: number;
  hits: number;
  penaltyMinutes: number;
  shotsPerGame: number | null;
  hitsPerGame: number | null;
  penaltyMinutesPerGame: number | null;
  shootingPercent: number | null;
  faceoffPercent: number | null;
  powerPlayPercent: number | null;
  penaltyKillPercent: number | null;
}

const ratio = (part: number, whole: number): number | null => (whole > 0 ? part / whole : null);
const percent = (part: number, whole: number): number | null => (whole > 0 ? (part / whole) * 100 : null);

/**
 * The stats of a player from their games: the record, goals, points and, from the tournaments that collected them,
 * shots, hits, faceoffs, penalty minutes, power play and penalty kill. Percents are 0 to 100, a ratio that cannot be
 * worked out (nothing to divide by) is null.
 */
export function playerStats(games: readonly PlayerGame[]): PlayerStats {
  const total = {
    games: 0, wins: 0, overtimeWins: 0, overtimeLosses: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, points: 0, pointGames: 0,
    shutouts: 0, allStatsGames: 0, allStatsGoalsFor: 0, shots: 0, hits: 0, faceoffsWon: 0, faceoffs: 0, penaltyMinutes: 0,
    powerPlayGoals: 0, powerPlays: 0, powerPlayGoalsAgainst: 0, shortHanded: 0,
  };

  for (const game of games) {
    total.games += 1;
    total.goalsFor += game.goalsFor;
    total.goalsAgainst += game.goalsAgainst;
    total.points += game.points;
    if (game.regularSeason) total.pointGames += 1;
    if (game.goalsAgainst === 0) total.shutouts += 1;

    const late = game.winType === WinType.Overtime || game.winType === WinType.Shootout;
    if (game.goalsFor > game.goalsAgainst) total[late ? "overtimeWins" : "wins"] += 1;
    else total[late ? "overtimeLosses" : "losses"] += 1;

    if (game.allStats) {
      total.allStatsGames += 1;
      total.allStatsGoalsFor += game.goalsFor;
      total.shots += game.shots ?? 0;
      total.hits += game.hits ?? 0;
      total.faceoffsWon += game.faceoffsWon ?? 0;
      total.faceoffs += (game.faceoffsWon ?? 0) + (game.faceoffsLost ?? 0);
      total.penaltyMinutes += game.penaltyMinutes ?? 0;
      total.powerPlayGoals += game.powerPlayGoals ?? 0;
      total.powerPlays += game.powerPlays ?? 0;
      total.powerPlayGoalsAgainst += game.powerPlayGoalsAgainst ?? 0;
      total.shortHanded += game.shortHanded ?? 0;
    }
  }

  const totalWins = total.wins + total.overtimeWins;
  const penaltyKill = total.shortHanded > 0 ? (1 - total.powerPlayGoalsAgainst / total.shortHanded) * 100 : null;

  return {
    games: total.games,
    wins: total.wins,
    overtimeWins: total.overtimeWins,
    totalWins,
    overtimeLosses: total.overtimeLosses,
    losses: total.losses,
    winPercent: percent(totalWins, total.games),
    goalsFor: total.goalsFor,
    goalsAgainst: total.goalsAgainst,
    goalDiff: total.goalsFor - total.goalsAgainst,
    goalsForPerGame: ratio(total.goalsFor, total.games),
    goalsAgainstPerGame: ratio(total.goalsAgainst, total.games),
    points: total.points,
    pointsPerGame: ratio(total.points, total.pointGames),
    shutouts: total.shutouts,
    allStatsGames: total.allStatsGames,
    shots: total.shots,
    hits: total.hits,
    penaltyMinutes: total.penaltyMinutes,
    shotsPerGame: ratio(total.shots, total.allStatsGames),
    hitsPerGame: ratio(total.hits, total.allStatsGames),
    penaltyMinutesPerGame: ratio(total.penaltyMinutes, total.allStatsGames),
    shootingPercent: percent(total.allStatsGoalsFor, total.shots),
    faceoffPercent: percent(total.faceoffsWon, total.faceoffs),
    powerPlayPercent: percent(total.powerPlayGoals, total.powerPlays),
    penaltyKillPercent: penaltyKill,
  };
}

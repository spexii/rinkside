import { describe, expect, it } from "vitest";
import { GameType } from "./gameType";
import { decideSeries, seriesWinners, unneededGames, winsNeeded, type PlayoffGame } from "./series";

function game(type: GameType, home: number, away: number, homeScore?: number, awayScore?: number, id?: number): PlayoffGame {
  return {
    id, gameType: type, home, away,
    homeScore: homeScore ?? 0, awayScore: awayScore ?? 0,
    closed: homeScore !== undefined,
  };
}

describe("winsNeeded", () => {
  it("is the majority of the games", () => {
    expect([1, 3, 5, 7].map(winsNeeded)).toEqual([1, 2, 3, 4]);
    expect(winsNeeded(null)).toBe(1);
    expect(winsNeeded(undefined)).toBe(1);
  });
});

describe("decideSeries", () => {
  it("decides a single game by its score", () => {
    expect(decideSeries([game(GameType.Final, 1, 2, 3, 1)], 1)).toEqual([{ first: 1, second: 2, winner: 1 }]);
    expect(decideSeries([game(GameType.Final, 1, 2, 0, 1)], 1)).toEqual([{ first: 1, second: 2, winner: 2 }]);
  });

  it("is open until a game is closed", () => {
    expect(decideSeries([game(GameType.Final, 1, 2)], 1)[0].winner).toBeNull();
  });

  it("needs the majority of the games, whoever was at home", () => {
    const games = [game(GameType.Semifinal, 1, 4, 1, 0), game(GameType.Semifinal, 4, 1, 1, 0), game(GameType.Semifinal, 1, 4)];
    expect(decideSeries(games, 3)[0].winner).toBeNull();

    const decided = [game(GameType.Semifinal, 1, 4, 1, 0), game(GameType.Semifinal, 4, 1, 0, 1)];
    expect(decideSeries(decided, 3)[0].winner).toBe(1);
  });

  it("keeps the series in the order they first appear", () => {
    const games = [game(GameType.Semifinal, 2, 3, 1, 0), game(GameType.Semifinal, 1, 4, 0, 1)];

    expect(decideSeries(games, 1).map((s) => s.winner)).toEqual([2, 4]);
  });
});

describe("seriesWinners", () => {
  it("is null while some series is open", () => {
    expect(seriesWinners([game(GameType.Semifinal, 1, 4, 3, 1), game(GameType.Semifinal, 2, 3)], 1)).toBeNull();
  });

  it("lists the winners in the order of the series", () => {
    expect(seriesWinners([game(GameType.Semifinal, 1, 4, 3, 1), game(GameType.Semifinal, 2, 3, 0, 2)], 1)).toEqual([1, 3]);
  });
});

describe("unneededGames", () => {
  it("lists the unplayed games of a decided series", () => {
    const games = [
      game(GameType.Semifinal, 1, 4, 1, 0, 1), game(GameType.Semifinal, 4, 1, 0, 1, 2), game(GameType.Semifinal, 1, 4, undefined, undefined, 3),
      game(GameType.Semifinal, 2, 3, 1, 0, 4), game(GameType.Semifinal, 3, 2, 1, 0, 5), game(GameType.Semifinal, 2, 3, undefined, undefined, 6),
    ];

    // 1 won 2-0, the other series is 1-1 and still needs its third game
    expect(unneededGames(games, { [GameType.Semifinal]: 3 })).toEqual([3]);
  });

  it("finds nothing in best of one", () => {
    const games = [game(GameType.Semifinal, 1, 4, undefined, undefined, 1), game(GameType.Semifinal, 2, 3, 1, 0, 2)];

    expect(unneededGames(games, { [GameType.Semifinal]: 1 })).toEqual([]);
  });
});

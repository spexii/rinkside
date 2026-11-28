import { describe, expect, it } from "vitest";
import { FORMAT_IDS } from "@/domain/formats";
import { GameType } from "@/domain/playoffs";
import { WinType } from "@/domain/scoring/points";
import { FORMAT_VALUES, GAME_TYPE_VALUES, WIN_TYPE_VALUES } from "./schema";

/** The database and the domain layer have to agree on the numbers and names they share. */
describe("the schema and the domain layer", () => {
  it("know the same formats", () => {
    expect([...FORMAT_VALUES]).toEqual(FORMAT_IDS);
  });

  it("know the same game types", () => {
    const domain = Object.values(GameType).filter((v): v is number => typeof v === "number");

    expect([...GAME_TYPE_VALUES].sort((a, b) => a - b)).toEqual(domain.sort((a, b) => a - b));
  });

  it("know the same win types", () => {
    const domain = Object.values(WinType).filter((v): v is number => typeof v === "number");

    expect([...WIN_TYPE_VALUES]).toEqual(domain.sort((a, b) => a - b));
  });
});

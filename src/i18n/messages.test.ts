import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import fi from "../../messages/fi.json";
import { LOCALES } from "./locales";

/** Every path of a message, like `stats.cols.games.label`. */
function paths(value: unknown, prefix = ""): string[] {
  if (typeof value === "string") return [prefix];
  return Object.entries(value as object).flatMap(([key, child]) => paths(child, prefix ? `${prefix}.${key}` : key));
}

/** The names of the arguments in a message, like `{name}` and `{count, plural, ...}` (the nested ones too). */
function placeholders(message: string): string[] {
  const names = new Set<string>();
  for (const match of message.matchAll(/\{\s*([A-Za-z_]\w*)\s*[,}]/g)) names.add(match[1]);
  return [...names].sort();
}

const get = (root: unknown, path: string) => path.split(".").reduce<unknown>((value, key) => (value as Record<string, unknown>)[key], root) as string;

describe("the messages", () => {
  it("have a file for every language", () => {
    expect(LOCALES).toEqual(["en", "fi"]);
  });

  it("are the same in every language: no missing or extra message", () => {
    expect(paths(fi).sort()).toEqual(paths(en).sort());
  });

  it("have no empty message", () => {
    for (const [name, messages] of [["en", en], ["fi", fi]] as const) {
      for (const path of paths(messages)) expect(get(messages, path).trim(), `${name}: ${path}`).not.toBe("");
    }
  });

  it("use the same arguments in every language", () => {
    for (const path of paths(en)) expect(placeholders(get(fi, path)), path).toEqual(placeholders(get(en, path)));
  });
});

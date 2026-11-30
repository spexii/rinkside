import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { createTranslator } from "use-intl/core";
import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import fi from "../../messages/fi.json";
import { InUse, InvalidInput, rawMessage } from "@/services/errors";
import { errorText } from "./errors";

const translator = (messages: typeof en) => createTranslator({ locale: messages === en ? "en" : "fi", messages, namespace: "errors" }) as unknown as Parameters<typeof errorText>[1];

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return sources(full);
    return /\.tsx?$/.test(name) && !/\.test\./.test(name) ? [readFileSync(full, "utf8")] : [];
  });
}

describe("errorText", () => {
  it("says a failure in the language it is asked in", () => {
    const error = new InvalidInput("gamesLeft", { count: 1 });
    expect(error.message).toBe("1 regular season game is still to be played.");
    expect(errorText(error, translator(en))).toBe("1 regular season game is still to be played.");
    expect(errorText(error, translator(fi as typeof en))).toBe("1 runkosarjapeli on vielä pelaamatta.");
    expect(errorText(new InUse("teamInUse"), translator(fi as typeof en))).toContain("ei voi poistaa");
  });

  it("keeps the text of a message that is not translated, and of an ordinary error", () => {
    expect(errorText(new InvalidInput("raw", rawMessage("From a library")), translator(fi as typeof en))).toBe("From a library");
    expect(errorText(new Error("plain"), translator(en))).toBe("plain");
  });
});

describe("the messages of failures", () => {
  it("are all used somewhere: a message nobody throws is removed", () => {
    const code = sources(join(__dirname, "..")).join("\n");
    const unused = Object.keys(en.errors).filter((key) => !new RegExp(`["'\`]${key}["'\`]`).test(code));
    expect(unused).toEqual([]);
  });
});

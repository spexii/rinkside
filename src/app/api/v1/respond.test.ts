import { createTranslator } from "use-intl/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../../messages/en.json";
import fi from "../../../../messages/fi.json";
import { Forbidden } from "@/policy/policy";
import { InUse, InvalidInput } from "@/services/errors";

const language = vi.hoisted(() => ({ value: "en" as "en" | "fi" }));
vi.mock("@/app/serviceContext", () => ({ requestContext: vi.fn() }));
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) => createTranslator({ locale: language.value, messages: language.value === "en" ? en : fi, namespace } as never),
}));
import { errorResponse, parseId } from "./respond";

const body = async (response: Response) => ({ status: response.status, json: await response.json() });

describe("errorResponse", () => {
  beforeEach(() => {
    language.value = "en";
  });

  it("is 401 for somebody not signed in and 403 for somebody who may not", async () => {
    expect(await body(await errorResponse(new Forbidden("tournament:view", false)))).toMatchObject({ status: 401, json: { error: { code: "unauthorized", message: "Sign in first." } } });
    expect(await body(await errorResponse(new Forbidden("tournament:view", true)))).toMatchObject({ status: 403, json: { error: { code: "forbidden" } } });
  });

  it("shows the message of bad input and of something in use, and the key and values for apps", async () => {
    expect(await body(await errorResponse(new InvalidInput("noDraw")))).toEqual({
      status: 400,
      json: { error: { code: "invalid_input", message: "A game cannot end in a draw.", key: "noDraw", values: {} } },
    });
    const used = await body(await errorResponse(new InUse("teamInUse")));
    expect(used.status).toBe(409);
    expect(used.json.error.message).toContain("cannot be deleted");
  });

  it("says it in the language of the site", async () => {
    language.value = "fi";
    const result = await body(await errorResponse(new InvalidInput("gamesLeft", { count: 3 })));
    expect(result.json.error).toMatchObject({ message: "3 runkosarjapeliä on vielä pelaamatta.", key: "gamesLeft", values: { count: 3 } });
    expect((await body(await errorResponse(new Forbidden("tournament:view", false)))).json.error.message).toBe("Kirjaudu ensin sisään.");
  });

  it("says nothing of a bug", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await body(await errorResponse(new Error("secret table name")));
    expect(result.status).toBe(500);
    expect(JSON.stringify(result.json)).not.toContain("secret");
  });
});

describe("parseId", () => {
  it("takes positive whole numbers only", () => {
    expect(parseId("12")).toBe(12);
    for (const bad of ["0", "-1", "1.5", "abc", "012", "", "99999999999"]) expect(parseId(bad)).toBeNull();
  });
});

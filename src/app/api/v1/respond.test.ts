import { describe, expect, it, vi } from "vitest";
import { Forbidden } from "@/policy/policy";
import { InUse, InvalidInput } from "@/services/errors";

vi.mock("@/app/serviceContext", () => ({ requestContext: vi.fn() }));
import { errorResponse, parseId } from "./respond";

const body = async (response: Response) => ({ status: response.status, json: await response.json() });

describe("errorResponse", () => {
  it("is 401 for somebody not signed in and 403 for somebody who may not", async () => {
    expect(await body(errorResponse(new Forbidden("tournament:view", false)))).toMatchObject({ status: 401, json: { error: { code: "unauthorized" } } });
    expect(await body(errorResponse(new Forbidden("tournament:view", true)))).toMatchObject({ status: 403, json: { error: { code: "forbidden" } } });
  });

  it("shows the message of bad input and of something in use", async () => {
    expect(await body(errorResponse(new InvalidInput("nope")))).toEqual({ status: 400, json: { error: { code: "invalid_input", message: "nope" } } });
    expect((await body(errorResponse(new InUse("used")))).status).toBe(409);
  });

  it("says nothing of a bug", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await body(errorResponse(new Error("secret table name")));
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

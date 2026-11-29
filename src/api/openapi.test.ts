import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { openApiDocument } from "./openapi";

/** The paths of the route files under `src/app/api/v1`, as OpenAPI writes them. */
function routes(dir: string, prefix = ""): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (!statSync(full).isDirectory()) return name === "route.ts" ? [prefix || "/"] : [];
    return routes(full, `${prefix}/${name.replace(/^\[(.+)\]$/, "{$1}")}`);
  });
}

describe("the OpenAPI document", () => {
  const document = openApiDocument("Test");

  it("describes every route, and only routes that exist", () => {
    const real = routes(join(__dirname, "../app/api/v1")).filter((path) => path !== "/openapi.json");
    expect(Object.keys(document.paths).sort()).toEqual(real.sort());
  });

  it("takes the site name", () => {
    expect(document.info.title).toBe("Test API");
  });
});

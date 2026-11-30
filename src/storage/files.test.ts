import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { diskStorage } from "./files";

describe("diskStorage", () => {
  let dir: string;
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "rinkside-"));
  });
  afterAll(() => rm(dir, { recursive: true, force: true }));

  it("keeps, returns and removes a file in a nested key", async () => {
    const storage = diskStorage(dir);
    await storage.put("tournaments/3/a-1.jpg", Uint8Array.from([1, 2, 3]));
    expect(Array.from((await storage.get("tournaments/3/a-1.jpg"))!)).toEqual([1, 2, 3]);
    await storage.remove("tournaments/3/a-1.jpg");
    expect(await storage.get("tournaments/3/a-1.jpg")).toBeNull();
    await storage.remove("tournaments/3/a-1.jpg");
  });

  it("never leaves its directory", async () => {
    const storage = diskStorage(dir);
    for (const key of ["../x", "a/../../x", "/etc/passwd", "a//b", "a/", "", ".hidden/..", "a\\b", "a b"]) {
      await expect(storage.put(key, new Uint8Array(1)), key).rejects.toThrow("Unsafe");
      await expect(storage.get(key), key).rejects.toThrow("Unsafe");
    }
  });
});

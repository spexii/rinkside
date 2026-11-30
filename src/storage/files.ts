import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";

/** Where the files of uploads are kept. The disk is the only one so far, but anything with this shape fits. */
export interface FileStorage {
  put(key: string, bytes: Uint8Array): Promise<void>;
  /** The file, or null when there is none. */
  get(key: string): Promise<Uint8Array | null>;
  /** Removes the file. Not an error when it is already gone. */
  remove(key: string): Promise<void>;
}

/** A key is made of letters, digits and - _ . / only, with no `..`: it can never leave the storage directory. */
const SAFE_KEY = /^[A-Za-z0-9_-]+(?:[./][A-Za-z0-9_-]+)*$/;

export function diskStorage(root: string): FileStorage {
  const base = resolve(root);
  const path = (key: string) => {
    const full = resolve(base, key);
    if (!SAFE_KEY.test(key) || !full.startsWith(base + sep)) throw new Error(`Unsafe storage key: ${key}`);
    return full;
  };
  return {
    async put(key, bytes) {
      const file = path(key);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, bytes);
    },
    async get(key) {
      try {
        return await readFile(path(key));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw error;
      }
    },
    async remove(key) {
      await rm(path(key), { force: true });
    },
  };
}

/** The storage of this install: the directory `MEDIA_DIR` (default `./media`, which is the volume in Docker). */
export function getStorage(env: Record<string, string | undefined> = process.env): FileStorage {
  return diskStorage(env.MEDIA_DIR?.trim() || "media");
}

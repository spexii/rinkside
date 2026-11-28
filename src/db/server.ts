import { createDb, type Database } from "./client";

let database: Database | undefined;

/** The database of the running app, from DATABASE_URL. Connects on first use, so a build needs no database. */
export function getDb(): Database {
  if (!database) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    database = createDb(url).db;
  }
  return database;
}

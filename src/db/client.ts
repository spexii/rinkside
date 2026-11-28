import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

/** The database connection of the application. The names of the columns are camelCase in code and snake_case in SQL. */
export function createDb(connectionString: string) {
  const pool = new Pool({ connectionString });

  return { db: drizzle(pool, { schema, casing: "snake_case" }), pool };
}

export type Database = ReturnType<typeof createDb>["db"];

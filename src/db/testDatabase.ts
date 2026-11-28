import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import * as schema from "./schema";

/**
 * A new database on the server of `TEST_DATABASE_URL`, with the migrations run, for tests that need a real PostgreSQL.
 * Call `drop` when done.
 */
export async function createTestDatabase(adminUrl: string) {
  const name = `rinkside_test_${process.pid}_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  const admin = new Pool({ connectionString: adminUrl });
  await admin.query(`create database ${name}`);

  const url = new URL(adminUrl);
  url.pathname = `/${name}`;
  const pool = new Pool({ connectionString: url.toString() });
  // Dropping the database cuts any connection left over, which is not an error here
  pool.on("error", () => {});
  const db = drizzle(pool, { schema, casing: "snake_case" });
  await migrate(db, { migrationsFolder: "./drizzle" });

  return {
    db,
    pool,
    async drop() {
      await pool.end();
      await admin.query(`drop database if exists ${name} with (force)`);
      await admin.end();
    },
  };
}

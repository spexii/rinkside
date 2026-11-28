import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

/** An arbitrary number all copies of the app use, so two of them starting together do not migrate at once. */
const LOCK_ID = 727_274_001;

/**
 * Runs the migrations that have not run yet. Safe to call when several copies of the app start together: one waits for
 * the other on a database lock, and then finds nothing left to do.
 */
export async function runMigrations(connectionString: string, migrationsFolder: string): Promise<void> {
  const pool = new Pool({ connectionString, max: 1 });
  try {
    const client = await pool.connect();
    try {
      await client.query("select pg_advisory_lock($1)", [LOCK_ID]);
      await migrate(drizzle(client), { migrationsFolder });
    } finally {
      await client.query("select pg_advisory_unlock($1)", [LOCK_ID]).catch(() => undefined);
      client.release();
    }
  } finally {
    await pool.end();
  }
}

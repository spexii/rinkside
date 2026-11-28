/**
 * Runs the migrations of the database in DATABASE_URL. The Docker image bundles this file as `migrate.cjs` and runs it
 * before the app starts. From a checkout: `pnpm db:migrate`.
 */
import { runMigrations } from "./migrate";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

runMigrations(url, process.env.MIGRATIONS_DIR ?? "./drizzle")
  .then(() => console.log("The database is up to date."))
  .catch((error) => {
    console.error("The migrations failed:", error);
    process.exit(1);
  });

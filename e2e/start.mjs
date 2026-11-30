// Starts the built app for the end-to-end tests on a fresh database: makes an empty database in the server of
// E2E_ADMIN_URL, runs the migrations, and starts the server.
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";

const adminUrl = process.env.E2E_ADMIN_URL ?? process.env.TEST_DATABASE_URL;
if (!adminUrl) {
  console.error("Set E2E_ADMIN_URL to a PostgreSQL server the tests may make a database in.");
  process.exit(1);
}
const port = process.env.E2E_PORT ?? "3100";
const name = `rinkside_e2e_${Date.now()}`;

const admin = new pg.Client({ connectionString: adminUrl });
await admin.connect();
await admin.query(`create database ${name}`);
await admin.end();

const url = new URL(adminUrl);
url.pathname = `/${name}`;

const env = { ...process.env, DATABASE_URL: url.toString(), AUTH_SECRET: "e2e-secret-".padEnd(40, "x"), APP_URL: `http://localhost:${port}`,
  // Uploads go to a directory of their own, and the reader is off whatever the machine has
  MEDIA_DIR: mkdtempSync(join(tmpdir(), "rinkside-e2e-media-")),
  ANTHROPIC_API_KEY: "",
};
const migrated = spawnSync("node", [".next/migrate.cjs"], { env, stdio: "inherit" });
if (migrated.status !== 0) process.exit(1);

const server = spawn("node_modules/.bin/next", ["start", "-p", port], { env, stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
server.on("exit", (code) => process.exit(code ?? 0));

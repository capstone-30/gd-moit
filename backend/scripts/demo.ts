import { execFileSync } from "node:child_process";
import { pool } from "../adapters/db";
import { transaction } from "../composition";
import { requireThat } from "../kernel/errors";
import { demoMode } from "../modules/campus/api";
import { seedDemo } from "../modules/demo/api";
import { run } from "./run";

await run("DEMO_SETUP_FAILED", async () => {
  const mode = demoMode(process.env);
  requireThat(mode, 400, "INVALID_INPUT");
  if (mode === "staging") {
    requireThat(process.argv[2] === "--seed-only", 400, "INVALID_INPUT");
    const databaseUrl = process.env.DATABASE_URL;
    requireThat(databaseUrl, 400, "INVALID_INPUT");
    const {
      rows: [target],
    } = await pool.query("SELECT current_database() AS name");
    requireThat(
      target.name === new URL(databaseUrl).pathname.slice(1),
      400,
      "INVALID_INPUT",
    );
  }
  if (process.argv[2] !== "--seed-only") {
    execFileSync(
      process.execPath,
      [
        "--env-file-if-exists=frontend/.env.local",
        "--conditions=react-server",
        "--import",
        "tsx",
        "backend/scripts/migrate.ts",
      ],
      { stdio: "inherit" },
    );
  }
  await transaction(seedDemo);
});

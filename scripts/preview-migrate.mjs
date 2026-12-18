#!/usr/bin/env node
/**
 * Preview builds only: bring the preview database (Neon, connected to the Vercel project for the
 * Preview environment only) up to the current schema before `next build`.
 *
 * Does nothing unless all of these hold, so production and local builds are never touched:
 *   - VERCEL_ENV is "preview"
 *   - DATABASE_URL_UNPOOLED is set (the Neon integration sets it for Preview only)
 *   - that address is not a Supabase host (production lives on Supabase)
 * Production migrations stay manual (see docs/security/README.md).
 * Never prints a connection string.
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const env = process.env;
if (env.VERCEL_ENV !== "preview") {
  console.log(`[preview-migrate] skipped: VERCEL_ENV=${env.VERCEL_ENV ?? "unset"}`);
  process.exit(0);
}
const url = env.DATABASE_URL_UNPOOLED;
if (!url) {
  console.log("[preview-migrate] skipped: no DATABASE_URL_UNPOOLED (no preview database connected)");
  process.exit(0);
}
let host = "";
try {
  host = new URL(url).hostname;
} catch {
  console.error("[preview-migrate] refused: DATABASE_URL_UNPOOLED is not a valid address");
  process.exit(1);
}
if (/supabase\.(co|com|net)$/i.test(host) || /pooler\.supabase/i.test(host)) {
  console.error("[preview-migrate] refused: the preview database points at Supabase, where production lives");
  process.exit(1);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schema = path.join(root, "packages/db/prisma/schema.prisma");
console.log(`[preview-migrate] applying migrations to the preview database (${host.split(".")[0]}…)`);
const r = spawnSync("pnpm", ["--filter", "@sm/db", "exec", "prisma", "migrate", "deploy", "--schema", schema], {
  cwd: root,
  stdio: "inherit",
  env: { ...env, DATABASE_URL: url, DIRECT_URL: url },
});
process.exit(r.status ?? 1);

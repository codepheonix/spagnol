import { execFileSync } from "node:child_process";

/** Seeds the local test database (never runs against the live site). */
export default function globalSetup() {
  execFileSync("pnpm", ["exec", "tsx", "e2e/seed.mts"], { stdio: "inherit", env: process.env });
}

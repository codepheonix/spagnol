/**
 * Reads what the server measured about itself (deploy/scripts/monitor.sh writes it every five minutes) and tells the owner,
 * once per problem and day, when something needs him. Does nothing on hosts without that file.
 */
import { readFile } from "node:fs/promises";
import { prisma } from "@sm/db";
import { notify, setSetting } from "@sm/core";

export interface ServerStatus { at: string; diskUsedPct: number; memUsedPct: number; load1: number; cpus: number; containers: Record<string, string>; certDaysLeft: number | null; backupHours: number | null; release: string }
let lastRead = 0;

export function problems(s: ServerStatus): Array<{ id: string; title: string; body: string }> {
  const out: Array<{ id: string; title: string; body: string }> = [], add = (id: string, title: string, body: string) => out.push({ id, title, body });
  if (s.diskUsedPct >= 85) add("disk", `The server's disk is ${s.diskUsedPct}% full`, "Delete videos you no longer need, or move media to external storage. New renders stop when the disk is full.");
  if (s.memUsedPct >= 95) add("memory", "The server is nearly out of memory", `${s.memUsedPct}% is in use. Rendering may be slow or stop.`);
  for (const [name, state] of Object.entries(s.containers)) if (!/^(healthy|running|starting)$/.test(state)) add(`c-${name}`, `The service "${name}" is not healthy`, `Its state is ${state}. It restarts by itself; if this stays, see docs/deploy/HOSTBRR-PRODUCTION.md.`);
  if (s.certDaysLeft !== null && s.certDaysLeft < 14) add("cert", `The site's certificate ends in ${s.certDaysLeft} days`, "It normally renews by itself 30 days before. Check that ports 80 and 443 are reachable.");
  if (s.backupHours !== null && s.backupHours > 36) add("backup", "No backup in the last 36 hours", `The last one is ${Math.round(s.backupHours)} hours old.`);
  return out;
}

export async function watchServer(): Promise<void> {
  const file = process.env.SERVER_STATUS_FILE; if (!file || Date.now() - lastRead < 5 * 60_000) return; lastRead = Date.now();
  let s: ServerStatus; try { s = JSON.parse(await readFile(file, "utf8")) as ServerStatus; } catch { return; }
  await setSetting("server.status", s);
  const day = new Date().toISOString().slice(0, 10), key = "server.alerted", row = await prisma.systemSetting.findUnique({ where: { key } }), done = (row?.value as Record<string, string> | null) ?? {}, now: Record<string, string> = {};
  for (const p of problems(s)) { now[p.id] = day; if (done[p.id] !== day) await notify({ level: "warning", title: p.title, body: p.body, link: "/health" }); }
  if (JSON.stringify(now) !== JSON.stringify(done)) await setSetting(key, now);
}

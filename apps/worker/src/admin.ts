/**
 * Server-side commands for the person who runs the server. Used by deploy/scripts; never reachable from the web.
 *   tsx src/admin.ts hold on|off ["reason"]     hold or allow every public post
 *   tsx src/admin.ts counts                     how many records there are (no contents), for before/after comparisons
 *   tsx src/admin.ts render-worker <name>       a token for the render worker; printed once, on standard output only
 *   tsx src/admin.ts late                       scheduled posts whose time has passed
 */
import { prisma } from "@sm/db";
import { createWorker, publishingHold, setPublishingHold, updateWorker } from "@sm/core";

const [cmd, a, b] = process.argv.slice(2);
try {
  if (cmd === "hold") { await setPublishingHold(a !== "off", b); console.log(JSON.stringify({ hold: await publishingHold() })); }
  else if (cmd === "counts") {
    const t = await prisma.$queryRaw<Array<{ tablename: string }>>`select tablename from pg_tables where schemaname = 'public' and tablename not like '\\_%' order by 1`;
    const out: Record<string, number> = {};
    for (const { tablename } of t) out[tablename] = Number((await prisma.$queryRawUnsafe<Array<{ n: bigint }>>(`select count(*) n from "${tablename.replace(/"/g, "")}"`))[0]!.n);
    console.log(JSON.stringify(out));
  } else if (cmd === "render-worker") {
    const name = a ?? "Server", owner = await prisma.user.findFirst({ where: { brands: { some: {} } }, orderBy: { createdAt: "asc" } }) ?? await prisma.user.findFirst({ orderBy: { createdAt: "asc" } });
    if (!owner) throw new Error("There is no account yet: create the owner's account first.");
    for (const w of await prisma.creativeWorker.findMany({ where: { ownerId: owner.id, name, revokedAt: null } })) await updateWorker(owner.id, w.id, "revoke");
    process.stdout.write((await createWorker(owner.id, name)).token);
  } else if (cmd === "late") {
    const p = await prisma.post.findMany({ where: { status: "scheduled", scheduledAt: { lt: new Date() } }, select: { id: true, scheduledAt: true } }); console.log(JSON.stringify(p));
  } else { console.error("Commands: hold, counts, render-worker, late"); process.exitCode = 2; }
} finally { await prisma.$disconnect(); }

import { prisma } from "@sm/db";
const rows = await prisma.researchItem.findMany({ where: { brandId: "cmxyjkjwa00117dj78r8iexa4", kind: { not: "news" } }, orderBy: { discoveredAt: "desc" } });
const f = (r: typeof rows[number]) => ((r.figures as Array<{ name: string; value: number }> | null) ?? []).map((x) => `${x.name} ${x.value}`).join(", ");
for (const src of [...new Set(rows.map((r) => r.source))]) { console.log(`\n## ${src}`); for (const r of rows.filter((x) => x.source === src).slice(0, 6)) console.log(`- [${r.kind}] ${r.title.slice(0, 80)} | ${r.creator ?? "?"} | ${r.publishedAt?.toISOString().slice(0, 10) ?? "?"} | ${f(r)} | ${r.subject ?? "-"} | ${r.url}`); }
await prisma.$disconnect();

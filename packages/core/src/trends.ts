/**
 * Daily research for the AI Brain. It reads only what it is allowed to: RSS and Atom feeds the owner
 * lists, and Hacker News through its official API. It keeps the link, the dates and a short excerpt.
 * It reads titles and descriptions, so every item is marked "metadata": nothing here was watched.
 * Engagement is stored only when the source itself gives it; otherwise it stays empty.
 */
import { prisma, type Prisma } from "@sm/db";
import { z } from "zod";
import { readPublicPage } from "./knowledge";

export const feedSchema = z.object({ name: z.string().trim().min(2).max(60), url: z.string().trim().max(300).refine((u) => u === "hackernews:top" || /^https:\/\//.test(u), "Use an https feed address, or hackernews:top."), reliability: z.enum(["official", "publication", "community"]).default("publication") });
export type Feed = z.infer<typeof feedSchema>;
export interface Found { url: string; title: string; summary: string; publishedAt: Date | null; engagement: Record<string, number> | null; platform: string }

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const clean = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/<[^>]+>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? " ").replace(/\s+/g, " ").trim();
const tag = (x: string, name: string) => clean(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i").exec(x)?.[1] ?? "");
const date = (s: string) => { const d = new Date(s); return s && !Number.isNaN(d.getTime()) ? d : null; };

/** RSS 2.0 and Atom, read with plain pattern matching: only titles, links, dates and descriptions are taken. */
export function parseFeed(xml: string): Found[] {
  const blocks = [...xml.matchAll(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi)].map((m) => m[0]);
  return blocks.map((b): Found | null => {
    const link = tag(b, "link") || /<link[^>]+href=["']([^"']+)["']/i.exec(b)?.[1] || "", title = tag(b, "title");
    if (!/^https?:\/\//.test(link) || !title) return null;
    return { url: link.trim(), title: title.slice(0, 300), summary: (tag(b, "description") || tag(b, "summary")).slice(0, 240), publishedAt: date(tag(b, "pubDate") || tag(b, "published") || tag(b, "updated")), engagement: null, platform: "web" };
  }).filter((x): x is Found => x !== null).slice(0, 25);
}
async function hackerNews(): Promise<Found[]> {
  const ids = JSON.parse((await readPublicPage("https://hacker-news.firebaseio.com/v0/topstories.json", 200_000)).html) as number[], out: Found[] = [];
  for (const id of ids.slice(0, 20)) {
    const s = JSON.parse((await readPublicPage(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, 100_000)).html) as { title?: string; url?: string; score?: number; descendants?: number; time?: number } | null;
    if (s?.title) out.push({ url: s.url ?? `https://news.ycombinator.com/item?id=${id}`, title: s.title.slice(0, 300), summary: "", publishedAt: s.time ? new Date(s.time * 1000) : null, engagement: { points: s.score ?? 0, comments: s.descendants ?? 0 }, platform: "hackernews" });
  }
  return out;
}

const FILLER = new Set(["common", "real", "small", "versus", "behind", "the", "of", "and"]);
/** "technologies" and "technology", "automation" and "automate" count as one word. */
const stem = (w: string) => { const x = w.toLowerCase().replace(/ies$/, "y").replace(/(?<=[a-z]{3})e?s$/, ""); return x.length > 6 ? x.replace(/ions?$/, "").replace(/y$/, "") : x; };
/** How much of a pillar is in a text, 0 to 1: the share of the pillar's telling words that the text has. Short words ("AI", "PC") must stand alone. */
export function pillarFit(text: string, pillar: string): number {
  const low = ` ${text.toLowerCase().replace(/[^a-z0-9àèéìòù]+/g, " ")} `, words = pillar.split(/\s+/).filter((w) => w && !FILLER.has(w.toLowerCase()));
  return words.length ? words.filter((w) => (w.length <= 3 ? low.includes(` ${w.toLowerCase()} `) : low.includes(` ${stem(w)}`))).length / words.length : 0;
}
/** The content pillar a title and summary belong to: every telling word of the pillar must be in the text. The most specific pillar wins. */
export function pillarOf(text: string, pillars: string[]): string | null {
  let best: { p: string; n: number } | null = null;
  for (const p of pillars) {
    const words = p.split(/\s+/).filter((w) => w && !FILLER.has(w.toLowerCase())); if (!words.length || (words.length === 1 && words[0]!.length <= 3)) continue; // "AI" alone would file everything
    if (pillarFit(text, p) === 1 && (!best || words.length > best.n)) best = { p, n: words.length };
  }
  return best?.p ?? null;
}
/**
 * What the planner is shown: only items that belong to a pillar. First what is getting attention now (by its public figure),
 * then questions people ask, then older references by figure, then news; no more than three from one source.
 */
export async function researchForPlan(brandId: string, limit = 16) {
  const rows = await prisma.researchItem.findMany({ where: { brandId, subject: { not: null }, discoveredAt: { gte: new Date(Date.now() - 14 * 86_400_000) } }, orderBy: [{ publishedAt: "desc" }], take: 400 });
  const top = (r: { figures: unknown }) => Math.max(0, ...(((r.figures as Array<{ value: number }> | null) ?? []).map((f) => f.value)));
  const order = { social: 0, question: 1, evergreen: 2, competitor: 3, news: 4, experiment: 5 } as Record<string, number>, per = new Map<string, number>();
  return rows.sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9) || top(b) - top(a) || (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0))
    .filter((r) => { const n = per.get(r.source) ?? 0; per.set(r.source, n + 1); return n < 3; }).slice(0, limit);
}
/** Reads every feed once and keeps what is new. A feed that fails is reported, and the others still run. */
export async function runResearch(brandId: string, feeds: Feed[], pillars: string[]): Promise<{ added: number; feeds: Array<{ name: string; found: number; error: string | null }> }> {
  const report: Array<{ name: string; found: number; error: string | null }> = []; let added = 0;
  for (const f of feeds) {
    try {
      const found = f.url === "hackernews:top" ? await hackerNews() : parseFeed((await readPublicPage(f.url, 1_500_000)).html);
      const rows: Prisma.ResearchItemCreateManyInput[] = found.map((x) => {
        return { brandId, url: x.url.slice(0, 600), title: x.title, summary: x.summary, source: f.name, platform: x.platform, publishedAt: x.publishedAt, engagement: (x.engagement ?? undefined) as Prisma.InputJsonValue | undefined, subject: pillarOf(`${x.title} ${x.summary}`, pillars), reliability: f.reliability, analysis: "metadata" };
      });
      const r = rows.length ? await prisma.researchItem.createMany({ data: rows, skipDuplicates: true }) : { count: 0 };
      added += r.count; report.push({ name: f.name, found: found.length, error: null });
    } catch (e) { report.push({ name: f.name, found: 0, error: (e as Error).message.slice(0, 200) }); }
  }
  // Pillars change: items of the last two weeks are filed again under today's pillars.
  for (const r of await prisma.researchItem.findMany({ where: { brandId, discoveredAt: { gte: new Date(Date.now() - 14 * 86_400_000) } }, select: { id: true, title: true, summary: true, subject: true } })) {
    const s = pillarOf(`${r.title} ${r.summary}`, pillars); if (s !== r.subject) await prisma.researchItem.update({ where: { id: r.id }, data: { subject: s } });
  }
  return { added, feeds: report };
}
export async function latestResearch(brandId: string, limit = 40) { return prisma.researchItem.findMany({ where: { brandId }, orderBy: [{ discoveredAt: "desc" }, { publishedAt: "desc" }], take: limit }); }

/**
 * Daily research for the AI Brain. It reads only what it is allowed to: RSS and Atom feeds the owner
 * lists, and Hacker News through its official API. It keeps the link, the dates and a short excerpt.
 * It reads titles and descriptions, so every item is marked "metadata": nothing here was watched.
 * Engagement is stored only when the source itself gives it; otherwise it stays empty.
 */
import { prisma, type Prisma } from "@sm/db";
import { z } from "zod";
import { readPublicPage } from "./knowledge";
import { similarity } from "./similarity";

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

/** Reads every feed once and keeps what is new. A feed that fails is reported, and the others still run. */
export async function runResearch(brandId: string, feeds: Feed[], pillars: string[]): Promise<{ added: number; feeds: Array<{ name: string; found: number; error: string | null }> }> {
  const report: Array<{ name: string; found: number; error: string | null }> = []; let added = 0;
  for (const f of feeds) {
    try {
      const found = f.url === "hackernews:top" ? await hackerNews() : parseFeed((await readPublicPage(f.url, 1_500_000)).html);
      const rows: Prisma.ResearchItemCreateManyInput[] = found.map((x) => {
        const best = pillars.map((p) => ({ p, s: similarity(p, `${x.title} ${x.summary}`) })).sort((a, b) => b.s - a.s)[0];
        return { brandId, url: x.url.slice(0, 600), title: x.title, summary: x.summary, source: f.name, platform: x.platform, publishedAt: x.publishedAt, engagement: (x.engagement ?? undefined) as Prisma.InputJsonValue | undefined, subject: best && best.s >= 0.15 ? best.p : null, reliability: f.reliability, analysis: "metadata" };
      });
      const r = rows.length ? await prisma.researchItem.createMany({ data: rows, skipDuplicates: true }) : { count: 0 };
      added += r.count; report.push({ name: f.name, found: found.length, error: null });
    } catch (e) { report.push({ name: f.name, found: 0, error: (e as Error).message.slice(0, 200) }); }
  }
  return { added, feeds: report };
}
export async function latestResearch(brandId: string, limit = 40) { return prisma.researchItem.findMany({ where: { brandId }, orderBy: [{ discoveredAt: "desc" }, { publishedAt: "desc" }], take: limit }); }

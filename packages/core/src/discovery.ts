/**
 * Discovery: where ideas come from, kept apart by what they prove.
 *   news        an official announcement or an article (a feed, a project's releases)
 *   social      something people are reacting to now, with the public figure that shows it
 *   evergreen   something older that still teaches (its figures are today's, its moment has passed)
 *   competitor  what a creator the owner follows has published
 *   question    something the audience is asking
 *   experiment  an idea for a test we can run ourselves
 * An article is not proof that a video is trending, so nothing moves between these kinds by guesswork.
 * Only documented, public routes are used, and none needs a key:
 *   hn:search:<words>  hn:best:<words>          Hacker News search (Algolia), last 30 days / all time
 *   github:new:<words> github:top:<words>       GitHub repository search, created in the last 30 days / all time
 *   github:releases:<owner>/<repo>              a project's own releases
 *   hf:trending:<words> hf:top:<words>          Hugging Face models, by trending score / by downloads
 *   youtube:channel:<channel id>                a channel's public feed (title, date, views as the feed gives them)
 *   url:<https address>                         a link the owner pastes; YouTube, TikTok and Vimeo answer with title and creator
 * Every figure is stored with the source that gave it and the day it was read. Every item is "details only":
 * the app analyses an actual file only for footage the owner uploaded as owned or licensed (Viral Intelligence).
 */
import { prisma, type Prisma } from "@sm/db";
import { z } from "zod";
import { AppError } from "./connections";
import { readPublicPage } from "./knowledge";
import { pillarOf } from "./trends";

export const KINDS = ["news", "social", "evergreen", "competitor", "question", "experiment"] as const;
export type Kind = (typeof KINDS)[number];
export const KIND_LABEL: Record<Kind, string> = { news: "Technology news", social: "Getting attention now", evergreen: "Older references", competitor: "Creators you follow", question: "Questions people ask", experiment: "Experiments to run" };
export const RECENT_DAYS = 30;
export const MIN_POINTS = 10;
export interface Figure { name: string; value: number; source: string; observedAt: string }
export interface Reference { url: string; title: string; summary: string; platform: string; creator: string | null; language: string | null; durationSeconds: number | null; publishedAt: Date | null; kind: Kind; figures: Figure[]; rights: string; rightsUse: "reference" | "reuse" | "owner" }

const ROUTE = /^(hn:(search|best)|github:(new|top|releases)|hf:(trending|top)|youtube:channel|url):(.+)$/;
export const sourceSchema = z.object({
  name: z.string().trim().min(2).max(60),
  route: z.string().trim().max(300).refine((r) => ROUTE.test(r), "Use one of: hn:search:, hn:best:, github:new:, github:top:, github:releases:, hf:trending:, hf:top:, youtube:channel:, url:"),
  kind: z.enum(KINDS).optional(),
});
export type Source = z.infer<typeof sourceSchema>;

const day = 86_400_000, iso = (d: Date) => d.toISOString().slice(0, 10);
/** A "social" find that is older than thirty days is history, not a trend: it is filed as evergreen. */
export function kindFor(wanted: Kind, publishedAt: Date | null, now = new Date()): Kind {
  if (wanted !== "social") return wanted;
  return publishedAt && now.getTime() - publishedAt.getTime() <= RECENT_DAYS * day ? "social" : "evergreen";
}
const PERMISSIVE = /^(mit|apache-2\.0|bsd-2-clause|bsd-3-clause|isc|unlicense|cc0-1\.0|cc-by-4\.0)$/i;
/** What a licence lets us do with the thing itself. Anything unknown is for linking and learning only. */
export function rightsOf(licence: string | null | undefined, what: string): Pick<Reference, "rights" | "rightsUse"> {
  if (!licence || /^(other|noassertion|unknown)$/i.test(licence)) return { rights: `No licence stated for this ${what}: link to it and learn from it, do not reuse it.`, rightsUse: "reference" };
  return PERMISSIVE.test(licence) ? { rights: `${licence} licence: the ${what} may be reused under its terms, with credit where the licence asks.`, rightsUse: "reuse" } : { rights: `${licence} licence: read its terms before reusing the ${what}.`, rightsUse: "reference" };
}
const VIDEO_RIGHTS = { rights: "The creator's own video under the platform's standard terms: link to it and learn from its structure. Do not download, re-upload or copy its script, footage or voice.", rightsUse: "reference" as const };
const TEXT_RIGHTS = { rights: "A public discussion: link to it and quote sparingly with credit.", rightsUse: "reference" as const };

async function json<T>(url: string, max = 1_500_000): Promise<T> {
  // Update 011: GitHub is asked with the owner's token when one is saved (5,000 requests an hour instead of 60). The address is GitHub's own, never one a user typed.
  if (url.startsWith("https://api.github.com/")) { const { getSecretSetting } = await import("./settings"), token = (await getSecretSetting("github.token")) ?? process.env.GITHUB_TOKEN;
    if (token) { const r = await fetch(url, { headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "igerald-discovery" }, redirect: "error", signal: AbortSignal.timeout(20_000) }); if (!r.ok) throw new Error(`GitHub answered ${r.status}.`); const t = await r.text(); if (t.length > max) throw new Error("GitHub's answer was too large."); return JSON.parse(t) as T; } }
  return JSON.parse((await readPublicPage(url, max)).html) as T;
}
const fig = (name: string, value: unknown, source: string, at: Date): Figure[] => (typeof value === "number" && Number.isFinite(value) ? [{ name, value, source, observedAt: at.toISOString() }] : []);

type HnHit = { objectID: string; title?: string; url?: string | null; author?: string; points?: number; num_comments?: number; created_at_i?: number; story_text?: string | null };
async function hn(mode: string, q: string, now: Date): Promise<Reference[]> {
  const since = Math.floor((now.getTime() - RECENT_DAYS * day) / 1000);
  const url = `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(q)}&tags=story&hitsPerPage=50${mode === "search" ? `&numericFilters=created_at_i>${since}` : ""}`;
  const r = await json<{ hits: HnHit[] }>(url);
  // A story with a handful of points is not "getting attention": the most-voted are kept, and nothing under ten points.
  return r.hits.filter((h) => h.title && ((h.points ?? 0) >= MIN_POINTS || /^(ask hn|tell hn)\b/i.test(h.title))).sort((a, b) => (b.points ?? 0) - (a.points ?? 0)).slice(0, 12).map((h) => {
    const at = h.created_at_i ? new Date(h.created_at_i * 1000) : null, ask = /^(ask hn|tell hn)\b/i.test(h.title!);
    const src = "Hacker News search API";
    return { url: `https://news.ycombinator.com/item?id=${h.objectID}`, title: h.title!.slice(0, 300), summary: h.url ? `Links to ${h.url}`.slice(0, 240) : (h.story_text ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 240), platform: "hackernews", creator: h.author ?? null, language: "en", durationSeconds: null, publishedAt: at,
      kind: ask ? "question" as const : kindFor("social", at, now), figures: [...fig("points", h.points, src, now), ...fig("comments", h.num_comments, src, now)], ...TEXT_RIGHTS };
  });
}
type Repo = { html_url: string; full_name: string; description: string | null; stargazers_count: number; forks_count: number; language: string | null; created_at: string; pushed_at: string; license: { spdx_id: string | null } | null; owner: { login: string } };
async function github(mode: string, q: string, now: Date): Promise<Reference[]> {
  if (mode === "releases") {
    if (!/^[\w.-]+\/[\w.-]+$/.test(q)) throw new AppError("Write the project as owner/name.", 400, "bad_request");
    const rel = await json<Array<{ html_url: string; name: string | null; tag_name: string; body: string | null; published_at: string | null; author: { login: string } | null }>>(`https://api.github.com/repos/${q}/releases?per_page=6`);
    return rel.map((x) => ({ url: x.html_url, title: `${q} ${x.name || x.tag_name}`.slice(0, 300), summary: (x.body ?? "").replace(/[#*`>\r]/g, "").replace(/\s+/g, " ").slice(0, 240), platform: "github", creator: q.split("/")[0]!, language: "en", durationSeconds: null, publishedAt: x.published_at ? new Date(x.published_at) : null, kind: "news" as const, figures: [], rights: "The project's own release notes: link to them and report what they say.", rightsUse: "reference" as const }));
  }
  const fresh = mode === "new" ? `+created:>${iso(new Date(now.getTime() - RECENT_DAYS * day))}` : "";
  const r = await json<{ items: Repo[] }>(`https://api.github.com/search/repositories?q=${encodeURIComponent(q).replace(/%20/g, "+")}${fresh}&sort=stars&order=desc&per_page=10`);
  const src = "GitHub REST API";
  return r.items.map((x) => { const at = new Date(x.created_at);
    return { url: x.html_url, title: x.full_name.slice(0, 300), summary: (x.description ?? "").slice(0, 240), platform: "github", creator: x.owner.login, language: "en", durationSeconds: null, publishedAt: at, kind: kindFor("social", at, now),
      figures: [...fig("stars", x.stargazers_count, src, now), ...fig("forks", x.forks_count, src, now)], ...rightsOf(x.license?.spdx_id, "code") }; });
}
type HfModel = { id: string; likes?: number; downloads?: number; trendingScore?: number; tags?: string[]; pipeline_tag?: string; createdAt?: string };
async function huggingFace(mode: string, q: string, now: Date): Promise<Reference[]> {
  const r = await json<HfModel[]>(`https://huggingface.co/api/models?search=${encodeURIComponent(q)}&sort=${mode === "trending" ? "trendingScore" : "downloads"}&direction=-1&limit=10`);
  const src = "Hugging Face Hub API";
  return r.map((m) => { const at = m.createdAt ? new Date(m.createdAt) : null, lic = m.tags?.find((t) => t.startsWith("license:"))?.slice(8);
    return { url: `https://huggingface.co/${m.id}`, title: m.id.slice(0, 300), summary: [m.pipeline_tag, ...(m.tags ?? []).filter((t) => /^(gguf|base_model:[^:]+$)/.test(t)).slice(0, 2)].filter(Boolean).join(" · ").slice(0, 240), platform: "huggingface", creator: m.id.split("/")[0]!, language: null, durationSeconds: null, publishedAt: at,
      // The trending score is the Hub's own number for "now"; downloads alone say nothing about now.
      kind: mode === "trending" ? kindFor("social", at, now) : "evergreen" as const,
      figures: [...fig("downloads", m.downloads, src, now), ...fig("likes", m.likes, src, now), ...(mode === "trending" ? fig("trending score", m.trendingScore, src, now) : [])], ...rightsOf(lic, "model") }; });
}
const xml = (b: string, re: RegExp) => re.exec(b)?.[1]?.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim() ?? "";
/** A channel's public feed. The views are the feed's own number on the day it was read; nothing is worked out from them. */
export function parseChannelFeed(body: string, now = new Date()): Reference[] {
  const src = "YouTube channel feed";
  return [...body.matchAll(/<entry>[\s\S]*?<\/entry>/g)].map((m) => m[0]).map((b): Reference | null => {
    const id = xml(b, /<yt:videoId>([^<]+)</), title = xml(b, /<title>([^<]+)</); if (!/^[\w-]{6,20}$/.test(id) || !title) return null;
    const views = Number(xml(b, /<media:statistics views="(\d+)"/)), stars = Number(xml(b, /<media:starRating count="(\d+)"/)), at = new Date(xml(b, /<published>([^<]+)</));
    return { url: `https://www.youtube.com/watch?v=${id}`, title: title.slice(0, 300), summary: xml(b, /<media:description>([\s\S]*?)<\/media:description>/).replace(/\s+/g, " ").slice(0, 240), platform: "youtube", creator: xml(b, /<author>\s*<name>([^<]+)</) || null, language: null, durationSeconds: null, publishedAt: Number.isNaN(at.getTime()) ? null : at, kind: "competitor",
      figures: [...(b.includes("media:statistics") ? fig("views", views, src, now) : []), ...(b.includes("media:starRating") ? fig("ratings", stars, src, now) : [])], ...VIDEO_RIGHTS };
  }).filter((x): x is Reference => x !== null).slice(0, 15);
}
const OEMBED: Array<[RegExp, (u: string) => string, string]> = [
  [/^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//, (u) => `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(u)}`, "youtube"],
  [/^https:\/\/(www\.)?tiktok\.com\//, (u) => `https://www.tiktok.com/oembed?url=${encodeURIComponent(u)}`, "tiktok"],
  [/^https:\/\/(www\.)?vimeo\.com\//, (u) => `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(u)}`, "vimeo"],
];
/** A link the owner pastes. The platform is asked only for what it publishes about any link: the title and who made it. */
async function pasted(u: string, kind: Kind): Promise<Reference[]> {
  if (!/^https:\/\//.test(u)) throw new AppError("Paste an https address.", 400, "bad_request");
  const hit = OEMBED.find(([re]) => re.test(u));
  if (!hit) { const host = new URL(u).hostname.replace(/^www\./, ""); return [{ url: u, title: `Reference on ${host}`, summary: "Added by hand. This site gives no public details for a link, so only the address is kept.", platform: /linkedin\.com$/.test(host) ? "linkedin" : /instagram\.com$/.test(host) ? "instagram" : "web", creator: null, language: null, durationSeconds: null, publishedAt: null, kind, figures: [], ...VIDEO_RIGHTS }]; }
  const o = await json<{ title?: string; author_name?: string; duration?: number }>(hit[1](u), 200_000);
  return [{ url: u, title: (o.title || `Video on ${hit[2]}`).slice(0, 300), summary: "", platform: hit[2], creator: o.author_name ?? null, language: null, durationSeconds: typeof o.duration === "number" ? o.duration : null, publishedAt: null, kind, figures: [], ...VIDEO_RIGHTS }];
}

/** Reads one source. Nothing here signs in anywhere or reads a page that needs an account. */
export async function readSource(s: Source, now = new Date()): Promise<Reference[]> {
  const m = ROUTE.exec(s.route); if (!m) throw new AppError("Unknown source.", 400, "bad_request");
  const [head, rest] = [m[1]!, m[5]!.trim()], [site, mode] = head.split(":");
  let found: Reference[];
  if (site === "hn") found = await hn(mode!, rest, now);
  else if (site === "github") found = await github(mode!, rest, now);
  else if (site === "hf") found = await huggingFace(mode!, rest, now);
  else if (site === "youtube") { if (!/^UC[\w-]{20,24}$/.test(rest)) throw new AppError("A channel id starts with UC.", 400, "bad_request"); found = parseChannelFeed((await readPublicPage(`https://www.youtube.com/feeds/videos.xml?channel_id=${rest}`, 600_000)).html, now); }
  else found = await pasted(rest, s.kind ?? "evergreen");
  // The owner may file a source under another kind, but never turn history into a trend.
  return s.kind && site !== "url" ? found.map((f) => ({ ...f, kind: s.kind === "social" ? kindFor("social", f.publishedAt, now) : s.kind! })) : found;
}

/** Runs every source and keeps what it finds. A figure read again replaces the older reading; the day it was read stays with it. */
export async function runDiscovery(brandId: string, sources: Source[], pillars: string[], now = new Date()) {
  const report: Array<{ name: string; route: string; found: number; added: number; error: string | null }> = [];
  for (const s of sources) {
    try {
      const found = await readSource(s, now); let added = 0;
      for (const f of found) {
        const data = { title: f.title, summary: f.summary, source: s.name, platform: f.platform, publishedAt: f.publishedAt, creator: f.creator, language: f.language, durationSeconds: f.durationSeconds, kind: f.kind, figures: f.figures as unknown as Prisma.InputJsonValue, rights: f.rights, rightsUse: f.rightsUse, subject: pillarOf(`${f.title} ${f.summary}`, pillars) };
        const had = await prisma.researchItem.findUnique({ where: { brandId_url: { brandId, url: f.url.slice(0, 600) } }, select: { id: true } });
        if (had) await prisma.researchItem.update({ where: { id: had.id }, data: { figures: data.figures, kind: data.kind, subject: data.subject } });
        else { await prisma.researchItem.create({ data: { brandId, url: f.url.slice(0, 600), reliability: f.kind === "news" ? "official" : "community", analysis: "metadata", ...data } }); added++; }
      }
      report.push({ name: s.name, route: s.route, found: found.length, added, error: null });
    } catch (e) { report.push({ name: s.name, route: s.route, found: 0, added: 0, error: (e as Error).message.slice(0, 200) }); }
  }
  return { added: report.reduce((n, r) => n + r.added, 0), sources: report };
}

/** The research board: every reference under its kind, the newest reading first. */
export async function researchBoard(brandId: string) {
  const rows = await prisma.researchItem.findMany({ where: { brandId }, orderBy: [{ discoveredAt: "desc" }], take: 400 });
  return KINDS.map((k) => ({ kind: k, label: KIND_LABEL[k], items: rows.filter((r) => r.kind === k) }));
}
export async function getReference(brandId: string, id: string) {
  const r = await prisma.researchItem.findFirst({ where: { id, brandId } });
  if (!r) throw new AppError("Reference not found.", 404, "not_found");
  return r;
}

/**
 * Has the app analysed the actual file of this reference? Only footage the owner uploaded as owned or licensed is
 * ever analysed (Viral Intelligence does that), so a reference found by discovery is "details only" until then.
 */
export async function inspectedUrls(brandId: string, urls: string[]): Promise<Map<string, string>> {
  const rows = urls.length ? await prisma.videoReference.findMany({ where: { brandId, url: { in: urls }, status: "analysed" }, select: { id: true, url: true } }) : [];
  return new Map(rows.map((r) => [r.url!, r.id]));
}
/** The label a reference may carry. "File analysed" is only ever said of a file the app has measured. */
export function analysisLabel(inspected: boolean): string { return inspected ? "File analysed" : "Details only: the video itself was not watched"; }

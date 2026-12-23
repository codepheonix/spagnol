/**
 * Update 010. The continuous service: discovery that runs on its own schedule, a knowledge base that is kept up to
 * date from what discovery finds, and the board that says, provider by provider, what really works.
 *
 * A provider is reported as it is: "available" only when a call to it succeeds from this installation;
 * "credentials required" or "approval required" when the application does not hold what the provider demands.
 * A provider that cannot be reached is never replaced by another one behind the owner's back.
 */
import { prisma, type Prisma } from "@sm/db";
import { z } from "zod";
import { AppError } from "./connections";
import { enqueue } from "./queue";
import { audit } from "./audit";
import { getSecretSetting, getSetting, setSecretSetting } from "./settings";
import { readPublicPage } from "./knowledge";
import { parseFeed, pillarOf } from "./trends";
import { readSource, type Reference } from "./discovery";

// ---------- settings ----------
export const CYCLES = { "3h": 3 * 3600_000, "6h": 6 * 3600_000, daily: 24 * 3600_000, weekly: 7 * 24 * 3600_000 } as const;
export type Cycle = keyof typeof CYCLES;
export const DEPTH_LEVELS = ["beginner", "intermediate", "advanced", "business"] as const;
export type Level = (typeof DEPTH_LEVELS)[number];
const list = (max: number, len = 120) => z.array(z.string().trim().min(1).max(len)).max(max);
export const continuousSchema = z.object({
  on: z.boolean().default(false),
  /** The one sentence the channel is run by. Everything the director decides is checked against it. */
  mission: z.string().trim().max(600).default(""),
  every3h: list(12, 30).default(["rss", "hackernews", "github", "huggingface", "arxiv"]),
  every6h: list(12, 30).default(["youtube", "reddit", "instagram", "tiktok"]),
  /** Where discovery looks. An empty list means "the starting list" (WATCH_DEFAULT); none of these names a model. */
  watch: z.object({ github: list(40).default([]), hf: list(40).default([]), arxiv: list(10).default([]), subreddits: list(20, 40).default([]), youtube: list(10).default([]), feeds: list(20, 300).default([]) }).default({ github: [], hf: [], arxiv: [], subreddits: [], youtube: [], feeds: [] }),
  levels: z.object({ beginner: z.number().min(0).max(100), intermediate: z.number().min(0).max(100), advanced: z.number().min(0).max(100), business: z.number().min(0).max(100) }).default({ beginner: 30, intermediate: 25, advanced: 25, business: 20 }),
  calendar: z.object({
    times: z.array(z.string().regex(/^\d{2}:\d{2}$/)).min(1).max(6).default(["09:30", "18:30"]),
    perWeek: z.record(z.string(), z.number().int().min(0).max(21)).default({ linkedin: 3, instagram: 3, tiktok: 3, youtube: 2 }),
    buffers: z.object({ proposed: z.number().int().min(1).max(90), researched: z.number().int().min(1).max(60), prepared: z.number().int().min(0).max(30), approved: z.number().int().min(0).max(14) }).default({ proposed: 30, researched: 14, prepared: 7, approved: 3 }),
    maxPerDay: z.number().int().min(1).max(10).default(2),
    /** How many briefs may go into production on one day. Each one costs model time, so this is a spending control too. */
    producePerDay: z.number().int().min(0).max(8).default(2),
    /** Days on which nothing is published, as YYYY-MM-DD. */
    quietDays: list(60, 10).default([]),
    zone: z.string().max(64).default("Europe/Rome"),
  }).default({ times: ["09:30", "18:30"], perWeek: { linkedin: 3, instagram: 3, tiktok: 3, youtube: 2 }, buffers: { proposed: 30, researched: 14, prepared: 7, approved: 3 }, maxPerDay: 2, producePerDay: 2, quietDays: [], zone: "Europe/Rome" }),
});
export type Continuous = z.infer<typeof continuousSchema>;
/** The settings with every default filled in (a workspace that saved nothing gets the starting lists). */
export function continuousOf(brand: { settings: unknown }): Continuous {
  const raw = (((brand.settings ?? {}) as Record<string, unknown>).continuous ?? {}) as Record<string, unknown>, p = continuousSchema.safeParse(raw), v = p.success ? p.data : continuousSchema.parse({}), w = v.watch, d = WATCH_DEFAULT;
  return { ...v, watch: { github: w.github.length ? w.github : d.github, hf: w.hf.length ? w.hf : d.hf, arxiv: w.arxiv.length ? w.arxiv : d.arxiv, subreddits: w.subreddits.length ? w.subreddits : d.subreddits, youtube: w.youtube.length ? w.youtube : d.youtube, feeds: w.feeds.length ? w.feeds : d.feeds } };
}
/** Projects and accounts followed until the owner writes their own lists. A name that does not exist is reported by the provider on its first run, not guessed. */
const WATCH_DEFAULT = { github: ["ollama/ollama", "ggml-org/llama.cpp", "vllm-project/vllm", "open-webui/open-webui", "janhq/jan", "NousResearch/hermes-agent", "modelcontextprotocol/servers"], hf: ["Qwen", "deepseek-ai", "moonshotai", "zai-org", "MiniMaxAI", "tencent", "01-ai", "meta-llama", "google", "mistralai", "openai"], arxiv: ["cat:cs.CL", "cat:cs.AI", "cat:cs.LG"], subreddits: ["LocalLLaMA", "MachineLearning", "selfhosted"], youtube: ["local AI tutorial", "AI agents tutorial", "open source LLM"], feeds: ["https://openai.com/news/rss.xml", "https://huggingface.co/blog/feed.xml", "https://blog.google/technology/ai/rss/", "https://github.blog/feed/"] };
export async function saveContinuous(userId: string, brandId: string, input: unknown): Promise<Continuous> {
  const b = await prisma.brand.findFirst({ where: { id: brandId, ownerId: userId, archivedAt: null } }); if (!b) throw new AppError("Workspace not found.", 404, "not_found");
  const next = continuousSchema.parse(input), sum = next.levels.beginner + next.levels.intermediate + next.levels.advanced + next.levels.business;
  if (Math.abs(sum - 100) > 0.5) throw new AppError("The four levels must add up to 100.", 422, "levels_sum");
  await prisma.brand.update({ where: { id: b.id }, data: { settings: { ...((b.settings ?? {}) as object), continuous: next } as unknown as Prisma.InputJsonValue } });
  return next;
}

// ---------- the clock ----------
/** The real time, unless a test installation set a test clock. Production never reads the test clock. */
export async function clockNow(): Promise<{ now: Date; simulated: boolean }> {
  const env = await getSetting<string>("env.name"), t = env && env !== "production" ? await getSetting<string>("test.clock") : null;
  const d = t ? new Date(t) : null;
  return d && !Number.isNaN(d.getTime()) ? { now: d, simulated: true } : { now: new Date(), simulated: false };
}

// ---------- providers ----------
export type ProviderState = "available" | "connected" | "credentials_required" | "approval_required" | "rate_limited" | "unavailable" | "not_run";
interface Found { refs: Reference[]; facts: FactInput[]; notes?: string[] }
interface FactInput { /** For a model: its name on the registry, so the family is matched by name and not assumed from the organisation. */ item?: string; subject: string; key: string; statement: string; kind: "registry" | "maker_claim" | "independent" | "community" | "own_test" | "editorial"; sourceTitle: string; sourceUrl: string; timeSensitive?: boolean }
interface Ctx { brandId: string; c: Continuous; now: Date }
interface Provider { id: string; label: string; what: string; capabilities: string[]; cannot: string[]; needs: "nothing" | "credentials" | "approval"; needsWhat?: string; ready: () => Promise<boolean>; run: (x: Ctx) => Promise<Found> }
class Limited extends Error {}
const day = 86_400_000;
async function getJson<T>(url: string, max = 2_000_000): Promise<T> {
  try { return JSON.parse((await readPublicPage(url, max)).html) as T; }
  catch (e) { if (/answered 429/.test((e as Error).message)) throw new Limited((e as Error).message); throw e; }
}
const TEXT = { rights: "Read and cite with a link. The text may not be copied.", rightsUse: "reference" } as const;
const ref = (o: Partial<Reference> & { url: string; title: string; platform: string; kind: Reference["kind"] }): Reference => ({ summary: "", creator: null, language: "en", durationSeconds: null, publishedAt: null, figures: [], ...TEXT, ...o } as Reference);

type HfModel = { id: string; createdAt?: string; lastModified?: string; likes?: number; downloads?: number; gated?: boolean | string; private?: boolean; pipeline_tag?: string; tags?: string[] };
/** Whether a licence tag means anyone may use the weights commercially. Never guessed: an unknown tag is reported as it is written. */
export function licenceKind(tag: string | undefined): string {
  if (!tag) return "licence not stated on the model page";
  if (/^(apache-2\.0|mit|bsd-.*|cc0-1\.0|cc-by-4\.0|unlicense)$/i.test(tag)) return `open licence (${tag})`;
  if (/nc|non-?commercial|research/i.test(tag)) return `non-commercial or research-only licence (${tag})`;
  if (/^other$/i.test(tag)) return "the maker's own licence (\"other\"): read it before commercial use";
  return `licence "${tag}": the maker's own terms, read them before commercial use`;
}
const PROVIDERS: Provider[] = [
  { id: "rss", label: "Technology feeds and official announcements", what: "RSS and Atom feeds of AI laboratories, tools and technology publications.", capabilities: ["new articles with title, date and link"], cannot: ["anything behind a login", "how many people read an article"], needs: "nothing", ready: async () => true,
    run: async ({ c, now }) => { const refs: Reference[] = [], notes: string[] = [];
      for (const url of c.watch.feeds) { try { const items = parseFeed((await readPublicPage(url, 1_500_000)).html).filter((f) => !f.publishedAt || now.getTime() - f.publishedAt.getTime() < 14 * day).slice(0, 12); refs.push(...items.map((f) => ref({ url: f.url, title: f.title.slice(0, 300), summary: f.summary.slice(0, 240), platform: "web", creator: new URL(url).hostname.replace(/^www\./, ""), publishedAt: f.publishedAt, kind: "news" }))); } catch (e) { notes.push(`${new URL(url).hostname}: ${(e as Error).message.slice(0, 80)}`); } }
      if (!refs.length && notes.length) throw new Error(notes.join("; ")); return { refs, facts: [], notes }; } },
  { id: "hackernews", label: "Hacker News", what: "The public Hacker News search API.", capabilities: ["stories of the last 30 days with their points and comments", "questions people ask (Ask HN)"], cannot: ["who voted", "anything about an audience"], needs: "nothing", ready: async () => true,
    run: async ({ now }) => { const refs: Reference[] = []; for (const q of ["local LLM", "AI agent", "open source model"]) refs.push(...await readSource({ name: "Hacker News", route: `hn:search:${q}` }, now)); return { refs, facts: [] }; } },
  { id: "github", label: "GitHub releases", what: "The GitHub REST API, without a token: releases of the projects followed.", capabilities: ["release name, tag, date and notes of a public project"], cannot: ["private projects", "more than 60 requests an hour without a token"], needs: "nothing", ready: async () => true,
    run: async ({ c, now }) => { const refs: Reference[] = [], facts: FactInput[] = [], notes: string[] = [];
      for (const repo of c.watch.github.slice(0, 12)) { try { const r = await readSource({ name: "GitHub", route: `github:releases:${repo}`, kind: "news" }, now); refs.push(...r.slice(0, 3)); const top = r[0];
        if (top) facts.push({ subject: repo.split("/")[1]!, key: `github:${repo}:latest-release`, statement: `The newest release of ${repo} on GitHub is "${top.title.replace(`${repo} `, "")}"${top.publishedAt ? `, published on ${top.publishedAt.toISOString().slice(0, 10)}` : ""}.`, kind: "registry", sourceTitle: `GitHub releases of ${repo}`, sourceUrl: `https://github.com/${repo}/releases`, timeSensitive: true }); }
        catch (e) { const m = (e as Error).message; if (/429/.test(m)) throw new Limited(m); notes.push(`${repo}: ${/404/.test(m) ? "no such project on GitHub" : m.slice(0, 80)}`); } }
      if (!refs.length && notes.length) throw new Error(notes.slice(0, 3).join("; ")); return { refs, facts, notes }; } },
  { id: "huggingface", label: "Hugging Face model releases", what: "The Hugging Face Hub API: the newest models published by each account followed.", capabilities: ["model name, publication date, licence tag, whether access is gated, downloads and likes"], cannot: ["benchmark results", "whether a model is good"], needs: "nothing", ready: async () => true,
    run: async ({ c, now }) => { const refs: Reference[] = [], facts: FactInput[] = [], notes: string[] = [];
      for (const author of c.watch.hf.slice(0, 14)) { try {
        const models = await getJson<HfModel[]>(`https://huggingface.co/api/models?author=${encodeURIComponent(author)}&sort=createdAt&direction=-1&limit=4&full=true`);
        if (!models.length) { notes.push(`${author}: no public model found under this name`); continue; }
        for (const m of models.filter((x) => x.createdAt && now.getTime() - new Date(x.createdAt).getTime() < 60 * day)) {
          const lic = m.tags?.find((t) => t.startsWith("license:"))?.slice(8), at = new Date(m.createdAt!), url = `https://huggingface.co/${m.id}`, gated = Boolean(m.gated);
          refs.push(ref({ url, title: m.id, summary: [m.pipeline_tag, licenceKind(lic), gated ? "gated access" : ""].filter(Boolean).join(" · ").slice(0, 240), platform: "huggingface", creator: author, language: null, publishedAt: at, kind: "news", figures: [m.downloads, m.likes].map((v, i) => (typeof v === "number" ? { name: i ? "likes" : "downloads", value: v, source: "Hugging Face Hub API", observedAt: now.toISOString() } : null)).filter(Boolean) as Reference["figures"] }));
          facts.push({ item: m.id, subject: author, key: `hf:${m.id}:published`, statement: `${m.id} was published on Hugging Face on ${at.toISOString().slice(0, 10)}${m.pipeline_tag ? ` (${m.pipeline_tag})` : ""}.`, kind: "registry", sourceTitle: `Hugging Face: ${m.id}`, sourceUrl: url });
          facts.push({ item: m.id, subject: author, key: `hf:${m.id}:licence`, statement: `${m.id}: ${licenceKind(lic)}${gated ? "; access to the files is gated (a request or an agreement is needed)" : "; the files are openly downloadable"}.`, kind: "registry", sourceTitle: `Hugging Face: ${m.id}`, sourceUrl: url, timeSensitive: true });
        } } catch (e) { notes.push(`${author}: ${(e as Error).message.slice(0, 80)}`); } }
      if (!refs.length && notes.length === c.watch.hf.slice(0, 14).length) throw new Error(notes.slice(0, 3).join("; ")); return { refs, facts, notes }; } },
  { id: "arxiv", label: "arXiv", what: "The public arXiv API: the newest papers in the categories followed.", capabilities: ["title, authors, abstract and date of new papers"], cannot: ["whether a paper's claims hold: a paper is its authors' claim"], needs: "nothing", ready: async () => true,
    run: async ({ c, now }) => { const refs: Reference[] = [];
      for (const q of c.watch.arxiv.slice(0, 4)) { const body = (await readPublicPage(`https://export.arxiv.org/api/query?search_query=${encodeURIComponent(q)}&sortBy=submittedDate&sortOrder=descending&max_results=8`, 600_000)).html;
        for (const e of body.split("<entry>").slice(1)) { const g = (re: RegExp) => (re.exec(e)?.[1] ?? "").replace(/\s+/g, " ").trim(), url = g(/<id>([^<]+)<\/id>/).replace("http://", "https://"), at = new Date(g(/<published>([^<]+)<\/published>/)); if (!url) continue;
          refs.push(ref({ url, title: g(/<title>([\s\S]*?)<\/title>/).slice(0, 300), summary: g(/<summary>([\s\S]*?)<\/summary>/).slice(0, 240), platform: "arxiv", creator: g(/<name>([^<]+)<\/name>/) || null, publishedAt: Number.isNaN(at.getTime()) ? null : at, kind: "news" })); }
        await new Promise((r) => setTimeout(r, 3100)); }   // arXiv asks for one request every three seconds
      return { refs, facts: [] }; } },
  { id: "youtube", label: "YouTube video discovery", what: "The YouTube Data API (search): recent videos for the searches followed.", capabilities: ["title, channel, date and description of public videos", "public view counts on the day read"], cannot: ["watching a video", "audience retention of other people's videos"], needs: "credentials", needsWhat: "A YouTube Data API key (Settings). Each search costs 100 of the 10,000 free units a day.", ready: async () => Boolean((await getSecretSetting("youtube.apiKey")) ?? process.env.YOUTUBE_API_KEY),
    run: async ({ c, now }) => { const key = (await getSecretSetting("youtube.apiKey")) ?? process.env.YOUTUBE_API_KEY, refs: Reference[] = [];
      for (const q of c.watch.youtube.slice(0, 4)) { const r = await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&order=date&maxResults=8&publishedAfter=${new Date(now.getTime() - 14 * day).toISOString()}&q=${encodeURIComponent(q)}&key=${key}`, { signal: AbortSignal.timeout(20_000) });
        if (r.status === 403 || r.status === 429) throw new Limited(`YouTube answered ${r.status}: the daily quota may be used up.`); if (!r.ok) throw new Error(`YouTube answered ${r.status}.`);
        const j = await r.json() as { items?: Array<{ id: { videoId: string }; snippet: { title: string; description: string; channelTitle: string; publishedAt: string } }> };
        refs.push(...(j.items ?? []).map((v) => ref({ url: `https://www.youtube.com/watch?v=${v.id.videoId}`, title: v.snippet.title.slice(0, 300), summary: v.snippet.description.slice(0, 240), platform: "youtube", creator: v.snippet.channelTitle, publishedAt: new Date(v.snippet.publishedAt), kind: "social", rights: "The video belongs to its creator: watch and cite with a link; it may not be downloaded or reused.", rightsUse: "reference" }))); }
      return { refs, facts: [] }; } },
  { id: "reddit", label: "Reddit discussions", what: "The Reddit Data API with an application's own credentials: top posts of the day in the communities followed.", capabilities: ["post titles, scores and comment counts", "questions people ask"], cannot: ["turning an opinion into a fact: a post is one person's account"], needs: "credentials", needsWhat: "A Reddit application (client id and secret) that Reddit has approved. Reddit approves every new application, and a commercial product needs a written agreement with Reddit; its price is not published.", ready: async () => Boolean((await getSecretSetting("reddit.clientId")) && (await getSecretSetting("reddit.clientSecret"))),
    run: async ({ c, now }) => { const id = await getSecretSetting("reddit.clientId"), secret = await getSecretSetting("reddit.clientSecret"), ua = "web:it.igerald.social:1.0 (discovery)";
      const t = await fetch("https://www.reddit.com/api/v1/access_token", { method: "POST", headers: { authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`, "content-type": "application/x-www-form-urlencoded", "user-agent": ua }, body: "grant_type=client_credentials", signal: AbortSignal.timeout(20_000) });
      if (t.status === 429) throw new Limited("Reddit answered 429."); if (!t.ok) throw new Error(`Reddit refused the credentials (${t.status}).`);
      const token = ((await t.json()) as { access_token: string }).access_token, refs: Reference[] = [];
      for (const sub of c.watch.subreddits.slice(0, 6)) { const r = await fetch(`https://oauth.reddit.com/r/${encodeURIComponent(sub)}/top?t=day&limit=10`, { headers: { authorization: `Bearer ${token}`, "user-agent": ua }, signal: AbortSignal.timeout(20_000) });
        if (r.status === 429) throw new Limited("Reddit answered 429."); if (!r.ok) continue;
        const j = await r.json() as { data: { children: Array<{ data: { title: string; permalink: string; selftext?: string; score: number; num_comments: number; created_utc: number; author: string } }> } };
        refs.push(...j.data.children.map(({ data: p }) => ref({ url: `https://www.reddit.com${p.permalink}`, title: p.title.slice(0, 300), summary: (p.selftext ?? "").replace(/\s+/g, " ").slice(0, 240), platform: "reddit", creator: p.author, publishedAt: new Date(p.created_utc * 1000), kind: /\?\s*$/.test(p.title) ? "question" : "social", figures: [{ name: "score", value: p.score, source: "Reddit Data API", observedAt: now.toISOString() }, { name: "comments", value: p.num_comments, source: "Reddit Data API", observedAt: now.toISOString() }] }))); }
      return { refs, facts: [] }; } },
  { id: "instagram", label: "Instagram discovery", what: "Instagram Graph API hashtag search (top and recent public media for a hashtag).", capabilities: [], cannot: ["anything until Meta approves the feature"], needs: "approval", needsWhat: "The owner's own Meta app with an Instagram professional account connected directly (not through BrightBean) and Meta's approval of \"Instagram Public Content Access\". Not built: there is nothing to call until then.", ready: async () => false, run: async () => { throw new Error("not built"); } },
  { id: "tiktok", label: "TikTok discovery", what: "TikTok's approved products for finding public videos (Research API, Commercial Content API).", capabilities: [], cannot: ["anything until TikTok grants access"], needs: "approval", needsWhat: "TikTok's Research API is granted to researchers on application; its business discovery products need an approved developer app. TikTok's own MCP server covers advertising, not discovery of public videos. Nothing has been applied for. Not built.", ready: async () => false, run: async () => { throw new Error("not built"); } },
];
export const DISCOVERY_PROVIDERS = PROVIDERS.map(({ id, label, what, capabilities, cannot, needs, needsWhat }) => ({ id, label, what, capabilities, cannot, needs, needsWhat: needsWhat ?? null }));

// ---------- the knowledge base ----------
export const SUBJECTS_DEFAULT: Array<{ name: string; kind: "tool" | "concept" | "model_family" | "provider"; aliases?: string[]; github?: string[]; hf?: string[] }> = [
  ...[["Hermes Agent", ["NousResearch/hermes-agent"]], ["Strata", []], ["OpenClaw", []], ["LM Studio", []], ["Ollama", ["ollama/ollama"]], ["llama.cpp", ["ggml-org/llama.cpp"]], ["vLLM", ["vllm-project/vllm"]], ["Open WebUI", ["open-webui/open-webui"]], ["Jan", ["janhq/jan"]], ["MCP", ["modelcontextprotocol/servers"]]].map(([name, github]) => ({ name: name as string, kind: "tool" as const, github: github as string[] })),
  ...["AI agents", "Agent harnesses", "RAG", "Local inference", "Quantisation", "Mixture of Experts", "KV cache", "Context windows", "Memory bandwidth", "GPU inference", "CPU inference", "Unified memory", "AI automation", "Local AI privacy", "Enterprise AI deployment"].map((name) => ({ name, kind: "concept" as const })),
  ...[["Qwen", "Qwen"], ["DeepSeek", "deepseek-ai"], ["Kimi", "moonshotai"], ["GLM", "zai-org"], ["MiniMax", "MiniMaxAI"], ["Hunyuan", "tencent"], ["Yi", "01-ai"], ["Llama", "meta-llama"], ["Gemma", "google"], ["Mistral", "mistralai"], ["Ministral", "mistralai"], ["GPT-OSS", "openai"]].map(([name, hf]) => ({ name: name!, kind: "model_family" as const, hf: [hf!], aliases: name === "Mistral" ? ["Ministral"] : [] })),
  ...["OpenAI", "Anthropic", "Google"].map((name) => ({ name, kind: "provider" as const })),
];
const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
/** Makes sure the workspace follows the starting subjects. Names only: no fact about any of them is written here. */
export async function ensureSubjects(brandId: string): Promise<number> {
  const have = new Set((await prisma.techSubject.findMany({ where: { brandId }, select: { slug: true } })).map((s) => s.slug)); let n = 0;
  for (const s of SUBJECTS_DEFAULT) { if (have.has(slug(s.name))) continue; await prisma.techSubject.create({ data: { brandId, slug: slug(s.name), name: s.name, kind: s.kind, aliases: s.aliases ?? [], watch: { github: s.github ?? [], hf: s.hf ?? [] } } }); n++; }
  return n;
}
async function keepFacts(brandId: string, facts: FactInput[], now: Date): Promise<number> {
  if (!facts.length) return 0;
  const subjects = await prisma.techSubject.findMany({ where: { brandId } }); let n = 0;
  for (const f of facts) {
    const key = f.subject.toLowerCase(), plain = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "");
    let s = subjects.find((x) => x.slug === slug(f.subject) || x.aliases.some((a) => a.toLowerCase() === key) || ((x.watch as { github?: string[] }).github ?? []).some((g) => g.toLowerCase().endsWith(`/${key}`)));
    if (!s && f.item) {
      // A model belongs to a family only when its own name says so. An organisation publishes many things: nothing is filed under a family by guess.
      const name = plain(f.item.split("/").pop() ?? ""), fams = subjects.filter((x) => x.kind === "model_family" && ((x.watch as { hf?: string[] }).hf ?? []).some((h) => h.toLowerCase() === key) && name.includes(plain(x.name))).sort((a, b) => b.name.length - a.name.length);
      s = fams[0];
      if (!s) { const org = `${f.subject} on Hugging Face`; s = subjects.find((x) => x.slug === slug(org)) ?? await prisma.techSubject.create({ data: { brandId, slug: slug(org), name: org, kind: "provider", aliases: [f.subject], watch: { hf: [], github: [] }, origin: "discovered" } }); if (!subjects.includes(s)) subjects.push(s); }
    }
    if (!s) continue;
    const had = await prisma.techFact.findUnique({ where: { brandId_key: { brandId, key: f.key.slice(0, 190) } } });
    if (had && had.statement === f.statement) { await prisma.techFact.update({ where: { id: had.id }, data: { observedAt: now } }); continue; }
    // A newer reading replaces the older one; what it said before is not kept as current.
    if (had) await prisma.techFact.update({ where: { id: had.id }, data: { statement: f.statement.slice(0, 600), observedAt: now, sourceUrl: f.sourceUrl, sourceTitle: f.sourceTitle } });
    else await prisma.techFact.create({ data: { brandId, subjectId: s.id, key: f.key.slice(0, 190), statement: f.statement.slice(0, 600), kind: f.kind, sourceTitle: f.sourceTitle.slice(0, 200), sourceUrl: f.sourceUrl.slice(0, 500), observedAt: now, timeSensitive: Boolean(f.timeSensitive) } });
    await prisma.techSubject.update({ where: { id: s.id }, data: { lastCheckedAt: now } }); n++;
  }
  return n;
}
export async function knowledgeBoard(brandId: string) {
  const subjects = await prisma.techSubject.findMany({ where: { brandId }, orderBy: [{ kind: "asc" }, { name: "asc" }], include: { facts: { where: { supersededAt: null }, orderBy: { observedAt: "desc" }, take: 6 } } });
  return subjects.map((s) => ({ id: s.id, name: s.name, kind: s.kind, lastCheckedAt: s.lastCheckedAt, facts: s.facts.map((f) => ({ statement: f.statement, kind: f.kind, sourceTitle: f.sourceTitle, sourceUrl: f.sourceUrl, observedAt: f.observedAt, timeSensitive: f.timeSensitive })) }));
}

// ---------- running a cycle ----------
async function keepRefs(brandId: string, provider: string, refs: Reference[], pillars: string[]): Promise<number> {
  let added = 0;
  for (const f of refs) {
    const url = f.url.slice(0, 600), had = await prisma.researchItem.findUnique({ where: { brandId_url: { brandId, url } }, select: { id: true } });
    if (had) { if (f.figures.length) await prisma.researchItem.update({ where: { id: had.id }, data: { figures: f.figures as unknown as Prisma.InputJsonValue } }); continue; }
    await prisma.researchItem.create({ data: { brandId, url, title: f.title.slice(0, 300), summary: f.summary, source: PROVIDERS.find((p) => p.id === provider)!.label, platform: f.platform, publishedAt: f.publishedAt, creator: f.creator, language: f.language, durationSeconds: f.durationSeconds, kind: f.kind, figures: f.figures as unknown as Prisma.InputJsonValue, rights: f.rights, rightsUse: f.rightsUse, subject: pillarOf(`${f.title} ${f.summary}`, pillars), reliability: ["rss", "github", "huggingface"].includes(provider) ? "official" : provider === "arxiv" ? "publication" : "community", analysis: "metadata" } }); added++;
  }
  return added;
}
/** Runs one provider once and writes down what happened, whatever happened. */
export async function runProvider(brandId: string, providerId: string, cycle: Cycle | "manual", o: { now?: Date; simulated?: boolean; trigger?: "schedule" | "manual" | "test_clock" } = {}) {
  const p = PROVIDERS.find((x) => x.id === providerId); if (!p) throw new AppError("Unknown discovery provider.", 404, "not_found");
  const brand = await prisma.brand.findUniqueOrThrow({ where: { id: brandId } }), c = continuousOf(brand), now = o.now ?? new Date(), started = new Date();
  const pillars = (((brand.settings ?? {}) as { autopilot?: { pillars?: string[] } }).autopilot?.pillars ?? []);
  const row = (data: { status: string; found?: number; added?: number; error?: string | null }) => prisma.discoveryRun.create({ data: { brandId, provider: p.id, cycle, trigger: o.trigger ?? (o.simulated ? "test_clock" : "schedule"), at: now, simulated: Boolean(o.simulated), startedAt: started, finishedAt: new Date(), found: 0, added: 0, ...data } });
  if (p.needs === "approval") return row({ status: "needs_approval", error: p.needsWhat });
  if (!(await p.ready())) return row({ status: "needs_credentials", error: p.needsWhat });
  try {
    const got = await p.run({ brandId, c, now }), added = await keepRefs(brandId, p.id, got.refs, pillars); await keepFacts(brandId, got.facts, now);
    return row({ status: got.notes?.length ? "partial" : "ok", found: got.refs.length, added, error: got.notes?.length ? got.notes.slice(0, 4).join("; ").slice(0, 500) : null });
  } catch (e) {
    const m = (e as Error).message.slice(0, 500);
    return row({ status: e instanceof Limited ? "rate_limited" : /answered 40[13]|not enabled|ENOTFOUND|ECONN|fetch failed|timed? ?out/i.test(m) ? "unavailable" : "error", error: m });
  }
}
/** One cycle: every provider that belongs to it, one after the other. A provider that fails does not stop the others. */
export async function discoveryCycleJob(brandId: string, cycle: Cycle, o: { now?: Date; simulated?: boolean } = {}) {
  const brand = await prisma.brand.findUnique({ where: { id: brandId } }); if (!brand || brand.archivedAt) return { skipped: "no workspace" };
  if (!o.now) { const k = await clockNow(); o = { now: k.now, simulated: k.simulated }; }
  const c = continuousOf(brand); if (!c.on) return { skipped: "continuous operation is off" };
  await ensureSubjects(brandId);
  const ids = cycle === "3h" ? c.every3h : cycle === "6h" ? c.every6h : [], out: Array<{ provider: string; status: string; found: number; added: number }> = [];
  for (const id of ids) { if (!PROVIDERS.some((p) => p.id === id)) continue; const r = await runProvider(brandId, id, cycle, o); out.push({ provider: id, status: r.status, found: r.found, added: r.added }); }
  return { cycle, at: (o.now ?? new Date()).toISOString(), simulated: Boolean(o.simulated), providers: out };
}
/** Called by the hourly job: every workspace that switched continuous operation on gets its cycles, once per time bucket. */
export async function armContinuous(now = new Date(), onlyBrandId?: string): Promise<number> {
  let n = 0;
  for (const b of await prisma.brand.findMany({ where: { archivedAt: null, ...(onlyBrandId ? { id: onlyBrandId } : {}) } })) {
    const c = continuousOf(b); if (!c.on) continue;
    for (const cycle of ["3h", "6h"] as const) { await enqueue("discovery_cycle", { brandId: b.id, cycle }, { dedupeKey: `discovery:${b.id}:${cycle}:${Math.floor(now.getTime() / CYCLES[cycle])}`, once: true, brandId: b.id, maxAttempts: 3 }); n++; }
    await enqueue("editorial_daily", { brandId: b.id }, { dedupeKey: `editorial:${b.id}:${now.toISOString().slice(0, 10)}`, once: true, brandId: b.id, maxAttempts: 2 });
    await enqueue("editorial_weekly", { brandId: b.id }, { dedupeKey: `editorial_weekly:${b.id}:${Math.floor(now.getTime() / CYCLES.weekly)}`, once: true, brandId: b.id, maxAttempts: 2 });
  }
  return n;
}

// ---------- the board ----------
export interface ProviderRow { id: string; label: string; what: string; state: ProviderState; needs: string | null; capabilities: string[]; cannot: string[]; lastRun: Date | null; lastSuccess: Date | null; lastResults: number | null; lastAdded: number | null; lastError: string | null; runs: number; cycle: string | null }
/** The provider dashboard: for each provider what the last real run said. A provider that has never run says so. */
export async function providerBoard(brandId: string): Promise<ProviderRow[]> {
  const brand = await prisma.brand.findUniqueOrThrow({ where: { id: brandId } }), c = continuousOf(brand), out: ProviderRow[] = [];
  for (const p of PROVIDERS) {
    const [last, ok, runs] = await Promise.all([prisma.discoveryRun.findFirst({ where: { brandId, provider: p.id }, orderBy: { startedAt: "desc" } }), prisma.discoveryRun.findFirst({ where: { brandId, provider: p.id, status: { in: ["ok", "partial"] } }, orderBy: { startedAt: "desc" } }), prisma.discoveryRun.count({ where: { brandId, provider: p.id } })]);
    const ready = p.needs === "approval" ? false : await p.ready();
    const state: ProviderState = p.needs === "approval" ? "approval_required" : !ready ? "credentials_required" : !last ? "not_run" : last.status === "rate_limited" ? "rate_limited" : last.status === "ok" || last.status === "partial" ? (p.needs === "credentials" ? "connected" : "available") : "unavailable";
    out.push({ id: p.id, label: p.label, what: p.what, state, needs: p.needs === "nothing" ? null : p.needsWhat ?? null, capabilities: p.capabilities, cannot: p.cannot, lastRun: last?.startedAt ?? null, lastSuccess: ok?.startedAt ?? null, lastResults: ok?.found ?? null, lastAdded: ok?.added ?? null, lastError: last && !["ok", "needs_credentials", "needs_approval"].includes(last.status) ? last.error : null, runs, cycle: c.every3h.includes(p.id) ? "every 3 hours" : c.every6h.includes(p.id) ? "every 6 hours" : null });
  }
  return out;
}
export async function discoveryHistory(brandId: string, take = 60) { return prisma.discoveryRun.findMany({ where: { brandId }, orderBy: { startedAt: "desc" }, take: Math.min(take, 300) }); }

/** Stores a provider's credentials after the provider itself accepted them. They are kept encrypted and never returned. */
export async function saveProviderCredentials(userId: string, provider: "youtube" | "reddit", v: { apiKey?: string; clientId?: string; clientSecret?: string }) {
  if (provider === "youtube") {
    const key = (v.apiKey ?? "").trim(); if (!/^[\w-]{20,80}$/.test(key)) throw new AppError("That does not look like a YouTube Data API key.", 422, "bad_key");
    const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=id&chart=mostPopular&maxResults=1&key=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(15_000) });
    if (!r.ok) throw new AppError(`YouTube refused this key (answer ${r.status}). Check that the YouTube Data API v3 is enabled for it.`, 422, "key_refused");
    await setSecretSetting("youtube.apiKey", key);
  } else {
    const id = (v.clientId ?? "").trim(), secret = (v.clientSecret ?? "").trim(); if (id.length < 10 || secret.length < 20) throw new AppError("Give the application's client id and its secret.", 422, "bad_key");
    const r = await fetch("https://www.reddit.com/api/v1/access_token", { method: "POST", headers: { authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`, "content-type": "application/x-www-form-urlencoded", "user-agent": "web:it.igerald.social:1.0 (discovery)" }, body: "grant_type=client_credentials", signal: AbortSignal.timeout(15_000) });
    if (!r.ok) throw new AppError(`Reddit refused these credentials (answer ${r.status}).`, 422, "key_refused");
    await setSecretSetting("reddit.clientId", id); await setSecretSetting("reddit.clientSecret", secret);
  }
  await audit({ actorUserId: userId, brandId: null, action: "discovery.credentials", targetType: "SystemSetting", targetId: provider, details: { provider } });
  return { saved: true };
}
/** The owner runs one provider now. */
export async function runProviderNow(userId: string, brandId: string, providerId: string) {
  const b = await prisma.brand.findFirst({ where: { id: brandId, ownerId: userId, archivedAt: null } }); if (!b) throw new AppError("Workspace not found.", 404, "not_found");
  await ensureSubjects(brandId); const k = await clockNow(); return runProvider(brandId, providerId, "manual", { now: k.now, simulated: k.simulated, trigger: "manual" });
}

/** Looks one subject up where a claim can be checked: the model registry and the paper archive. Returns what was found, or says that nothing was. */
export async function lookupSubject(subject: string): Promise<{ sources: Array<{ title: string; url: string; kind: string }>; notes: string[] }> {
  const q = subject.trim().slice(0, 60), sources: Array<{ title: string; url: string; kind: string }> = [], notes: string[] = []; if (q.length < 3) return { sources, notes };
  // A result counts only when it names the thing as a whole word. A search that merely contains the letters (any repository called "workspace…") is not a source.
  const names = (t: string) => new RegExp(`(^|[^a-z0-9])${q.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(t.toLowerCase());
  try { const m = (await getJson<HfModel[]>(`https://huggingface.co/api/models?search=${encodeURIComponent(q)}&sort=downloads&direction=-1&limit=5`)).filter((x) => names(x.id.split("/").pop() ?? "") && (x.downloads ?? 0) >= 100).slice(0, 2); for (const x of m) sources.push({ title: `Hugging Face model page: ${x.id}`, url: `https://huggingface.co/${x.id}`, kind: "registry" }); if (!m.length) notes.push(`Hugging Face has no established model named "${q}".`); }
  catch (e) { notes.push(`Hugging Face could not be asked: ${(e as Error).message.slice(0, 80)}`); }
  try { const f = parseFeed((await readPublicPage(`https://export.arxiv.org/api/query?search_query=${encodeURIComponent(`ti:"${q}"`)}&sortBy=submittedDate&sortOrder=descending&max_results=3`, 400_000)).html).filter((x) => names(x.title)).slice(0, 2); for (const x of f) sources.push({ title: `arXiv: ${x.title.replace(/\s+/g, " ").slice(0, 160)}`, url: x.url, kind: "paper" }); if (!f.length) notes.push(`arXiv has no paper with "${q}" in its title.`); }
  catch (e) { notes.push(`arXiv could not be asked: ${(e as Error).message.slice(0, 80)}`); }
  return { sources, notes };
}

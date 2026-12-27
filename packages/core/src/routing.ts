/**
 * Which model does each job, what it may cost, and what happens when it fails.
 * The app runs in the cloud: a cloud provider answers from the server, so nothing depends on anybody's
 * own computer being on. A model served by a worker ("local") stays possible and is never required.
 *   - every role has a first choice and up to three fallbacks, tried in order;
 *   - a paid provider is used only when the owner approved it, set a monthly limit above zero, and the
 *     estimate for this answer still fits under the limit;
 *   - a job never moves from a free model to a paid one unless the owner allowed paid fallback;
 *   - every answer is recorded with its tokens and cost, so a job's cost can be read afterwards.
 * Prices come from OpenRouter's public price list. They are estimates until the provider's invoice.
 */
import { prisma } from "@sm/db";
import { AppError } from "./connections";
import { getAiConfig, getSecretSetting } from "./settings";
import { GEMINI_CHAT, completeDetailed, type AiConfig, type AiProvider } from "./ai-providers";
import { geminiSettings } from "./gemini";
import { readPublicPage } from "./knowledge";

export interface RouteChoice { provider: string; model: string }
export interface RouteSettings { routes: Record<string, { provider: string; model: string; fallbacks?: RouteChoice[] }>; providers: string[]; maxSpendUsd: number; paidFallback?: boolean; /** 0 or absent = no separate limit. */ maxSpendDayUsd?: number; maxSpendPieceUsd?: number }
export interface Price { input: number; output: number; source: string }
export type Routed = AiConfig & { role: string; chain: AiConfig[] };

const BASE: Partial<Record<AiProvider, string>> = { anthropic: "https://api.anthropic.com/v1", openai: "https://api.openai.com/v1", openrouter: "https://openrouter.ai/api/v1", gemini: GEMINI_CHAT };
const ENV: Partial<Record<AiProvider, string>> = { anthropic: "ANTHROPIC_API_KEY", openai: "OPENAI_API_KEY", openrouter: "OPENROUTER_API_KEY" };
/** The key for a provider: the one chosen in Settings, or one stored for that provider alone. Never returned to a browser. */
export async function providerConfig(provider: string, model: string, base?: AiConfig | null): Promise<AiConfig | null> {
  const b = base === undefined ? await getAiConfig() : base;
  if (provider === "local") return { provider: "local", apiKey: "", baseUrl: "", model };
  if (provider === "default") return b ? { ...b, model: model || b.model } : null;
  if (b && b.provider === provider) return { ...b, model: model || b.model };
  if (provider === "gemini") { const g = await geminiSettings(); return g ? { provider: "gemini", apiKey: g.key, baseUrl: GEMINI_CHAT, model: model || g.model } : null; }
  const p = provider as AiProvider, url = BASE[p]; if (!url) return null;
  const key = (await getSecretSetting(`ai.key.${p}`)) ?? (ENV[p] ? process.env[ENV[p]!] : undefined) ?? null;
  return key ? { provider: p, apiKey: key, baseUrl: url, model } : null;
}

let cache: { at: number; list: Map<string, Price> } | null = null;
let fixed: Map<string, Price> | null = null;
/** Use this list instead of reading the public one (tests, or a host that keeps its own prices). null goes back to the public list. */
export function usePriceList(list: Map<string, Price> | null) { fixed = list; cache = null; }
type Listed = { data?: Array<{ id: string; pricing?: { prompt?: string; completion?: string } }> };
/** OpenRouter's public list, per token in US dollars. Read at most every six hours; an unreachable list means "price not known". */
export async function priceList(now = Date.now()): Promise<Map<string, Price>> {
  if (fixed) return fixed;
  if (cache && now - cache.at < 6 * 3_600_000) return cache.list;
  const list = new Map<string, Price>();
  try {
    const r = JSON.parse((await readPublicPage("https://openrouter.ai/api/v1/models", 8_000_000)).html) as Listed;
    for (const m of r.data ?? []) { const i = Number(m.pricing?.prompt), o = Number(m.pricing?.completion); if (Number.isFinite(i) && Number.isFinite(o) && i >= 0 && o >= 0) list.set(m.id, { input: i, output: o, source: "OpenRouter public price list" }); }
    cache = { at: now, list };
  } catch { if (cache) return cache.list; }
  return list;
}
export function priceOf(cfg: Pick<AiConfig, "provider" | "model">, list: Map<string, Price>): Price | null {
  if (cfg.provider === "local") return { input: 0, output: 0, source: "A model on a worker you run: no charge per answer" };
  if (cfg.provider === "gemini") return { input: 0, output: 0, source: "Gemini free tier: you confirmed that the key's project has no billing" };
  if (cfg.provider === "openrouter" && cfg.model.endsWith(":free")) return { input: 0, output: 0, source: "A free model on OpenRouter" };
  const id = cfg.provider === "openrouter" ? cfg.model : cfg.provider === "anthropic" ? `anthropic/${cfg.model.replace(/-(\d)-(\d)$/, "-$1.$2")}` : cfg.provider === "openai" ? `openai/${cfg.model}` : "";
  const hit = list.get(id) ?? (cfg.provider === "anthropic" ? list.get(`anthropic/${cfg.model}`) : undefined);
  return hit ? (cfg.provider === "openrouter" ? hit : { ...hit, source: `${hit.source} (the provider's own price may differ)` }) : null;
}
/** The most this answer can cost: the whole question, and every token the answer is allowed. About four letters make a token. */
export function estimateUsd(price: Price, chars: number, maxTokens: number): number { return +(Math.ceil(chars / 4) * price.input + maxTokens * price.output).toFixed(6); }
export function costUsd(price: Price, inputTokens: number, outputTokens: number): number { return +(inputTokens * price.input + outputTokens * price.output).toFixed(6); }

const monthStart = (d = new Date()) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
export async function spentThisMonth(brandId: string, now = new Date()): Promise<number> {
  const r = await prisma.aiUsage.aggregate({ where: { brandId, createdAt: { gte: monthStart(now) } }, _sum: { costUsd: true } });
  return r._sum.costUsd ?? 0;
}

export interface Spent { month: number; day: number; piece: number }
/** What this workspace has spent on model answers: this month, today (UTC), and on one piece of content (by its reference). */
export async function spending(brandId: string, ref?: string, now = new Date()): Promise<Spent> {
  const sum = async (where: object) => (await prisma.aiUsage.aggregate({ where: { brandId, ...where }, _sum: { costUsd: true } }))._sum.costUsd ?? 0;
  const [month, day, piece] = await Promise.all([sum({ createdAt: { gte: monthStart(now) } }), sum({ createdAt: { gte: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) } }), ref ? sum({ ref }) : 0]);
  return { month, day, piece };
}
/** The smaller limits, after the monthly one has passed. */
function smallerLimit(s: RouteSettings, sp: Spent, estimate: number): string | null {
  const day = s.maxSpendDayUsd ?? 0, piece = s.maxSpendPieceUsd ?? 0;
  if (day > 0 && sp.day + estimate > day) return sp.day >= day ? `Today's $${day.toFixed(2)} limit is used up ($${sp.day.toFixed(2)} spent).` : `This answer could cost up to $${estimate.toFixed(4)}; with $${sp.day.toFixed(2)} already used today it would pass the $${day.toFixed(2)} daily limit.`;
  if (piece > 0 && sp.piece + estimate > piece) return `This piece has used $${sp.piece.toFixed(4)} of its $${piece.toFixed(2)} limit; another answer (up to $${estimate.toFixed(4)}) would pass it.`;
  return null;
}
/** Models that cannot cost money: a key whose project has no billing (Gemini), or a model the provider itself lists as free. They need no spending limit. */
export const freeModel = (cfg: Pick<AiConfig, "provider" | "model">) => cfg.provider === "gemini" || (cfg.provider === "openrouter" && cfg.model.endsWith(":free"));
/** May this model be used for this answer? Says why not in plain words. */
export function allowed(cfg: Pick<AiConfig, "provider" | "model">, s: RouteSettings, price: Price | null, estimate: number | null, used: number | Spent, afterFree: boolean): string | null {
  const sp: Spent = typeof used === "number" ? { month: used, day: 0, piece: 0 } : used, spent = sp.month;
  if (cfg.provider === "local" || freeModel(cfg)) return null;
  if (s.maxSpendUsd <= 0) return "The spending limit is $0, so no paid model may be used.";
  if (!s.providers.includes(cfg.provider)) return `"${cfg.provider}" is not among the AI providers you approved.`;
  if (afterFree && !s.paidFallback) return "Falling back from a free model to a paid one is switched off.";
  // Your own endpoint ("custom") has no public price: you approved it knowing its cost, and its answers are recorded with the cost left empty.
  if (cfg.provider === "custom") return spent >= s.maxSpendUsd ? `This month's $${s.maxSpendUsd.toFixed(2)} limit is used up ($${spent.toFixed(2)} spent).` : smallerLimit(s, sp, 0);
  if (!price || estimate === null) return `The price of ${cfg.model} is not known, so the limit could not be kept.`;
  if (spent >= s.maxSpendUsd) return `This month's $${s.maxSpendUsd.toFixed(2)} limit is used up ($${spent.toFixed(2)} spent).`;
  if (spent + estimate > s.maxSpendUsd) return `This answer could cost up to $${estimate.toFixed(4)}; with $${spent.toFixed(2)} already used this month it would pass the $${s.maxSpendUsd.toFixed(2)} limit.`;
  return smallerLimit(s, sp, estimate);
}

/** Providers whose prices are on the public list. */
const listed = (c: Pick<AiConfig, "provider">) => c.provider === "anthropic" || c.provider === "openai" || c.provider === "openrouter";
/** The first choice and the fallbacks for a role, each with its key. Choices without a key are left out. */
export async function chainFor(role: string, s: RouteSettings): Promise<AiConfig[]> {
  const base = await getAiConfig(), r = s.routes[role], out: AiConfig[] = [];
  // With no choice made for the role, a free Gemini key answers first and the provider chosen in Settings is what it falls back to.
  if (!r) { const g = await providerConfig("gemini", "", base); if (g?.model) out.push(g); }
  for (const c of [r ? { provider: r.provider, model: r.model } : { provider: "default", model: "" }, ...(r?.fallbacks ?? [])]) {
    const cfg = await providerConfig(c.provider, c.model || (c.provider === "local" ? base?.model ?? "" : ""), base);
    if (cfg && cfg.model && !out.some((x) => x.provider === cfg.provider && x.model === cfg.model)) out.push(cfg);
  }
  return out;
}
/** The model a role starts with: the first one in its chain that the owner's rules allow today. */
export async function routeFor(role: string, s: RouteSettings, brandId?: string): Promise<Routed> {
  const chain = await chainFor(role, s);
  if (!chain.length) throw new AppError("Choose an AI provider in Settings first.", 412, "ai_not_configured");
  const list = chain.some(listed) ? await priceList() : new Map<string, Price>(), spent = brandId ? await spending(brandId) : 0;
  let why = "";
  for (const [i, cfg] of chain.entries()) {
    const price = priceOf(cfg, list), no = allowed(cfg, s, price, price ? 0 : null, spent, chain.slice(0, i).some((c) => c.provider === "local"));
    if (!no) return { ...cfg, role, chain: chain.slice(i) };
    why ||= no;
  }
  throw new AppError(`${why} Raise the limit, approve the provider, or choose a model served by a worker for this job.`, 412, "autopilot_no_budget");
}

/** Free models allow a few answers a minute. A limit that is not the day's is waited out once instead of losing the piece. */
export async function patient<T>(ask: () => Promise<T>, wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))): Promise<T> {
  try { return await ask(); }
  catch (e) {
    const m = (e as Error).message;
    if (!(e instanceof AppError) || e.status !== 429 || /per.?day|today|daily/i.test(m)) throw e;
    await wait(Math.min(65, Number(/retry in (\d+)/i.exec(m)?.[1] ?? 45) + 3) * 1000);
    return ask();
  }
}

export interface Attempt { provider: string; model: string; ok: boolean; why?: string }
/** One answer from a cloud model, with fallback, the limit kept and the cost written down. */
export async function completeRouted(brandId: string, r: Routed, s: RouteSettings, input: { system: string; user: string; maxTokens: number; timeoutMs?: number }, ref?: string): Promise<{ text: string; provider: string; model: string; costUsd: number | null; tried: Attempt[] }> {
  const list = (r.chain.length ? r.chain : [r]).some(listed) ? await priceList() : new Map<string, Price>(), tried: Attempt[] = [], chars = input.system.length + input.user.length;
  for (const cfg of r.chain.length ? r.chain : [r]) {
    if (cfg.provider === "local") { tried.push({ provider: cfg.provider, model: cfg.model, ok: false, why: "A worker's model answers through the job queue, not from here." }); continue; }
    const price = priceOf(cfg, list), est = price ? estimateUsd(price, chars, input.maxTokens) : null;
    const no = allowed(cfg, s, price, est, await spending(brandId, ref), tried.some((t) => t.provider === "local"));
    if (no) { tried.push({ provider: cfg.provider, model: cfg.model, ok: false, why: no }); continue; }
    const t = Date.now();
    try {
      const a = await patient(() => completeDetailed(cfg, input)), counted = a.inputTokens !== null && a.outputTokens !== null;
      const inTok = a.inputTokens ?? Math.ceil(chars / 4), outTok = a.outputTokens ?? Math.ceil(a.text.length / 4), cost = price ? costUsd(price, inTok, outTok) : null;
      await prisma.aiUsage.create({ data: { brandId, role: r.role, provider: cfg.provider, model: cfg.model, inputTokens: inTok, outputTokens: outTok, costUsd: cost, basis: counted ? "provider" : "estimate", ref: ref ?? null, ms: Date.now() - t, fallbackFrom: tried.length ? `${tried[0]!.provider}: ${tried[0]!.model}` : null } });
      tried.push({ provider: cfg.provider, model: cfg.model, ok: true });
      return { text: a.text, provider: cfg.provider, model: cfg.model, costUsd: cost, tried };
    } catch (e) { tried.push({ provider: cfg.provider, model: cfg.model, ok: false, why: (e as Error).message.slice(0, 200) }); }
  }
  throw new AppError(`No model could answer. ${tried.map((t) => `${t.provider} ${t.model}: ${t.why}`).join(" ")}`.slice(0, 600), 502, "ai_all_failed");
}

/** What a job cost: every answer recorded under its reference. */
export async function costOf(brandId: string, ref: string) {
  const rows = await prisma.aiUsage.findMany({ where: { brandId, ref }, orderBy: { createdAt: "asc" } });
  return { answers: rows.length, seconds: +(rows.reduce((n, r) => n + r.ms, 0) / 1000).toFixed(1), costUsd: rows.some((r) => r.costUsd === null) ? null : +rows.reduce((n, r) => n + (r.costUsd ?? 0), 0).toFixed(6), rows };
}
/** For the settings screen: what one typical answer would cost with each choice of a role. */
export async function estimateRoles(s: RouteSettings, roles: string[], chars = 6000, maxTokens = 1200) {
  const list = await priceList(), out: Array<{ role: string; choices: Array<{ provider: string; model: string; estimateUsd: number | null; priceSource: string | null; blocked: string | null }> }> = [];
  for (const role of roles) {
    const chain = await chainFor(role, s);
    out.push({ role, choices: chain.map((cfg, i) => { const p = priceOf(cfg, list), est = p ? estimateUsd(p, chars, maxTokens) : null; return { provider: cfg.provider, model: cfg.model, estimateUsd: est, priceSource: p?.source ?? null, blocked: allowed(cfg, s, p, est, 0, chain.slice(0, i).some((c) => c.provider === "local")) }; }) });
  }
  return out;
}

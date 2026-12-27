/**
 * AI providers. The owner brings any key:
 *   - anthropic:  a Claude API key (sk-ant-…), called through Anthropic's Messages API.
 *   - openrouter: an OpenRouter key (sk-or-…), hundreds of models, open and closed.
 *   - openai:     an OpenAI API key (sk-proj-…). A ChatGPT subscription is not API access.
 *   - gemini:     a Google AI Studio key (AIza… or AQ.…), through Google's OpenAI-compatible address. Its free tier is used
 *                 only after the owner confirmed that the key's project has no billing (see gemini.ts).
 *   - local:      a model server next to a worker (Ollama, llama.cpp, LM Studio). The
 *                 hosted app cannot reach it, so the local worker asks it and sends the text back.
 *   - custom:     any OpenAI-compatible server (Together, Groq, DeepInfra, Featherless, a model
 *                 server of your own, …) at an https address you give, with its key.
 *
 * Whatever model answers, the app only ever uses the text as a draft that a person reviews: no
 * provider is given a tool to publish, message, change settings or spend.
 *
 * A custom address is user-supplied, so every call to it passes the public-address guard (https,
 * public host name, no private network), refuses redirects, times out and caps the answer size.
 */
import { assertPublicHttpsUrl, readLimited } from "@sm/integrations";
import { AppError } from "./connections";

export type AiProvider = "anthropic" | "openrouter" | "openai" | "gemini" | "local" | "custom";
export const AI_PROVIDERS: AiProvider[] = ["anthropic", "openrouter", "openai", "gemini", "local", "custom"];
export interface AiConfig { provider: AiProvider; apiKey: string; baseUrl: string; model: string }
export interface AiModel { id: string; name: string; contextLength: number | null }

const ANTHROPIC = "https://api.anthropic.com/v1";
const OPENROUTER = "https://openrouter.ai/api/v1";
const OPENAI = "https://api.openai.com/v1";
export const GEMINI_CHAT = "https://generativelanguage.googleapis.com/v1beta/openai";
const ANTHROPIC_VERSION = "2023-06-01";
const MAX_ANSWER = 8 * 1024 * 1024; // model lists can be large
const isProvider = (v: unknown): v is AiProvider => typeof v === "string" && (AI_PROVIDERS as string[]).includes(v);

/** Guesses the provider from the key's prefix. Unknown prefixes are "custom" (they need an address). */
export function detectProvider(apiKey: string): AiProvider {
  const k = apiKey.trim();
  if (k.startsWith("sk-ant-")) return "anthropic";
  if (k.startsWith("sk-or-")) return "openrouter";
  if (/^sk-(proj|svcacct)-/.test(k)) return "openai";
  return "custom";
}

/** The address requests go to. Fixed for the two known providers; checked for a custom one. */
export async function resolveBaseUrl(provider: AiProvider, customBase: string | null | undefined): Promise<string> {
  if (provider === "anthropic") return ANTHROPIC;
  if (provider === "openrouter") return OPENROUTER;
  if (provider === "openai") return OPENAI;
  if (provider === "gemini") return GEMINI_CHAT;
  if (provider === "local") return "";
  if (!customBase) throw new AppError("Enter the address of the AI server (for example https://api.together.xyz/v1).", 422, "ai_base_required");
  const url = await assertPublicHttpsUrl(customBase.trim()).catch((e: Error) => {
    throw new AppError(e.message, 422, "ai_base_rejected");
  });
  return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
}

export function normaliseProvider(v: unknown, apiKey?: string | null): AiProvider {
  if (isProvider(v)) return v;
  return apiKey ? detectProvider(apiKey) : "openrouter";
}

async function call<T>(cfg: Pick<AiConfig, "provider" | "apiKey" | "baseUrl">, path: string, init: { method: "GET" | "POST"; json?: unknown; timeoutMs?: number }): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (cfg.provider === "anthropic") {
    headers["x-api-key"] = cfg.apiKey;
    headers["anthropic-version"] = ANTHROPIC_VERSION;
  } else {
    headers.authorization = `Bearer ${cfg.apiKey}`;
    if (cfg.provider === "openrouter") {
      headers["http-referer"] = process.env.PUBLIC_APP_URL ?? "http://localhost:3000";
      headers["x-title"] = "iGerald";
    }
  }
  if (init.json !== undefined) headers["content-type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(`${cfg.baseUrl}${path}`, { method: init.method, headers, body: init.json === undefined ? undefined : JSON.stringify(init.json), redirect: "error", signal: AbortSignal.timeout(init.timeoutMs ?? 60_000) });
  } catch (err) {
    const why = (err as Error).name === "TimeoutError" ? "it did not answer in time" : "it could not be reached";
    throw new AppError(`The AI provider ${why}.`, 502, "ai_unreachable");
  }
  const text = new TextDecoder().decode(await readLimited(res, MAX_ANSWER).catch(() => new Uint8Array()));
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  return { status: res.status, data: data as T };
}

function providerError(status: number, data: unknown): AppError {
  const d = ((Array.isArray(data) ? data[0] : data) ?? {}) as { error?: { message?: string } | string; message?: string };
  const msg = (typeof d.error === "string" ? d.error : d.error?.message) ?? d.message ?? `HTTP ${status}`;
  if (status === 401 || status === 403) return new AppError(`The AI provider refused the key: ${String(msg).slice(0, 200)}`, 422, "ai_key_refused");
  if (status === 404) return new AppError(`The AI provider does not know this model or address: ${String(msg).slice(0, 200)}`, 422, "ai_not_found");
  // The provider's own words say which limit it was (a busy free model, the day's free requests, an empty balance).
  const raw = (typeof d.error === "object" ? (d.error as { metadata?: { raw?: string } }).metadata?.raw : undefined) ?? msg;
  if (status === 429) return new AppError(`The AI provider's limit was reached: ${String(raw).replace(/\s+/g, " ").slice(0, 260)}`, 429, "ai_rate_limited");
  if (status === 402) return new AppError(`The AI provider asks for credit: ${String(msg).slice(0, 200)}`, 402, "ai_no_credit");
  return new AppError(`AI request failed: ${String(msg).slice(0, 200)}`, 502, "ai_error");
}

/** The models this key can use, read from the provider itself. */
export async function listModels(cfg: Pick<AiConfig, "provider" | "apiKey" | "baseUrl">): Promise<AiModel[]> {
  if (cfg.provider === "local") return []; // named by the owner; the worker checks it
  const out: AiModel[] = [];
  if (cfg.provider === "anthropic") {
    let after: string | null = null;
    for (let page = 0; page < 10; page++) {
      const r: { status: number; data: { data?: Array<{ id: string; display_name?: string }>; has_more?: boolean; last_id?: string } } = await call(cfg, `/models?limit=1000${after ? `&after_id=${encodeURIComponent(after)}` : ""}`, { method: "GET", timeoutMs: 20_000 });
      if (r.status !== 200) throw providerError(r.status, r.data);
      for (const m of r.data?.data ?? []) out.push({ id: m.id, name: m.display_name ?? m.id, contextLength: null });
      if (!r.data?.has_more || !r.data.last_id) break;
      after = r.data.last_id;
    }
  } else {
    const r = await call<{ data?: Array<{ id: string; name?: string; context_length?: number }> }>(cfg, "/models", { method: "GET", timeoutMs: 20_000 });
    if (r.status !== 200) throw providerError(r.status, r.data);
    for (const m of r.data?.data ?? []) if (m?.id) out.push({ id: String(m.id), name: String(m.name ?? m.id), contextLength: typeof m.context_length === "number" ? m.context_length : null });
  }
  return out;
}

/** Room for thinking on top of the answer: newer Claude models think on every request, inside max_tokens. */
const CLAUDE_THINKING_ROOM = 4096;
/** The answer text of a Claude reply; thinking blocks are skipped. */
function claudeText(data: { content?: Array<{ type: string; text?: string }> } | undefined): string {
  return (data?.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("").trim();
}

/** True when a provider refused the request because of the `temperature` setting (some newer models no longer accept it). */
function rejectsTemperature(data: unknown): boolean {
  return /temperature/i.test(JSON.stringify(data ?? ""));
}

/** One chat turn: a system instruction and a user message, text back. */
export interface Completion { text: string; inputTokens: number | null; outputTokens: number | null }
type Usage = { usage?: { input_tokens?: number; output_tokens?: number; prompt_tokens?: number; completion_tokens?: number } };
const used = (d: unknown) => { const u = (d as Usage | null)?.usage; return { inputTokens: u?.input_tokens ?? u?.prompt_tokens ?? null, outputTokens: u?.output_tokens ?? u?.completion_tokens ?? null }; };
/** The answer only. */
export async function complete(cfg: AiConfig, input: { system: string; user: string; maxTokens?: number; temperature?: number; timeoutMs?: number }): Promise<string> { return (await completeDetailed(cfg, input)).text; }
/** The answer and the tokens the provider says it counted (null when it does not say). */
export async function completeDetailed(cfg: AiConfig, input: { system: string; user: string; maxTokens?: number; temperature?: number; timeoutMs?: number }): Promise<Completion> {
  if (!cfg.model) throw new AppError("Choose a model in Settings → AI.", 412, "ai_model_missing");
  if (cfg.provider === "local") throw new AppError("A worker's model answers through the job queue and only writes video plans and campaigns for now. Choose another provider for this.", 412, "ai_local_only");
  const maxTokens = input.maxTokens ?? 800;
  if (cfg.provider === "anthropic") {
    // Newer Claude models refuse `temperature`; send it only when a caller asks for one, and drop it if refused.
    // Claude Opus 5.5 always thinks first, and max_tokens caps thinking plus the answer together, so the
    // cap leaves room for the thinking on top of the answer. Only tokens actually used are billed.
    const body = { model: cfg.model, max_tokens: maxTokens + CLAUDE_THINKING_ROOM, system: input.system, messages: [{ role: "user", content: input.user }], ...(input.temperature !== undefined ? { temperature: input.temperature } : {}) };
    let r = await call<{ content?: Array<{ type: string; text?: string }>; stop_reason?: string }>(cfg, "/messages", { method: "POST", json: body, timeoutMs: input.timeoutMs });
    if (r.status === 400 && "temperature" in body && rejectsTemperature(r.data)) {
      delete (body as Record<string, unknown>).temperature;
      r = await call<{ content?: Array<{ type: string; text?: string }>; stop_reason?: string }>(cfg, "/messages", { method: "POST", json: body, timeoutMs: input.timeoutMs });
    }
    if (r.status !== 200) throw providerError(r.status, r.data);
    let text = claudeText(r.data);
    if (!text && r.data?.stop_reason === "max_tokens") {
      // Thinking used the whole allowance: one more try with a larger cap.
      (body as Record<string, unknown>).max_tokens = Math.max(body.max_tokens * 4, 16_000);
      r = await call<{ content?: Array<{ type: string; text?: string }>; stop_reason?: string }>(cfg, "/messages", { method: "POST", json: body, timeoutMs: input.timeoutMs });
      if (r.status !== 200) throw providerError(r.status, r.data);
      text = claudeText(r.data);
    }
    if (!text) throw new AppError(r.data?.stop_reason === "max_tokens" ? "The model spent its whole token allowance thinking and wrote no answer. Try again, or pick a lighter model." : `The model returned no text${r.data?.stop_reason ? ` (stopped: ${r.data.stop_reason})` : ""}.`, 502, "ai_empty");
    return { text, ...used(r.data) };
  }
  const oBody: Record<string, unknown> = { model: cfg.model, messages: [{ role: "system", content: input.system }, { role: "user", content: input.user }], temperature: input.temperature ?? 0.7, ...(cfg.provider === "openai" ? { max_completion_tokens: maxTokens + 4096 } : { max_tokens: maxTokens }) }; // OpenAI counts thinking inside its limit
  let r = await call<{ choices?: Array<{ message?: { content?: string } }> }>(cfg, "/chat/completions", { method: "POST", json: oBody, timeoutMs: input.timeoutMs });
  if (r.status === 400 && rejectsTemperature(r.data)) {
    delete oBody.temperature;
    r = await call<{ choices?: Array<{ message?: { content?: string } }> }>(cfg, "/chat/completions", { method: "POST", json: oBody, timeoutMs: input.timeoutMs });
  }
  if (r.status !== 200) throw providerError(r.status, r.data);
  const text = r.data?.choices?.[0]?.message?.content?.trim();
  if (!text) throw new AppError("The model returned no text.", 502, "ai_empty");
  return { text, ...used(r.data) };
}

export interface ResearchSource { title: string; url: string }
export interface ResearchResult { text: string; sources: ResearchSource[]; webSearches: number; inputTokens: number; outputTokens: number; webSearchAvailable: boolean; stopReason?: string | null }

/**
 * A research turn: the model may search the web, then answers. Claude uses Anthropic's web search
 * tool; OpenRouter uses its web plugin. A custom server has no search, so it answers only from
 * what the request itself carries (YouTube results, the account's own posts).
 */
export async function research(cfg: AiConfig, input: { system: string; user: string; maxSearches?: number; maxTokens?: number }): Promise<ResearchResult> {
  if (!cfg.model) throw new AppError("Choose a model in Settings → AI.", 412, "ai_model_missing");
  if (cfg.provider === "local") throw new AppError("The local model cannot search the web. Choose another provider for research.", 412, "ai_local_only");
  const maxSearches = Math.max(0, Math.min(input.maxSearches ?? 8, 20));
  const maxTokens = input.maxTokens ?? 8000;
  const sources = new Map<string, ResearchSource>();
  const addSource = (url?: string, title?: string) => {
    if (!url || !/^https?:\/\//.test(url) || sources.has(url)) return;
    sources.set(url, { url, title: (title || url).slice(0, 200) });
  };

  if (cfg.provider === "anthropic") {
    type Block = { type: string; text?: string; content?: unknown; citations?: Array<{ url?: string; title?: string }> };
    const messages: Array<{ role: string; content: unknown }> = [{ role: "user", content: input.user }];
    let text = "";
    let searches = 0;
    let inTok = 0;
    let outTok = 0;
    let stopReason: string | null = null;
    for (let turn = 0; turn < 4; turn++) {
      const r = await call<{ content?: Block[]; stop_reason?: string; usage?: { input_tokens?: number; output_tokens?: number; server_tool_use?: { web_search_requests?: number } } }>(cfg, "/messages", {
        method: "POST",
        timeoutMs: 240_000,
        json: { model: cfg.model, max_tokens: maxTokens + CLAUDE_THINKING_ROOM, system: input.system, messages, ...(maxSearches ? { tools: [{ type: "web_search_20250305", name: "web_search", max_uses: maxSearches }] } : {}) },
      });
      if (r.status !== 200) throw providerError(r.status, r.data);
      const blocks = r.data?.content ?? [];
      inTok += r.data?.usage?.input_tokens ?? 0;
      outTok += r.data?.usage?.output_tokens ?? 0;
      searches += r.data?.usage?.server_tool_use?.web_search_requests ?? 0;
      for (const b of blocks) {
        if (b.type === "text") {
          text += b.text ?? "";
          for (const c of b.citations ?? []) addSource(c.url, c.title);
        }
        if (b.type === "web_search_tool_result" && Array.isArray(b.content)) for (const res of b.content as Array<{ url?: string; title?: string }>) addSource(res.url, res.title);
      }
      stopReason = r.data?.stop_reason ?? null;
      // A long search can pause the turn; sending the partial answer back lets it finish.
      if (r.data?.stop_reason !== "pause_turn") break;
      messages.push({ role: "assistant", content: blocks });
    }
    if (!text.trim()) throw new AppError(stopReason === "max_tokens" ? "The model spent its whole token allowance thinking and searching and wrote no answer." : "The model returned no text.", 502, "ai_empty");
    return { text, sources: [...sources.values()], webSearches: searches, inputTokens: inTok, outputTokens: outTok, webSearchAvailable: maxSearches > 0, stopReason };
  }

  const web = cfg.provider === "openrouter" && maxSearches > 0;
  type ResearchReply = { choices?: Array<{ message?: { content?: string; annotations?: Array<{ type?: string; url_citation?: { url?: string; title?: string } }> } }>; usage?: { prompt_tokens?: number; completion_tokens?: number } };
  const rBody: Record<string, unknown> = { model: cfg.model, ...(cfg.provider === "openai" ? { max_completion_tokens: maxTokens + 4096 } : { max_tokens: maxTokens }), temperature: 0.6, messages: [{ role: "system", content: input.system }, { role: "user", content: input.user }], ...(web ? { plugins: [{ id: "web", max_results: maxSearches }] } : {}) };
  let r = await call<ResearchReply>(cfg, "/chat/completions", { method: "POST", timeoutMs: 240_000, json: rBody });
  if (r.status === 400 && rejectsTemperature(r.data)) {
    delete rBody.temperature;
    r = await call<ResearchReply>(cfg, "/chat/completions", { method: "POST", timeoutMs: 240_000, json: rBody });
  }
  if (r.status !== 200) throw providerError(r.status, r.data);
  const msg = r.data?.choices?.[0]?.message;
  const text = msg?.content?.trim() ?? "";
  if (!text) throw new AppError("The model returned no text.", 502, "ai_empty");
  for (const a of msg?.annotations ?? []) if (a.type === "url_citation") addSource(a.url_citation?.url, a.url_citation?.title);
  return { text, sources: [...sources.values()], webSearches: web ? 1 : 0, inputTokens: r.data?.usage?.prompt_tokens ?? 0, outputTokens: r.data?.usage?.completion_tokens ?? 0, webSearchAvailable: web };
}

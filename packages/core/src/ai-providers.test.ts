/** AI providers with a stubbed transport: request shapes, key handling, refused addresses. Not proof that any provider accepts them. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { netResolver } from "@sm/integrations";
import { complete, detectProvider, listModels, resolveBaseUrl } from "./ai-providers";

type Call = { url: string; headers: Record<string, string>; body: any; redirect?: string };
let calls: Call[] = [];
const serve = (fn: (c: Call) => { status?: number; body: unknown }) =>
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    const c: Call = { url: String(url), headers: init.headers as Record<string, string>, body: init.body ? JSON.parse(String(init.body)) : null, redirect: init.redirect };
    calls.push(c);
    const r = fn(c);
    return new Response(JSON.stringify(r.body), { status: r.status ?? 200 });
  }));
beforeEach(() => {
  calls = [];
  vi.spyOn(netResolver, "lookup").mockImplementation(async (h: string) => (h === "inside.example" ? [{ address: "10.1.1.1", family: 4 }] : [{ address: "93.184.216.34", family: 4 }]) as never);
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("AI providers", () => {
  it("recognises the key type", () => {
    expect(detectProvider("sk-ant-api03-x")).toBe("anthropic");
    expect(detectProvider(" sk-or-v1-x")).toBe("openrouter");
    expect(detectProvider("tgp_v1_x")).toBe("custom");
  });

  it("fixes the address for Claude and OpenRouter, and checks a custom one", async () => {
    expect(await resolveBaseUrl("anthropic", "https://evil.example")).toBe("https://api.anthropic.com/v1");
    expect(await resolveBaseUrl("openrouter", null)).toBe("https://openrouter.ai/api/v1");
    expect(await resolveBaseUrl("custom", "https://api.together.xyz/v1/")).toBe("https://api.together.xyz/v1");
    for (const bad of ["http://api.example.com/v1", "https://inside.example/v1", "https://127.0.0.1/v1", "https://localhost:11434", ""]) await expect(resolveBaseUrl("custom", bad), bad).rejects.toThrow();
  });

  it("Claude: lists models with the key in x-api-key and pages through", async () => {
    serve((c) => (c.url.includes("after_id") ? { body: { data: [{ id: "claude-haiku-5-5", display_name: "Claude Haiku 5.5" }], has_more: false } } : { body: { data: [{ id: "claude-opus-5-5", display_name: "Claude Opus 5.5" }], has_more: true, last_id: "claude-opus-5-5" } }));
    const m = await listModels({ provider: "anthropic", apiKey: "sk-ant-1", baseUrl: "https://api.anthropic.com/v1" });
    expect(m.map((x) => x.id)).toEqual(["claude-opus-5-5", "claude-haiku-5-5"]);
    expect(calls[0]!.headers["x-api-key"]).toBe("sk-ant-1");
    expect(calls[0]!.headers.authorization).toBeUndefined();
    expect(calls[0]!.headers["anthropic-version"]).toBeTruthy();
  });

  it("Claude: sends the Messages format and reads the text blocks", async () => {
    serve(() => ({ body: { content: [{ type: "text", text: "Ciao " }, { type: "text", text: "mondo" }] } }));
    const t = await complete({ provider: "anthropic", apiKey: "sk-ant-1", baseUrl: "https://api.anthropic.com/v1", model: "claude-opus-5-5" }, { system: "S", user: "U", maxTokens: 50 });
    expect(t).toBe("Ciao mondo");
    expect(calls[0]!.url).toBe("https://api.anthropic.com/v1/messages");
    expect(calls[0]!.body).toMatchObject({ model: "claude-opus-5-5", system: "S", max_tokens: 50 + 4096, messages: [{ role: "user", content: "U" }] });
  });

  it("OpenAI-compatible servers (OpenRouter or custom): bearer key, chat format, model list with context length", async () => {
    serve((c) => (c.url.endsWith("/models") ? { body: { data: [{ id: "cognitivecomputations/dolphin-mistral-24b", name: "Dolphin", context_length: 32768 }] } } : { body: { choices: [{ message: { content: " ok " } }] } }));
    const cfg = { provider: "custom" as const, apiKey: "k", baseUrl: "https://api.together.xyz/v1", model: "x" };
    expect((await listModels(cfg))[0]).toEqual({ id: "cognitivecomputations/dolphin-mistral-24b", name: "Dolphin", contextLength: 32768 });
    expect(await complete(cfg, { system: "S", user: "U" })).toBe("ok");
    expect(calls[1]!.headers.authorization).toBe("Bearer k");
    expect(calls[1]!.body.messages[0]).toEqual({ role: "system", content: "S" });
    expect(calls.every((c) => c.redirect === "error")).toBe(true);
  });

  it("OpenAI: its own address, bearer key, the newer token field; a local model is never called from the server", async () => {
    expect(detectProvider("sk-proj-abc")).toBe("openai"); expect(detectProvider("sk-svcacct-abc")).toBe("openai");
    expect(await resolveBaseUrl("openai", "https://evil.example")).toBe("https://api.openai.com/v1");
    serve(() => ({ body: { choices: [{ message: { content: "ciao" } }] } }));
    expect(await complete({ provider: "openai", apiKey: "sk-proj-abc", baseUrl: "https://api.openai.com/v1", model: "gpt-test" }, { system: "s", user: "u", maxTokens: 50 })).toBe("ciao");
    expect(calls[0]!.url).toBe("https://api.openai.com/v1/chat/completions");
    expect(calls[0]!.headers.authorization).toBe("Bearer sk-proj-abc");
    expect(calls[0]!.body.max_completion_tokens).toBeGreaterThanOrEqual(50); expect(calls[0]!.body.max_tokens).toBeUndefined();
    calls = [];
    await expect(complete({ provider: "local", apiKey: "", baseUrl: "", model: "m" }, { system: "s", user: "u" })).rejects.toThrow(/own computer/);
    expect(await listModels({ provider: "local", apiKey: "", baseUrl: "" })).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it("turns provider failures into plain messages and never echoes the key", async () => {
    serve(() => ({ status: 401, body: { error: { message: "invalid x-api-key" } } }));
    const p = listModels({ provider: "anthropic", apiKey: "sk-ant-SECRET", baseUrl: "https://api.anthropic.com/v1" });
    await expect(p).rejects.toMatchObject({ code: "ai_key_refused" });
    await expect(p).rejects.not.toThrow(/SECRET/);
    serve(() => ({ status: 429, body: {} }));
    await expect(complete({ provider: "openrouter", apiKey: "k", baseUrl: "https://openrouter.ai/api/v1", model: "m" }, { system: "s", user: "u" })).rejects.toMatchObject({ code: "ai_rate_limited" });
    await expect(complete({ provider: "openrouter", apiKey: "k", baseUrl: "https://openrouter.ai/api/v1", model: "" }, { system: "s", user: "u" })).rejects.toMatchObject({ code: "ai_model_missing" });
  });
  it("Claude: sends no temperature by default (newer models refuse it)", async () => {
    serve((c) => ("temperature" in c.body ? { status: 400, body: { type: "error", error: { type: "invalid_request_error", message: "`temperature` is deprecated for this model." } } } : { body: { content: [{ type: "text", text: "ok" }] } }));
    expect(await complete({ provider: "anthropic", apiKey: "sk-ant-1", baseUrl: "https://api.anthropic.com/v1", model: "claude-opus-5-5" }, { system: "s", user: "u" })).toBe("ok");
    expect(calls).toHaveLength(1);
    expect(calls[0]!.body.temperature).toBeUndefined();
  });

  it("Claude: a temperature asked for but refused is dropped and the call retried once", async () => {
    serve((c) => ("temperature" in c.body ? { status: 400, body: { type: "error", error: { type: "invalid_request_error", message: "`temperature` is deprecated for this model." } } } : { body: { content: [{ type: "text", text: "ok" }] } }));
    expect(await complete({ provider: "anthropic", apiKey: "sk-ant-1", baseUrl: "https://api.anthropic.com/v1", model: "claude-opus-5-5" }, { system: "s", user: "u", temperature: 0.3 })).toBe("ok");
    expect(calls).toHaveLength(2);
    expect(calls[0]!.body.temperature).toBe(0.3);
    expect(calls[1]!.body.temperature).toBeUndefined();
  });

  it("OpenAI-style: a refused temperature is dropped once; other 400s are not retried", async () => {
    serve((c) => ("temperature" in c.body ? { status: 400, body: { error: { message: "Unsupported parameter: 'temperature'" } } } : { body: { choices: [{ message: { content: "ok" } }] } }));
    expect(await complete({ provider: "openrouter", apiKey: "sk-or-1", baseUrl: "https://openrouter.ai/api/v1", model: "x/y" }, { system: "s", user: "u" })).toBe("ok");
    expect(calls).toHaveLength(2);
    calls = [];
    serve(() => ({ status: 400, body: { error: { message: "bad model" } } }));
    await expect(complete({ provider: "openrouter", apiKey: "sk-or-1", baseUrl: "https://openrouter.ai/api/v1", model: "x/y" }, { system: "s", user: "u" })).rejects.toThrow();
    expect(calls).toHaveLength(1);
  });
  it("Claude: leaves room for thinking, and retries once with a larger cap when thinking used it all", async () => {
    let n = 0;
    serve((c) => { n++; return n === 1 ? { body: { content: [{ type: "thinking", thinking: "…" }], stop_reason: "max_tokens" } } : { body: { content: [{ type: "thinking", thinking: "…" }, { type: "text", text: "It works." }], stop_reason: "end_turn" } }; });
    expect(await complete({ provider: "anthropic", apiKey: "sk-ant-1", baseUrl: "https://api.anthropic.com/v1", model: "claude-opus-5-5" }, { system: "s", user: "u", maxTokens: 60 })).toBe("It works.");
    expect(calls).toHaveLength(2);
    expect(calls[0]!.body.max_tokens).toBe(60 + 4096);
    expect(calls[1]!.body.max_tokens).toBeGreaterThanOrEqual(16_000);
  });

  it("Claude: thinking blocks are not taken as the answer, and an empty answer says why", async () => {
    serve(() => ({ body: { content: [{ type: "thinking", thinking: "…" }], stop_reason: "max_tokens" } }));
    await expect(complete({ provider: "anthropic", apiKey: "sk-ant-1", baseUrl: "https://api.anthropic.com/v1", model: "claude-opus-5-5" }, { system: "s", user: "u" })).rejects.toThrow(/thinking/);
    expect(calls).toHaveLength(2);
  });
});

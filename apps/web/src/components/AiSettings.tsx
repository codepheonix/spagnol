"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./api";

export type Provider = "anthropic" | "openrouter" | "openai" | "local" | "custom";
interface Model { id: string; name: string; contextLength: number | null }
const LABEL: Record<Provider, string> = { anthropic: "Claude (Anthropic)", openrouter: "OpenRouter", openai: "OpenAI", local: "A model served by a worker (no charge per answer)", custom: "Other OpenAI-compatible server" };
const guess = (key: string): Provider | null => (key.startsWith("sk-ant-") ? "anthropic" : key.startsWith("sk-or-") ? "openrouter" : /^sk-(proj|svcacct)-/.test(key) ? "openai" : key ? "custom" : null);

/** AI provider, key and model. The key is write-only; models are listed by the provider itself. */
export function AiSettings({ current }: { current: { configured: boolean; provider: Provider | null; baseUrl: string; model: string } }) {
  const router = useRouter();
  const [provider, setProvider] = useState<Provider>(current.provider ?? "openrouter");
  const [key, setKey] = useState("");
  const [baseUrl, setBaseUrl] = useState(current.baseUrl);
  const [model, setModel] = useState(current.model);
  const [models, setModels] = useState<Model[] | null>(null);
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const local = provider === "local";
  const run = async (what: string, fn: () => Promise<void>) => {
    setBusy(what); setErr(null); setMsg(null);
    try { await fn(); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  };
  const onKey = (v: string) => { setKey(v); const g = guess(v.trim()); if (g) setProvider(g); };
  const loadModels = () => run("models", async () => {
    const r = await api<{ provider: Provider; models: Model[] }>("/api/settings/ai/models", { method: "POST", json: { apiKey: key.trim() || undefined, provider, baseUrl: provider === "custom" ? baseUrl.trim() : undefined } });
    setModels(r.models);
    setMsg(r.models.length ? `${r.models.length} models available with this key.` : "The provider listed no models. Type the model id by hand.");
  });
  const save = () => run("save", async () => {
    await api("/api/settings", { method: "POST", json: { aiApiKey: local ? undefined : key.trim() || undefined, aiProvider: provider, aiBaseUrl: provider === "custom" ? baseUrl.trim() : "", aiModel: model.trim() } });
    setKey(""); setMsg(local ? "Saved. AI Video Studio now writes with a worker's own model." : "Saved. Use Test to check the model answers."); router.refresh();
  });
  const test = () => run("test", async () => {
    const r = await api<{ reply: string; ms: number; model: string }>("/api/settings/ai/test", { method: "POST", json: { model: model.trim() || undefined } });
    setMsg(`${r.model} answered in ${(r.ms / 1000).toFixed(1)} s: “${r.reply}”.${model.trim() && model.trim() !== current.model ? " Press Save to keep this model." : ""}`);
  });
  const remove = () => { if (window.confirm("Remove the AI key? AI drafts stop until a new key is saved.")) void run("remove", async () => { await api("/api/settings", { method: "POST", json: { aiApiKey: "" } }); setModels(null); setModel(""); router.refresh(); }); };
  const shown = useMemo(() => (models ?? []).filter((m) => !filter || `${m.id} ${m.name}`.toLowerCase().includes(filter.toLowerCase())).slice(0, 400), [models, filter]);
  const keyHint = provider === "anthropic" ? "sk-ant-…" : provider === "openrouter" ? "sk-or-…" : "the server's API key";

  return (
    <div className="card">
      <h3 style={{ marginTop: 0 }}>AI drafts</h3>
      <p className="small muted">
        Status: {current.configured ? <span className="badge ok">{current.provider ? LABEL[current.provider] : "configured"}</span> : <span className="badge">not set</span>}
        {current.configured && <> · model: <b>{current.model || "none chosen yet"}</b></>}. The key is stored encrypted and never shown again. Whatever model you pick only writes drafts that you review; it cannot publish, message anyone or spend money.
      </p>

      <label htmlFor="ai-provider">Provider</label>
      <select id="ai-provider" value={provider} onChange={(e) => { setProvider(e.target.value as Provider); setModels(null); }}>
        {(Object.keys(LABEL) as Provider[]).map((p) => <option key={p} value={p}>{LABEL[p]}</option>)}
      </select>
      {provider === "custom" && (
        <>
          <label htmlFor="ai-base">Server address</label>
          <input id="ai-base" type="url" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://api.example.com/v1" spellCheck={false} />
          <p className="small muted">Any service that speaks the OpenAI chat format (Together, Groq, DeepInfra, Featherless, a model server of your own…). It must be an https address on the public internet.</p>
        </>
      )}

      {provider === "openai" && <p className="small muted">This needs an API key with its own credit from platform.openai.com. A ChatGPT subscription does not include it.</p>}
      {local ? <p className="small">Start the model on the worker's machine, then start the <a href="/computer">iGerald worker</a> with <code>IGERALD_LLM_URL</code> set to its address, for example <code>http://127.0.0.1:11434/v1</code>. It costs nothing and your briefs stay on that computer. It writes the scripts in AI Video Studio; research and post drafts still need one of the online providers.</p> : <>
      <label htmlFor="ai-key">API key</label>
      <input id="ai-key" type="password" value={key} onChange={(e) => onKey(e.target.value)} autoComplete="off" spellCheck={false} placeholder={current.configured ? "•••••• (leave empty to keep the saved key)" : keyHint} />

      <div className="row" style={{ marginTop: 10 }}>
        <button disabled={busy !== null || (!key.trim() && !current.configured)} onClick={loadModels}>{busy === "models" ? "Asking the provider…" : "Show available models"}</button>
      </div></>}

      <label htmlFor="ai-model">Model</label>
      {models && models.length > 0 ? (
        <>
          <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter models (e.g. claude, llama, uncensored)" aria-label="Filter models" />
          <select id="ai-model" size={8} value={model} onChange={(e) => setModel(e.target.value)} style={{ marginTop: 6 }}>
            {shown.map((m) => <option key={m.id} value={m.id}>{m.name === m.id ? m.id : `${m.name} — ${m.id}`}{m.contextLength ? ` (${Math.round(m.contextLength / 1000)}k)` : ""}</option>)}
          </select>
          <p className="small muted">{shown.length < (models?.length ?? 0) ? `Showing ${shown.length} of ${models.length}. ` : ""}Or type an id below.</p>
        </>
      ) : null}
      <input id={models && models.length ? "ai-model-text" : "ai-model"} type="text" value={model} onChange={(e) => setModel(e.target.value)} placeholder={local ? "Name of the model, as the worker's model server lists it" : "Choose from the list, or type the model id"} spellCheck={false} aria-label="Model id" />

      <div className="row" style={{ marginTop: 10 }}>
        <button className="primary" disabled={busy !== null || !model.trim() || (!local && !key.trim() && !current.configured)} onClick={save}>{busy === "save" ? "Checking the key…" : "Save"}</button>
        {!local && <button disabled={busy !== null || !current.configured || current.provider === "local"} onClick={test}>{busy === "test" ? "Testing…" : "Test"}</button>}
        {current.configured && <button className="danger" disabled={busy !== null} onClick={remove}>Remove key</button>}
      </div>
      {msg && <div className="msg ok" role="status">{msg}</div>}
      {err && <div className="msg err" role="alert">{err}</div>}
    </div>
  );
}

"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./api";

export interface GenStatus { limitUsd: number; usedUsd: number; providers: Array<{ id: string; label: string; site: string; hasKey: boolean; enabled: boolean }> }
export interface GenView { id: string; provider: string; model: string; prompt: string; seconds: number; estimateUsd: number; costUsd: number | null; status: string; error: string | null; createdAt: string }
interface GenModel { id: string; name: string; seconds: [number, number]; resolutions: string[] }

/** Paid AI video: keys, switches and the monthly limit. Everything starts off, at $0. */
export function GeneratorSettings() {
  const [s, setS] = useState<GenStatus | null>(null), [keys, setKeys] = useState<Record<string, string>>({}), [limit, setLimit] = useState("");
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState<string | null>(null), [err, setErr] = useState<string | null>(null);
  useEffect(() => { void api<GenStatus>("/api/settings/generators").then((r) => { setS(r); setLimit(String(r.limitUsd)); }).catch((e: Error) => setErr(e.message)); }, []);
  const save = async (json: object, done: string) => { setBusy(true); setErr(null); setMsg(null); try { setS(await api<GenStatus>("/api/settings/generators", { method: "POST", json })); setMsg(done); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  return (
    <div className="card" id="ai-video">
      <h3 style={{ marginTop: 0 }}>AI video clips (paid services)</h3>
      <p className="small muted">All of these cost money, so they start switched off with a limit of $0. You see the price of each clip and approve it before it is made.</p>
      {s && <>
        <label htmlFor="gen-limit">Most I will spend in a month (US dollars)</label>
        <div className="row" style={{ gap: 8 }}><input id="gen-limit" type="number" min={0} max={1000} step="1" value={limit} onChange={(e) => setLimit(e.target.value)} style={{ maxWidth: 140 }} /><button disabled={busy || limit === "" || Number(limit) === s.limitUsd} onClick={() => void save({ limitUsd: Number(limit) }, "Limit saved.")}>Save limit</button></div>
        <p className="small muted">Approved this month: ${s.usedUsd.toFixed(2)} of ${s.limitUsd.toFixed(2)}.</p>
        {s.providers.map((p) => (
          <div key={p.id} style={{ borderTop: "1px solid var(--line, #333)", padding: "12px 0" }}>
            <div className="row" style={{ justifyContent: "space-between" }}><b>{p.label}</b><span className={`badge ${p.enabled ? "ok" : ""}`}>{p.enabled ? "on" : p.hasKey ? "off, key saved" : "off"}</span></div>
            <label htmlFor={`gen-${p.id}`} className="small">API key from <a href={p.site} target="_blank" rel="noreferrer">{p.site.replace("https://", "")}</a>{p.id === "higgsfield" ? " (key ID, a colon, then the secret)" : ""}</label>
            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              <input id={`gen-${p.id}`} type="password" autoComplete="off" spellCheck={false} value={keys[p.id] ?? ""} onChange={(e) => setKeys({ ...keys, [p.id]: e.target.value })} placeholder={p.hasKey ? "•••••• (leave empty to keep)" : ""} style={{ flex: "1 1 220px" }} />
              <button disabled={busy || !keys[p.id]?.trim()} onClick={() => void save({ provider: p.id, key: keys[p.id]!.trim() }, `${p.label} key saved.`).then(() => setKeys((k) => ({ ...k, [p.id]: "" })))}>Save key</button>
              <button disabled={busy || (!p.hasKey && !p.enabled)} onClick={() => void save({ provider: p.id, enabled: !p.enabled }, `${p.label} is ${p.enabled ? "off" : "on"}.`)}>{p.enabled ? "Turn off" : "Turn on"}</button>
            </div>
          </div>
        ))}
      </>}
      {msg && <div className="msg ok" role="status">{msg}</div>}
      {err && <div className="msg err" role="alert">{err}</div>}
    </div>
  );
}

const STATE: Record<string, string> = { estimated: "Price shown, not bought", approved: "Starting", submitting: "Starting", generating: "Being made", done: "Ready", failed: "Failed", uncertain: "Check with the provider" };

/** One AI clip: describe it, see the price, approve it. */
export function MakeClip({ brandId, status, recent }: { brandId: string; status: GenStatus; recent: GenView[] }) {
  const router = useRouter(), on = status.providers.filter((p) => p.enabled && p.hasKey);
  const [provider, setProvider] = useState(on[0]?.id ?? ""), [models, setModels] = useState<GenModel[]>([]), [model, setModel] = useState(""), [res, setRes] = useState(""), [seconds, setSeconds] = useState(4), [prompt, setPrompt] = useState("");
  const [offer, setOffer] = useState<{ id: string; estimateUsd: number; priceSource: string } | null>(null), [busy, setBusy] = useState<string | null>(null), [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (!provider) return; let live = true; void api<{ models: GenModel[] }>(`/api/generations?provider=${provider}`).then((r) => { if (!live) return; setModels(r.models); const m = r.models[0]; setModel(m?.id ?? ""); setRes(m?.resolutions[0] ?? ""); setSeconds(m ? Math.max(4, m.seconds[0]) : 4); }).catch((e: Error) => live && setErr(e.message)); return () => { live = false; }; }, [provider]);
  const m = models.find((x) => x.id === model), go = async (what: string, fn: () => Promise<void>) => { setBusy(what); setErr(null); try { await fn(); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); } };
  const changed = <T,>(f: (v: T) => void) => (v: T) => { f(v); setOffer(null); };
  return (
    <div className="card" style={{ marginTop: 16 }}>
      <h2 style={{ marginTop: 0 }}>Make a clip with AI</h2>
      {!on.length ? <p className="muted">No AI video service is on. They are paid, so you turn them on yourself in <a href="/settings#ai-video">Settings</a>. Your own clips and free stock need none of them.</p> : <>
        <label htmlFor="mk-provider">Service</label><select id="mk-provider" value={provider} onChange={(e) => changed(setProvider)(e.target.value)}>{on.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
        <label htmlFor="mk-model" style={{ marginTop: 10 }}>Model</label><select id="mk-model" value={model} onChange={(e) => { const n = models.find((x) => x.id === e.target.value)!; changed(setModel)(n.id); setRes(n.resolutions[0] ?? ""); setSeconds((s) => Math.min(n.seconds[1], Math.max(n.seconds[0], s))); }}>{models.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <div className="row" style={{ gap: 12, marginTop: 10 }}>
          <div><label htmlFor="mk-res">Size</label><select id="mk-res" value={res} onChange={(e) => changed(setRes)(e.target.value)}>{(m?.resolutions ?? []).map((r) => <option key={r}>{r}</option>)}</select></div>
          <div><label htmlFor="mk-sec">Seconds</label><input id="mk-sec" type="number" min={Math.max(2, m?.seconds[0] ?? 2)} max={Math.min(15, m?.seconds[1] ?? 15)} value={seconds} onChange={(e) => changed(setSeconds)(Number(e.target.value))} /></div>
        </div>
        <label htmlFor="mk-prompt" style={{ marginTop: 10 }}>What should the clip show?</label><textarea id="mk-prompt" rows={3} value={prompt} onChange={(e) => changed(setPrompt)(e.target.value)} />
        {offer ? <div className="msg" role="status">This clip costs up to <b>${offer.estimateUsd.toFixed(2)}</b> ({offer.priceSource}). <button className="primary" disabled={Boolean(busy)} onClick={() => void go("buy", async () => { await api(`/api/generations/${offer.id}`, { method: "POST", json: { confirmedUsd: offer.estimateUsd } }); setOffer(null); setPrompt(""); router.refresh(); })}>{busy === "buy" ? "Starting…" : `Spend $${offer.estimateUsd.toFixed(2)} and make it`}</button> <button disabled={Boolean(busy)} onClick={() => setOffer(null)}>Not now</button></div>
          : <button style={{ marginTop: 10 }} disabled={Boolean(busy) || !model || prompt.trim().length < 10} onClick={() => void go("price", async () => setOffer((await api<{ generation: { id: string; estimateUsd: number; priceSource: string } }>("/api/generations", { method: "POST", json: { brandId, provider, model, prompt: prompt.trim(), seconds, resolution: res } })).generation))}>{busy === "price" ? "Asking the price…" : "Show the price"}</button>}
      </>}
      {err && <div className="msg err" role="alert">{err}</div>}
      {recent.length > 0 && <ul className="small" style={{ paddingLeft: 18 }}>{recent.map((g) => <li key={g.id}><b>{STATE[g.status] ?? g.status}</b>, {g.seconds} s, {g.costUsd !== null ? `cost $${g.costUsd.toFixed(2)}` : `price $${g.estimateUsd.toFixed(2)}`}: {g.prompt.slice(0, 120)}{g.error ? ` (${g.error})` : ""}</li>)}</ul>}
    </div>
  );
}

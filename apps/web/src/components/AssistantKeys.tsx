"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./api";
import { CopyButton } from "./CopyButton";

export interface KeyView { id: string; name: string; hint: string; scopes: string[]; live: boolean; connected: boolean; spendLimitUsd: number; expiresAt: string | null; revokedAt: string | null; lastUsedAt: string | null; createdAt: string }
interface Call { id: string; tool: string; status: string; rehearsal: boolean; createdAt: string; result: { error?: string } }
const day = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");
const SAFE = ["research", "generate", "preview", "analytics"];

/** Keys for Claude and other assistants: what each may do, rehearsal or live, its history, and revoking. */
export function AssistantKeys({ brandId, workspace, keys, scopes, endpoint }: { brandId: string; workspace: string; keys: KeyView[]; scopes: Array<[string, string]>; endpoint: string }) {
  const router = useRouter(), [busy, setBusy] = useState<string | null>(null), [err, setErr] = useState<string | null>(null);
  const [f, setF] = useState({ name: "Claude", scopes: SAFE, live: false, spend: "0", days: "90" }), [made, setMade] = useState<{ token: string; name: string } | null>(null), [calls, setCalls] = useState<{ id: string; rows: Call[] } | null>(null);
  const toggle = (s: string) => setF({ ...f, scopes: f.scopes.includes(s) ? f.scopes.filter((x) => x !== s) : [...f.scopes, s] });
  const sends = f.scopes.includes("schedule") || f.scopes.includes("publish");
  const create = async () => {
    setBusy("create"); setErr(null);
    try { const r = await api<{ token: string }>("/api/access/tokens", { method: "POST", json: { brandId, name: f.name, scopes: f.scopes, live: f.live && sends, spendLimitUsd: Number(f.spend) || 0, expiresInDays: Number(f.days) || 90 } }); setMade({ token: r.token, name: f.name }); router.refresh(); }
    catch (e) { const m = (e as Error).message; setErr(/password/i.test(m) ? "Confirm your password first (Account → Confirm password), then create the key." : m); }
    finally { setBusy(null); }
  };
  const revoke = async (id: string) => { setBusy(id); setErr(null); try { await api(`/api/access/tokens/${id}`, { method: "DELETE" }); router.refresh(); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); } };
  const history = async (id: string) => { if (calls?.id === id) { setCalls(null); return; } setBusy(`h${id}`); try { const r = await api<{ calls: Call[] }>(`/api/access/tokens/${id}`); setCalls({ id, rows: r.calls }); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); } };
  const active = keys.filter((k) => !k.revokedAt), old = keys.filter((k) => k.revokedAt);
  const linked = active.filter((k) => k.connected);
  return (
    <>
      <section className="card">
        <h2 style={{ marginTop: 0 }}>Connect by signing in</h2>
        <p>Your Claude or ChatGPT then writes for iGerald on your own subscription. No key to copy: the assistant opens iGerald, you sign in and say yes.</p>
        <label>Address to give it</label>
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}><span className="mono" style={{ userSelect: "all" }}>{endpoint}</span><CopyButton text={endpoint} label="Copy" /></div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 18, marginTop: 14 }}>
          <div><h3 style={{ marginTop: 0 }}>Claude {linked.some((k) => k.name === "Claude") && <span className="badge ok">Connected</span>}</h3><ol className="steps"><li>In Claude, open the connectors page and choose to add a custom connector.</li><li>Name: iGerald. Address: the one above. Sign-in method: OAuth, if it asks.</li><li>Press Connect. iGerald opens: choose the workspace and press Allow.</li></ol></div>
          <div><h3 style={{ marginTop: 0 }}>ChatGPT {linked.some((k) => k.name === "ChatGPT") && <span className="badge ok">Connected</span>}</h3><ol className="steps"><li>On chatgpt.com, open Plugins, press + and choose Add custom MCP server.</li><li>Address: the one above. Authentication: OAuth.</li><li>iGerald opens: choose the workspace and press Allow.</li></ol><p className="small muted">OpenAI decides which plans may do this. If your plan does not show it, choose “My Claude or ChatGPT” on the Generate page and copy and paste: that works with every plan.</p></div>
        </div>
        <p className="small muted">Then say, for example: “Make a LinkedIn post in English and Italian about private AI for small shops, with iGerald.”</p>
      </section>
      {made && <section className="card" role="status" style={{ borderColor: "var(--signal, #7c5cff)" }}>
        <h2 style={{ marginTop: 0 }}>Your new key: copy it now</h2>
        <p className="small">This is the only time the key is shown. iGerald keeps a fingerprint of it, not the key.</p>
        <p className="mono" style={{ wordBreak: "break-all", userSelect: "all" }}>{made.token}</p>
        <CopyButton text={made.token} label="Copy the key" />
        <h3>Connect Claude Code</h3>
        <p className="mono small" style={{ wordBreak: "break-all", userSelect: "all" }}>claude mcp add --transport http igerald {endpoint} --header &quot;Authorization: Bearer {made.token}&quot;</p>
        <p className="small muted">Any assistant that speaks the Model Context Protocol over HTTP can use the same address and header. The full instructions are in docs/CLAUDE-CONNECT.md.</p>
        <button className="small" onClick={() => setMade(null)}>I have copied it</button>
      </section>}
      <section className="card">
        <h2 style={{ marginTop: 0 }}>Keys for {workspace}</h2>
        {active.length === 0 && <p className="muted">No key yet. An assistant cannot reach this workspace.</p>}
        {active.map((k) => (
          <div key={k.id} style={{ borderTop: "1px solid var(--line, #333)", padding: "10px 0" }}>
            <div className="row" style={{ justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <b>{k.name} <span className="mono small muted">{k.hint}</span></b>
              <span className={`badge ${k.live ? "" : "ok"}`}>{k.live ? "Live: really schedules and publishes" : k.connected ? "Connected: cannot publish" : "Rehearsal: sends nothing"}</span>
            </div>
            <p className="small" style={{ margin: "4px 0" }}>May: {k.scopes.map((s) => scopes.find(([id]) => id === s)?.[1] ?? s).join(" · ")}</p>
            <p className="small muted" style={{ margin: "4px 0" }}>Spending allowed: {k.spendLimitUsd > 0 ? `$${k.spendLimitUsd.toFixed(2)} a month` : "none"} · Last used: {k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString("en-GB") : "never"} · Expires: {day(k.expiresAt)}</p>
            <div className="row" style={{ gap: 8 }}>
              <button className="small" disabled={Boolean(busy)} onClick={() => void history(k.id)}>{calls?.id === k.id ? "Hide history" : "History"}</button>
              <button className="small" disabled={Boolean(busy)} onClick={() => void revoke(k.id)}>{busy === k.id ? "Revoking…" : "Revoke"}</button>
            </div>
            {calls?.id === k.id && (calls.rows.length === 0 ? <p className="small muted">Nothing has been done with this key.</p> : <div className="table-wrap"><table><thead><tr><th>When</th><th>What</th><th>Outcome</th></tr></thead><tbody>{calls.rows.map((c) => <tr key={c.id}><td>{new Date(c.createdAt).toLocaleString("en-GB")}</td><td>{c.tool}{c.rehearsal ? " (rehearsal)" : ""}</td><td>{c.status === "ok" ? "Done" : `Refused: ${c.result?.error ?? ""}`}</td></tr>)}</tbody></table></div>)}
          </div>
        ))}
        {old.length > 0 && <details style={{ marginTop: 10 }}><summary className="small">Revoked keys ({old.length})</summary>{old.map((k) => <p key={k.id} className="small muted" style={{ margin: "4px 0" }}>{k.name} {k.hint}: revoked {day(k.revokedAt)}</p>)}</details>}
        {err && <div className="msg err" role="alert">{err}</div>}
      </section>
      <section className="card">
        <h2 style={{ marginTop: 0 }}>Create a key by hand</h2>
        <p className="small muted">For programs that cannot sign in, or for a key that may really publish.</p>
        <label htmlFor="ak-name">Name</label>
        <input id="ak-name" value={f.name} maxLength={60} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <fieldset style={{ border: 0, padding: 0, margin: "12px 0 0" }}>
          <legend>What it may do</legend>
          {scopes.map(([id, label]) => <label key={id} className="row small" style={{ gap: 8, margin: "4px 0" }}><input type="checkbox" checked={f.scopes.includes(id)} onChange={() => toggle(id)} /> {label}</label>)}
        </fieldset>
        <p className="small muted">A key never approves a piece that speaks about the law, whatever is ticked here. A person does that in the Approval Centre.</p>
        {sends && <label className="row small" style={{ gap: 8, margin: "8px 0" }}><input id="ak-live" type="checkbox" checked={f.live} onChange={(e) => setF({ ...f, live: e.target.checked })} /> Live: let this key really schedule and publish to my connected accounts. Unticked, it rehearses: every check runs and nothing is sent.</label>}
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <div><label htmlFor="ak-spend">Spending allowed each month (US dollars)</label><input id="ak-spend" type="number" min={0} max={1000} step={1} value={f.spend} onChange={(e) => setF({ ...f, spend: e.target.value })} /></div>
          <div><label htmlFor="ak-days">Expires after (days)</label><input id="ak-days" type="number" min={1} max={365} value={f.days} onChange={(e) => setF({ ...f, days: e.target.value })} /></div>
        </div>
        <p className="small muted">With 0, content made through this key uses only models that cost nothing per use. The workspace&apos;s own limits in Autopilot always apply as well.</p>
        <button className="primary" style={{ marginTop: 10 }} disabled={Boolean(busy) || f.name.trim().length < 2 || f.scopes.length === 0} onClick={() => void create()}>{busy === "create" ? "Creating…" : "Create key"}</button>
      </section>
    </>
  );
}

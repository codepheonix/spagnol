"use client";
import { useState } from "react";
import { api } from "./api";

/** One question: may this assistant work in this workspace, and at what. */
export function ConnectAsk({ request, assistant, email, brands, scopes }: { request: Record<string, string>; assistant: string; email: string; brands: Array<{ id: string; name: string }>; scopes: Array<{ id: string; label: string }> }) {
  const [brandId, setBrand] = useState(brands[0]?.id ?? ""), [on, setOn] = useState<string[]>(scopes.map((s) => s.id)), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  const answer = async (allow: boolean) => {
    setBusy(true); setErr(null);
    try { const r = await api<{ redirectUrl: string }>("/api/connect/allow", { method: "POST", json: { request, allow, brandId, scopes: on } }); window.location.assign(r.redirectUrl); }
    catch (e) { const x = e as Error & { code?: string }; if (x.code !== "reauth_required") setErr(x.message); setBusy(false); }
  };
  return (
    <div className="card">
      <h1>Connect {assistant}?</h1>
      <p className="lead">{assistant} asks to work in iGerald for {email}. It never gets your password, and it cannot publish: everything it makes waits for you.</p>
      {brands.length === 0 ? <div className="msg err" role="alert">Create a workspace first.</div> : <>
        <label htmlFor="ca-brand">Workspace</label>
        <select id="ca-brand" value={brandId} onChange={(e) => setBrand(e.target.value)}>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
        <fieldset style={{ border: 0, padding: 0, margin: "14px 0 0" }}><legend>It may</legend>
          {scopes.map((s) => <label key={s.id} className="small" style={{ display: "flex", gap: 8, margin: "8px 0", alignItems: "flex-start" }}><input type="checkbox" style={{ flex: "none", marginTop: 2 }} checked={on.includes(s.id)} onChange={() => setOn(on.includes(s.id) ? on.filter((x) => x !== s.id) : [...on, s.id])} /> <span>{s.label}</span></label>)}
        </fieldset></>}
      <p className="small muted">You can end this at any moment in Settings → Claude and other assistants.</p>
      {err && <div className="msg err" role="alert">{err}</div>}
      <div className="row" style={{ gap: 10, marginTop: 12 }}>
        <button className="primary" disabled={busy || !brandId || !on.length} onClick={() => void answer(true)}>{busy ? "…" : `Allow ${assistant}`}</button>
        <button disabled={busy} onClick={() => void answer(false)}>No</button>
      </div>
    </div>
  );
}

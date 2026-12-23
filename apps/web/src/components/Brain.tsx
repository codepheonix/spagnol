"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./api";

export interface KnowledgeView { id: string; category: string; title: string; body: string; sourceUrl: string | null; origin: string; approved: boolean; price: number | null; currency: string | null; unit: string | null; hex: string | null; legal?: LegalView | null }
export interface LegalView { claim: string; kind: string; source: string; url: string; lawTitle: string; article: string; paragraph: string; published: string; applicableFrom: string; jurisdiction: string; affects: string; exceptions: string; lastVerified: string; wording: string }
export interface MemoryView { id: string; kind: string; text: string; at: string }

function useAct() {
  const router = useRouter(), [busy, setBusy] = useState<string | null>(null), [err, setErr] = useState<string | null>(null), [msg, setMsg] = useState<string | null>(null);
  const act = async (what: string, fn: () => Promise<string | void>) => { setBusy(what); setErr(null); setMsg(null); try { const m = await fn(); if (m) setMsg(m); router.refresh(); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); } };
  return { busy, err, msg, act };
}

const LAW: LegalView = { claim: "", kind: "enacted", source: "", url: "", lawTitle: "", article: "", paragraph: "", published: "", applicableFrom: "", jurisdiction: "Italy", affects: "", exceptions: "", lastVerified: "", wording: "" };
export function KnowledgeBoard({ brandId, items, categories, hasSite, legalKinds = [] }: { brandId: string; items: KnowledgeView[]; categories: Array<[string, string]>; hasSite: boolean; legalKinds?: Array<[string, string]> }) {
  const { busy, err, msg, act } = useAct();
  const blank = { id: "", category: categories[0]![0], title: "", body: "", sourceUrl: "", price: "", currency: "EUR", unit: "", approved: true, law: LAW };
  const [f, setF] = useState(blank), isLaw = f.category === "legal", L = f.law, setL = (k: keyof LegalView, v: string) => setF({ ...f, law: { ...f.law, [k]: v } });
  const lawDone = L.claim.trim().length > 1 && L.source.trim().length > 1 && /^https:\/\//.test(L.url) && L.lawTitle.trim().length > 1 && L.article.trim().length > 1 && L.published.trim().length > 1 && L.applicableFrom.trim().length > 1 && L.jurisdiction.trim().length > 1 && L.affects.trim().length > 1 && /^\d{4}-\d{2}-\d{2}$/.test(L.lastVerified);
  const add = () => act("add", async () => { await api("/api/brain/knowledge", { method: "POST", json: { brandId, item: { ...(f.id ? { id: f.id } : {}), category: f.category, title: isLaw ? `${L.lawTitle}, ${L.article}`.slice(0, 160) : f.title, body: isLaw ? L.claim : f.body, sourceUrl: isLaw ? L.url : f.sourceUrl, approved: f.approved, ...(isLaw ? { legal: L } : {}), ...(f.category === "pricing" && f.price ? { price: Number(f.price), currency: f.currency, unit: f.unit } : {}) } } }); setF(blank); return "Saved."; });
  return (
    <section className="card" id="knowledge">
      <h2 style={{ marginTop: 0 }}>Business knowledge</h2>
      <p className="small muted" style={{ maxWidth: 720 }}>What the AI Brain may state as fact. Only approved items are used. What is read from your website arrives as a draft for you to check; customers and prices are never taken from anywhere but your approval.</p>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <button className="primary" disabled={Boolean(busy) || !hasSite} onClick={() => act("site", async () => { const r = await api<{ pages: number; added: number }>("/api/brain/knowledge/website", { method: "POST", json: { brandId } }); return `Read ${r.pages} pages; ${r.added} new drafts to check.`; })}>{busy === "site" ? "Reading your website…" : "Read my website"}</button>
        {!hasSite && <span className="small muted">Save the workspace&apos;s website first.</span>}
      </div>
      {msg && <div className="msg ok" role="status">{msg}</div>}
      {err && <div className="msg err" role="alert">{err}</div>}
      {categories.map(([key, label]) => {
        const mine = items.filter((i) => i.category === key);
        return (
          <details key={key} open={mine.length > 0 && mine.length < 9} style={{ marginTop: 10 }}>
            <summary><b>{label}</b> <span className="small muted">({mine.filter((i) => i.approved).length} approved{mine.some((i) => !i.approved) ? `, ${mine.filter((i) => !i.approved).length} to check` : ""})</span></summary>
            {mine.length === 0 && <p className="small muted">Nothing yet.</p>}
            {mine.map((i) => (
              <div key={i.id} style={{ borderTop: "1px solid var(--line, #333)", padding: "8px 0" }}>
                <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
                  <b>{i.hex && <span aria-hidden style={{ display: "inline-block", width: 14, height: 14, borderRadius: 4, background: i.hex, marginRight: 8, verticalAlign: "middle" }} />}{i.title}{i.price !== null ? `: ${i.price} ${i.currency} ${i.unit ?? ""}` : ""}</b>
                  <span className={`badge ${i.approved ? "ok" : ""}`}>{i.approved ? "approved" : "draft"}</span>
                </div>
                {i.body && <p className="small" style={{ margin: "4px 0", whiteSpace: "pre-wrap" }}>{i.body.length > 320 ? `${i.body.slice(0, 320)}…` : i.body}</p>}
                {i.legal && <p className="small muted" style={{ margin: "4px 0" }}>{legalKinds.find(([k]) => k === i.legal!.kind)?.[1] ?? i.legal.kind} · {i.legal.source} · {i.legal.article}{i.legal.paragraph ? `, ${i.legal.paragraph}` : ""} · published {i.legal.published} · applies from {i.legal.applicableFrom} · {i.legal.jurisdiction} · affects: {i.legal.affects}{i.legal.exceptions ? ` · exceptions: ${i.legal.exceptions}` : ""} · last checked {i.legal.lastVerified}</p>}
                <div className="row small" style={{ gap: 10, flexWrap: "wrap" }}>
                  <span className="muted">{i.origin === "website" ? "From your website" : "Entered by you"}{i.sourceUrl ? <> (<a href={i.sourceUrl} target="_blank" rel="noreferrer">source</a>)</> : null}</span>
                  <button className="small" disabled={Boolean(busy)} onClick={() => act(i.id, async () => { await api(`/api/brain/knowledge/${i.id}`, { method: "PATCH", json: { approved: !i.approved } }); })}>{i.approved ? "Back to draft" : "Approve"}</button>
                  {!i.hex && <button className="small" disabled={Boolean(busy)} onClick={() => { setF({ id: i.id, category: key, title: i.title, body: i.body, sourceUrl: i.sourceUrl ?? "", price: i.price !== null ? String(i.price) : "", currency: i.currency ?? "EUR", unit: i.unit ?? "", approved: i.approved, law: i.legal ?? LAW }); document.getElementById("k-form")?.scrollIntoView({ block: "center" }); }}>Edit</button>}
                  <button className="small" disabled={Boolean(busy)} onClick={() => act(i.id, async () => { await api(`/api/brain/knowledge/${i.id}`, { method: "DELETE" }); })}>Remove</button>
                </div>
              </div>
            ))}
          </details>
        );
      })}
      <h3 id="k-form">{f.id ? "Edit the item" : "Add an item"}</h3>
      <label htmlFor="k-cat">Kind</label>
      <select id="k-cat" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{categories.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      {isLaw ? <div id="k-law">
        <p className="small muted" style={{ maxWidth: 720 }}>Content may speak about the law only through statements saved here. Read the official text yourself before approving; a piece that uses one always waits for a person, also under Autopilot.</p>
        <label htmlFor="l-claim" style={{ marginTop: 8 }}>What the law says, in plain words</label>
        <textarea id="l-claim" rows={3} value={L.claim} onChange={(e) => setL("claim", e.target.value)} />
        <label htmlFor="l-kind" style={{ marginTop: 8 }}>What kind of text it is</label>
        <select id="l-kind" value={L.kind} onChange={(e) => setL("kind", e.target.value)}>{legalKinds.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <div className="row" style={{ gap: 8, marginTop: 8, flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 220px" }}><label htmlFor="l-source">Official source</label><input id="l-source" value={L.source} placeholder="Gazzetta Ufficiale, Normattiva, EUR-Lex…" onChange={(e) => setL("source", e.target.value)} /></div>
          <div style={{ flex: "2 1 320px" }}><label htmlFor="l-url">Direct address of the text</label><input id="l-url" type="url" value={L.url} placeholder="https://" onChange={(e) => setL("url", e.target.value)} /></div>
        </div>
        <label htmlFor="l-title" style={{ marginTop: 8 }}>Title of the law</label>
        <input id="l-title" value={L.lawTitle} onChange={(e) => setL("lawTitle", e.target.value)} />
        <div className="row" style={{ gap: 8, marginTop: 8, flexWrap: "wrap" }}>
          <div><label htmlFor="l-art">Article</label><input id="l-art" value={L.article} placeholder="Art. 13" onChange={(e) => setL("article", e.target.value)} /></div>
          <div><label htmlFor="l-par">Paragraph</label><input id="l-par" value={L.paragraph} placeholder="commi 1 e 2" onChange={(e) => setL("paragraph", e.target.value)} /></div>
          <div><label htmlFor="l-pub">Published</label><input id="l-pub" value={L.published} placeholder="25 September 2025" onChange={(e) => setL("published", e.target.value)} /></div>
          <div><label htmlFor="l-from">Applies from</label><input id="l-from" value={L.applicableFrom} placeholder="10 October 2025" onChange={(e) => setL("applicableFrom", e.target.value)} /></div>
          <div><label htmlFor="l-where">Where it applies</label><input id="l-where" value={L.jurisdiction} onChange={(e) => setL("jurisdiction", e.target.value)} /></div>
          <div><label htmlFor="l-checked">Last checked</label><input id="l-checked" type="date" value={L.lastVerified} onChange={(e) => setL("lastVerified", e.target.value)} /></div>
        </div>
        <label htmlFor="l-who" style={{ marginTop: 8 }}>Who is affected</label>
        <input id="l-who" value={L.affects} onChange={(e) => setL("affects", e.target.value)} />
        <label htmlFor="l-exc" style={{ marginTop: 8 }}>Exceptions</label>
        <input id="l-exc" value={L.exceptions} placeholder="None stated in this article" onChange={(e) => setL("exceptions", e.target.value)} />
        <label htmlFor="l-word" style={{ marginTop: 8 }}>A few of the law&apos;s own words (optional, shown as a quotation)</label>
        <input id="l-word" value={L.wording} maxLength={160} onChange={(e) => setL("wording", e.target.value)} />
      </div> : <>
        <label htmlFor="k-title" style={{ marginTop: 8 }}>{f.category === "prohibited" ? "The claim that must never be made" : "Title"}</label>
        <input id="k-title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <label htmlFor="k-body" style={{ marginTop: 8 }}>Details</label>
        <textarea id="k-body" rows={3} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
      </>}
      {f.category === "pricing" && <div className="row" style={{ gap: 8, marginTop: 8 }}>
        <div><label htmlFor="k-price">Price</label><input id="k-price" type="number" min={0} value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></div>
        <div><label htmlFor="k-cur">Currency</label><input id="k-cur" value={f.currency} maxLength={3} onChange={(e) => setF({ ...f, currency: e.target.value.toUpperCase() })} /></div>
        <div><label htmlFor="k-unit">Per</label><input id="k-unit" value={f.unit} placeholder="project, month…" onChange={(e) => setF({ ...f, unit: e.target.value })} /></div>
      </div>}
      <label className="row small" style={{ gap: 8, marginTop: 8 }}><input type="checkbox" checked={f.approved} onChange={(e) => setF({ ...f, approved: e.target.checked })} /> This is true and may be used in my content</label>
      <button className="primary" style={{ marginTop: 10 }} disabled={Boolean(busy) || (isLaw ? !lawDone : f.title.trim().length < 2) || (f.category === "pricing" && f.approved && !f.price)} onClick={add}>{busy === "add" ? "Saving…" : f.id ? "Save changes" : "Save item"}</button>
      {f.id && <button style={{ marginTop: 10, marginLeft: 8 }} onClick={() => setF(blank)}>Cancel</button>}
    </section>
  );
}

export function MemoryBoard({ brandId, memories, kinds }: { brandId: string; memories: MemoryView[]; kinds: Array<[string, string]> }) {
  const { busy, err, act } = useAct(), [kind, setKind] = useState(kinds[0]![0]), [text, setText] = useState(""), [wording, setWording] = useState("");
  return (
    <section className="card" id="memory" style={{ marginTop: 16 }}>
      <h2 style={{ marginTop: 0 }}>Memory</h2>
      <p className="small muted" style={{ maxWidth: 720 }}>What the AI Brain keeps between weeks. When you reject a piece, the reason is stored here and the next plan and the next quality check avoid the same approach.</p>
      {kinds.map(([key, label]) => {
        const mine = memories.filter((m) => m.kind === key);
        return (
          <details key={key} open={key === "rejected" && mine.length > 0} style={{ marginTop: 8 }}>
            <summary><b>{label}</b> <span className="small muted">({mine.length})</span></summary>
            {mine.length === 0 ? <p className="small muted">Nothing yet.</p> : <ul className="small" style={{ paddingLeft: 18 }}>{mine.map((m) => <li key={m.id}>{m.text} <span className="muted">({m.at})</span> <button className="small" disabled={Boolean(busy)} onClick={() => act(m.id, async () => { await api(`/api/brain/memory/${m.id}`, { method: "DELETE" }); })}>Forget</button></li>)}</ul>}
          </details>
        );
      })}
      <h3>Tell it something to remember</h3>
      <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
        <div><label htmlFor="m-kind">Kind</label><select id="m-kind" value={kind} onChange={(e) => setKind(e.target.value)}>{kinds.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        <div style={{ flex: "1 1 280px" }}><label htmlFor="m-text">Note</label><input id="m-text" value={text} onChange={(e) => setText(e.target.value)} /></div>
        <button disabled={Boolean(busy) || text.trim().length < 3} onClick={() => act("add", async () => { await api("/api/brain/memory", { method: "POST", json: { brandId, memory: { kind, text, ...(kind === "rejected" && wording.trim() ? { wording } : {}) } } }); setText(""); setWording(""); })}>Remember</button>
      </div>
      {kind === "rejected" && <div style={{ marginTop: 8 }}><label htmlFor="m-wording">The wording you rejected (optional)</label><textarea id="m-wording" rows={3} value={wording} onChange={(e) => setWording(e.target.value)} /><p className="small muted">New pieces are compared with it, word for word, and held when they come too close.</p></div>}
      {err && <div className="msg err" role="alert">{err}</div>}
    </section>
  );
}

export function ResearchNow({ brandId, feeds }: { brandId: string; feeds: number }) {
  const { busy, err, msg, act } = useAct();
  return (<>
    <button disabled={Boolean(busy) || feeds === 0} onClick={() => act("go", async () => { const r = await api<{ added: number; feeds: Array<{ name: string; found: number; error: string | null }> }>("/api/brain/research", { method: "POST", json: { brandId } }); const bad = r.feeds.filter((f) => f.error); return `${r.added} new items from ${r.feeds.length - bad.length} sources.${bad.length ? ` Could not read: ${bad.map((f) => f.name).join(", ")}.` : ""}`; })}>{busy ? "Reading the sources…" : "Research now"}</button>
    {feeds === 0 && <span className="small muted"> Add sources in <a href="/autopilot#feeds">Autopilot</a> first.</span>}
    {msg && <div className="msg ok" role="status">{msg}</div>}
    {err && <div className="msg err" role="alert">{err}</div>}
  </>);
}

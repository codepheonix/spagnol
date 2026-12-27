"use client";
/** Discover Trends: one subject, a tab for every network, each network with its own results or its own reason (Update 017-B). */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "./api";
import { ReferenceCard, type RefCard } from "./Flow";

interface Hit { platform: string; url: string; title: string; author: string | null; publishedAt: string | null; seconds: number | null; views: number | null; likes: number | null; comments: number | null; externalId: string | null; source: string; canWatch: boolean }
interface Answer { platform: string; state: string; why: string | null; hits: Hit[]; words: Array<{ word: string; note: string | null; kind?: string }>; source: string | null; at: string }
const NETS = [["youtube", "YouTube"], ["tiktok", "TikTok"], ["instagram", "Instagram"], ["linkedin", "LinkedIn"], ["reddit", "Reddit"]] as const;
const STATE: Record<string, string> = { WORKING: "Working", "REQUIRES CREDENTIALS": "Needs a sign-in or key", "REQUIRES PLATFORM APPROVAL": "Needs the network's approval", "NOT SUPPORTED": "Not possible for an app", "NOT IMPLEMENTED": "Not built yet" };
const grid = { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 14 } as const;

export function Trends({ brandId, saved, youtube, tiktok, first }: { brandId: string; saved: RefCard[]; youtube: boolean; tiktok: boolean; first: string }) {
  const router = useRouter(), [tab, setTab] = useState(first), [busy, setBusy] = useState<string | null>(null), [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState(""), [region, setRegion] = useState("IT"), [language, setLanguage] = useState(""), [period, setPeriod] = useState("30d"), [length, setLength] = useState("any"), [minViews, setMinViews] = useState(""), [key, setKey] = useState("");
  const [got, setGot] = useState<{ query: string; answers: Record<string, Answer> } | null>(null);
  const run = async (k: string, fn: () => Promise<void>) => { setBusy(k); setErr(null); try { await fn(); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); } };
  const search = (nets: string[]) => run("search", async () => { const r = await api<{ query: string; answers: Answer[] }>("/api/trends/search", { method: "POST", json: { brandId, query: q.trim(), networks: nets, region, period, length, ...(language ? { language } : {}), ...(minViews ? { minViews: Number(minViews) } : {}) } }); setGot((g) => ({ query: r.query, answers: { ...(g?.query === r.query ? g.answers : {}), ...Object.fromEntries(r.answers.map((a) => [a.platform, a])) } })); });
  const nets = tab === "all" ? NETS.map((n) => n[0] as string) : [tab], show = nets.map((n) => got?.answers[n]).filter((a): a is Answer => Boolean(a)), label = (id: string) => NETS.find((n) => n[0] === id)?.[1] ?? id;
  const connectTikTok = () => run("tiktok", async () => { const r = await api<{ redirectUrl: string }>("/api/tiktok/connect", { method: "POST", json: { brandId } }); window.location.href = r.redirectUrl; });
  return (
    <section className="card" style={{ marginTop: 16 }}>
      <form onSubmit={(e) => { e.preventDefault(); if (tab === "saved") setTab("all"); void search(tab === "saved" ? NETS.map((n) => n[0]) : nets); }}>
        <label htmlFor="tr-q" style={{ fontSize: 18, fontWeight: 600 }}>What subject are you looking for?</label>
        <div className="row" style={{ gap: 8, marginTop: 8, flexWrap: "wrap" }}>
          <input id="tr-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Local AI, Hermes Agent, 3D configurator, business automation…" style={{ flex: "1 1 320px" }} maxLength={120} />
          <button className="primary" disabled={busy !== null || q.trim().length < 2}>{busy === "search" ? "Searching…" : tab === "all" || tab === "saved" ? "Search every network" : `Search ${label(tab)}`}</button>
        </div>
        <div className="row" style={{ gap: 10, flexWrap: "wrap", marginTop: 10, alignItems: "end" }}>
          <div><label htmlFor="tr-d">Published</label><select id="tr-d" value={period} onChange={(e) => setPeriod(e.target.value)}><option value="24h">Last 24 hours</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option><option value="90d">Last 90 days</option><option value="all">Any time (lasting success)</option></select></div>
          <div><label htmlFor="tr-l">Language</label><select id="tr-l" value={language} onChange={(e) => setLanguage(e.target.value)}><option value="">Any</option><option value="en">English</option><option value="it">Italian</option><option value="es">Spanish</option><option value="de">German</option><option value="fr">French</option></select></div>
          <div><label htmlFor="tr-c">Country</label><select id="tr-c" value={region} onChange={(e) => setRegion(e.target.value)}><option value="IT">Italy</option><option value="US">United States</option><option value="GB">United Kingdom</option><option value="DE">Germany</option><option value="FR">France</option><option value="ES">Spain</option></select></div>
          <div><label htmlFor="tr-len">Length (YouTube)</label><select id="tr-len" value={length} onChange={(e) => setLength(e.target.value)}><option value="any">Any</option><option value="short">Under 4 minutes</option><option value="medium">4 to 20 minutes</option><option value="long">Over 20 minutes</option></select></div>
          <div><label htmlFor="tr-v">Views at least</label><input id="tr-v" type="text" inputMode="numeric" value={minViews} onChange={(e) => setMinViews(e.target.value.replace(/\D/g, ""))} placeholder="Any" style={{ width: 110 }} /></div>
        </div>
      </form>
      <div role="tablist" aria-label="Networks" className="row" style={{ gap: 6, flexWrap: "wrap", margin: "16px 0 12px" }}>
        {[["all", "All platforms"], ...NETS, ["saved", `Saved (${saved.length})`]].map(([id, l]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "primary" : ""} onClick={() => setTab(id!)}>{l}{got && id !== "all" && id !== "saved" && got.answers[id!] ? ` · ${got.answers[id!]!.hits.length || (got.answers[id!]!.words.length ? got.answers[id!]!.words.length : 0)}` : ""}</button>)}
      </div>
      {err && <div className="msg err" role="alert">{err}</div>}
      {!youtube && (tab === "all" || tab === "youtube") && <div className="msg" role="status"><b>YouTube search needs your free Google key.</b> Paste it here once; it is checked with YouTube and stored encrypted.
        <div className="row" style={{ gap: 8, marginTop: 8, flexWrap: "wrap" }}><input type="password" autoComplete="off" aria-label="YouTube Data API key" placeholder="YouTube Data API key" value={key} onChange={(e) => setKey(e.target.value)} style={{ flex: "1 1 260px" }} /><button className="primary" disabled={busy !== null || key.trim().length < 20} onClick={() => void run("key", async () => { await api("/api/settings/youtube", { method: "POST", json: { key: key.trim() } }); setKey(""); router.refresh(); })}>{busy === "key" ? "Checking…" : "Save key"}</button></div></div>}
      {!tiktok && (tab === "all" || tab === "tiktok") && <div className="msg" role="status" style={{ marginTop: 10 }}><b>TikTok trends need one sign-in with TikTok.</b> iGerald reads trends and your own figures there. It does not post through this sign-in.
        <div style={{ marginTop: 8 }}><button className="primary" disabled={busy !== null} onClick={() => void connectTikTok()}>{busy === "tiktok" ? "Opening TikTok…" : "Connect TikTok"}</button></div></div>}
      {tab === "saved" ? (saved.length ? <div style={grid}>{saved.map((r) => <ReferenceCard key={r.id} brandId={brandId} r={r} saved />)}</div> : <p className="muted">Nothing saved yet. Search above, or paste a link.</p>)
        : show.map((a) => <div key={a.platform} style={{ marginTop: 18 }}>
          <h2 style={{ marginBottom: 4 }}>{label(a.platform)}</h2>
          <p className="small" style={{ marginTop: 0 }}><span className={`badge ${a.state === "WORKING" ? "ok" : "warn"}`}>{STATE[a.state] ?? a.state}</span> {a.why ?? `${a.hits.length} results from ${a.source}, read ${new Date(a.at).toLocaleString()}.`}</p>
          {([["subject", "What people search for on this subject. Press one to look for it on every network."], ["hashtag", "Hashtags TikTok suggests for this subject."], ["everywhere", "Trending on all of TikTok now, not only this subject."]] as const).map(([kind, text]) => ({ kind, text, list: a.words.filter((w) => (w.kind ?? "subject") === kind) })).filter((g) => g.list.length).map((g) => <div key={g.kind} style={{ marginBottom: 12 }}><p className="small muted" style={{ margin: "0 0 6px" }}>{g.text}</p><div className="row" style={{ gap: 6, flexWrap: "wrap" }}>{g.list.map((w) => <button key={w.word} type="button" title={w.note ?? undefined} onClick={() => { setQ(w.word); setTab("all"); }}>{w.word}</button>)}</div></div>)}
          {a.hits.length > 0 && <div style={grid}>{a.hits.map((v) => <ReferenceCard key={v.url} brandId={brandId} r={{ id: null, ...v, canWatch: v.canWatch }} />)}</div>}
        </div>)}
      {!got && tab !== "saved" && <p className="muted" style={{ marginBottom: 0 }}>Write a subject and press Search. Nothing is generated until you choose a result.</p>}
    </section>
  );
}

/** What each network can really do today. */
export function CapabilityTable({ rows }: { rows: Array<{ area: string; what: string; state: string; why: string | null }> }) {
  return <details className="card" style={{ marginTop: 16 }}><summary style={{ fontWeight: 600 }}>What works today, network by network</summary>
    <div className="table-wrap" style={{ marginTop: 10 }}><table><thead><tr><th>Function</th><th>State</th><th>Why</th></tr></thead><tbody>{rows.map((r) => <tr key={r.area + r.what}><td>{r.area}: {r.what}</td><td><span className={`badge ${r.state === "WORKING" ? "ok" : "warn"}`}>{STATE[r.state] ?? r.state}</span></td><td className="small">{r.why ?? "—"}</td></tr>)}</tbody></table></div></details>;
}

/** The owner's Gemini key: watching videos and writing without cost. */
export function GeminiKey({ saved, model, noBilling }: { saved: boolean; model: string | null; noBilling: boolean }) {
  const router = useRouter(), [key, setKey] = useState(""), [free, setFree] = useState(noBilling), [busy, setBusy] = useState(false), [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const save = async (json: object) => { setBusy(true); setMsg(null); try { const r = await api<{ model: string | null }>("/api/settings/gemini", { method: "POST", json }); setKey(""); setMsg({ ok: true, t: r.model ? `Saved. ${r.model} answered.` : "Removed." }); router.refresh(); } catch (e) { setMsg({ ok: false, t: (e as Error).message }); } finally { setBusy(false); } };
  return <div className="card" id="gemini"><h3 style={{ marginTop: 0 }}>Gemini: watches videos and writes on its own</h3>
    <p className="small muted">Status: {saved && noBilling ? <><span className="badge ok">ready</span> {model}</> : <span className="badge">not set</span>}. With a free key Google charges nothing, and Google may use what is sent to improve its products: put no private customer details in your texts. The key is checked with Google, stored encrypted and never shown again.</p>
    <label htmlFor="gm-key">Gemini API key</label><input id="gm-key" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder={saved ? "•••••• (leave empty to keep the saved key)" : "The key from Google AI Studio"} />
    <label style={{ display: "flex", gap: 8, alignItems: "flex-start", marginTop: 10 }}><input type="checkbox" checked={free} onChange={(e) => setFree(e.target.checked)} style={{ flex: "none", marginTop: 3 }} /><span>This key is a free one: its Google project has no billing. <a href="https://aistudio.google.com/api-keys" target="_blank" rel="noreferrer noopener">Check in Google AI Studio</a>: the key&apos;s plan must say Free.</span></label>
    <div className="row" style={{ gap: 8, marginTop: 10 }}><button className="primary" disabled={busy || !free || (!key.trim() && !saved)} onClick={() => void save({ ...(key.trim() ? { key: key.trim() } : {}), noBilling: free })}>{busy ? "Asking Google…" : "Save and test"}</button>{saved && <button className="danger" disabled={busy} onClick={() => { if (window.confirm("Remove the Gemini key? Videos are no longer watched.")) void save({ key: "", noBilling: false }); }}>Remove key</button>}</div>
    {msg && <div className={`msg ${msg.ok ? "ok" : "err"}`} role="status">{msg.t}</div>}</div>;
}

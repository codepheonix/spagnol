"use client";
/** The manual workflow (Update 013): Discover → Generate → Edit → Publish. Thin screens over the services in packages/core/src/manual.ts. */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "./api";

const num = (n: number | null | undefined) => (n === null || n === undefined ? "—" : n >= 1e6 ? `${(n / 1e6).toFixed(1)} M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)} K` : String(n));
const dur = (s: number | null | undefined) => (s === null || s === undefined ? "—" : s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min` : s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`);
const NAME: Record<string, string> = { youtube: "YouTube", tiktok: "TikTok", instagram: "Instagram", facebook: "Facebook", reddit: "Reddit", upload: "Your file", other: "Web" };
function useBusy() { const [busy, setBusy] = useState<string | null>(null), [err, setErr] = useState<string | null>(null); const run = async (k: string, fn: () => Promise<void>) => { setBusy(k); setErr(null); try { await fn(); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); } }; return { busy, err, run, setErr }; }

export interface RefCard { id: string | null; platform: string; url: string | null; externalId: string | null; title: string; author: string | null; publishedAt?: string | null; seconds?: number | null; views?: number | null; likes?: number | null; comments?: number | null; source?: string | null }

/** One reference as the owner sees it before deciding: picture, title, creator, figures the platform gave, and the three actions. */
export function ReferenceCard({ r, brandId, saved, onSaved, actions = true }: { r: RefCard; brandId: string; saved?: boolean; onSaved?: (id: string) => void; actions?: boolean }) {
  const router = useRouter(), { busy, err, run } = useBusy(), [show, setShow] = useState(false), [id, setId] = useState(r.id), yt = r.platform === "youtube" && r.externalId;
  const keep = async (): Promise<string> => { if (id) return id; const x = await api<{ reference: { id: string } }>("/api/viral/discover", { method: "PUT", json: { brandId, externalId: r.externalId } }); setId(x.reference.id); onSaved?.(x.reference.id); return x.reference.id; };
  return (
    <article className="card" style={{ display: "grid", gap: 10 }}>
      {yt && (show
        ? <iframe title={`Preview: ${r.title}`} src={`https://www.youtube-nocookie.com/embed/${r.externalId}`} allow="encrypted-media; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" style={{ width: "100%", aspectRatio: "16 / 9", border: 0, borderRadius: 10, background: "#000" }} />
        : <button type="button" onClick={() => setShow(true)} aria-label={`Preview ${r.title} here`} style={{ padding: 0, border: 0, background: "none", cursor: "pointer", position: "relative" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`https://i.ytimg.com/vi/${r.externalId}/hqdefault.jpg`} alt="" loading="lazy" style={{ width: "100%", aspectRatio: "16 / 9", objectFit: "cover", borderRadius: 10, display: "block" }} />
            <span className="badge" style={{ position: "absolute", left: 10, bottom: 10 }}>Preview here</span>
          </button>)}
      <div>
        <h3 style={{ margin: 0, fontSize: 17, lineHeight: 1.3 }}>{r.title || "Untitled video"}</h3>
        <p className="small muted" style={{ margin: "4px 0 0" }}>{NAME[r.platform] ?? r.platform}{r.author ? ` · ${r.author}` : ""}{r.publishedAt ? ` · ${new Date(r.publishedAt).toLocaleDateString()}` : ""}{r.seconds !== undefined ? ` · ${dur(r.seconds)}` : ""}</p>
        {(r.views !== undefined || r.likes !== undefined) && <p className="small" style={{ margin: "4px 0 0" }}>Views {num(r.views)} · Likes {num(r.likes)} · Comments {num(r.comments)}{r.source ? <span className="muted"> ({r.source})</span> : null}</p>}
        {!yt && r.url && <p className="small muted" style={{ margin: "4px 0 0" }}>{NAME[r.platform] ?? "This site"} does not allow a preview here. Open the original to watch it.</p>}
      </div>
      {actions && <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        {r.url && <a className="btn" href={r.url} target="_blank" rel="noreferrer noopener">Watch original</a>}
        <button className="primary" disabled={busy !== null} onClick={() => void run("use", async () => { router.push(`/create?reference=${await keep()}`); })}>{busy === "use" ? "Opening…" : "Use this video"}</button>
        <button disabled={busy !== null || Boolean(id) || saved} onClick={() => void run("save", async () => { await keep(); router.refresh(); })}>{id || saved ? "Saved" : busy === "save" ? "Saving…" : "Save reference"}</button>
      </div>}
      {err && <div className="msg err" role="alert">{err}</div>}
    </article>
  );
}

/** OPTION B: paste a link. Works with no key at all. */
export function PasteLink({ brandId }: { brandId: string }) {
  const router = useRouter(), { busy, err, run } = useBusy(), [url, setUrl] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); void run("paste", async () => { const r = await api<{ reference: { id: string } }>("/api/viral/references", { method: "POST", json: { brandId, url: url.trim() } }); router.push(`/discover?show=${r.reference.id}`); router.refresh(); setUrl(""); }); }}>
      <label htmlFor="paste-url" style={{ fontSize: 18, fontWeight: 600 }}>Paste a YouTube, Instagram or TikTok link</label>
      <div className="row" style={{ gap: 8, marginTop: 8, flexWrap: "wrap" }}>
        <input id="paste-url" type="url" inputMode="url" required placeholder="https://www.youtube.com/watch?v=…" value={url} onChange={(e) => setUrl(e.target.value)} style={{ flex: "1 1 320px" }} />
        <button className="primary" disabled={busy !== null || url.trim().length < 12}>{busy ? "Reading…" : "Show this video"}</button>
      </div>
      <p className="small muted" style={{ margin: "6px 0 0" }}>The public title and creator are read from the platform. The video itself is not downloaded.</p>
      {err && <div className="msg err" role="alert">{err}</div>}
    </form>
  );
}

interface Found { externalId: string; url: string; title: string; author: string; publishedAt: string; seconds: number | null; views: number | null; likes: number | null; comments: number | null }
export interface SourceState { id: string; label: string; state: string; why: string | null }

/** OPTION A: search automatically. YouTube first; the other sources say honestly what state they are in. */
export function SearchTrends({ brandId, youtube, sources }: { brandId: string; youtube: boolean; sources: SourceState[] }) {
  const router = useRouter(), { busy, err, run } = useBusy();
  const [q, setQ] = useState(""), [platform, setPlatform] = useState("youtube"), [language, setLanguage] = useState(""), [region, setRegion] = useState("IT"), [period, setPeriod] = useState("30d"), [length, setLength] = useState("any"), [minViews, setMinViews] = useState(""), [key, setKey] = useState("");
  const [found, setFound] = useState<Found[] | null>(null), [when, setWhen] = useState("");
  const other = sources.find((s) => s.id === platform);
  const search = () => run("search", async () => { const r = await api<{ videos: Found[]; at: string }>("/api/viral/discover", { method: "POST", json: { brandId, query: q, region, period, length, limit: 24, ...(language ? { language } : {}), ...(minViews ? { minViews: Number(minViews) } : {}) } }); setFound(r.videos); setWhen(r.at); });
  return (
    <div>
      <form className="row" style={{ flexWrap: "wrap", gap: 10, alignItems: "end" }} onSubmit={(e) => { e.preventDefault(); if (platform === "youtube" && youtube) void search(); }}>
        <div style={{ flex: "2 1 260px" }}><label htmlFor="dt-q">Topic</label><input id="dt-q" type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Local AI, Hermes Agent, RAG, business automation…" /></div>
        <div><label htmlFor="dt-p">Platform</label><select id="dt-p" value={platform} onChange={(e) => setPlatform(e.target.value)}><option value="youtube">YouTube</option>{sources.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></div>
        <div><label htmlFor="dt-l">Language</label><select id="dt-l" value={language} onChange={(e) => setLanguage(e.target.value)}><option value="">Any</option><option value="en">English</option><option value="it">Italian</option><option value="es">Spanish</option><option value="de">German</option><option value="fr">French</option></select></div>
        <div><label htmlFor="dt-c">Country</label><select id="dt-c" value={region} onChange={(e) => setRegion(e.target.value)}><option value="IT">Italy</option><option value="US">United States</option><option value="GB">United Kingdom</option><option value="DE">Germany</option><option value="FR">France</option><option value="ES">Spain</option></select></div>
        <div><label htmlFor="dt-d">Published</label><select id="dt-d" value={period} onChange={(e) => setPeriod(e.target.value)}><option value="24h">Last 24 hours</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option><option value="90d">Last 90 days</option><option value="all">Any time</option></select></div>
        <div><label htmlFor="dt-len">Duration</label><select id="dt-len" value={length} onChange={(e) => setLength(e.target.value)}><option value="any">Any</option><option value="short">Under 4 minutes</option><option value="medium">4 to 20 minutes</option><option value="long">Over 20 minutes</option></select></div>
        <div><label htmlFor="dt-v">Views at least</label><input id="dt-v" type="text" inputMode="numeric" pattern="[0-9]*" value={minViews} onChange={(e) => setMinViews(e.target.value.replace(/\D/g, ""))} placeholder="Any" style={{ width: 110 }} /></div>
        <button className="primary" disabled={busy !== null || q.trim().length < 2 || platform !== "youtube" || !youtube}>{busy === "search" ? "Searching…" : "Search"}</button>
      </form>
      {platform !== "youtube" && other && <div className="msg" role="status" style={{ marginTop: 10 }}><b>{other.label}: {other.state}.</b> {other.why} <a href={`/integrations#src-${other.id}`}>What is needed</a>. You can still paste a link from {other.label.split(" ")[0]} above.</div>}
      {platform === "youtube" && !youtube && <div className="msg" role="status" style={{ marginTop: 10 }}>
        <b>YouTube search needs a free key from Google</b> (about 10 minutes, no cost). <a href="/integrations#src-youtube">The exact steps</a>. Paste the key here and it is checked with YouTube and stored encrypted. Pasting a link above works without it.
        <div className="row" style={{ gap: 8, marginTop: 8, flexWrap: "wrap" }}><input type="password" autoComplete="off" aria-label="YouTube Data API key" placeholder="YouTube Data API key" value={key} onChange={(e) => setKey(e.target.value)} style={{ flex: "1 1 260px" }} /><button disabled={busy !== null || key.trim().length < 20} onClick={() => void run("key", async () => { await api("/api/settings/youtube", { method: "POST", json: { key: key.trim() } }); setKey(""); router.refresh(); })}>{busy === "key" ? "Checking with YouTube…" : "Check and save"}</button></div>
      </div>}
      {err && <div className="msg err" role="alert">{err}</div>}
      {found && (found.length
        ? <><p className="small muted" style={{ marginTop: 14 }}>{found.length} videos from the YouTube Data API, most viewed first, read {new Date(when).toLocaleString()}. Nothing is generated until you choose one.</p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 14 }}>{found.map((v) => <ReferenceCard key={v.externalId} brandId={brandId} r={{ id: null, platform: "youtube", url: v.url, externalId: v.externalId, title: v.title, author: v.author, publishedAt: v.publishedAt, seconds: v.seconds, views: v.views, likes: v.likes, comments: v.comments, source: "YouTube" }} />)}</div></>
        : <p className="msg" role="status" style={{ marginTop: 14 }}>YouTube found no video for these filters. Widen the dates or remove the minimum views.</p>)}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// GENERATE
// ---------------------------------------------------------------------------------------------
export interface OutputOption { id: string; label: string; built: boolean; why: string | null }
export function GenerateForm({ brandId, referenceId, outputs, styles, canWrite, canRender, writeWhy, renderWhy, running }: { brandId: string; referenceId: string | null; outputs: OutputOption[]; styles: Array<[string, string]>; canWrite: boolean; canRender: boolean; writeWhy: string; renderWhy: string; running: string | null }) {
  const router = useRouter(), { busy, err, run } = useBusy(), [writer, setWriter] = useState<"app" | "assistant">(canWrite ? "app" : "assistant"), ready = canWrite || writer === "assistant";
  const [how, setHow] = useState(""), [lang, setLang] = useState<"en" | "it" | "both">("both"), [pick, setPick] = useState<string[]>(["instagram_reel"]), [style, setStyle] = useState(styles[0]?.[0] ?? "explained");
  const toggle = (id: string) => setPick((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id])), wantsVideo = pick.some((p) => /reel|video|short/.test(p)), pieces = pick.length * (lang === "both" ? 2 : 1);
  return (
    <form onSubmit={(e) => { e.preventDefault(); void run("go", async () => { const r = await api<{ campaignId: string }>("/api/create", { method: "POST", json: { brandId, referenceId, how, languages: lang === "both" ? ["en", "it"] : [lang], outputs: pick, style, writer } }); router.push(`/autopilot/${r.campaignId}`); }); }}>
      <label htmlFor="gen-how" style={{ fontSize: 18, fontWeight: 600 }}>How would you like to create your version?</label>
      <textarea id="gen-how" rows={3} maxLength={400} value={how} onChange={(e) => setHow(e.target.value)} placeholder="Create our own version of this tutorial. Make it more explanatory, use original demonstrations. (Leave empty and AI Brain proposes an original adaptation.)" style={{ marginTop: 8 }} />
      <fieldset style={{ border: 0, padding: 0, margin: "14px 0 0" }}><legend style={{ fontWeight: 600 }}>Language</legend>
        <div className="row" style={{ gap: 14, flexWrap: "wrap", marginTop: 6 }}>{([["en", "English"], ["it", "Italian"], ["both", "Both languages"]] as const).map(([v, l]) => <label key={v} style={{ display: "inline-flex", gap: 6, alignItems: "center" }}><input type="radio" name="gen-lang" checked={lang === v} onChange={() => setLang(v)} />{l}</label>)}</div>
      </fieldset>
      <fieldset style={{ border: 0, padding: 0, margin: "14px 0 0" }}><legend style={{ fontWeight: 600 }}>What to make (choose one or more)</legend>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 8, marginTop: 6 }}>{outputs.map((o) => <label key={o.id} className="card" style={{ display: "flex", gap: 8, alignItems: "flex-start", padding: 10, opacity: o.built ? 1 : 0.6 }}><input type="checkbox" disabled={!o.built} checked={pick.includes(o.id)} onChange={() => toggle(o.id)} /><span>{o.label}{!o.built && <span className="small muted" style={{ display: "block" }}>{o.why}</span>}</span></label>)}</div>
      </fieldset>
      {wantsVideo && <div style={{ marginTop: 14 }}><label htmlFor="gen-style" style={{ fontWeight: 600 }}>How the video is made</label><select id="gen-style" value={style} onChange={(e) => setStyle(e.target.value)} style={{ marginTop: 6 }}>{styles.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>}
      <fieldset style={{ border: 0, padding: 0, margin: "14px 0 0" }}><legend style={{ fontWeight: 600 }}>Who writes it</legend>
        <div style={{ display: "grid", gap: 6, marginTop: 6 }}>
          <label style={{ display: "flex", gap: 8, alignItems: "flex-start" }}><input type="radio" name="gen-writer" checked={writer === "assistant"} onChange={() => setWriter("assistant")} /><span>My Claude or ChatGPT, on my own subscription<span className="small muted" style={{ display: "block" }}>A connected assistant continues by itself; with any other chat you copy and paste. No cost here.</span></span></label>
          <label style={{ display: "flex", gap: 8, alignItems: "flex-start", opacity: canWrite ? 1 : 0.6 }}><input type="radio" name="gen-writer" disabled={!canWrite} checked={writer === "app"} onChange={() => setWriter("app")} /><span>The model set in AI settings<span className="small muted" style={{ display: "block" }}>{canWrite ? "Works on its own from start to finish." : <>{writeWhy} <a href="/ai">Open AI settings</a>.</>}</span></span></label>
        </div></fieldset>
      {wantsVideo && !canRender && <div className="msg" role="status" style={{ marginTop: 12 }}>{renderWhy} The scripts will be written and will wait; the videos are made when a worker is online. <a href="/computer">Workers</a>.</div>}
      {running && <div className="msg" role="status" style={{ marginTop: 12 }}>Something is already being made in this workspace. <a href={`/autopilot/${running}`}>Open it</a>; a new one can start when it has finished.</div>}
      <div className="row" style={{ gap: 12, marginTop: 16, alignItems: "center", flexWrap: "wrap" }}>
        <button className="primary" style={{ fontSize: 17, padding: "12px 26px" }} disabled={busy !== null || !pick.length || !ready || Boolean(running) || (writer === "assistant" && !referenceId && how.trim().length < 3)}>{busy ? "Starting…" : "Generate"}</button>
        <span className="small muted">{pieces} piece{pieces === 1 ? "" : "s"}. Progress, failures and results appear on the next screen. Nothing is published.</span>
      </div>
      {err && <div className="msg err" role="alert">{err}</div>}
    </form>
  );
}

/** Stops one generation that is still working. Nothing already made is deleted. */
export function StopGeneration({ id }: { id: string }) {
  const router = useRouter(), { busy, err, run } = useBusy();
  return <p className="small"><button disabled={busy !== null} onClick={() => { if (window.confirm("Stop this generation? What is already made stays.")) void run("stop", async () => { await api(`/api/campaigns/${id}/cancel`, { method: "POST" }); router.refresh(); }); }}>{busy ? "Stopping…" : "Stop this generation"}</button>{err ? <span className="msg err" role="alert" style={{ marginLeft: 8 }}>{err}</span> : null}</p>;
}

// ---------------------------------------------------------------------------------------------
// EDIT
// ---------------------------------------------------------------------------------------------
type Leaf = { path: Array<string | number>; value: string };
const leaves = (x: unknown, path: Array<string | number> = []): Leaf[] => typeof x === "string" ? [{ path, value: x }] : Array.isArray(x) ? x.flatMap((v, i) => leaves(v, [...path, i])) : x && typeof x === "object" ? Object.entries(x).flatMap(([k, v]) => (k === "data" || k === "beat" || k === "kind" || k === "step" || k === "mode" ? [] : leaves(v, [...path, k]))) : [];
const setAt = (x: unknown, path: Array<string | number>, v: string): unknown => { if (!path.length) return v; const [h, ...t] = path; if (Array.isArray(x)) return x.map((e, i) => (i === h ? setAt(e, t, v) : e)); return { ...(x as Record<string, unknown>), [h as string]: setAt((x as Record<string, unknown>)[h as string], t, v) }; };
const nameOf = (p: Array<string | number>) => p.map((s) => (typeof s === "number" ? `${s + 1}` : s === "say" ? "narration" : s === "chip" ? "label on screen" : s)).join(" › ");
interface Version { version: number; current: boolean; text?: string; caption?: string; title?: string; model?: string; at?: string }

/** Everything the owner can do to one finished piece: say what to change, edit the words, look at earlier versions and bring one back, download. */
export function EditPiece({ id, status, content, video, canChange }: { id: string; status: string; content: unknown; video: string | null; canChange: boolean }) {
  const router = useRouter(), { busy, err, run } = useBusy();
  const [note, setNote] = useState(""), [open, setOpen] = useState<"" | "words" | "versions">(""), [draft, setDraft] = useState<unknown>(content), [versions, setVersions] = useState<Version[] | null>(null), [side, setSide] = useState<number | null>(null), [done, setDone] = useState<string | null>(null);
  const fields = leaves(draft), ok = (m: string) => { setDone(m); router.refresh(); };
  const load = () => run("versions", async () => { const r = await api<{ versions: Version[] }>(`/api/campaigns/items/${id}/versions`); setVersions(r.versions); setSide(r.versions.length > 1 ? r.versions[r.versions.length - 2]!.version : null); });
  const cur = versions?.find((v) => v.current), other = versions?.find((v) => v.version === side);
  if (!canChange) return <p className="small muted">{status === "scheduled" || status === "published" ? "This piece is scheduled or published. To change it, cancel its post first." : "This piece is being made. It can be changed when it is finished."}</p>;
  return (
    <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
      <form onSubmit={(e) => { e.preventDefault(); void run("change", async () => { await api(`/api/campaigns/items/${id}/rewrite`, { method: "POST", json: { note } }); setNote(""); ok("Being written again with your change. This version is kept."); }); }}>
        <label htmlFor={`chg-${id}`} style={{ fontWeight: 600 }}>Tell AI what you want to change</label>
        <div className="row" style={{ gap: 8, marginTop: 6, flexWrap: "wrap", alignItems: "flex-start" }}>
          <textarea id={`chg-${id}`} rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Make the introduction more engaging. Explain this for beginners. Replace scene three. Use a faster rhythm." style={{ flex: "1 1 320px" }} />
          <button className="primary" disabled={busy !== null || note.trim().length < 4}>{busy === "change" ? "Sending…" : "Change it"}</button>
        </div>
      </form>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <button onClick={() => setOpen(open === "words" ? "" : "words")} aria-expanded={open === "words"}>Edit the words</button>
        <button onClick={() => { const next = open === "versions" ? "" : "versions"; setOpen(next); if (next && !versions) void load(); }} aria-expanded={open === "versions"}>Versions</button>
        <button disabled={busy !== null} onClick={() => void run("regen", async () => { await api(`/api/campaigns/items/${id}/rewrite`, { method: "POST", json: {} }); ok("A different version is being written. This one is kept."); })}>{busy === "regen" ? "Starting…" : "Regenerate"}</button>
        {video && <a className="btn" href={`/api/media/${video}`} download>Download MP4</a>}
      </div>
      {open === "words" && <form onSubmit={(e) => { e.preventDefault(); void run("save", async () => { await api(`/api/campaigns/items/${id}/content`, { method: "PUT", json: { content: draft } }); setOpen(""); ok("Saved as a new version. It is being checked and, for a video, made again."); }); }} style={{ display: "grid", gap: 8 }}>
        <p className="small muted" style={{ margin: 0 }}>Script, narration, labels on screen, caption and description. Saving keeps the present version and runs the same checks as for a written piece.</p>
        {fields.map((f) => <div key={f.path.join(".")}><label htmlFor={`f-${id}-${f.path.join("-")}`} className="small">{nameOf(f.path)}</label><textarea id={`f-${id}-${f.path.join("-")}`} rows={f.value.length > 90 ? 3 : 1} value={f.value} onChange={(e) => setDraft(setAt(draft, f.path, e.target.value))} /></div>)}
        <div className="row" style={{ gap: 8 }}><button className="primary" disabled={busy !== null}>{busy === "save" ? "Saving…" : "Save as a new version"}</button><button type="button" onClick={() => { setDraft(content); setOpen(""); }}>Discard my edits</button></div>
      </form>}
      {open === "versions" && <div>
        {!versions && <p className="small muted">Reading the versions…</p>}
        {versions && versions.length <= 1 && <p className="small muted">This is the first version. Earlier versions appear here after a change, and any of them can be brought back.</p>}
        {versions && versions.length > 1 && <>
          <div className="row" style={{ gap: 8, alignItems: "center", flexWrap: "wrap" }}><label htmlFor={`cmp-${id}`}>Compare the present version with</label><select id={`cmp-${id}`} value={side ?? ""} onChange={(e) => setSide(Number(e.target.value))}>{versions.filter((v) => !v.current).map((v) => <option key={v.version} value={v.version}>Version {v.version}{v.at ? ` (${new Date(v.at).toLocaleString()})` : ""}</option>)}</select>
            {other && <button disabled={busy !== null} onClick={() => void run("restore", async () => { await api(`/api/campaigns/items/${id}/versions`, { method: "POST", json: { version: other.version } }); setVersions(null); setOpen(""); ok(`Version ${other.version} is being brought back. The present version is kept, so this can be undone.`); })}>{busy === "restore" ? "Restoring…" : `Restore version ${other.version}`}</button>}</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 12, marginTop: 8 }}>
            {[other, cur].map((v, k) => v ? <div key={k} className="card" style={{ padding: 12 }}><b>{v.current ? `Present version (${v.version})` : `Version ${v.version}`}</b><p className="small muted" style={{ margin: "2px 0 6px" }}>{v.model}</p><p className="small" style={{ whiteSpace: "pre-wrap", margin: 0 }}>{v.text}</p>{v.caption ? <p className="small muted" style={{ whiteSpace: "pre-wrap" }}>{v.caption}</p> : null}</div> : null)}
          </div></>}
      </div>}
      {done && <div className="msg ok" role="status">{done}</div>}
      {err && <div className="msg err" role="alert">{err}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// PUBLISH
// ---------------------------------------------------------------------------------------------
export interface PubAccount { id: string; provider: string; displayName: string | null; username: string | null; status: string; connected: boolean }
export interface PubPiece { id: string; campaignId: string; platform: string; provider: string; label: string; language: string; status: string; title: string; scheduledFor: string | null; postId: string | null; publishable: boolean; why: string | null; receipts: Array<{ status: string; url: string | null; remoteId: string | null; error: string | null; at: string | null }> }
interface Rehearsed { itemId: string; accountId: string; wouldSend: boolean; why: string | null; text: string | null; media: number; at: string | null }
/** A wall-clock time in a named zone, as an instant. The owner's device may be in another zone; Europe/Rome is the default. */
function zoned(local: string, zone: string): string { const [d, t] = local.split("T"), [y, m, day] = d!.split("-").map(Number), [h, min] = t!.split(":").map(Number), guess = Date.UTC(y!, m! - 1, day!, h!, min!); const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(guess)).map((x) => [x.type, x.value])); const shown = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute)); return new Date(guess - (shown - guess)).toISOString(); }

export function PublishBoard({ brandId, zone, accounts, pieces, paused: stopped, hold }: { brandId: string; zone: string; accounts: PubAccount[]; pieces: PubPiece[]; paused: boolean; hold: { at: string; why: string } | null }) {
  const router = useRouter(), { busy, err, run } = useBusy(), paused = stopped || hold !== null;
  const setHold = (on: boolean) => run("hold", async () => { await api("/api/publish/hold", { method: "POST", json: { on } }); router.refresh(); });
  const open = pieces.filter((p) => p.status === "ready" || p.status === "approved");
  const [pick, setPick] = useState<Record<string, string>>({}), [at, setAt] = useState<Record<string, string>>({}), [on, setOn] = useState<Record<string, boolean>>({}), [seen, setSeen] = useState<Rehearsed[] | null>(null), [note, setNote] = useState<Record<string, string>>({});
  const rowsOf = (ids: string[]) => ids.filter((a) => pick[a]).map((a) => ({ accountId: a, itemId: pick[a]!, at: at[a] ? zoned(at[a]!, zone) : null }));
  const send = (accountId: string, mode: "now" | "schedule" | "draft") => run(`${mode}:${accountId}`, async () => {
    const itemId = pick[accountId]; if (!itemId) throw new Error("Choose what to post on this account first.");
    if (mode === "schedule" && !at[accountId]) throw new Error("Choose a date and time first.");
    const when = mode === "now" ? new Date(Date.now() + 90_000).toISOString() : mode === "schedule" ? zoned(at[accountId]!, zone) : undefined;
    await api(`/api/campaigns/items/${itemId}`, { method: "POST", json: { decision: "approve", ...(when ? { accountId, scheduledAt: when, timezone: zone } : {}) } });
    setNote((n) => ({ ...n, [accountId]: mode === "draft" ? "Saved as an approved draft. Nothing is scheduled." : mode === "now" ? "Queued to go out within two minutes. The receipt appears below when the network confirms it." : "Scheduled. The receipt appears below when the network confirms it." })); router.refresh();
  });
  const chosen = accounts.filter((a) => on[a.id] && pick[a.id]).map((a) => a.id);
  return (
    <div style={{ display: "grid", gap: 14 }}>
      {hold ? <div className="msg err" role="status"><b>Publishing is on hold for the whole app.</b> {hold.why}. Scheduled posts stay in the queue and nothing goes out. A post whose time passed more than six hours ago asks you first.
        <div style={{ marginTop: 8 }}><button disabled={busy !== null} onClick={() => { if (window.confirm("Allow publishing again? Posts that are due go out within a minute.")) void setHold(false); }}>{busy === "hold" ? "Working…" : "Allow publishing"}</button></div></div>
        : <div className="row small muted" style={{ gap: 10, alignItems: "center" }}>Publishing is allowed. <button disabled={busy !== null} onClick={() => void setHold(true)}>{busy === "hold" ? "Working…" : "Hold everything"}</button></div>}
      {stopped && <div className="msg err" role="alert">Autopilot is stopped for this workspace: nothing can be scheduled until you resume it in Autopilot.</div>}
      {!accounts.length && <div className="msg" role="status">No social account is connected to this workspace yet. <a href="/connections">Connect an account</a>; your finished pieces wait here.</div>}
      {accounts.map((a) => { const fits = open.filter((p) => p.provider === a.provider); return (
        <section key={a.id} className="card">
          <div className="row" style={{ justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
            <label style={{ display: "inline-flex", gap: 8, alignItems: "center", fontWeight: 600 }}><input type="checkbox" checked={Boolean(on[a.id])} disabled={!a.connected} onChange={(e) => setOn({ ...on, [a.id]: e.target.checked })} aria-label={`Include ${a.displayName ?? a.provider} in Publish all selected`} />{NAME[a.provider] ?? a.provider}: {a.displayName ?? a.username ?? a.id}</label>
            <span className={`badge ${a.connected ? "ok" : "err"}`}>{a.connected ? "Connected" : `Not connected (${a.status})`}</span>
          </div>
          {!a.connected ? <p className="small">Reconnect this account in <a href="/connections">Social connections</a> before posting to it.</p> : !fits.length ? <p className="small muted">No finished piece for {NAME[a.provider] ?? a.provider} yet. <a href="/discover">Find a reference</a> and generate one.</p> : <>
            <div className="row" style={{ gap: 10, flexWrap: "wrap", alignItems: "end", marginTop: 8 }}>
              <div style={{ flex: "2 1 280px" }}><label htmlFor={`pp-${a.id}`}>What to post</label><select id={`pp-${a.id}`} value={pick[a.id] ?? ""} onChange={(e) => setPick({ ...pick, [a.id]: e.target.value })}><option value="">Choose a piece…</option>{fits.map((p) => <option key={p.id} value={p.id} disabled={!p.publishable || Object.entries(pick).some(([acc, it]) => it === p.id && acc !== a.id)}>{p.label} · {p.language.toUpperCase()} · {p.title}{p.publishable ? "" : " (export only)"}</option>)}</select></div>
              <div><label htmlFor={`pt-${a.id}`}>Date and time ({zone})</label><input id={`pt-${a.id}`} type="datetime-local" value={at[a.id] ?? ""} onChange={(e) => setAt({ ...at, [a.id]: e.target.value })} /></div>
            </div>
            <div className="row" style={{ gap: 8, flexWrap: "wrap", marginTop: 10 }}>
              <button className="primary" disabled={busy !== null || !pick[a.id] || paused} onClick={() => { if (window.confirm(`Post this now on ${a.displayName ?? a.provider}? It goes out publicly within two minutes.`)) void send(a.id, "now"); }}>Post now</button>
              <button disabled={busy !== null || !pick[a.id] || !at[a.id] || paused} onClick={() => void send(a.id, "schedule")}>Schedule</button>
              <button disabled={busy !== null || !pick[a.id]} onClick={() => void send(a.id, "draft")}>Save draft</button>
              {pick[a.id] && <a className="btn" href={`/autopilot/${fits.find((p) => p.id === pick[a.id])?.campaignId}`}>Look at it again</a>}
            </div>
            {note[a.id] && <p className="small" role="status" style={{ marginBottom: 0 }}>{note[a.id]}</p>}</>}
        </section>); })}
      {accounts.length > 0 && <div className="row" style={{ gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <button disabled={busy !== null || !rowsOf(accounts.map((a) => a.id)).length} onClick={() => void run("rehearse", async () => { const r = await api<{ rows: Rehearsed[] }>("/api/publish/rehearse", { method: "POST", json: { brandId, rows: rowsOf(accounts.map((a) => a.id)) } }); setSeen(r.rows); })}>{busy === "rehearse" ? "Checking…" : "Rehearse (sends nothing)"}</button>
        <button className="primary" disabled={busy !== null || !chosen.length || paused} onClick={() => { if (!window.confirm(`Publish to ${chosen.length} selected account${chosen.length === 1 ? "" : "s"}? Accounts with a date are scheduled; the others go out within two minutes.`)) return; void (async () => { for (const id of chosen) await send(id, at[id] ? "schedule" : "now"); })(); }}>Publish all selected ({chosen.length})</button>
      </div>}
      {err && <div className="msg err" role="alert">{err}</div>}
      {seen && <div className="card"><h3 style={{ marginTop: 0 }}>Rehearsal: nothing was created and nothing was sent</h3>
        <div className="table-wrap"><table><thead><tr><th>Account</th><th>Would it go?</th><th>When</th><th>What would be sent</th></tr></thead><tbody>{seen.map((r) => { const a = accounts.find((x) => x.id === r.accountId); return <tr key={r.accountId}><td>{a?.displayName ?? r.accountId}</td><td><span className={`badge ${r.wouldSend ? "ok" : "err"}`}>{r.wouldSend ? "Yes" : "No"}</span>{r.why ? <div className="small">{r.why}</div> : null}</td><td className="small">{r.at ? new Date(r.at).toLocaleString("en-GB", { timeZone: zone }) + ` (${zone})` : r.wouldSend ? "Within two minutes of pressing Post now" : "—"}</td><td className="small" style={{ whiteSpace: "pre-wrap", maxWidth: 420 }}>{r.text ? `${r.text.slice(0, 400)}${r.text.length > 400 ? "…" : ""}` : "—"}{r.media ? <div className="muted">{r.media} file{r.media === 1 ? "" : "s"} attached</div> : null}</td></tr>; })}</tbody></table></div></div>}
      <section><h2>Scheduled and published</h2>
        {!pieces.some((p) => p.status === "scheduled" || p.status === "published") ? <p className="muted">Nothing has been scheduled or published from here yet.</p> :
          <div className="table-wrap"><table><thead><tr><th>Piece</th><th>State</th><th>When</th><th>Receipt from the network</th></tr></thead><tbody>{pieces.filter((p) => p.status === "scheduled" || p.status === "published").map((p) => <tr key={p.id}><td>{p.label} · {p.language.toUpperCase()}<div className="small muted">{p.title}</div></td><td><span className={`badge ${p.status === "published" ? "ok" : ""}`}>{p.status === "published" ? "Published" : "Scheduled"}</span></td><td className="small">{p.scheduledFor ? new Date(p.scheduledFor).toLocaleString("en-GB", { timeZone: zone }) : "—"}</td><td className="small">{p.receipts.length ? p.receipts.map((r, k) => <div key={k}>{r.url ? <a href={r.url} target="_blank" rel="noreferrer noopener">Open the post</a> : r.remoteId ? `Post id ${r.remoteId}` : r.status === "failed" ? `Failed: ${r.error ?? "no reason given"}` : "No receipt yet: the network has not confirmed it"}</div>) : "No receipt yet"}{p.postId ? <div><a href={`/posts/${p.postId}`}>Details, retry or cancel</a></div> : null}</td></tr>)}</tbody></table></div>}
      </section>
    </div>
  );
}

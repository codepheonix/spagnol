"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./api";
import { uploadMedia } from "./MediaUploader";

export interface ClipView { id: string; mediaId: string; source: string; shows: string; steps?: number; seconds: number | null; author: string | null; sourceUrl: string | null; licence: string; creditRequired: boolean }
export interface StockSource { id: string; label: string; signup: string | null; ready: boolean }
interface Found { source: string; externalId: string; title: string; seconds: number; width: number; height: number; pageUrl: string; preview: string | null; author: string; licence: string }
const FROM: Record<string, string> = { upload: "Your upload", pexels: "Pexels", pixabay: "Pixabay", commons: "Wikimedia Commons", generated: "Made with AI" };

export function AddClip({ brandId }: { brandId: string }) {
  const router = useRouter(), file = useRef<HTMLInputElement>(null), log = useRef<HTMLInputElement>(null);
  const [f, setF] = useState({ name: "", shows: "", rights: "", licence: "", sourceUrl: "", author: "", credit: false });
  const [busy, setBusy] = useState<string | null>(null), [err, setErr] = useState<string | null>(null);
  const save = async () => {
    setErr(null); setBusy("Uploading…");
    try {
      const steps = log.current?.files?.[0] ? await log.current.files[0].text() : undefined;
      const m = await uploadMedia(brandId, file.current!.files![0]!); setBusy("Checking the clip…");
      await api("/api/footage", { method: "POST", json: { brandId, mediaId: m.id, shows: f.shows, rights: f.rights, ...(steps ? { steps } : {}), ...(f.rights === "licensed" ? { licence: f.licence, ...(f.sourceUrl ? { sourceUrl: f.sourceUrl } : {}), ...(f.author ? { author: f.author } : {}), creditRequired: f.credit } : {}) } });
      setF({ name: "", shows: "", rights: "", licence: "", sourceUrl: "", author: "", credit: false }); if (file.current) file.current.value = ""; if (log.current) log.current.value = ""; router.refresh();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  };
  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>Add your own clip</h2>
      <label htmlFor="clip-file">Video file</label>
      <input id="clip-file" ref={file} type="file" accept="video/mp4,video/quicktime,video/webm" onChange={(e) => setF({ ...f, name: e.target.files?.[0]?.name ?? "" })} />
      <label htmlFor="clip-log" style={{ marginTop: 10 }}>Log of actions, for a screen recording (optional)</label>
      <input id="clip-log" ref={log} type="file" accept="application/json,.json" />
      <p className="small muted" style={{ margin: "4px 0 0" }}>The recorder writes this file beside the video: every click and what appeared, with its time. With it the AI Brain can make a tutorial, and a script may describe only the steps in it.</p>
      <label htmlFor="clip-shows" style={{ marginTop: 10 }}>What does it show?</label>
      <input id="clip-shows" value={f.shows} onChange={(e) => setF({ ...f, shows: e.target.value })} placeholder="tiler laying bathroom tiles by hand, close" />
      <p className="small muted" style={{ margin: "4px 0 10px" }}>Plain English words work best: the script writer uses them to choose the right moment.</p>
      <label htmlFor="clip-rights">What allows you to use it?</label>
      <select id="clip-rights" value={f.rights} onChange={(e) => setF({ ...f, rights: e.target.value })}><option value="">Choose…</option><option value="mine">I filmed it, or my company did</option><option value="licensed">I have a licence for it</option></select>
      {f.rights === "licensed" && <>
        <label htmlFor="clip-licence" style={{ marginTop: 10 }}>Name of the licence</label><input id="clip-licence" value={f.licence} onChange={(e) => setF({ ...f, licence: e.target.value })} />
        <label htmlFor="clip-url" style={{ marginTop: 10 }}>Page it came from (optional)</label><input id="clip-url" type="url" value={f.sourceUrl} onChange={(e) => setF({ ...f, sourceUrl: e.target.value })} />
        <label htmlFor="clip-author" style={{ marginTop: 10 }}>Author (optional)</label><input id="clip-author" value={f.author} onChange={(e) => setF({ ...f, author: e.target.value })} />
        <label className="row small" style={{ gap: 8, marginTop: 10 }}><input type="checkbox" checked={f.credit} onChange={(e) => setF({ ...f, credit: e.target.checked })} /> The author must be named. The credit is added to the caption.</label>
      </>}
      {err && <div className="msg err" role="alert">{err}</div>}
      <button className="primary" style={{ marginTop: 12 }} disabled={Boolean(busy) || !f.name || f.shows.trim().length < 5 || !f.rights || (f.rights === "licensed" && !f.licence.trim())} onClick={() => void save()}>{busy ?? "Add clip"}</button>
    </div>
  );
}

export function StockSearch({ brandId, sources }: { brandId: string; sources: StockSource[] }) {
  const router = useRouter();
  const [source, setSource] = useState(sources.find((s) => s.ready)?.id ?? "pexels"), [q, setQ] = useState(""), [key, setKey] = useState(""), [found, setFound] = useState<{ q: string; clips: Found[] } | null>(null), [added, setAdded] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null), [err, setErr] = useState<string | null>(null);
  const s = sources.find((x) => x.id === source)!;
  const go = async (what: string, fn: () => Promise<void>) => { setBusy(what); setErr(null); try { await fn(); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); } };
  return (
    <div className="card" style={{ marginTop: 16 }}>
      <h2 style={{ marginTop: 0 }}>Find licensed stock</h2>
      <label htmlFor="stock-src">Library</label>
      <select id="stock-src" value={source} onChange={(e) => { setSource(e.target.value); setFound(null); }}>{sources.map((x) => <option key={x.id} value={x.id}>{x.label}{x.ready ? "" : x.signup ? " (needs a free key)" : " (off)"}</option>)}</select>
      {!s.ready && !s.signup ? <>
        <p className="small">{s.label} is a free library that needs no key. Only files in the public domain, CC0 or CC BY are used, and the author is credited in the caption. It is off until you turn it on.</p>
        <button className="primary" disabled={Boolean(busy)} onClick={() => void go("key", async () => { await api("/api/settings/stock", { method: "POST", json: { provider: s.id, on: true } }); router.refresh(); })}>{busy ? "Saving…" : `Turn on ${s.label}`}</button>
      </> : !s.ready ? <>
        <p className="small">Create a free key at <a href={s.signup!} target="_blank" rel="noreferrer">{s.label}</a> and save it here. It is stored encrypted.</p>
        <label htmlFor="stock-key">{s.label} API key</label><input id="stock-key" type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} />
        <button className="primary" style={{ marginTop: 8 }} disabled={Boolean(busy) || !key.trim()} onClick={() => void go("key", async () => { await api("/api/settings/stock", { method: "POST", json: { provider: s.id, key: key.trim() } }); setKey(""); router.refresh(); })}>{busy ? "Checking…" : "Save key"}</button>
      </> : <>
        <label htmlFor="stock-q" style={{ marginTop: 10 }}>What should the clip show?</label><input id="stock-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="shop owner checking phone" />
        <button className="primary" style={{ marginTop: 8 }} disabled={Boolean(busy) || q.trim().length < 2} onClick={() => void go("search", async () => { const r = await api<{ clips: Found[] }>(`/api/footage/stock?${new URLSearchParams({ brandId, source, q: q.trim() })}`); setFound({ q: q.trim(), clips: r.clips }); })}>{busy === "search" ? "Searching…" : `Search ${s.label}`}</button>
      </>}
      {err && <div className="msg err" role="alert">{err}</div>}
      {found && (found.clips.length ? <>
        <p className="small muted">Results from {s.label}.</p>
        <div className="table-wrap"><table><thead><tr><th>Clip</th><th>Length</th><th>Size</th><th>Licence</th><th></th></tr></thead><tbody>
          {found.clips.map((c) => <tr key={c.externalId}><td><a href={c.pageUrl} target="_blank" rel="noreferrer">{c.title || "Untitled"}</a><div className="small muted">by {c.author}</div></td><td>{c.seconds} s</td><td>{c.width}×{c.height}</td><td>{c.licence}</td><td><button className="small" disabled={Boolean(busy) || added.includes(c.externalId)} onClick={() => void go(c.externalId, async () => { await api("/api/footage/stock", { method: "POST", json: { brandId, source, q: found.q, externalId: c.externalId } }); setAdded((a) => [...a, c.externalId]); router.refresh(); })}>{added.includes(c.externalId) ? "Added" : busy === c.externalId ? "Copying…" : "Add"}</button></td></tr>)}
        </tbody></table></div></> : <p className="muted">Nothing found. Try simpler words.</p>)}
    </div>
  );
}

export function ClipGrid({ clips }: { clips: ClipView[] }) {
  const router = useRouter();
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 14 }}>
      {clips.map((c) => (
        <article className="card" key={c.id} style={{ padding: 12 }}>
          <video src={`/api/media/${c.mediaId}`} controls muted playsInline preload="metadata" style={{ width: "100%", aspectRatio: "9 / 14", objectFit: "cover", borderRadius: 10, background: "#000" }} />
          <p className="small" style={{ margin: "8px 0 4px" }}>{c.shows}</p>
          {c.steps ? <p className="small" style={{ margin: "0 0 4px" }}><span className="badge ok">Screen recording with {c.steps} logged actions</span></p> : null}
          <p className="small muted" style={{ margin: 0 }}>{FROM[c.source] ?? c.source}{c.seconds ? `, ${c.seconds.toFixed(1)} s` : ""}. {c.licence}{c.author ? `, ${c.author}` : ""}{c.sourceUrl ? <> (<a href={c.sourceUrl} target="_blank" rel="noreferrer">source</a>)</> : null}</p>
          <button className="small" style={{ marginTop: 8 }} onClick={() => { if (window.confirm("Take this clip out of the library? The file stays in the Media library.")) void api(`/api/footage/${c.id}`, { method: "DELETE" }).then(() => router.refresh()); }}>Remove</button>
        </article>
      ))}
    </div>
  );
}

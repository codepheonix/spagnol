"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./api";
import { uploadMedia } from "./MediaUploader";

export interface Shot { n: number; start: number; end: number; seconds: number; brightness: number; motion: number; faces: number | null; text: string | null; composition?: { detailTopMiddleBottom: number[]; centreOfDetail: number[]; colours: string[]; colourShares: number[] } | null }
export interface Analysis {
  observed: {
    format: { width: number; height: number; fps: number; seconds: number };
    editing: { shots: number; averageShotSeconds: number; cutsPer10s: number; firstCutAt: number | null };
    hook: { spoken: string | null; onScreen: string | null };
    shots: Shot[];
    sound: { tempoBpm: number | null; meanDb: number } | null;
    speech: { language: string; wordsPerMinute: number | null; speechShare: number | null; segments: Array<{ start: number; end: number; text: string }> } | null;
    notMeasured: string[]; limits?: string;
    narrative?: { sentences: Array<{ part: string; start: number; text: string; marks: string[] }>; seconds: Record<string, number>; questions: number; sentencesWithNumbers: number } | null;
    callsToAction?: Array<{ t: number; where: string; text: string }>;
    ending?: { lastSpoken: string | null; lastOnScreen: string | null; lastShotSeconds: number };
  };
  hypotheses: Array<{ hypothesis: string; basis: string; confidence: string }>;
}
export interface RefView { id: string; platform: string; url: string | null; title: string; author: string | null; rights: string; status: string; error: string | null; inspiration: boolean; hasFile: boolean; sheetMediaId: string | null; metrics: { views?: number; likes?: number; comments?: number; shares?: number; publishedAt?: string } | null; metricsSource: string | null; metricsAt: string | null; score: { value: number | null; parts: Record<string, number | null>; confidence: string; why: string }; analysis: Analysis | null }
interface Found { externalId: string; url: string; title: string; author: string; publishedAt: string; seconds: number | null; views: number | null; likes: number | null; comments: number | null }

const NAME: Record<string, string> = { youtube: "YouTube", tiktok: "TikTok", instagram: "Instagram", facebook: "Facebook", upload: "Your file" };
const num = (n: number | null | undefined) => (n === null || n === undefined ? "—" : new Intl.NumberFormat().format(n));
const at = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
const STATE: Record<string, string> = { saved: "Saved", queued: "Waiting for a worker", analysing: "Being analysed", analysed: "Analysed", failed: "Analysis failed" };

/** Paste a link, or add a file you may use. */
export function AddReference({ brandId }: { brandId: string }) {
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(""); const [rights, setRights] = useState("");
  const [m, setM] = useState({ views: "", likes: "", comments: "", date: "" });
  const [name, setName] = useState(""); const [busy, setBusy] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    setBusy("Saving…"); setErr(null);
    try {
      const f = file.current?.files?.[0]; let mediaId: string | undefined;
      if (f) { setBusy("Uploading…"); mediaId = (await uploadMedia(brandId, f)).id; }
      const n = (x: string) => (x.trim() === "" ? undefined : Math.max(0, Math.round(Number(x))));
      await api("/api/viral/references", { method: "POST", json: { brandId, ...(url.trim() ? { url: url.trim() } : {}), ...(mediaId ? { mediaId, rights, title: url.trim() ? undefined : f!.name } : {}), metrics: { views: n(m.views), likes: n(m.likes), comments: n(m.comments), ...(m.date ? { publishedAt: new Date(`${m.date}T12:00:00Z`).toISOString() } : {}) } } });
      setUrl(""); setRights(""); setName(""); setM({ views: "", likes: "", comments: "", date: "" }); if (file.current) file.current.value = "";
      router.refresh();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  };
  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>Add a reference</h2>
      <label htmlFor="ref-url">Link to a TikTok, Instagram, Facebook or YouTube video</label>
      <input id="ref-url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />
      <label htmlFor="ref-file" style={{ marginTop: 10 }}>Video file, to analyse the video itself</label>
      <input id="ref-file" ref={file} type="file" accept="video/mp4,video/quicktime" onChange={(e) => setName(e.target.files?.[0]?.name ?? "")} />
      {name && <>
        <label htmlFor="ref-rights" style={{ marginTop: 10 }}>What allows you to use this file?</label>
        <select id="ref-rights" value={rights} onChange={(e) => setRights(e.target.value)}><option value="">Choose…</option><option value="owned">I made it, or my company did</option><option value="licensed">I have the owner&apos;s permission or a licence</option></select>
      </>}
      <details style={{ margin: "10px 0" }}><summary className="small">Add its figures, for a score</summary>
        <div className="row" style={{ flexWrap: "wrap", gap: 10 }}>
          {(["views", "likes", "comments"] as const).map((k) => <div key={k}><label htmlFor={`ref-${k}`}>{k[0]!.toUpperCase() + k.slice(1)}</label><input id={`ref-${k}`} type="number" min={0} value={m[k]} onChange={(e) => setM({ ...m, [k]: e.target.value })} style={{ width: 130 }} /></div>)}
          <div><label htmlFor="ref-date">Published on</label><input id="ref-date" type="date" value={m.date} onChange={(e) => setM({ ...m, date: e.target.value })} /></div>
        </div>
      </details>
      {err && <div className="msg err" role="alert">{err}</div>}
      <button className="primary" disabled={Boolean(busy) || (!url.trim() && !name) || (Boolean(name) && !rights)} onClick={() => void save()}>{busy ?? "Save reference"}</button>
    </div>
  );
}

/** YouTube search through the official API: YouTube's own figures, in YouTube's order. */
export function Discover({ brandId, configured }: { brandId: string; configured: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState(""); const [region, setRegion] = useState("IT"); const [period, setPeriod] = useState("7d"); const [length, setLength] = useState("short");
  const [key, setKey] = useState(""); const [found, setFound] = useState<Found[] | null>(null); const [when, setWhen] = useState("");
  const [saved, setSaved] = useState<string[]>([]); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const go = async (fn: () => Promise<void>) => { setBusy(true); setErr(null); try { await fn(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  if (!configured) return (
    <div>
      <p className="small">Searching YouTube needs a free key from Google: in <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noreferrer">Google Cloud</a>, enable YouTube Data API v3, then create an API key under Credentials. No card is needed for the free daily quota.</p>
      <label htmlFor="yt-key">YouTube API key</label>
      <input id="yt-key" type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" spellCheck={false} />
      {err && <div className="msg err" role="alert">{err}</div>}
      <button className="primary" style={{ marginTop: 8 }} disabled={busy || !key.trim()} onClick={() => void go(async () => { await api("/api/settings/youtube", { method: "POST", json: { key: key.trim() } }); setKey(""); router.refresh(); })}>{busy ? "Checking…" : "Save key"}</button>
    </div>
  );
  return (
    <div>
      <div className="row" style={{ flexWrap: "wrap", gap: 10, alignItems: "end" }}>
        <div style={{ flex: "1 1 240px" }}><label htmlFor="yt-q">Topic</label><input id="yt-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="rifare il sito web" /></div>
        <div><label htmlFor="yt-r">Country</label><select id="yt-r" value={region} onChange={(e) => setRegion(e.target.value)}><option value="IT">Italy</option><option value="US">United States</option><option value="GB">United Kingdom</option><option value="DE">Germany</option><option value="FR">France</option><option value="ES">Spain</option></select></div>
        <div><label htmlFor="yt-p">Published in</label><select id="yt-p" value={period} onChange={(e) => setPeriod(e.target.value)}><option value="24h">Last 24 hours</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option><option value="90d">Last 90 days</option><option value="all">Any time</option></select></div>
        <div><label htmlFor="yt-l">Length</label><select id="yt-l" value={length} onChange={(e) => setLength(e.target.value)}><option value="short">Under 4 minutes</option><option value="any">Any</option></select></div>
        <button className="primary" disabled={busy || q.trim().length < 2} onClick={() => void go(async () => { const r = await api<{ videos: Found[]; at: string }>("/api/viral/discover", { method: "POST", json: { brandId, query: q, region, period, length } }); setFound(r.videos); setWhen(r.at); })}>{busy ? "Searching…" : "Search YouTube"}</button>
      </div>
      {err && <div className="msg err" role="alert">{err}</div>}
      {found && (found.length ? <>
        <p className="small muted">From YouTube, most viewed first, read {new Date(when).toLocaleString()}.</p>
        <div className="table-wrap"><table><thead><tr><th>Video</th><th>Views</th><th>Likes</th><th>Comments</th><th>Published</th><th></th></tr></thead><tbody>
          {found.map((v) => <tr key={v.externalId}><td><a href={v.url} target="_blank" rel="noreferrer">{v.title}</a><div className="small muted">{v.author}{v.seconds !== null ? ` · ${v.seconds} s` : ""}</div></td><td>{num(v.views)}</td><td>{num(v.likes)}</td><td>{num(v.comments)}</td><td>{new Date(v.publishedAt).toLocaleDateString()}</td>
            <td><button className="small" disabled={busy || saved.includes(v.externalId)} onClick={() => void go(async () => { await api("/api/viral/discover", { method: "PUT", json: { brandId, externalId: v.externalId } }); setSaved((s) => [...s, v.externalId]); router.refresh(); })}>{saved.includes(v.externalId) ? "Saved" : "Save"}</button></td></tr>)}
        </tbody></table></div>
      </> : <p className="muted">YouTube returned nothing for that topic and period. Try a longer period or other words.</p>)}
    </div>
  );
}

export function References({ refs }: { refs: RefView[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null); const [pick, setPick] = useState<string[]>([]);
  const active = refs.some((r) => ["queued", "analysing"].includes(r.status));
  useEffect(() => { if (!active) return; const t = setInterval(() => router.refresh(), 8_000); return () => clearInterval(t); }, [active, router]);
  const act = async (id: string, fn: () => Promise<unknown>) => { setBusy(id); setErr(null); try { await fn(); router.refresh(); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); } };
  const post = (id: string, action: string) => act(id, () => api(`/api/viral/references/${id}`, { method: "POST", json: { action } }));
  const chosen = refs.filter((r) => pick.includes(r.id) && r.analysis);
  return (
    <>
      {err && <div className="msg err" role="alert">{err}</div>}
      {chosen.length >= 2 && (
        <div className="card" style={{ marginBottom: 14 }}><h3 style={{ marginTop: 0 }}>Comparison</h3><div className="table-wrap"><table><thead><tr><th></th>{chosen.map((r) => <th key={r.id}>{r.title || NAME[r.platform]}</th>)}</tr></thead><tbody>
          {([["Length", (a) => `${a.observed.format.seconds} s`], ["Shots", (a) => String(a.observed.editing.shots)], ["Average shot", (a) => `${a.observed.editing.averageShotSeconds} s`], ["First cut", (a) => (a.observed.editing.firstCutAt === null ? "—" : `${a.observed.editing.firstCutAt} s`)], ["Words a minute", (a) => String(a.observed.speech?.wordsPerMinute ?? "—")], ["Music tempo", (a) => (a.observed.sound?.tempoBpm ? `${a.observed.sound.tempoBpm} BPM` : "—")]] as Array<[string, (a: Analysis) => string]>).map(([l, f]) => <tr key={l}><th>{l}</th>{chosen.map((r) => <td key={r.id}>{f(r.analysis!)}</td>)}</tr>)}
        </tbody></table></div></div>
      )}
      <div style={{ display: "grid", gap: 14 }}>
        {refs.map((r) => (
          <article className="card" key={r.id}>
            <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
              <h3 style={{ margin: 0 }}>{r.title || (r.url ? "Untitled video" : "Your file")}</h3>
              <span className={`badge ${r.status === "analysed" ? "ok" : ""}`}>{STATE[r.status] ?? r.status}</span>
            </div>
            <p className="small muted" style={{ margin: "4px 0 8px" }}>{NAME[r.platform] ?? r.platform}{r.author ? `, ${r.author}` : ""}{r.url ? <> · <a href={r.url} target="_blank" rel="noreferrer">Open the original</a></> : null}</p>
            {r.metrics && <p className="small" style={{ margin: "0 0 8px" }}>{num(r.metrics.views)} views, {num(r.metrics.likes)} likes, {num(r.metrics.comments)} comments <span className="muted">({r.metricsSource}{r.metricsAt ? `, ${new Date(r.metricsAt).toLocaleDateString()}` : ""})</span></p>}
            <p className="small" style={{ margin: "0 0 8px" }}><b>Score: {r.score.value ?? "—"}</b> <span className="muted">{r.score.why}{r.score.value !== null ? ` Confidence: ${r.score.confidence}.` : ""}</span></p>
            {r.error && <div className="msg err">{r.error}</div>}
            {r.analysis && <AnalysisView a={r.analysis} sheet={r.sheetMediaId} />}
            <div className="row" style={{ gap: 8, flexWrap: "wrap", marginTop: 10 }}>
              {r.analysis ? <>
                <a className="btn primary" href={`/studio?reference=${r.id}&variants=1`}>Create my version</a>
                <a className="btn" href={`/studio?reference=${r.id}&variants=3`}>Make three variants</a>
                <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={pick.includes(r.id)} onChange={(e) => setPick((p) => (e.target.checked ? [...p, r.id] : p.filter((x) => x !== r.id)))} /> Compare</label>
              </> : r.hasFile ? <button className="primary" disabled={busy === r.id || ["queued", "analysing"].includes(r.status)} onClick={() => void post(r.id, "analyse")}>Analyse video</button>
                : <span className="small muted">Only the public details are saved. To analyse the video, add a file you may use.</span>}
              <button disabled={busy === r.id} onClick={() => void post(r.id, r.inspiration ? "unsave" : "save")}>{r.inspiration ? "Remove from inspiration" : "Save as inspiration"}</button>
              <button className="danger" disabled={busy === r.id} onClick={() => { if (window.confirm("Delete this reference and its analysis?")) void act(r.id, () => api(`/api/viral/references/${r.id}`, { method: "DELETE" })); }}>Delete</button>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

function AnalysisView({ a, sheet }: { a: Analysis; sheet: string | null }) {
  const o = a.observed;
  return (
    <details open>
      <summary>Analysis</summary>
      {sheet && <img src={`/api/media/${sheet}`} alt="One frame from each shot" style={{ maxWidth: "100%", maxHeight: 620, borderRadius: 10, margin: "10px 0" }} />}
      <h4 style={{ margin: "10px 0 4px" }}>Measured in the video</h4>
      <p className="small">{o.format.seconds} s, {o.format.width}×{o.format.height}. {o.editing.shots} shots of {o.editing.averageShotSeconds} s on average, {o.editing.cutsPer10s} cuts every 10 s{o.editing.firstCutAt !== null ? `, first cut at ${o.editing.firstCutAt} s` : ""}. {o.speech ? `Speech covers ${Math.round((o.speech.speechShare ?? 0) * 100)}% of it${o.speech.wordsPerMinute ? ` at ${o.speech.wordsPerMinute} words a minute` : ""}.` : "No speech found."} {o.sound?.tempoBpm ? `Music near ${o.sound.tempoBpm} BPM.` : ""}</p>
      <p className="small"><b>First 3 seconds.</b> Said: {o.hook.spoken ? `“${o.hook.spoken}”` : "nothing"}. On screen: {o.hook.onScreen ? `“${o.hook.onScreen}”` : o.hook.onScreen === null ? "not measured" : "no readable text"}.</p>
      <details><summary className="small">Shot by shot</summary><div className="table-wrap"><table><thead><tr><th>Time</th><th>Length</th><th>Movement</th><th>Text on screen</th><th>Said</th></tr></thead><tbody>
        {o.shots.map((s) => <tr key={s.n}><td>{at(s.start)}</td><td>{s.seconds} s</td><td>{s.motion}</td><td>{s.text ?? "—"}</td><td>{o.speech?.segments.filter((x) => x.start < s.end && x.end > s.start).map((x) => x.text).join(" ") || "—"}</td></tr>)}
      </tbody></table></div></details>
      {o.shots.some((x) => x.composition) && <details><summary className="small">Composition of each shot</summary><div className="table-wrap"><table><thead><tr><th>Time</th><th>Where the detail is (top / middle / bottom)</th><th>Centre of detail</th><th>Main colours</th></tr></thead><tbody>
        {o.shots.filter((x) => x.composition).map((x) => { const c = x.composition!; return <tr key={x.n}><td>{at(x.start)}</td><td>{c.detailTopMiddleBottom.map((v) => `${Math.round(v * 100)}%`).join(" / ")}</td><td>{Math.round(c.centreOfDetail[0]! * 100)}% across, {Math.round(c.centreOfDetail[1]! * 100)}% down</td><td>{c.colours.map((h, i) => <span key={h + i} title={`${h}, ${Math.round((c.colourShares[i] ?? 0) * 100)}% of the picture`} style={{ display: "inline-block", width: 16, height: 16, borderRadius: 4, marginRight: 4, background: h, border: "1px solid rgba(128,128,128,.5)" }} />)}</td></tr>; })}
      </tbody></table></div><p className="small muted">Measured from edges and colours. It says where the picture is busy, not what it shows.</p></details>}
      {o.narrative && <details><summary className="small">Spoken structure</summary>
        <p className="small">Opening {o.narrative.seconds.opening ?? 0} s, middle {o.narrative.seconds.middle ?? 0} s, close {o.narrative.seconds.close ?? 0} s of speech. {o.narrative.questions} question{o.narrative.questions === 1 ? "" : "s"}, {o.narrative.sentencesWithNumbers} sentence{o.narrative.sentencesWithNumbers === 1 ? "" : "s"} with a figure.</p>
        <ul className="small" style={{ paddingLeft: 18 }}>{o.narrative.sentences.map((x, i) => <li key={i}><span className="muted">{at(x.start)} · {x.part}{x.marks.length ? ` · ${x.marks.join(", ")}` : ""}:</span> {x.text}</li>)}</ul>
        <p className="small muted">Parts are cut by time (first 3 seconds, last 15%); marks are word rules, not understanding.</p></details>}
      {o.callsToAction && <p className="small"><b>Requests to the viewer.</b> {o.callsToAction.length ? o.callsToAction.map((x) => `${at(x.t)} (${x.where}): “${x.text}”`).join("; ") : "None found by the phrase list."}</p>}
      {o.ending && <p className="small"><b>Ending.</b> Last words said: {o.ending.lastSpoken ? `“${o.ending.lastSpoken}”` : "none"}. Last shot: {o.ending.lastShotSeconds} s{o.ending.lastOnScreen ? `, on screen “${o.ending.lastOnScreen.slice(0, 140)}”` : ""}.</p>}
      <h4 style={{ margin: "10px 0 4px" }}>Possible reasons it works</h4>
      <p className="small muted" style={{ marginTop: 0 }}>Interpretations of the measurements above, not proof.</p>
      <ul className="small" style={{ paddingLeft: 18 }}>{a.hypotheses.map((h, i) => <li key={i}>{h.hypothesis} <span className="muted">Based on: {h.basis}. Confidence: {h.confidence}.</span></li>)}</ul>
      {o.limits && <p className="small muted">{o.limits}</p>}
      {o.notMeasured.length > 0 && <p className="small muted">Not measured: {o.notMeasured.join(", ")}.</p>}
    </details>
  );
}

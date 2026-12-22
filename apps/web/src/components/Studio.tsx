"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./api";

const EXAMPLE = "Tre motivi per cui il sito della tua azienda sta perdendo clienti. Video premium, tecnologico e professionale per PMI italiane, con invito a richiedere un'analisi gratuita del sito. @language:italian @duration:30s @format:9:16 @variants:3 @platform:instagram @platform:tiktok @goal:leads @audience:pmi-italiane";
const DISCOVER_EXAMPLE = "Trova i 20 video più visti sul rifacimento dei siti web in Italia e negli Stati Uniti questa settimana, scegli le tre idee più adatte e ricreale in modo originale in italiano per la mia azienda.";
const TAGS = ["@language:italian", "@language:english", "@duration:15s", "@duration:30s", "@duration:45s", "@format:9:16", "@format:1:1", "@format:4:5", "@format:16:9", "@variants:1", "@variants:3", "@variants:5", "@platform:instagram", "@platform:tiktok", "@goal:leads", "@style:cinematic"];

export interface StudioReference { id: string; title: string; seconds: number; shots: number }
const PICTURES = [["local", "Free, on my computer", "My own clips, my website filmed live, and app-style demonstrations."], ["stock", "Stock footage", "Adds licensed clips from the free libraries set up on Footage."], ["local_ai", "Local AI clips", "Uses clips made by an AI video model on my own graphics card."], ["external_ai", "Paid AI clips", "Uses AI clips I bought on Footage. Making a video never buys one."], ["hybrid", "Everything I have", "My clips first, then AI clips, then stock."]] as const;
type Pictures = (typeof PICTURES)[number][0];
interface VariantLite { id: string; index: number; hook: string; status: string; error: string | null; mediaId: string | null; thumbnailMediaId: string | null }
interface ProjectLite { id: string; prompt: string; status: string; error: string | null; createdAt: string; variants: VariantLite[] }

const STATUS: Record<string, string> = { planning: "Writing the plan", rendering: "Rendering", ready: "Ready for review", needs_footage: "Needs footage", failed: "Failed", queued: "Waiting", quality_check: "Checking", awaiting_approval: "Waiting for approval", approved: "Approved", scheduled: "Scheduled", rejected: "Rejected", cancelled: "Cancelled" };
const ACTIVE = ["planning", "rendering"];

/** AI Video Studio: write a brief (with optional @tags), get N rendered variants in the Approval Centre. */
export function StudioComposer({ brandId, aiReady, aiLabel, aiFree, computer, youtube, reference, startVariants }: { brandId: string; aiReady: boolean; aiLabel: string; aiFree: boolean; computer: "online" | "offline" | "none"; youtube: boolean; reference: StudioReference | null; startVariants: number }) {
  const router = useRouter();
  const [mode, setMode] = useState<"prompt" | "reference" | "discover" | "template">(reference ? "reference" : "prompt");
  const [prompt, setPrompt] = useState(reference ? `@variants:${startVariants} ` : "");
  const [storyboard, setStoryboard] = useState("");
  const [pictures, setPictures] = useState<Pictures>("hybrid");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [projects, setProjects] = useState<ProjectLite[]>([]);

  const load = useCallback(async () => {
    const r = await api<{ projects: ProjectLite[] }>(`/api/studio/projects?brandId=${encodeURIComponent(brandId)}`);
    setProjects(r.projects);
    return r.projects;
  }, [brandId]);
  useEffect(() => { void load().catch(() => undefined); }, [load]);
  const active = projects.some((p) => ACTIVE.includes(p.status));
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => { void load().then((ps) => { if (!ps.some((p) => ACTIVE.includes(p.status))) router.refresh(); }).catch(() => undefined); }, 8_000);
    return () => clearInterval(t);
  }, [active, load, router]);

  const generate = async () => {
    setBusy(true); setErr(null);
    try {
      await api("/api/studio/projects", { method: "POST", json: { brandId, prompt, engine: mode === "template" ? "template" : "footage", mode: pictures, discover: mode === "discover", ...(mode === "reference" && reference ? { referenceId: reference.id } : {}), ...(storyboard.trim() && mode !== "discover" ? { storyboard } : {}) } });
      setPrompt("");
      setStoryboard("");
      await load();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const resume = async (id: string) => { setErr(null); try { await api(`/api/studio/variants/${id}/resume`, { method: "POST" }); await load(); } catch (e) { setErr((e as Error).message); } };
  const addTag = (t: string) => setPrompt((p) => `${p.trim()} ${t}`.trim());

  return (
    <>
      <div className="card">
        <fieldset style={{ border: 0, padding: 0, margin: "0 0 14px" }}>
          <legend style={{ fontWeight: 700, marginBottom: 6 }}>How do you want to start?</legend>
          {([["prompt", "From my brief", "Moving scenes, a natural voice, music and subtitles."], ["reference", "From an analysed video", reference ? `Follows the pace of “${reference.title || "your reference"}” (${Math.round(reference.seconds)} s, ${reference.shots} shots) with an original idea and words.` : "Open Viral Intelligence and press Create my version on an analysed video."], ["discover", "From what is popular now", youtube ? "Searches YouTube first, then makes original videos from the strongest ideas." : "Needs a free YouTube key, added on Viral Intelligence."], ["template", "Quick text video", "Animated text only, no voice. Made by the server, no computer needed."]] as const).map(([k, l, d]) => (
            <label key={k} className="row" style={{ gap: 10, alignItems: "flex-start", padding: "6px 0" }}>
              <input type="radio" name="studio-mode" value={k} checked={mode === k} disabled={(k === "reference" && !reference) || (k === "discover" && !youtube)} onChange={() => setMode(k)} style={{ marginTop: 4 }} />
              <span><b>{l}</b><br /><span className="small muted">{d}</span></span>
            </label>
          ))}
        </fieldset>
        {mode !== "template" && computer !== "online" && <div className="msg" role="status">{computer === "none" ? <>These videos are filmed on your own computer. <a href="/computer">Set it up</a> first, or choose Quick text video.</> : <>Your computer is offline. The videos will wait and start when it is back. <a href="/computer">See its status</a></>}</div>}
        {mode !== "template" && <div style={{ marginBottom: 12 }}>
          <label htmlFor="studio-pictures">Where the pictures come from</label>
          <select id="studio-pictures" value={pictures} onChange={(e) => setPictures(e.target.value as Pictures)}>{PICTURES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <p className="small muted" style={{ margin: "4px 0 0" }}>{PICTURES.find(([k]) => k === pictures)![2]} Clips are kept on <a href="/footage">Footage</a>. If nothing fits a scene, the video waits and tells you what is missing.</p>
        </div>}
        <label htmlFor="studio-prompt">{mode === "discover" ? "What should it look for, and make?" : "What should the videos say?"}</label>
        <textarea id="studio-prompt" rows={5} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Describe the video in your own words. Add @tags for format, length, language and how many versions." />
        <div className="row" style={{ flexWrap: "wrap", gap: 6, marginTop: 8 }}>
          {TAGS.map((t) => <button key={t} type="button" className="small" onClick={() => addTag(t)}>{t}</button>)}
          <button type="button" className="small" onClick={() => setPrompt(mode === "discover" ? DISCOVER_EXAMPLE : EXAMPLE)}>Use the example brief</button>
        </div>
        <p className="small muted" style={{ marginBottom: 8 }}>
          The plan is written by {aiLabel}{aiFree ? ", at no cost" : " (a small text cost on that key)"}. Making the video is free. Nothing is posted until you approve it.
        </p>
        {mode !== "discover" && <details style={{ marginBottom: 10 }}>
          <summary className="small">Use my own storyboard instead of the AI (free)</summary>
          <label htmlFor="studio-storyboard" className="small">Storyboard (JSON: {mode === "template" ? "variants with hook, scenes, cta, captions, hashtags" : "variants with beats, captions, hashtags"})</label>
          <textarea id="studio-storyboard" rows={6} value={storyboard} onChange={(e) => setStoryboard(e.target.value)} spellCheck={false} placeholder='{"variants":[{"hook":"…","scenes":[{"title":"…","subtitle":"…","seconds":7}],"cta":"…","captionInstagram":"…","captionTiktok":"…","hashtags":["#…"]}]}' />
        </details>}
        {err && <div className="msg err" role="alert">{err}</div>}
        <button className="primary" disabled={busy || (!aiReady && !storyboard.trim()) || prompt.trim().length < 5} onClick={() => void generate()}>{busy ? "Starting…" : "Generate videos"}</button>
        {!aiReady && !storyboard.trim() && <p className="small" style={{ marginBottom: 0 }}>Set up an AI provider and model in <a href="/settings">Settings → AI drafts</a> first, or paste a storyboard.</p>}
      </div>

      <h2 style={{ marginTop: 28 }}>Recent projects</h2>
      {!projects.length && <p className="muted">No video yet. Write a brief above — or use the example — and press Generate videos.</p>}
      {projects.map((p) => (
        <div className="card" key={p.id} style={{ marginBottom: 10 }}>
          <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
            <strong>{STATUS[p.status] ?? p.status}</strong>
            <span className="small muted">{new Date(p.createdAt).toLocaleString()}</span>
          </div>
          <p className="small" style={{ margin: "6px 0" }}>{p.prompt.length > 220 ? `${p.prompt.slice(0, 220)}…` : p.prompt}</p>
          {p.error && <div className="msg err">{p.error}</div>}
          {p.variants.length > 0 && (
            <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
              {p.variants.map((v) => <li key={v.id}>Version {v.index + 1}: {v.hook} — <b>{STATUS[v.status] ?? v.status}</b>{v.error ? ` (${v.error})` : ""}{v.status === "needs_footage" && <> <a href="/footage">Add a clip</a> <button className="small" onClick={() => void resume(v.id)}>Look again</button></>}</li>)}
            </ul>
          )}
          {p.status === "ready" && <p style={{ marginBottom: 0 }}><a href="/approvals">Review them in the Approval Centre</a></p>}
        </div>
      ))}
    </>
  );
}

export interface AccountOption { id: string; label: string; provider: string }
export interface VariantView {
  id: string; projectId: string; index: number; status: string; hook: string; angle: string; script: string;
  scenes: Array<{ title: string; subtitle: string; seconds: number }>; cta: string; ctaSub: string | null;
  captions: { instagram?: string; tiktok?: string }; hashtags: string[]; mediaId: string | null; thumbnailMediaId: string | null;
  qc: { ok: boolean; checks: Array<{ name: string; ok: boolean; detail: string }> } | null; error: string | null;
  suggestedTimes: Array<{ platform: string; weekday: number; time: string; why: string }>; defaultLocal: string; dryRun: boolean; filmed: boolean; scheduledFor: string | null; postIds: string[];
  footage: Array<{ scene: number; shows: string; why: string; licence: string; author: string | null; sourceUrl: string | null; generated: boolean }>;
  prompt: string; aiModel: string | null; renderMs: number | null; language: string; format: string; durationSec: number;
}

const DAY = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** One video in the Approval Centre: preview, texts, checks, accounts, time, and the decisions. */
export function ApprovalCard({ v, accounts, timezone }: { v: VariantView; accounts: AccountOption[]; timezone: string }) {
  const router = useRouter();
  const [ig, setIg] = useState(v.captions.instagram ?? "");
  const [tt, setTt] = useState(v.captions.tiktok ?? "");
  const [chosen, setChosen] = useState<string[]>([]);
  const [when, setWhen] = useState(v.defaultLocal);
  const [privacy, setPrivacy] = useState("PUBLIC_TO_EVERYONE");
  const [dry, setDry] = useState(false);
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const waiting = v.status === "awaiting_approval";
  const hasTiktok = accounts.some((a) => chosen.includes(a.id) && a.provider === "tiktok");

  const act = async (what: "approve" | "reject" | "rerender") => {
    setBusy(what); setErr(null); setMsg(null);
    try {
      if (what === "approve") {
        // datetime-local is the workspace's wall time; the server receives UTC.
        const r = await api<{ variant: { scheduledFor: string; postIds: string[] } }>(`/api/studio/variants/${v.id}/approve`, { method: "POST", json: { accountIds: chosen, scheduledAt: new Date(`${when}:00${offsetFor(when, timezone)}`).toISOString(), timezone, captionInstagram: ig, captionTiktok: tt, tiktokPrivacy: privacy, dryRun: dry } });
        setMsg(dry ? "Rehearsal scheduled. At that time every step is checked and nothing is sent." : `Scheduled: ${r.variant.postIds.length} post${r.variant.postIds.length === 1 ? "" : "s"}. They publish by themselves at the chosen time.`);
      } else {
        await api(`/api/studio/variants/${v.id}/${what}`, { method: "POST", ...(what === "reject" && why ? { json: { reason: why } } : {}) });
      }
      router.refresh();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <article className="card approval" id={`variant-${v.id}`} style={{ display: "grid", gridTemplateColumns: "minmax(200px, 300px) 1fr", gap: 20, alignItems: "start" }}>
      <div>
        {v.mediaId ? (
          <video src={`/api/media/${v.mediaId}`} poster={v.thumbnailMediaId ? `/api/media/${v.thumbnailMediaId}` : undefined} controls playsInline preload="metadata" style={{ width: "100%", aspectRatio: v.format.replace(":", " / "), borderRadius: 14, background: "#000" }} />
        ) : (
          <div className="muted small" style={{ aspectRatio: "9 / 16", display: "grid", placeItems: "center", border: "1px dashed var(--line, #444)", borderRadius: 14 }}>{STATUS[v.status] ?? v.status}…</div>
        )}
        {v.mediaId && <p className="small" style={{ margin: "8px 0 0" }}><a href={`/api/media/${v.mediaId}?download=1`}>Download MP4</a>{v.thumbnailMediaId ? <> · <a href={`/api/media/${v.thumbnailMediaId}?download=1`}>Thumbnail</a></> : null}</p>}
      </div>
      <div>
        <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
          <h3 style={{ margin: 0 }}>Version {v.index + 1}: {v.hook}</h3>
          <span className={`badge ${v.status === "scheduled" ? "ok" : v.status === "failed" || v.status === "rejected" ? "" : "warn"}`}>{STATUS[v.status] ?? v.status}</span>
        </div>
        <p className="small muted" style={{ margin: "4px 0 10px" }}>{v.angle ? `Angle: ${v.angle} · ` : ""}{v.durationSec} s · {v.format} · {v.language === "it" ? "Italian" : "English"} · plan by {v.aiModel ?? "AI"} · rendered free{v.renderMs ? ` in ${Math.round(v.renderMs / 1000)} s` : ""}</p>
        <details>
          <summary>Script and scenes</summary>
          <ol className="small" style={{ paddingLeft: 18 }}>{v.scenes.map((s, i) => <li key={i}><b>{s.title}</b> — {s.subtitle}</li>)}</ol>
          <p className="small"><b>Call to action:</b> {v.cta}{v.ctaSub ? ` — ${v.ctaSub}` : ""}</p>
          {v.script && <p className="small" style={{ whiteSpace: "pre-wrap" }}>{v.script}</p>}
          <p className="small muted">Source: your brief “{v.prompt.slice(0, 160)}{v.prompt.length > 160 ? "…" : ""}”</p>
        </details>
        {v.footage.length > 0 && (
          <details>
            <summary>Clips used ({v.footage.length})</summary>
            <ul className="small" style={{ paddingLeft: 18 }}>{v.footage.map((f) => <li key={f.scene}>Scene {f.scene}: {f.shows}. {f.generated ? "Made with AI" : f.licence}{f.author ? `, ${f.author}` : ""}{f.sourceUrl ? <> (<a href={f.sourceUrl} target="_blank" rel="noreferrer">source</a>)</> : null}. <span className="muted">{f.why}</span></li>)}</ul>
          </details>
        )}
        {v.qc && (
          <details>
            <summary>Quality check: {v.qc.ok ? "passed" : "failed"}</summary>
            <ul className="small" style={{ paddingLeft: 18 }}>{v.qc.checks.map((c) => <li key={c.name}>{c.ok ? "✓" : "✗"} {c.name}: {c.detail}</li>)}</ul>
          </details>
        )}
        <label htmlFor={`ig-${v.id}`}>Instagram / LinkedIn / YouTube caption</label>
        <textarea id={`ig-${v.id}`} rows={3} value={ig} onChange={(e) => setIg(e.target.value)} disabled={!waiting} />
        <label htmlFor={`tt-${v.id}`}>TikTok caption</label>
        <textarea id={`tt-${v.id}`} rows={2} value={tt} onChange={(e) => setTt(e.target.value)} disabled={!waiting} />
        <p className="small" style={{ margin: "6px 0" }}>{v.hashtags.join(" ")}</p>
        {v.suggestedTimes.length > 0 && <p className="small muted" style={{ margin: "6px 0" }}>Suggested times (AI suggestions, not measured): {v.suggestedTimes.map((t) => `${t.platform} ${DAY[t.weekday]} ${t.time}`).join(" · ")}</p>}
        {waiting && (
          <>
            <fieldset style={{ border: 0, padding: 0, margin: "10px 0" }}>
              <legend className="small">Post to</legend>
              {!accounts.length && <p className="small">No connected account in this workspace. Connect one on <a href="/connections">Social connections</a>.</p>}
              {accounts.map((a) => (
                <label key={a.id} className="row" style={{ gap: 8, alignItems: "center" }}>
                  <input type="checkbox" checked={chosen.includes(a.id)} onChange={(e) => setChosen((c) => (e.target.checked ? [...c, a.id] : c.filter((x) => x !== a.id)))} /> {a.label}
                </label>
              ))}
            </fieldset>
            <div className="row" style={{ gap: 12, flexWrap: "wrap", alignItems: "end" }}>
              <div><label htmlFor={`when-${v.id}`}>Publish at ({timezone})</label><input id={`when-${v.id}`} type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></div>
              {hasTiktok && (
                <div><label htmlFor={`pv-${v.id}`}>TikTok visibility</label>
                  <select id={`pv-${v.id}`} value={privacy} onChange={(e) => setPrivacy(e.target.value)}>
                    <option value="PUBLIC_TO_EVERYONE">Everyone</option><option value="FOLLOWER_OF_CREATOR">Followers</option><option value="MUTUAL_FOLLOW_FRIENDS">Friends</option><option value="SELF_ONLY">Only me</option>
                  </select></div>
              )}
            </div>
          </>
        )}
        {waiting && <label className="row small" style={{ gap: 8, marginTop: 10 }}><input type="checkbox" checked={dry} onChange={(e) => setDry(e.target.checked)} /> Rehearsal only: check every step at that time, send nothing</label>}
        {v.status === "scheduled" && v.scheduledFor && <p className="small">{v.dryRun ? "Rehearsal, nothing is sent. " : ""}Scheduled for {new Date(v.scheduledFor).toLocaleString()} — {v.postIds.length} post{v.postIds.length === 1 ? "" : "s"} in <a href="/posts">Content studio</a>.</p>}
        {v.error && <div className="msg err">{v.error}</div>}
        {err && <div className="msg err" role="alert">{err}</div>}
        {msg && <div className="msg ok" role="status">{msg}</div>}
        <div className="row" style={{ gap: 8, marginTop: 10, flexWrap: "wrap" }}>
          {waiting && <button className="primary" disabled={Boolean(busy) || !chosen.length || !when} onClick={() => void act("approve")}>{busy === "approve" ? "Scheduling…" : dry ? "Approve and rehearse" : "Approve and schedule"}</button>}
          {waiting && <><label className="sr-only" htmlFor={`why-${v.id}`}>Why you reject it</label><select id={`why-${v.id}`} value={why} onChange={(e) => setWhy(e.target.value)} title="The AI Brain remembers the reason and avoids the same approach"><option value="">Reason (optional)</option><option value="generic">Generic</option><option value="repetitive">Repetitive</option><option value="fabricated">Contains something untrue</option><option value="off_brand">Not our style</option><option value="language">Poor language</option><option value="other">Other</option></select><button disabled={Boolean(busy)} onClick={() => void act("reject")}>{busy === "reject" ? "…" : "Reject"}</button></>}
          {["awaiting_approval", "failed", "rejected"].includes(v.status) && <button disabled={Boolean(busy)} onClick={() => void act("rerender")}>{busy === "rerender" ? "…" : v.filmed ? "Film again" : "Render again (new colours)"}</button>}
        </div>
      </div>
    </article>
  );
}

/** "+01:00" style offset of a zone at a local wall time. */
function offsetFor(local: string, timeZone: string): string {
  const guess = new Date(`${local}:00Z`);
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(guess).map((p) => [p.type, p.value]));
  const asZone = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute));
  const mins = Math.round((asZone - guess.getTime()) / 60_000);
  const sign = mins >= 0 ? "+" : "-";
  const a = Math.abs(mins);
  return `${sign}${String(Math.floor(a / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}`;
}

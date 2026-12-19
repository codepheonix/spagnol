"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./api";
import { VideoMaker } from "./VideoMaker";

type Platform = "linkedin" | "instagram" | "tiktok";
const PLAT: Record<Platform, string> = { linkedin: "LinkedIn", instagram: "Instagram", tiktok: "TikTok" };
export interface BrainSettingsView { enabled: boolean; niche: string; keywords: string[]; platforms: Platform[]; ideasPerRun: number; language: "en" | "it"; maxSearches: number }
export interface IdeaView { id: string; status: string; title: string; hook: string; script: string; scenes: Array<{ seconds: number; visual: string; onScreenText: string; voiceover: string }>; caption: string; hashtags: string[]; platforms: Platform[]; slots: Array<{ platform: Platform; at: string; local: string }>; reasoning: string; sourceUrls: string[]; mediaId: string | null; note: string | null }

export function BrainSettingsForm({ brandId, initial, ready }: { brandId: string; initial: BrainSettingsView; ready: { ai: boolean; youtube: boolean } }) {
  const router = useRouter();
  const [s, setS] = useState(initial);
  const [kw, setKw] = useState(initial.keywords.join(", "));
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (what: string, fn: () => Promise<string>) => { setBusy(what); setErr(null); setMsg(null); try { setMsg(await fn()); router.refresh(); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); } };
  const toggle = (p: Platform) => setS({ ...s, platforms: s.platforms.includes(p) ? s.platforms.filter((x) => x !== p) : [...s.platforms, p] });
  const save = () => run("save", async () => { await api("/api/brain/settings", { method: "POST", json: { brandId, ...s, keywords: kw.split(",").map((x) => x.trim()).filter(Boolean) } }); return "Saved."; });
  const research = () => run("run", async () => { await api("/api/brain/run", { method: "POST", json: { brandId } }); return "Research started. It takes one to three minutes; the new ideas appear below and in your notifications."; });
  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>What the brain studies</h2>
      <label htmlFor="b-niche">Your niche, in a sentence or two</label>
      <textarea id="b-niche" value={s.niche} onChange={(e) => setS({ ...s, niche: e.target.value })} maxLength={600} style={{ minHeight: 70 }} placeholder="For example: an AI social media manager for small businesses and agencies; audience: owners who post themselves and have no time." />
      <label htmlFor="b-kw">Search words (comma separated)</label>
      <input id="b-kw" type="text" value={kw} onChange={(e) => setKw(e.target.value)} placeholder="AI marketing tools, social media automation, small business tips" />
      <fieldset style={{ border: 0, padding: 0, margin: "12px 0 0" }}>
        <legend className="small muted">Platforms</legend>
        <div className="row">{(Object.keys(PLAT) as Platform[]).map((p) => <label key={p} className="check" style={{ margin: 0 }}><input type="checkbox" checked={s.platforms.includes(p)} onChange={() => toggle(p)} /> {PLAT[p]}{p === "tiktok" ? " (you post it from the folders)" : ""}</label>)}</div>
      </fieldset>
      <div className="row" style={{ marginTop: 8 }}>
        <div><label htmlFor="b-n">Ideas per run</label><input id="b-n" type="number" min={1} max={14} value={s.ideasPerRun} onChange={(e) => setS({ ...s, ideasPerRun: Number(e.target.value) })} style={{ width: 90 }} /></div>
        <div><label htmlFor="b-ms">Web searches per run</label><input id="b-ms" type="number" min={0} max={20} value={s.maxSearches} onChange={(e) => setS({ ...s, maxSearches: Number(e.target.value) })} style={{ width: 90 }} /></div>
        <div><label htmlFor="b-lang">Caption language</label><select id="b-lang" value={s.language} onChange={(e) => setS({ ...s, language: e.target.value as "en" | "it" })}><option value="en">English</option><option value="it">Italiano</option></select></div>
      </div>
      <label className="check"><input type="checkbox" checked={s.enabled} onChange={(e) => setS({ ...s, enabled: e.target.checked })} /> Research automatically once a week</label>
      <p className="small muted">
        AI: {ready.ai ? <span className="badge ok">ready</span> : <span className="badge warn">add a key and model in Settings</span>} · YouTube most-viewed: {ready.youtube ? <span className="badge ok">on</span> : <span className="badge">off — add a free YouTube key in Settings</span>}. Each web search costs about 1 US cent with Claude, plus the model's reading and writing.
      </p>
      <div className="row"><button className="primary" disabled={busy !== null} onClick={save}>{busy === "save" ? "Saving…" : "Save"}</button><button disabled={busy !== null || !ready.ai} onClick={research}>{busy === "run" ? "Starting…" : "Research now"}</button></div>
      {msg && <div className="msg ok" role="status">{msg}</div>}
      {err && <div className="msg err" role="alert">{err}</div>}
    </div>
  );
}

export function IdeaCard({ idea, media, timezone }: { idea: IdeaView; media: Array<{ id: string; name: string }>; timezone: string }) {
  const router = useRouter();
  const [caption, setCaption] = useState(idea.caption);
  const [tags, setTags] = useState(idea.hashtags.join(" "));
  const [slots, setSlots] = useState(idea.slots.map((s) => ({ platform: s.platform, local: s.local })));
  const [mediaId, setMediaId] = useState(idea.mediaId ?? "");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const editable = idea.status === "proposed";
  const decide = async (action: "approve" | "reject") => {
    setBusy(true); setErr(null);
    try {
      await api(`/api/brain/ideas/${idea.id}`, { method: "POST", json: { action, caption, hashtags: tags.split(/\s+/).filter(Boolean).map((t) => (t.startsWith("#") ? t : `#${t}`)), mediaId: mediaId || null, slots: slots.map((s) => ({ platform: s.platform, at: localToIso(s.local, timezone) })) } });
      router.refresh();
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (
    <article className="card idea" id={`idea-${idea.id}`}>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
        <h3 style={{ margin: 0 }}>{idea.title}</h3>
        <span className={`badge ${idea.status === "scheduled" ? "ok" : idea.status === "rejected" ? "" : idea.status === "approved" ? "info" : "warn"}`}>{STATUS[idea.status] ?? idea.status}</span>
      </div>
      {idea.hook && <p style={{ margin: "6px 0" }}><b>Hook:</b> {idea.hook}</p>}
      <p className="small muted" style={{ margin: "4px 0" }}>{idea.platforms.map((p) => PLAT[p]).join(" · ")}</p>
      {idea.note && <div className="msg info">{idea.note}</div>}
      <button className="linklike" onClick={() => setOpen(!open)}>{open ? "Hide script and reasons" : "Show script, scenes and reasons"}</button>
      {open && (
        <div className="small" style={{ marginTop: 8 }}>
          {idea.script && <p style={{ whiteSpace: "pre-wrap" }}>{idea.script}</p>}
          {idea.scenes.length > 0 && <ol className="steps">{idea.scenes.map((sc, i) => <li key={i}><b>{sc.seconds}s</b> — {sc.visual}{sc.onScreenText ? <> · text: “{sc.onScreenText}”</> : null}{sc.voiceover ? <> · voice: “{sc.voiceover}”</> : null}</li>)}</ol>}
          {idea.reasoning && <p className="muted"><b>Why:</b> {idea.reasoning}</p>}
          {idea.sourceUrls.length > 0 && <p className="muted">Inspired by: {idea.sourceUrls.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer noopener" style={{ marginRight: 8 }}>{new URL(u).hostname}</a>)}</p>}
        </div>
      )}
      <label htmlFor={`cap-${idea.id}`}>Caption</label>
      <textarea id={`cap-${idea.id}`} value={caption} onChange={(e) => setCaption(e.target.value)} disabled={!editable} style={{ minHeight: 80 }} />
      <label htmlFor={`tag-${idea.id}`}>Hashtags</label>
      <input id={`tag-${idea.id}`} type="text" value={tags} onChange={(e) => setTags(e.target.value)} disabled={!editable} />
      <div className="row" style={{ marginTop: 6 }}>
        {slots.map((s, i) => (
          <div key={s.platform}><label htmlFor={`t-${idea.id}-${s.platform}`}>{PLAT[s.platform]} time ({timezone})</label><input id={`t-${idea.id}-${s.platform}`} type="datetime-local" value={s.local} disabled={!editable} onChange={(e) => setSlots(slots.map((x, j) => (j === i ? { ...x, local: e.target.value } : x)))} /></div>
        ))}
      </div>
      {(editable || idea.status === "approved") && (
        <>
          <label htmlFor={`m-${idea.id}`}>Video or image</label>
          <select id={`m-${idea.id}`} value={mediaId} onChange={(e) => setMediaId(e.target.value)} disabled={!editable}>
            <option value="">None yet (the video maker will add it)</option>
            {media.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </>
      )}
      {idea.status !== "rejected" && idea.status !== "posted" && <VideoMaker ideaId={idea.id} scenes={idea.scenes.length} />}
      {err && <div className="msg err" role="alert">{err}</div>}
      {editable && <div className="row" style={{ marginTop: 10 }}><button className="primary" disabled={busy} onClick={() => void decide("approve")}>{busy ? "…" : "Approve"}</button><button disabled={busy} onClick={() => void decide("reject")}>Reject</button></div>}
    </article>
  );
}

const STATUS: Record<string, string> = { proposed: "Waiting for you", approved: "Approved", scheduled: "Scheduled", posted: "Posted", rejected: "Rejected" };

/** A wall-clock time in the workspace's zone (from a datetime-local input) to a UTC ISO string. */
function localToIso(local: string, timeZone: string): string {
  const [d, t] = local.split("T");
  const guess = new Date(`${d}T${t}:00Z`);
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const p = Object.fromEntries(fmt.formatToParts(guess).map((x) => [x.type, x.value]));
  const asZone = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute));
  return new Date(guess.getTime() - (asZone - guess.getTime())).toISOString();
}

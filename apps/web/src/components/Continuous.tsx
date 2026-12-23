"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./api";

function useAct<T = unknown>() {
  const router = useRouter(), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null), [done, setDone] = useState<T | null>(null);
  const act = async (fn: () => Promise<T>) => { setBusy(true); setErr(null); setDone(null); try { setDone(await fn()); router.refresh(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  return { busy, err, done, act };
}
const Err = ({ err }: { err: string | null }) => (err ? <div className="msg err" role="alert">{err}</div> : null);

export function MissionForm({ brandId, mission, on }: { brandId: string; mission: string; on: boolean }) {
  const { busy, err, done, act } = useAct<{ queued: number }>(), [text, setText] = useState(mission);
  return (
    <form onSubmit={(e) => { e.preventDefault(); void act(() => api("/api/continuous/mission", { method: "POST", json: { brandId, mission: text } })); }}>
      <label htmlFor="mission">What this channel is for, in one sentence</label>
      <textarea id="mission" rows={3} required minLength={20} maxLength={600} value={text} onChange={(e) => setText(e.target.value)} placeholder="Operate this channel as…" />
      <button disabled={busy || text.trim().length < 20}>{busy ? "Starting…" : on ? "Save and keep running" : "Start continuous operation"}</button>
      {done && <div className="msg ok" role="status">Running. {done.queued} discovery cycle{done.queued === 1 ? "" : "s"} queued; the first results appear below within minutes.</div>}
      <Err err={err} />
    </form>
  );
}

export function RunProvider({ brandId, id, disabled }: { brandId: string; id: string; disabled?: boolean }) {
  const { busy, err, done, act } = useAct<{ status: string; found: number; added: number; error: string | null }>();
  return (<>
    <button className="ghost" disabled={busy || disabled} onClick={() => act(() => api(`/api/continuous/providers/${id}`, { method: "POST", json: { brandId } }))}>{busy ? "Reading…" : "Run now"}</button>
    {done && <div className="small" role="status">{done.status === "ok" || done.status === "partial" ? `${done.found} found, ${done.added} new.` : done.error ?? done.status}</div>}
    <Err err={err} />
  </>);
}

export function ProviderKey({ provider }: { provider: "youtube" | "reddit" | "github" | "instagram" }) {
  const { busy, err, done, act } = useAct(), [a, setA] = useState(""), [b, setB] = useState("");
  const first = { youtube: "YouTube Data API key", reddit: "Reddit application client id", github: "GitHub token", instagram: "Instagram access token" }[provider], second = { youtube: null, github: null, reddit: "Client secret", instagram: "Instagram account id (numbers)" }[provider];
  const body = provider === "youtube" || provider === "github" ? { provider, apiKey: a } : provider === "reddit" ? { provider, clientId: a, clientSecret: b } : { provider, apiKey: a, clientId: b };
  return (
    <form style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end", marginTop: 8 }} onSubmit={(e) => { e.preventDefault(); void act(async () => { const r = await api("/api/continuous/credentials", { method: "POST", json: body }); setA(""); setB(""); return r; }); }}>
      <label style={{ flex: "1 1 220px" }}>{first}<input type="password" autoComplete="off" required value={a} onChange={(e) => setA(e.target.value)} /></label>
      {second && <label style={{ flex: "1 1 220px" }}>{second}<input type={provider === "reddit" ? "password" : "text"} inputMode={provider === "instagram" ? "numeric" : undefined} autoComplete="off" required value={b} onChange={(e) => setB(e.target.value)} /></label>}
      <button disabled={busy}>{busy ? "Checking with the provider…" : "Check and save"}</button>
      {done !== null && <div className="msg ok" role="status" style={{ flexBasis: "100%" }}>Accepted by the provider and stored encrypted.</div>}
      {err && <div className="msg err" role="alert" style={{ flexBasis: "100%" }}>{/recent|password/i.test(err) ? <>{err} <a href="/account">Enter it in Account</a>, then come back.</> : err}</div>}
    </form>
  );
}

export function ProduceBrief({ id }: { id: string }) {
  const { busy, err, done, act } = useAct<{ campaignId: string }>();
  return (<>
    {!done && <button className="ghost" disabled={busy} onClick={() => act(() => api(`/api/continuous/briefs/${id}`, { method: "POST" }))}>{busy ? "Starting…" : "Produce now"}</button>}
    {done && <a href={`/autopilot/${done.campaignId}`}>Follow the production</a>}
    <Err err={err} />
  </>);
}

type Policy = { mode: string; paused: boolean; maxPerDay: number; autoCategories: string[] };
export function PolicyForm({ accountId, policy, modes, categories }: { accountId: string; policy: Policy; modes: Array<[string, string]>; categories: Array<[string, string]> }) {
  const { busy, err, done, act } = useAct(), [p, setP] = useState(policy);
  const save = (next: Policy) => { setP(next); void act(() => api(`/api/continuous/policies/${accountId}`, { method: "PUT", json: { policy: next } })); };
  return (
    <div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end" }}>
        <label>How far it may go<select value={p.mode} disabled={busy} onChange={(e) => save({ ...p, mode: e.target.value })}>{modes.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label>Publications a day, at most<input type="number" min={0} max={12} style={{ width: 90 }} value={p.maxPerDay} disabled={busy} onChange={(e) => setP({ ...p, maxPerDay: Number(e.target.value) })} onBlur={() => p.maxPerDay !== policy.maxPerDay && save(p)} /></label>
        <button className={p.paused ? "" : "ghost"} disabled={busy} onClick={() => save({ ...p, paused: !p.paused })}>{p.paused ? "Resume this account" : "Pause this account"}</button>
      </div>
      {p.mode === "auto_categories" && <fieldset style={{ marginTop: 8 }}><legend className="small">Categories it may publish on its own</legend>{categories.map(([k, v]) => <label key={k} className="small" style={{ display: "inline-flex", gap: 6, marginRight: 14 }}><input type="checkbox" checked={p.autoCategories.includes(k)} disabled={busy} onChange={(e) => save({ ...p, autoCategories: e.target.checked ? [...p.autoCategories, k] : p.autoCategories.filter((x) => x !== k) })} />{v}</label>)}</fieldset>}
      {done !== null && <span className="small" role="status"> Saved.</span>}
      {err && <div className="msg err" role="alert">{/recent|password/i.test(err) ? <>{err} <a href="/account">Enter it in Account</a>, then choose again.</> : err}</div>}
    </div>
  );
}

export function Rehearse({ brandId }: { brandId: string }) {
  const { busy, err, done, act } = useAct<{ rows: unknown[] }>();
  return (<>
    <button disabled={busy} onClick={() => act(() => api("/api/continuous/rehearsal", { method: "POST", json: { brandId } }))}>{busy ? "Rehearsing…" : "Rehearse publishing"}</button>
    {done && <span className="small" role="status"> {done.rows.length} place{done.rows.length === 1 ? "" : "s"} checked. Nothing was sent.</span>}
    <Err err={err} />
  </>);
}

export function RunDay({ brandId }: { brandId: string }) {
  const { busy, err, done, act } = useAct();
  return (<>
    <button className="ghost" disabled={busy} onClick={() => act(() => api("/api/continuous/day", { method: "POST", json: { brandId } }))}>{busy ? "Queuing…" : "Run the director's day now"}</button>
    {done !== null && <span className="small" role="status"> Queued. It runs with the next job tick.</span>}
    <Err err={err} />
  </>);
}

export function AddExperiments({ brandId }: { brandId: string }) {
  const { busy, err, done, act } = useAct<{ added: number; facts: number }>(), [text, setText] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); void act(async () => { let list: unknown; try { list = JSON.parse(text); } catch { throw new Error("This is not valid JSON. Paste the records exactly as the measuring script wrote them."); } return api("/api/continuous/experiments", { method: "POST", json: { brandId, experiments: Array.isArray(list) ? list : [list] } }); }); }}>
      <label htmlFor="exp-json">Experiment records (JSON)</label>
      <textarea id="exp-json" rows={5} required value={text} onChange={(e) => setText(e.target.value)} placeholder='[{"model":"…","version":"…","quantisation":"…","hardware":"…","os":"…","backend":"…","task":"…","taskKind":"generation_speed","prompt":"…","runs":[{"tokensPerSecond":0}],"measuredAt":"2026-01-01T00:00:00Z","source":"own_test"}]' />
      <button disabled={busy}>{busy ? "Checking…" : "Add the records"}</button>
      {done && <span className="small" role="status"> {done.added} record{done.added === 1 ? "" : "s"} added.</span>}
      <Err err={err} />
    </form>
  );
}

export function TestClock({ brandId, clock }: { brandId: string; clock: string | null }) {
  const { busy, err, act } = useAct();
  const go = (hours: number) => act(() => api("/api/continuous/clock", { method: "POST", json: { brandId, hours } }));
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
      <button className="ghost" disabled={busy} onClick={() => go(3)}>Forward 3 hours</button>
      <button className="ghost" disabled={busy} onClick={() => go(24)}>Forward 1 day</button>
      <button className="ghost" disabled={busy} onClick={() => go(168)}>Forward 1 week</button>
      {clock && <button className="ghost" disabled={busy} onClick={() => act(() => api("/api/continuous/clock", { method: "DELETE", json: { brandId } }))}>Back to the real time</button>}
      <Err err={err} />
    </div>
  );
}

type Settings = { on: boolean; levels: Record<string, number>; calendar: { times: string[]; perWeek: Record<string, number>; buffers: Record<string, number>; maxPerDay: number; producePerDay: number; quietDays: string[]; zone: string }; [k: string]: unknown };
export function ContinuousSettings({ brandId, settings }: { brandId: string; settings: Settings }) {
  const { busy, err, done, act } = useAct(), [s, setS] = useState(settings);
  const sum = Object.values(s.levels).reduce((a, b) => a + b, 0), num = (v: string) => Math.max(0, Math.round(Number(v) || 0));
  const cal = (patch: Partial<Settings["calendar"]>) => setS({ ...s, calendar: { ...s.calendar, ...patch } });
  return (
    <form onSubmit={(e) => { e.preventDefault(); void act(() => api("/api/continuous", { method: "PUT", json: { brandId, settings: s } })); }}>
      <fieldset><legend>Depth of the content, in per cent</legend>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>{Object.keys(s.levels).map((k) => <label key={k} style={{ textTransform: "capitalize" }}>{k}<input type="number" min={0} max={100} style={{ width: 90 }} value={s.levels[k]} onChange={(e) => setS({ ...s, levels: { ...s.levels, [k]: num(e.target.value) } })} /></label>)}</div>
        <p className="small muted">{sum === 100 ? "Adds up to 100." : `Adds up to ${sum}; it must be 100.`} The weekly review may move each level by five points at most, and only on figures a network gave.</p>
      </fieldset>
      <fieldset><legend>Pieces a week on each network</legend>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>{["linkedin", "instagram", "tiktok", "youtube", "facebook", "x"].map((k) => <label key={k} style={{ textTransform: "capitalize" }}>{k === "x" ? "X" : k}<input type="number" min={0} max={21} style={{ width: 90 }} value={s.calendar.perWeek[k] ?? 0} onChange={(e) => cal({ perWeek: { ...s.calendar.perWeek, [k]: num(e.target.value) } })} /></label>)}</div>
      </fieldset>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <label>Times of day (comma separated)<input value={s.calendar.times.join(", ")} onChange={(e) => cal({ times: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })} /></label>
        <label>Time zone<input value={s.calendar.zone} onChange={(e) => cal({ zone: e.target.value })} /></label>
        <label>Quiet days (YYYY-MM-DD, comma separated)<input value={s.calendar.quietDays.join(", ")} onChange={(e) => cal({ quietDays: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })} /></label>
      </div>
      <fieldset><legend>How many days ahead to keep ready</legend>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {[["proposed", "Subjects proposed"], ["researched", "Briefs researched"], ["prepared", "Content prepared"], ["approved", "Approved, ready to publish"]].map(([k, l]) => <label key={k}>{l}<input type="number" min={0} max={90} style={{ width: 90 }} value={s.calendar.buffers[k!]} onChange={(e) => cal({ buffers: { ...s.calendar.buffers, [k!]: num(e.target.value) } })} /></label>)}
          <label>Publications a day, at most<input type="number" min={1} max={10} style={{ width: 90 }} value={s.calendar.maxPerDay} onChange={(e) => cal({ maxPerDay: num(e.target.value) })} /></label>
          <label>Pieces started a day, at most<input type="number" min={0} max={8} style={{ width: 90 }} value={s.calendar.producePerDay} onChange={(e) => cal({ producePerDay: num(e.target.value) })} /></label>
        </div>
      </fieldset>
      <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={s.on} onChange={(e) => setS({ ...s, on: e.target.checked })} /> Continuous operation is on</label>
      <button disabled={busy || sum !== 100}>{busy ? "Saving…" : "Save"}</button>
      {done !== null && <span className="small" role="status"> Saved.</span>}
      <Err err={err} />
    </form>
  );
}

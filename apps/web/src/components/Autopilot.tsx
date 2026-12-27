"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./api";

type Pair = [string, string];
interface Slot { platform: string; format?: string; language?: string; about?: string }
export interface AutopilotView { mode: string; paused: boolean; instruction: string; goals: string; countries: string[]; languages: string[]; slots: Slot[]; preferred: string[]; excluded: string[]; creative: string; pillars: string[]; providers: string[]; maxSpendUsd: number; maxSpendDayUsd: number; maxSpendPieceUsd: number; production: { tier: string; method?: string }; hours: { from: string; to: string }; objectives: Record<string, { objective: string }>; feeds: Array<{ name: string; url: string; reliability: string }>; routes: Record<string, { provider: string; model: string; fallbacks?: Array<{ provider: string; model: string }> }>; paidFallback: boolean; sources: Array<{ name: string; route: string; kind?: string }>; mix: Record<string, number>; series: string[]; level: number; fullSince: string | null; stoppedAt: string | null }
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

export function AutopilotPanel({ brandId, settings, platforms, formats, objectives, defaults, providers, aiLabel, running, roles }: { brandId: string; settings: AutopilotView; platforms: Pair[]; formats: Record<string, Pair[]>; objectives: Pair[]; defaults: Record<string, string>; providers: string[]; aiLabel: string | null; running: boolean; roles: Pair[] }) {
  const router = useRouter();
  const [s, setS] = useState(settings), [instruction, setInstruction] = useState(settings.instruction || "");
  const [text, setText] = useState({ pillars: settings.pillars.join("\n"), excluded: settings.excluded.join("\n"), preferred: settings.preferred.join("\n"), countries: settings.countries.join(", "), feeds: settings.feeds.map((f) => `${f.name} | ${f.url} | ${f.reliability}`).join("\n"), sources: settings.sources.map((f) => `${f.name} | ${f.route}${f.kind ? ` | ${f.kind}` : ""}`).join("\n"), series: settings.series.join("\n"), fallbacks: Object.fromEntries(Object.entries(settings.routes).map(([k, r]) => [k, (r.fallbacks ?? []).map((f) => `${f.provider}:${f.model}`).join(", ")])) as Record<string, string> });
  const [busy, setBusy] = useState<string | null>(null), [err, setErr] = useState<string | null>(null), [msg, setMsg] = useState<string | null>(null);
  const go = async (what: string, fn: () => Promise<string | void>) => { setBusy(what); setErr(null); setMsg(null); try { const m = await fn(); if (m) setMsg(m); router.refresh(); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); } };
  const body = (over: Partial<AutopilotView> = {}) => { const { fullSince: _f, stoppedAt: _s, ...rest } = { ...s, ...over }; return { ...rest, instruction, pillars: lines(text.pillars), excluded: lines(text.excluded), preferred: lines(text.preferred), countries: text.countries.split(",").map((x) => x.trim()).filter(Boolean), feeds: lines(text.feeds).map((l) => { const [name, url, reliability] = l.split("|").map((x) => x.trim()); return { name: name ?? "", url: url ?? "", reliability: reliability || "publication" }; }), sources: lines(text.sources).map((l) => { const [name, route, kind] = l.split("|").map((x) => x.trim()); return { name: name ?? "", route: route ?? "", ...(kind ? { kind } : {}) }; }), series: lines(text.series), routes: Object.fromEntries(Object.entries(s.routes).map(([k, r]) => [k, { provider: r.provider, model: r.model, fallbacks: (text.fallbacks[k] ?? "").split(",").map((x) => x.trim()).filter(Boolean).map((x) => { const i = x.indexOf(":"); return { provider: x.slice(0, i).trim(), model: x.slice(i + 1).trim() }; }) }])), slots: s.slots.map((x) => ({ platform: x.platform, ...(x.format ? { format: x.format } : {}), ...(x.language ? { language: x.language } : {}), ...(x.about?.trim() ? { about: x.about.trim() } : {}) })) }; };
  const save = (over: Partial<AutopilotView> = {}, done = "Saved.") => go("save", async () => { const r = await api<{ settings: AutopilotView }>("/api/autopilot", { method: "PUT", json: { brandId, settings: body(over) } }); setS(r.settings); return done; });
  const slot = (i: number, patch: Partial<Slot>) => setS({ ...s, slots: s.slots.map((x, k) => (k === i ? { ...x, ...patch } : x)) });
  return (
    <>
      <section className="card">
        <h2 style={{ marginTop: 0 }}>This week</h2>
        {s.paused ? <div className="msg err" role="alert">Autopilot is stopped{s.stoppedAt ? ` since ${s.stoppedAt.slice(0, 16).replace("T", " ")} UTC` : ""}. Nothing is planned, written or scheduled until you resume it. <button disabled={Boolean(busy)} onClick={() => save({ paused: false }, "Autopilot resumed.")}>Resume</button></div> : <>
          <label htmlFor="ap-instruction">One instruction for the week</label>
          <textarea id="ap-instruction" rows={3} value={instruction} onChange={(e) => setInstruction(e.target.value)} placeholder="Manage my social media this week and generate content that attracts businesses interested in web development and AI automation." />
          <p className="small muted" style={{ margin: "4px 0 10px" }}>The AI Brain researches, chooses a different subject for every piece, writes with each platform&apos;s own agent, checks the facts against your approved knowledge and produces the files. {aiLabel ? `Written by ${aiLabel}.` : "Choose an AI provider in Settings first."} Nothing is published without your approval{s.mode === "full" ? ", except pieces that pass every check while full autopilot is on" : ""}.</p>
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <button className="primary" disabled={Boolean(busy) || running || !aiLabel || instruction.trim().length < 10 || s.slots.length === 0} onClick={() => go("start", async () => { await api("/api/autopilot", { method: "PUT", json: { brandId, settings: body() } }); const r = await api<{ campaign: { id: string } }>("/api/campaigns", { method: "POST", json: { brandId, instruction: instruction.trim() } }); router.push(`/autopilot/${r.campaign.id}`); })}>{busy === "start" ? "Starting…" : running ? "A campaign is being prepared" : "Plan and produce this week"}</button>
            <button className="danger" disabled={busy === "stop"} onClick={() => go("stop", async () => { const r = await api<{ campaigns: number; withdrawn: number }>("/api/autopilot/stop", { method: "POST", json: { brandId } }); setS({ ...s, paused: true, stoppedAt: new Date().toISOString() }); return `Stopped. ${r.campaigns} campaign(s) halted, ${r.withdrawn} scheduled piece(s) withdrawn.`; })}>Emergency stop</button>
          </div>
          <div className="row" style={{ gap: 8, flexWrap: "wrap", marginTop: 8 }}>
            <button disabled={Boolean(busy) || running || !aiLabel || instruction.trim().length < 10} onClick={() => go("ask", async () => { await api("/api/autopilot", { method: "PUT", json: { brandId, settings: body() } }); const r = await api<{ campaign: { id: string } }>("/api/campaigns", { method: "POST", json: { brandId, instruction: instruction.trim(), fromInstruction: true } }); router.push(`/autopilot/${r.campaign.id}`); })}>{busy === "ask" ? "Starting…" : "Make only what this instruction asks for"}</button>
            <span className="small muted" style={{ maxWidth: 520 }}>The model reads which pieces and languages the instruction names, then finds the subjects in the research. The weekly line-up below is not used.</span>
          </div>
          {s.slots.length === 0 && <p className="small muted">For the weekly button, add the pieces you want each week below first.</p>}
        </>}
        {msg && <div className="msg ok" role="status">{msg}</div>}
        {err && <div className="msg err" role="alert">{err}</div>}
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <h2 style={{ marginTop: 0 }}>Settings</h2>
        <label htmlFor="ap-mode">How much it may do alone</label>
        <select id="ap-mode" value={s.mode} onChange={(e) => setS({ ...s, mode: e.target.value })}>
          <option value="manual">Manual: it plans only when I ask</option>
          <option value="approval">I approve, then it publishes at the chosen time (recommended)</option>
          <option value="full">Full autopilot: it publishes what passes every check</option>
        </select>
        {s.mode === "full" && <p className="small" style={{ margin: "4px 0" }}>Full autopilot schedules, without asking, only the pieces that pass every check and that a connected account can publish. Everything else still waits for you. Turning it on asks for your password again{s.fullSince ? `; on since ${s.fullSince.slice(0, 10)}` : ""}. The emergency stop above halts it at once.</p>}

        <h3>Pieces each week</h3>
        <p className="small muted">One line per piece: this is your posting frequency. Leave the format on &quot;AI Brain decides&quot; to let it choose.</p>
        {s.slots.map((x, i) => (
          <div key={i} className="row" style={{ gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
            <select aria-label={`Platform of piece ${i + 1}`} value={x.platform} onChange={(e) => slot(i, { platform: e.target.value, format: undefined })}>{platforms.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            <select aria-label={`Format of piece ${i + 1}`} value={x.format ?? ""} onChange={(e) => slot(i, { format: e.target.value || undefined })}><option value="">AI Brain decides</option>{(formats[x.platform] ?? []).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            <select aria-label={`Language of piece ${i + 1}`} value={x.language ?? ""} onChange={(e) => slot(i, { language: e.target.value || undefined })}><option value="">Default language</option><option value="it">Italian</option><option value="en">English</option></select>
            <input aria-label={`Instruction for piece ${i + 1}`} style={{ flex: "1 1 220px" }} value={x.about ?? ""} placeholder="Optional: what this piece must be about" onChange={(e) => slot(i, { about: e.target.value })} />
            <button className="small" onClick={() => setS({ ...s, slots: s.slots.filter((_, k) => k !== i) })}>Remove</button>
          </div>
        ))}
        <button className="small" disabled={s.slots.length >= 30} onClick={() => setS({ ...s, slots: [...s.slots, { platform: platforms[0]![0] }] })}>Add a piece</button>

        <h3>What each platform is for</h3>
        <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
          {platforms.map(([k, l]) => <div key={k}><label htmlFor={`ap-obj-${k}`}>{l}</label><select id={`ap-obj-${k}`} value={s.objectives[k]?.objective ?? defaults[k]} onChange={(e) => setS({ ...s, objectives: { ...s.objectives, [k]: { ...(s.objectives[k] ?? {}), objective: e.target.value } } })}>{objectives.map(([ok, ol]) => <option key={ok} value={ok}>{ol}</option>)}</select></div>)}
        </div>

        <h3>Subjects</h3>
        <label htmlFor="ap-goals">Business objectives</label><textarea id="ap-goals" rows={2} value={s.goals} onChange={(e) => setS({ ...s, goals: e.target.value })} />
        <label htmlFor="ap-pillars" style={{ marginTop: 8 }}>Content pillars, one per line (the AI Brain rotates through them)</label><textarea id="ap-pillars" rows={6} value={text.pillars} onChange={(e) => setText({ ...text, pillars: e.target.value })} />
        <div className="row" style={{ gap: 10, flexWrap: "wrap", marginTop: 8 }}>
          <div style={{ flex: "1 1 260px" }}><label htmlFor="ap-pref">Preferred subjects, one per line</label><textarea id="ap-pref" rows={3} value={text.preferred} onChange={(e) => setText({ ...text, preferred: e.target.value })} /></div>
          <div style={{ flex: "1 1 260px" }}><label htmlFor="ap-excl">Excluded subjects, one per line</label><textarea id="ap-excl" rows={3} value={text.excluded} onChange={(e) => setText({ ...text, excluded: e.target.value })} /></div>
        </div>
        <label htmlFor="ap-creative" style={{ marginTop: 8 }}>Creative preferences</label><textarea id="ap-creative" rows={2} value={s.creative} onChange={(e) => setS({ ...s, creative: e.target.value })} />
        <div className="row" style={{ gap: 10, flexWrap: "wrap", marginTop: 8 }}>
          <div style={{ flex: "1 1 260px" }}><label htmlFor="ap-countries">Target countries, separated by commas</label><input id="ap-countries" value={text.countries} onChange={(e) => setText({ ...text, countries: e.target.value })} /></div>
          <div><label htmlFor="ap-lang">Default language</label><select id="ap-lang" value={s.languages[0]} onChange={(e) => setS({ ...s, languages: [e.target.value, ...s.languages.filter((x) => x !== e.target.value)].slice(0, 2) })}><option value="it">Italian</option><option value="en">English</option></select></div>
          <div><label htmlFor="ap-from">Posting hours</label><div className="row" style={{ gap: 4 }}><input id="ap-from" type="time" value={s.hours.from} onChange={(e) => setS({ ...s, hours: { ...s.hours, from: e.target.value } })} /><input aria-label="Until" type="time" value={s.hours.to} onChange={(e) => setS({ ...s, hours: { ...s.hours, to: e.target.value } })} /></div></div>
        </div>

        <h3 id="feeds">Research sources</h3>
        <p className="small muted">One per line: name | https feed address | official, publication or community. Use &quot;hackernews:top&quot; as the address for Hacker News.</p>
        <textarea aria-label="Research sources" rows={4} value={text.feeds} onChange={(e) => setText({ ...text, feeds: e.target.value })} />

        <h3 id="sources">Discovery sources</h3>
        <p className="small muted">One per line: name | route | kind (optional). Routes: hn:search:words, hn:best:words, github:new:words, github:top:words, github:releases:owner/project, hf:trending:words, hf:top:words, youtube:channel:channel id. Results appear on the <a href="/research">Research board</a>.</p>
        <textarea aria-label="Discovery sources" rows={5} value={text.sources} onChange={(e) => setText({ ...text, sources: e.target.value })} />
        <label htmlFor="ap-series" style={{ marginTop: 8 }}>Series, one per line</label><textarea id="ap-series" rows={4} value={text.series} onChange={(e) => setText({ ...text, series: e.target.value })} />
        <p className="small" style={{ margin: "10px 0 4px" }}><b>Editorial mix</b> <span className="muted">(per cent of the week)</span></p>
        <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>{([["tutorial", "Tutorials"], ["experiment", "Experiments"], ["demo", "Demonstrations"], ["news", "News"], ["commercial", "Commercial"]] as const).map(([k, l]) => <label key={k} className="small">{l}<input type="number" min={0} max={100} value={s.mix[k] ?? 0} onChange={(e) => setS({ ...s, mix: { ...s.mix, [k]: Number(e.target.value) } })} style={{ width: 90 }} /></label>)}</div>
        <label htmlFor="ap-level" style={{ marginTop: 10 }}>How far automation may go</label>
        <select id="ap-level" value={s.level} onChange={(e) => setS({ ...s, level: Number(e.target.value) })}>{["0 · Research only", "1 · Research and concepts", "2 · Research, concepts and drafts", "3 · Drafts, scheduled after your approval", "4 · Automatic publishing of categories you approved"].map((l, i) => <option key={i} value={i}>{l}</option>)}</select>

        <h3 id="models">Models and spending</h3>
        <label htmlFor="ap-spend">Most Autopilot may spend on AI in a month (US dollars)</label>
        <input id="ap-spend" type="number" min={0} max={1000} value={s.maxSpendUsd} onChange={(e) => setS({ ...s, maxSpendUsd: Number(e.target.value) })} style={{ maxWidth: 140 }} />
        <div className="row" style={{ gap: 12, flexWrap: "wrap", marginTop: 8 }}>
          <label className="small" htmlFor="ap-day">Most in one day<input id="ap-day" type="number" min={0} max={1000} step="0.5" value={s.maxSpendDayUsd} onChange={(e) => setS({ ...s, maxSpendDayUsd: Number(e.target.value) })} style={{ width: 120 }} /></label>
          <label className="small" htmlFor="ap-piece">Most for one piece of content<input id="ap-piece" type="number" min={0} max={1000} step="0.1" value={s.maxSpendPieceUsd} onChange={(e) => setS({ ...s, maxSpendPieceUsd: Number(e.target.value) })} style={{ width: 120 }} /></label>
          <span className="small muted">0 means no separate limit: only the monthly one applies.</span>
        </div>
        <p className="small muted" style={{ margin: "4px 0" }}>At $0 no paid model is used. Above $0 Autopilot may use the providers you tick: each answer is estimated before it is asked, refused if it would pass the limit, and recorded with its cost. Prices come from a public price list, so also set a hard limit on the provider&apos;s own site.</p>
        <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>{providers.filter((p) => p !== "local").map((p) => <label key={p} className="row small" style={{ gap: 6 }}><input type="checkbox" checked={s.providers.includes(p)} onChange={(e) => setS({ ...s, providers: e.target.checked ? [...s.providers, p] : s.providers.filter((x) => x !== p) })} /> {p}</label>)}</div>
        <label className="row small" style={{ gap: 6, marginTop: 8 }}><input type="checkbox" checked={s.paidFallback} onChange={(e) => setS({ ...s, paidFallback: e.target.checked })} /> When a free model fails, a paid one may take over</label>
        <CloudKeys />
        <Spending brandId={brandId} tier={s.production.tier} method={s.production.method} onTier={(tier, method) => setS({ ...s, production: { tier, ...(method ? { method } : {}) } })} />
        <p className="small muted" style={{ margin: "10px 0 0" }}>One model per job. Fallbacks are tried in order when the first choice fails or would pass the limit; write them as provider:model, separated by commas. Estimates for each choice are on the <a href="/research#models">Research board</a>.</p>
        {roles.map(([role, label]) => <div key={role} className="row" style={{ gap: 8, flexWrap: "wrap", marginTop: 8, alignItems: "flex-end" }}>
          <div style={{ flex: "0 0 210px" }}><label htmlFor={`ap-r-${role}`}>{label}</label><select id={`ap-r-${role}`} value={s.routes[role]?.provider ?? ""} onChange={(e) => { const r = { ...s.routes }; if (e.target.value) r[role] = { provider: e.target.value, model: r[role]?.model ?? "" }; else delete r[role]; setS({ ...s, routes: r }); }}><option value="">Same as Settings</option><option value="default">My provider, another model</option>{providers.filter((p) => p !== "local" && p !== "custom").map((p) => <option key={p} value={p}>{p}</option>)}<option value="local">A worker&apos;s own model</option></select></div>
          {s.routes[role] && <><div style={{ flex: "1 1 200px" }}><label htmlFor={`ap-m-${role}`}>Model name</label><input id={`ap-m-${role}`} value={s.routes[role]!.model} onChange={(e) => setS({ ...s, routes: { ...s.routes, [role]: { ...s.routes[role]!, model: e.target.value } } })} /></div>
            <div style={{ flex: "1 1 240px" }}><label htmlFor={`ap-f-${role}`}>Fallbacks</label><input id={`ap-f-${role}`} placeholder="openrouter:vendor/model" value={text.fallbacks[role] ?? ""} onChange={(e) => setText({ ...text, fallbacks: { ...text.fallbacks, [role]: e.target.value } })} /></div></>}
          <RoleTest brandId={brandId} role={role} />
        </div>)}
        <p className="small muted" style={{ margin: "8px 0 0" }}>Test asks the saved choice one word, through the same limits as real work, and shows what it cost. Save first when you changed a choice.</p>
        <div style={{ marginTop: 14 }}><button className="primary" disabled={Boolean(busy)} onClick={() => save()}>{busy === "save" ? "Saving…" : "Save settings"}</button></div>
      </section>
    </>
  );
}

/** Reloads the page while the campaign is still being made. */
/** Runs the rules again over a finished week. No model is asked; a piece can only be held back by this. */
export function Recheck({ id }: { id: string }) {
  const router = useRouter(), [busy, setBusy] = useState(false), [msg, setMsg] = useState<string | null>(null);
  const go = async () => { setBusy(true); setMsg(null); try { const r = await api<{ checked: number; held: number; reread: number }>(`/api/campaigns/${id}/recheck`, { method: "POST" }); setMsg(`Checked ${r.checked} piece${r.checked === 1 ? "" : "s"} with today's rules and approved knowledge. ${r.held ? `${r.held} held back.` : "None held back."}${r.reread ? ` ${r.reread} answer${r.reread === 1 ? "" : "s"} that could not be read ${r.reread === 1 ? "is" : "are"} being read again.` : ""}`); router.refresh(); } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); } };
  return <p className="small"><button className="small" disabled={busy} onClick={() => void go()}>{busy ? "Checking…" : "Check the week again"}</button> <span className="muted" role="status">{msg ?? "After you change your approved knowledge or prohibited claims. No model is used."}</span></p>;
}

/** Held pieces written again from nothing. Unlike "Check the week again", this asks the model. */
export function RewriteHeld({ id, held }: { id: string; held: number }) {
  const router = useRouter(), [busy, setBusy] = useState(false), [msg, setMsg] = useState<string | null>(null);
  const go = async () => { setBusy(true); setMsg(null); try { const r = await api<{ rewriting: number }>(`/api/campaigns/${id}/rewrite`, { method: "POST" }); setMsg(r.rewriting ? `${r.rewriting} piece${r.rewriting === 1 ? " is" : "s are"} being written again.` : "No held piece can be written again: each already has a file."); router.refresh(); } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); } };
  if (!held) return null;
  return <p className="small"><button className="small" disabled={busy} onClick={() => void go()}>{busy ? "Starting…" : `Write the ${held} held piece${held === 1 ? "" : "s"} again`}</button> <span className="muted" role="status">{msg ?? "Discards the answers that were held and asks the model again. Uses the model, within your limits."}</span></p>;
}

export function Refresher({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => { if (!active) return; const t = setInterval(() => router.refresh(), 12_000); return () => clearInterval(t); }, [active, router]);
  return null;
}

export interface CheckView { name: string; level: string; ok: boolean | null; detail: string }
export function ItemDecision({ id, status, accounts, reasons, canPublish, why, zone, defaultWhen = "" }: { id: string; status: string; accounts: Pair[]; reasons: Pair[]; canPublish: boolean; why: string; zone: string; defaultWhen?: string }) {
  const router = useRouter();
  const [reason, setReason] = useState(""), [note, setNote] = useState(""), [account, setAccount] = useState(accounts[0]?.[0] ?? ""), [when, setWhen] = useState(defaultWhen);
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  const send = async (json: object) => { setBusy(true); setErr(null); try { await api(`/api/campaigns/items/${id}`, { method: "POST", json }); router.refresh(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  const again = async () => { setBusy(true); setErr(null); try { await api(`/api/campaigns/items/${id}/rewrite`, { method: "POST" }); router.refresh(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  if (!["ready", "held", "approved", "rejected"].includes(status)) return null;
  return (
    <div style={{ borderTop: "1px solid var(--line, #333)", marginTop: 10, paddingTop: 10 }}>
      {status === "ready" && <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
        {canPublish && accounts.length > 0 ? <>
          <div><label htmlFor={`acc-${id}`}>Post to</label><select id={`acc-${id}`} value={account} onChange={(e) => setAccount(e.target.value)}>{accounts.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div><label htmlFor={`at-${id}`}>Publish at ({zone})</label><input id={`at-${id}`} type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></div>
          <button className="primary" disabled={busy || !when} onClick={() => void send({ decision: "approve", accountId: account, scheduledAt: new Date(when).toISOString(), timezone: zone })}>Approve and schedule</button>
        </> : <span className="small muted">Export only: {why}</span>}
        <button disabled={busy} onClick={() => void send({ decision: "approve" })}>{canPublish && accounts.length ? "Approve without scheduling" : "Approve for manual posting"}</button>
      </div>}
      {status !== "rejected" && <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "flex-end", marginTop: 8 }}>
        <div><label htmlFor={`why-${id}`}>Reject because</label><select id={`why-${id}`} value={reason} onChange={(e) => setReason(e.target.value)}><option value="">Choose…</option>{reasons.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        <div style={{ flex: "1 1 220px" }}><label htmlFor={`note-${id}`}>In your words (the AI Brain remembers this)</label><input id={`note-${id}`} value={note} onChange={(e) => setNote(e.target.value)} /></div>
        <button disabled={busy || !reason} onClick={() => void send({ decision: "reject", reason, note })}>Reject</button>
      </div>}
      {status !== "approved" && <p className="small" style={{ margin: "8px 0 0" }}><button className="small" disabled={busy} onClick={() => void again()}>Write it again</button> <span className="muted">The writer is told why this version was refused{status === "held" ? " by the checks" : status === "rejected" ? " by you" : ""}; the earlier answer is kept.</span></p>}
      {err && <div className="msg err" role="alert">{err}</div>}
    </div>
  );
}

export function LeadRow({ id, stage, value }: { id: string; stage: string; value: number | null }) {
  const router = useRouter(), [s, setS] = useState(stage), [v, setV] = useState(value === null ? "" : String(value)), [busy, setBusy] = useState(false);
  const save = async (next: string) => { setS(next); setBusy(true); try { await api(`/api/leads/${id}`, { method: "PATCH", json: { stage: next, ...(next === "customer" && v ? { value: Number(v), currency: "EUR" } : {}) } }); router.refresh(); } finally { setBusy(false); } };
  return (<div className="row" style={{ gap: 6 }}>
    <select aria-label="Stage" value={s} disabled={busy} onChange={(e) => void save(e.target.value)}><option value="enquiry">Enquiry</option><option value="quotation">Quotation sent</option><option value="customer">Confirmed customer</option><option value="lost">Lost</option></select>
    {s === "customer" && <input aria-label="Value in euro" type="number" min={0} placeholder="Value €" value={v} onChange={(e) => setV(e.target.value)} onBlur={() => void save("customer")} style={{ maxWidth: 110 }} />}
  </div>);
}
export function ScanInbox({ brandId }: { brandId: string }) {
  const router = useRouter(), [busy, setBusy] = useState(false), [msg, setMsg] = useState<string | null>(null);
  return <><button disabled={busy} onClick={() => { setBusy(true); void api<{ read: number; leads: number }>("/api/leads/scan", { method: "POST", json: { brandId } }).then((r) => { setMsg(`Read ${r.read} messages; ${r.leads} new lead(s).`); router.refresh(); }).catch((e: Error) => setMsg(e.message)).finally(() => setBusy(false)); }}>{busy ? "Reading the inbox…" : "Look for leads in the inbox"}</button>{msg && <span className="small muted"> {msg}</span>}</>;
}

const KEY_PROVIDERS: Pair[] = [["openrouter", "OpenRouter"], ["anthropic", "Anthropic"], ["openai", "OpenAI"]];
/** One key per cloud provider. A key is checked with the provider, stored encrypted on the server and never shown again. */
function CloudKeys() {
  const [stored, setStored] = useState<Record<string, boolean> | null>(null), [key, setKey] = useState<Record<string, string>>({}), [busy, setBusy] = useState(""), [note, setNote] = useState<{ p: string; ok: boolean; text: string } | null>(null);
  useEffect(() => { api<{ providers: Record<string, boolean> }>("/api/settings/ai/keys").then((r) => setStored(r.providers)).catch(() => setStored({})); }, []);
  const send = async (p: string, apiKey: string) => { setBusy(p); setNote(null); try { await api("/api/settings/ai/keys", { method: "POST", json: { provider: p, apiKey } }); setStored({ ...(stored ?? {}), [p]: Boolean(apiKey) }); setKey({ ...key, [p]: "" }); setNote({ p, ok: true, text: apiKey ? "The provider accepted the key. It is stored encrypted and will not be shown again." : "Key removed." }); } catch (e) { setNote({ p, ok: false, text: (e as Error).message }); } finally { setBusy(""); } };
  return (
    <div style={{ marginTop: 14 }}>
      <p className="small" style={{ margin: "0 0 4px" }}><b>Cloud provider keys</b> <span className="muted">(used for fallback and for jobs given to that provider; saving one spends nothing, and none is used while the monthly limit is $0)</span></p>
      {KEY_PROVIDERS.map(([p, label]) => <div key={p} className="row" style={{ gap: 8, flexWrap: "wrap", marginTop: 6, alignItems: "center" }}>
        <span className="small" style={{ width: 96 }}><b>{label}</b></span>
        <span className={`badge ${stored?.[p] ? "ok" : ""}`}>{stored === null ? "Checking…" : stored[p] ? "Key stored" : "No key"}</span>
        <input type="password" autoComplete="off" aria-label={`${label} key`} placeholder={stored?.[p] ? "Paste a new key to replace it" : "Paste the key"} value={key[p] ?? ""} onChange={(e) => setKey({ ...key, [p]: e.target.value })} style={{ maxWidth: 280 }} />
        <button disabled={busy === p || !(key[p] ?? "").trim()} onClick={() => send(p, (key[p] ?? "").trim())}>{busy === p ? "Testing…" : "Test and save"}</button>
        {stored?.[p] && <button disabled={busy === p} onClick={() => send(p, "")}>Remove</button>}
        {note?.p === p && <span className={`small ${note.ok ? "" : "err"}`} role={note.ok ? "status" : "alert"}>{note.text}{!note.ok && /password|recent/i.test(note.text) ? <> <a href="/account">Enter your password again</a>, then come back.</> : null}</span>}
      </div>)}
    </div>
  );
}
interface Method { method: string; label: string; state: string; why: string; quality: string; time: string; cost: string; needs: string }
interface Money { limitUsd: number; limitDayUsd: number; limitPieceUsd: number; spentUsd: number; spentTodayUsd: number; spentByJob: Array<{ job: string; provider: string; model: string; answers: number; costUsd: number | null }>; production: { tiers: Record<string, string>; chosen: { label: string; why: string }; methods: Method[] } }
const MSTATE: Record<string, string> = { ready: "Ready", needs_asset: "Needs material", needs_provider: "Needs a provider", needs_budget: "Needs a limit above $0", not_built: "Not available yet" };
/** What was really spent, and how videos are made. Figures come from the cost records; a job with no record shows none. */
function Spending({ brandId, tier, method, onTier }: { brandId: string; tier: string; method?: string; onTier: (tier: string, method?: string) => void }) {
  const [m, setM] = useState<Money | null>(null), [err, setErr] = useState("");
  useEffect(() => { api<Money>(`/api/brain/routes?brandId=${brandId}`).then(setM).catch((e) => setErr((e as Error).message)); }, [brandId]);
  if (err) return <p className="small err" role="alert">{err}</p>;
  if (!m) return <p className="small muted">Reading the cost records…</p>;
  const usd = (n: number | null) => (n === null ? "—" : `$${n.toFixed(n > 0 && n < 1 ? 4 : 2)}`);
  return (
    <>
      <p className="small" style={{ margin: "14px 0 4px" }}><b>Spent so far</b>: {usd(m.spentUsd)} this month, {usd(m.spentTodayUsd)} today.{m.spentByJob.length === 0 ? " No paid answer has been recorded." : ""}</p>
      {m.spentByJob.length > 0 && <table className="small"><thead><tr><th>Job</th><th>Model</th><th>Answers</th><th>Cost</th></tr></thead><tbody>{m.spentByJob.map((r) => <tr key={`${r.job}${r.provider}${r.model}`}><td>{r.job}</td><td>{r.provider}: {r.model}</td><td>{r.answers}</td><td>{usd(r.costUsd)}</td></tr>)}</tbody></table>}
      <h3 id="production">How videos are made</h3>
      <label htmlFor="ap-tier">Production level</label>
      <select id="ap-tier" value={tier} onChange={(e) => onTier(e.target.value, e.target.value === "custom" ? method ?? "motion_graphics" : undefined)}>{Object.entries(m.production.tiers).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      {tier === "custom" && <><label htmlFor="ap-method">Method</label><select id="ap-method" value={method ?? "motion_graphics"} onChange={(e) => onTier("custom", e.target.value)}>{m.production.methods.map((x) => <option key={x.method} value={x.method}>{x.label}{x.state === "ready" ? "" : ` (${MSTATE[x.state]})`}</option>)}</select></>}
      <p className="small muted" style={{ margin: "4px 0 8px" }}>With the saved level, a video with no recordings of yours would be made with: <b>{m.production.chosen.label}</b>. {m.production.chosen.why} The AI Brain chooses per piece and writes its choice, with the alternatives, on each piece.</p>
      <div style={{ overflowX: "auto" }}><table className="small"><thead><tr><th>Method</th><th>Now</th><th>Picture quality</th><th>Time</th><th>Cost</th><th>Needs</th></tr></thead>
        <tbody>{m.production.methods.map((x) => <tr key={x.method}><td><b>{x.label}</b></td><td><span className={`badge ${x.state === "ready" ? "ok" : ""}`}>{MSTATE[x.state] ?? x.state}</span>{x.state !== "ready" ? <><br />{x.why}</> : null}</td><td>{x.quality}</td><td>{x.time}</td><td>{x.cost}</td><td>{x.needs}</td></tr>)}</tbody></table></div>
    </>
  );
}

/** One word asked of the model saved for a job. The answer says what really happened: connected, refused by a limit, no key, or served by a worker. */
function RoleTest({ brandId, role }: { brandId: string; role: string }) {
  const [busy, setBusy] = useState(false), [r, setR] = useState<{ ok: boolean; state: string; why?: string; model?: string; provider?: string; ms?: number; costUsd?: number | null; estimateUsd?: number | null } | null>(null);
  const run = async () => { setBusy(true); try { setR(await api("/api/brain/routes/test", { method: "POST", json: { brandId, role } })); } catch (e) { setR({ ok: false, state: "failed", why: (e as Error).message }); } finally { setBusy(false); } };
  const label = !r ? "" : r.ok ? `Connected: ${r.provider} ${r.model} answered in ${((r.ms ?? 0) / 1000).toFixed(1)} s${r.costUsd != null ? `, cost $${r.costUsd.toFixed(5)}` : ", cost not known"}` : r.state === "credentials_required" ? `No key yet. ${r.why}` : r.state === "worker" ? r.why : r.state === "not_allowed" ? `Not allowed by your limits. ${r.why}` : `Failed. ${r.why}`;
  return <div style={{ flex: "1 1 100%" }} className="row"><button type="button" disabled={busy} onClick={run}>{busy ? "Testing…" : "Test"}</button>{r && <span className="small" role="status" style={{ marginLeft: 8 }}><span className={`badge ${r.ok ? "ok" : r.state === "failed" ? "err" : ""}`}>{r.ok ? "Connected" : r.state === "worker" ? "Worker" : r.state === "credentials_required" ? "Credentials required" : r.state === "not_allowed" ? "Not allowed" : "Failed"}</span> {label}</span>}</div>;
}

/** Approves every piece shown at its proposed account and time, one after the other. A piece that is refused says why and the rest go on. */
export function ApproveAll({ rows, zone }: { rows: Array<{ id: string; accountId: string; when: string; label: string }>; zone: string }) {
  const router = useRouter(), [busy, setBusy] = useState(false), [done, setDone] = useState<string[]>([]), [errs, setErrs] = useState<string[]>([]);
  if (!rows.length) return null;
  const go = async () => {
    if (!window.confirm(`Approve and schedule all ${rows.length} pieces at the times shown? While publishing is on hold nothing goes out; it waits in the queue.`)) return;
    setBusy(true); setDone([]); setErrs([]);
    for (const r of rows) { try { await api(`/api/campaigns/items/${r.id}`, { method: "POST", json: { decision: "approve", accountId: r.accountId, scheduledAt: new Date(r.when).toISOString(), timezone: zone } }); setDone((d) => [...d, r.label]); } catch (e) { setErrs((x) => [...x, `${r.label}: ${(e as Error).message}`]); } }
    setBusy(false); router.refresh();
  };
  return <div className="card" style={{ marginTop: 12 }}>
    <button className="primary" disabled={busy} onClick={() => void go()}>{busy ? `Approving… ${done.length} of ${rows.length}` : `Approve and schedule all ${rows.length}`}</button>
    <span className="small muted" style={{ marginLeft: 10 }}>Each piece goes to the account and time shown on its card. Change a card first if you want something else.</span>
    {errs.map((e) => <div key={e} className="msg err" role="alert">{e}</div>)}
  </div>;
}

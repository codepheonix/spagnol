"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "./api";

interface Worker { id: string; name: string; paused: boolean; online: boolean; lastSeenAt: string | null; stats: { cpu?: number; memUsedGb?: number; memTotalGb?: number; diskFreeGb?: number | null; platform?: string; gpu?: string | null } | null }
interface Job { id: string; kind: string; status: string; progress: number; stage: string | null; attempts: number; error: string | null; createdAt: string; startedAt: string | null; finishedAt: string | null }
const KIND: Record<string, string> = { render: "Make a video", analyse: "Analyse a video" };
const STATUS: Record<string, string> = { queued: "Waiting", running: "Working", succeeded: "Done", failed: "Failed", cancelled: "Cancelled" };

/** The owner's computers, what each is doing, and the queue of video work. */
export function LocalComputer({ initial, appUrl }: { initial: { workers: Worker[]; jobs: Job[] }; appUrl: string }) {
  const [d, setD] = useState(initial); const [name, setName] = useState(""); const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => setD(await api("/api/creative/jobs")), []);
  useEffect(() => { const t = setInterval(() => void load().catch(() => undefined), 8_000); return () => clearInterval(t); }, [load]);
  const go = async (fn: () => Promise<unknown>) => { setBusy(true); setErr(null); try { await fn(); await load(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  return (
    <>
      {err && <div className="msg err" role="alert">{err}</div>}
      {d.workers.map((w) => (
        <div className="card" key={w.id} style={{ marginBottom: 12 }}>
          <div className="row" style={{ justifyContent: "space-between" }}><h2 style={{ margin: 0 }}>{w.name}</h2><span className={`badge ${w.online && !w.paused ? "ok" : ""}`}>{w.paused ? "Paused" : w.online ? "Online" : "Offline"}</span></div>
          <p className="small muted">{w.lastSeenAt ? `Last seen ${new Date(w.lastSeenAt).toLocaleString()}` : "Has not connected yet"}</p>
          {w.stats && <p className="small">Processor {w.stats.cpu ?? "—"}% · Memory {w.stats.memUsedGb ?? "—"} of {w.stats.memTotalGb ?? "—"} GB · Free disk {w.stats.diskFreeGb ?? "—"} GB · Graphics {w.stats.gpu ?? "not detected"} · {w.stats.platform}</p>}
          <div className="row" style={{ gap: 8 }}>
            <button disabled={busy} onClick={() => void go(() => api(`/api/creative/workers/${w.id}`, { method: "POST", json: { action: w.paused ? "resume" : "pause" } }))}>{w.paused ? "Resume" : "Pause"}</button>
            <button className="danger" disabled={busy} onClick={() => { if (window.confirm("Remove this computer? Its token stops working at once.")) void go(() => api(`/api/creative/workers/${w.id}`, { method: "POST", json: { action: "revoke" } })); }}>Remove</button>
          </div>
        </div>
      ))}
      <div className="card">
        <h2 style={{ marginTop: 0 }}>{d.workers.length ? "Add another computer" : "Connect your computer"}</h2>
        <label htmlFor="pc-name">Name</label>
        <input id="pc-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Office workstation" />
        <button className="primary" style={{ marginTop: 8 }} disabled={busy} onClick={() => void go(async () => { const r = await api<{ token: string }>("/api/creative/workers", { method: "POST", json: { name } }); setToken(r.token); setName(""); })}>Create its token</button>
        {token && (
          <div style={{ marginTop: 14 }}>
            <p className="small"><b>Copy this now. It is shown once.</b> Follow the setup guide (docs/LOCAL-WORKER.md in the project), then run on that computer:</p>
            <pre style={{ whiteSpace: "pre-wrap", wordBreak: "break-all" }}>{`export IGERALD_URL=${appUrl || (typeof window === "undefined" ? "" : window.location.origin)}\nexport IGERALD_WORKER_TOKEN=${token}\nnode packages/creative/src/worker.mjs`}</pre>
            <button onClick={() => setToken(null)}>I have copied it</button>
          </div>
        )}
      </div>
      <h2 style={{ marginTop: 28 }}>Video work</h2>
      {!d.jobs.length ? <p className="muted">No work yet. Make a video in the <a href="/studio">AI Video Studio</a> or analyse one on <a href="/viral">Viral Intelligence</a>.</p> : (
        <div className="table-wrap"><table><thead><tr><th>Work</th><th>Status</th><th>Added</th><th></th></tr></thead><tbody>
          {d.jobs.map((j) => <tr key={j.id}><td>{KIND[j.kind] ?? j.kind}</td><td>{STATUS[j.status] ?? j.status}{j.status === "running" ? ` ${j.progress}%, ${j.stage ?? ""}` : ""}{j.error ? <div className="small muted">{j.error}</div> : null}</td><td>{new Date(j.createdAt).toLocaleString()}</td>
            <td>{["queued", "running"].includes(j.status) && <button className="small" disabled={busy} onClick={() => void go(() => api(`/api/creative/jobs/${j.id}`, { method: "POST", json: { action: "cancel" } }))}>Cancel</button>}{["failed", "cancelled"].includes(j.status) && <button className="small" disabled={busy} onClick={() => void go(() => api(`/api/creative/jobs/${j.id}`, { method: "POST", json: { action: "retry" } }))}>Try again</button>}</td></tr>)}
        </tbody></table></div>
      )}
    </>
  );
}

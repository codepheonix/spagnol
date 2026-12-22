"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./api";

type Report = { added: number; sources: Array<{ name: string; found: number; added: number; error: string | null }> };
function useAct() {
  const router = useRouter(), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null), [rep, setRep] = useState<Report | null>(null);
  const act = async (fn: () => Promise<Report>) => { setBusy(true); setErr(null); setRep(null); try { setRep(await fn()); router.refresh(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  return { busy, err, rep, act };
}
const Result = ({ rep, err }: { rep: Report | null; err: string | null }) => (<>
  {rep && <div className="msg ok" role="status">{rep.added} new reference{rep.added === 1 ? "" : "s"}.<ul className="small" style={{ margin: "6px 0 0", paddingLeft: 18 }}>{rep.sources.map((s) => <li key={s.name}>{s.name}: {s.error ? `could not be read (${s.error})` : `${s.found} found, ${s.added} new`}</li>)}</ul></div>}
  {err && <div className="msg err" role="alert">{err}</div>}
</>);

export function DiscoverNow({ brandId, sources }: { brandId: string; sources: number }) {
  const { busy, err, rep, act } = useAct();
  return (<>
    <button disabled={busy || sources === 0} onClick={() => act(() => api<Report>("/api/brain/discovery", { method: "POST", json: { brandId } }))}>{busy ? "Reading the sources…" : "Read the sources now"}</button>
    {sources === 0 && <span className="small muted"> No source is set yet. Add them in <a href="/autopilot#sources">Autopilot</a>, or paste a link below.</span>}
    <Result rep={rep} err={err} />
  </>);
}

export function AddReferenceLink({ brandId, kinds }: { brandId: string; kinds: Array<[string, string]> }) {
  const { busy, err, rep, act } = useAct(), [url, setUrl] = useState(""), [kind, setKind] = useState("evergreen");
  return (
    <form style={{ marginTop: 14, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end" }} onSubmit={(e) => { e.preventDefault(); void act(async () => { const r = await api<Report>("/api/brain/references", { method: "POST", json: { brandId, url, kind } }); setUrl(""); return r; }); }}>
      <label style={{ flex: "1 1 320px" }}>Paste a link to learn from<input type="url" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" /></label>
      <label>File it under<select value={kind} onChange={(e) => setKind(e.target.value)}>{kinds.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <button type="submit" disabled={busy || !url}>{busy ? "Adding…" : "Add reference"}</button>
      <div style={{ flexBasis: "100%" }}><Result rep={rep} err={err} /></div>
    </form>
  );
}

"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./api";

interface Model { id: string; name: string; description: string; durations: number[]; resolutions: string[]; audio: boolean; pricePerSecond: { withAudio: number | null; withoutAudio: number | null } }
interface Plan { model: string; resolution: string; audio: boolean; clips: Array<{ index: number; seconds: number }>; totalSeconds: number; pricePerSecond: number; estimateUsd: number }
interface Clip { index: number; seconds: number; status: string; mediaId: string | null; costUsd: number | null; error: string | null }
interface Render { id: string; model: string; status: string; estimateUsd: number; costUsd: number | null; mediaId: string | null; error: string | null; clips: Clip[]; createdAt: string }

const usd = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `$${n.toFixed(2)}`);
const price = (m: Model, audio: boolean) => (audio && m.audio ? (m.pricePerSecond.withAudio ?? m.pricePerSecond.withoutAudio) : (m.pricePerSecond.withoutAudio ?? m.pricePerSecond.withAudio));
const CLIP: Record<string, string> = { planned: "waiting", submitting: "sending", pending: "being made", completed: "done", failed: "failed", uncertain: "check OpenRouter" };
const RENDER: Record<string, string> = { queued: "Starting", generating: "Making the clips", joining: "Joining the clips", done: "Ready", failed: "Failed" };
const ACTIVE = ["queued", "generating", "joining"];

/** Makes a video for one idea through OpenRouter. Nothing is spent until the owner confirms the price shown. */
export function VideoMaker({ ideaId, scenes }: { ideaId: string; scenes: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [models, setModels] = useState<Model[] | null>(null);
  const [modelId, setModelId] = useState("");
  const [audio, setAudio] = useState(true);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [renders, setRenders] = useState<Render[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [needsKey, setNeedsKey] = useState(false);

  const latest = renders[0] ?? null;
  const active = latest ? ACTIVE.includes(latest.status) : false;

  const loadRenders = useCallback(async () => {
    const r = await api<{ renders: Render[] }>(`/api/brain/ideas/${ideaId}/video`);
    setRenders(r.renders);
    return r.renders;
  }, [ideaId]);

  useEffect(() => { void loadRenders().catch(() => undefined); }, [loadRenders]);

  // While a video is being made, check every 10 seconds; refresh the page once when it settles.
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => {
      void loadRenders().then((r) => { if (r[0] && !ACTIVE.includes(r[0].status)) router.refresh(); }).catch(() => undefined);
    }, 10_000);
    return () => clearInterval(t);
  }, [active, loadRenders, router]);

  const sorted = useMemo(() => (models ?? []).filter((m) => price(m, audio) !== null).sort((a, b) => (price(a, audio) ?? 0) - (price(b, audio) ?? 0)), [models, audio]);
  const chosen = sorted.find((m) => m.id === modelId) ?? null;

  const openPanel = async () => {
    setOpen(true); setErr(null);
    if (models) return;
    try {
      const r = await api<{ models: Model[] }>("/api/video/models");
      setModels(r.models);
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === "video_key_missing") setNeedsKey(true);
      else setErr((e as Error).message);
    }
  };

  // A new choice means a new price: ask the server, never compute the charge here.
  useEffect(() => {
    setPlan(null); setConfirming(false);
    if (!modelId) return;
    let stale = false;
    void api<{ plan: Plan }>(`/api/brain/ideas/${ideaId}/video/estimate`, { method: "POST", json: { model: modelId, audio } })
      .then((r) => { if (!stale) setPlan(r.plan); })
      .catch((e) => { if (!stale) setErr((e as Error).message); });
    return () => { stale = true; };
  }, [ideaId, modelId, audio]);

  const generate = async () => {
    if (!plan) return;
    setBusy(true); setErr(null);
    try {
      await api(`/api/brain/ideas/${ideaId}/video`, { method: "POST", json: { model: plan.model, audio: plan.audio, resolution: plan.resolution, confirmedUsd: plan.estimateUsd } });
      setConfirming(false);
      await loadRenders();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="video-maker" style={{ marginTop: 12 }}>
      {latest && (
        <div className="card" style={{ padding: 12, marginBottom: 8 }}>
          <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
            <strong>Video: {RENDER[latest.status] ?? latest.status}</strong>
            <span className="muted">confirmed {usd(latest.estimateUsd)} · charged so far {usd(latest.costUsd)}</span>
          </div>
          {latest.status === "done" && latest.mediaId && (
            <>
              <video src={`/api/media/${latest.mediaId}`} controls playsInline preload="metadata" style={{ width: "100%", maxWidth: 270, aspectRatio: "9 / 16", borderRadius: 12, marginTop: 8, background: "#000" }} />
              <p className="muted" style={{ marginBottom: 0 }}>Watch it before you approve. It is in your Media library and on this idea.</p>
            </>
          )}
          <ul className="muted" style={{ margin: "8px 0 0", paddingLeft: 18 }}>
            {latest.clips.map((c) => <li key={c.index}>Scene {c.index + 1} ({c.seconds} s): {CLIP[c.status] ?? c.status}{c.costUsd !== null ? ` · ${usd(c.costUsd)}` : ""}{c.error ? ` — ${c.error}` : ""}</li>)}
          </ul>
          {latest.error && <div className={`msg ${latest.status === "failed" ? "err" : ""}`} role="status">{latest.error}</div>}
        </div>
      )}

      {!open && !active && <button onClick={() => void openPanel()}>{latest?.status === "done" ? "Make another video" : "Make video"}</button>}

      {open && !active && (
        <div className="card" style={{ padding: 12 }}>
          {needsKey ? (
            <p style={{ margin: 0 }}>Add an OpenRouter key in <a href="/settings#video">Settings → Video</a> first. iGerald uses it only for video.</p>
          ) : !models ? (
            <p className="muted" style={{ margin: 0 }}>{err ?? "Reading OpenRouter's video models and prices…"}</p>
          ) : (
            <>
              <label htmlFor={`vm-${ideaId}`}>Video model (cheapest first, live prices from OpenRouter)</label>
              <select id={`vm-${ideaId}`} value={modelId} onChange={(e) => { setModelId(e.target.value); setErr(null); }}>
                <option value="">Choose a model…</option>
                {sorted.map((m) => <option key={m.id} value={m.id}>{m.name} — {usd(price(m, audio))}/second{audio && m.audio ? " with sound" : ""}</option>)}
              </select>
              <label className="row" style={{ gap: 8, alignItems: "center", marginTop: 8 }}>
                <input type="checkbox" checked={audio} onChange={(e) => setAudio(e.target.checked)} /> With sound and narration (where the model can)
              </label>
              {chosen?.description && <p className="muted" style={{ marginTop: 6 }}>{chosen.description}</p>}
              {plan && (
                <p style={{ marginBottom: 8 }}>
                  {plan.clips.length} clip{plan.clips.length === 1 ? "" : "s"} ({plan.clips.map((c) => `${c.seconds} s`).join(" + ")} = {plan.totalSeconds} s, 9:16, {plan.resolution}{plan.audio ? ", with sound" : ", silent"}) — <strong>about {usd(plan.estimateUsd)}</strong> on your OpenRouter account.
                  {scenes > plan.clips.length ? ` Only the first ${plan.clips.length} scenes are made.` : ""}
                </p>
              )}
              {err && <div className="msg err" role="alert">{err}</div>}
              <div className="row" style={{ marginTop: 8 }}>
                {!confirming ? (
                  <>
                    <button className="primary" disabled={!plan} onClick={() => setConfirming(true)}>{plan ? `Generate for ${usd(plan.estimateUsd)}` : "Generate"}</button>
                    <button onClick={() => { setOpen(false); setConfirming(false); }}>Close</button>
                  </>
                ) : (
                  <>
                    <button className="primary" disabled={busy || !plan} onClick={() => void generate()}>{busy ? "Starting…" : `Yes, spend ${usd(plan?.estimateUsd)}`}</button>
                    <button disabled={busy} onClick={() => setConfirming(false)}>Cancel</button>
                  </>
                )}
              </div>
              {confirming && <p className="muted" style={{ marginBottom: 0 }}>OpenRouter charges per second of video it makes; iGerald shows what each scene actually cost. Nothing is posted: you watch the video first.</p>}
            </>
          )}
        </div>
      )}
    </div>
  );
}

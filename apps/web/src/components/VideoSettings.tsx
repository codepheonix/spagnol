"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./api";

/** The OpenRouter key used only for video. Write-only; checked with OpenRouter before it is saved. */
export function VideoSettings({ configured }: { configured: boolean }) {
  const router = useRouter();
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const save = async (value: string) => {
    setBusy(true); setMsg(null); setErr(null);
    try {
      const r = await api<{ configured: boolean; limitRemaining: number | null }>("/api/settings/video", { method: "POST", json: { key: value } });
      setKey("");
      setMsg(r.configured ? `Saved.${r.limitRemaining !== null ? ` This key can still spend $${r.limitRemaining.toFixed(2)}.` : ""} Make a video from an idea on Content brain.` : "Removed.");
      router.refresh();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="card" id="video">
      <h3 style={{ marginTop: 0 }}>Video (OpenRouter)</h3>
      <p className="small muted">
        Makes the videos for your ideas with OpenRouter&apos;s video models. Separate from the AI drafts key, so Claude keeps doing research and writing. Status: {configured ? <span className="badge ok">configured</span> : <span className="badge">not set</span>}.
        Nothing is spent until you confirm the price of a video. Tip: give this key a spending limit at openrouter.ai → Keys.
      </p>
      <label htmlFor="video-key">OpenRouter API key</label>
      <input id="video-key" type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" spellCheck={false} placeholder={configured ? "•••••• (leave empty to keep)" : "sk-or-…"} />
      <div className="row" style={{ marginTop: 8 }}>
        <button className="primary" disabled={busy || !key.trim()} onClick={() => void save(key.trim())}>{busy ? "Checking…" : "Save video key"}</button>
        {configured && <button className="danger" disabled={busy} onClick={() => { if (window.confirm("Remove the video key? Videos being made will stop.")) void save(""); }}>Remove key</button>}
      </div>
      {msg && <div className="msg ok" role="status">{msg}</div>}
      {err && <div className="msg err" role="alert">{err}</div>}
    </div>
  );
}

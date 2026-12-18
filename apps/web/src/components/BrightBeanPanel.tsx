"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./api";

export type BrightBeanState = "not_configured" | "configured" | "awaiting_accounts" | "operational" | "limited" | "needs_reconnect" | "unavailable";

export interface BrightBeanSummary {
  state: BrightBeanState;
  method?: string;
  lastSyncAt?: string | null;
  lastError?: string | null;
  accounts: { id: string; provider: string; displayName: string; username: string | null; status: string; lastError: string | null }[];
}

const LABEL: Record<BrightBeanState, string> = {
  not_configured: "Not connected",
  configured: "Connected — no channels imported yet",
  awaiting_accounts: "Connected — no channels shared yet",
  operational: "Working",
  limited: "Working, some channels need attention",
  needs_reconnect: "Needs reconnecting",
  unavailable: "BrightBean did not answer",
};

const BADGE: Record<BrightBeanState, string> = { not_configured: "", configured: "", awaiting_accounts: "", operational: "ok", limited: "warning", needs_reconnect: "needs_reconnect", unavailable: "error" };

/** Opens BrightBean's own sign-in (OAuth + PKCE). The browser leaves iGerald and comes back to /api/brightbean/callback. */
export function BrightBeanConnectButton({ workspaceId, label = "Connect with BrightBean", className = "primary" }: { workspaceId: string; label?: string; className?: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      <button
        className={className}
        disabled={busy || !workspaceId}
        onClick={async () => {
          setBusy(true);
          setErr(null);
          try {
            const r = await api<{ redirectUrl: string }>(`/api/brands/${workspaceId}/brightbean/connect`, { method: "POST" });
            window.location.assign(r.redirectUrl);
          } catch (e) {
            setErr((e as Error).message);
            setBusy(false);
          }
        }}
      >
        {busy ? "Opening BrightBean…" : label}
      </button>
      {err && <div className="msg err" role="alert">{err}</div>}
    </>
  );
}

export function BrightBeanSyncButton({ workspaceId, className = "small" }: { workspaceId: string; className?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <>
      <button
        className={className}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setMsg(null);
          try {
            const r = await api<{ imported: number; skipped: string[]; removed: number; duplicates: { provider: string; handle: string }[] }>(`/api/brands/${workspaceId}/brightbean/sync`, { method: "POST" });
            const parts = [`${r.imported} channel${r.imported === 1 ? "" : "s"} up to date.`];
            if (r.skipped.length) parts.push(`Not imported (no iGerald card yet): ${r.skipped.join(", ")}.`);
            if (r.removed) parts.push(`${r.removed} no longer shared with iGerald.`);
            if (r.duplicates.length) parts.push(`Also connected another way: ${r.duplicates.map((d) => `${d.provider} @${d.handle}`).join(", ")} — choose one of the two when you publish, so nothing goes out twice.`);
            setMsg({ ok: true, text: parts.join(" ") });
            router.refresh();
          } catch (e) {
            setMsg({ ok: false, text: (e as Error).message });
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Synchronizing…" : "Synchronize accounts"}
      </button>
      {msg && <div className={`msg ${msg.ok ? "ok" : "err"}`} role="status">{msg.text}</div>}
    </>
  );
}

export function BrightBeanPanel({ workspaceId, workspaceName, summary }: { workspaceId: string; workspaceName: string; summary: BrightBeanSummary }) {
  const router = useRouter();
  const [key, setKey] = useState("");
  const [keyBusy, setKeyBusy] = useState(false);
  const [keyMsg, setKeyMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const connected = summary.state !== "not_configured";
  const live = summary.accounts.filter((a) => a.status !== "disconnected");

  return (
    <section className="card" aria-labelledby="bb-title" style={{ marginBottom: 18 }}>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0 }}>
          <h3 id="bb-title" style={{ margin: 0 }}>BrightBean for {workspaceName}</h3>
          <p className="small muted" style={{ margin: "4px 0 0", maxWidth: "70ch" }}>
            Connects Instagram, Facebook, LinkedIn, TikTok, YouTube, Threads, Pinterest, Bluesky and Google Business through BrightBean&apos;s approved apps — no developer app for you or your clients. BrightBean&apos;s Free plan costs nothing; iGerald never turns on a paid plan or a trial.
          </p>
        </div>
        <span className={`badge ${BADGE[summary.state]}`}>{LABEL[summary.state]}</span>
      </div>

      {summary.lastError && summary.state !== "operational" && <div className="msg err" role="alert" style={{ marginTop: 10 }}>{summary.lastError}</div>}

      {!connected ? (
        <>
          <ol className="steps" style={{ marginTop: 12 }}>
            <li>BrightBean opens. Sign in (or create a free account) and pick the BrightBean workspace for {workspaceName}.</li>
            <li>Tick the channels iGerald may use and the permissions. Turn on <b>Publish and schedule without approval</b> if approved posts should go out at their time; without it they wait in BrightBean&apos;s Review.</li>
            <li>You come back here and the channels appear under this workspace.</li>
          </ol>
          <div className="actions"><BrightBeanConnectButton workspaceId={workspaceId} /></div>
        </>
      ) : (
        <>
          {live.length > 0 && (
            <ul className="small" style={{ margin: "12px 0 0", paddingLeft: 18 }}>
              {live.map((a) => (
                <li key={a.id}>
                  {a.provider}: <b>{a.username ? `@${a.username}` : a.displayName}</b> {a.status !== "connected" && <span className={`badge ${a.status}`}>{a.status === "needs_reconnect" ? "Reconnect in BrightBean" : a.status}</span>}
                </li>
              ))}
            </ul>
          )}
          <p className="small muted" style={{ marginTop: 10 }}>
            {summary.method === "api_key" ? "Connected with an API key." : "Connected by signing in to BrightBean."} {summary.lastSyncAt ? `Last synchronized ${new Date(summary.lastSyncAt).toLocaleString()}.` : "Not synchronized yet."}
          </p>
          <div className="actions" style={{ flexWrap: "wrap" }}>
            <BrightBeanSyncButton workspaceId={workspaceId} />
            <a className="btn small" href="https://platform.brightbean.xyz" target="_blank" rel="noopener noreferrer">Add another account in BrightBean</a>
            {summary.state === "needs_reconnect" && <BrightBeanConnectButton workspaceId={workspaceId} label="Reconnect BrightBean" className="primary small" />}
            <button
              className="danger small"
              onClick={async () => {
                if (!window.confirm(`Disconnect BrightBean from ${workspaceName}? Its accounts stop publishing from iGerald; posts and history are kept. You can connect again at any time.`)) return;
                await api(`/api/brands/${workspaceId}/brightbean`, { method: "DELETE" });
                router.refresh();
              }}
            >
              Disconnect
            </button>
          </div>
          <p className="small muted">To add a network: in BrightBean open Workspace settings → Social Accounts, connect it, then press Synchronize accounts here. New channels must also be ticked for iGerald under API &amp; MCP → Connected apps.</p>
        </>
      )}

      <details style={{ marginTop: 12 }}>
        <summary className="small">Use a BrightBean API key instead</summary>
        <p className="small muted">For automations or if signing in does not suit you. In BrightBean: Workspace settings → API &amp; MCP → Create API key. The key is checked with BrightBean, stored encrypted and never shown again.</p>
        <label htmlFor="bb-key">API key</label>
        <input id="bb-key" type="password" autoComplete="off" value={key} placeholder="bb_live_…" onChange={(e) => setKey(e.target.value)} />
        {keyMsg && <div className={`msg ${keyMsg.ok ? "ok" : "err"}`} role="status">{keyMsg.text}</div>}
        <div className="actions">
          <button
            className="small"
            disabled={!key || keyBusy}
            onClick={async () => {
              setKeyBusy(true);
              setKeyMsg(null);
              try {
                const r = await api<{ imported: number; skipped: string[] }>(`/api/brands/${workspaceId}/brightbean/key`, { method: "POST", json: { apiKey: key } });
                setKey("");
                setKeyMsg({ ok: true, text: `Key accepted. ${r.imported} channel${r.imported === 1 ? "" : "s"} imported.` });
                router.refresh();
              } catch (e) {
                const m = (e as Error).message;
                setKeyMsg({ ok: false, text: /Confirm your password/.test(m) ? "For your safety, sign in again (Account → Security) before adding a key, then try once more." : m });
              } finally {
                setKeyBusy(false);
              }
            }}
          >
            {keyBusy ? "Checking…" : "Save key"}
          </button>
        </div>
      </details>
    </section>
  );
}

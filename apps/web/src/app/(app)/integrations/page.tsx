import Link from "next/link";
import { INTEGRATION_STATES, brightBeanStatus, getAiConfig, getSetting, getZernioConfig, integrationsBoard, providerAppStatus, formatInZone } from "@sm/core";
import { ProviderKey, RunProvider } from "@/components/Continuous";
import { getActiveBrand, requireUser } from "@/lib/auth";
import { BrightBeanPanel, type BrightBeanSummary } from "@/components/BrightBeanPanel";

export const metadata = { title: "Integrations" };

export default async function IntegrationsPage() {
  const user = await requireUser();
  const [apps, ai, zernio, lastTick] = await Promise.all([providerAppStatus(), getAiConfig(), getZernioConfig(), getSetting<{ at?: string }>("jobs.lastTick")]);
  const active = await getActiveBrand(user);
  const bb = active ? (JSON.parse(JSON.stringify(await brightBeanStatus(user.id, active.id))) as BrightBeanSummary) : null;
  const discovery = active ? await integrationsBoard(active.id) : [];
  const tickAt = lastTick?.at && !Number.isNaN(Date.parse(lastTick.at)) ? new Date(lastTick.at) : null;
  const meta = Boolean(apps.META_APP_ID && apps.META_APP_SECRET);
  const ig = Boolean(apps.INSTAGRAM_APP_ID && apps.INSTAGRAM_APP_SECRET);
  const rows: Array<{ name: string; what: string; cost: string; state: string; badge: string; href?: string; action?: string }> = [
    { name: "BrightBean", what: "Preferred route for Instagram, Facebook, LinkedIn, TikTok, YouTube, Threads, Pinterest, Bluesky and Google Business, with BrightBean's approved apps. One connection per workspace.", cost: "Free plan (€0). iGerald never starts a trial or a paid plan.", state: bb ? (bb.state === "not_configured" ? "Not connected" : bb.state === "operational" ? "Working" : bb.state.replace(/_/g, " ")) : "No workspace", badge: bb?.state === "operational" ? "ok" : bb?.state === "needs_reconnect" ? "needs_reconnect" : "", href: "/connections", action: "Open" },
    { name: "Meta app (Facebook + Instagram)", what: "Lets Facebook and Instagram open their sign-in page for this installation. Direct, official API.", cost: "Free", state: meta ? "Registered" : "Not registered", badge: meta ? "ok" : "warn", href: "/accounts/setup/meta", action: meta ? "Review" : "Register" },
    { name: "Instagram sign-in app", what: "Optional: sign in on Instagram directly, without a Facebook Page.", cost: "Free", state: ig ? "Registered" : "Not registered", badge: ig ? "ok" : "", href: "/accounts/setup/meta", action: "Open setup" },
    { name: "AI provider", what: "The model that writes drafts: Claude, OpenRouter or any OpenAI-compatible server.", cost: "Pay per use, to the provider you chose", state: ai ? `Connected — ${ai.provider === "anthropic" ? "Claude" : ai.provider === "openrouter" ? "OpenRouter" : "custom server"}${ai.model ? `, ${ai.model}` : ", no model chosen"}` : "No key saved", badge: ai ? "ok" : "", href: "/settings", action: ai ? "Change" : "Add key" },
    { name: "Zernio", what: "Optional managed gateway for platforms and ad accounts. Never required.", cost: "Paid subscription, billed by Zernio", state: zernio ? "Key saved" : "Off", badge: zernio ? "ok" : "", href: "/settings", action: zernio ? "Change" : "Add key" },
    { name: "Scheduler", what: "Runs scheduled posts and replies every minute, with no browser open.", cost: "Included", state: tickAt ? `Last run ${formatInZone(tickAt, user.timezone)}` : "No run recorded here", badge: tickAt ? (Date.now() - tickAt.getTime() < 5 * 60_000 ? "ok" : "warn") : "warn", href: "/health", action: "System health" },
  ];
  return (
    <div>
      <h1>Integrations</h1>
      <p className="lead">The services iGerald talks to, what each costs, and whether it is set up. Secrets are stored encrypted and are never shown again after saving.</p>
      {active && bb && <BrightBeanPanel workspaceId={active.id} workspaceName={active.name} summary={bb} />}
      <div className="scroll-x">
        <table>
          <thead><tr><th>Service</th><th>What it is for</th><th>Cost</th><th>State</th><th></th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name}><td><b>{r.name}</b></td><td>{r.what}</td><td className="small">{r.cost}</td><td><span className={`badge ${r.badge}`}>{r.state}</span></td><td>{r.href ? <Link className="btn small" href={r.href}>{r.action}</Link> : null}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted" style={{ marginTop: 14 }}>Connecting individual social accounts happens in <Link href="/connections">Social connections</Link>.</p>
      <h2 id="discovery" style={{ marginTop: 34 }}>Discovery and research sources</h2>
      <p className="lead">Where the Continuous channel looks for subjects. Each source shows the state its own records support, and what you do to switch it on. Nothing here is applied for, accepted or paid on your behalf.</p>
      <details className="small" style={{ marginBottom: 12 }}><summary>What the six states mean</summary><dl>{Object.entries(INTEGRATION_STATES).map(([k, v]) => <div key={k} style={{ margin: "6px 0" }}><dt><b>{v.label}</b></dt><dd className="muted" style={{ margin: 0 }}>{v.means}</dd></div>)}</dl></details>
      {!active && <p className="msg">Create a workspace first: a source is read for a workspace, and its results are kept there.</p>}
      {discovery.map((r) => { const st = INTEGRATION_STATES[r.integration], a = r.activation; return (
        <section key={r.id} className="card" style={{ marginTop: 12 }} id={`src-${r.id}`}>
          <div className="row" style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}><h3 style={{ margin: 0 }}>{r.label}</h3><span className={`badge ${r.integration === "verified_with_real_data" ? "ok" : r.integration === "unavailable" ? "err" : r.integration === "implemented" || r.integration === "connected" ? "" : "warn"}`}>{st.label}</span></div>
          <p style={{ margin: "6px 0" }}>{r.what}</p>
          <p className="small muted" style={{ margin: "4px 0" }}>{r.evidence ? `Evidence: ${r.evidence}.` : r.integration === "implemented" ? (r.runs ? "It has run here and returned nothing yet." : "Never run in this workspace.") : r.integration === "connected" ? "Credentials accepted; no result read yet." : r.needs ?? st.means}{r.lastError ? ` Last answer: ${r.lastError}` : ""}</p>
          {a && <details open={r.integration === "credentials_required"}><summary>{r.integration === "unavailable" && !a.key ? "Why" : "How to switch it on"}{a.minutes !== "0" && a.minutes !== "—" ? ` (about ${a.minutes}${/^\d+$/.test(a.minutes) ? " minutes" : ""})` : ""}</summary>
            <ol className="small">{a.steps.map((x) => <li key={x} style={{ margin: "4px 0" }}>{x}</li>)}</ol>
            {a.permissions.length > 0 && <p className="small"><b>What it is allowed to do:</b> {a.permissions.join("; ")}</p>}
            <p className="small"><b>Cost:</b> {a.cost}</p>
            {a.url && <p className="small"><a href={a.url} target="_blank" rel="noreferrer noopener">Open the provider&apos;s page</a></p>}
            {a.application && <details className="small"><summary>Text prepared for the provider&apos;s form (you send it, not the app)</summary><p style={{ whiteSpace: "pre-wrap", userSelect: "all" }}>{a.application}</p></details>}
            {a.key && <ProviderKey provider={a.key} />}
          </details>}
          {active && (r.integration === "implemented" || r.integration === "connected" || r.integration === "verified_with_real_data") && <div style={{ marginTop: 8 }}><RunProvider brandId={active.id} id={r.id} /></div>}
        </section>); })}
    </div>
  );
}

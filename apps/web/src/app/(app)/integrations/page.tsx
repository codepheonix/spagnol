import Link from "next/link";
import { brightBeanStatus, getAiConfig, getSetting, getZernioConfig, providerAppStatus, formatInZone } from "@sm/core";
import { getActiveBrand, requireUser } from "@/lib/auth";
import { BrightBeanPanel, type BrightBeanSummary } from "@/components/BrightBeanPanel";

export const metadata = { title: "Integrations" };

export default async function IntegrationsPage() {
  const user = await requireUser();
  const [apps, ai, zernio, lastTick] = await Promise.all([providerAppStatus(), getAiConfig(), getZernioConfig(), getSetting<{ at?: string }>("jobs.lastTick")]);
  const active = await getActiveBrand(user);
  const bb = active ? (JSON.parse(JSON.stringify(await brightBeanStatus(user.id, active.id))) as BrightBeanSummary) : null;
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
    </div>
  );
}

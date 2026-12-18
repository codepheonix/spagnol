import Link from "next/link";
import { prisma } from "@sm/db";
import { listDescriptors } from "@sm/integrations";
import { brightBeanStatus, getZernioConfig, providerAppStatus } from "@sm/core";
import { requireUser, getActiveBrand } from "@/lib/auth";
import { ConnectionCenter, type CardState } from "@/components/ConnectionCenter";
import { BrightBeanPanel, type BrightBeanState, type BrightBeanSummary } from "@/components/BrightBeanPanel";
import { PLATFORMS, platformById } from "@/lib/platforms";

export const metadata = { title: "Social connections" };

type Field = { name: string; label: string; secret?: boolean; placeholder?: string; help?: string };

export default async function ConnectionsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const active = await getActiveBrand(user);
  const workspaces = await prisma.brand.findMany({ where: { ownerId: user.id, archivedAt: null }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, kind: true } });
  const [apps, zernio, accounts] = await Promise.all([
    providerAppStatus(),
    getZernioConfig(),
    prisma.socialAccount.findMany({ where: { brandId: { in: workspaces.map((w) => w.id) }, status: { not: "disconnected" } }, orderBy: { createdAt: "asc" }, select: { id: true, provider: true, displayName: true, username: true, avatarUrl: true, status: true, brandId: true } }),
  ]);
  const bbRows = await prisma.brightBeanConnection.findMany({ where: { brandId: { in: workspaces.map((w) => w.id) } }, select: { brandId: true } });
  const bbSummaries = new Map<string, BrightBeanSummary>();
  for (const w of workspaces) if (w.id === active?.id || bbRows.some((r) => r.brandId === w.id)) bbSummaries.set(w.id, JSON.parse(JSON.stringify(await brightBeanStatus(user.id, w.id))) as BrightBeanSummary);
  const brightBean: Record<string, BrightBeanState> = Object.fromEntries([...bbSummaries].map(([id, s]) => [id, s.state]));
  const descriptors = listDescriptors();
  const names = new Map(workspaces.map((w) => [w.id, w.name]));
  const cards: CardState[] = PLATFORMS.map((p) => {
    const native = p.built ? descriptors.find((d) => d.id === p.id && d.backend === "native") : undefined;
    const connect: CardState["connect"] = !native ? null : native.connect.kind === "credentials" ? { kind: "credentials", fields: (native.connect.fields ?? []) as Field[], notes: native.connect.notes } : native.connect.kind === "oauth" ? { kind: "oauth" } : null;
    return {
      id: p.id,
      connect,
      viaZernio: Boolean(zernio) && descriptors.some((d) => d.id === p.id && d.backend === "zernio"),
      viaBrightBean: descriptors.some((d) => d.id === p.id && d.backend === "brightbean"),
      accounts: accounts.filter((a) => a.provider === p.id).map((a) => ({ id: a.id, displayName: a.displayName, username: a.username, avatarUrl: a.avatarUrl, status: a.status, workspaceId: a.brandId, workspaceName: names.get(a.brandId) ?? "" })),
    };
  });
  const metaReady = Boolean(apps.META_APP_ID && apps.META_APP_SECRET);
  const igLoginReady = Boolean(apps.INSTAGRAM_APP_ID && apps.INSTAGRAM_APP_SECRET);

  return (
    <div>
      <div className="head">
        <div>
          <h1>Social connections</h1>
          <p className="lead">Connect BrightBean once per workspace, then add networks there — no developer apps. Every sign-in happens on the platform&apos;s own page; iGerald never sees or stores a password.</p>
        </div>
        <div className="row">
          <Link className="btn" href="/organizations?add=1">+ Add company</Link>
          <Link className="btn" href="/accounts">All accounts</Link>
        </div>
      </div>

      {sp.connected && <div className="msg ok" role="status">Connected {sp.connected} account{sp.connected === "1" ? "" : "s"}. {sp.provider ? `${platformById(sp.provider)?.name ?? sp.provider}: ` : ""}it is now listed under All accounts.</div>}
      {sp.reconnected && <div className="msg ok" role="status">Permission renewed. Scheduled posts and history for this account are kept.</div>}
      {sp.error && sp.brightbean !== "error" && <div className="msg err" role="alert"><b>The connection was not completed{sp.provider ? ` (${platformById(sp.provider)?.name ?? sp.provider})` : ""}.</b> {sp.error}</div>}
      {sp.brightbean === "connected" && <div className="msg ok" role="status">BrightBean is connected. {sp.imported ?? "0"} channel{sp.imported === "1" ? "" : "s"} imported{sp.skipped ? `; not imported (no iGerald card yet): ${sp.skipped}` : ""}.</div>}
      {sp.brightbean === "error" && <div className="msg err" role="alert"><b>BrightBean was not connected.</b> {sp.error}</div>}
      {active && bbSummaries.get(active.id) && <BrightBeanPanel workspaceId={active.id} workspaceName={active.name} summary={bbSummaries.get(active.id)!} />}

      <ConnectionCenter cards={cards} workspaces={workspaces} activeWorkspaceId={active?.id ?? null} metaReady={metaReady} igLoginReady={igLoginReady} zernioReady={Boolean(zernio)} brightBean={brightBean} openFirst={sp.connect ?? null} />

      <p className="small muted" style={{ maxWidth: "80ch" }}>
        Cards marked “Not available yet” are platforms this app cannot connect to today; selecting one explains why and never pretends to sign in. Platform names and logos belong to their owners and are shown only to identify each service.
      </p>
    </div>
  );
}

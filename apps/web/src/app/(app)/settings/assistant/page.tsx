import Link from "next/link";
import { API_SCOPES, appUrl, listApiTokens } from "@sm/core";
import { getActiveBrand, requireUser } from "@/lib/auth";
import { AssistantKeys } from "@/components/AssistantKeys";

export const dynamic = "force-dynamic";
export default async function AssistantPage() {
  const user = await requireUser(), brand = await getActiveBrand(user);
  if (!brand) return <main><h1>Claude and other assistants</h1><p className="muted">Create a workspace first. A key always belongs to one workspace.</p><p><Link href="/organizations">Go to Organizations</Link></p></main>;
  const keys = await listApiTokens(user.id, brand.id), endpoint = `${appUrl()}/api/mcp`;
  return (
    <main>
      <h1>Claude and other assistants</h1>
      <p className="muted" style={{ maxWidth: 720 }}>Give an assistant a key and it can ask iGerald to research, create content, show previews and report results for this workspace. Each key does only what you tick, works in this workspace only, starts in rehearsal, and can be revoked at any moment. Everything done with a key is listed under it.</p>
      <p className="small">Address for the assistant: <span className="mono">{endpoint}</span></p>
      <AssistantKeys brandId={brand.id} workspace={brand.name} endpoint={endpoint} scopes={Object.entries(API_SCOPES)} keys={keys.map((k) => ({ ...k, expiresAt: k.expiresAt?.toISOString() ?? null, revokedAt: k.revokedAt?.toISOString() ?? null, lastUsedAt: k.lastUsedAt?.toISOString() ?? null, createdAt: k.createdAt.toISOString() }))} />
    </main>
  );
}

/**
 * Connecting an assistant by signing in (Update 017): the authorization server the Model Context Protocol asks for.
 * Authorization code with PKCE (S256 only), clients that register themselves, no client secrets. The assistant never sees
 * the owner's password: the owner signs in to iGerald, reads what is asked, chooses the workspace and says yes.
 * Only the addresses of the assistants we know may receive an answer. What is issued is an ordinary key (access.ts) that
 * lives an hour, always in rehearsal, and is renewed with a secret that changes on every use.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { prisma } from "@sm/db";
import { AppError, appUrl } from "./connections";
import { audit } from "./audit";
import { API_SCOPES, type ApiScope } from "./access";

const sha = (s: string) => createHash("sha256").update(s).digest("hex"), secret = (p: string) => `${p}${randomBytes(32).toString("base64url")}`;
const HOUR = 3600_000, ACCESS_MS = HOUR, REFRESH_MS = 90 * 24 * HOUR, CODE_MS = 5 * 60_000;
/** What an assistant may ask for by signing in. Sending anything live needs a key made by hand in Settings. */
export const CONNECT_SCOPES: ApiScope[] = ["research", "generate", "write", "preview", "analytics", "cancel"];
export class OAuthError extends AppError { constructor(public readonly error: string, message: string, status = 400) { super(message, status, `oauth_${error}`); } }

/** Whose address it is. Anything else is refused, so nobody can send the owner's yes to a page of their own. */
export function assistantOf(uri: string): string | null {
  let u: URL; try { u = new URL(uri); } catch { return null; }
  if (u.username || u.password || u.hash) return null;
  if (u.protocol === "https:" && !u.port && !u.search) {
    if (/^claude\.(ai|com)$/.test(u.hostname) && u.pathname === "/api/mcp/auth_callback") return "Claude";
    if (u.hostname === "chatgpt.com" && (u.pathname === "/connector_platform_oauth_redirect" || /^\/connector\/oauth\/[A-Za-z0-9_-]{1,100}$/.test(u.pathname))) return "ChatGPT";
  }
  if (u.protocol === "http:" && /^(localhost|127\.0\.0\.1)$/.test(u.hostname) && u.port && /^\/(oauth\/)?callback$/.test(u.pathname) && !u.search) return "A program on your computer";
  return null;
}

const resource = () => `${appUrl()}/api/mcp`;
export const protectedResource = () => ({ resource: resource(), authorization_servers: [appUrl()], scopes_supported: CONNECT_SCOPES, bearer_methods_supported: ["header"], resource_name: "iGerald" });
export const authorizationServer = () => ({ issuer: appUrl(), authorization_endpoint: `${appUrl()}/connect`, token_endpoint: `${appUrl()}/api/connect/token`, registration_endpoint: `${appUrl()}/api/connect/register`, revocation_endpoint: `${appUrl()}/api/connect/revoke`,
  scopes_supported: CONNECT_SCOPES, response_types_supported: ["code"], grant_types_supported: ["authorization_code", "refresh_token"], code_challenge_methods_supported: ["S256"], token_endpoint_auth_methods_supported: ["none"], revocation_endpoint_auth_methods_supported: ["none"], authorization_response_iss_parameter_supported: true });
export const challengeHeader = () => `Bearer resource_metadata="${appUrl()}/.well-known/oauth-protected-resource/api/mcp", scope="${CONNECT_SCOPES.join(" ")}"`;

export async function registerAssistant(body: unknown): Promise<Record<string, unknown>> {
  const b = (body ?? {}) as { redirect_uris?: unknown; client_name?: unknown }, uris = Array.isArray(b.redirect_uris) ? b.redirect_uris.filter((x): x is string => typeof x === "string" && x.length <= 300) : [];
  if (!uris.length || uris.length > 5 || uris.some((u) => !assistantOf(u))) throw new OAuthError("invalid_redirect_uri", "Only Claude, ChatGPT and programs on the owner's own computer can be connected.");
  if (await prisma.assistantClient.count({ where: { createdAt: { gte: new Date(Date.now() - HOUR) } } }) >= 60) throw new OAuthError("temporarily_unavailable", "Too many registrations. Try again later.", 429);
  // Registrations nobody said yes to are only noise after a day.
  await prisma.assistantClient.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 24 * HOUR) }, codes: { none: {} } } });
  const c = await prisma.assistantClient.create({ data: { id: secret("igc_"), name: String(b.client_name ?? "").replace(/[^\p{L}\p{N} ._()-]/gu, "").trim().slice(0, 60) || assistantOf(uris[0]!)!, redirectUris: uris } });
  return { client_id: c.id, client_id_issued_at: Math.floor(c.createdAt.getTime() / 1000), client_name: c.name, redirect_uris: uris, grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" };
}

export interface ConnectRequest { clientId: string; redirectUri: string; state: string; codeChallenge: string; scopes: ApiScope[]; assistant: string }
/** Reads and checks what an assistant asks. A wrong request is shown to the owner and never sent anywhere. */
export async function readConnectRequest(q: Record<string, string | undefined>): Promise<ConnectRequest> {
  const c = q.client_id ? await prisma.assistantClient.findUnique({ where: { id: q.client_id } }) : null, uri = q.redirect_uri ?? "", assistant = assistantOf(uri);
  if (!c || !assistant || !c.redirectUris.includes(uri)) throw new OAuthError("invalid_client", "This connection request is not known here. Remove the connector in the assistant and add it again.");
  if (q.response_type !== "code") throw new OAuthError("unsupported_response_type", "The assistant asked in a way this app does not support.");
  if (q.code_challenge_method !== "S256" || !/^[A-Za-z0-9_-]{43}$/.test(q.code_challenge ?? "")) throw new OAuthError("invalid_request", "The assistant did not protect its request (PKCE S256 is needed).");
  if (q.resource && ![resource(), appUrl()].includes(q.resource.replace(/\/+$/, ""))) throw new OAuthError("invalid_target", "The request is for another address than this app's.");
  const asked = (q.scope ?? "").split(/\s+/).filter((s): s is ApiScope => (CONNECT_SCOPES as string[]).includes(s));
  return { clientId: c.id, redirectUri: uri, state: (q.state ?? "").slice(0, 2000), codeChallenge: q.code_challenge!, scopes: asked.length ? [...new Set(asked)] : CONNECT_SCOPES, assistant };
}
const back = (r: ConnectRequest, p: Record<string, string>) => { const u = new URL(r.redirectUri); for (const [k, v] of Object.entries({ ...p, ...(r.state ? { state: r.state } : {}), iss: appUrl() })) u.searchParams.set(k, v); return u.toString(); };

/** The owner's answer. Returns the address the browser goes back to. */
export async function answerConnect(userId: string, q: Record<string, string | undefined>, a: { allow: boolean; brandId: string; scopes: string[] }): Promise<string> {
  const r = await readConnectRequest(q);
  if (!a.allow) return back(r, { error: "access_denied" });
  const brand = await prisma.brand.findFirst({ where: { id: a.brandId, ownerId: userId, archivedAt: null } }); if (!brand) throw new AppError("Workspace not found.", 404, "not_found");
  const scopes = r.scopes.filter((s) => a.scopes.includes(s)); if (!scopes.length) throw new AppError("Tick at least one thing the assistant may do.", 422, "no_scope");
  const code = secret("igo_");
  await prisma.assistantCode.create({ data: { codeHash: sha(code), clientId: r.clientId, userId, brandId: brand.id, scopes, redirectUri: r.redirectUri, codeChallenge: r.codeChallenge, expiresAt: new Date(Date.now() + CODE_MS) } });
  await audit({ actorUserId: userId, brandId: brand.id, action: "assistant.allowed", targetType: "AssistantClient", targetId: r.clientId, details: { assistant: r.assistant, scopes } });
  return back(r, { code });
}

const bad = (m = "This code or renewal is not valid. Connect again.") => new OAuthError("invalid_grant", m);
const issued = (access: string, refresh: string, scopes: string[]) => ({ access_token: access, token_type: "Bearer", expires_in: ACCESS_MS / 1000, refresh_token: refresh, scope: scopes.join(" ") });
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function assistantToken(f: Record<string, string | undefined>): Promise<Record<string, unknown>> {
  const now = new Date(), access = secret("igr_"), refresh = secret("igf_"), fresh = { tokenHash: sha(access), hint: `${access.slice(0, 8)}…${access.slice(-4)}`, refreshHash: sha(refresh), expiresAt: new Date(now.getTime() + ACCESS_MS), refreshExpiresAt: new Date(now.getTime() + REFRESH_MS), refreshedAt: now };
  if (f.grant_type === "authorization_code") {
    const c = f.code ? await prisma.assistantCode.findUnique({ where: { codeHash: sha(f.code) } }) : null;
    if (!c || c.clientId !== f.client_id || c.redirectUri !== f.redirect_uri || c.expiresAt < now) throw bad();
    if (!/^[A-Za-z0-9._~-]{43,128}$/.test(f.code_verifier ?? "") || !same(createHash("sha256").update(f.code_verifier!).digest("base64url"), c.codeChallenge)) throw bad();
    const once = await prisma.assistantCode.updateMany({ where: { id: c.id, usedAt: null }, data: { usedAt: now } });
    if (!once.count) { if (c.tokenId) await end(c.tokenId, "a sign-in code was used twice"); throw bad(); }
    const brand = await prisma.brand.findFirst({ where: { id: c.brandId, ownerId: c.userId, archivedAt: null } }); if (!brand) throw bad();
    const name = assistantOf(c.redirectUri)!;
    // Connecting the same assistant again replaces the earlier connection.
    await prisma.apiToken.updateMany({ where: { ownerId: c.userId, brandId: c.brandId, name, clientId: { not: null }, revokedAt: null }, data: { revokedAt: now } });
    const t = await prisma.apiToken.create({ data: { ownerId: c.userId, brandId: c.brandId, name, scopes: c.scopes, live: false, spendLimitUsd: 0, clientId: c.clientId, ...fresh } });
    await prisma.assistantCode.update({ where: { id: c.id }, data: { tokenId: t.id } });
    await audit({ actorUserId: c.userId, brandId: c.brandId, action: "assistant.connected", targetType: "ApiToken", targetId: t.id, details: { assistant: name, scopes: c.scopes } });
    return issued(access, refresh, c.scopes);
  }
  if (f.grant_type === "refresh_token") {
    const h = sha(f.refresh_token ?? ""), t = await prisma.apiToken.findFirst({ where: { OR: [{ refreshHash: h }, { prevRefreshHash: h }] } });
    if (!t || t.clientId !== f.client_id || t.revokedAt || !t.refreshExpiresAt || t.refreshExpiresAt < now) throw bad();
    // The secret before this one: a repeated request right after a renewal is refused; later than that it was copied, and the connection ends.
    if (t.refreshHash !== h) { if (now.getTime() - (t.refreshedAt?.getTime() ?? 0) > 2 * 60_000) await end(t.id, "an old renewal was used again"); throw bad(); }
    const one = await prisma.apiToken.updateMany({ where: { id: t.id, refreshHash: h, revokedAt: null }, data: { ...fresh, prevRefreshHash: h } });
    if (!one.count) throw bad();
    return issued(access, refresh, t.scopes);
  }
  throw new OAuthError("unsupported_grant_type", "Only authorization_code and refresh_token are supported.");
}
async function end(tokenId: string, why: string) { const t = await prisma.apiToken.update({ where: { id: tokenId }, data: { revokedAt: new Date() } }); await audit({ actorUserId: t.ownerId, brandId: t.brandId, action: "assistant.ended", outcome: "denied", targetType: "ApiToken", targetId: t.id, details: { why } }); }
/** The assistant says it no longer needs its key. An unknown one gets the same answer. */
export async function forgetAssistantToken(token: string | undefined): Promise<void> {
  if (!token) return; const h = sha(token), t = await prisma.apiToken.findFirst({ where: { clientId: { not: null }, revokedAt: null, OR: [{ tokenHash: h }, { refreshHash: h }] } });
  if (t) await end(t.id, "disconnected by the assistant");
}
export const scopeLabels = (s: ApiScope[]) => s.map((id) => ({ id, label: API_SCOPES[id] }));

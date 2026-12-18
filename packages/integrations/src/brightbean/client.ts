/**
 * BrightBean Platform (platform.brightbean.xyz) — the hosted service, not the self-hosted Studio API
 * and not the BrightBean Intelligence API. Isolated here and replaceable.
 *
 * Two ways in, both reach the same MCP server (https://api-platform.brightbean.xyz/api/v1/mcp):
 *  - OAuth (the owner signs in to BrightBean and picks a workspace, channels and permissions):
 *    discovery → dynamic client registration → authorization code + PKCE S256 → MCP with the
 *    access token (1 h; refresh token 30 days, rotating). OAuth tokens do NOT work on REST.
 *  - A workspace API key (bb_live_…), the alternative: it works on MCP and REST alike.
 * Everything here therefore talks MCP (JSON-RPC over POST, stateless, plain JSON answers).
 * Documented at github.com/brightbeanxyz/brightbean-platform-agent (reference/).
 */
import { createHash, randomBytes } from "node:crypto";
import { ProviderError } from "../contract";
import { http, retryAfterSeconds } from "../http";

export const BRIGHTBEAN_ISSUER = "https://api-platform.brightbean.xyz";
export const BRIGHTBEAN_MCP_URL = `${BRIGHTBEAN_ISSUER}/api/v1/mcp`;
export const BRIGHTBEAN_APP_URL = "https://platform.brightbean.xyz";
const UA = "iGerald-Social-Manager/1.0 (+https://igerald-social-manager.vercel.app)";

/** Tools that cost money on BrightBean. iGerald never calls them. */
export const BRIGHTBEAN_CHARGED_TOOLS = new Set(["social_generate_images", "create_post_from_reference"]);

export interface BrightBeanChannel {
  id: string;
  platform: string;
  handle: string | null;
  avatarUrl: string | null;
  status: "connected" | "token_expiring" | "disconnected" | "error" | string;
  needsReconnect: boolean;
  capabilities: {
    charLimit?: number;
    title?: { supported: boolean; required: boolean; maxChars: number | null };
    firstComment?: boolean;
    link?: boolean;
    boardRequired?: boolean;
    mediaRequired?: "video" | "visual" | null;
    optionsKey?: string | null;
  };
}

export interface BrightBeanPostChannel {
  accountId: string;
  platform: string;
  status: "draft" | "queued" | "scheduled" | "publishing" | "published" | "failed" | string;
  url: string | null;
  error: string | null;
  publishedAt: string | null;
}

export interface BrightBeanPost {
  id: string;
  status: string;
  channels: BrightBeanPostChannel[];
}

export interface BrightBeanWrite {
  post: BrightBeanPost;
  routed: "draft" | "enacted" | "pending_approval";
}

/** Maps a tool failure (its text is BrightBean's sentence for the user) to our error categories. */
export function classifyToolError(text: string): ProviderError {
  const t = text.toLowerCase();
  const opt = (category: ProviderError["options"]["category"], retryable: boolean, retryAfterSeconds?: number) => new ProviderError(text, { category, retryable, retryAfterSeconds, providerCode: "tool_error" });
  if (t.includes("connection has ended") || t.includes("connect brightbean first") || t.includes("revoked") || t.includes("expired")) return opt("auth_expired", false);
  if (t.includes("can't do that") || t.includes("missing permission") || t.includes("may not post to channel")) return opt("permission", false);
  if (t.includes("too many requests") || t.includes("daily cap") || t.includes("try again in")) {
    const m = /in (\d+) seconds/.exec(t);
    return opt("rate_limited", true, m ? Number(m[1]) : 60);
  }
  if (t.includes("not found")) return opt("not_found", false);
  if (t.includes("something went wrong on our side") || t.includes("still running")) return opt("provider_error", true);
  return opt("validation", false);
}

export class BrightBeanMcp {
  private id = 0;
  constructor(private readonly bearer: string, private readonly url = BRIGHTBEAN_MCP_URL) {
    if (!bearer) throw new ProviderError("BrightBean is not connected for this workspace.", { category: "auth_expired", retryable: false });
  }

  private async rpc(method: string, params: Record<string, unknown>, timeoutMs = 45_000): Promise<unknown> {
    const res = await http<{ result?: unknown; error?: { code: number; message: string } }>(this.url, {
      method: "POST",
      headers: { authorization: `Bearer ${this.bearer}`, accept: "application/json, text/event-stream", "user-agent": UA },
      json: { jsonrpc: "2.0", id: ++this.id, method, params },
      timeoutMs,
    });
    if (res.status === 401) {
      const detail = typeof res.data === "object" && res.data && "error" in res.data ? JSON.stringify(res.data.error) : "";
      throw new ProviderError(`BrightBean refused the connection: reconnect BrightBean. ${detail}`.trim(), { category: "auth_expired", retryable: false, status: 401 });
    }
    if (res.status === 429) throw new ProviderError("BrightBean: too many requests.", { category: "rate_limited", retryable: true, retryAfterSeconds: retryAfterSeconds(res.headers) ?? 60, status: 429 });
    if (res.status >= 500) throw new ProviderError(`BrightBean is unavailable (${res.status}).`, { category: "provider_error", retryable: true, status: res.status });
    if (res.status === 403 && res.text.includes("1010")) throw new ProviderError("Blocked before reaching BrightBean (user agent).", { category: "provider_error", retryable: false, status: 403 });
    if (res.status >= 400) throw new ProviderError(`BrightBean answered ${res.status}.`, { category: "validation", retryable: false, status: res.status });
    if (!res.data || typeof res.data !== "object") throw new ProviderError("BrightBean returned an unreadable answer.", { category: "provider_error", retryable: true });
    if (res.data.error) throw new ProviderError(`BrightBean: ${res.data.error.message}`, { category: "validation", retryable: false, providerCode: res.data.error.code });
    return res.data.result;
  }

  /** Calls a tool and returns the parsed JSON body (the second text item), or the sentence when there is none. */
  async tool<T = unknown>(name: string, args: Record<string, unknown> = {}): Promise<T> {
    if (BRIGHTBEAN_CHARGED_TOOLS.has(name)) throw new ProviderError(`${name} is charged by BrightBean and is not used by iGerald.`, { category: "unsupported", retryable: false });
    const result = (await this.rpc("tools/call", { name, arguments: args })) as { content?: { type: string; text?: string }[]; isError?: boolean };
    const texts = (result?.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "");
    if (result?.isError) throw classifyToolError(texts.join(" ") || "BrightBean refused the request.");
    const body = texts[1] ?? texts[0] ?? "";
    try {
      return JSON.parse(body) as T;
    } catch {
      return body as unknown as T;
    }
  }

  async listTools(): Promise<string[]> {
    const r = (await this.rpc("tools/list", {})) as { tools?: { name: string }[] };
    return (r?.tools ?? []).map((t) => t.name);
  }

  async listAccounts(): Promise<BrightBeanChannel[]> {
    const r = await this.tool<{ data?: BrightBeanChannel[]; accounts?: BrightBeanChannel[] } | BrightBeanChannel[]>("social_list_accounts");
    if (Array.isArray(r)) return r;
    return r.data ?? r.accounts ?? [];
  }

  /** Uploads one file in parts straight to BrightBean's storage (presigned URLs; bytes never go through the API). */
  async uploadMedia(input: { bytes: Buffer; mimeType: string; altText?: string | null; idempotencyKey: string; width?: number | null; height?: number | null; durationSec?: number | null }): Promise<string> {
    const mediaType = input.mimeType === "image/gif" ? "gif" : input.mimeType.startsWith("video/") ? "video" : "image";
    const start = await this.tool<{ mediaAssetId: string; uploadId: string; partSize: number; partCount: number; urls: { partNumber: number; url: string }[] }>("social_request_media_upload", {
      mediaType,
      sizeBytes: input.bytes.length,
      ...(input.altText ? { altText: input.altText.slice(0, 1000) } : {}),
      idempotencyKey: input.idempotencyKey,
    });
    const urls = new Map(start.urls.map((u) => [u.partNumber, u.url]));
    const parts: { partNumber: number; etag: string }[] = [];
    for (let n = 1; n <= start.partCount; n++) {
      if (!urls.has(n)) {
        const more = await this.tool<{ urls: { partNumber: number; url: string }[] }>("social_sign_upload_parts", { uploadId: start.uploadId, fromPart: n, count: Math.min(16, start.partCount - n + 1) });
        for (const u of more.urls) urls.set(u.partNumber, u.url);
      }
      const url = urls.get(n);
      if (!url || !url.startsWith("https://")) throw new ProviderError("BrightBean gave no upload address for a part.", { category: "provider_error", retryable: true });
      const chunk = input.bytes.subarray((n - 1) * start.partSize, n * start.partSize);
      // Presigned storage URL: no Authorization header, no Content-Type needed.
      const put = await http(url, { method: "PUT", body: new Uint8Array(chunk), timeoutMs: 300_000 });
      const etag = put.headers.get("etag");
      if (put.status >= 300 || !etag) throw new ProviderError(`Uploading part ${n} failed (${put.status}).`, { category: "provider_error", retryable: true, status: put.status });
      parts.push({ partNumber: n, etag });
    }
    await this.tool("social_finalize_media_upload", {
      uploadId: start.uploadId,
      parts,
      ...(input.width ? { width: input.width } : {}),
      ...(input.height ? { height: input.height } : {}),
      ...(input.durationSec ? { durationSec: input.durationSec } : {}),
    });
    return start.mediaAssetId;
  }
}

// ---------------------------------------------------------------------------------------------
// OAuth (RFC 8414 discovery, RFC 7591 registration, RFC 7636 PKCE S256)
// ---------------------------------------------------------------------------------------------

export interface BrightBeanOAuthServer {
  authorization_endpoint: string;
  token_endpoint: string;
  registration_endpoint: string;
  revocation_endpoint?: string;
  code_challenge_methods_supported?: string[];
}

export interface BrightBeanTokens {
  accessToken: string;
  refreshToken: string | null;
  accessExpiresAt: Date;
  scope: string | null;
}

function sameIssuerUrl(u: string): string {
  const url = new URL(u);
  if (url.protocol !== "https:" || url.host !== new URL(BRIGHTBEAN_ISSUER).host) throw new ProviderError(`Unexpected BrightBean address ${url.host}.`, { category: "provider_error", retryable: false });
  return url.toString();
}

export async function discoverBrightBean(issuer = BRIGHTBEAN_ISSUER): Promise<BrightBeanOAuthServer> {
  const res = await http<BrightBeanOAuthServer & { issuer?: string }>(`${issuer}/.well-known/oauth-authorization-server`, { headers: { "user-agent": UA }, timeoutMs: 15_000 });
  if (res.status !== 200 || !res.data || typeof res.data !== "object") throw new ProviderError("BrightBean's sign-in settings could not be read.", { category: "provider_error", retryable: true, status: res.status });
  const d = res.data;
  if (d.issuer && d.issuer !== issuer) throw new ProviderError("BrightBean's sign-in settings name another issuer.", { category: "provider_error", retryable: false });
  if (!(d.code_challenge_methods_supported ?? []).includes("S256")) throw new ProviderError("BrightBean no longer offers PKCE S256.", { category: "provider_error", retryable: false });
  return {
    authorization_endpoint: sameIssuerUrl(d.authorization_endpoint),
    token_endpoint: sameIssuerUrl(d.token_endpoint),
    registration_endpoint: sameIssuerUrl(d.registration_endpoint),
    revocation_endpoint: d.revocation_endpoint ? sameIssuerUrl(d.revocation_endpoint) : undefined,
    code_challenge_methods_supported: d.code_challenge_methods_supported,
  };
}

/** Registers iGerald as a public client (PKCE, no secret) for one exact https callback address. */
export async function registerBrightBeanClient(server: BrightBeanOAuthServer, redirectUri: string): Promise<{ clientId: string; clientSecret: string | null }> {
  const res = await http<{ client_id?: string; client_secret?: string }>(server.registration_endpoint, {
    method: "POST",
    headers: { "user-agent": UA },
    json: {
      client_name: "iGerald Social Manager",
      redirect_uris: [redirectUri],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    },
    timeoutMs: 15_000,
  });
  if (res.status >= 300 || !res.data?.client_id) throw new ProviderError(`BrightBean did not register iGerald (${res.status}).`, { category: res.status === 429 ? "rate_limited" : "provider_error", retryable: res.status === 429 || res.status >= 500, status: res.status });
  return { clientId: res.data.client_id, clientSecret: res.data.client_secret ?? null };
}

export function pkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(48).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
}

export function brightBeanAuthorizeUrl(server: BrightBeanOAuthServer, input: { clientId: string; redirectUri: string; state: string; codeChallenge: string }): string {
  const u = new URL(server.authorization_endpoint);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", input.clientId);
  u.searchParams.set("redirect_uri", input.redirectUri);
  u.searchParams.set("state", input.state);
  u.searchParams.set("code_challenge", input.codeChallenge);
  u.searchParams.set("code_challenge_method", "S256");
  u.searchParams.set("resource", BRIGHTBEAN_MCP_URL);
  u.searchParams.set("scope", "read create_posts upload_media view_analytics publish_directly");
  return u.toString();
}

async function tokenRequest(server: BrightBeanOAuthServer, client: { clientId: string; clientSecret: string | null }, form: Record<string, string>): Promise<BrightBeanTokens> {
  const body = new URLSearchParams({ ...form, client_id: client.clientId, ...(client.clientSecret ? { client_secret: client.clientSecret } : {}) });
  const res = await http<{ access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error?: string; error_description?: string }>(server.token_endpoint, {
    method: "POST",
    headers: { "user-agent": UA, "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: body.toString(),
    timeoutMs: 20_000,
  });
  if (res.status !== 200 || !res.data?.access_token) {
    const code = res.data?.error ?? String(res.status);
    const ended = code === "invalid_grant" || code === "invalid_client";
    throw new ProviderError(`BrightBean sign-in failed: ${res.data?.error_description ?? code}`, { category: ended ? "auth_expired" : res.status >= 500 ? "provider_error" : "validation", retryable: res.status >= 500, status: res.status, providerCode: code });
  }
  return {
    accessToken: res.data.access_token,
    refreshToken: res.data.refresh_token ?? null,
    accessExpiresAt: new Date(Date.now() + Math.max(60, res.data.expires_in ?? 3600) * 1000),
    scope: res.data.scope ?? null,
  };
}

export function exchangeBrightBeanCode(server: BrightBeanOAuthServer, client: { clientId: string; clientSecret: string | null }, input: { code: string; redirectUri: string; codeVerifier: string }): Promise<BrightBeanTokens> {
  return tokenRequest(server, client, { grant_type: "authorization_code", code: input.code, redirect_uri: input.redirectUri, code_verifier: input.codeVerifier, resource: BRIGHTBEAN_MCP_URL });
}

/** Refresh tokens rotate: the old one stops working once this succeeds, so callers must serialize refreshes. */
export function refreshBrightBeanToken(server: BrightBeanOAuthServer, client: { clientId: string; clientSecret: string | null }, refreshToken: string): Promise<BrightBeanTokens> {
  return tokenRequest(server, client, { grant_type: "refresh_token", refresh_token: refreshToken, resource: BRIGHTBEAN_MCP_URL });
}

/** Revoking the refresh token ends the whole connection on BrightBean's side. */
export async function revokeBrightBeanToken(server: BrightBeanOAuthServer, client: { clientId: string; clientSecret: string | null }, token: string): Promise<void> {
  const url = server.revocation_endpoint ?? `${BRIGHTBEAN_ISSUER}/oauth/revoke_token/`;
  const body = new URLSearchParams({ token, client_id: client.clientId, ...(client.clientSecret ? { client_secret: client.clientSecret } : {}) });
  await http(url, { method: "POST", headers: { "user-agent": UA, "content-type": "application/x-www-form-urlencoded" }, body: body.toString(), timeoutMs: 15_000 });
}

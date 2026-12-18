/**
 * Minimal Superclerk API client (https://docs.superclerk.com, OpenAPI at api.superclerk.com/v1/openapi.json).
 * Only the endpoints iGerald uses: apps, connect links, connections, social accounts, media, posts,
 * analytics. Every write sends an Idempotency-Key so a retried request cannot create a second post.
 */
import { createHash } from "node:crypto";
import { ProviderError } from "../contract";
import { readLimited } from "../net";

export const SUPERCLERK_BASE = "https://api.superclerk.com";
export type SuperclerkPlatform = "x" | "instagram" | "facebook" | "linkedin" | "threads" | "tiktok" | "youtube" | "googlebusiness";

export interface ScApp { id: string; title?: string; summary?: string; connectable: boolean }
export interface ScConnection { id: string; appID: string; label: string; status: "ready" | "reconnect_required" | "disconnecting"; externalReference: string | null; accounts: Array<{ providerAccountID: string; label: string }> | null }
export interface ScConnectLink { id: string; appID: string; status: "pending" | "processing" | "succeeded" | "failed" | "expired"; error: string | null; connection: ScConnection | null; externalReference: string | null; url?: string }
export interface ScSocialAccount { id: string; nativeId: string; connectionID: string | null; label: string; status: "active" | "disconnected" | "disabled"; platform: SuperclerkPlatform; tiktokUploadAuthorized?: boolean }
export interface ScPostPlatform { id: string; platform: SuperclerkPlatform; accountId: string; status: "pending" | "publishing" | "processing" | "scheduled" | "published" | "awaiting_creator" | "failed" | "outcome_unknown" | "cancelled"; remoteID: string | null; url: string | null; error: string | null }
export interface ScPost { id: string; status: string; content: string; scheduledFor: string | null; revision: number; createdAt: number; platforms: ScPostPlatform[] }
export interface ScMetric { key: string; label: string; value: number | null }

export class SuperclerkClient {
  constructor(private readonly apiKey: string, private readonly base = SUPERCLERK_BASE) {}

  async request<T>(method: "GET" | "POST" | "PUT" | "DELETE", path: string, opts: { json?: unknown; idempotencyKey?: string; timeoutMs?: number } = {}): Promise<T> {
    const headers: Record<string, string> = { authorization: `Bearer ${this.apiKey}`, accept: "application/json" };
    if (opts.json !== undefined) headers["content-type"] = "application/json";
    if (opts.idempotencyKey) headers["idempotency-key"] = opts.idempotencyKey.slice(0, 255);
    let res: Response;
    try {
      res = await fetch(`${this.base}${path}`, { method, headers, body: opts.json === undefined ? undefined : JSON.stringify(opts.json), redirect: "error", signal: AbortSignal.timeout(opts.timeoutMs ?? 30_000) });
    } catch (err) {
      const timeout = (err as Error).name === "TimeoutError";
      // A timeout may have reached Superclerk; a refused connection did not.
      throw new ProviderError(`Superclerk could not be reached${timeout ? " in time" : ""}.`, { category: "network", retryable: true, notSent: !timeout });
    }
    const text = new TextDecoder().decode(await readLimited(res, 8 * 1024 * 1024));
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    if (!res.ok) {
      const e = (data ?? {}) as { error?: { code?: string; message?: string } | string; message?: string; code?: string };
      const code = typeof e.error === "object" ? e.error?.code : (e.code ?? (typeof e.error === "string" ? e.error : undefined));
      const msg = (typeof e.error === "object" ? e.error?.message : e.message) ?? code ?? `HTTP ${res.status}`;
      const retryAfter = Number(res.headers.get("retry-after")) || undefined;
      const category = res.status === 401 ? "auth_expired" : res.status === 403 ? "permission" : res.status === 404 ? "not_found" : res.status === 429 ? "rate_limited" : res.status === 409 || res.status === 400 || res.status === 422 ? "validation" : "provider_error";
      throw new ProviderError(`Superclerk: ${String(msg).slice(0, 300)}`, { category, retryable: res.status === 429 || res.status >= 500, retryAfterSeconds: retryAfter, providerCode: code, status: res.status, providerRequestId: res.headers.get("x-request-id") ?? undefined });
    }
    return data as T;
  }

  listApps() {
    return this.request<{ apps: ScApp[] }>("GET", "/v1/apps?connectable=true");
  }
  createConnectLink(input: { appID?: string; connectionID?: string; returnURL: string; externalReference: string }, idempotencyKey: string) {
    return this.request<ScConnectLink>("POST", "/v1/connect/links", { json: input, idempotencyKey });
  }
  getConnectLink(id: string) {
    return this.request<ScConnectLink>("GET", `/v1/connect/links/${encodeURIComponent(id)}`);
  }
  listSocialAccounts() {
    return this.request<{ accounts: ScSocialAccount[] }>("GET", "/v1/social/accounts");
  }
  disconnectSocialAccount(id: string) {
    return this.request<unknown>("DELETE", `/v1/social/accounts/${encodeURIComponent(id)}`);
  }
  createPost(body: Record<string, unknown>, idempotencyKey: string) {
    return this.request<ScPost>("POST", "/v1/social/posts", { json: body, idempotencyKey, timeoutMs: 60_000 });
  }
  getPost(id: string) {
    return this.request<ScPost>("GET", `/v1/social/posts/${encodeURIComponent(id)}`);
  }
  listPosts() {
    return this.request<{ posts?: ScPost[]; data?: ScPost[] }>("GET", "/v1/social/posts");
  }
  postAnalytics(accountId: string) {
    return this.request<{ status: string; posts?: Array<{ id: string; url: string | null; publishedAt: number | null; metrics: ScMetric[] }>; message?: string }>("GET", `/v1/social/accounts/${encodeURIComponent(accountId)}/analytics/posts`);
  }
  accountAnalytics(accountId: string) {
    return this.request<{ status?: string; groups?: Array<{ metrics: ScMetric[] }>; profile?: { name: string; username: string | null; url: string | null; avatarUrl: string | null } }>("GET", `/v1/social/accounts/${encodeURIComponent(accountId)}/analytics`);
  }

  /** Reserve → PUT bytes to the signed URL → confirm. Returns the asset id for a post. */
  async uploadMedia(file: { filename: string; contentType: string; bytes: Buffer }, idempotencyKey: string): Promise<string> {
    const sha256 = createHash("sha256").update(file.bytes).digest("hex");
    const r = await this.request<{ asset: { id: string; status: string }; upload: { method: "PUT"; url: string; headers: Record<string, string> } }>("POST", "/v1/social/media", {
      json: { filename: file.filename.slice(0, 255) || "media", storageAccess: "private", sha256, contentType: file.contentType, sizeBytes: file.bytes.byteLength },
      idempotencyKey,
    });
    if (r.asset.status !== "ready") {
      const put = await fetch(r.upload.url, { method: "PUT", headers: r.upload.headers, body: new Uint8Array(file.bytes), redirect: "error", signal: AbortSignal.timeout(300_000) }).catch(() => null);
      if (!put || !put.ok) throw new ProviderError(`Superclerk media upload failed${put ? ` (HTTP ${put.status})` : ""}.`, { category: "network", retryable: true });
      await this.request("POST", `/v1/social/media/${encodeURIComponent(r.asset.id)}/confirm`);
    }
    return r.asset.id;
  }
}

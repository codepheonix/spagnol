/**
 * BrightBean Platform connection per workspace: sign-in (OAuth → MCP), the API-key alternative,
 * token refresh (rotating, serialized with a row lock), channel import and disconnect.
 * Tokens and keys are encrypted at rest and never leave the server.
 */
import { prisma, type BrightBeanConnection, type SocialAccount } from "@sm/db";
import { KeyUnavailableError, createOAuthState, decryptJson, encryptJson } from "@sm/security";
import {
  BRIGHTBEAN_MCP_URL,
  BRIGHTBEAN_PLATFORM_MAP,
  BrightBeanMcp,
  brightBeanAuthorizeUrl,
  discoverBrightBean,
  exchangeBrightBeanCode,
  pkcePair,
  ProviderError,
  refreshBrightBeanToken,
  registerBrightBeanClient,
  revokeBrightBeanToken,
  type BrightBeanChannel,
} from "@sm/integrations";
import { AppError, appUrl } from "./connections";
import { audit } from "./audit";
import { getSecretSetting, setSecretSetting } from "./settings";

const STATE_TTL_MS = 15 * 60_000;
const REFRESH_EARLY_MS = 2 * 60_000;
const API_KEY_RE = /^bb_(live|staging|local)_[A-Za-z0-9_-]{43}_[A-Za-z0-9_-]{8}$/;

type Secret = { kind: "oauth"; accessToken: string; refreshToken: string | null } | { kind: "api_key"; apiKey: string };

export function brightBeanRedirectUri(): string {
  return `${appUrl()}/api/brightbean/callback`;
}

async function ownedBrand(userId: string, brandId: string) {
  const brand = await prisma.brand.findFirst({ where: { id: brandId, ownerId: userId, archivedAt: null } });
  if (!brand) throw new AppError("Workspace not found.", 404, "not_found");
  return brand;
}

function readSecret(c: BrightBeanConnection): Secret {
  try { return decryptJson<Secret>({ ciphertext: c.ciphertext, iv: c.iv, authTag: c.authTag, keyVersion: c.keyVersion }); }
  catch (e) { if (e instanceof KeyUnavailableError) throw new ProviderError("This connection was saved on the previous server and is locked with its key. Press Reconnect BrightBean; your accounts and posts are kept.", { category: "auth_expired", retryable: false }); throw e; }
}

function sealSecret(s: Secret) {
  const b = encryptJson(s);
  return { ciphertext: b.ciphertext, iv: b.iv, authTag: b.authTag, keyVersion: b.keyVersion };
}

/** iGerald's registration with BrightBean for this exact callback address (registered once, reused). */
async function oauthClient(redirectUri: string): Promise<{ clientId: string; clientSecret: string | null }> {
  const raw = await getSecretSetting("brightbean.oauthClient");
  if (raw) {
    const saved = JSON.parse(raw) as { redirectUri: string; clientId: string; clientSecret: string | null };
    if (saved.redirectUri === redirectUri) return saved;
  }
  const server = await discoverBrightBean();
  const reg = await registerBrightBeanClient(server, redirectUri);
  await setSecretSetting("brightbean.oauthClient", JSON.stringify({ redirectUri, ...reg }));
  return reg;
}

// ---------------------------------------------------------------------------------------------
// Connect
// ---------------------------------------------------------------------------------------------

export async function startBrightBeanConnect(userId: string, brandId: string): Promise<{ redirectUrl: string }> {
  const brand = await ownedBrand(userId, brandId);
  const redirectUri = brightBeanRedirectUri();
  if (!redirectUri.startsWith("https://") && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(redirectUri)) throw new AppError("BrightBean needs an https callback address.", 412, "https_required");
  const server = await discoverBrightBean();
  const client = await oauthClient(redirectUri);
  const state = createOAuthState();
  const { verifier, challenge } = pkcePair();
  await prisma.oAuthState.create({
    data: { state, brandId: brand.id, provider: "brightbean", backend: "brightbean", codeVerifier: verifier, redirectUri, payload: { userId }, expiresAt: new Date(Date.now() + STATE_TTL_MS) },
  });
  await audit({ actorUserId: userId, brandId: brand.id, action: "brightbean.connect_started" });
  return { redirectUrl: brightBeanAuthorizeUrl(server, { clientId: client.clientId, redirectUri, state, codeChallenge: challenge }) };
}

/** The BrightBean callback. Only the signed-in user who started the sign-in can finish it. */
export async function completeBrightBeanConnect(params: Record<string, string>, sessionUserId: string | null): Promise<{ brandId: string; imported: number; skipped: string[] }> {
  const state = params.state ?? "";
  const row = state ? await prisma.oAuthState.findUnique({ where: { state } }) : null;
  if (!row || row.provider !== "brightbean") throw new AppError("This BrightBean sign-in link is not valid. Start again from iGerald.", 400, "invalid_state");
  const payload = row.payload as { userId?: string };
  if (!sessionUserId || payload.userId !== sessionUserId) throw new AppError("Sign in to iGerald as the person who started this connection.", 403, "wrong_user");
  const claimed = await prisma.oAuthState.updateMany({ where: { id: row.id, consumedAt: null, expiresAt: { gt: new Date() } }, data: { consumedAt: new Date() } });
  if (claimed.count !== 1) throw new AppError("This BrightBean sign-in has expired or was already used. Start again.", 400, "state_used");
  if (params.error) throw new AppError(params.error === "access_denied" ? "The BrightBean connection was cancelled." : `BrightBean refused the connection (${params.error}).`, 400, "brightbean_denied");
  if (params.iss && params.iss !== "https://api-platform.brightbean.xyz") throw new AppError("The answer did not come from BrightBean.", 400, "wrong_issuer");
  if (!params.code || !row.codeVerifier) throw new AppError("BrightBean returned no authorization code.", 400, "no_code");
  await ownedBrand(sessionUserId, row.brandId);

  const server = await discoverBrightBean();
  const client = await oauthClient(row.redirectUri);
  const tokens = await exchangeBrightBeanCode(server, client, { code: params.code, redirectUri: row.redirectUri, codeVerifier: row.codeVerifier });
  const secret: Secret = { kind: "oauth", accessToken: tokens.accessToken, refreshToken: tokens.refreshToken };
  const data = {
    method: "oauth",
    connectedById: sessionUserId,
    ...sealSecret(secret),
    accessExpiresAt: tokens.accessExpiresAt,
    refreshExpiresAt: tokens.refreshToken ? new Date(Date.now() + 30 * 24 * 3600_000) : null,
    permissions: tokens.scope ? tokens.scope.split(/\s+/).filter(Boolean) : [],
    status: "configured",
    lastError: null,
    lastErrorAt: null,
  };
  await prisma.brightBeanConnection.upsert({ where: { brandId: row.brandId }, create: { brandId: row.brandId, ...data }, update: data });
  await audit({ actorUserId: sessionUserId, brandId: row.brandId, action: "brightbean.connected", details: { method: "oauth" } });
  const r = await syncBrightBeanAccounts(sessionUserId, row.brandId);
  return { brandId: row.brandId, imported: r.imported.length, skipped: r.skipped };
}

/** The alternative: a workspace API key created in BrightBean (Workspace settings → API & MCP). */
export async function connectBrightBeanWithKey(userId: string, brandId: string, apiKey: string): Promise<{ imported: number; skipped: string[] }> {
  await ownedBrand(userId, brandId);
  const key = apiKey.trim();
  if (!API_KEY_RE.test(key)) throw new AppError("That doesn't look like a BrightBean API key (it starts with bb_live_).", 400, "bad_key");
  // Checked with one read before anything is stored.
  try {
    await new BrightBeanMcp(key).listAccounts();
  } catch (err) {
    throw new AppError(`BrightBean did not accept the key: ${(err as Error).message}`, 400, "key_refused");
  }
  const data = { method: "api_key", connectedById: userId, ...sealSecret({ kind: "api_key", apiKey: key }), accessExpiresAt: null, refreshExpiresAt: null, permissions: [] as string[], status: "configured", lastError: null, lastErrorAt: null };
  await prisma.brightBeanConnection.upsert({ where: { brandId }, create: { brandId, ...data }, update: data });
  await audit({ actorUserId: userId, brandId, action: "brightbean.connected", details: { method: "api_key" } });
  const r = await syncBrightBeanAccounts(userId, brandId);
  return { imported: r.imported.length, skipped: r.skipped };
}

// ---------------------------------------------------------------------------------------------
// Bearer for MCP calls (refresh is serialized: refresh tokens rotate, a double refresh would end the connection)
// ---------------------------------------------------------------------------------------------

async function markNeedsReconnect(brandId: string, message: string) {
  await prisma.brightBeanConnection.update({ where: { brandId }, data: { status: "needs_reconnect", lastError: message, lastErrorAt: new Date() } });
  await prisma.socialAccount.updateMany({ where: { brandId, backend: "brightbean", status: "connected" }, data: { status: "needs_reconnect", lastError: message } });
}

export async function getBrightBeanBearer(brandId: string): Promise<string> {
  const c = await prisma.brightBeanConnection.findUnique({ where: { brandId } });
  if (!c) throw new ProviderError("BrightBean is not connected for this workspace. Connect it in Settings → Integrations.", { category: "auth_expired", retryable: false });
  if (c.status === "needs_reconnect") throw new ProviderError("Reconnect BrightBean for this workspace (Settings → Integrations).", { category: "auth_expired", retryable: false });
  const s = readSecret(c);
  if (s.kind === "api_key") return s.apiKey;
  if (c.accessExpiresAt && c.accessExpiresAt.getTime() - Date.now() > REFRESH_EARLY_MS) return s.accessToken;
  return refreshLocked(brandId);
}

async function refreshLocked(brandId: string): Promise<string> {
  try {
    return await refreshInTransaction(brandId);
  } catch (err) {
    // Recorded outside the transaction: the failed refresh rolled it back.
    if (err instanceof ProviderError && err.options.category === "auth_expired") await markNeedsReconnect(brandId, "BrightBean ended the connection. Reconnect it.");
    throw err;
  }
}

async function refreshInTransaction(brandId: string): Promise<string> {
  // Read everything that needs its own query or a network call BEFORE taking the row lock. The
  // transaction holds a connection; production runs one connection per server instance, so a query
  // on the global client inside it waits for that same connection and times out.
  const server = await discoverBrightBean();
  const client = await oauthClient(brightBeanRedirectUri());
  return prisma.$transaction(
    async (tx) => {
      // Lock the row: only one worker refreshes; the others wait and read the new token.
      await tx.$queryRaw`SELECT id FROM "BrightBeanConnection" WHERE "brandId" = ${brandId} FOR UPDATE`;
      const c = await tx.brightBeanConnection.findUniqueOrThrow({ where: { brandId } });
      const s = readSecret(c);
      if (s.kind !== "oauth") return (s as { apiKey: string }).apiKey;
      if (c.accessExpiresAt && c.accessExpiresAt.getTime() - Date.now() > REFRESH_EARLY_MS) return s.accessToken;
      if (!s.refreshToken) throw new ProviderError("BrightBean sign-in expired. Reconnect BrightBean.", { category: "auth_expired", retryable: false });
      const t = await refreshBrightBeanToken(server, client, s.refreshToken);
      await tx.brightBeanConnection.update({
        where: { brandId },
        data: { ...sealSecret({ kind: "oauth", accessToken: t.accessToken, refreshToken: t.refreshToken ?? s.refreshToken }), accessExpiresAt: t.accessExpiresAt, refreshExpiresAt: t.refreshToken ? new Date(Date.now() + 30 * 24 * 3600_000) : c.refreshExpiresAt },
      });
      return t.accessToken;
    },
    { timeout: 30_000 },
  );
}

// ---------------------------------------------------------------------------------------------
// Channels
// ---------------------------------------------------------------------------------------------

export interface BrightBeanSyncResult {
  imported: SocialAccount[];
  skipped: string[];
  removed: number;
  /** Same network and handle already connected another way in this workspace: publish through one only. */
  duplicates: { provider: string; handle: string }[];
}

export async function syncBrightBeanAccounts(userId: string, brandId: string): Promise<BrightBeanSyncResult> {
  await ownedBrand(userId, brandId);
  let channels: BrightBeanChannel[];
  try {
    channels = await new BrightBeanMcp(await getBrightBeanBearer(brandId), BRIGHTBEAN_MCP_URL).listAccounts();
  } catch (err) {
    const msg = (err as Error).message;
    if (err instanceof ProviderError && err.options.category === "auth_expired") await markNeedsReconnect(brandId, msg);
    else await prisma.brightBeanConnection.update({ where: { brandId }, data: { status: "unavailable", lastError: msg, lastErrorAt: new Date() } });
    throw err;
  }
  const imported: SocialAccount[] = [];
  const skipped: string[] = [];
  const duplicates: { provider: string; handle: string }[] = [];
  const seen: string[] = [];
  for (const ch of channels) {
    const provider = BRIGHTBEAN_PLATFORM_MAP[ch.platform];
    if (!provider) {
      skipped.push(`${ch.platform}${ch.handle ? ` @${ch.handle}` : ""}`);
      continue;
    }
    seen.push(ch.id);
    const status = ch.needsReconnect ? "needs_reconnect" : ch.status === "connected" || ch.status === "token_expiring" ? "connected" : "error";
    const fields = {
      displayName: ch.handle ?? `${ch.platform} channel`,
      username: ch.handle,
      avatarUrl: ch.avatarUrl,
      status: status as SocialAccount["status"],
      healthStatus: status === "connected" ? (ch.status === "token_expiring" ? "warning" : "healthy") : "error",
      lastCheckedAt: new Date(),
      lastError: ch.needsReconnect ? "Reconnect this channel in BrightBean (Workspace settings → Social Accounts)." : null,
      gatewayAccountId: ch.id,
      // BrightBean names both LinkedIn kinds "linkedin". Its documentation gives a first comment to company pages only, which tells them apart.
      ...(provider === "linkedin" ? { accountType: ch.capabilities?.firstComment ? "organization" : "personal" } : {}),
      metadata: { brightbean: { platform: ch.platform, capabilities: ch.capabilities } },
    };
    const existing = await prisma.socialAccount.findFirst({ where: { brandId, backend: "brightbean", externalAccountId: ch.id } });
    const acc = existing
      ? await prisma.socialAccount.update({ where: { id: existing.id }, data: fields })
      : await prisma.socialAccount.create({ data: { brandId, provider, backend: "brightbean", externalAccountId: ch.id, ...fields } });
    imported.push(acc);
    if (ch.handle) {
      const other = await prisma.socialAccount.findFirst({ where: { brandId, provider, backend: { not: "brightbean" }, username: ch.handle, status: "connected" }, select: { id: true } });
      if (other) duplicates.push({ provider, handle: ch.handle });
    }
  }
  // Channels no longer shared with iGerald: kept (history stays), marked disconnected.
  const gone = await prisma.socialAccount.updateMany({ where: { brandId, backend: "brightbean", externalAccountId: { notIn: seen }, status: { not: "disconnected" } }, data: { status: "disconnected", lastError: "No longer shared with iGerald in BrightBean." } });
  await prisma.brightBeanConnection.update({ where: { brandId }, data: { status: channels.some((c) => c.needsReconnect) ? "limited" : "operational", lastSyncAt: new Date(), lastSuccessAt: new Date(), lastError: null } });
  await audit({ actorUserId: userId, brandId, action: "brightbean.synced", details: { imported: imported.length, skipped, removed: gone.count } });
  return { imported, skipped, removed: gone.count, duplicates };
}

export async function disconnectBrightBean(userId: string, brandId: string): Promise<void> {
  await ownedBrand(userId, brandId);
  const c = await prisma.brightBeanConnection.findUnique({ where: { brandId } });
  if (!c) return;
  // Locked with a key this server lacks: there is nothing to end at BrightBean's side from here, and leaving must still work.
  const s = ((): Secret | null => { try { return readSecret(c); } catch (e) { if (e instanceof ProviderError) return null; throw e; } })();
  if (s?.kind === "oauth" && s.refreshToken) {
    // Revoking the refresh token ends the connection on BrightBean's side too. Best effort.
    try {
      await revokeBrightBeanToken(await discoverBrightBean(), await oauthClient(brightBeanRedirectUri()), s.refreshToken);
    } catch {
      /* the local record is removed regardless; the owner can also end it in BrightBean */
    }
  }
  await prisma.brightBeanConnection.delete({ where: { brandId } });
  await prisma.socialAccount.updateMany({ where: { brandId, backend: "brightbean" }, data: { status: "disconnected", lastError: "BrightBean was disconnected from this workspace." } });
  await audit({ actorUserId: userId, brandId, action: "brightbean.disconnected", details: { method: c.method } });
}

/** What the Settings panel shows. Never includes a token or key. */
export async function brightBeanStatus(userId: string, brandId: string) {
  await ownedBrand(userId, brandId);
  const c = await prisma.brightBeanConnection.findUnique({ where: { brandId } });
  const accounts = await prisma.socialAccount.findMany({ where: { brandId, backend: "brightbean" }, select: { id: true, provider: true, displayName: true, username: true, avatarUrl: true, status: true, lastError: true, lastCheckedAt: true }, orderBy: { provider: "asc" } });
  if (!c) return { state: "not_configured" as const, accounts };
  const state = c.status === "needs_reconnect" ? "needs_reconnect" : c.status === "unavailable" ? "unavailable" : c.status === "limited" ? "limited" : accounts.some((a) => a.status === "connected") ? "operational" : c.lastSuccessAt ? "awaiting_accounts" : "configured";
  return {
    state,
    method: c.method,
    permissions: c.permissions,
    lastSyncAt: c.lastSyncAt,
    lastSuccessAt: c.lastSuccessAt,
    lastError: c.lastError,
    lastErrorAt: c.lastErrorAt,
    connectedAt: c.createdAt,
    accounts,
  };
}

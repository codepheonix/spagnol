/**
 * Seeds the throwaway test database for the e2e run: an owner with two-factor sign-in, one workspace
 * with a BrightBean connection and two channels, and a stranger with their own workspace (isolation).
 * Refuses to run when APP_ENV says production.
 */
import { prisma } from "@sm/db";
import { encryptJson, hashPassword } from "@sm/security";
import { owner, stranger } from "./accounts.ts";

if ((process.env.APP_ENV ?? "").toLowerCase() === "production" || process.env.E2E_BASE_URL) throw new Error("e2e seed refuses to touch a live database");
await prisma.user.deleteMany({ where: { email: { in: [owner.email, stranger.email] } } });
const now = new Date();
const u = await prisma.user.create({
  data: { email: owner.email, name: "E2E Owner", passwordHash: await hashPassword(owner.password), passwordChangedAt: now, totpSecretEnc: JSON.stringify(encryptJson({ secret: owner.totp })), totpEnabledAt: now, locale: "en" },
});
const a = await prisma.brand.create({ data: { ownerId: u.id, name: "iGerald E2E", slug: `igerald-e2e-${Date.now()}`, timezone: "Europe/Rome", websiteUrl: "https://igerald.it", locale: "en" } });
await prisma.brightBeanConnection.create({ data: { brandId: a.id, method: "oauth", connectedById: u.id, ...encryptJson({ kind: "api_key", apiKey: "bb_local_e2e" }), status: "limited", lastSyncAt: now, lastSuccessAt: now } });
await prisma.socialAccount.create({ data: { brandId: a.id, provider: "instagram", backend: "brightbean", externalAccountId: "e2e-ig", gatewayAccountId: "e2e-ig", displayName: "igeraldit", username: "igeraldit", status: "connected", healthStatus: "healthy" } });
await prisma.socialAccount.create({ data: { brandId: a.id, provider: "linkedin", backend: "brightbean", externalAccountId: "e2e-li", gatewayAccountId: "e2e-li", displayName: "gerald", username: "gerald", status: "needs_reconnect", healthStatus: "error", lastError: "Reconnect this channel in BrightBean (Workspace settings → Social Accounts)." } });
await prisma.contentIdea.create({ data: { brandId: a.id, status: "proposed", title: "E2E idea: 3 AI tools", hook: "Stop doing this by hand", scenes: [{ seconds: 4, visual: "animated clock", onScreenText: "5 hours", voiceover: "Stop" }], caption: "Which one?", hashtags: ["#ai"], platforms: ["tiktok"] } });
await prisma.systemSetting.deleteMany({ where: { key: "video.openrouterKey" } });
const s = await prisma.user.create({ data: { email: stranger.email, passwordHash: await hashPassword("Stranger-local-only-2026"), passwordChangedAt: now } });
const sb = await prisma.brand.create({ data: { ownerId: s.id, name: stranger.workspace, slug: `stranger-e2e-${Date.now()}` } });
await prisma.socialAccount.create({ data: { brandId: sb.id, provider: "instagram", backend: "brightbean", externalAccountId: "e2e-stranger-ig", displayName: "stranger_secret_account", username: "stranger_secret_account", status: "connected" } });
console.log("e2e seed: owner, 2 workspaces, 3 accounts, 1 idea");
await prisma.$disconnect();

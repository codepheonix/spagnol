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
// Settings a previous local run may have left behind: every run starts with no AI provider, no paid video service and no stock library.
await prisma.systemSetting.deleteMany({ where: { key: { in: ["video.openrouterKey", "ai.provider", "ai.model", "ai.baseUrl", "ai.apiKey", "gen.enabled", "gen.monthlyLimitUsd", "stock.commonsOn", "stock.pexelsKey", "stock.pixabayKey"] } } });
// A stand-in destination that validates offline, and one real rendered video waiting for approval.
await prisma.socialAccount.create({ data: { brandId: a.id, provider: "telegram", externalAccountId: "-100e2e", displayName: "E2E test channel", status: "connected", healthStatus: "healthy" } });
{
  const { renderTemplateVideo, createMediaFromBytes } = await import("@sm/core");
  const r = await renderTemplateVideo({ format: "9:16", durationSec: 6, brandName: "iGerald E2E", website: "igerald.it", hook: "Il tuo sito perde clienti?", scenes: [{ title: "È lento", subtitles: ["Ogni secondo in più fa andare via qualcuno."], seconds: 2 }], cta: "Analisi gratuita", theme: 0 });
  const media = await createMediaFromBytes({ brandId: a.id, filename: "e2e-studio.mp4", mimeType: "video/mp4", bytes: r.video });
  const thumb = await createMediaFromBytes({ brandId: a.id, filename: "e2e-studio.jpg", mimeType: "image/jpeg", bytes: r.thumbnail });
  const project = await prisma.videoProject.create({ data: { brandId: a.id, createdById: u.id, prompt: "E2E: tre motivi per cui il sito perde clienti", options: { language: "it", format: "9:16", durationSec: 6, variants: 1 }, status: "ready", aiModel: "stand-in" } });
  await prisma.videoVariant.create({ data: { projectId: project.id, brandId: a.id, index: 0, hook: "Il tuo sito perde clienti?", scenes: [{ title: "È lento", subtitle: "Ogni secondo in più fa andare via qualcuno.", seconds: 2 }], cta: "Analisi gratuita", captions: { instagram: "Il tuo sito lavora per te?", tiktok: "Quale errore fai?" }, hashtags: ["#webdesign"], status: "awaiting_approval", mediaId: media.id, thumbnailMediaId: thumb.id, qc: { ok: true, checks: [{ name: "plays", ok: true, detail: "seeded" }] } } });
}
const s = await prisma.user.create({ data: { email: stranger.email, passwordHash: await hashPassword("Stranger-local-only-2026"), passwordChangedAt: now } });
const sb = await prisma.brand.create({ data: { ownerId: s.id, name: stranger.workspace, slug: `stranger-e2e-${Date.now()}` } });
await prisma.socialAccount.create({ data: { brandId: sb.id, provider: "instagram", backend: "brightbean", externalAccountId: "e2e-stranger-ig", displayName: "stranger_secret_account", username: "stranger_secret_account", status: "connected" } });
console.log("e2e seed: owner, 2 workspaces, 4 accounts, 1 idea, 1 studio video");
await prisma.$disconnect();

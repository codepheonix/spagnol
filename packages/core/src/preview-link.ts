/**
 * A link that plays one finished file for an hour (Update 018). The owner's assistant can show a video of the workspace
 * without a session: the link names one file and its end, and is signed with a key derived from the app's own secret.
 * It opens nothing else. Whoever holds the link can watch that file until it ends, so it is made only on request and never stored.
 */
import { prisma, type MediaAsset } from "@sm/db";
import { hmacSha256Hex, safeEqual } from "@sm/security";

export const PREVIEW_TTL_MS = 3600_000;
const key = () => { const s = process.env.AUTH_SECRET; if (!s || s.length < 16) throw new Error("AUTH_SECRET must be set (at least 16 characters)."); return hmacSha256Hex(s, "igerald preview link v1"); };
const sign = (id: string, end: number) => hmacSha256Hex(key(), `${id}.${end}`);

export function previewUrl(app: string, mediaId: string, now = Date.now()): string { const end = Math.floor((now + PREVIEW_TTL_MS) / 1000); return `${app}/api/preview/${mediaId}.${end}.${sign(mediaId, end)}`; }
/** The file a link names, or null when the link is wrong, has ended, or its workspace was archived. */
export async function previewAsset(token: string, now = Date.now()): Promise<MediaAsset | null> {
  const m = /^([a-z0-9]{10,40})\.(\d{10})\.([0-9a-f]{64})$/.exec(token); if (!m) return null;
  const [, id, end, sig] = m; if (Number(end) * 1000 < now || !safeEqual(sig!, sign(id!, Number(end)))) return null;
  return prisma.mediaAsset.findFirst({ where: { id: id!, status: "ready", brand: { archivedAt: null } } });
}

/**
 * Licensed stock footage. Each provider is used through its official API and under its own terms:
 *   - Pexels: free key; credit the author when possible and show that results come from Pexels.
 *   - Pixabay: free key; answers are kept for 24 hours; files are copied, never hot-linked.
 *   - Wikimedia Commons: no key; every file has its own licence, so only public domain, CC0 and
 *     CC BY are accepted (share-alike and non-commercial files are left out).
 * The licence and source of every clip are stored with it.
 */
import { createHash } from "node:crypto";
import { http } from "@sm/integrations";
import { AppError } from "./connections";
import { getSecretSetting, getSetting, setSecretSetting, setSetting } from "./settings";
import { audit } from "./audit";

export type StockId = "pexels" | "pixabay" | "commons";
export interface StockClip { source: StockId; externalId: string; title: string; seconds: number; width: number; height: number; fileUrl: string; pageUrl: string; preview: string | null; author: string; authorUrl: string | null; licence: string; licenceUrl: string; creditRequired: boolean }
export const STOCK: Record<StockId, { label: string; key: string | null; signup: string | null }> = {
  pexels: { label: "Pexels", key: "stock.pexelsKey", signup: "https://www.pexels.com/api/" },
  pixabay: { label: "Pixabay", key: "stock.pixabayKey", signup: "https://pixabay.com/api/docs/" },
  commons: { label: "Wikimedia Commons", key: null, signup: null },
};
const ENV: Record<string, string | undefined> = { pexels: "PEXELS_API_KEY", pixabay: "PIXABAY_API_KEY" };
const HOSTS: Record<StockId, RegExp> = { pexels: /(^|\.)pexels\.com$/, pixabay: /(^|\.)pixabay\.com$/, commons: /(^|\.)wikimedia\.org$/ };

export async function stockKey(id: StockId): Promise<string | null> { const k = STOCK[id].key; return k ? ((await getSecretSetting(k)) ?? process.env[ENV[id]!] ?? null) : null; }
export async function stockStatus() { return Promise.all((Object.keys(STOCK) as StockId[]).map(async (id) => ({ id, label: STOCK[id].label, signup: STOCK[id].signup, ready: STOCK[id].key ? Boolean(await stockKey(id)) : (await getSetting<boolean>(`stock.${id}On`)) === true }))); }
/** A library that needs no key (Wikimedia Commons) is still off until the owner turns it on. */
export async function setStockOn(userId: string, id: StockId, on: boolean) { if (STOCK[id].key) throw new AppError(`${STOCK[id].label} is turned on by saving its key.`, 400, "stock_needs_key"); await setSetting(`stock.${id}On`, on); await audit({ actorUserId: userId, action: "stock.switch", details: { provider: id, on } }); }

export async function saveStockKey(userId: string, id: StockId, key: string) {
  const k = STOCK[id].key;
  if (!k) throw new AppError(`${STOCK[id].label} needs no key.`, 400, "stock_no_key");
  if (key) await searchWith(id, "office", { key, limit: 3 });
  await setSecretSetting(k, key || null);
  await audit({ actorUserId: userId, action: key ? "stock.key_saved" : "stock.key_removed", details: { provider: id } });
}

const isoless = (s: unknown) => String(s ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, 120);
/** The file closest to 1080 px on its short side, so 4K originals are not fetched for nothing. */
const fit = <T extends { width: number; height: number }>(files: T[]): T | undefined => files.filter((f) => Math.min(f.width, f.height) >= 700).sort((a, b) => Math.abs(Math.min(a.width, a.height) - 1080) - Math.abs(Math.min(b.width, b.height) - 1080))[0];

async function searchWith(id: StockId, query: string, o: { key: string | null; limit: number }): Promise<StockClip[]> {
  const q = query.slice(0, 100);
  if (id === "pexels") {
    const r = await http<{ videos?: Array<{ id: number; url: string; image?: string; duration: number; user?: { name?: string; url?: string }; video_files?: Array<{ width: number; height: number; link: string; file_type: string }> }> }>(`https://api.pexels.com/v1/videos/search?${new URLSearchParams({ query: q, per_page: String(o.limit), orientation: "portrait" })}`, { headers: { authorization: o.key! }, timeoutMs: 20_000 });
    if (r.status === 401 || r.status === 403) throw new AppError("Pexels refused the key.", 401, "stock_key_refused");
    if (r.status !== 200) throw new AppError(r.status === 429 ? "Pexels: the hourly limit was reached. Try again later." : `Pexels answered ${r.status}.`, 502, "stock_error");
    return (r.data.videos ?? []).flatMap((v) => { const f = fit((v.video_files ?? []).filter((x) => x.file_type === "video/mp4" && x.width && x.height)); return f ? [{ source: id, externalId: String(v.id), title: decodeURIComponent(v.url.split("/video/")[1] ?? "").replace(/-?\d+\/?$/, "").replace(/-/g, " "), seconds: v.duration, width: f.width, height: f.height, fileUrl: f.link, pageUrl: v.url, preview: v.image ?? null, author: isoless(v.user?.name), authorUrl: v.user?.url ?? null, licence: "Pexels License", licenceUrl: "https://www.pexels.com/license/", creditRequired: false }] : []; });
  }
  if (id === "pixabay") {
    // Pixabay accepts its key only in the address; the address is never logged or stored.
    const cacheKey = `stock.cache.${createHash("sha256").update(`pixabay|${q}|${o.limit}`).digest("hex").slice(0, 32)}`;
    const hit = await getSetting<{ at: number; clips: StockClip[] }>(cacheKey);
    if (hit && Date.now() - hit.at < 24 * 3600_000) return hit.clips;
    type F = { url: string; width: number; height: number; thumbnail?: string };
    const r = await http<{ hits?: Array<{ id: number; pageURL: string; tags: string; duration: number; user: string; user_id: number; videos: Record<string, F> }> }>(`https://pixabay.com/api/videos/?${new URLSearchParams({ key: o.key!, q, per_page: String(Math.max(3, o.limit)), video_type: "film", safesearch: "true" })}`, { timeoutMs: 20_000 });
    if (r.status !== 200) throw new AppError(r.status === 400 ? "Pixabay refused the key or the search." : `Pixabay answered ${r.status}.`, r.status === 400 ? 401 : 502, "stock_error");
    const clips: StockClip[] = (r.data.hits ?? []).flatMap((v) => { const f = fit(Object.values(v.videos ?? {}).filter((x) => x.url && x.width)); return f ? [{ source: id, externalId: String(v.id), title: v.tags, seconds: v.duration, width: f.width, height: f.height, fileUrl: f.url, pageUrl: v.pageURL, preview: f.thumbnail ?? null, author: isoless(v.user), authorUrl: `https://pixabay.com/users/${encodeURIComponent(v.user)}-${v.user_id}/`, licence: "Pixabay Content License", licenceUrl: "https://pixabay.com/service/license-summary/", creditRequired: false }] : []; });
    await setSetting(cacheKey, { at: Date.now(), clips });
    return clips;
  }
  type M = Record<string, { value?: string }>;
  const r = await http<{ query?: { pages?: Record<string, { pageid: number; title: string; imageinfo?: Array<{ url: string; descriptionurl: string; width: number; height: number; duration?: number; thumburl?: string; extmetadata?: M }> }> } }>(`https://commons.wikimedia.org/w/api.php?${new URLSearchParams({ action: "query", format: "json", generator: "search", gsrnamespace: "6", gsrlimit: String(o.limit * 2), gsrsearch: `filetype:video ${q}`, prop: "imageinfo", iiprop: "url|size|extmetadata", iiurlwidth: "320", iiextmetadatafilter: "LicenseShortName|LicenseUrl|Artist" })}`, { headers: { "user-agent": `iGerald (${process.env.PUBLIC_APP_URL ?? "https://igerald.it"})` }, timeoutMs: 20_000 });
  if (r.status !== 200) throw new AppError(r.status === 429 ? "Wikimedia Commons is limiting requests right now. Try again later." : `Wikimedia Commons answered ${r.status}.`, 502, "stock_error");
  return Object.values(r.data.query?.pages ?? {}).flatMap((p) => {
    const i = p.imageinfo?.[0], m = i?.extmetadata ?? {}, lic = isoless(m.LicenseShortName?.value);
    if (!i || !commonsLicenceOk(lic) || Math.min(i.width, i.height) < 700) return [];
    return [{ source: id, externalId: String(p.pageid), title: p.title.replace(/^File:/, "").replace(/\.\w+$/, "").replace(/_/g, " "), seconds: Math.round(i.duration ?? 0), width: i.width, height: i.height, fileUrl: i.url, pageUrl: i.descriptionurl, preview: i.thumburl ?? null, author: isoless(m.Artist?.value) || "Unknown", authorUrl: null, licence: lic, licenceUrl: m.LicenseUrl?.value ?? i.descriptionurl, creditRequired: /^cc by/i.test(lic) }];
  }).slice(0, o.limit);
}

/** Only licences that allow commercial, edited use without passing the licence on. */
export const commonsLicenceOk = (l: string) => /^(cc0|public domain|pd\b|cc by \d)/i.test(l.trim()) && !/\b(sa|nc|nd)\b/i.test(l);

export async function searchStock(id: StockId, query: string, limit = 12): Promise<StockClip[]> { if (!(await stockStatus()).find((x) => x.id === id)?.ready) throw new AppError(`${STOCK[id].label} is not turned on.`, 412, "stock_off");
  const key = await stockKey(id);
  if (STOCK[id].key && !key) throw new AppError(`Add a free ${STOCK[id].label} key first.`, 412, "stock_key_missing");
  return searchWith(id, query, { key, limit });
}

const STOP = new Set("a an the of in on at to with and or for by from is are his her their person people video footage shot close up".split(" "));
export const words = (s: string) => [...new Set(s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").match(/[a-z0-9]{3,}/g) ?? [])].filter((w) => !STOP.has(w)).map((w) => w.replace(/(ing|es|s)$/, ""));
/** 0 to 1: how much of what the script asks to see is named in what a clip shows. */
export function matchScore(wanted: string, shows: string): number { const a = words(wanted), b = new Set(words(shows)); return a.length ? a.filter((w) => b.has(w)).length / a.length : 0; }
export function rankStock(wanted: string, clips: StockClip[], need: number): Array<StockClip & { score: number }> {
  return clips.filter((c) => c.seconds >= Math.min(need, 3)).map((c) => ({ ...c, score: matchScore(wanted, c.title) + (c.height > c.width ? 0.15 : 0) + (c.seconds >= need ? 0.1 : 0) })).sort((x, y) => y.score - x.score);
}

/** Downloads a clip from the provider's own file host. */
export async function downloadStock(c: StockClip): Promise<Buffer> {
  const MAX = 200e6; let url = new URL(c.fileUrl);
  for (let hop = 0; hop < 4; hop++) {
    if (url.protocol !== "https:" || !(HOSTS[c.source].test(url.hostname) || (c.source === "pexels" && url.hostname === "player.vimeo.com"))) throw new AppError("That file is not on the provider's own server.", 400, "stock_bad_host");
    const r = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(180_000), headers: { "user-agent": "iGerald (https://igerald.it)" } });
    const next = r.status >= 300 && r.status < 400 ? r.headers.get("location") : null;
    if (next) { url = new URL(next, url); continue; }
    if (!r.ok) throw new AppError(`The clip could not be downloaded (${r.status}).`, 502, "stock_error");
    if (Number(r.headers.get("content-length") ?? 0) > MAX) throw new AppError("That clip is too large.", 413, "too_big");
    const b = Buffer.from(await r.arrayBuffer());
    if (b.length > MAX) throw new AppError("That clip is too large.", 413, "too_big");
    return b;
  }
  throw new AppError("Too many redirects.", 502, "stock_error");
}

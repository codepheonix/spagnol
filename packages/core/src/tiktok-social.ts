/**
 * TikTok's own server for organic content (TikTok Social MCP, released November 2026). The owner signs in with TikTok;
 * no developer app is needed. iGerald reads trends and the owner's own figures there and nothing else: the tools that
 * post, comment, like, hide or delete are never called, whatever the sign-in would allow.
 * Sign-in: authorization code with PKCE S256, iGerald registered as a public client for one exact callback address.
 */
import { prisma } from "@sm/db";
import { createOAuthState } from "@sm/security";
import { http, pkcePair } from "@sm/integrations";
import { AppError, appUrl } from "./connections";
import { audit } from "./audit";
import { getSecretSetting, getSetting, setSecretSetting, setSetting } from "./settings";

export const TIKTOK_MCP = "https://business-api.tiktok.com/open_mcp/tt-ads-mcp-organic-social";
const AS = `${TIKTOK_MCP}/oauth/tiktok`;
/** Reading only. "video.publish", "video.upload" and "comment.list.manage" are deliberately not asked for. */
const SCOPE = "user.info.basic user.info.username user.info.stats user.account.type user.insights video.list video.insights comment.list discovery.search.words";
/** The only tools this app may call. */
export const TIKTOK_READ = ["discovery_search", "discovery_search_recommend_get", "discovery_cml_list_get", "discovery_cml_post_list_get", "account_user_get", "account_user_post_list_get", "account_user_benchmark_get", "account_user_hashtag_suggestion_get"] as const;
export type TikTokTool = (typeof TIKTOK_READ)[number];
type Tokens = { access: string; refresh: string | null; expiresAt: number };
type ToolInfo = { name: string; description?: string; inputSchema?: { properties?: Record<string, { type?: string; enum?: unknown[]; description?: string }>; required?: string[] } };
const tokenKey = (brandId: string) => `tiktok.social.${brandId}`, toolsKey = (brandId: string) => `tiktok.tools.${brandId}`;
export const tiktokRedirect = () => `${appUrl()}/api/tiktok/callback`;

async function client(): Promise<string> {
  const saved = await getSetting<{ redirectUri: string; clientId: string }>("tiktok.client"), redirectUri = tiktokRedirect();
  if (saved?.redirectUri === redirectUri) return saved.clientId;
  const r = await http<{ client_id?: string }>(`${AS}/register`, { method: "POST", json: { client_name: "iGerald", redirect_uris: [redirectUri], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" }, timeoutMs: 20_000 });
  if (r.status >= 300 || !r.data?.client_id) throw new AppError(`TikTok did not register iGerald (${r.status}).`, 502, "tiktok_register");
  await setSetting("tiktok.client", { redirectUri, clientId: r.data.client_id });
  return r.data.client_id;
}
export async function startTikTok(userId: string, brandId: string): Promise<{ redirectUrl: string }> {
  if (!(await prisma.brand.findFirst({ where: { id: brandId, ownerId: userId, archivedAt: null } }))) throw new AppError("Workspace not found.", 404, "not_found");
  const id = await client(), state = createOAuthState(), { verifier, challenge } = pkcePair(), redirectUri = tiktokRedirect();
  await prisma.oAuthState.create({ data: { state, brandId, provider: "tiktok_social", codeVerifier: verifier, redirectUri, payload: { userId }, expiresAt: new Date(Date.now() + 15 * 60_000) } });
  await audit({ actorUserId: userId, brandId, action: "tiktok.connect_started" });
  return { redirectUrl: `${AS}/authorize?${new URLSearchParams({ response_type: "code", client_id: id, redirect_uri: redirectUri, state, code_challenge: challenge, code_challenge_method: "S256", resource: TIKTOK_MCP, scope: SCOPE })}` };
}
async function token(form: Record<string, string>): Promise<Tokens> {
  const r = await http<{ access_token?: string; refresh_token?: string; expires_in?: number; error?: string; error_description?: string }>(`${AS}/token`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" }, body: new URLSearchParams({ ...form, client_id: await client(), resource: TIKTOK_MCP }).toString(), timeoutMs: 20_000 });
  if (r.status !== 200 || !r.data?.access_token) throw new AppError(`TikTok sign-in failed: ${String(r.data?.error_description ?? r.data?.error ?? r.status).slice(0, 200)}`, 422, "tiktok_token");
  return { access: r.data.access_token, refresh: r.data.refresh_token ?? form.refresh_token ?? null, expiresAt: Date.now() + Math.max(60, r.data.expires_in ?? 3600) * 1000 };
}
/** Only the signed-in person who started the sign-in can finish it; the state works once. */
export async function completeTikTok(params: Record<string, string>, sessionUserId: string | null): Promise<{ brandId: string; tools: number }> {
  const row = params.state ? await prisma.oAuthState.findUnique({ where: { state: params.state } }) : null;
  if (!row || row.provider !== "tiktok_social") throw new AppError("This TikTok sign-in link is not valid. Start again from iGerald.", 400, "invalid_state");
  if (!sessionUserId || (row.payload as { userId?: string }).userId !== sessionUserId) throw new AppError("Sign in to iGerald as the person who started this connection.", 403, "wrong_user");
  if ((await prisma.oAuthState.updateMany({ where: { id: row.id, consumedAt: null, expiresAt: { gt: new Date() } }, data: { consumedAt: new Date() } })).count !== 1) throw new AppError("This TikTok sign-in has expired or was already used. Start again.", 400, "state_used");
  if (params.error || !params.code) throw new AppError(params.error === "access_denied" ? "The TikTok connection was cancelled." : `TikTok refused the connection (${(params.error_description ?? params.error ?? "no code").slice(0, 160)}).`, 400, "tiktok_denied");
  const t = await token({ grant_type: "authorization_code", code: params.code, redirect_uri: row.redirectUri, code_verifier: row.codeVerifier ?? "" });
  await setSecretSetting(tokenKey(row.brandId), JSON.stringify(t));
  await audit({ actorUserId: sessionUserId, brandId: row.brandId, action: "tiktok.connected" });
  return { brandId: row.brandId, tools: (await tiktokTools(row.brandId, true).catch(() => [])).length };
}
export async function disconnectTikTok(userId: string, brandId: string) {
  if (!(await prisma.brand.findFirst({ where: { id: brandId, ownerId: userId } }))) throw new AppError("Workspace not found.", 404, "not_found");
  const t = await stored(brandId); await setSecretSetting(tokenKey(brandId), null);
  if (t) await http(`${AS}/revoke`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: t.refresh ?? t.access, client_id: await client() }).toString(), timeoutMs: 15_000 }).catch(() => undefined);
  await audit({ actorUserId: userId, brandId, action: "tiktok.disconnected" });
}
const stored = async (brandId: string): Promise<Tokens | null> => { const raw = await getSecretSetting(tokenKey(brandId)); return raw ? (JSON.parse(raw) as Tokens) : null; };
export const tiktokConnected = async (brandId: string) => Boolean(await stored(brandId));
async function bearer(brandId: string): Promise<string> {
  let t = await stored(brandId); if (!t) throw new AppError("Connect TikTok first.", 412, "tiktok_not_connected");
  if (t.expiresAt - Date.now() > 120_000) return t.access;
  if (!t.refresh) throw new AppError("The TikTok sign-in has ended. Connect TikTok again.", 401, "tiktok_ended");
  try { t = await token({ grant_type: "refresh_token", refresh_token: t.refresh }); }
  catch (e) { const now = await stored(brandId); if (now && now.expiresAt - Date.now() > 120_000) return now.access; throw e; } // another worker renewed it first
  await setSecretSetting(tokenKey(brandId), JSON.stringify(t)); return t.access;
}

/** The answer may come as JSON or as one server-sent event. */
export function rpcBody(text: string): { result?: unknown; error?: { message?: string } } | null {
  const line = text.trimStart().startsWith("{") ? text : text.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).filter(Boolean).pop() ?? "";
  try { return JSON.parse(line); } catch { return null; }
}
async function rpc(brandId: string, method: string, params: Record<string, unknown>): Promise<unknown> {
  const auth = `Bearer ${await bearer(brandId)}`, headers: Record<string, string> = { authorization: auth, accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18" };
  const init = await http(TIKTOK_MCP, { method: "POST", headers, json: { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "iGerald", version: "1.0" } } }, timeoutMs: 30_000 });
  if (init.status === 401) throw new AppError("TikTok ended the sign-in. Connect TikTok again.", 401, "tiktok_ended");
  const sid = init.headers.get("mcp-session-id"); if (sid) headers["mcp-session-id"] = sid;
  await http(TIKTOK_MCP, { method: "POST", headers, json: { jsonrpc: "2.0", method: "notifications/initialized" }, timeoutMs: 15_000 }).catch(() => undefined);
  const r = await http(TIKTOK_MCP, { method: "POST", headers, json: { jsonrpc: "2.0", id: 2, method, params }, timeoutMs: 45_000 }), body = rpcBody(r.text);
  if (r.status === 429) throw new AppError("TikTok: too many requests, try again in a minute.", 429, "tiktok_limit");
  if (r.status >= 400 || !body) throw new AppError(`TikTok answered ${r.status}.`, 502, "tiktok_error");
  if (body.error) throw new AppError(`TikTok: ${String(body.error.message ?? "refused").slice(0, 200)}`, 502, "tiktok_error");
  return body.result;
}
/** The tools TikTok offers this account, kept for a day. */
export async function tiktokTools(brandId: string, fresh = false): Promise<ToolInfo[]> {
  const kept = fresh ? null : await getSetting<{ at: number; tools: ToolInfo[] }>(toolsKey(brandId));
  if (kept && Date.now() - kept.at < 86_400_000) return kept.tools;
  const tools = ((await rpc(brandId, "tools/list", {})) as { tools?: ToolInfo[] })?.tools ?? [];
  await setSetting(toolsKey(brandId), { at: Date.now(), tools }); return tools;
}
export async function tiktokCall(brandId: string, name: TikTokTool, args: Record<string, unknown>): Promise<unknown> {
  if (!(TIKTOK_READ as readonly string[]).includes(name)) throw new AppError("This TikTok tool is not used by iGerald.", 422, "tiktok_tool");
  const r = (await rpc(brandId, "tools/call", { name, arguments: args })) as { content?: Array<{ type: string; text?: string }>; structuredContent?: unknown; isError?: boolean };
  const text = (r?.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("\n");
  if (r?.isError) throw new AppError(`TikTok: ${text.slice(0, 240) || "refused"}`, 502, "tiktok_error");
  let data: unknown = r?.structuredContent ?? text; if (typeof data === "string") { try { data = JSON.parse(data); } catch { /* plain words */ } }
  const code = (data as { code?: number; message?: string } | null)?.code;
  if (typeof code === "number" && code !== 0) throw new AppError(`TikTok: ${String((data as { message?: string }).message ?? code).slice(0, 240)}`, 502, "tiktok_error");
  return data;
}

/** Arguments a tool really has, filled from what we want to say. A tool that requires something we cannot give is not called. */
export function fitArgs(tool: ToolInfo, want: { query: string; country: string; days: number }): Record<string, unknown> | null {
  const p = tool.inputSchema?.properties ?? {}, out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(p)) {
    const n = k.toLowerCase();
    if (/keyword|query|search_?word|topic|^q$/.test(n)) out[k] = v.type === "array" ? [want.query] : want.query;
    else if (/country|region/.test(n)) out[k] = v.enum?.length && !v.enum.includes(want.country) ? v.enum[0] : v.type === "array" ? [want.country] : want.country;
    else if (/date_range|period/.test(n) && v.enum?.length) out[k] = v.enum.find((x) => String(x).startsWith(String(want.days))) ?? v.enum[0];
    else if (/^(limit|count|page_size)$/.test(n)) out[k] = 20;
  }
  return (tool.inputSchema?.required ?? []).every((k) => k in out) ? out : null;
}
/** What a word or hashtag TikTok gave belongs to. */
export type WordKind = "subject" | "hashtag" | "everywhere";
export interface TikTokFound { videos: Array<{ url: string; title: string; author: string | null; publishedAt: string | null; views: number | null; likes: number | null; comments: number | null; shares: number | null }>; words: Array<{ word: string; note: string | null; kind?: WordKind }> }
/** Finds videos and trending words in TikTok's answer, whatever it is nested in. Only what is there is reported; nothing is filled in. */
export function readTikTok(data: unknown): TikTokFound {
  const videos: TikTokFound["videos"] = [], words: TikTokFound["words"] = [], num = (...v: unknown[]) => { const x = v.find((y) => y !== undefined && y !== null && y !== "" && Number.isFinite(Number(y))); return x === undefined ? null : Number(x); };
  const visit = (x: unknown, key = "") => {
    if (Array.isArray(x)) { for (const v of x) if (typeof v === "string") { if (/word|keyword|search|hashtag|list|recommend/i.test(key) && v.length < 100) words.push({ word: v, note: null }); } else visit(v, key); return; }
    if (!x || typeof x !== "object") return;
    const o = x as Record<string, unknown>, url = [o.share_url, o.video_url, o.item_url, o.url, o.embed_url].map(String).find((u) => /^https:\/\/([\w-]+\.)*tiktok\.com\/.*\d{8,}/.test(u));
    if (url) { const at = o.create_time ?? o.publish_time ?? o.created_at; videos.push({ url, title: String(o.caption ?? o.title ?? o.video_description ?? o.description ?? "").slice(0, 300), author: o.author_name ?? o.username ?? o.creator ? String(o.author_name ?? o.username ?? o.creator) : null, publishedAt: at ? new Date(/^\d+$/.test(String(at)) ? Number(at) * (String(at).length > 11 ? 1 : 1000) : String(at)).toISOString() : null, views: num(o.video_views, o.view_count, o.views, o.vv), likes: num(o.likes, o.like_count), comments: num(o.comments, o.comment_count), shares: num(o.shares, o.share_count) }); return; }
    const w = o.keyword ?? o.search_keyword ?? o.search_word ?? o.search_term ?? o.hashtag_name ?? o.word ?? (/hashtag|suggest/i.test(key) ? o.name : undefined);
    if (typeof w === "string" && w) { const rank = num(o.rank, o.rank_position), vol = num(o.search_volume, o.view_count, o.views, o.video_views); words.push({ word: w, note: [rank !== null ? `rank ${rank}` : "", vol !== null ? `${vol} (TikTok's figure)` : ""].filter(Boolean).join(", ") || null }); }
    for (const [k, v] of Object.entries(o)) if (v && typeof v === "object") visit(v, k);
  };
  visit(data);
  return { videos: [...new Map(videos.map((v) => [v.url, v])).values()].slice(0, 40), words: [...new Map(words.map((w) => [w.word.toLowerCase(), w])).values()].slice(0, 40) };
}
/**
 * Trends for a subject. Seen on 27 December 2026 in the tools TikTok offers a normal account: recommended searches and hashtags for a
 * subject, the twenty searches trending on all of TikTok, and the owner's own figures. There is no search for other people's videos by subject.
 */
export async function searchTikTok(brandId: string, want: { query: string; country: string; days: number }): Promise<TikTokFound & { asked: string[]; notes: string[] }> {
  const tools = await tiktokTools(brandId), out: TikTokFound = { videos: [], words: [] }, asked: string[] = [], notes: string[] = [];
  for (const [name, note, kind] of [["discovery_search_recommend_get", "people search this with your subject", "subject"], ["account_user_hashtag_suggestion_get", "hashtag suggested for your subject", "hashtag"], ["discovery_search", "trending on all of TikTok, not only your subject", "everywhere"]] as const) {
    const t = tools.find((x) => x.name === name); if (!t) { notes.push(`TikTok does not offer "${name}" to this account.`); continue; }
    const args = fitArgs(t, want); if (!args) { notes.push(`"${name}" asks for something iGerald does not have: ${(t.inputSchema?.required ?? []).join(", ")}.`); continue; }
    try { const r = readTikTok(await tiktokCall(brandId, name, args)); asked.push(name); out.videos.push(...r.videos); out.words.push(...r.words.map((w) => ({ word: name === "account_user_hashtag_suggestion_get" ? `#${w.word.replace(/^#/, "")}` : w.word, note: [note, w.note].filter(Boolean).join("; "), kind }))); } catch (e) { const m = (e as Error).message; notes.push(/scope/i.test(m) ? (kind === "hashtag" ? "Hashtag suggestions: TikTok did not give this sign-in the right to read them. The searches above need no more." : `TikTok did not give this sign-in the right to use "${name}".`) : `${name}: ${m}`); }
  }
  if (!asked.length) throw new AppError(notes.join(" ") || "TikTok gave no answer.", 502, "tiktok_error");
  return { ...out, asked, notes };
}
/** The owner's own TikTok videos with the figures TikTok gives for them. */
export async function ownTikTok(brandId: string): Promise<TikTokFound["videos"]> {
  return readTikTok(await tiktokCall(brandId, "account_user_post_list_get", { fields: ["item_id", "share_url", "caption", "create_time", "video_views", "likes", "comments", "shares"], max_count: 20 })).videos;
}
/** Tracks popular on TikTok this week that TikTok clears for business use, and the most popular videos that use the first of them. Not tied to a subject. */
export async function tiktokPopular(brandId: string, country: string): Promise<{ tracks: Array<{ id: string; title: string; artist: string | null }>; videos: TikTokFound["videos"]; usesTrack: string | null }> {
  const raw = await tiktokCall(brandId, "discovery_cml_list_get", { country_code: country, date_range: "7DAY" }), tracks: Array<{ id: string; title: string; artist: string | null }> = [];
  const visit = (x: unknown) => { if (Array.isArray(x)) { x.forEach(visit); return; } if (!x || typeof x !== "object") return; const o = x as Record<string, unknown>, id = o.commercial_music_id ?? o.music_id ?? o.song_id, title = o.commercial_music_name ?? o.music_name ?? o.title ?? o.name; if (id && title) tracks.push({ id: String(id), title: String(title).slice(0, 160), artist: o.artist ?? o.author ?? o.artist_name ? String(o.artist ?? o.author ?? o.artist_name).slice(0, 120) : null }); else Object.values(o).forEach(visit); };
  visit(raw); const first = tracks[0];
  const videos = first ? readTikTok(await tiktokCall(brandId, "discovery_cml_post_list_get", { commercial_music_id: first.id, country_code: country }).catch(() => null)).videos : [];
  return { tracks: tracks.slice(0, 20), videos: videos.slice(0, 20), usesTrack: first?.title ?? null };
}

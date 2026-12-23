/**
 * What the AI Brain may say about a workspace. Only approved items count as facts; everything read
 * from the website arrives as a draft for the owner to check. Customer references and prices are
 * never taken from anywhere but the owner's approval.
 */
import { prisma, type KnowledgeItem, type Prisma } from "@sm/db";
import { assertPublicHttpsUrl, readLimited } from "@sm/integrations";
import { z } from "zod";
import { AppError } from "./connections";
import { audit } from "./audit";
import { similarity } from "./similarity";
import { legalClaimSchema } from "./education";

export const KNOWLEDGE = { service: "Verified services", portfolio: "Real portfolio projects", reference: "Approved customer references", capability: "Technical capabilities", brand_colour: "Brand colours", identity: "Visual identity", founder: "Founder information", positioning: "Business positioning", industry: "Target industries", offer: "Approved offers", pricing: "Services and pricing", contact: "Contact information", prohibited: "Prohibited claims", legal: "Statements about the law" } as const;
export type KnowledgeCategory = keyof typeof KNOWLEDGE;
const CATS = Object.keys(KNOWLEDGE) as [KnowledgeCategory, ...KnowledgeCategory[]];

export const knowledgeSchema = z.object({
  id: z.string().optional(),
  category: z.enum(CATS),
  title: z.string().trim().min(2).max(160),
  body: z.string().trim().max(3000).default(""),
  sourceUrl: z.string().url().max(500).optional().or(z.literal("")),
  approved: z.boolean().default(false),
  /** Pricing only: the owner's own figure. */
  price: z.number().positive().max(10_000_000).optional(),
  currency: z.string().regex(/^[A-Z]{3}$/).optional(),
  unit: z.string().max(60).optional(),
  /** Colours only. */
  hex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  /** Statements about the law only: the official source and everything needed to check it again. */
  legal: legalClaimSchema.optional(),
}).refine((v) => v.category !== "legal" || v.legal !== undefined, { message: "A statement about the law needs its official source, the article, the dates, who it affects and the day it was last checked." }).refine((v) => v.category !== "pricing" || !v.approved || (v.price !== undefined && v.currency), { message: "An approved price needs an amount and a currency." });

async function owned(userId: string, brandId: string) { const b = await prisma.brand.findFirst({ where: { id: brandId, ownerId: userId } }); if (!b) throw new AppError("Workspace not found.", 404, "not_found"); return b; }

export async function listKnowledge(userId: string, brandId: string) { await owned(userId, brandId); return prisma.knowledgeItem.findMany({ where: { brandId }, orderBy: [{ category: "asc" }, { createdAt: "asc" }] }); }
export async function saveKnowledge(userId: string, brandId: string, input: z.infer<typeof knowledgeSchema>): Promise<KnowledgeItem> {
  await owned(userId, brandId);
  const data = { category: input.category, title: input.title, body: input.body, sourceUrl: input.sourceUrl || null, status: input.approved ? "approved" : "draft", approvedAt: input.approved ? new Date() : null, data: { ...(input.price !== undefined ? { price: input.price, currency: input.currency, unit: input.unit ?? "" } : {}), ...(input.hex ? { hex: input.hex.toLowerCase() } : {}), ...(input.category === "legal" && input.legal ? input.legal : {}) } as Prisma.InputJsonValue, ...(input.category === "legal" && input.legal ? { body: input.legal.claim, sourceUrl: input.legal.url } : {}) };
  if (input.id) {
    const have = await prisma.knowledgeItem.findFirst({ where: { id: input.id, brandId } });
    if (!have) throw new AppError("Knowledge item not found.", 404, "not_found");
    return prisma.knowledgeItem.update({ where: { id: have.id }, data });
  }
  return prisma.knowledgeItem.create({ data: { brandId, origin: "owner", ...data } });
}
/** Approving is the owner saying "this is true and may be used". */
export async function setKnowledgeApproved(userId: string, id: string, approved: boolean) {
  const k = await prisma.knowledgeItem.findFirst({ where: { id, brand: { ownerId: userId } } });
  if (!k) throw new AppError("Knowledge item not found.", 404, "not_found");
  if (approved && k.category === "pricing" && typeof (k.data as { price?: unknown }).price !== "number") throw new AppError("Add the amount and the currency before approving a price.", 422, "knowledge_no_price");
  if (approved && k.category === "legal" && !legalClaimSchema.safeParse(k.data).success) throw new AppError("Complete the official source, the article, the dates and the day it was last checked before approving a statement about the law.", 422, "knowledge_no_source");
  await audit({ actorUserId: userId, brandId: k.brandId, action: approved ? "knowledge.approve" : "knowledge.unapprove", targetType: "KnowledgeItem", targetId: id });
  return prisma.knowledgeItem.update({ where: { id }, data: { status: approved ? "approved" : "draft", approvedAt: approved ? new Date() : null } });
}
export async function removeKnowledge(userId: string, id: string) {
  const k = await prisma.knowledgeItem.findFirst({ where: { id, brand: { ownerId: userId } } });
  if (!k) throw new AppError("Knowledge item not found.", 404, "not_found");
  await prisma.knowledgeItem.delete({ where: { id } });
}

// ---------- reading the workspace's own website ----------
const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", egrave: "è", eacute: "é", agrave: "à", ograve: "ò", ugrave: "ù", igrave: "ì", rarr: "→", ndash: "–", mdash: "—", hellip: "…" };
const decode = (s: string) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
const strip = (h: string) => decode(h.replace(/<(script|style|svg|noscript|template|nav|header|footer)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const first = (h: string, re: RegExp) => { const m = re.exec(h); return m ? strip(m[1]!) : ""; };

/** One page of a public https site, read with the app's own safe fetch: no private addresses, redirects checked one by one. */
export async function readPublicPage(raw: string, maxBytes = 700_000): Promise<{ url: string; html: string }> {
  let url = await assertPublicHttpsUrl(raw);
  for (let hop = 0; hop < 4; hop++) {
    const r = await fetch(url, { redirect: "manual", headers: { "user-agent": "iGerald-knowledge/1.0", accept: "text/html,text/css;q=0.9,*/*;q=0.5" }, signal: AbortSignal.timeout(20_000) });
    if (r.status >= 300 && r.status < 400 && r.headers.get("location")) { url = await assertPublicHttpsUrl(new URL(r.headers.get("location")!, url).href); continue; }
    if (!r.ok) throw new AppError(`The page answered ${r.status}.`, 502, "knowledge_fetch");
    return { url: url.href, html: new TextDecoder().decode(await readLimited(r, maxBytes)) };
  }
  throw new AppError("The page redirects too many times.", 502, "knowledge_fetch");
}
const GUESS: Array<[RegExp, KnowledgeCategory]> = [[/contatt|contact/, "contact"], [/chi-s|about|founder|team/, "founder"], [/settor|industr|sector/, "industry"], [/lavori|portfolio|progett|project|\/work|case/, "portfolio"], [/serviz|service|soluzion|solution/, "service"]];
const SKIP = /privacy|cookie|termin|terms|legal|login|account|cart|carrello|\.(pdf|jpg|png|zip)$/i;
export function pageFacts(url: string, html: string): { category: KnowledgeCategory | null; title: string; body: string } {
  const path = new URL(url).pathname.toLowerCase(), home = path.split("/").filter(Boolean).length <= 1;
  const category = home ? "positioning" : (GUESS.find(([re]) => re.test(path))?.[1] ?? null);
  const title = first(html, /<h1[^>]*>([\s\S]*?)<\/h1>/i) || first(html, /<title[^>]*>([\s\S]*?)<\/title>/i);
  const desc = decode(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i.exec(html)?.[1] ?? ""), whole = /<main[\s\S]*?<\/main>/i.exec(html)?.[0] ?? html;
  // A home page is mostly showpieces (demo widgets, sample data): only its headings say what the business is.
  const main = home ? [...whole.matchAll(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/gi)].map((m) => strip(m[1]!)).filter(Boolean).join(". ") : strip(whole);
  // A scrolling band repeats one word many times, and pages repeat their own title: neither is knowledge.
  const tidy = (t: string) => t.replace(/(\S[^—·|]{0,40}?)(?:\s*[—·|]\s*\1){2,}(?:\s*[—·|])?/g, "$1").split(title).join(" ").replace(/\s{2,}/g, " ").trim();
  return { category, title: title.slice(0, 160), body: [desc, tidy(main).slice(0, 900)].filter(Boolean).join("\n").slice(0, 1400) };
}
/** Drafts from the workspace's website: pages as services, projects, contact and so on, plus its colours. Nothing is approved here. */
export async function analyseWebsite(userId: string, brandId: string): Promise<{ pages: number; added: number; skipped: string[] }> {
  const brand = await owned(userId, brandId);
  if (!brand.websiteUrl) throw new AppError("Save the workspace's website first.", 412, "knowledge_no_site");
  const home = await readPublicPage(brand.websiteUrl), base = new URL(home.url), skipped: string[] = [];
  const links = [...new Set([...home.html.matchAll(/href=["']([^"'#?]+)["']/gi)].map((m) => { try { return new URL(m[1]!, base).href; } catch { return ""; } }))].filter((u) => u && new URL(u).host === base.host && u !== home.url && !SKIP.test(u) && !/\.(css|js|xml|ico|svg|webp|woff2?)$/i.test(u)).slice(0, 30);
  const have = new Set((await prisma.knowledgeItem.findMany({ where: { brandId }, select: { category: true, sourceUrl: true } })).map((k) => `${k.category}|${k.sourceUrl}`));
  const drafts: Prisma.KnowledgeItemCreateManyInput[] = [];
  const take = (url: string, html: string) => { const f = pageFacts(url, html); if (!f.category || !f.title) { skipped.push(url); return; } if (!have.has(`${f.category}|${url}`)) drafts.push({ brandId, category: f.category, title: f.title, body: f.body, sourceUrl: url, origin: "website", status: "draft" }); };
  take(home.url, home.html);
  let pages = 1;
  for (const u of links) { try { const p = await readPublicPage(u); pages++; take(p.url, p.html); } catch { skipped.push(u); } }
  // Ways to get in touch, exactly as the site gives them.
  const contact = [...new Set([...home.html.matchAll(/href=["'](mailto:[^"'?]+|tel:[^"']+|https:\/\/wa\.me\/[^"']+)["']/gi)].map((m) => decode(m[1]!).replace(/^mailto:|^tel:/, "")))].slice(0, 6);
  if (contact.length && !have.has(`contact|${home.url}#links`)) drafts.push({ brandId, category: "contact", title: "Contact details on the website", body: contact.join("\n"), sourceUrl: `${home.url}#links`, origin: "website", status: "draft" });
  // Colours the site declares in its own style sheet.
  const sheet = /<link[^>]+rel=["']stylesheet["'][^>]+href=["']([^"']+)["']/i.exec(home.html)?.[1] ?? /<link[^>]+href=["']([^"']+\.css[^"']*)["']/i.exec(home.html)?.[1];
  const css = home.html + (sheet ? await readPublicPage(new URL(sheet, base).href, 400_000).then((p) => p.html).catch(() => "") : "");
  const seen = new Set<string>();
  for (const m of css.matchAll(/--([a-z0-9-]+)\s*:\s*(#[0-9a-f]{6})\b/gi)) {
    const hex = m[2]!.toLowerCase(); if (seen.has(hex) || seen.size >= 8) continue; seen.add(hex);
    if (!have.has(`brand_colour|${home.url}#${hex}`)) drafts.push({ brandId, category: "brand_colour", title: `${m[1]} ${hex}`, body: "Declared in the website's style sheet.", sourceUrl: `${home.url}#${hex}`, origin: "website", status: "draft", data: { hex } });
  }
  if (drafts.length) await prisma.knowledgeItem.createMany({ data: drafts });
  await audit({ actorUserId: userId, brandId, action: "knowledge.read_website", details: { pages, added: drafts.length } });
  return { pages, added: drafts.length, skipped };
}

// ---------- what the models and the checks are given ----------
const vivid = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]; return Math.max(r, g, b) - Math.min(r, g, b); };
export interface Facts { names: string[]; prices: Array<{ title: string; price: number; currency: string; unit: string }>; prohibited: string[]; contact: string[]; colours: string[]; text: string }
/** Approved knowledge only, as the lists the checks need. */
export async function facts(brandId: string): Promise<Facts> {
  const k = await prisma.knowledgeItem.findMany({ where: { brandId, status: "approved" } }), of = (c: KnowledgeCategory) => k.filter((x) => x.category === c);
  return {
    names: [...of("portfolio"), ...of("reference")].map((x) => x.title.split(/[:(,–—-]/)[0]!.trim()).filter((n) => n.length > 2),
    prices: of("pricing").map((x) => ({ title: x.title, ...(x.data as { price: number; currency: string; unit: string }) })).filter((p) => typeof p.price === "number"),
    prohibited: of("prohibited").map((x) => x.title), contact: of("contact").flatMap((x) => x.body.split("\n")).filter(Boolean),
    // The accent comes first: the colour named so, else the most vivid one.
    colours: of("brand_colour").map((x) => ({ hex: (x.data as { hex?: string }).hex ?? "", named: /accent|primary|brand/i.test(x.title) && !/ink|text/i.test(x.title) })).filter((c) => c.hex).sort((a, b) => Number(b.named) - Number(a.named) || vivid(b.hex) - vivid(a.hex)).map((c) => c.hex),
    // Update 010: what discovery read from a registry or a release page counts as a stated fact with its source (dates, versions, licences).
    text: [...k.map((x) => `${x.title}\n${x.body}`), ...(await prisma.techFact.findMany({ where: { brandId, supersededAt: null }, orderBy: { observedAt: "desc" }, take: 300, select: { statement: true } })).map((f) => f.statement)].join("\n"),
  };
}
/** The approved knowledge that bears on a subject, as lines a model can read. */
export async function knowledgeBrief(brandId: string, query: string, maxChars = 2200): Promise<string> {
  const k = await prisma.knowledgeItem.findMany({ where: { brandId, status: "approved", category: { notIn: ["brand_colour", "legal"] } } });
  const always = new Set<string>(["positioning", "prohibited", "contact", "pricing", "offer"]);
  const ranked = k.map((x) => ({ x, s: (always.has(x.category) ? 1 : 0) + similarity(query, `${x.title} ${x.body}`) })).sort((a, b) => b.s - a.s);
  let out = "";
  for (const { x } of ranked) { const line = `[${x.category}] ${x.title}${x.category === "pricing" ? ` — ${(x.data as { price?: number }).price} ${(x.data as { currency?: string }).currency} ${(x.data as { unit?: string }).unit ?? ""}` : ""}: ${x.body.replace(/\s+/g, " ").slice(0, 300)}\n`; if (out.length + line.length > maxChars) break; out += line; }
  // Facts the continuous channel keeps about the subject, each with the kind of source it comes from. Community reports are marked as such.
  const tech = (await prisma.techFact.findMany({ where: { brandId, supersededAt: null }, orderBy: { observedAt: "desc" }, take: 200, include: { subject: { select: { name: true } } } })).map((f) => ({ f, s: similarity(query, `${f.subject.name} ${f.statement}`) })).filter((x) => x.s > 0.08).sort((a, b) => b.s - a.s).slice(0, 8);
  let extra = ""; for (const { f } of tech) { const line = `[${f.kind === "community" ? "community report, not an established fact" : f.kind.replace("_", " ")}] ${f.statement} (source: ${f.sourceTitle}, read ${f.observedAt.toISOString().slice(0, 10)})\n`; if (extra.length + line.length > 900) break; extra += line; }
  return (out || "(No approved knowledge yet.)") + extra;
}

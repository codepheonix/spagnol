/**
 * The Quality Control Director. Every piece is checked before the owner sees it. The checks here are
 * deterministic and use the approved business knowledge: a model never approves its own claims.
 * A failed critical check holds the piece back; it cannot reach approval or publication.
 * What cannot be measured by rule (hook strength, storytelling, visual quality, how natural the
 * Italian sounds) is listed as "for the owner to judge", never given an invented score.
 */
import { PROMISE } from "./beats";
import type { Facts } from "./knowledge";
import { AGENTS, OBJECTIVES, type AgentPlatform, type FormatId, type ObjectiveId } from "./agents";
import { REPEAT_AT, firstSentence, similarity, wordStems, type Fingerprint } from "./similarity";

export interface Check { name: string; level: "critical" | "advice"; ok: boolean | null; detail: string }
export interface QcInput { platform: AgentPlatform; format: FormatId; language: "it" | "en"; objective: ObjectiveId; subject: string;
  /** Every word the piece shows or says, in reading order. */ text: string; opening: string; cta: string; hashtags: string[]; posts?: string[];
  /** Text of the sources the writer was given: figures may come only from here or from the approved knowledge. */ sources: string }
export interface QcContext { facts: Facts; excluded: string[]; history: Fingerprint[]; rejected: Array<{ reason: string; text: string }> }

const PLACEHOLDER = /\[[^\]\n]{1,40}\]|\{[^}\n]{1,40}\}|<[^>\n]{1,40}>|\b(TODO|TBD|XXX|lorem ipsum|inserire qui|insert here)\b/i;
const GUARANTEE = /\b(garanti\w+|guarantee\w*|risultat[oi] (assicurat|cert)\w+|senza rischi|risk[- ]free|sicuramente aument\w+|raddoppi\w+ (le|i|il)|double your)\b/i;
/** Sentences that tell of a customer or a finished job. Allowed only when they name an approved project or reference. */
const CUSTOMER = /\b(un[oa']?\s*(nostr[oa]|mi[oa])\s+client\w+|(il|la|i|le)\s+(nostr[oaie]|mi[oaei]+)\s+client\w+|per un[oa']?\s*(nostr[oa]\s+)?client\w+|(abbiamo|ho)\s+(ri)?(fatto|realizzato|creato|sviluppato|costruito|progettato|lanciato|aiutato|seguito)\b[^.!?\n]{0,90}\b(di|per|a)\s+(un[oa']?|il|la|lo|l')\s*\p{L}+|caso (di )?studio|case study|testimonianz\w+|(one of )?(our|my) clients?\b|\ba client\b|we (built|rebuilt|helped|created|launched|designed)\b[^.!?\n]{0,90}\bfor (a|an|one)\b|testimonial)/iu;
const QUOTED = /[“"«][^”"»\n]{20,}[”"»]\s*[,—–-]\s*\p{Lu}\p{L}+/u;
const MONEY = /(?:€|eur\b|euro\b|\$|usd\b|chf\b|£|gbp\b)\s?(\d[\d.,']*)|(\d[\d.,']*)\s?(?:€|euro\b|eur\b|dollar[is]?\b|franchi\b|chf\b|usd\b|\$|£|sterline\b)/gi;
const FIGURE = /\d+(?:[.,]\d+)?\s?(?:%|per ?cento|percent)|\b\d+(?:[.,]\d+)?\s?(?:x|volte|times)\b|\b\d[\d.,]*\s?(?:milion[ie]|miliard[io]|million|billion|mila)\b/gi;
const BAIT = /\b(commenta (con|qui|sotto)|scrivi\s+["“«]?\w+["”»]?\s+nei commenti|metti (un )?like|tagga (un|qualcuno)|condividi se|sei d'accordo\s*\?\s*$|comment\s+["“]?\w+["”]?\s+(below|if)|like if|tag (a|someone)|agree\s*\?\s*$|repost if)\b/im;
const IT = new Set("il lo la gli le un una che di per con non è sono come più anche questo questa perché quando dove ogni tra nel nella dei delle del alla".split(" ")), EN = new Set("the and is are of to for with not this that when where every between from your you it in on as by an be can".split(" "));
const num = (s: string) => Number(s.replace(/['\s]/g, "").replace(/\.(?=\d{3}\b)/g, "").replace(",", "."));

export function detectLanguage(text: string): "it" | "en" | null {
  const w = text.toLowerCase().split(/[^\p{L}']+/u); let it = 0, en = 0;
  for (const x of w) { if (IT.has(x)) it++; if (EN.has(x)) en++; }
  return it + en < 4 ? null : it >= en * 1.3 ? "it" : en >= it * 1.3 ? "en" : null;
}
const sentences = (t: string) => t.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);

export function reviewPiece(p: QcInput, ctx: QcContext): { ok: boolean; checks: Check[] } {
  const checks: Check[] = [], agent = AGENTS[p.platform], add = (name: string, level: Check["level"], ok: boolean | null, detail: string) => checks.push({ name, level, ok, detail });
  const known = `${ctx.facts.text}\n${p.sources}`.toLowerCase();

  const ph = PLACEHOLDER.exec(p.text);
  add("Unresolved placeholders", "critical", !ph, ph ? `"${ph[0]}" was left in the text.` : "None.");

  // A figure the writer was given (a measured time in a source, say) is a fact, not a promise.
  const prom = sentences(p.text).find((s) => { const m = PROMISE.exec(s); return GUARANTEE.test(s) || (m !== null && !known.includes(m[0].toLowerCase())); });
  add("Unverified promises", "critical", !prom, prom ? `"${prom.slice(0, 140)}" promises a result, a time or a number.` : "None.");

  const told = sentences(p.text).filter((s) => CUSTOMER.test(s) || QUOTED.test(s)).filter((s) => !ctx.facts.names.some((n) => s.toLowerCase().includes(n.toLowerCase())));
  add("Invented customers", "critical", !told.length, told.length ? `"${told[0]!.slice(0, 140)}" tells of a customer or a job that is not among the approved projects and references.` : ctx.facts.names.length ? "Only approved projects are named." : "No customer or project is claimed.");

  const prices = [...p.text.matchAll(MONEY)].map((m) => num(m[1] ?? m[2] ?? "")).filter((n) => Number.isFinite(n)), badPrice = prices.find((n) => !ctx.facts.prices.some((x) => x.price === n));
  add("Prices", "critical", badPrice === undefined, badPrice !== undefined ? `${badPrice} is not in the approved price list.` : prices.length ? "Every price is in the approved price list." : "No price is stated.");

  const figs = [...p.text.matchAll(FIGURE)].map((m) => m[0]), badFig = figs.find((f) => !known.includes(f.toLowerCase().replace(/\s+/g, " ")) && !known.includes(f.toLowerCase().replace(/\s+/g, "")));
  add("Factual accuracy", "critical", !badFig, badFig ? `"${badFig}" is a figure with no source in the approved knowledge or the research given to the writer.` : figs.length ? "Every figure appears in the knowledge or the sources." : "No statistics are claimed. Statements of fact beyond that are for the owner to check.");

  const forb = ctx.facts.prohibited.find((c) => similarity(c, p.text) >= 0.35 || p.text.toLowerCase().includes(c.toLowerCase()));
  add("Prohibited claims", "critical", !forb, forb ? `The text comes close to a prohibited claim: "${forb}".` : "None.");

  const lang = detectLanguage(p.text);
  add("Language", "critical", lang === null || lang === p.language, lang && lang !== p.language ? `Written in ${lang === "it" ? "Italian" : "English"}, but ${p.language === "it" ? "Italian" : "English"} was asked for.` : `${p.language === "it" ? "Italian" : "English"}.`);

  const long = p.posts ? p.posts.findIndex((x) => x.length > agent.maxChars) : -1, total = p.posts ? 0 : p.text.length;
  const fits = long < 0 && total <= agent.maxChars + (p.format === "text_post" || p.format === "image_post" || p.format === "thread" ? 0 : 20_000);
  const tags = p.hashtags.length, tagOk = tags >= agent.hashtags[0] && tags <= agent.hashtags[1];
  add("Platform suitability", "critical", fits && (tagOk || FORMATS_TEXT_ONLY.has(p.format)), !fits ? (long >= 0 ? `Post ${long + 1} has ${p.posts![long]!.length} characters; the limit is ${agent.maxChars}.` : `${total} characters; the limit is ${agent.maxChars}.`) : !tagOk && !FORMATS_TEXT_ONLY.has(p.format) ? `${tags} hashtags; this platform takes ${agent.hashtags[0]} to ${agent.hashtags[1]}.` : "Length and hashtags fit the platform.");

  const bait = BAIT.exec(p.text);
  if (p.platform === "linkedin" || bait) add("Engagement bait", p.platform === "linkedin" ? "critical" : "advice", !bait, bait ? `"${bait[0]}" asks for a reaction instead of giving a reason for one.` : "None.");

  const ex = ctx.excluded.find((e) => { const k = wordStems(e), t = new Set(wordStems(`${p.subject} ${p.opening}`)); return k.length > 0 && k.every((w) => t.has(w)); });
  add("Excluded subjects", "critical", !ex, ex ? `The subject or the opening is about "${ex}", which the owner excluded.` : "None.");

  const rep = ctx.history.map((h) => ({ h, o: similarity(p.opening, h.opening), t: similarity(p.text, h.text) })).find((x) => x.o >= REPEAT_AT.opening || x.t >= REPEAT_AT.text);
  const rej = ctx.rejected.map((r) => ({ r, s: Math.max(similarity(p.opening, firstSentence(r.text)), similarity(p.text, r.text)) })).find((x) => x.s >= REPEAT_AT.text);
  add("Repetition", "critical", !rep && !rej, rej ? `Too close to a piece the owner rejected ("${rej.r.reason.slice(0, 90)}").` : rep ? `Too close to "${rep.h.label}" (${Math.round(Math.max(rep.o, rep.t) * 100)}% of the wording).` : `Compared with ${ctx.history.length} earlier pieces and ${ctx.rejected.length} rejected ones.`);

  const o = OBJECTIVES[p.objective], selling = /preventivo|quanto costa|prezz[oi]|estimate|quote|pricing|consulenza|consultation/i.test(p.text);
  if (p.objective === "leads" || p.objective === "local_leads") add("Objective", "advice", p.cta.trim().length > 0, p.cta.trim() ? `${o.label}: closes with "${p.cta.slice(0, 80)}".` : `${o.label}: there is no invitation to get in touch.`);
  else add("Objective", "advice", !selling, selling ? `${o.label}: this reads like a sales message, which this platform is not for.` : `${o.label}: no sales pitch.`);

  add("Professional " + (p.language === "it" ? "Italian" : "English"), "advice", null, "Not checked by rule. A second, different model can review the language when one is set in Models; otherwise it is for the owner to judge.");
  add("Hook, storytelling, visual quality", "advice", null, "For the owner to judge. No score is invented.");
  return { ok: checks.every((c) => c.level !== "critical" || c.ok !== false), checks };
}
/** Formats where hashtags are not part of the piece. */
const FORMATS_TEXT_ONLY = new Set<FormatId>(["thread", "article", "poll", "thumbnail", "story", "pdf_carousel"]);

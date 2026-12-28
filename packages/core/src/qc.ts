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
import { absolutePromise, PRIVACY_CLAIM } from "./education";

export interface Check { name: string; level: "critical" | "advice"; ok: boolean | null; detail: string }
export interface QcInput { platform: AgentPlatform; format: FormatId; language: "it" | "en"; objective: ObjectiveId; subject: string; /** Descriptions of the recordings this piece shows, when it shows any. */ recordings?: string;
  /** Every word the piece shows or says, in reading order. */ text: string; opening: string; cta: string; hashtags: string[]; posts?: string[];
  /** Text of the sources the writer was given: figures may come only from here or from the approved knowledge. */ sources: string;
  /** For carousels and documents: the title, and how many pages lie between the cover and the closing page. */ title?: string; bodyPages?: number }
export interface QcContext { facts: Facts; excluded: string[]; history: Fingerprint[]; rejected: Array<{ reason: string; text: string }> }

const PLACEHOLDER = /\[[^\]\n]{1,40}\]|\{[^}\n]{1,40}\}|<[^>\n]{1,40}>|\b(TODO|TBD|XXX|lorem ipsum|inserire qui|insert here)\b/i;
const GUARANTEE = /\b(garanti\w+|guarantee\w*|risultat[oi] (assicurat|cert)\w+|senza (?:costi o |alcun )?rischi\w*|risk[- ]free|no[- ]risk|sicuramente aument\w+|raddoppi\w+ (le|i|il)|double your)\b/i;
/** Promises without a number: round-the-clock service, never failing, no effort. */
const ABSOLUTE = /\b(24\s?\/\s?7|h24|24 ore su 24|around the clock|non sbagli\w* mai|mai più (errori|sbagli)|senza (alcun )?error[ei]|zero error[ei]|never (fails?|wrong|miss(es)?)|error[- ]free|always (right|works)|100\s?%)(?![\p{L}\d])/iu;
/** Something offered for nothing. Allowed only when the approved knowledge offers something free too. */
const FREE = /\b(gratis|gratuit[oaie]|gratuitamente|omaggio|non costa nulla|senza costi|a costo zero|at no cost|for free|free (trial|demo|audit|consultation|quote|call))\b/i, FREE_KNOWN = /\b(gratis|gratuit[oaie]|gratuitamente|free)\b/i;
/** "I tested…", "we installed…": the business says it did something. What it names must then be in its knowledge or in the writer's sources. */
const DID = /\b(ho|abbiamo|io ho|noi abbiamo)\s+(?:\p{L}+\s+){0,2}?(testato|provato|caricato|installato|usato|utilizzato|fatto girare|messo|costruito|configurato|misurato)\b|\b(i|we)(?:'ve| have)?\s+(?:just\s+|already\s+)?(tested|tried|ran|run|installed|used|built|loaded|measured|deployed|set up)\b/iu;
/** Update 010 §11. A demonstration told in the first person ("I asked it…", "my agent deleted…", "here is how I caught it"). Allowed only when the piece shows a recording of it. */
export const STAGED = /\b(i|we)\s+(?:just\s+|then\s+|simply\s+)?(asked|told|gave|typed|ran|opened|clicked|caught|watched|saw|found|lost|deleted|hacked|tricked|let|fed|pasted|sent)\b|\bmy\s+(?:own\s+|entire\s+|ai\s+|local\s+)*(agent|model|assistant|files?|data|folder|laptop|computer|pc|server|logs?|workspace)\b|\b(?:here(?:'|’)?s|this is)\s+(?:how\s+i|what\s+i|my)\b|\bwatch\s+(?:this|me|what happens)\b|\b(?:ho|abbiamo)\s+(?:appena\s+|poi\s+)?(chiesto|detto|dato|scritto|aperto|cliccato|visto|trovato|perso|cancellato|ingannato|lasciato|incollato|inviato)\b|\b(?:il|la|i|le|del|della|nel|nella)\s+mi[oaei]\s+(agente|modello|assistente|file|dati|cartella|computer|pc|server|log|portatile)\b|\becco\s+come\s+(?:ho|l(?:'|’)ho)\b|\bguarda\s*(?:cosa\s+succede|qui|!)|\b(?:i|we)\s+(?:now\s+|just\s+)?(?:open|try|type|ask|click|write|test|run|paste|send)\b|\b(?:provo|apro|scrivo|chiedo|clicco|incollo|invio|testo|lancio)\s+(?:a\s+|il\s+|la\s+|lo\s+|una?\s+|qui\b)|\b(?:ho|abbiamo)\s+(?:appena\s+)?(?:provato|testato)\s+a\b|\bcompare\s+la\s+mia\b|\bla\s+mia\s+(?:nota|lista)\b/iu;
/** Names inside a sentence: capitalised words not at its start, with the digits and words that belong to them ("Raspberry Pi 5"). */
const NAME = /(?<=[\p{Ll},;:)”"] )(\p{Lu}[\p{L}\d]*(?:[ -](?:\p{Lu}[\p{L}\d]*|\d+))*)/gu;
const COMMON = new Set(["ai", "ia", "pmi", "pdf", "crm", "pc", "cpu", "gpu", "ram", "llm", "gb", "it", "seo", "api", "sme", "smes", "italia", "italy", "europa", "europe", "italian", "english", "i"]);
const PRICING = /\b(si pag\w+ (in base|a consumo|al mese|all['’]uso)|in base all['’]uso|a consumo|pay[- ]as[- ]you[- ]go|pay per use|canone mensile|cost\w+ (meno|solo|appena|quanto)|costs? (less|only|as little)|a partire da|starting (at|from))\b/iu;
/** Sentences that tell of a customer or a finished job. Allowed only when they name an approved project or reference. */
const CUSTOMER = /\b(un[oa']?\s*(nostr[oa]|mi[oa])\s+client\w+|(il|la|i|le)\s+(nostr[oaie]|mi[oaei]+)\s+client\w+|per un[oa']?\s*(nostr[oa]\s+)?client\w+|(abbiamo|ho)\s+(ri)?(fatto|realizzato|creato|sviluppato|costruito|progettato|lanciato|aiutato|seguito)\b[^.!?\n]{0,90}\b(di|per|a)\s+(un[oa']?|il|la|lo|l')\s*\p{L}+|caso (di )?studio|case study|testimonianz\w+|(one of )?(our|my) clients?\b|\ba client\b|we (built|rebuilt|helped|created|launched|designed)\b[^.!?\n]{0,90}\bfor (a|an|one)\b|testimonial)/iu;
const QUOTED = /[“"«][^”"»\n]{20,}[”"»]\s*[,—–-]\s*\p{Lu}\p{L}+/u;
const MONEY = /(?:€|eur\b|euro\b|\$|usd\b|chf\b|£|gbp\b)\s?(\d[\d.,']*)|(\d[\d.,']*)\s?(?:€|euro\b|eur\b|dollar[is]?\b|franchi\b|chf\b|usd\b|\$|£|sterline\b)/gi;
const FIGURE = /\d+(?:[.,]\d+)?\s?(?:%|per ?cento|percent)|\b\d+(?:[.,]\d+)?\s?(?:x|volte|times)\b|\b\d[\d.,]*\s?(?:milion[ie]|miliard[io]|million|billion|mila)\b/gi;
const BAIT = /\b(commenta (con|qui|sotto)|scrivi\s+["“«]?\w+["”»]?\s+nei commenti|metti (un )?like|tagga (un|qualcuno)|condividi se|sei d'accordo\s*\?\s*$|comment\s+["“]?\w+["”]?\s+(below|if)|like if|tag (a|someone)|agree\s*\?\s*$|repost if)\b/im;
const IT = new Set("il lo la gli le un una che di per con non è sono come più anche questo questa perché quando dove ogni tra nel nella dei delle del alla".split(" ")), EN = new Set("the and is are of to for with not this that when where every between from your you it in on as by an be can".split(" "));
const num = (s: string) => Number(s.replace(/['\s]/g, "").replace(/\.(?=\d{3}\b)/g, "").replace(",", "."));

/** A result promised or told as a story: "saved 15 hours", "increases sales", "a real example of a company that…". */
const RESULT = /\b(ha(nno)? (risparmiato|aumentato|raddoppiato|guadagnato)|aument\w+ (le|il|i) (vendit\w+|fatturat\w+|client\w+|conversion\w+)|più vendite|(increase|boost|grow|raise)s?d? (your |their )?(sales|revenue|conversions?)|higher conversions?( rates?)?|saved? \d|real[- ]world (example|case|client|customer)|real (case|example|client|customer|benchmark\w*)s?|client[ei] real[ei]|esempi[oi] real[ei]|storia (vera|reale)|(questa|quest'|una?)\s?(pmi|azienda|impresa|negozio|ditta)\b[^.!?]{0,50}\bha\b|si ripag\w+|ripagarsi|pays? for itself|return on investment|\bROI\b)/i;
/** The first unbacked claim in a plan line, or null: a customer or job that is not an approved project, a guarantee, a promised figure, a told result. */
export function unbacked(text: string, facts?: Pick<Facts, "names" | "text">): string | null {
  const known = (facts?.text ?? "").toLowerCase();
  for (const s of sentences(text)) {
    const named = (facts?.names ?? []).some((n) => s.toLowerCase().includes(n.toLowerCase())), m = PROMISE.exec(s);
    if (GUARANTEE.test(s) || ABSOLUTE.test(s) || RESULT.test(s) || (m !== null && !known.includes(m[0].toLowerCase())) || ((CUSTOMER.test(s) || QUOTED.test(s)) && !named)) return s.slice(0, 120);
  }
  return null;
}

/** A plan's creative idea with its unbacked parts cut out, clause by clause. What is left still guides the writer. */
export function backedOnly(text: string, facts?: Pick<Facts, "names" | "text">): string {
  // Examples in brackets ("e.g. a dentist, a winery") are where a planner invents cases, and a name the business does not have ("a Raspberry Pi") becomes a fact in the writer's hands.
  const known = (facts?.text ?? "").toLowerCase(), strange = (c: string) => facts !== undefined && [...c.matchAll(NAME)].some((m) => m[1]!.length > 2 && !COMMON.has(m[1]!.toLowerCase()) && !known.includes(m[1]!.toLowerCase()));
  text = text.replace(/\s*\((?:e\.g\.|eg|ad es\.|per esempio|for example|such as|come)[^)]*\)/gi, "");
  const kept = text.split(/(?<=[.!?])\s+|[;:]\s+|,\s+|\s+[—–]\s+|\s+(?=(?:using|with|con|usando)\b)/).map((c) => c.trim()).filter((c) => c && !unbacked(c, facts) && !strange(c));
  return kept.join(", ").replace(/[,\s]+$/, "");
}

export function detectLanguage(text: string): "it" | "en" | null {
  const w = text.toLowerCase().split(/[^\p{L}']+/u); let it = 0, en = 0;
  for (const x of w) { if (IT.has(x)) it++; if (EN.has(x)) en++; }
  return it + en < 4 ? null : it >= en * 1.3 ? "it" : en >= it * 1.3 ? "en" : null;
}
export const AI_WORD = /\b(ai|a\.i\.|artificial intelligence|agents?|language model|llm|ia|intelligenza artificiale|agent[ei]|modello linguistico)\b/i;
/** "an AI designs your sofa", "built by our agent", "progettato dall'intelligenza artificiale": the maker is an AI. */
export const AI_MADE = /\b(ai|a\.i\.|artificial intelligence|agents?|ia|intelligenza artificiale|agent[ei])\b[^.!?\n]{0,32}\b(design|build|built|creat|generat|mak|made|draw|progett|costru|crea|gener|disegn|realizz)\w*|\b(design|buil[dt]|creat|generat|made|drawn|progett|costru|creat[oaie]|generat[oaie]|disegnat|realizzat)\w*\b[^.!?\n]{0,24}\b(by|with|da|dall[ae']?|con)\b[^.!?\n]{0,16}\b(ai|a\.i\.|artificial intelligence|agents?|ia|intelligenza artificiale|agent[ei])\b/i;
const sentences = (t: string) => t.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);

export function reviewPiece(p: QcInput, ctx: QcContext): { ok: boolean; checks: Check[] } {
  const checks: Check[] = [], agent = AGENTS[p.platform], add = (name: string, level: Check["level"], ok: boolean | null, detail: string) => checks.push({ name, level, ok, detail });
  const known = `${ctx.facts.text}\n${p.sources}`.toLowerCase();

  const ph = PLACEHOLDER.exec(p.text);
  add("Unresolved placeholders", "critical", !ph, ph ? `"${ph[0]}" was left in the text.` : "None.");

  // A figure the writer was given (a measured time in a source, say) is a fact, not a promise.
  const prom = sentences(p.text).find((s) => { const m = PROMISE.exec(s); return GUARANTEE.test(s) || ABSOLUTE.test(s) || RESULT.test(s) || (m !== null && !known.includes(m[0].toLowerCase())); });
  add("Unverified promises", "critical", !prom, prom ? `"${prom.slice(0, 140)}" promises a result, a time, a number or something absolute (always, never, round the clock).` : "None.");
  // A piece that shows a recording may not say an AI made what is seen, unless the recording's own description says so.
  const made = p.recordings && !AI_WORD.test(p.recordings) ? sentences(`${p.subject}. ${p.text}`).find((x) => AI_MADE.test(x)) : undefined;
  if (p.recordings) add("Who made what is shown", "critical", !made, made ? `"${made.slice(0, 140)}" says an AI or an agent made or designs what the recording shows. The recording's description does not say that.` : "The text does not credit an AI with what the recording shows.");

  // Promises nobody can keep ("no latency", "zero exposure", "guaranteed"), and saying that local AI settles the law.
  const abs = sentences(p.text).find((x) => absolutePromise(x));
  add("Absolute promises", "critical", !abs, abs ? `"${abs.slice(0, 140)}" promises something nobody can promise ("${absolutePromise(abs)}"). Say what is true and under which conditions.` : "No absolute promise.");
  const priv = sentences(p.text).find((x) => PRIVACY_CLAIM.test(x));
  add("Privacy and the law", "critical", !priv, priv ? `"${priv.slice(0, 160)}" says that where the AI runs settles a legal duty. It does not: the duties stay, whatever the tool.` : "No statement that a tool settles a legal duty.");

  const free = FREE.test(p.text) && !FREE_KNOWN.test(ctx.facts.text) ? FREE.exec(p.text)![0] : null;
  add("Approved offers", "critical", !free, free ? `"${free}" offers something for nothing, and no approved knowledge says the business does.` : "No offer beyond the approved knowledge.");

  const told = sentences(p.text).filter((s) => CUSTOMER.test(s) || QUOTED.test(s)).filter((s) => !ctx.facts.names.some((n) => s.toLowerCase().includes(n.toLowerCase())));
  add("Invented customers", "critical", !told.length, told.length ? `"${told[0]!.slice(0, 140)}" tells of a customer or a job that is not among the approved projects and references.` : ctx.facts.names.length ? "Only approved projects are named." : "No customer or project is claimed.");

  const prices = [...p.text.matchAll(MONEY)].map((m) => num(m[1] ?? m[2] ?? "")).filter((n) => Number.isFinite(n)), badPrice = prices.find((n) => !ctx.facts.prices.some((x) => x.price === n));
  // How a service is paid for is pricing too: "pay per use", "costs less than…", "from…". Allowed only once a price list is approved.
  const terms = ctx.facts.prices.length ? null : PRICING.exec(p.text);
  add("Prices", "critical", badPrice === undefined && !terms, terms ? `"${terms[0]}" says how the service is priced, and no price list is approved.` : badPrice !== undefined ? `${badPrice} is not in the approved price list.` : prices.length ? "Every price is in the approved price list." : "No price is stated.");

  const figs = [...p.text.matchAll(FIGURE)].map((m) => m[0]), badFig = figs.find((f) => !known.includes(f.toLowerCase().replace(/\s+/g, " ")) && !known.includes(f.toLowerCase().replace(/\s+/g, "")));
  add("Factual accuracy", "critical", !badFig, badFig ? `"${badFig}" is a figure with no source in the approved knowledge or the research given to the writer.` : figs.length ? "Every figure appears in the knowledge or the sources." : "No statistics are claimed. Statements of fact beyond that are for the owner to check.");

  // What the business says it did itself must name only things it really has: a small model put its own test on a device nobody used.
  const names = (t: string) => [...t.matchAll(NAME)].map((m) => m[1]!).filter((n) => n.length > 2 && !COMMON.has(n.toLowerCase()) && !known.includes(n.toLowerCase()));
  const did = sentences(p.text).map((s) => ({ s, n: DID.test(s) ? names(s) : [] })).find((x) => x.n.length);
  add("Claims about what we did", "critical", !did, did ? `"${did.s.slice(0, 120)}" says the business did something with "${did.n[0]}", which is in neither the approved knowledge nor the sources given to the writer.` : "No first-person claim names anything outside the knowledge and the sources.");
  // A story of something "I" did on screen is a demonstration. Without a recording of it, it did not happen: the piece is refused, not softened.
  const staged = p.recordings ? undefined : sentences(p.text).find((x) => STAGED.test(x));
  add("Demonstrations that happened", "critical", !staged, staged ? `"${staged.slice(0, 140)}" tells of something done on screen, and this piece shows no recording of it. A demonstration nobody filmed is not told as if it happened.` : p.recordings ? "What is told is what the recording shows." : "The text tells of no demonstration of its own.");
  const loose = [...new Set(names(p.text))].slice(0, 6);
  if (loose.length) add("Names to verify", "advice", null, `Named in the text but not in the approved knowledge or the sources: ${loose.join(", ")}. For the owner to check.`);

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

  const promised = p.title && p.bodyPages !== undefined ? titleCount(p.title) : null;
  if (p.title && p.bodyPages !== undefined) add("Title matches the pages", "critical", promised === null || promised === p.bodyPages, promised === null ? "The title promises no number of things." : promised === p.bodyPages ? `The title promises ${promised} and there are ${p.bodyPages} pages of them.` : `The title promises ${promised}, but there are ${p.bodyPages} pages between the cover and the closing page.`);
  const misfit = ctaMisfit(p.platform, p.format, p.cta);
  add("Call to action fits the format", "critical", !misfit, misfit ?? (p.cta.trim() ? "It asks for something this format and platform can do." : "No call to action."));

  const o = OBJECTIVES[p.objective], selling = /preventivo|quanto costa|prezz[oi]|estimate|quote|pricing|consulenza|consultation/i.test(p.text);
  if (p.objective === "leads" || p.objective === "local_leads") add("Objective", "advice", p.cta.trim().length > 0, p.cta.trim() ? `${o.label}: closes with "${p.cta.slice(0, 80)}".` : `${o.label}: there is no invitation to get in touch.`);
  else add("Objective", "advice", !selling, selling ? `${o.label}: this reads like a sales message, which this platform is not for.` : `${o.label}: no sales pitch.`);

  add("Professional " + (p.language === "it" ? "Italian" : "English"), "advice", null, "Not checked by rule. A second, different model can review the language when one is set in Models; otherwise it is for the owner to judge.");
  add("Hook, storytelling, visual quality", "advice", null, "For the owner to judge. No score is invented.");
  return { ok: checks.every((c) => c.level !== "critical" || c.ok !== false), checks };
}
const WORD_N: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10 };
/** The number of things a title promises ("5 things that…", "in otto passaggi"), or null when it promises none. A year or a price is not a count. */
export function titleCount(title: string): number | null {
  const m = /(?:^|\s)(\d{1,2})(?=\s+\p{L})/u.exec(title.replace(/[€$£]\s?\d+|\d+\s?(?:€|%|gb|mb|k\b)/gi, " "));
  if (m && +m[1]! >= 2 && +m[1]! <= 14) return +m[1]!;
  const w = title.toLowerCase().split(/[^\p{L}]+/u).find((x) => x in WORD_N);
  return w ? WORD_N[w]! : null;
}
const VIDEO = new Set<string>(["reel", "short", "video", "video_showcase", "video_experiment", "video_explainer", "video_faceless", "video_demo", "video_tutorial", "tiktok_video", "story"]);
/** A call to action that asks for something the format cannot do ("link in bio" on LinkedIn, "swipe" on a text post). Null when it fits. */
export function ctaMisfit(platform: string, format: string, cta: string): string | null {
  const c = cta.toLowerCase(); if (!c.trim()) return null;
  const video = VIDEO.has(format) || /video|reel|short/.test(format), pages = /carousel|pdf|document/.test(format);
  if (/link in bio|link in (the )?profile|link in profilo|link in bio/.test(c) && !["instagram", "tiktok"].includes(platform)) return `"Link in bio" means nothing on ${platform}: there is no bio link next to a post there.`;
  if (/\b(swipe|scorri|sfoglia)\b/.test(c) && !pages) return "It says to swipe, and this piece has no pages to swipe through.";
  if (/\b(watch (till|until|to) the end|guarda fino (alla|in) fine|rewatch|riguarda)\b/.test(c) && !video) return "It says to watch to the end, and this piece is not a video.";
  if (/\b(download (the|this) (pdf|guide|document)|scarica (il|la|questo|questa) (pdf|guida|documento))\b/.test(c) && !/pdf|document/.test(format)) return "It says to download a document, and this piece is not one.";
  if (/\b(swipe up|scorri verso l'alto)\b/.test(c)) return "“Swipe up” is no longer a way to open a link on any of these platforms.";
  if (/\b(click|tap|clicca|tocca) (the|il|sul) link (below|qui sotto|in descrizione|in the description)\b/.test(c) && ["instagram", "tiktok"].includes(platform)) return `A link in a ${platform} caption cannot be tapped: send people to the profile link instead.`;
  return null;
}
/** Formats where hashtags are not part of the piece. */
const FORMATS_TEXT_ONLY = new Set<FormatId>(["thread", "article", "poll", "thumbnail", "story", "pdf_carousel"]);

/**
 * AI Brain: knowledge, memory, quality control, diversity, leads, and one whole week from instruction to
 * review. The model is a stand-in that returns fixed answers, so this proves our handling of a plan and of
 * each piece, not the quality of any model's writing.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";

process.env.TOKEN_ENCRYPTION_KEY ??= randomBytes(32).toString("base64");
process.env.AUTH_SECRET ??= randomBytes(32).toString("base64");

vi.mock("./settings.js", async (orig) => ({ ...(await orig<typeof import("./settings.js")>()), getAiConfig: async () => ({ provider: "openai", apiKey: "test-key-not-real", baseUrl: "https://api.openai.com/v1", model: "stand-in" }) }));

const { prisma } = await import("@sm/db");
// The stand-in model has a price, so the monthly limit and the cost record are exercised without reading any real price list.
(await import("./routing.js")).usePriceList(new Map([["openai/stand-in", { input: 0.000001, output: 0.000002, source: "test list" }]]));
const sim = await import("./similarity.js");
const qc = await import("./qc.js");
const k = await import("./knowledge.js");
const camp = await import("./campaign.js");
const leads = await import("./leads.js");
const trends = await import("./trends.js");
const agents = await import("./agents.js");
const { recall } = await import("./memory.js");

let dbOk = false;
try { await prisma.$queryRaw`SELECT 1`; dbOk = true; } catch { dbOk = false; }
const run = Date.now().toString(36);
const NOFACTS = { names: [], prices: [], prohibited: [], contact: [], colours: [], text: "" };
const piece = (text: string, over: object = {}) => ({ platform: "linkedin" as const, format: "text_post" as const, language: "it" as const, objective: "leads" as const, subject: "automazione dei processi", text, opening: text.split(".")[0]!, cta: "Prenota una consulenza.", hashtags: ["#automazione"], sources: "", ...over });
const failed = (r: { checks: Array<{ name: string; ok: boolean | null; level: string }> }) => r.checks.filter((c) => c.ok === false && c.level === "critical").map((c) => c.name);

describe("quality control director", () => {
  const ctx = { facts: NOFACTS, excluded: ["siti vecchi"], history: [], rejected: [] };
  const good = "Molte piccole aziende copiano ancora a mano gli ordini dal gestionale al foglio di calcolo. È un lavoro che un programma può fare da solo, e che libera una persona per i clienti. Si comincia da un solo processo.";
  it("passes honest writing and says what it cannot judge", () => {
    const r = qc.reviewPiece(piece(good), ctx);
    expect(r.ok).toBe(true); expect(failed(r)).toEqual([]);
    expect(r.checks.filter((c) => c.ok === null).map((c) => c.name)).toEqual(["Professional Italian", "Hook, storytelling, visual quality"]); // never an invented score
  });
  it("holds back invented customers, unless the project is an approved one", () => {
    for (const s of ["Abbiamo rifatto il sito di un fioraio e ora vende online.", "Un nostro cliente ha dimezzato i tempi.", "We rebuilt the shop for a local bakery.", "“Lavoro eccellente, lo consiglio a tutti” — Marco, titolare"]) expect(failed(qc.reviewPiece(piece(`${good} ${s}`), ctx)), s).toContain("Invented customers");
    const known = { ...ctx, facts: { ...NOFACTS, names: ["MrBottle"] } };
    expect(failed(qc.reviewPiece(piece(`${good} Abbiamo realizzato il negozio online di MrBottle, per un produttore di candele.`), known))).not.toContain("Invented customers");
  });
  it("holds back promises, prices outside the approved list, unsourced figures, placeholders and the wrong language", () => {
    expect(failed(qc.reviewPiece(piece(`${good} In 24 ore il tuo sito è online.`), ctx))).toContain("Unverified promises");
    expect(failed(qc.reviewPiece(piece(`${good} Risultati garantiti.`), ctx))).toContain("Unverified promises");
    expect(failed(qc.reviewPiece(piece(`${good} Un sito parte da 900 euro.`), ctx))).toEqual(expect.arrayContaining(["Prices"]));
    expect(failed(qc.reviewPiece(piece(`${good} Un sito parte da 900 euro.`), { ...ctx, facts: { ...NOFACTS, prices: [{ title: "Sito vetrina", price: 900, currency: "EUR", unit: "" }], text: "900 euro" } }))).toEqual([]);
    expect(failed(qc.reviewPiece(piece(`${good} Il 73% delle aziende lo fa già.`), ctx))).toContain("Factual accuracy");
    expect(failed(qc.reviewPiece(piece(`${good} Il 73% delle aziende lo fa già.`, { sources: "Rapporto: il 73% delle aziende usa già l'automazione" }), ctx))).not.toContain("Factual accuracy");
    expect(failed(qc.reviewPiece(piece(`${good} Scrivici a [email].`), ctx))).toContain("Unresolved placeholders");
    expect(failed(qc.reviewPiece(piece("Many small companies still copy orders by hand from one system to another. It is work that a program can do, and it frees a person for the customers."), ctx))).toContain("Language");
  });
  it("applies each platform's own rules", () => {
    expect(failed(qc.reviewPiece(piece(`${good} Commenta con SÌ se sei d'accordo.`), ctx))).toContain("Engagement bait");
    expect(failed(qc.reviewPiece(piece(good, { hashtags: ["#a1", "#b2", "#c3", "#d4", "#e5"] }), ctx))).toContain("Platform suitability");
    const long = "x".repeat(281);
    expect(failed(qc.reviewPiece(piece(`${good}`, { platform: "x", format: "thread", objective: "authority", posts: ["ok", long], hashtags: [] }), ctx))).toContain("Platform suitability");
    expect(failed(qc.reviewPiece(piece(`I siti vecchi fanno perdere clienti. ${good}`, { subject: "perché i siti vecchi perdono clienti" }), ctx))).toContain("Excluded subjects");
    const sales = qc.reviewPiece(piece(`${good} Richiedi un preventivo.`, { platform: "instagram", format: "carousel", objective: "followers", hashtags: ["#a1", "#b2", "#c3"] }), ctx);
    expect(sales.checks.find((c) => c.name === "Objective")).toMatchObject({ ok: false, level: "advice" }); // advice, not a block
  });
  it("remembers a rejection: the same wording does not come back", () => {
    const r = qc.reviewPiece(piece(good), { ...ctx, rejected: [{ reason: "Generic: sounds like every other agency", text: good }] });
    expect(failed(r)).toContain("Repetition"); expect(r.checks.find((c) => c.name === "Repetition")!.detail).toMatch(/Generic/);
  });
});

describe("diversity", () => {
  const fp = (id: string, o: Partial<import("./similarity.js").Fingerprint>) => ({ id, label: id, platform: "linkedin", format: "text_post", pillar: null, subject: "", opening: "", cta: "", caption: "", scenes: [], footage: [], text: "", ...o });
  it("measures wording, and says so", () => {
    expect(sim.similarity("Il tuo sito perde clienti ogni giorno", "Il tuo sito sta perdendo clienti ogni giorno")).toBeGreaterThan(0.6);
    expect(sim.similarity("Come funziona un agente AI", "Quanta memoria serve per un modello locale")).toBeLessThan(0.2);
    expect(sim.diversityReport([], []).method).toMatch(/does not measure meaning/);
  });
  it("finds repeated openings, subjects, scene sequences and footage, inside a week and against earlier work", () => {
    const a = fp("a", { opening: "Un sito vecchio ti perde clienti ogni giorno", subject: "old websites lose customers", scenes: ["hook_search", "slow_site", "footage_laptop"], footage: ["c1"], pillar: "Web design", cta: "Scrivici" });
    const b = fp("b", { opening: "Un sito vecchio ti perde clienti ogni giorno senza saperlo", subject: "why old websites lose customers", scenes: ["hook_search", "slow_site", "footage_laptop"], footage: ["c1"], pillar: "Web design", cta: "Scrivici!" });
    const c = fp("c", { opening: "Ho fatto girare un modello AI senza scheda grafica", subject: "running a local language model on a small computer", scenes: ["hook_kinetic", "footage", "diagram"], footage: ["c2"], pillar: "Local large language models", cta: "Seguimi" });
    const r = sim.diversityReport([a, b, c], [fp("old", { opening: "Ho fatto girare un modello AI senza scheda grafica" })]);
    expect(r.ok).toBe(false);
    expect(r.repeats.filter((x) => x.a === "a" && x.b === "b").map((x) => x.aspect).sort()).toEqual(["call to action", "content pillar", "identical footage", "opening", "scene sequence", "subject"]);
    expect(r.repeats.find((x) => x.a === "c")).toMatchObject({ b: "old (earlier)", aspect: "opening" });
    expect(sim.diversityReport([a, c], []).ok).toBe(true);
  });
});

describe("reading a model's answer", () => {
  it("cuts running text that is a little long at its last whole sentence, and refuses one long sentence", () => {
    const long = `${"Una frase di prova che riempie lo spazio. ".repeat(11)}Fine`;
    const page = (text: string) => camp.CONTENT.carousel.safeParse({ title: "t", cover: { heading: "c", sub: "" }, pages: [1, 2, 3].map(() => ({ heading: "h", text, visual: "none", items: [] })), closing: { heading: "f", text: "", action: "a" }, caption: "c", hashtags: [] });
    const cut = page(long); expect(cut.success).toBe(true);
    expect((cut.data as { pages: Array<{ text: string }> }).pages[0]!.text).toMatch(/spazio\.$/); expect((cut.data as { pages: Array<{ text: string }> }).pages[0]!.text.length).toBeLessThanOrEqual(420);
    expect(page("parola ".repeat(90)).success).toBe(false);
  });
  it("keeps an answer whose text has real line breaks inside it, as a small model wrote in a real run", () => {
    const raw = '{"hook":"Quanto tempo perdi?","body":"Primo paragrafo.\n\nSecondo paragrafo con \\"virgolette\\".","cta":"Scrivimi."}';
    expect(() => JSON.parse(raw)).toThrow();
    expect(JSON.parse(camp.mendJson(raw))).toEqual({ hook: "Quanto tempo perdi?", body: 'Primo paragrafo.\n\nSecondo paragrafo con "virgolette".', cta: "Scrivimi." });
    expect(camp.mendJson('{"a":1,\n"b":"x"}')).toBe('{"a":1,\n"b":"x"}'); // a break between fields is left alone
  });
});

describe("promises without a number, and offers nobody approved", () => {
  const ctx = { facts: { names: [], prices: [], prohibited: [], contact: [], colours: [], text: "Siti web e configuratori 3D." }, excluded: [], history: [], rejected: [] };
  const piece = (text: string) => qc.reviewPiece({ platform: "instagram", format: "carousel", language: "it", objective: "followers", subject: "s", sources: "", text, opening: text, cta: "", hashtags: ["#a", "#b", "#c"] }, ctx);
  const failed = (text: string) => piece(text).checks.filter((c) => c.ok === false).map((c) => c.name);
  it("holds round-the-clock and never-wrong claims, which a small model wrote in a real run", () => {
    expect(failed("Il ristorante che risponde alle recensioni 24/7 mentre tu cucini.")).toContain("Unverified promises");
    expect(failed("La sarta che non sbaglia mai taglia grazie al programma.")).toContain("Unverified promises");
    expect(failed("Un programma ordina le richieste in arrivo e una persona le controlla.")).not.toContain("Unverified promises");
    expect(failed("Scrivici per parlarne, senza costi o rischi iniziali.")).toContain("Unverified promises");
  });
  it("holds a first-person claim that names something the business does not have", () => {
    const src = "screen recording: the language model Ministral 3 8B answering on a computer with 2 processor cores";
    const said = (text: string) => qc.reviewPiece({ platform: "tiktok", format: "video_experiment", language: "it", objective: "discovery", subject: "s", sources: src, text, opening: text, cta: "", hashtags: ["#a", "#b", "#c"] }, ctx).checks;
    // From the real run: the test was on an ordinary computer, and the model wrote "Raspberry Pi".
    expect(said("Ho testato Ministral 3 8B su una Raspberry Pi con solo due processori.").find((c) => c.name === "Claims about what we did")).toMatchObject({ ok: false, detail: expect.stringContaining("Raspberry Pi") });
    expect(said("Ho testato Ministral 3 8B su un computer con due processori.").find((c) => c.name === "Claims about what we did")).toMatchObject({ ok: true });
    // Outside a first-person claim a name is only listed for the owner, never a reason to hold the piece.
    const listed = said("Molti usano Excel per questo lavoro, e funziona fino a un certo punto.");
    expect(listed.find((c) => c.name === "Claims about what we did")).toMatchObject({ ok: true }); expect(listed.find((c) => c.name === "Names to verify")).toMatchObject({ ok: null, detail: expect.stringContaining("Excel") });
    // A new line that starts with a capital letter is a new sentence or a label, not a name.
    expect(said("Tre cose da fare\nPartiamo dalle scadenze\nCerca lo strumento giusto").find((c) => c.name === "Names to verify")).toBeUndefined();
  });
  it("holds talk of how the service is paid for, and of paying for itself, while no price list is approved", () => {
    expect(failed("Gli strumenti si pagano in base all'uso, come una licenza.")).toContain("Prices");
    expect(failed("Questo computer costava meno di un caffè.")).toContain("Prices");
    expect(failed("Il sistema inizia a ripagarsi dopo poco tempo.")).toContain("Unverified promises");
    expect(failed("Un configuratore mostra il prodotto prima dell'acquisto.")).toEqual([]);
  });
  it("holds a free offer unless the approved knowledge offers something free", () => {
    expect(failed("Provala gratis e scopri come funziona il programma.")).toContain("Approved offers");
    expect(qc.reviewPiece({ platform: "instagram", format: "carousel", language: "it", objective: "followers", subject: "s", sources: "", text: "Prova gratis il nostro calcolatore per capire i costi.", opening: "", cta: "", hashtags: ["#a", "#b", "#c"] }, { ...ctx, facts: { ...ctx.facts, text: "Il calcolatore è gratuito." } }).checks.find((c) => c.name === "Approved offers")).toMatchObject({ ok: true });
  });
});

describe("plans, formats and shapes", () => {
  const A = camp.autopilotSchema.parse({ slots: [{ platform: "tiktok" }, { platform: "linkedin", format: "text_post" }], pillars: ["AI agents", "Web design", "Productivity"], excluded: ["old websites"] });
  const clips = [{ id: "c1", shows: "terminal recording of a local model answering", wide: true }, { id: "c2", shows: "our calculator page", wide: true }];
  const slots: import("./campaign.js").SlotPlan[] = [{ formats: ["video_experiment", "video_explainer"], note: null, pillars: ["AI agents", "Web design"], clips: ["c1"], sources: [2] }, { formats: ["text_post"], note: null, pillars: ["Productivity"], clips: [], sources: [] }];
  const P = (over: object[] = [{}, {}]) => ({ items: [{ format: "video_experiment", pillar: "AI agents", subject: "running a language model on a small office computer", why: "w", audience: "a", angle: "g", source: 2, ...over[0] }, { format: "text_post", pillar: "Productivity", subject: "automating the copy of orders between two systems", why: "w", audience: "a", angle: "g", source: 2, ...over[1] }] });
  it("accepts a varied week, keeps each piece inside its slot, and refuses repeats, excluded subjects and unbacked stories", () => {
    const ok = camp.checkPlan(P(), A, slots);
    expect(ok.map((i) => i.clips)).toEqual([["c1"], []]); // recordings come from the slot, not from the answer
    expect(ok.map((i) => i.source)).toEqual([2, 0]); // a source outside the slot is dropped
    expect(() => camp.checkPlan(P([{}, { pillar: "AI agents" }]), A, slots)).toThrow(/not one of this slot's pillars/);
    expect(() => camp.checkPlan(P([{}, { subject: "running a language model on a small office computer today" }]), A, slots)).toThrow(/same subject/);
    expect(() => camp.checkPlan(P([{}, { subject: "why old websites lose customers" }]), A, slots)).toThrow(/excluded/);
    expect(() => camp.checkPlan(P([{}, {}]), A, [{ ...slots[0]!, clips: [] }, slots[1]!])).toThrow(/needs at least 1 recording/);
    expect(() => camp.checkPlan(P([{}, { format: "carousel" }]), A, slots)).toThrow(/not possible for this slot/);
    expect(() => camp.checkPlan({ items: [P().items[0]] }, A, slots)).toThrow(/2 slots/);
    // What a small model really planned in a rehearsal: a saving nobody measured, and a "real example" that does not exist.
    expect(() => camp.checkPlan(P([{}, { subject: "Questa PMI ha risparmiato 15 ore/settimana con l'AI" }]), A, slots)).toThrow(/cannot back/);
    // In the creative idea the unbacked part is cut and the rest still guides the writer; nobody is asked to plan again for it.
    const cut = camp.checkPlan(P([{ angle: "Show the configurator in action with a slow scroll through real client customization moments." }, { angle: "Explain the trade-offs in simple terms with real-world examples, using diagrams." }]), A, slots);
    expect(cut.map((i) => i.angle)).toEqual(["Show the configurator in action", "Explain the trade-offs in simple terms, using diagrams."]);
    expect(camp.checkPlan(P([{}, { why: "It matters now. It will increase sales by 30%." }]), A, slots)[1]!.why).toBe("It matters now.");
    // With the workspace's knowledge at hand, bracketed examples and names the business does not have are cut too.
    const F = { names: [], text: "Test on a small computer with the model Ministral 3 8B." };
    expect(qc.backedOnly("The recording runs with a voiceover (e.g., email sorting for dentists), then cuts to the Raspberry Pi logo, ending on the measured speed.", F)).toBe("The recording runs, with a voiceover, ending on the measured speed.");
  });
  it("gives every slot its own pillars, recordings and research, so pieces cannot share them", () => {
    const W = camp.autopilotSchema.parse({ pillars: ["AI agents", "web design", "local LLMs", "business automation", "software demonstrations", "technical experiments", "productivity", "design trends"], slots: [
      { platform: "instagram", format: "video_showcase", about: "A reel that shows our web design work" }, { platform: "tiktok", format: "video_experiment", about: "A technical experiment with a local model" },
      { platform: "linkedin", format: "text_post", about: "A post about business automation" }, { platform: "youtube", format: "video_demo", about: "A software demonstration of the calculator" }] });
    const lib = [{ id: "t", shows: "screen recording of an experiment: a local language model answering", wide: false }, { id: "k", shows: "screen recording of our calculator: a software demonstration", wide: true }, { id: "w1", shows: "our web design service page scrolling", wide: true }, { id: "w2", shows: "a website we designed, the home page", wide: true }];
    const plan = camp.allot(W, lib, [{ subject: "business automation" }, { subject: "local LLMs" }, { subject: null }]);
    expect(plan.map((s) => s.clips)).toEqual([expect.arrayContaining(["w1", "w2"]), ["t"], [], ["k"]]); // no recording in two pieces
    expect(plan.map((s) => s.pillars[0])).toEqual(["web design", "technical experiments", "business automation", "software demonstrations"]); // the best fit leads
    expect(plan[2]!.sources).toEqual([1]); expect(plan.every((s) => s.pillars.length === 4)).toBe(true);
    // Two pieces that choose the same pillar: the second moves to the free pillar nearest to its subject.
    const twice = camp.checkPlan({ items: [{ format: "text_post", pillar: "AI agents", subject: "what an agent does all day", why: "w", audience: "a", angle: "g", source: 0 }, { format: "text_post", pillar: "AI agents", subject: "three design trends for shop pages", why: "w", audience: "a", angle: "g", source: 0 }] },
      camp.autopilotSchema.parse({ pillars: ["AI agents", "design trends", "productivity"], slots: [{ platform: "linkedin" }, { platform: "linkedin" }] }), [0, 1].map(() => ({ formats: ["text_post"], note: null, pillars: ["AI agents", "design trends"], clips: [], sources: [] })) as import("./campaign.js").SlotPlan[]);
    expect(twice.map((i) => i.pillar)).toEqual(["AI agents", "design trends"]);
    // A pillar used last week moves to the back of the rotation when nothing else decides.
    expect(camp.allot(camp.autopilotSchema.parse({ pillars: ["one", "two"], slots: [{ platform: "x" }] }), [], [], ["one"])[0]!.pillars).toEqual(["two", "one"]);
    // A before-and-after video is refused its format when the library has no labelled pair, and the slot says why.
    const swapped = camp.allot(camp.autopilotSchema.parse({ pillars: ["a1"], slots: [{ platform: "instagram", format: "video_transformation" }] }), lib, [])[0]!;
    expect(swapped).toMatchObject({ formats: ["video_showcase"], note: expect.stringMatching(/Before:/) }); expect(swapped.clips).toHaveLength(2); // still a video, with real recordings
  });
  it("offers a transformation video only when the library has a before and an after, and says so otherwise", () => {
    const no = camp.formatsFor("instagram", clips, "video_transformation");
    expect(no.formats).not.toContain("video_transformation"); expect(no.note).toMatch(/no recordings whose description starts with "Before:" and "After:"/);
    // An ordinary sentence with "prima" or "after" in it is not a before-and-after pair.
    expect(camp.formatsFor("instagram", [{ id: "x", shows: "the page says: componilo prima di comprarlo", wide: true }, { id: "y", shows: "the first word arrives after 21 seconds", wide: false }], "video_transformation").formats).not.toContain("video_transformation");
    expect(camp.formatsFor("instagram", [...clips, { id: "b", shows: "before: the old home page", wide: true }, { id: "a", shows: "after: the new home page", wide: true }], "video_transformation")).toEqual({ formats: ["video_transformation"], note: null });
    expect(camp.formatsFor("tiktok", [], undefined).formats).toEqual(["video_faceless", "video_explainer", "video_technical"]); // nothing that needs a recording: stock footage, words and diagrams
  });
  it("holds a model to the scenes of each kind of video and to the recordings given to that piece", () => {
    const brief = { subject: "s", why: "", audience: "", angle: "", clips: ["c1"], source: null };
    const s = camp.contentShape("video_experiment", brief, clips).schema as { properties: { hook: { properties: { beat: { enum: string[] } } }; body: { prefixItems: Array<{ anyOf: Array<{ properties: { beat: { enum: string[] }; clip?: { enum: string[] } } }> }>; minItems: number } } };
    expect(s.properties.hook.properties.beat.enum).toEqual(["hook_kinetic"]); expect(s.properties.body.minItems).toBe(4);
    const at = (i: number) => s.properties.body.prefixItems[i]!.anyOf.map((x) => x.properties.beat.enum[0]);
    expect(at(1)).toEqual(["footage", "footage_laptop"]); expect(at(0)).toContain("kinetic"); // the recording is the proof, in the middle
    expect(s.properties.body.prefixItems[1]!.anyOf[0]!.properties.clip!.enum).toEqual(["c1"]); // only this piece's own recording
    const ex = camp.contentShape("video_explainer", { ...brief, clips: [] }, clips).schema as typeof s;
    expect(ex.properties.body.prefixItems.flatMap((p) => p.anyOf.map((x) => x.properties.beat.enum[0]))).not.toContain("footage");
    const car = camp.contentShape("pdf_carousel", { ...brief, pages: 8 }, []).schema as { properties: { pages: { minItems: number; maxItems: number } } };
    expect([car.properties.pages.minItems, car.properties.pages.maxItems]).toEqual([6, 6]); // cover + 6 + closing = 8
  });
  it("reads every word of a piece, whatever its format", () => {
    const thread = camp.pieceOf("thread", { posts: ["Primo punto.", "Secondo punto."] });
    expect(thread).toMatchObject({ opening: "Primo punto.", posts: ["Primo punto.", "Secondo punto."] });
    const car = camp.CONTENT.carousel.parse({ title: "t", cover: { heading: "Otto usi **pratici**", sub: "" }, pages: [1, 2, 3].map((n) => ({ heading: `Pagina ${n}`, text: "Testo.", visual: "steps", items: ["uno", "due"] })), closing: { heading: "Fine", text: "", action: "Salva il post" }, caption: "c", hashtags: ["#uno #due", "#uno"] });
    expect(car.cover.heading).toBe("Otto usi pratici"); expect(car.hashtags).toEqual(["#uno", "#due"]);
    expect(camp.pieceOf("carousel", car)).toMatchObject({ opening: "Otto usi pratici", cta: "Salva il post", scenes: ["steps", "steps", "steps"] });
    const d = camp.designPayload({ name: "Studio", websiteUrl: "https://www.example.it/it/", color: null }, { format: "carousel", platform: "instagram", language: "it" }, car, { colours: ["#112233"] });
    expect(d).toMatchObject({ size: [1080, 1350], theme: "ink", pdf: false, brand: { name: "Studio", site: "example.it", accent: "#112233" } }); expect(d.slides).toHaveLength(5);
  });
});

describe("leads and research", () => {
  it("recognises the owner's examples of commercial intent, and leaves small talk alone", () => {
    expect(["Quanto costa?", "Posso avere un preventivo?", "What are your prices?", "Do you build mobile applications?", "Can you automate my business?", "Possiamo fissare una chiamata?"].map(leads.classifyIntent)).toEqual(["pricing", "quotation", "pricing", "service", "service", "consultation"]);
    for (const s of ["Bel post, complimenti!", "Grazie mille", "Interesting read"]) expect(leads.classifyIntent(s), s).toBeNull();
  });
  it("reads feeds as titles, links and dates only", () => {
    const rss = `<rss><channel><item><title><![CDATA[New model runs on a laptop]]></title><link>https://example.com/a</link><pubDate>Mon, 21 Dec 2026 10:00:00 GMT</pubDate><description>&lt;p&gt;Short &amp; clear&lt;/p&gt;</description></item><item><title>No link</title></item></channel></rss>`;
    const atom = `<feed><entry><title>Atom entry</title><link href="https://example.com/b"/><updated>2026-12-20T08:00:00Z</updated><summary>Sum</summary></entry></feed>`;
    expect(trends.parseFeed(rss)).toEqual([{ url: "https://example.com/a", title: "New model runs on a laptop", summary: "Short & clear", publishedAt: new Date("2026-12-21T10:00:00Z"), engagement: null, platform: "web" }]);
    expect(trends.parseFeed(atom)[0]).toMatchObject({ url: "https://example.com/b", title: "Atom entry", engagement: null });
    expect(trends.feedSchema.safeParse({ name: "x1", url: "http://insecure.example/feed" }).success).toBe(false);
  });
  it("turns a website page into a draft with a guessed kind, never an approved fact", () => {
    const html = `<html><head><title>Siti web | Studio</title><meta name="description" content="Siti chiari e veloci."></head><body><nav>Menu</nav><main><h1>Siti web ed <em>e-commerce</em></h1><p>Progetto e realizzo siti aziendali.</p></main><footer>P.IVA</footer></body></html>`;
    expect(k.pageFacts("https://example.it/it/servizi/siti-web/", html)).toEqual({ category: "service", title: "Siti web ed e-commerce", body: "Siti chiari e veloci.\nProgetto e realizzo siti aziendali." }); // the page's own title is not repeated in the text
    expect(k.pageFacts("https://example.it/it/servizi/siti-web/", html.replace("<p>", "<p>Studio — Studio — Studio — Studio ")).body).toBe("Siti chiari e veloci.\nStudio Progetto e realizzo siti aziendali."); // a scrolling band counts once
    // A home page keeps its headings only: demo widgets and sample data on it are not facts about the business.
    expect(k.pageFacts("https://example.it/it/", html.replace("</main>", "<h2>Cosa faccio</h2><div>Fornitore Rossi srl € 1.240</div></main>")).body).toBe("Siti chiari e veloci.\nCosa faccio");
    expect(k.pageFacts("https://example.it/it/", html).category).toBe("positioning");
    expect(k.pageFacts("https://example.it/it/blog/post/", html).category).toBeNull();
  });
});

describe.skipIf(!dbOk)("a week from one instruction", () => {
  let owner = "", other = "", brandId = "", asked: Array<{ system: string; user: string }> = [];
  const TEXT = { hook: "Copiare gli ordini a mano costa più di quanto sembra.", body: "In molte piccole aziende una persona passa parte della giornata a copiare dati da un programma all'altro. È un lavoro ripetitivo, e gli errori si scoprono tardi.\n\nUn collegamento tra i due programmi fa lo stesso passaggio da solo, sempre nello stesso modo. La persona torna a occuparsi dei clienti.", cta: "Prenota una consulenza.", hashtags: ["#automazione", "#pmi"] };
  const THREAD = { posts: ["A local model keeps company data inside the company. That is the whole argument, and it is enough for many firms.", "What you need: a machine with enough memory for the model file, and patience on a processor without a graphics card.", "What you give up: speed. A small model on two cores writes a few words per second.", "What you gain: no per-request bill and no document leaving the building.", "Start with one narrow task. Measure it. Then decide what hardware it deserves."] };
  const CAROUSEL = { title: "AI in azienda", cover: { heading: "Sei lavori che l'AI può alleggerire", sub: "Per chi dirige una piccola impresa" }, pages: ["Rispondere alle domande ricorrenti", "Riassumere documenti lunghi", "Preparare bozze di preventivo", "Ordinare le richieste in arrivo", "Cercare nei documenti interni", "Controllare dati ripetitivi"].map((h) => ({ heading: h, text: "Una persona controlla sempre il risultato.", visual: "flow", items: ["Arriva il lavoro", "L'AI prepara", "Una persona approva"] })), closing: { heading: "Un lavoro alla volta", text: "Si parte dal più ripetitivo.", action: "Salva il post" }, caption: "Sei lavori ripetitivi da cui cominciare.", hashtags: ["#ai", "#pmi", "#automazione"] };
  const VIDEO = { title: "Agente o chatbot?", voice: "im_nicola", mood: "uplift", hook: { beat: "hook_kinetic", say: "Un agente non è un chatbot." }, body: [{ beat: "kinetic", say: "Un chatbot risponde a una domanda e si ferma lì.", labels: ["Chatbot", "risponde"] }, { beat: "diagram", say: "Un agente riceve un obiettivo e sceglie i passi da fare.", labels: ["Obiettivo", "Passi", "Controllo"] }, { beat: "kinetic", say: "Per questo serve qualcuno che controlli cosa ha fatto.", labels: ["Serve", "un controllo"] }, { beat: "kinetic", say: "La differenza sta in chi decide il prossimo passo.", labels: ["Chi decide?"] }], end: { say: "Seguimi per il prossimo esperimento.", line: "Un concetto alla volta", button: "Seguimi" }, caption: "Agente o chatbot: la differenza in pochi secondi.", hashtags: ["#ai", "#agenti"] };
  const PLAN = { items: [{ format: "text_post", pillar: "Business automation", subject: "copying orders by hand between two business programs", why: "It costs hours every week.", audience: "Owners of small Italian companies", angle: "One concrete process, no hype.", source: 0, clips: [] }, { format: "thread", pillar: "Local large language models", subject: "what running a language model inside the company really requires", why: "Privacy.", audience: "Developers", angle: "Trade-offs, plainly.", source: 0, clips: [] }, { format: "carousel", pillar: "Artificial intelligence", subject: "six repetitive office jobs that software can lighten", why: "Where to start.", audience: "SME owners", angle: "One job per page.", source: 0, clips: [] }, { format: "video_explainer", pillar: "AI agents", subject: "the difference between an agent and a chatbot explained simply", why: "Confusion.", audience: "Curious people", angle: "Who decides the next step.", source: 0, clips: [] }] };
  // The stand-in director answers inside each slot's own pillars, as the request tells it to.
  const answer = (system: string, user = "") => JSON.stringify(/marketing director/.test(system) ? { items: PLAN.items.map((it, i) => ({ ...it, pillar: [...user.matchAll(/Pillars: "([^"]+)"/g)][i]?.[1] ?? it.pillar })) } : /Format: Written post/.test(system) ? TEXT : /Format: Thread/.test(system) ? THREAD : /Format: Swipeable/.test(system) ? CAROUSEL : VIDEO);
  const serve = () => vi.stubGlobal("fetch", vi.fn(async (_u: unknown, init: { body: string }) => { const b = JSON.parse(init.body) as { messages: Array<{ role: string; content: string }> }; const system = b.messages.find((m) => m.role === "system")!.content, user = b.messages.find((m) => m.role === "user")!.content; asked.push({ system, user }); return new Response(JSON.stringify({ choices: [{ message: { content: answer(system, user) } }] }), { status: 200, headers: { "content-type": "application/json" } }); }));
  const SETTINGS = { mode: "approval", maxSpendUsd: 5, providers: ["openai"], languages: ["it"], pillars: ["Business automation", "Local large language models", "Artificial intelligence", "AI agents", "Web design"], excluded: ["old websites"], slots: [{ platform: "linkedin", format: "text_post" }, { platform: "x", format: "thread", language: "en" }, { platform: "instagram", format: "carousel" }, { platform: "tiktok", format: "video_explainer" }] };
  const runAll = async (id: string) => { for (let i = 0; i < 4; i++) await camp.campaignRunJob(id); };

  beforeAll(async () => {
    owner = (await prisma.user.create({ data: { email: `cp-${run}@test.local`, passwordHash: "x" } })).id;
    other = (await prisma.user.create({ data: { email: `cp2-${run}@test.local`, passwordHash: "x" } })).id;
    brandId = (await prisma.brand.create({ data: { ownerId: owner, name: "Campaign test", slug: `cp-${run}`, websiteUrl: "https://example.it/" } })).id;
  });
  afterEach(() => { vi.unstubAllGlobals(); asked = []; });
  afterAll(async () => { await prisma.user.deleteMany({ where: { id: { in: [owner, other] } } }); await prisma.$disconnect(); });

  it("uses only approved knowledge as fact, and a price only with an amount", async () => {
    const draft = await k.saveKnowledge(owner, brandId, { category: "service", title: "Siti web ed e-commerce", body: "Siti aziendali e negozi online.", approved: false });
    await k.saveKnowledge(owner, brandId, { category: "portfolio", title: "MrBottle: e-commerce di candele", body: "Negozio online.", approved: true });
    expect(k.knowledgeSchema.safeParse({ category: "pricing", title: "Sito vetrina", approved: true }).success).toBe(false);
    expect(await k.knowledgeBrief(brandId, "siti web")).not.toMatch(/Siti web ed e-commerce/);
    await expect(k.setKnowledgeApproved(other, draft.id, true)).rejects.toThrow();
    await k.setKnowledgeApproved(owner, draft.id, true);
    expect(await k.knowledgeBrief(brandId, "siti web")).toMatch(/\[service\] Siti web ed e-commerce/);
    expect((await k.facts(brandId)).names).toEqual(["MrBottle"]);
    await expect(k.listKnowledge(other, brandId)).rejects.toThrow();
  });
  it("will not spend: at $0 only the model on the owner's computer may write", async () => {
    await camp.saveAutopilot(owner, brandId, { ...SETTINGS, maxSpendUsd: 0 }, { recentAuth: false });
    await expect(camp.startCampaign(owner, brandId, "Manage my social media this week.")).rejects.toThrow(/spending limit is \$0/);
    await camp.saveAutopilot(owner, brandId, { ...SETTINGS, providers: ["anthropic"] }, { recentAuth: false });
    await expect(camp.startCampaign(owner, brandId, "Manage my social media this week.")).rejects.toThrow(/not among the AI providers you approved/);
    await expect(camp.saveAutopilot(owner, brandId, { ...SETTINGS, mode: "full" }, { recentAuth: false })).rejects.toThrow(/password/);
    await expect(camp.saveAutopilot(other, brandId, SETTINGS, { recentAuth: true })).rejects.toThrow();
  });
  it("plans, writes with each platform's agent, checks, produces and reports diversity; then remembers a rejection", async () => {
    await camp.saveAutopilot(owner, brandId, SETTINGS, { recentAuth: false }); serve();
    const c = await camp.startCampaign(owner, brandId, "Manage my social media this week and attract businesses interested in AI automation.");
    await expect(camp.startCampaign(owner, brandId, "A second one at the same time.")).rejects.toThrow(/already being prepared/);
    await runAll(c.id);
    let got = await camp.getCampaign(owner, c.id);
    expect(got.items.map((i) => [i.platform, i.format, i.language, i.objective, i.status])).toEqual([["linkedin", "text_post", "it", "leads", "ready"], ["x", "thread", "en", "authority", "ready"], ["instagram", "carousel", "it", "followers", "producing"], ["tiktok", "video_explainer", "it", "discovery", "producing"]]);
    // Each agent was briefed differently, with the platform's objective and the honesty rules.
    const li = asked.find((a) => /LinkedIn editor/.test(a.system))!, tt = asked.find((a) => /TikTok creator/.test(a.system))!;
    expect(li.system).toMatch(/Customer acquisition/); expect(li.system).toMatch(/Richiedi un preventivo personalizzato/); expect(li.system).toMatch(/30% Business problem-solving/);
    expect(tt.system).toMatch(/Never an advert/); expect(tt.system).not.toMatch(/preventivo/);
    for (const a of asked) expect(a.system).toMatch(/Never invent a customer/);
    expect(asked[0]!.user).toMatch(/\[portfolio\] MrBottle/); expect(asked[0]!.user).toMatch(/Excluded subjects, never use them: old websites/);
    // The designed files and the video come back from the owner's computer.
    const design = await prisma.creativeJob.findFirstOrThrow({ where: { campaignId: c.id, kind: "design" } });
    expect((design.payload as { slides: unknown[]; size: number[] }).slides).toHaveLength(8); expect(design.itemId).toBe(got.items[2]!.id);
    // The owner's computer can take it: a worker that offers nothing gets nothing, one that offers "design" gets this job.
    const creative = await import("./creative.js"), pc = await creative.authenticateWorker(`Bearer ${(await creative.createWorker(owner, "Design PC")).token}`);
    expect((await creative.claimCreativeJob(pc, { kinds: [] })).job).toBeNull();
    expect((await creative.claimCreativeJob(pc, creative.claimSchema.parse({ kinds: ["design"] }))).job?.id).toBe(design.id);
    const media = await prisma.mediaAsset.create({ data: { brandId, originalName: "01.png", mimeType: "image/png", sizeBytes: 10, storageKey: `k-${randomBytes(6).toString("hex")}`, status: "ready", checksum: "c" } });
    await camp.designDone(got.items[2]!.id, [media.id]);
    const v = await prisma.videoVariant.findFirstOrThrow({ where: { projectId: got.items[3]!.projectId! } });
    expect((v.storyboard as { beats: Array<{ beat: string }> }).beats.map((b) => b.beat)).toEqual(["hook_kinetic", "kinetic", "diagram", "kinetic", "kinetic", "end_card"]);
    await prisma.videoVariant.update({ where: { id: v.id }, data: { status: "awaiting_approval", mediaId: media.id } });
    await camp.videoSettled(got.items[3]!.projectId!);
    got = await camp.getCampaign(owner, c.id);
    expect(got.status).toBe("review"); expect(got.items.every((i) => i.status === "ready")).toBe(true);
    expect(got.diversity).toMatchObject({ ok: true, pieces: 4, platforms: 4, formats: 4, pillars: 4 });
    expect(Object.keys(got.answers as object).sort()).toEqual(["item1", "item2", "item3", "item4", "plan", "research"]); // every answer is kept
    // Decisions: only the owner; export when nothing is connected; a rejection is remembered with its reason.
    await expect(camp.decideItem(other, got.items[0]!.id, { decision: "approve", timezone: "Europe/Rome" })).rejects.toThrow();
    expect((await camp.decideItem(owner, got.items[1]!.id, { decision: "approve", timezone: "Europe/Rome" })).status).toBe("approved");
    expect((await agents.capabilityMatrix(brandId)).every((r) => r.route === "export")).toBe(true);
    expect((await camp.decideItem(owner, got.items[0]!.id, { decision: "reject", reason: "generic", note: "sounds like every agency" })).status).toBe("rejected");
    expect((await recall(brandId, "anything", { kinds: ["rejected"] }))[0]!.text).toMatch(/Generic: sounds like every agency/);
    // Next week the writer is told, and the same wording is held back instead of reaching the owner.
    await prisma.campaign.update({ where: { id: c.id }, data: { status: "review" } }); asked = [];
    const next = await camp.startCampaign(owner, brandId, "Manage my social media next week too.");
    await runAll(next.id);
    expect(asked.find((a) => /LinkedIn editor/.test(a.system))!.system).toMatch(/The owner rejected earlier work[\s\S]*Generic: sounds like every agency/);
    const again = await camp.getCampaign(owner, next.id), held = again.items[0]!;
    expect(held.status).toBe("held"); expect(held.attempts).toBe(2);
    expect((held.qc as { checks: Array<{ name: string; ok: boolean | null; detail: string }> }).checks.find((x) => x.name === "Repetition")).toMatchObject({ ok: false });
    await expect(camp.decideItem(owner, held.id, { decision: "approve", timezone: "Europe/Rome" })).rejects.toThrow(/held this piece back/);
    // The owner can send a held piece back to the writer: the fault is passed on and the earlier answers are kept.
    asked = [];
    await expect(camp.rewriteItem(other, held.id)).rejects.toThrow();
    expect(await camp.rewriteItem(owner, held.id)).toMatchObject({ version: 1 });
    await runAll(next.id);
    expect(asked[0]!.user).toMatch(/An earlier version of this piece was refused[\s\S]*Repetition/);
    expect(Object.keys((await camp.getCampaign(owner, next.id)).answers as object)).toEqual(expect.arrayContaining(["item1", "item1.v1", "item1.v1.fix"]));
    // Checking a week again uses today's approved knowledge, asks no model, and can only hold a piece back.
    const banned = await k.saveKnowledge(owner, brandId, { category: "prohibited", title: "domande ricorrenti", body: "", approved: true }); asked = [];
    expect(await camp.recheckCampaign(owner, c.id)).toMatchObject({ held: 1, reread: 0 }); // the first week's carousel, which was ready
    await expect(camp.recheckCampaign(other, c.id)).rejects.toThrow();
    const first = (await camp.getCampaign(owner, c.id)).items;
    expect(first[2]!.status).toBe("held"); expect((first[2]!.qc as { checks: Array<{ name: string; ok: boolean | null }> }).checks.find((x) => x.name === "Prohibited claims")).toMatchObject({ ok: false });
    expect(first[1]!.status).toBe("approved"); // a piece the owner already approved is not taken back by this
    // Files that arrive for a piece that was held change nothing: it stays held, with no files.
    await camp.designDone(first[2]!.id, ["late-file"]);
    expect(await prisma.campaignItem.findUniqueOrThrow({ where: { id: first[2]!.id } })).toMatchObject({ status: "held" });
    expect(asked).toHaveLength(0);
    await k.removeKnowledge(owner, banned.id);
  });
  it("asks again only for the refused pieces, and uses the owner's own words when a subject is refused twice", async () => {
    await camp.saveAutopilot(owner, brandId, { ...SETTINGS, slots: [{ platform: "linkedin", format: "text_post", about: "A post about connecting two business programs." }, { platform: "x", format: "thread", language: "en", about: "A thread about running a model inside the company." }] }, { recentAuth: false });
    const item = (subject: string, user: string, i: number) => ({ format: i ? "thread" : "text_post", pillar: [...user.matchAll(/Pillars: "([^"]+)"/g)][i]![1], subject, why: "w", audience: "a", angle: "g", source: 0 });
    vi.stubGlobal("fetch", vi.fn(async (_u: unknown, init: { body: string }) => {
      const b = JSON.parse(init.body) as { messages: Array<{ role: string; content: string }> }, user = b.messages.find((m) => m.role === "user")!.content; asked.push({ system: b.messages[0]!.content, user });
      const items = /Write again ONLY/.test(user) ? [item("linking the order program to the invoicing program", user, 0), item("How a client cut costs by 40% with a local model", user, 1)] : [item("Questa azienda ha risparmiato 15 ore a settimana", user, 0), item("Our AI costs less than 200€ a month", user, 1)];
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ items }) } }] }), { status: 200, headers: { "content-type": "application/json" } });
    }));
    const c = await camp.startCampaign(owner, brandId, "A week whose first plan makes claims nobody can back.");
    expect(await camp.campaignRunJob(c.id)).toMatchObject({ planned: 2 });
    expect(asked).toHaveLength(2); // the plan, then one request for the two refused pieces: never a third
    expect(asked[1]!.user).toMatch(/Write again ONLY/); expect(asked[1]!.user).toMatch(/- Slot 1: .*cannot back/); expect(asked[1]!.user).toMatch(/- Slot 2: /);
    const got = await camp.getCampaign(owner, c.id), briefs = got.items.map((i) => i.brief as { subject: string; note: string | null });
    expect(briefs[0]).toMatchObject({ subject: "linking the order program to the invoicing program", note: null }); // corrected by the model
    expect(briefs[1]!.subject).toBe("A thread about running a model inside the company"); expect(briefs[1]!.note).toMatch(/refused twice/); // the owner's words
    expect(Object.keys(got.answers as object).sort()).toEqual(["plan", "plan.pieces", "research"]);
    await camp.failCampaign(c.id, "End of this test.");
    await camp.saveAutopilot(owner, brandId, SETTINGS, { recentAuth: false });
  });
  it("records what every answer cost, under the campaign it belongs to", async () => {
    const { costOf, spentThisMonth } = await import("./routing.js");
    const rows = await prisma.aiUsage.findMany({ where: { brandId } });
    expect(rows.length).toBeGreaterThan(3);
    expect(rows.every((r) => r.provider === "openai" && r.model === "stand-in" && r.ref && r.costUsd !== null && r.costUsd > 0 && r.basis === "estimate")).toBe(true);
    const one = await costOf(brandId, rows[0]!.ref!);
    expect(one.answers).toBeGreaterThan(0);
    expect(one.costUsd).toBeCloseTo(one.rows.reduce((n, r) => n + r.costUsd!, 0), 6);
    expect(await spentThisMonth(brandId)).toBeCloseTo(rows.reduce((n, r) => n + r.costUsd!, 0), 6);
  });
  it("stops asking a paid model once the month's limit is used up", async () => {
    const { routeFor } = await import("./routing.js");
    const a = camp.autopilotOf(await prisma.brand.findUniqueOrThrow({ where: { id: brandId } }));
    await prisma.aiUsage.create({ data: { brandId, role: "writing", provider: "openai", model: "stand-in", costUsd: a.maxSpendUsd, basis: "estimate", ms: 1 } });
    await expect(routeFor("writing", a, brandId)).rejects.toThrow(/limit is used up/);
    await expect(camp.startCampaign(owner, brandId, "Manage my social media this week.")).rejects.toThrow(/limit is used up/);
    await prisma.aiUsage.deleteMany({ where: { brandId, ms: 1 } });
  });
  it("reads the pieces from the instruction alone, writes one edition per language, and records how each video is made", async () => {
    await prisma.campaign.updateMany({ where: { brandId, status: { in: ["planning", "writing", "producing"] } }, data: { status: "review" } });
    await camp.saveAutopilot(owner, brandId, { ...SETTINGS, slots: [], sources: [] }, { recentAuth: false });
    await expect(camp.startCampaign(owner, brandId, "Make one LinkedIn post and one TikTok tutorial, in Italian and English.")).rejects.toThrow(/pieces you want each week/);
    const LINEUP = { pieces: [{ platform: "linkedin", kind: "text", about: "a post for businesses" }, { platform: "tiktok", kind: "design", about: "a short tutorial video" }], languages: ["it"] };
    const said: Array<{ system: string; user: string }> = [];
    vi.stubGlobal("fetch", vi.fn(async (_u: unknown, init: { body: string }) => { const b = JSON.parse(init.body) as { messages: Array<{ role: string; content: string }> }; const system = b.messages.find((m) => m.role === "system")!.content, user = b.messages.find((m) => m.role === "user")!.content; said.push({ system, user });
      const out = /read the owner's instruction/.test(system) ? LINEUP : /marketing director/.test(system) ? { items: [PLAN.items[0], PLAN.items[3]].map((it, i) => ({ ...it, pillar: [...user.matchAll(/Pillars: "([^"]+)"/g)][i]?.[1] ?? it!.pillar })) } : /Format: Written post/.test(system) ? TEXT : VIDEO;
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(out) } }], usage: { prompt_tokens: 10, completion_tokens: 10 } }), { status: 200, headers: { "content-type": "application/json" } }); }));
    const c = await camp.startCampaign(owner, brandId, "Make one LinkedIn post and one TikTok tutorial, in Italian and English.", "manual", { fromInstruction: true });
    await camp.campaignRunJob(c.id);
    // Reading the instruction queues the next step under its own key, so the queue cannot drop it as a duplicate of the job that brought the answer.
    expect(await prisma.job.findUnique({ where: { dedupeKey: `campaign_run:${c.id}:lineup-read` } })).toMatchObject({ status: "queued" });
    for (let i = 0; i < 6; i++) await camp.campaignRunJob(c.id);
    const got = await camp.getCampaign(owner, c.id), cfg = got.config as unknown as { lineup: { pieces: Array<{ platform: string; kind: string }>; languages: string[] } };
    // The model's list is kept inside what each platform makes (TikTok has no carousel), and the owner's words decide the languages.
    expect(cfg.lineup.pieces.map((p) => [p.platform, p.kind])).toEqual([["linkedin", "text"], ["tiktok", "video"]]);
    expect(got.items.slice(0, 2).map((i) => i.format)).toEqual(["text_post", "video_explainer"]);
    expect(cfg.lineup.languages).toEqual(["it", "en"]);
    expect(got.items.map((i) => [i.index, i.platform, i.language, (i.brief as { editionOf?: number }).editionOf ?? null])).toEqual([[0, "linkedin", "it", null], [1, "tiktok", "it", null], [2, "linkedin", "en", 0], [3, "tiktok", "en", 1]]);
    expect(got.items.every((i) => i.status !== "planned" && i.status !== "writing")).toBe(true);
    // The English writer was told it writes an edition, was shown the Italian one, and was asked after it.
    const first = said.findIndex((a) => /LinkedIn editor/.test(a.system)), edition = said.findIndex((a) => /is the English edition of a piece that also exists in Italian/.test(a.user) && /LinkedIn editor/.test(a.system));
    expect(first).toBeGreaterThan(-1); expect(edition).toBeGreaterThan(first); expect(said[edition]!.user).toContain(TEXT.hook); expect(said[edition]!.user).toMatch(/NOT a translation/);
    // Each video carries how it is made and what else was possible; nothing paid is ready, so the free method was taken.
    const video = got.items[1]!.brief as unknown as { production: { method: string; tier: string; alternatives: Array<{ label: string; state: string }> } };
    expect(video.production.method).toBe("motion_graphics"); expect(video.production.tier).toBe("economy");
    expect(video.production.alternatives.find((x) => x.label === "AI video generation")!.state).toBe("needs_provider");
    expect((got.items[0]!.brief as { production?: unknown }).production).toBeUndefined();
    // Two editions of one concept are not counted as a repeat of each other.
    const d = got.diversity as { repeats: Array<{ a: string; b: string }>; editionPairs: number } | null;
    if (d) expect(d.repeats.some((r) => /^1\./.test(r.a) && /^3\./.test(r.b))).toBe(false);
    // The record of the run names every answer and no action by a person except the start.
    const h = await camp.campaignHistory(owner, c.id);
    expect(h.fromInstructionOnly).toBe(true); expect(h.steps.map((x) => x.step)).toEqual(expect.arrayContaining(["lineup", "research", "plan", "item1", "item3"]));
    expect(h.actionsByPeople.map((x) => x.action)).toEqual(["campaign.start"]); expect(h.spending.answersPaidFor).toBeGreaterThan(3);
    await expect(camp.campaignHistory(other, c.id)).rejects.toThrow(/not found/i);
    await camp.saveAutopilot(owner, brandId, SETTINGS, { recentAuth: false });
  });
  it("stops everything at once, and nothing starts while it is stopped", async () => {
    serve();
    const live = await camp.startCampaign(owner, brandId, "A week that will be stopped half way.");
    await camp.campaignRunJob(live.id); // planned, pieces not written yet
    const r = await camp.stopAutopilot(owner, brandId);
    expect(r.campaigns).toBe(1);
    expect((await camp.getCampaign(owner, live.id)).status).toBe("stopped");
    expect(await camp.campaignRunJob(live.id)).toMatchObject({ skipped: "stopped" }); // a job already queued does nothing
    expect(camp.autopilotOf(await prisma.brand.findUniqueOrThrow({ where: { id: brandId } }))).toMatchObject({ paused: true });
    expect(await prisma.creativeJob.count({ where: { campaignId: live.id, status: { in: ["queued", "running"] } } })).toBe(0);
    await expect(camp.startCampaign(owner, brandId, "Start again please.")).rejects.toThrow(/stopped/);
    await expect(camp.stopAutopilot(other, brandId)).rejects.toThrow();
  });
  it("finds a lead in the inbox and suggests a reply made only of approved facts", async () => {
    const acc = await prisma.socialAccount.create({ data: { brandId, provider: "linkedin", externalAccountId: `li-${run}`, displayName: "Test page", status: "connected" } });
    const th = await prisma.inboxThread.create({ data: { brandId, socialAccountId: acc.id, provider: "linkedin", externalThreadId: `t-${run}` } });
    await prisma.inboxMessage.createMany({ data: [{ threadId: th.id, externalMessageId: "m1", direction: "inbound", body: "Buongiorno, quanto costa un sito vetrina?", sentAt: new Date() }, { threadId: th.id, externalMessageId: "m2", direction: "inbound", body: "Grazie!", sentAt: new Date() }] });
    await k.saveKnowledge(owner, brandId, { category: "pricing", title: "Sito vetrina", body: "Sito di presentazione fino a cinque pagine.", approved: true, price: 1500, currency: "EUR", unit: "a progetto" });
    expect(await leads.scanInbox(brandId)).toMatchObject({ leads: 1 }); expect(await leads.scanInbox(brandId)).toMatchObject({ leads: 0 });
    const [l] = await leads.listLeads(owner, brandId);
    expect(l).toMatchObject({ intent: "pricing", platform: "linkedin", stage: "enquiry" }); expect(l!.suggestedReply).toMatch(/Sito vetrina: 1500 EUR a progetto/);
    await leads.updateLead(owner, l!.id, { stage: "customer", value: 1500, currency: "EUR" });
    await expect(leads.updateLead(other, l!.id, { stage: "lost" })).rejects.toThrow();
    const li = (await leads.objectiveBoards(owner, brandId)).find((b) => b.platform === "linkedin")!;
    expect(li.objective).toBe("Customer acquisition");
    expect(Object.fromEntries(li.tiles.map((t) => [t.key, t.value]))).toEqual({ leads: 1, pricing: 1, quotation: 0, consultation: 0, customers: 1, revenue: 1500 });
    const ig = (await leads.objectiveBoards(owner, brandId)).find((b) => b.platform === "instagram")!;
    expect(ig.tiles.every((t) => t.value === null)).toBe(true); // never collected is shown as missing, not as zero
  });
});

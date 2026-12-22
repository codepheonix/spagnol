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

describe("plans, formats and shapes", () => {
  const A = camp.autopilotSchema.parse({ slots: [{ platform: "tiktok" }, { platform: "linkedin", format: "text_post" }], pillars: ["AI agents", "Web design", "Productivity"], excluded: ["old websites"] });
  const clips = [{ id: "c1", shows: "terminal recording of a local model answering", wide: true }, { id: "c2", shows: "our calculator page", wide: true }];
  const slots = [{ formats: ["video_experiment", "video_explainer"] as agents.FormatId[] }, { formats: ["text_post"] as agents.FormatId[] }];
  const P = (over: object[] = [{}, {}]) => ({ items: [{ format: "video_experiment", pillar: "AI agents", subject: "running a language model on a small office computer", why: "w", audience: "a", angle: "g", source: 0, clips: ["c1"], ...over[0] }, { format: "text_post", pillar: "Productivity", subject: "automating the copy of orders between two systems", why: "w", audience: "a", angle: "g", source: 0, clips: [], ...over[1] }] });
  it("accepts a varied week and refuses repeats, excluded subjects, shared recordings and impossible formats", () => {
    expect(camp.checkPlan(P(), A, slots, clips)).toHaveLength(2);
    expect(() => camp.checkPlan(P([{}, { pillar: "AI agents" }]), A, slots, clips)).toThrow(/same pillar/);
    expect(() => camp.checkPlan(P([{}, { subject: "running a language model on a small office computer today" }]), A, slots, clips)).toThrow(/same subject/);
    expect(() => camp.checkPlan(P([{}, { subject: "why old websites lose customers" }]), A, slots, clips)).toThrow(/excluded/);
    expect(() => camp.checkPlan(P([{ clips: [] }, {}]), A, slots, clips)).toThrow(/needs at least 1 recording/);
    expect(() => camp.checkPlan(P([{}, { format: "carousel" }]), A, slots, clips)).toThrow(/not possible for this slot/);
    expect(() => camp.checkPlan({ items: [P().items[0]] }, A, slots, clips)).toThrow(/2 slots/);
  });
  it("offers a transformation video only when the library has a before and an after, and says so otherwise", () => {
    const no = camp.formatsFor("instagram", clips, "video_transformation");
    expect(no.formats).not.toContain("video_transformation"); expect(no.note).toMatch(/no recordings described as "before" and "after"/);
    expect(camp.formatsFor("instagram", [...clips, { id: "b", shows: "before: the old home page", wide: true }, { id: "a", shows: "after: the new home page", wide: true }], "video_transformation")).toEqual({ formats: ["video_transformation"], note: null });
    expect(camp.formatsFor("tiktok", [], undefined).formats).toEqual(["video_explainer"]); // nothing that needs a recording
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
    expect(k.pageFacts("https://example.it/it/servizi/siti-web/", html)).toEqual({ category: "service", title: "Siti web ed e-commerce", body: "Siti chiari e veloci.\nSiti web ed e-commerce Progetto e realizzo siti aziendali." });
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
  const answer = (system: string) => JSON.stringify(/marketing director/.test(system) ? PLAN : /Format: Written post/.test(system) ? TEXT : /Format: Thread/.test(system) ? THREAD : /Format: Swipeable/.test(system) ? CAROUSEL : VIDEO);
  const serve = () => vi.stubGlobal("fetch", vi.fn(async (_u: unknown, init: { body: string }) => { const b = JSON.parse(init.body) as { messages: Array<{ role: string; content: string }> }; const system = b.messages.find((m) => m.role === "system")!.content, user = b.messages.find((m) => m.role === "user")!.content; asked.push({ system, user }); return new Response(JSON.stringify({ choices: [{ message: { content: answer(system) } }] }), { status: 200, headers: { "content-type": "application/json" } }); }));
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
    expect(await prisma.creativeJob.count({ where: { brandId, campaignId: { not: null }, status: { in: ["queued", "running"] } } })).toBe(0);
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

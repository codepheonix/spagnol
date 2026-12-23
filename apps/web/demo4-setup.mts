// Scratch (not committed): prepares the demonstration workspace through the app's own screens and routes.
import { chromium } from "@playwright/test";
import { authenticator } from "otplib";
import { readFileSync, writeFileSync } from "node:fs";
const owner = JSON.parse(readFileSync("/home/claude/demo4/owner.json", "utf8"));
const B = "http://127.0.0.1:3100", OUT = "/home/claude/demo4"; let BR = "";
const b = await chromium.launch({ channel: "chrome" }), c = await b.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: "dark" }), p = await c.newPage();
await p.goto(`${B}/login`); await p.locator("#email").fill(owner.email); await p.locator("#password").fill(owner.password); await p.getByRole("button", { name: "Sign in" }).click();
await p.locator("#code").waitFor(); if (Date.now() % 30_000 > 25_000) await p.waitForTimeout(6000);
await p.locator("#code").fill(authenticator.generate(owner.totp)); await p.locator("#code").press("Enter"); await p.waitForURL((u) => !u.pathname.startsWith("/login"));
const call = (path: string, method = "GET", json?: unknown) => p.evaluate(async ([path, method, json]) => { const r = await fetch(path as string, { method: method as string, headers: json ? { "content-type": "application/json" } : {}, body: json ? JSON.stringify(json) : undefined }); return { status: r.status, body: await r.json().catch(() => null) }; }, [path, method, json] as const);
let brand = ((await call("/api/brands")).body?.workspaces ?? []).find((x: { name: string; id: string }) => x.id === "cmxyjkjwa00117dj78r8iexa4");
if (!brand) { const r = await call("/api/brands", "POST", { kind: "business", name: "iGerald", locale: "it", websiteUrl: "https://igerald.it/it/", country: "IT" }); console.log("workspace", r.status); brand = r.body.brand; }
BR = brand.id; writeFileSync(`${OUT}/brand.id`, BR); console.log("select", (await call(`/api/brands/${BR}/select`, "POST")).status);
if (process.argv[2] === "worker") { const r = await call("/api/creative/workers", "POST", { name: "Review computer (Update 004)" }); writeFileSync(`${OUT}/worker.token`, String(r.body?.token ?? r.body?.worker?.token), { mode: 0o600 }); console.log("worker", r.status); }
if (process.argv[2] === "ai") { await p.goto(`${B}/settings`); await p.locator("#ai-provider").selectOption("local"); await p.locator("#ai-model").fill("ministral-3-8b-instruct"); await p.getByRole("button", { name: "Save", exact: true }).first().click(); await p.getByText("now writes with the model on your computer").waitFor({ timeout: 15000 }); console.log("ai: local model saved"); }
const step = process.argv[2];
if (step === "site") { const r = await call("/api/brain/knowledge/website", "POST", { brandId: BR }); console.log("website", r.status, JSON.stringify(r.body).slice(0, 300)); }
if (step === "clips") {
  await p.goto(`${B}/footage`);
  const clips: Array<[string, string]> = [
    ["modello-locale", "real screen recording of an experiment: the language model Ministral 3 8B answering a question in Italian on a computer with 2 processor cores, 8 GB of memory and no graphics card; the first word arrives after 21 seconds, then about 1.3 words per second (1,3 parole al secondo)"],
    ["calcolatore", "screen recording of our free calculator 'local AI server or cloud': moving the number-of-users slider and the usage level, and the recommended machine, the yearly cost and the 3-year cost chart change"],
    ["configuratore-demo", "screen recording of our 3D product configurator demo page: the headline 'Componilo prima di comprarlo' and the furniture a customer can configure in 3D: modular sofa, sofa with chaise, lounge armchair"],
    ["configuratori-pagina", "screen recording of our 3D configurators service page scrolling: the customer configures a made-to-measure product, what changes, try the demo, how it works"],
  ];
  for (const [file, shows] of clips) { if (await p.getByText(shows.slice(0, 40)).count()) continue; await p.locator("#clip-file").setInputFiles(`${OUT}/clips/${file}.mp4`); await p.locator("#clip-shows").fill(shows); await p.locator("#clip-rights").selectOption("mine"); await p.getByRole("button", { name: "Add clip" }).click(); await p.getByText(shows.slice(0, 40)).first().waitFor({ timeout: 90_000 }); console.log("clip added", file); }
}

if (step === "brain") {
  for (const id of JSON.parse(readFileSync(`${OUT}/approve.json`, "utf8")) as string[]) { const r = await call(`/api/brain/knowledge/${id}`, "PATCH", { approved: true }); if (r.status !== 200) console.log("approve", id, r.status); }
  const own: Array<[string, string, string]> = [
    ["prohibited", "risultati garantiti", ""], ["prohibited", "guaranteed results", ""], ["prohibited", "primi su Google", ""], ["prohibited", "raddoppia i clienti", ""], ["prohibited", "soddisfatti o rimborsati", ""],
    ["capability", "Test on a small computer, measured on 22 December 2026", "The open language model Ministral 3 8B ran on a computer with 2 processor cores, 8 GB of memory and no graphics card. The first word arrived after 21.6 seconds. It then wrote 74 words at 1.33 words per second. Nothing left the computer: no cloud service was used."],
  ];
  for (const [category, title, body] of own) { const r = await call("/api/brain/knowledge", "POST", { brandId: BR, item: { category, title, body } }); if (r.status === 201) await call(`/api/brain/knowledge/${r.body.item.id}`, "PATCH", { approved: true }); else console.log("item", title, r.status, JSON.stringify(r.body).slice(0, 200)); }
  const why = "Rejected by the owner (Update 004): the creative structure, visual composition, opening hook, subject matter and presentation are too repetitive. Stop discussing old websites and lost customers.";
  for (const [i, v] of (JSON.parse(readFileSync(`${OUT}/rejected.json`, "utf8")) as Array<{ title: string; wording: string }>).entries()) { const r = await call("/api/brain/memory", "POST", { brandId: BR, memory: { kind: "rejected", text: `${why}${i === 2 ? " This one also contained fabricated information: an invented customer and an unfilled placeholder." : ""} (video "${v.title}")`.slice(0, 1000), wording: v.wording } }); console.log("memory", r.status); }
  console.log("brain: done");
}
if (step === "settings") {
  const pillars = ["AI", "AI agents", "business automation", "local LLMs", "web design", "website transformations", "mobile apps", "software development", "technology news", "programming education", "computer hardware", "PC building", "productivity", "business digitalisation", "Italian small businesses", "cloud versus local AI", "behind the scenes", "real portfolio projects", "founder experiences", "software demonstrations", "customer education", "common technology misconceptions", "design trends", "emerging technologies", "technical experiments"];
  const slots = [
    { platform: "instagram", format: "video_transformation", language: "it", about: "One premium cinematic Reel showing a genuine website design transformation." },
    { platform: "instagram", format: "carousel", language: "it", about: "One eight-image carousel about AI automation opportunities." },
    { platform: "tiktok", format: "video_experiment", language: "it", about: "One entertaining technology experiment or practical AI demonstration." },
    { platform: "tiktok", format: "video_explainer", language: "it", about: "One conversational educational video explaining a useful technology concept." },
    { platform: "linkedin", format: "text_post", language: "it", about: "One Italian thought-leadership post about business automation." },
    { platform: "linkedin", format: "pdf_carousel", language: "it", about: "One downloadable eight-page PDF carousel about practical AI applications for Italian SMEs." },
    { platform: "linkedin", format: "text_post", language: "en", about: "One English technical post about local AI infrastructure." },
    { platform: "facebook", format: "image_post", language: "it", about: "One Italian educational post for local business owners with an original graphic." },
    { platform: "youtube", format: "video_demo", language: "it", about: "One educational demonstration on a different subject from the Instagram and TikTok videos." },
    { platform: "x", format: "thread", language: "en", about: "One technical thread with five connected posts." },
  ];
  const settings = { mode: "approval", paused: false, instruction: "Manage my social media this week and generate content that attracts businesses interested in web development and AI automation.", goals: "Attract businesses interested in web development and AI automation. LinkedIn brings customers; Instagram, TikTok and YouTube grow the audience; Facebook reaches local Italian businesses.", countries: ["Switzerland", "Germany", "Netherlands", "United Kingdom", "United States", "Canada", "Italy"], languages: ["it", "en"], slots, preferred: [], excluded: ["old websites", "lost customers", "siti vecchi", "clienti persi"], creative: "Every platform gets a different creative concept. Changing a colour is not a new concept.", pillars, providers: [], maxSpendUsd: 0, hours: { from: "09:00", to: "19:00" },
    objectives: { linkedin: { objective: "leads" }, instagram: { objective: "followers" }, tiktok: { objective: "discovery" }, youtube: { objective: "subscribers" }, facebook: { objective: "local_leads" } },
    feeds: [{ name: "Hugging Face blog", url: "https://huggingface.co/blog/feed.xml", reliability: "official" }, { name: "Google AI blog", url: "https://blog.google/technology/ai/rss/", reliability: "official" }, { name: "web.dev", url: "https://web.dev/feed.xml", reliability: "official" }, { name: "GitHub blog", url: "https://github.blog/feed/", reliability: "official" }, { name: "Raspberry Pi news", url: "https://www.raspberrypi.com/news/feed/", reliability: "official" }, { name: "Hacker News front page", url: "hackernews:top", reliability: "community" }], routes: {} };
  const r = await call("/api/autopilot", "PUT", { brandId: BR, settings }); console.log("autopilot", r.status, JSON.stringify(r.body).slice(0, 200));
  const rs = await call("/api/brain/research", "POST", { brandId: BR }); console.log("research", rs.status, JSON.stringify(rs.body).slice(0, 400));
}
if (step === "campaign") { const r = await call("/api/campaigns", "POST", { brandId: BR, instruction: "Manage my social media this week and generate content that attracts businesses interested in web development and AI automation." }); console.log("campaign", r.status, JSON.stringify(r.body)); if (r.body?.campaign?.id) writeFileSync(`${OUT}/campaign.id`, r.body.campaign.id); }
await c.storageState({ path: `${OUT}/state.json` }); await b.close();

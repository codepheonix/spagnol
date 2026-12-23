// Scratch (not committed): the LinkedIn pieces of the acceptance package, each run through the app's own rule checks.
import { writeFileSync } from "node:fs";
import { facts, reviewPiece, pieceOf } from "@sm/core";
const brandId = "cmxyjkjwa00117dj78r8iexa4", OUT = "/home/claude/u6/linkedin";
const f = await facts(brandId), ctx = { facts: f, excluded: [], history: [], rejected: [] };
const measured = JSON.parse(await (await import("node:fs/promises")).readFile("/home/claude/u6/evidence.json", "utf8")) as { text: string };

const carousel = {
  title: "5 things that decide the price of a 3D product configurator",
  cover: { heading: "5 things that decide the price of a 3D product configurator", sub: "No price list here. The honest answer is that it depends on these five. Know them before you ask anyone for a quotation." },
  pages: [
    { heading: "How many products, how many options", text: "One chair with five fabrics is a small job. A catalogue of forty products, each with its own options, is a different one. Count both before anything else.", visual: "checklist", items: ["Products to show", "Options per product", "Rules between options"] },
    { heading: "Do the 3D models already exist?", text: "If your designers work in CAD or Blender, their models can often be adapted. If there are only photos, every product is modelled from drawings and samples.", visual: "versus", items: ["Models exist: adapt and lighten them", "Only photos: model each product"] },
    { heading: "How real must the materials look?", text: "Flat colours are quick. Fabric you can almost touch, wood grain and correct reflections need sampling and testing on every material.", visual: "flow", items: ["Flat colour", "Photographed texture", "Material that reacts to light"] },
    { heading: "What it has to talk to", text: "A configurator that only shows the product is one thing. One that knows the price of each choice and sends the order to your shop is integration work.", visual: "checklist", items: ["Price per configuration", "Shop or cart", "Order to production"] },
    { heading: "Where it has to run well", text: "Many customers will open it on a phone. Keeping it smooth there, and quick to load on a mobile connection, shapes how the 3D is built from the start.", visual: "checklist", items: ["Phone first", "Quick to load", "No app to install"] },
  ],
  closing: { heading: "Bring these five answers when you ask for a quotation", text: "Products and options, whether models exist, the material quality you expect, what it must connect to, and where your customers will use it.", action: "Write to us for a quotation" },
  caption: "What does a 3D product configurator cost? It depends on five things. Swipe through them before you ask anyone for a price. The chair in our demo was built this way: an original product made in code, not for sale.",
  hashtags: ["#3D", "#ecommerce", "#configurator", "#webgl"],
};
const postEn = {
  hook: "“How much does a 3D configurator cost?” is the wrong first question.",
  body: "The first question is what it has to do.\n\nA configurator for one product with a handful of colours is a small project. One that covers a whole catalogue, shows materials you can almost touch, knows the price of every choice and sends the order to your shop is a different project.\n\nFive things move the figure: how many products and options, whether 3D models already exist, how real the materials must look, what it has to connect to, and whether it must run smoothly on a phone.\n\nWe do not publish a price list, because any number without those five answers would be a guess.",
  cta: "Send us those five answers and we will reply with a quotation.",
  hashtags: ["#3D", "#ecommerce", "#configurator"],
};
const postIt = {
  hook: "Stessa domanda, tre modelli di intelligenza artificiale, un computer normale. Il risultato ci ha sorpreso meno del previsto.",
  body: "Abbiamo misurato tre modelli aperti su un computer con 2 core, 8 GB di memoria e nessuna scheda grafica.\n\nIl più piccolo ha scritto 28,8 token al secondo, quello medio 12,8, il più grande 2,8. In memoria: 0,6 GB, 1,3 GB e 5,3 GB.\n\nPoi abbiamo letto le risposte. I due modelli piccoli hanno parlato di addestrare un modello, cosa che nessuno aveva chiesto. Solo il più grande ha risposto alla domanda.\n\nPer un'azienda la scelta non è tra veloce e lento. È capire quale lavoro va affidato a quale modello, e misurarlo prima di decidere.",
  cta: "Se vuoi capire quale modello serve al tuo lavoro, scrivici: partiamo da una prova sui tuoi casi.",
  hashtags: ["#intelligenzaartificiale", "#PMI", "#opensource"],
};
const run = (name: string, platform: "linkedin", format: "pdf_carousel" | "text_post", language: "it" | "en", content: unknown, sources: string) => {
  const p = pieceOf(format, content), qc = reviewPiece({ platform, format, language, objective: "leads", subject: name, sources, ...p }, ctx);
  console.log(`\n== ${name}: ${qc.ok ? "PASSED the critical checks" : "HELD"}`);
  for (const c of qc.checks) if (c.ok === false || /Title|Call to action|Claims|promises|Prices|Language/.test(c.name)) console.log(`   ${c.ok === null ? "not checked" : c.ok ? "ok  " : "HELD"} [${c.level}] ${c.name}: ${c.detail.slice(0, 170)}`);
  return { name, platform, format, language, content, qc };
};
const out = [run("LinkedIn PDF carousel (English)", "linkedin", "pdf_carousel", "en", carousel, ""), run("LinkedIn commercial post (English)", "linkedin", "text_post", "en", postEn, ""), run("LinkedIn commercial post (Italian)", "linkedin", "text_post", "it", postIt, measured.text)];
writeFileSync(`${OUT}/pieces.json`, JSON.stringify(out, null, 1));
writeFileSync(`${OUT}/design.json`, JSON.stringify({ format: "pdf_carousel", size: [1080, 1350], theme: "ink", pdf: true, language: "en", brand: { name: "iGerald", site: "igerald.it", accent: "#FF7A1A" },
  slides: [{ type: "cover", heading: carousel.cover.heading, text: carousel.cover.sub }, ...carousel.pages.map((p) => ({ type: "page", heading: p.heading, text: p.text, visual: p.visual, items: p.items })), { type: "closing", heading: carousel.closing.heading, text: carousel.closing.text, action: carousel.closing.action }] }));
process.exit(0);

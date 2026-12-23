// Scratch (not committed): the three creative proposals of the acceptance package, each resting on references the discovery engine really found.
import { readFileSync, writeFileSync } from "node:fs";
import { prisma } from "@sm/db";
import { saveProposal } from "@sm/core";
const brandId = "cmxyjkjwa00117dj78r8iexa4";
// Stories with a handful of points were filed as "getting attention" by the first run; the rule is now ten points or more.
const low = (await prisma.researchItem.findMany({ where: { brandId, platform: "hackernews", kind: "social" } })).filter((r) => ((r.figures as Array<{ name: string; value: number }>) ?? []).find((f) => f.name === "points")!.value < 10);
await prisma.researchItem.deleteMany({ where: { id: { in: low.map((r) => r.id) } } });
await prisma.contentIdea.deleteMany({ where: { brandId, title: { in: ["Three model sizes, one question, no graphics card", "What an AI agent really does", "A chair that does not exist, configured in real 3D"] } } });
const ref = async (part: string) => { const r = await prisma.researchItem.findFirst({ where: { brandId, OR: [{ url: { contains: part } }, { title: { contains: part } }] } }); if (!r) throw new Error(`no reference: ${part}`); return r.id; };
const ev = JSON.parse(readFileSync("/home/claude/u6/evidence.json", "utf8")), day = "2026-12-22", board = (id: string) => JSON.parse(readFileSync(`/home/claude/u6/boards/${id}.json`, "utf8"));
const ed = (id: string, extra: object) => { const b = board(id); return { hook: b.scenes[0].vo, title: b.title, script: b.scenes.map((s: { vo?: string }) => s.vo).filter(Boolean), ...extra }; };
const R = ev.runs, method = "llama-cpp-python 0.3.38, 2 threads, 2 processor cores, 8 GB, no graphics card; one run per model; record: r-05b.json, r-15b.json, r-8b.json";
const out = [];
out.push(await saveProposal(brandId, {
  title: "Three model sizes, one question, no graphics card", series: "iGerald Tests", pillar: "Local LLMs", mix: "experiment", platform: "youtube", format: "split_experiment",
  references: [await ref("Best local LLM under 2B"), await ref("Llmspeed"), await ref("Why your local LLM feels dumber"), await ref("huggingface.co/Qwen/Qwen2.5-7B-Instruct-GGUF")],
  observed: "On Hacker News someone asks for the best model under two billion parameters that fits in 3 GB of memory, and a tool that lets you feel a model's speed before buying hardware drew 331 points and 86 comments. People want to know what a modest machine can run.",
  relevance: "Our audience owns ordinary computers. Before downloading gigabytes they want to know what will run, how fast, and whether the answers are any good.",
  changed: "We quote nobody's numbers. We ran three sizes of open model on one modest machine and show the recorded runs side by side at the speed they happened.",
  addedValue: "Speed and memory measured on a dated run, plus the answers themselves, so the viewer sees that the fast models answered a question nobody asked.",
  whyFollow: "Every episode of iGerald Tests is a real test with its method on screen, so it can be repeated at home.",
  evidence: [
    { claim: "Qwen2.5 0.5B wrote 28.8 tokens a second and used 0.6 GB", value: `${R["05b"].run.tokens_per_s} tokens/s, ${R["05b"].rss_after_load_mb} MB`, method, measuredAt: day, record: "r-05b.json" },
    { claim: "Qwen2.5 1.5B wrote 12.8 tokens a second and used 1.3 GB", value: `${R["15b"].run.tokens_per_s} tokens/s, ${R["15b"].rss_after_load_mb} MB`, method, measuredAt: day, record: "r-15b.json" },
    { claim: "Ministral 3 8B wrote its first token after 20 seconds, then 2.8 tokens a second, and used 5.3 GB", value: `${R["8b"].run.first_token_s} s, ${R["8b"].run.tokens_per_s} tokens/s, ${R["8b"].rss_after_load_mb} MB`, method, measuredAt: day, record: "r-8b.json" },
    { claim: "The two small models answered about training a model; the large one answered the question", value: "read from the three recorded answers", method: "the answers are stored word for word in the records", measuredAt: day, record: "r-*.json" },
  ],
  editions: { en: ed("experiment-en", { cta: "Follow for the next test", hashtags: ["#localAI", "#LLM", "#opensource", "#iGeraldTests"], description: "Three open models, one question, one plain computer with no graphics card. Speed, memory and the answers, all recorded on 22 December 2026 with llama.cpp." }),
    it: ed("experiment-it", { cta: "Seguici per la prossima prova", hashtags: ["#intelligenzaartificiale", "#LLM", "#opensource", "#iGeraldTests"], description: "Tre modelli aperti, una domanda, un computer normale senza scheda grafica. Velocità, memoria e risposte, registrate il 22 dicembre 2026 con llama.cpp." }) },
}));
out.push(await saveProposal(brandId, {
  title: "What an AI agent really does", series: "Tech Explained", pillar: "Hermes Agent and AI agents", mix: "tutorial", platform: "tiktok", format: "annotated_recording", claimsTrend: true,
  references: [await ref("AI agents now control part of DeepMind"), await ref("Fleetlayer"), await ref("github.com/future-agi/omega"), await ref("Local LLM agents on Jetson")],
  observed: "Agents are discussed now: in the last thirty days a story about agents running part of DeepMind's experiments drew 56 points on Hacker News, a framework for running many agents drew 36, and a new agent project passed two thousand GitHub stars in under two weeks. Our reading, not a measurement: these discussions assume the reader already knows what an agent is.",
  relevance: "Most business owners hear the word daily and have never seen what one does. A plain explanation with a real run is missing.",
  changed: "No product demo and no promise. We wrote the smallest working agent, recorded one real run, and annotate each step as it happens.",
  addedValue: "The same loop run with three model sizes: one guessed without opening the file, one read it and still answered wrong, one was right. The viewer learns the loop and why the model matters.",
  whyFollow: "Tech Explained shows the real thing running, with the recording, instead of a diagram of what it might do.",
  evidence: [
    { claim: "Ministral 3 8B listed the files, read orders.csv and answered 3, which is correct", value: "2 tool calls, 32.75 s", method: "agent.py: a loop with two tools, llama-cpp-python, 2 threads; the file holds 3 waiting orders", measuredAt: day, record: "a-8b.json" },
    { claim: "Qwen2.5 1.5B read the file and answered 1", value: "1 tool call, 5.03 s", method: "same loop, same file", measuredAt: day, record: "a-15b.json" },
    { claim: "Qwen2.5 0.5B answered 1 without opening the file", value: "0 tool calls, 1.28 s", method: "same loop, same file", measuredAt: day, record: "a-05b.json" },
  ],
  editions: { en: ed("agent-en", { cta: "Follow for more AI, tested for real", hashtags: ["#AIagents", "#AIexplained", "#opensource"], description: "An AI agent is a loop: the model asks for a tool, a program runs it, the result goes back. Here is a real run, recorded." }),
    it: ed("agent-it", { cta: "Seguici: l'AI spiegata con prove vere", hashtags: ["#agentiAI", "#intelligenzaartificiale", "#opensource"], description: "Un agente AI è un ciclo: il modello chiede uno strumento, un programma lo esegue, il risultato torna indietro. Ecco una prova vera, registrata." }) },
}));
out.push(await saveProposal(brandId, {
  title: "A chair that does not exist, configured in real 3D", series: "3D in Real Time", pillar: "Interactive 3D configurators", mix: "demo", platform: "instagram", format: "showcase_3d",
  references: [await ref("github.com/CodyMQ/3D-sofa-configurator"), await ref("github.com/iosorin/cup-demo"), await ref("github.com/achrefelouafi/building-configurator-threejs"), await ref("Spreading Liquid with Three.js")],
  observed: "Open 3D configurators on GitHub (a sofa, a cup, a building) have between 32 and 89 stars, and a Three.js piece called Spreading Liquid drew 242 points on Hacker News in November. Our reading, not a measurement: the idea is common, polished examples are rare, and real-time visuals get attention. Only titles, descriptions and public figures were read; nothing was watched.",
  relevance: "Furniture and product companies ask whether customers could configure their catalogue on a phone. Showing it beats describing it.",
  changed: "An original product of our own, built in code. Fabric, legs, a footstool that arrives, and the light all change live, with a close-up that shows it is a model and not a photograph.",
  addedValue: "The module in the video is the same one that runs as a page anyone can touch, so the Reel shows something that exists.",
  whyFollow: "Each 3D in Real Time episode shows one thing a browser can do with a product, with the working page behind it.",
  footage: ["Original 3D lounge chair built in code (packages/creative/scenes/config3d.js); not a client product"],
  editions: { en: ed("configurator-en", { cta: "Your products, configurable in 3D: igerald.it", hashtags: ["#3D", "#threejs", "#webgl", "#productdesign", "#configurator"], description: "This chair does not exist: it is an original demo built in code. Fabric, legs, footstool and light change live in the browser. https://igerald.it/?utm_source=instagram&utm_medium=reel&utm_campaign=3d-configurator" }),
    it: ed("configurator-it", { cta: "I tuoi prodotti, configurabili in 3D: igerald.it", hashtags: ["#3D", "#threejs", "#webgl", "#design", "#configuratore"], description: "Questa poltrona non esiste: è una demo originale costruita in codice. Tessuto, gambe, poggiapiedi e luce cambiano dal vivo nel browser. https://igerald.it/?utm_source=instagram&utm_medium=reel&utm_campaign=3d-configurator-it" }) },
}));
for (const o of out) { console.log(`\n== ${o.idea.title}: ${o.review.state}`); for (const c of o.review.checks) console.log(`   ${c.ok ? "ok  " : "HELD"} ${c.rule}: ${c.detail.slice(0, 150)}`); }
const ideas = await prisma.contentIdea.findMany({ where: { id: { in: out.map((o) => o.idea.id) } } }), refs = await prisma.researchItem.findMany({ where: { brandId } });
writeFileSync("/home/claude/u6/proposals.json", JSON.stringify(ideas.map((i) => ({ title: i.title, brief: i.brief, references: ((i.brief as { references: string[] }).references).map((id) => refs.find((r) => r.id === id)) })), null, 1));
writeFileSync("/home/claude/u6/references.json", JSON.stringify(refs.filter((r) => r.kind !== "news" || r.platform !== "web" || r.source.startsWith("LinkedIn")).map((r) => ({ kind: r.kind, title: r.title, url: r.url, platform: r.platform, creator: r.creator, publishedAt: r.publishedAt, discoveredAt: r.discoveredAt, language: r.language, durationSeconds: r.durationSeconds, subject: r.subject, figures: r.figures, rights: r.rights, rightsUse: r.rightsUse, source: r.source, analysis: r.analysis, usedIn: r.adaptation })), null, 1));
console.log("\nreferences on file:", refs.length, "| removed low-attention stories:", low.length);
process.exit(0);

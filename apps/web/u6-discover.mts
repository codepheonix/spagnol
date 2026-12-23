// Scratch (not committed): runs the discovery engine for the demonstration workspace with real sources and prints what it kept.
import { prisma } from "@sm/db";
import { runDiscovery, researchBoard, type Source } from "@sm/core";
const brandId = "cmxyjkjwa00117dj78r8iexa4";
const PILLARS = ["Artificial intelligence", "Local LLMs", "Hermes Agent and AI agents", "Open-source software", "AI model comparisons", "Standard and abliterated model evaluations", "AI hardware and workstation comparisons", "Web development", "Mobile application development", "Interactive 3D configurators", "Blender and real-time 3D", "WebGL and Three.js", "Business automation", "Productivity software", "Emerging technology", "Practical tutorials", "Technology experiments", "Website transformations", "AI for Italian SMEs", "Software engineering behind the scenes"];
const SOURCES: Source[] = [
  { name: "Hacker News: local models, this month", route: "hn:search:local llm" },
  { name: "Hacker News: AI agents, this month", route: "hn:search:ai agent" },
  { name: "Hacker News: local models, all time", route: "hn:best:local llm" },
  { name: "Hacker News: Three.js, all time", route: "hn:best:three.js" },
  { name: "Hacker News: questions about local models", route: "hn:best:ask hn local llm", kind: "question" },
  { name: "GitHub: new agent projects", route: "github:new:ai agent" },
  { name: "GitHub: local model tools", route: "github:top:local llm" },
  { name: "GitHub: 3D product configurators", route: "github:top:threejs configurator" },
  { name: "Hermes Agent releases", route: "github:releases:NousResearch/hermes-agent" },
  { name: "llama.cpp releases", route: "github:releases:ggml-org/llama.cpp" },
  { name: "three.js releases", route: "github:releases:mrdoob/three.js" },
  { name: "Hugging Face: trending local models", route: "hf:trending:gguf" },
  { name: "Hugging Face: most downloaded Qwen2.5 files", route: "hf:top:qwen2.5 gguf" },
  { name: "Fireship on YouTube", route: "youtube:channel:UCsBjURrPoezykLs9EqgamOA" },
  { name: "LinkedIn: documents (official guide)", route: "url:https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/documents-api", kind: "news" },
  { name: "LinkedIn: posts (official guide)", route: "url:https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api", kind: "news" },
];
const brand = await prisma.brand.findUniqueOrThrow({ where: { id: brandId } }), settings = (brand.settings ?? {}) as Record<string, unknown>;
await prisma.brand.update({ where: { id: brandId }, data: { settings: { ...settings, autopilot: { ...(settings.autopilot as object ?? {}), pillars: PILLARS, sources: SOURCES, series: ["iGerald AI Lab", "iGerald Tests", "AI Without the Cloud", "Open Source of the Week", "Build It With iGerald", "3D in Real Time", "Tech Explained", "Automation in Practice"] } } } });
const r = await runDiscovery(brandId, SOURCES, PILLARS);
for (const s of r.sources) console.log(`${s.error ? "FAILED" : "ok    "} ${String(s.found).padStart(2)} found ${String(s.added).padStart(2)} new  ${s.name}${s.error ? "  — " + s.error : ""}`);
for (const g of await researchBoard(brandId)) console.log(g.label, g.items.length);
await prisma.$disconnect();

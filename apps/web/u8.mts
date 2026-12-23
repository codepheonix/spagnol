// Scratch (not committed): drives the Update 008 acceptance run through the app's own screens and routes.
import { chromium } from "@playwright/test";
import { authenticator } from "otplib";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const owner = JSON.parse(readFileSync("/home/claude/demo4/owner.json", "utf8"));
const B = "http://127.0.0.1:3100", OUT = "/home/claude/u8", BR = "cmxyjkjwa00117dj78r8iexa4"; mkdirSync(`${OUT}/shots`, { recursive: true });
const step = process.argv[2], wide = step === "shots-desktop";
const b = await chromium.launch({ channel: "chrome" }), c = await b.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: "dark" }), p = await c.newPage();
await p.goto(`${B}/login`); await p.locator("#email").fill(owner.email); await p.locator("#password").fill(owner.password); await p.getByRole("button", { name: "Sign in" }).click();
await p.locator("#code").waitFor(); if (Date.now() % 30_000 > 25_000) await p.waitForTimeout(6000);
await p.locator("#code").fill(authenticator.generate(owner.totp)); await p.locator("#code").press("Enter"); await p.waitForURL((u) => !u.pathname.startsWith("/login"));
const call = (path: string, method = "GET", json?: unknown) => p.evaluate(async ([path, method, json]) => { const r = await fetch(path as string, { method: method as string, headers: json ? { "content-type": "application/json" } : {}, body: json ? JSON.stringify(json) : undefined }); return { status: r.status, body: await r.json().catch(() => null) }; }, [path, method, json] as const);
console.log("select", (await call(`/api/brands/${BR}/select`, "POST")).status);

if (step === "ref") {   // one of the workspace's own videos, uploaded as a reference the owner made
  const [, , , file, title] = process.argv;
  await p.goto(`${B}/viral`); await p.locator("#ref-file").setInputFiles(file!); await p.locator("#ref-rights").selectOption("owned");
  await p.getByRole("button", { name: "Save reference" }).click(); await p.waitForTimeout(8000);
  const r = await call(`/api/viral/references?brandId=${BR}`); console.log("references", r.status, JSON.stringify((r.body?.references ?? []).map((x: { id: string; title: string; status: string; rights: string }) => [x.id, x.title, x.status, x.rights])), title ?? "");
}
if (step === "analyse") { for (const id of process.argv.slice(3)) console.log("analyse", id, (await call(`/api/viral/references/${id}`, "POST", { action: "analyse" })).status); }
if (step === "cookie") { writeFileSync("/home/claude/demo4/cookie.txt", (await c.cookies()).map((k) => `${k.name}=${k.value}`).join("; "), { mode: 0o600 }); console.log("cookie saved"); }
if (step === "clip") {   // a recording of ours, added to the Footage library through its own form
  const [, , , file, shows] = process.argv;
  await p.goto(`${B}/footage`); await p.locator("#clip-file").setInputFiles(file!); await p.locator("#clip-shows").fill(shows!); await p.locator("#clip-rights").selectOption("mine");
  await p.getByRole("button", { name: "Add clip" }).click(); await p.getByText(shows!.slice(0, 40)).first().waitFor({ timeout: 120_000 }); console.log("clip added");
}
if (step === "refs") { const r = await call(`/api/viral/references?brandId=${BR}`); console.log(JSON.stringify((r.body?.references ?? []).map((x: { id: string; title: string; status: string; rights: string }) => [x.id, x.title, x.status, x.rights]))); }
if (step === "settings") {   // only the production level is set; everything else stays as the owner saved it
  const cur = (await call(`/api/autopilot?brandId=${BR}`)).body; const s = cur.settings ?? cur; const { fullSince: _a, stoppedAt: _b, ...rest } = s;
  const r = await call("/api/autopilot", "PUT", { brandId: BR, settings: { ...rest, production: { tier: process.argv[3] ?? "economy" } } }); console.log("settings", r.status, JSON.stringify(r.body).slice(0, 200));
}
if (step === "run") {
  const instruction = readFileSync(`${OUT}/instruction.txt`, "utf8").trim();
  const r = await call("/api/campaigns", "POST", { brandId: BR, instruction, fromInstruction: true }); console.log("campaign", r.status, JSON.stringify(r.body)); if (r.body?.campaign?.id) writeFileSync(`${OUT}/campaign.id`, r.body.campaign.id);
}
if (step === "state") {
  const id = readFileSync(`${OUT}/campaign.id`, "utf8").trim(); const r = await call(`/api/campaigns/${id}/history`);
  writeFileSync(`${OUT}/history.json`, JSON.stringify(r.body, null, 1)); const h = r.body;
  console.log(h.status, "steps:", h.steps.map((s: { step: string; seconds: number }) => `${s.step}(${s.seconds}s)`).join(" "), "\npieces:", h.pieces.map((x: { number: number; platform: string; format: string; language: string; status: string }) => `${x.number}.${x.platform}/${x.format}/${x.language}:${x.status}`).join(" "));
}
if (step === "shot") { const [, , , path, name, full] = process.argv; await p.goto(`${B}${path}`); await p.waitForTimeout(2500); await p.screenshot({ path: `${OUT}/shots/${name}.png`, fullPage: full !== "no" }); console.log("shot", name); }
void wide; await b.close();
